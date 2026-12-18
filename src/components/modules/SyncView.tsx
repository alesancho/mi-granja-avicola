import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Cloud,
  CloudOff,
  History,
  RefreshCw,
  UploadCloud,
} from 'lucide-react';
import {
  AppSettings,
  CloudMigrationState,
  CloudSyncState,
  CloudUsageStats,
  SyncConflict,
  UserProfile,
} from '../../types/farm';
import { getSavedMigrationState, queueCloudSyncMutation } from '../../services/firebaseSync';
import { db } from '../../db/dexieDb';
import { formatCOP, formatDateTimeCO, formatInteger, formatNumber } from '../../utils/formatters';
import { nextHlc } from '../../utils/hlc';
import { filterConflictsForRole } from '../../utils/roleAccess';
import { FARM_UI } from '../../theme/farmTheme';
import { HenNestIllustration } from '../ui/FarmIllustrations';
import { HelpButton } from '../ui/TutorialModal';

interface SyncViewProps {
  initialSection?: 'sincronizar' | 'conflictos';
  settings: AppSettings;
  activeUser: UserProfile;
  unsyncedCount: number;
  conflictos: SyncConflict[];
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
  const [busy, setBusy] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [migrationState, setMigrationState] = useState<CloudMigrationState | null>(null);
  const [migratingCloud, setMigratingCloud] = useState(false);
  const [loadingHistory, setLoadingHistory] = useState(false);

  useEffect(() => {
    setTab(initialSection);
  }, [initialSection]);

  useEffect(() => {
    if (isAdmin) {
      getSavedMigrationState().then(setMigrationState).catch(() => {});
    }
  }, [isAdmin]);

  const activeConflicts = filterConflictsForRole(
    conflictos.filter((c) => !c.resueltoEn),
    activeUser.rol
  );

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
    await queueCloudSyncMutation(conflict.tabla, conflict.registroId, settings.granjaId, 'upsert');
    await onDataChanged();
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className={`text-xl sm:text-2xl ${FARM_UI.headingText}`}>
            Sincronización en la nube
          </h1>
          <p className={`text-sm ${FARM_UI.mutedText}`}>
            Sincronización automática en tiempo real con Firebase para todos los teléfonos autorizados de la granja
          </p>
        </div>
        <HelpButton
          title="Sincronización en la nube"
          body="Cuando tienes internet, tus cambios se envían automáticamente a la nube y los demás teléfonos autorizados los reciben al instante. Sin señal, la app guarda todo en el teléfono y lo sube al reconectar."
        />
      </div>

