import React, { useEffect, useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import {
  AlertTriangle,
  CheckCircle2,
  Cloud,
  CloudOff,
  Copy,
  Download,
  History,
  QrCode,
  Radio,
  RefreshCw,
  Share2,
  Smartphone,
  Upload,
  UploadCloud,
} from 'lucide-react';
import {
  AppSettings,
  CloudMigrationState,
  CloudSyncState,
  CloudUsageStats,
  LinkedDevice,
  SyncConflict,
  SyncPackagePayload,
  UserProfile,
} from '../../types/farm';
import {
  applySyncPayload,
  buildEncryptedSyncFile,
  decryptSyncFile,
  isWebRTCSupported,
  SYNC_TABLES,
  SyncApplySummary,
} from '../../services/syncService';
import { getSavedMigrationState } from '../../services/firebaseSync';
import { db } from '../../db/dexieDb';
import { formatCOP, formatDateTimeCO, formatInteger, formatNumber } from '../../utils/formatters';
import { nextHlc } from '../../utils/hlc';
import { FARM_UI } from '../../theme/farmTheme';
import { HenNestIllustration } from '../ui/FarmIllustrations';
import { QrScannerModal } from '../ui/QrScannerModal';
import { HelpButton } from '../ui/TutorialModal';

interface SyncViewProps {
  initialSection?: 'sincronizar' | 'conflictos';
  settings: AppSettings;
  activeUser: UserProfile;
  unsyncedCount: number;
  conflictos: SyncConflict[];
  linkedDevices: LinkedDevice[];
  onJoinFarmCode: (code: string) => Promise<void>;
  onSyncExported: (maxHlc: string) => Promise<void>;
  onDataChanged: () => Promise<void>;
  onOpenBodega?: () => void;
  onOpenConcentrado?: () => void;
  onOpenDinero?: () => void;
  cloudSyncState?: CloudSyncState;
  cloudUsageStats?: CloudUsageStats | null;
  cloudHistoryLoaded?: boolean;
  onFlushCloudNow?: () => Promise<void>;
  onLoadFullHistory?: () => Promise<number>;
  onRunCloudMigration?: () => Promise<CloudMigrationState>;
}

const FIELD_LABELS_ES: Record<string, string> = {
  fecha: 'Fecha',
  hora: 'Hora',
  cantidad: 'Huevos recogidos',
  consumoModo: 'Unidad alimento',
  consumoCantidad: 'Cantidad alimento',
  litrosAgua: 'Agua (L)',
  observaciones: 'Observaciones',
  autor: 'Autor',
  cerrado: 'Cerrado',
  cerradoHora: 'Hora cierre',
  cerradoPor: 'Cerrado por',
  tipo: 'Tipo',
  nivel: 'Nivel',
  estado: 'Estado',
  accionTomada: 'Acción tomada',
  accionFecha: 'Fecha acción',
  accionResponsable: 'Responsable',
  porVerificar: 'Por verificar',
  verificadoNota: 'Nota verificación',
};

function summarizeRecord(rec: Record<string, unknown>): { label: string; value: string }[] {
  const skip = new Set([
    'id',
    'granjaId',
    'dispositivoId',
    'creadoEn',
    'actualizadoEn',
    'eliminadoEn',
    'loteId',
    'productoConcentradoId',
    'checklist',
  ]);
  const out: { label: string; value: string }[] = [];
  if (rec.eliminadoEn) {
    out.push({ label: 'Estado', value: 'Eliminado' });
  }
  for (const [k, v] of Object.entries(rec)) {
    if (skip.has(k) || v === null || v === undefined || v === '' || v === 0) continue;
    if (typeof v === 'object') continue;
    const valStr = typeof v === 'boolean' ? (v ? 'Sí' : 'No') : String(v);
    out.push({ label: FIELD_LABELS_ES[k] ?? k, value: valStr });
  }
  return out;
}

export const SyncView: React.FC<SyncViewProps> = ({
  initialSection = 'sincronizar',
  settings,
  activeUser,
  unsyncedCount,
  conflictos,
  linkedDevices,
  onJoinFarmCode,
  onSyncExported,
  onDataChanged,
  onOpenBodega,
  onOpenConcentrado,
  onOpenDinero,
  cloudSyncState,
  cloudHistoryLoaded = true,
  onFlushCloudNow,
  onLoadFullHistory,
  onRunCloudMigration,
}) => {
  const isAdmin = activeUser.rol === 'Administrador';
  const [tab, setTab] = useState<'sincronizar' | 'conflictos'>(initialSection);
  const [joinCode, setJoinCode] = useState('');
  const [showQrScanner, setShowQrScanner] = useState<'join' | 'rtc' | null>(null);
  const [busy, setBusy] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [lastSummary, setLastSummary] = useState<SyncApplySummary | null>(null);
  const [migrationState, setMigrationState] = useState<CloudMigrationState | null>(null);
  const [migratingCloud, setMigratingCloud] = useState(false);
  const [loadingHistory, setLoadingHistory] = useState(false);

  // WebRTC cercano (Opción B)
  const webRtcAvailable = isWebRTCSupported();
  const [rtcState, setRtcState] = useState<'idle' | 'creating_offer' | 'waiting_answer' | 'connected'>('idle');
  const [rtcPc, setRtcPc] = useState<RTCPeerConnection | null>(null);
  const [rtcLocalSignal, setRtcLocalSignal] = useState('');
  const [rtcRemoteInput, setRtcRemoteInput] = useState('');
  const [rtcStatus, setRtcStatus] = useState<string | null>(null);

  useEffect(() => {
    setTab(initialSection);
  }, [initialSection]);

  useEffect(() => {
    if (isAdmin) {
      getSavedMigrationState().then(setMigrationState).catch(() => {});
    }
  }, [isAdmin]);

  useEffect(() => {
    return () => {
      rtcPc?.close();
    };
  }, [rtcPc]);

  const activeConflicts = conflictos.filter((c) => !c.resueltoEn);
  const qrPayload = JSON.stringify({
    app: 'granja-contable',
    granjaId: settings.granjaId,
  });

  // Opción A: Compartir cambios (.granja)
  const handleShareChanges = async (allHistory = false) => {
    setBusy(true);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      const since = allHistory ? '' : settings.lastExportedSyncHlc;
      const { blob, filename, recordCount, maxHlc } = await buildEncryptedSyncFile(settings, since);
      if (recordCount === 0) {
        setStatusMsg('No hay cambios nuevos por compartir desde el último envío.');
        setBusy(false);
        return;
      }

      const file = new File([blob], filename, { type: 'application/octet-stream' });
      const navShare = navigator as Navigator & {
        canShare?: (data: ShareData) => boolean;
      };

      let shared = false;
      if (navShare.share && (!navShare.canShare || navShare.canShare({ files: [file] }))) {
        try {
          await navShare.share({
            title: `Cambios ${settings.granjaNombre}`,
            text: `Paquete de sincronización (${recordCount} registros). Ábrelo en Granja Contable.`,
            files: [file],
          });
          shared = true;
        } catch {
          // Si canceló o el navegador no soporta archivos en share, pasamos a descarga directa
        }
      }

      if (!shared) {
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = filename;
        a.click();
        URL.revokeObjectURL(url);
      }

      if (maxHlc) {
        await onSyncExported(maxHlc);
      }
      setStatusMsg(
        `Paquete ${filename} listo (${recordCount} cambios). Compártelo por WhatsApp, correo o Bluetooth.`
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Error generando el archivo de cambios.');
    } finally {
      setBusy(false);
    }
  };

  // Recibir archivo .granja
  const handleReceiveFile = async (file: File) => {
    setBusy(true);
    setErrorMsg(null);
    setStatusMsg(null);
    setLastSummary(null);
    try {
      const buf = await file.arrayBuffer();
      const payload = await decryptSyncFile(buf, settings.granjaId);
      const summary = await applySyncPayload(payload, settings);
      setLastSummary(summary);
      await onDataChanged();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'No se pudo procesar el archivo recibido.');
    } finally {
      setBusy(false);
    }
  };

  const handleJoinCodeSubmit = async (rawCode: string) => {
    setErrorMsg(null);
    setStatusMsg(null);
    let parsedCode = rawCode.trim().toUpperCase();
    try {
      const obj = JSON.parse(rawCode) as { app?: string; granjaId?: string };
      if (obj.app === 'granja-contable' && obj.granjaId) {
        parsedCode = obj.granjaId.trim().toUpperCase();
      }
    } catch {
      // Es código plano de 8 caracteres
    }

    if (!/^[A-Z0-9]{6,12}$/.test(parsedCode)) {
      setErrorMsg('Código de granja inválido. Debe tener 8 letras o números.');
      return;
    }
    await onJoinFarmCode(parsedCode);
    setJoinCode('');
    setStatusMsg(`Este teléfono quedó vinculado a la granja ${parsedCode}.`);
  };

  // Resolución manual de conflicto
  const handleResolveConflict = async (conflict: SyncConflict, choice: 'local' | 'remote') => {
    const chosen = choice === 'local' ? conflict.localRecord : conflict.remoteRecord;
    const resolvedRecord = {
      ...chosen,
      id: conflict.registroId,
      actualizadoEn: nextHlc(settings.dispositivoId),
      dispositivoId: settings.dispositivoId,
      autor: `${activeUser.nombre} (${activeUser.rol})`,
    };
    await db.table(conflict.tabla).put(resolvedRecord);
    await db.conflictos.update(conflict.id, { resueltoEn: new Date().toISOString() });
    await onDataChanged();
  };

  // Opción B: WebRTC directo por QR
  const waitIceComplete = (pc: RTCPeerConnection): Promise<void> =>
    new Promise((resolve) => {
      if (pc.iceGatheringState === 'complete') {
        resolve();
        return;
      }
      const timeout = setTimeout(resolve, 2500);
      pc.onicegatheringstatechange = () => {
        if (pc.iceGatheringState === 'complete') {
          clearTimeout(timeout);
          resolve();
        }
      };
    });

  const startRtcHost = async () => {
    try {
      rtcPc?.close();
      const pc = new RTCPeerConnection({ iceServers: [] });
      const channel = pc.createDataChannel('granja-sync');
      channel.onopen = async () => {
        setRtcState('connected');
        setRtcStatus('Conectado con el otro teléfono. Enviando cambios...');
        // Enviar todos los registros de la granja
        const records: SyncPackagePayload['records'] = {};
        let maxHlc = '';
        for (const t of SYNC_TABLES) {
          const rows = await db.table(t).toArray();
          const mine = rows.filter((r: { granjaId: string }) => r.granjaId === settings.granjaId);
          if (mine.length > 0) {
            records[t] = mine;
            for (const r of mine) if (r.actualizadoEn > maxHlc) maxHlc = r.actualizadoEn;
          }
        }
        const payload: SyncPackagePayload = {
          format: 'granja-contable-sync-v1',
          granjaId: settings.granjaId,
          emisorDispositivoId: settings.dispositivoId,
          emisorNombre: settings.dispositivoNombre,
          generadoEn: new Date().toISOString(),
          maxHlc,
          records,
        };
        channel.send(JSON.stringify(payload));
        setRtcStatus('Cambios enviados por Wi-Fi local.');
      };
      channel.onmessage = async (ev) => {
        try {
          const incoming = JSON.parse(String(ev.data)) as SyncPackagePayload;
          const summary = await applySyncPayload(incoming, settings);
          setLastSummary(summary);
          await onDataChanged();
        } catch {
          setRtcStatus('Error recibiendo datos por conexión cercana.');
        }
      };
      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);
      await waitIceComplete(pc);
      setRtcPc(pc);
      setRtcLocalSignal(btoa(unescape(encodeURIComponent(JSON.stringify(pc.localDescription)))));
      setRtcState('waiting_answer');
      setRtcStatus('Muestra este QR al otro teléfono para que lo escanee.');
    } catch {
      setRtcStatus('No se pudo iniciar la conexión cercana en este navegador.');
    }
  };

  const handleRtcIncomingSignal = async (encoded: string) => {
    try {
      const desc = JSON.parse(decodeURIComponent(escape(atob(encoded.trim())))) as RTCSessionDescriptionInit;
      if (desc.type === 'offer') {
        rtcPc?.close();
        const pc = new RTCPeerConnection({ iceServers: [] });
        pc.ondatachannel = (ev) => {
          const ch = ev.channel;
          ch.onopen = async () => {
            setRtcState('connected');
            setRtcStatus('Conectado. Intercambiando cambios...');
            const records: SyncPackagePayload['records'] = {};
            let maxHlc = '';
            for (const t of SYNC_TABLES) {
              const rows = await db.table(t).toArray();
              const mine = rows.filter((r: { granjaId: string }) => r.granjaId === settings.granjaId);
              if (mine.length > 0) {
                records[t] = mine;
                for (const r of mine) if (r.actualizadoEn > maxHlc) maxHlc = r.actualizadoEn;
              }
            }
            ch.send(
              JSON.stringify({
                format: 'granja-contable-sync-v1',
                granjaId: settings.granjaId,
                emisorDispositivoId: settings.dispositivoId,
                emisorNombre: settings.dispositivoNombre,
                generadoEn: new Date().toISOString(),
                maxHlc,
                records,
              } satisfies SyncPackagePayload)
            );
          };
          ch.onmessage = async (msg) => {
            const incoming = JSON.parse(String(msg.data)) as SyncPackagePayload;
            const summary = await applySyncPayload(incoming, settings);
            setLastSummary(summary);
            await onDataChanged();
          };
        };
        await pc.setRemoteDescription(desc);
        const answer = await pc.createAnswer();
        await pc.setLocalDescription(answer);
        await waitIceComplete(pc);
        setRtcPc(pc);
        setRtcLocalSignal(btoa(unescape(encodeURIComponent(JSON.stringify(pc.localDescription)))));
        setRtcState('waiting_answer');
        setRtcStatus('Ahora muestra este QR de respuesta al primer teléfono.');
      } else if (desc.type === 'answer' && rtcPc) {
        await rtcPc.setRemoteDescription(desc);
        setRtcStatus('Respuesta aplicada, completando enlace...');
      }
    } catch {
      setRtcStatus('El código de conexión cercano no es válido.');
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className={`text-xl sm:text-2xl ${FARM_UI.headingText}`}>
            Sincronización en la nube y copias
          </h1>
          <p className={`text-sm ${FARM_UI.mutedText}`}>
            Sincronización automática en tiempo real con Firebase (plan gratuito) y copias locales .granja
          </p>
        </div>
        <HelpButton
          title="Nube y copias de seguridad"
          body="Cuando tienes internet, tus cambios se envían automáticamente a la nube y los demás teléfonos autorizados los reciben al instante. Sin señal, la app guarda todo en el teléfono y lo sube al reconectar. Además puedes descargar copias locales .granja."
        />
      </div>

      {/* Pestañas Sincronizar / Conflictos */}
      <div className="inline-flex rounded-full border border-[#DCC3A1] bg-[#FFFDF7] p-1 dark:border-[#5C402D] dark:bg-[#33231A]">
        <button
          type="button"
          onClick={() => setTab('sincronizar')}
          className={`min-h-[44px] rounded-full px-4 text-sm font-bold transition-colors ${
            tab === 'sincronizar' ? 'bg-[#C8372D] text-white' : 'text-[#6B4A2E] dark:text-[#DFC5A6]'
          }`}
        >
          Sincronizar
        </button>
        <button
          type="button"
          onClick={() => setTab('conflictos')}
          className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-full px-4 text-sm font-bold transition-colors ${
            tab === 'conflictos' ? 'bg-[#C8372D] text-white' : 'text-[#6B4A2E] dark:text-[#DFC5A6]'
          }`}
        >
          Conflictos
          {activeConflicts.length > 0 && (
            <span className="rounded-full bg-[#F2A81D] px-2 py-0.5 text-xs font-extrabold text-[#3B2314]">
              {activeConflicts.length}
            </span>
          )}
        </button>
      </div>

      {errorMsg && (
        <div className="rounded-2xl border border-[#C8372D]/40 bg-[#FCE8E6] px-4 py-3 text-sm font-semibold text-[#731812] dark:border-[#E66358]/50 dark:bg-[#4A221F] dark:text-[#FFDAD6]">
          {errorMsg}
        </div>
      )}
      {statusMsg && (
        <div className="rounded-2xl border border-[#5B8C3A]/40 bg-[#EDF5E6] px-4 py-3 text-sm font-semibold text-[#2A4B16] dark:border-[#82B95C]/40 dark:bg-[#233818] dark:text-[#B9E29A]">
          {statusMsg}
        </div>
      )}
      {lastSummary && (
        <div className="rounded-2xl border border-[#5B8C3A]/40 bg-[#EDF5E6] p-4 dark:border-[#82B95C]/40 dark:bg-[#233818]">
          <div className="flex items-center gap-2 font-bold text-[#2A4B16] dark:text-[#B9E29A]">
            <CheckCircle2 className="h-5 w-5" strokeWidth={2.25} />
            Datos recibidos de {lastSummary.emisorNombre}
          </div>
          <p className="mt-1 text-sm text-[#2A4B16] dark:text-[#B9E29A]">
            Nuevos: <strong>{lastSummary.nuevos}</strong> · Actualizados:{' '}
            <strong>{lastSummary.actualizados}</strong> · Conflictos:{' '}
            <strong>{lastSummary.conflictos}</strong>
          </p>
        </div>
      )}

      {tab === 'sincronizar' ? (
        <div className="space-y-4">
          {/* Tarjeta 0: Sincronización en tiempo real con Firebase */}
          <div className={`p-5 ${FARM_UI.card}`}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                {cloudSyncState?.status === 'offline_pending' ||
                cloudSyncState?.status === 'quota_exceeded' ? (
                  <CloudOff className="h-5 w-5 text-[#D99110]" strokeWidth={2.25} />
                ) : (
                  <Cloud className="h-5 w-5 text-[#3F6B23] dark:text-[#82B95C]" strokeWidth={2.25} />
                )}
                <h2 className={`text-base ${FARM_UI.headingText}`}>
                  Sincronización en tiempo real con la nube (Firebase)
                </h2>
              </div>
              <span
                className={`rounded-full px-3 py-1 text-xs font-extrabold ${
                  cloudSyncState?.status === 'connected'
                    ? 'bg-[#EDF5E6] text-[#3F6B23] dark:bg-[#233818] dark:text-[#B9E29A]'
                    : cloudSyncState?.status === 'quota_exceeded'
                    ? 'bg-[#FCE8E6] text-[#8E211A] dark:bg-[#4A221F] dark:text-[#FFDAD6]'
                    : 'bg-[#FFF3D6] text-[#6B4200] dark:bg-[#4A3211] dark:text-[#FCE09A]'
                }`}
              >
                {cloudSyncState?.status === 'connected'
                  ? 'Conectado'
                  : cloudSyncState?.status === 'syncing'
                  ? 'Enviando...'
                  : cloudSyncState?.status === 'quota_exceeded'
                  ? 'Cuota agotada hoy'
                  : `Sin conexión (${cloudSyncState?.pendingCount ?? unsyncedCount} por enviar)`}
              </span>
            </div>

            <p className={`mt-1 text-sm ${FARM_UI.mutedText}`}>
              Por defecto se sincronizan en vivo los últimos 14 días para cuidar el plan gratuito.
              {cloudSyncState?.lastSyncedAt
                ? ` Última sincronización: ${formatDateTimeCO(cloudSyncState.lastSyncedAt)}.`
                : ''}
            </p>

            <div className="mt-4 flex flex-wrap gap-2.5">
              {onFlushCloudNow && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={async () => {
                    setBusy(true);
                    setErrorMsg(null);
                    try {
                      await onFlushCloudNow();
                      setStatusMsg('Sincronización con la nube ejecutada.');
                    } catch (err) {
                      setErrorMsg(
                        err instanceof Error ? err.message : 'No se pudo sincronizar ahora.'
                      );
                    } finally {
                      setBusy(false);
                    }
                  }}
                  className={`${FARM_UI.btnPrimary} !min-h-[46px] text-xs`}
                >
                  <RefreshCw className="h-4 w-4" strokeWidth={2.25} />
                  Sincronizar ahora
                </button>
              )}

              {!cloudHistoryLoaded && onLoadFullHistory && (
                <button
                  type="button"
                  disabled={loadingHistory}
                  onClick={async () => {
                    setLoadingHistory(true);
                    setErrorMsg(null);
                    try {
                      const count = await onLoadFullHistory();
                      setStatusMsg(
                        `Historial completo cargado desde la nube (${count} registros revisados).`
                      );
                    } catch (err) {
                      setErrorMsg(
                        err instanceof Error ? err.message : 'Error descargando historial.'
                      );
                    } finally {
                      setLoadingHistory(false);
                    }
                  }}
                  className={`${FARM_UI.btnSecondary} !min-h-[46px] text-xs`}
                >
                  <History className="h-4 w-4" strokeWidth={2.25} />
                  {loadingHistory ? 'Descargando...' : 'Ver historial completo (>14 días)'}
                </button>
              )}
            </div>
          </div>

          {/* Subir mis datos locales a la nube (solo Administrador) */}
          {isAdmin && onRunCloudMigration && (
            <div className={`p-5 ${FARM_UI.card}`}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <UploadCloud className="h-5 w-5 text-[#C8372D] dark:text-[#F7BC46]" strokeWidth={2.25} />
                  <h2 className={`text-base ${FARM_UI.headingText}`}>
                    Subir mis datos locales a la nube
                  </h2>
                </div>
                {migrationState?.completedAt && (
                  <span className="rounded-full bg-[#EDF5E6] px-3 py-1 text-xs font-extrabold text-[#3F6B23] dark:bg-[#233818] dark:text-[#B9E29A]">
                    Migración completa
                  </span>
                )}
              </div>

              <p className={`mt-1 text-xs ${FARM_UI.mutedText}`}>
                Sube todo el historial de este teléfono en lotes seguros (400 docs/lote, máx. 15.000 escrituras/día en plan gratuito). Si se pausa por límite diario, puedes reanudarla al día siguiente desde donde quedó.
              </p>

              {migrationState && migrationState.totalDocs > 0 && (
                <div className="mt-3 space-y-2 rounded-2xl border border-[#DCC3A1] bg-[#FFF8EC] p-3.5 text-xs dark:border-[#5C402D] dark:bg-[#241710]">
                  <div className="flex items-center justify-between font-bold">
                    <span>
                      Progreso: {formatInteger(migrationState.uploadedDocs)} /{' '}
                      {formatInteger(migrationState.totalDocs)} documentos (lotes{' '}
                      {migrationState.batchesDone}/{migrationState.totalBatches})
                    </span>
                    <span className="tabular-nums-mono">
                      {Math.round(
                        (migrationState.uploadedDocs / Math.max(1, migrationState.totalDocs)) * 100
                      )}
                      %
                    </span>
                  </div>
                  <div className="h-2.5 w-full overflow-hidden rounded-full bg-[#E5D1B3] dark:bg-[#3F2B20]">
                    <div
                      className="h-full bg-[#3F6B23] transition-all"
                      style={{
                        width: `${Math.min(
                          100,
                          Math.round(
                            (migrationState.uploadedDocs / Math.max(1, migrationState.totalDocs)) *
                              100
                          )
                        )}%`,
                      }}
                    />
                  </div>

                  {migrationState.pausedForQuotaUntilDate && (
                    <p className="rounded-xl bg-[#FFF3D6] px-3 py-2 font-bold text-[#6B4200] dark:bg-[#4A3211] dark:text-[#FCE09A]">
                      Pausada por límite diario del plan gratuito. Reanuda a partir de{' '}
                      {migrationState.pausedForQuotaUntilDate}.
                    </p>
                  )}

                  {migrationState.parity && (
                    <div className="mt-2 rounded-xl border border-[#5B8C3A]/40 bg-[#EDF5E6] p-3 text-[#2A4B16] dark:border-[#82B95C]/40 dark:bg-[#233818] dark:text-[#B9E29A]">
                      <p className="font-extrabold">
                        Reporte de verificación (paridad antes/después):{' '}
                        {migrationState.parity.ok ? 'Coincide 100%' : 'Revisar diferencias'}
                      </p>
                      <div className="mt-1.5 grid grid-cols-2 gap-1.5 sm:grid-cols-4">
                        <span>
                          Huevos: <strong>{formatInteger(migrationState.parity.postEggs)}</strong>
                        </span>
                        <span>
                          Aves vivas: <strong>{formatInteger(migrationState.parity.postBirds)}</strong>
                        </span>
                        <span>
                          Conc. neto:{' '}
                          <strong>{formatNumber(migrationState.parity.postConcKg, 1)} kg</strong>
                        </span>
                        <span>
                          Ventas ({migrationState.parity.postSalesCount}):{' '}
                          <strong>{formatCOP(migrationState.parity.postSalesCOP)}</strong>
                        </span>
                      </div>
                    </div>
                  )}
                </div>
              )}

              <div className="mt-3">
                <button
                  type="button"
                  disabled={migratingCloud}
                  onClick={async () => {
                    setMigratingCloud(true);
                    setErrorMsg(null);
                    setStatusMsg(null);
                    try {
                      const next = await onRunCloudMigration();
                      setMigrationState(next);
                      if (next.pausedForQuotaUntilDate) {
                        setStatusMsg(
                          `Migración pausada parcialmente (${next.uploadedDocs}/${next.totalDocs}). Puedes reanudarla mañana.`
                        );
                      } else if (next.completedAt) {
                        setStatusMsg(
                          `Migración completada (${next.uploadedDocs} documentos subidos a Firebase).`
                        );
                      }
                    } catch (err) {
                      setErrorMsg(
                        err instanceof Error ? err.message : 'Error subiendo datos a la nube.'
                      );
                    } finally {
                      setMigratingCloud(false);
                    }
                  }}
                  className={`${FARM_UI.btnYolk} !min-h-[46px] text-xs`}
                >
                  <UploadCloud className="h-4 w-4" strokeWidth={2.25} />
                  {migratingCloud
                    ? 'Subiendo a la nube...'
                    : migrationState?.pausedForQuotaUntilDate
                    ? 'Reanudar subida a la nube'
                    : migrationState?.completedAt
                    ? 'Volver a verificar y subir cambios'
                    : 'Subir mis datos a la nube'}
                </button>
              </div>
            </div>
          )}

          {/* Opción A: Copias locales .granja */}
          <div className={`p-5 ${FARM_UI.card}`}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className={`text-base ${FARM_UI.headingText}`}>
                1. Copia de respaldo / compartir sin nube (.granja)
              </h2>
              <span className="rounded-full border border-[#DCC3A1] bg-[#F7EBD5] px-3 py-1 text-xs font-bold text-[#6B4A2E] tabular-nums-mono dark:border-[#5C402D] dark:bg-[#2C1D14] dark:text-[#DFC5A6]">
                {unsyncedCount} sin compartir
              </span>
            </div>
            <p className={`mt-1 text-sm ${FARM_UI.mutedText}`}>
              Genera un archivo cifrado liviano solo con los cambios recientes para enviarlo por
              WhatsApp, Bluetooth o correo.
            </p>

            <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
              <button
                type="button"
                disabled={busy}
                onClick={() => handleShareChanges(false)}
                className={`${FARM_UI.btnPrimary} !min-h-[52px]`}
              >
                <Share2 className="h-5 w-5" strokeWidth={2.25} />
                Compartir cambios ({unsyncedCount})
              </button>

              <label className={`cursor-pointer ${FARM_UI.btnSecondary} !min-h-[52px]`}>
                <Upload className="h-5 w-5" strokeWidth={2.25} />
                Recibir cambios (.granja)
                <input
                  type="file"
                  accept=".granja"
                  className="sr-only"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) handleReceiveFile(f);
                    e.target.value = '';
                  }}
                />
              </label>
            </div>

            <button
              type="button"
              disabled={busy}
              onClick={() => handleShareChanges(true)}
              className="mt-3 inline-flex min-h-[44px] items-center gap-1.5 text-xs font-bold text-[#3F6B23] hover:underline dark:text-[#82B95C]"
            >
              <Download className="h-4 w-4" strokeWidth={2.25} />
              Enviar copia completa de la granja (teléfono nuevo)
            </button>
          </div>

          {/* Emparejamiento QR y código de granja */}
          <div className={`p-5 ${FARM_UI.card}`}>
            <div className="flex items-center gap-2">
              <QrCode className="h-5 w-5 text-[#C8372D] dark:text-[#E66358]" strokeWidth={2.25} />
              <h2 className={`text-base ${FARM_UI.headingText}`}>
                2. Código de granja (emparejar teléfonos)
              </h2>
            </div>

            <div className="mt-4 flex flex-col items-center gap-4 sm:flex-row sm:items-start">
              <div className="rounded-2xl border border-[#DCC3A1] bg-white p-3">
                <QRCodeSVG value={qrPayload} size={140} />
              </div>

              <div className="w-full flex-1 space-y-3">
                <div>
                  <p className={`text-xs font-semibold ${FARM_UI.mutedText}`}>
                    Código actual de esta granja:
                  </p>
                  <div className="mt-1 flex items-center gap-2">
                    <span className="rounded-2xl border border-[#DCC3A1] bg-[#FFF8EC] px-4 py-2 text-xl font-extrabold tracking-widest text-[#3B2314] tabular-nums-mono dark:border-[#5C402D] dark:bg-[#241710] dark:text-[#FFF4E2]">
                      {settings.granjaId}
                    </span>
                    <button
                      type="button"
                      onClick={() => navigator.clipboard?.writeText(settings.granjaId)}
                      className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full border-2 border-[#DCC3A1] text-[#6B4A2E] hover:bg-[#F7EBD5] dark:border-[#5C402D] dark:text-[#DFC5A6] dark:hover:bg-[#3F2B20]"
                      aria-label="Copiar código"
                    >
                      <Copy className="h-4 w-4" strokeWidth={2.25} />
                    </button>
                  </div>
                </div>

                {!isAdmin && (
                  <p className={`text-xs ${FARM_UI.mutedText}`}>
                    Escanea el QR del administrador o escribe su código de 8 caracteres para unirte:
                  </p>
                )}

                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => setShowQrScanner('join')}
                    className={FARM_UI.btnSecondary}
                  >
                    <QrCode className="h-4 w-4" strokeWidth={2.25} />
                    Escanear QR
                  </button>
                  <input
                    type="text"
                    value={joinCode}
                    onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                    placeholder="Código 8 letras"
                    maxLength={12}
                    className={`${FARM_UI.input} !w-40 !text-sm font-bold uppercase tracking-wider`}
                  />
                  <button
                    type="button"
                    onClick={() => handleJoinCodeSubmit(joinCode)}
                    disabled={!joinCode.trim()}
                    className={FARM_UI.btnPrimary}
                  >
                    Unirme
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* Opción B: Sincronizar cerca por Wi-Fi (WebRTC sin servidor) */}
          {webRtcAvailable && (
            <div className={`p-5 ${FARM_UI.card}`}>
              <div className="flex items-center gap-2">
                <Radio className="h-5 w-5 text-[#3F6B23] dark:text-[#82B95C]" strokeWidth={2.25} />
                <h2 className={`text-base ${FARM_UI.headingText}`}>
                  3. Sincronizar cerca (mismo Wi-Fi, sin internet)
                </h2>
              </div>
              <p className={`mt-1 text-xs ${FARM_UI.mutedText}`}>
                Conecta dos teléfonos que estén en la misma red Wi-Fi intercambiando un código QR.
              </p>

              <div className="mt-4 flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={startRtcHost}
                  className={FARM_UI.btnPrimary}
                >
                  Iniciar envío cercano
                </button>
                <button
                  type="button"
                  onClick={() => setShowQrScanner('rtc')}
                  className={FARM_UI.btnSecondary}
                >
                  Escanear QR cercano
                </button>
              </div>

              {rtcStatus && (
                <p className="mt-3 text-xs font-bold text-[#3F6B23] dark:text-[#82B95C]">
                  {rtcStatus}
                </p>
              )}

              {rtcLocalSignal && (
                <div className={`mt-4 flex flex-col items-center gap-3 p-4 ${FARM_UI.cardSoft}`}>
                  <QRCodeSVG value={rtcLocalSignal} size={200} level="L" />
                  <button
                    type="button"
                    onClick={() => navigator.clipboard?.writeText(rtcLocalSignal)}
                    className={`${FARM_UI.btnSecondary} !min-h-[44px] !px-4 text-xs`}
                  >
                    Copiar código de enlace ({rtcState})
                  </button>
                </div>
              )}

              <div className="mt-3 flex gap-2">
                <input
                  type="text"
                  value={rtcRemoteInput}
                  onChange={(e) => setRtcRemoteInput(e.target.value)}
                  placeholder="O pega aquí el código del otro teléfono"
                  className={`${FARM_UI.input} !min-h-[44px] flex-1 !text-xs`}
                />
                <button
                  type="button"
                  onClick={() => handleRtcIncomingSignal(rtcRemoteInput)}
                  disabled={!rtcRemoteInput.trim()}
                  className={`${FARM_UI.btnSecondary} !min-h-[44px] !px-4 text-xs`}
                >
                  Conectar
                </button>
              </div>
            </div>
          )}

          {/* Dispositivos vinculados */}
          <div className={`p-5 ${FARM_UI.card}`}>
            <div className="flex items-center gap-2">
              <Smartphone className="h-5 w-5 text-[#6B4A2E] dark:text-[#F2A81D]" strokeWidth={2.25} />
              <h2 className={`text-base ${FARM_UI.headingText}`}>
                Teléfonos sincronizados
              </h2>
            </div>
            {linkedDevices.length === 0 ? (
              <p className={`mt-2 text-sm ${FARM_UI.mutedText}`}>
                Aún no has recibido datos de otros teléfonos.
              </p>
            ) : (
              <div className="mt-3 divide-y divide-[#E5D1B3] dark:divide-[#5C402D]">
                {linkedDevices.map((d) => (
                  <div key={d.id} className="flex items-center justify-between py-2.5 text-sm">
                    <div>
                      <p className="font-bold text-[#3B2314] dark:text-[#FFF4E2]">{d.nombre}</p>
                      <p className={`text-xs ${FARM_UI.mutedText}`}>
                        Última vez: {formatDateTimeCO(d.ultimaSincronizacionFecha)}
                      </p>
                    </div>
                    <span className={`text-xs font-bold tabular-nums-mono ${FARM_UI.mutedText}`}>
                      {d.totalRegistrosRecibidos} reg.
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      ) : (
        /* Pantalla Conflictos lado a lado */
        <div className="space-y-4">
          {activeConflicts.length === 0 ? (
            <div className={`p-8 text-center ${FARM_UI.card}`}>
              <HenNestIllustration className="mx-auto mb-2 h-28 w-36" />
              <CheckCircle2 className="mx-auto h-7 w-7 text-[#5B8C3A] dark:text-[#82B95C]" strokeWidth={2.25} />
              <h2 className={`mt-2 text-base ${FARM_UI.headingText}`}>
                Sin conflictos pendientes
              </h2>
              <p className={`mt-1 text-sm ${FARM_UI.mutedText}`}>
                Si dos teléfonos editan el mismo día sin haberse sincronizado antes, aquí podrás
                elegir qué versión conservar.
              </p>
            </div>
          ) : (
            activeConflicts.map((c) => {
              const isBodegaNegAlert =
                c.tabla === 'ajustesBodega' && c.id.startsWith('bodega-negativo::');
              if (isBodegaNegAlert) {
                const detalle = String(c.localRecord.detalle ?? c.etiqueta);
                return (
                  <div
                    key={c.id}
                    className="rounded-[20px] border-2 border-[#C8372D] bg-[#FDECEA] p-5 text-[#6A1B16] dark:border-[#E66358] dark:bg-[#49201C] dark:text-[#FFDAD6]"
                  >
                    <div className="flex items-center gap-2">
                      <AlertTriangle className="h-5 w-5 shrink-0" strokeWidth={2.25} />
                      <h3 className="font-display text-base font-extrabold">{c.etiqueta}</h3>
                    </div>
                    <p className="mt-2 text-sm font-semibold">{detalle}</p>
                    <p className="mt-1 text-xs opacity-90">
                      Al sumar las ventas de varios teléfonos, la bodega quedó con saldo negativo. Revisa el conteo físico en Bodega de huevo o corrige las ventas duplicadas.
                    </p>
                    <div className="mt-4 flex flex-wrap gap-2">
                      {onOpenBodega && (
                        <button
                          type="button"
                          onClick={onOpenBodega}
                          className={FARM_UI.btnPrimary}
                        >
                          Revisar en Bodega de huevo
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={async () => {
                          await db.conflictos.update(c.id, {
                            resueltoEn: new Date().toISOString(),
                          });
                          await onDataChanged();
                        }}
                        className={FARM_UI.btnSecondary}
                      >
                        Marcar alerta como revisada
                      </button>
                    </div>
                  </div>
                );
              }

              const isConcentradoNegAlert =
                c.tabla === 'movimientosConcentrado' &&
                c.id.startsWith('concentrado-negativo::');
              if (isConcentradoNegAlert) {
                const detalle = String(c.localRecord.detalle ?? c.etiqueta);
                const saldoStr = String(c.localRecord.saldoResultanteBultos ?? '');
                return (
                  <div
                    key={c.id}
                    className="rounded-[20px] border-2 border-[#C8372D] bg-[#FDECEA] p-5 text-[#6A1B16] dark:border-[#E66358] dark:bg-[#49201C] dark:text-[#FFDAD6]"
                  >
                    <div className="flex items-center gap-2">
                      <AlertTriangle className="h-5 w-5 shrink-0" strokeWidth={2.25} />
                      <h3 className="font-display text-base font-extrabold">{c.etiqueta}</h3>
                    </div>
                    <p className="mt-2 text-sm font-semibold">{detalle}</p>
                    {saldoStr && (
                      <p className="mt-1 text-xs font-bold tabular-nums-mono">
                        Saldo actual calculado: {saldoStr}
                      </p>
                    )}
                    <p className="mt-1 text-xs opacity-90">
                      Revisa los consumos diarios, compras faltantes o realiza un ajuste físico de inventario en Bodega de concentrado para corregir el saldo.
                    </p>
                    <div className="mt-4 flex flex-wrap gap-2">
                      {onOpenConcentrado && (
                        <button
                          type="button"
                          onClick={onOpenConcentrado}
                          className={FARM_UI.btnPrimary}
                        >
                          Revisar en Bodega de concentrado
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={async () => {
                          await db.conflictos.update(c.id, {
                            resueltoEn: new Date().toISOString(),
                          });
                          await onDataChanged();
                        }}
                        className={FARM_UI.btnSecondary}
                      >
                        Marcar alerta como revisada
                      </button>
                    </div>
                  </div>
                );
              }

              const isFacturacionAlert =
                c.id.startsWith('factura-duplicada::') ||
                c.id.startsWith('recibo-duplicado::') ||
                c.id.startsWith('abono-excedido::');
              if (isFacturacionAlert) {
                const detalle = String(c.localRecord.detalle ?? c.etiqueta);
                return (
                  <div
                    key={c.id}
                    className="rounded-[20px] border-2 border-[#D99110] bg-[#FEF4DA] p-5 text-[#6B4200] dark:border-[#F7BC46] dark:bg-[#473317] dark:text-[#FCE09A]"
                  >
                    <div className="flex items-center gap-2">
                      <AlertTriangle className="h-5 w-5 shrink-0 text-[#C8372D] dark:text-[#F7BC46]" strokeWidth={2.25} />
                      <h3 className="font-display text-base font-extrabold">{c.etiqueta}</h3>
                    </div>
                    <p className="mt-2 text-sm font-semibold">{detalle}</p>
                    <p className="mt-1 text-xs opacity-90">
                      Por seguridad contable no se cambió ningún número en silencio. Revisa las facturas o abonos en Dinero para anular o ajustar el que corresponda.
                    </p>
                    <div className="mt-4 flex flex-wrap gap-2">
                      {onOpenDinero && (
                        <button
                          type="button"
                          onClick={onOpenDinero}
                          className={FARM_UI.btnPrimary}
                        >
                          Revisar en Dinero / Ventas
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={async () => {
                          await db.conflictos.update(c.id, {
                            resueltoEn: new Date().toISOString(),
                          });
                          await onDataChanged();
                        }}
                        className={FARM_UI.btnSecondary}
                      >
                        Marcar alerta como revisada
                      </button>
                    </div>
                  </div>
                );
              }

              const localFields = summarizeRecord(c.localRecord);
              const remoteFields = summarizeRecord(c.remoteRecord);
              return (
                <div
                  key={c.id}
                  className="rounded-[20px] border-2 border-[#D99110]/60 bg-[#FFFDF7] p-5 dark:border-[#F2A81D]/50 dark:bg-[#33231A]"
                >
                  <div className="flex items-center gap-2 text-[#6B4200] dark:text-[#FCE09A]">
                    <AlertTriangle className="h-5 w-5" strokeWidth={2.25} />
                    <h3 className="font-display text-base font-extrabold">{c.etiqueta}</h3>
                  </div>
                  <p className={`mt-1 text-xs ${FARM_UI.mutedText}`}>
                    Dos teléfonos modificaron este registro. Elige la versión correcta:
                  </p>

                  <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <div className={`p-4 ${FARM_UI.cardSoft}`}>
                      <p className={`text-xs font-extrabold uppercase ${FARM_UI.mutedText}`}>
                        Versión de este teléfono
                      </p>
                      <p className={`mt-0.5 text-xs ${FARM_UI.mutedText}`}>
                        Por: {c.localRecord.autor}
                      </p>
                      <div className="mt-3 space-y-1 text-xs">
                        {localFields.map((f) => (
                          <div key={f.label} className="flex justify-between gap-2">
                            <span className={FARM_UI.mutedText}>{f.label}:</span>
                            <span className="font-semibold text-[#3B2314] tabular-nums-mono dark:text-[#FFF4E2]">
                              {f.value}
                            </span>
                          </div>
                        ))}
                      </div>
                      <button
                        type="button"
                        onClick={() => handleResolveConflict(c, 'local')}
                        className={`mt-4 w-full ${FARM_UI.btnPrimary}`}
                      >
                        Dejar versión local
                      </button>
                    </div>

                    <div className={`p-4 ${FARM_UI.cardSoft}`}>
                      <p className={`text-xs font-extrabold uppercase ${FARM_UI.mutedText}`}>
                        Versión recibida
                      </p>
                      <p className={`mt-0.5 text-xs ${FARM_UI.mutedText}`}>
                        Por: {c.remoteRecord.autor}
                      </p>
                      <div className="mt-3 space-y-1 text-xs">
                        {remoteFields.map((f) => (
                          <div key={f.label} className="flex justify-between gap-2">
                            <span className={FARM_UI.mutedText}>{f.label}:</span>
                            <span className="font-semibold text-[#3B2314] tabular-nums-mono dark:text-[#FFF4E2]">
                              {f.value}
                            </span>
                          </div>
                        ))}
                      </div>
                      <button
                        type="button"
                        onClick={() => handleResolveConflict(c, 'remote')}
                        className={`mt-4 w-full ${FARM_UI.btnSecondary}`}
                      >
                        Usar versión recibida
                      </button>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      <QrScannerModal
        open={showQrScanner !== null}
        title={showQrScanner === 'join' ? 'Escanear QR de la granja' : 'Escanear QR cercano'}
        onScan={(text) => {
          const mode = showQrScanner;
          setShowQrScanner(null);
          if (mode === 'join') handleJoinCodeSubmit(text);
          else handleRtcIncomingSignal(text);
        }}
        onClose={() => setShowQrScanner(null)}
      />
    </div>
  );
};