      {/* Pestañas Sincronizar / Conflictos */}
      <div className="inline-flex rounded-full border border-[#E8D9B8] bg-[#FFFFFF] p-1 dark:border-[#4A3625] dark:bg-[#261B12]">
        <button
          type="button"
          onClick={() => setTab('sincronizar')}
          className={`min-h-[44px] rounded-full px-4 text-sm font-bold transition-colors ${
            tab === 'sincronizar'
              ? 'bg-[#1F4A2A] text-white dark:bg-[#2B6A3B]'
              : 'text-[#5E4630] dark:text-[#DFCEB4]'
          }`}
        >
          Sincronizar
        </button>
        <button
          type="button"
          onClick={() => setTab('conflictos')}
          className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-full px-4 text-sm font-bold transition-colors ${
            tab === 'conflictos'
              ? 'bg-[#1F4A2A] text-white dark:bg-[#2B6A3B]'
              : 'text-[#5E4630] dark:text-[#DFCEB4]'
          }`}
        >
          Conflictos
          {activeConflicts.length > 0 && (
            <span className="rounded-full bg-[#F2A81D] px-2 py-0.5 text-[13px] font-extrabold text-[#2B1D10]">
              {activeConflicts.length}
            </span>
          )}
        </button>
      </div>

      {errorMsg && (
        <div className={`px-4 py-3 text-sm font-semibold ${FARM_UI.alertDanger}`}>
          {errorMsg}
        </div>
      )}
      {statusMsg && (
        <div className={`px-4 py-3 text-sm font-semibold ${FARM_UI.alertSuccess}`}>
          {statusMsg}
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
                  <CloudOff className="h-5 w-5 text-[#8A5300] dark:text-[#F5B536]" strokeWidth={2} />
                ) : (
                  <Cloud className="h-5 w-5 text-[#1F4A2A] dark:text-[#7CD481]" strokeWidth={2} />
                )}
                <h2 className={`text-base ${FARM_UI.headingText}`}>
                  Sincronización en tiempo real con la nube (Firebase)
                </h2>
              </div>
              <span
                className={`rounded-full px-3 py-1 text-[13px] font-extrabold ${
                  cloudSyncState?.status === 'connected'
                    ? 'bg-[#EAF5EB] text-[#2E7D32] dark:bg-[#1B341E] dark:text-[#A8E6AC]'
                    : cloudSyncState?.status === 'quota_exceeded'
                    ? 'bg-[#FDECEB] text-[#B3261E] dark:bg-[#4A1D19] dark:text-[#FFDAD6]'
                    : 'bg-[#FFF1D6] text-[#8A5300] dark:bg-[#3D290D] dark:text-[#FFD27D]'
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
                  className={`${FARM_UI.btnPrimary} !min-h-[46px] text-sm`}
                >
                  <RefreshCw className="h-4 w-4" strokeWidth={2} />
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
                  className={`${FARM_UI.btnSecondary} !min-h-[46px] text-sm`}
                >
                  <History className="h-4 w-4" strokeWidth={2} />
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
                  <UploadCloud className="h-5 w-5 text-[#1F4A2A] dark:text-[#7CD481]" strokeWidth={2} />
                  <h2 className={`text-base ${FARM_UI.headingText}`}>
                    Subir mis datos locales a la nube
                  </h2>
                </div>
                {migrationState?.completedAt && (
                  <span className="rounded-full bg-[#EAF5EB] px-3 py-1 text-[13px] font-extrabold text-[#2E7D32] dark:bg-[#1B341E] dark:text-[#A8E6AC]">
                    Migración completa
                  </span>
                )}
              </div>

              <p className={`mt-1 text-[13px] ${FARM_UI.mutedText}`}>
                Sube todo el historial de este teléfono en lotes seguros (400 docs/lote, máx. 15.000 escrituras/día en plan gratuito). Si se pausa por límite diario, puedes reanudarla al día siguiente desde donde quedó.
              </p>

              {migrationState && migrationState.totalDocs > 0 && (
                <div className={`mt-3 space-y-2 p-3.5 text-[13px] ${FARM_UI.cardSoft}`}>
                  <div className="flex items-center justify-between font-bold text-[#2B1D10] dark:text-[#FFF8EC]">
                    <span>
                      Progreso: {formatInteger(migrationState.uploadedDocs)} /{' '}
                      {formatInteger(migrationState.totalDocs)} documentos (lotes{' '}
                      {migrationState.batchesDone}/{migrationState.totalBatches})
                    </span>
                    <span className="tabular-nums">
                      {Math.round(
                        (migrationState.uploadedDocs / Math.max(1, migrationState.totalDocs)) * 100
                      )}
                      %
                    </span>
                  </div>
                  <div className="h-2.5 w-full overflow-hidden rounded-full bg-[#E8D9B8] dark:bg-[#4A3625]">
                    <div
                      className="h-full bg-[#1F4A2A] transition-all dark:bg-[#7CD481]"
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
                    <p className="rounded-xl bg-[#FFF1D6] px-3 py-2 font-bold text-[#8A5300] dark:bg-[#3D290D] dark:text-[#FFD27D]">
                      Pausada por límite diario del plan gratuito. Reanuda a partir de{' '}
                      {migrationState.pausedForQuotaUntilDate}.
                    </p>
                  )}

                  {migrationState.parity && (
                    <div className={`mt-2 p-3 ${FARM_UI.alertSuccess}`}>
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
                  className={`${FARM_UI.btnPrimary} !min-h-[46px] text-sm`}
                >
                  <UploadCloud className="h-4 w-4" strokeWidth={2} />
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
        </div>
      ) : (
        /* Pantalla Conflictos lado a lado */
        <div className="space-y-4">
          {activeConflicts.length === 0 ? (
            <div className={`p-8 text-center ${FARM_UI.card}`}>
              <HenNestIllustration className="mx-auto mb-2 h-28 w-36" />
              <CheckCircle2 className="mx-auto h-7 w-7 text-[#2E7D32] dark:text-[#7CD481]" strokeWidth={2} />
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
                    className={`border-2 p-5 ${FARM_UI.alertDanger}`}
                  >
                    <div className="flex items-center gap-2">
                      <AlertTriangle className="h-5 w-5 shrink-0" strokeWidth={2} />
                      <h3 className="font-display text-base font-extrabold">{c.etiqueta}</h3>
                    </div>
                    <p className="mt-2 text-sm font-semibold">{detalle}</p>
                    <p className="mt-1 text-[13px] opacity-95">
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
                    className={`border-2 p-5 ${FARM_UI.alertDanger}`}
                  >
                    <div className="flex items-center gap-2">
                      <AlertTriangle className="h-5 w-5 shrink-0" strokeWidth={2} />
                      <h3 className="font-display text-base font-extrabold">{c.etiqueta}</h3>
                    </div>
                    <p className="mt-2 text-sm font-semibold">{detalle}</p>
                    {saldoStr && (
                      <p className="mt-1 text-[13px] font-bold tabular-nums">
                        Saldo actual calculado: {saldoStr}
                      </p>
                    )}
                    <p className="mt-1 text-[13px] opacity-95">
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
                    className={`border-2 p-5 ${FARM_UI.alertWarning}`}
                  >
                    <div className="flex items-center gap-2">
                      <AlertTriangle className="h-5 w-5 shrink-0 text-[#8A5300] dark:text-[#F5B536]" strokeWidth={2} />
                      <h3 className="font-display text-base font-extrabold">{c.etiqueta}</h3>
                    </div>
                    <p className="mt-2 text-sm font-semibold">{detalle}</p>
                    <p className="mt-1 text-[13px] opacity-95">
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
                  className={`border-2 p-5 ${FARM_UI.card} !border-[#E5B85C] dark:!border-[#F5B536]/60`}
                >
                  <div className="flex items-center gap-2 text-[#8A5300] dark:text-[#FFD27D]">
                    <AlertTriangle className="h-5 w-5" strokeWidth={2} />
                    <h3 className="font-display text-base font-extrabold">{c.etiqueta}</h3>
                  </div>
                  <p className={`mt-1 text-[13px] ${FARM_UI.mutedText}`}>
                    Dos teléfonos modificaron este registro. Elige la versión correcta:
                  </p>

                  <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <div className={`p-4 ${FARM_UI.cardSoft}`}>
                      <p className={`text-[13px] font-extrabold uppercase ${FARM_UI.mutedText}`}>
                        Versión de este teléfono
                      </p>
                      <p className={`mt-0.5 text-[13px] ${FARM_UI.mutedText}`}>
                        Por: {c.localRecord.autor}
                      </p>
                      <div className="mt-3 space-y-1 text-[13px]">
                        {localFields.map((f) => (
                          <div key={f.label} className="flex justify-between gap-2">
                            <span className={FARM_UI.mutedText}>{f.label}:</span>
                            <span className="font-semibold text-[#2B1D10] tabular-nums dark:text-[#FFF8EC]">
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
                      <p className={`text-[13px] font-extrabold uppercase ${FARM_UI.mutedText}`}>
                        Versión recibida
                      </p>
                      <p className={`mt-0.5 text-[13px] ${FARM_UI.mutedText}`}>
                        Por: {c.remoteRecord.autor}
                      </p>
                      <div className="mt-3 space-y-1 text-[13px]">
                        {remoteFields.map((f) => (
                          <div key={f.label} className="flex justify-between gap-2">
                            <span className={FARM_UI.mutedText}>{f.label}:</span>
                            <span className="font-semibold text-[#2B1D10] tabular-nums dark:text-[#FFF8EC]">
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

      <div className="hidden" aria-hidden="true" />
    </div>
  );
};
