import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Check,
  CheckCircle2,
  Cloud,
  CloudDownload,
  CloudOff,
  Copy,
  Database,
  RefreshCw,
  RotateCcw,
  Scale,
  ShieldAlert,
  Smartphone,
  UploadCloud,
  Wrench,
  XCircle,
} from 'lucide-react';
import { isDexieMemoryFallback } from '../../db/dexieDb';
import {
  CloudTechnicalError,
  formatTechnicalErrorText,
  getLastCloudError,
  getLastFullDownloadAt,
  getLastSuccessfulSync,
  isFirestoreUsingMemoryCache,
  subscribeLastCloudError,
  subscribeLastFullDownloadAt,
  subscribeLastSuccessfulSync,
} from '../../firebase/firebaseApp';
import {
  APP_VERSION,
  AppUpdateState,
  applyAppUpdate,
  checkForAppUpdate,
  getAppUpdateState,
  subscribeAppUpdate,
} from '../../services/appUpdate';
import { fetchCloudLotesCountFromServer } from '../../services/firebaseSync';
import { FARM_UI } from '../../theme/farmTheme';
import { AppSettings, CloudSyncState, UserProfile } from '../../types/farm';
import { BodegaVerificationReport } from '../../utils/bodegaVerification';
import {
  OneByOneUploadResult,
  PendingUploadDiagnosticReport,
} from '../../utils/cloudRuleValidator';
import { formatDiagnosticReport, summarizeUserAgent } from '../../utils/browserCompat';
import { formatDateTimeCO, formatInteger, formatPanalesYHuevos } from '../../utils/formatters';
import { LastModifierSummary } from '../../utils/syncFreshness';
import { ConfirmModal } from '../ui/ConfirmModal';

interface SyncStatusViewProps {
  settings: AppSettings;
  activeUser: UserProfile;
  authEmail: string | null;
  cloudSyncState: CloudSyncState;
  unsyncedCount: number;
  localLotesCount: number;
  compatWarning: string | null;
  lastModifiers?: LastModifierSummary[];
  huevosPorPanal?: number;
  onVerifyBodegaSaldo?: () => Promise<BodegaVerificationReport>;
  onDiagnosePendingUploads?: () => Promise<PendingUploadDiagnosticReport>;
  onUploadPendingOneByOne?: (
    onProgress: (p: { done: number; total: number; currentPath: string }) => void
  ) => Promise<OneByOneUploadResult>;
  onDownloadAllFromCloud: () => Promise<void>;
  onClearLocalAndReload: () => Promise<void>;
  onToast: (msg: string) => void;
}

async function copyTextWithFallback(text: string): Promise<boolean> {
  try {
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Continuar al fallback textarea para WebViews antiguos
  }
  try {
    const el = document.createElement('textarea');
    el.value = text;
    el.setAttribute('readonly', '');
    el.style.position = 'fixed';
    el.style.left = '-9999px';
    document.body.appendChild(el);
    el.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(el);
    return ok;
  } catch {
    return false;
  }
}

export const SyncStatusView: React.FC<SyncStatusViewProps> = ({
  settings,
  activeUser,
  authEmail,
  cloudSyncState,
  unsyncedCount,
  localLotesCount,
  compatWarning,
  lastModifiers = [],
  huevosPorPanal = 30,
  onVerifyBodegaSaldo,
  onDiagnosePendingUploads,
  onUploadPendingOneByOne,
  onDownloadAllFromCloud,
  onClearLocalAndReload,
  onToast,
}) => {
  const [lastError, setLastError] = useState<CloudTechnicalError | null>(() => getLastCloudError());
  const [lastSyncAt, setLastSyncAt] = useState<string | null>(
    () => getLastSuccessfulSync() || cloudSyncState.lastSyncedAt || null
  );
  const [lastFullDownloadAt, setLastFullDownloadAt] = useState<string | null>(() =>
    getLastFullDownloadAt()
  );
  const [appUpdate, setAppUpdate] = useState<AppUpdateState>(() => getAppUpdateState());
  const [checkingUpdate, setCheckingUpdate] = useState(false);
  const [cloudLotesState, setCloudLotesState] = useState<{
    status: 'loading' | 'loaded' | 'error';
    count: number | null;
    errorText: string | null;
  }>({
    status: 'loading',
    count: null,
    errorText: null,
  });
  const [downloadingAll, setDownloadingAll] = useState(false);
  const [verifyingBodega, setVerifyingBodega] = useState(false);
  const [bodegaReport, setBodegaReport] = useState<BodegaVerificationReport | null>(null);
  const [verifyBodegaError, setVerifyBodegaError] = useState<string | null>(null);
  const [diagnosingPending, setDiagnosingPending] = useState(false);
  const [pendingDiagReport, setPendingDiagReport] =
    useState<PendingUploadDiagnosticReport | null>(null);
  const [uploadingOneByOne, setUploadingOneByOne] = useState(false);
  const [uploadOneByOneProgress, setUploadOneByOneProgress] = useState<{
    done: number;
    total: number;
    currentPath: string;
  } | null>(null);
  const [uploadOneByOneResult, setUploadOneByOneResult] =
    useState<OneByOneUploadResult | null>(null);
  const [uploadOneByOneError, setUploadOneByOneError] = useState<string | null>(null);
  const [confirmOverwriteUnsynced, setConfirmOverwriteUnsynced] = useState(false);
  const [confirmClearLocal, setConfirmClearLocal] = useState(false);
  const [clearingLocal, setClearingLocal] = useState(false);
  const [copiedError, setCopiedError] = useState(false);
  const [copiedReport, setCopiedReport] = useState(false);

  useEffect(() => {
    const unsubErr = subscribeLastCloudError((err) => setLastError(err));
    const unsubSync = subscribeLastSuccessfulSync((iso) => {
      if (iso) setLastSyncAt(iso);
    });
    const unsubFull = subscribeLastFullDownloadAt((iso) => {
      if (iso) setLastFullDownloadAt(iso);
    });
    const unsubUpd = subscribeAppUpdate((st) => setAppUpdate(st));
    return () => {
      unsubErr();
      unsubSync();
      unsubFull();
      unsubUpd();
    };
  }, []);

  useEffect(() => {
    if (cloudSyncState.lastSyncedAt && !lastSyncAt) {
      setLastSyncAt(cloudSyncState.lastSyncedAt);
    }
  }, [cloudSyncState.lastSyncedAt, lastSyncAt]);

  const loadCloudLotesCount = useCallback(async () => {
    if (!settings.granjaId) {
      setCloudLotesState({
        status: 'error',
        count: null,
        errorText: 'No hay un código de granja asignado.',
      });
      return;
    }
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      setCloudLotesState({
        status: 'error',
        count: null,
        errorText: 'Sin conexión a internet en este teléfono.',
      });
      return;
    }
    setCloudLotesState({ status: 'loading', count: null, errorText: null });
    try {
      const count = await fetchCloudLotesCountFromServer(settings.granjaId);
      setCloudLotesState({ status: 'loaded', count, errorText: null });
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err || 'Error consultando la nube');
      setCloudLotesState({ status: 'error', count: null, errorText: msg });
    }
  }, [settings.granjaId]);

  useEffect(() => {
    void loadCloudLotesCount();
  }, [loadCloudLotesCount]);

  const isOnlineBrowser = typeof navigator === 'undefined' ? true : navigator.onLine;
  const isConnected =
    isOnlineBrowser &&
    cloudSyncState.status !== 'offline_pending' &&
    cloudSyncState.status !== 'unauthenticated';

  const lastSyncedLabel = lastSyncAt ? formatDateTimeCO(lastSyncAt) : 'Sin registro aún';
  const lastFullDownloadLabel = lastFullDownloadAt
    ? formatDateTimeCO(lastFullDownloadAt)
    : 'Sin descarga completa aún';
  const pendingUploadCount = cloudSyncState.pendingCount;
  const lastErrorText = formatTechnicalErrorText(lastError);
  const browserSummary = useMemo(() => summarizeUserAgent(), []);
  const usingTempMemory = isFirestoreUsingMemoryCache() || isDexieMemoryFallback();
  const memoryModeLabel = usingTempMemory
    ? 'Memoria temporal (IndexedDB no disponible)'
    : 'Memoria local persistente (IndexedDB)';

  const cloudLotesLabel =
    cloudLotesState.status === 'loading'
      ? 'Consultando servidor…'
      : cloudLotesState.status === 'loaded' && cloudLotesState.count !== null
      ? formatInteger(cloudLotesState.count)
      : `No disponible (${cloudLotesState.errorText || 'sin respuesta'})`;

  const handleVerifyBodegaSaldo = useCallback(async () => {
    if (!onVerifyBodegaSaldo) return;
    setVerifyingBodega(true);
    setVerifyBodegaError(null);
    try {
      const report = await onVerifyBodegaSaldo();
      setBodegaReport(report);
      onToast(
        report.allMatch
          ? 'Saldo de bodega verificado: coincide al 100 % con el servidor.'
          : 'Se encontraron diferencias entre este teléfono y el servidor.'
      );
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'No se pudo consultar el saldo de bodega en el servidor.';
      setVerifyBodegaError(msg);
    } finally {
      setVerifyingBodega(false);
    }
  }, [onToast, onVerifyBodegaSaldo]);

  const handleDiagnosePending = useCallback(async () => {
    if (!onDiagnosePendingUploads) return;
    setDiagnosingPending(true);
    setUploadOneByOneError(null);
    try {
      const report = await onDiagnosePendingUploads();
      setPendingDiagReport(report);
      onToast(
        `Diagnóstico listo: ${report.totalWriteTargets} documentos revisados.`
      );
    } catch (err) {
      setUploadOneByOneError(
        err instanceof Error ? err.message : 'No se pudo analizar la cola pendiente.'
      );
    } finally {
      setDiagnosingPending(false);
    }
  }, [onDiagnosePendingUploads, onToast]);

  const handleUploadOneByOne = useCallback(async () => {
    if (!onUploadPendingOneByOne) return;
    setUploadingOneByOne(true);
    setUploadOneByOneError(null);
    setUploadOneByOneResult(null);
    setUploadOneByOneProgress({ done: 0, total: Math.max(1, pendingUploadCount), currentPath: '' });
    try {
      const res = await onUploadPendingOneByOne((p) => setUploadOneByOneProgress(p));
      setUploadOneByOneResult(res);
      if (onDiagnosePendingUploads) {
        const nextDiag = await onDiagnosePendingUploads().catch(() => null);
        if (nextDiag) setPendingDiagReport(nextDiag);
      }
      onToast(
        res.failedCount === 0 && !res.abortedByQuotaOrOffline
          ? `Subida completada: ${res.uploadedCount} subidos, ${res.skippedAlreadySyncedCount} ya sincronizados.`
          : `Subida terminada con ${res.uploadedCount} subidos y ${res.failedCount} rechazados.`
      );
    } catch (err) {
      setUploadOneByOneError(
        err instanceof Error ? err.message : 'No se pudo ejecutar la subida uno por uno.'
      );
    } finally {
      setUploadingOneByOne(false);
      setUploadOneByOneProgress(null);
    }
  }, [onDiagnosePendingUploads, onToast, onUploadPendingOneByOne, pendingUploadCount]);

  const runDownloadAll = async () => {
    setDownloadingAll(true);
    try {
      await onDownloadAllFromCloud();
      await loadCloudLotesCount();
      if (bodegaReport && onVerifyBodegaSaldo) {
        const refreshed = await onVerifyBodegaSaldo().catch(() => null);
        if (refreshed) {
          setBodegaReport(refreshed);
          setVerifyBodegaError(null);
        }
      }
    } finally {
      setDownloadingAll(false);
    }
  };

  const handlePressDownloadAll = () => {
    if (unsyncedCount > 0) {
      setConfirmOverwriteUnsynced(true);
      return;
    }
    void runDownloadAll();
  };

  const handleCopyError = async () => {
    const ok = await copyTextWithFallback(lastErrorText);
    if (ok) {
      setCopiedError(true);
      onToast('Error técnico copiado.');
      setTimeout(() => setCopiedError(false), 2500);
    } else {
      onToast('No se pudo copiar automáticamente; selecciona el texto manualmente.');
    }
  };

  const handleCopyDiagnostic = async () => {
    const report = formatDiagnosticReport({
      email: authEmail,
      rol: activeUser.rol,
      granjaNombre: settings.granjaNombre,
      farmId: settings.granjaId,
      isConnected,
      lastSyncedLabel,
      pendingCount: unsyncedCount,
      localLotesCount,
      cloudLotesLabel,
      lastErrorText,
      browserSummary,
      memoryModeLabel,
      compatWarning,
    });
    const ok = await copyTextWithFallback(report);
    if (ok) {
      setCopiedReport(true);
      onToast('Diagnóstico copiado. Ya puedes pegarlo en WhatsApp.');
      setTimeout(() => setCopiedReport(false), 3000);
    } else {
      onToast('No se pudo copiar el diagnóstico automáticamente.');
    }
  };

  return (
    <div className="space-y-4 pb-6">
      <div>
        <h1 className={`text-2xl ${FARM_UI.headingText}`}>Estado de sincronización</h1>
        <p className={`mt-1 text-base ${FARM_UI.mutedText}`}>
          Revisa la conexión con la nube, tus lotes y herramientas de recuperación.
        </p>
      </div>

      {compatWarning && (
        <div
          role="alert"
          className={`${FARM_UI.alertDanger} flex items-start gap-3 rounded-[16px] border-2 border-[#B3261E] p-4 dark:border-[#F27C74]`}
        >
          <ShieldAlert className="mt-0.5 h-6 w-6 shrink-0" strokeWidth={2} />
          <p className="text-base font-bold leading-snug">{compatWarning}</p>
        </div>
      )}

      {/* Estado general de conexión */}
      <div className={`p-5 ${FARM_UI.card}`}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div
              className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl ${
                isConnected
                  ? 'bg-[#EAF5EB] text-[#1F4A2A] dark:bg-[#1B341E] dark:text-[#7CD481]'
                  : 'bg-[#FDECEB] text-[#B3261E] dark:bg-[#4A1D19] dark:text-[#FFDAD6]'
              }`}
            >
              {isConnected ? (
                <Cloud className="h-6 w-6" strokeWidth={2} />
              ) : (
                <CloudOff className="h-6 w-6" strokeWidth={2} />
              )}
            </div>
            <div>
              <p className={`text-sm font-bold uppercase tracking-wide ${FARM_UI.mutedText}`}>
                Estado actual
              </p>
              <p className="font-display text-2xl font-extrabold text-[#2B1D10] dark:text-[#FFF8EC]">
                {isConnected ? 'Conectado' : 'Sin conexión'}
              </p>
            </div>
          </div>
          <span
            className={`rounded-full px-3.5 py-1.5 text-sm font-extrabold ${
              isConnected
                ? 'bg-[#EAF5EB] text-[#1F4A2A] dark:bg-[#1B341E] dark:text-[#A8E6AC]'
                : 'bg-[#FFF1D6] text-[#8A5300] dark:bg-[#3D290D] dark:text-[#FFD27D]'
            }`}
          >
            {cloudSyncState.status === 'syncing'
              ? 'Sincronizando…'
              : pendingUploadCount > 0
              ? `${formatInteger(pendingUploadCount)} pendientes de subir`
              : 'Al día'}
          </span>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="rounded-2xl border border-[#E8D9B8] bg-[#FFFDF7] p-4 dark:border-[#4A3625] dark:bg-[#1A120B]">
            <p className={`text-sm font-semibold ${FARM_UI.mutedText}`}>
              Última sincronización
            </p>
            <p className="mt-0.5 text-base font-extrabold text-[#2B1D10] dark:text-[#FFF8EC]">
              {lastSyncedLabel}
            </p>
          </div>
          <div className="rounded-2xl border border-[#E8D9B8] bg-[#FFFDF7] p-4 dark:border-[#4A3625] dark:bg-[#1A120B]">
            <p className={`text-sm font-semibold ${FARM_UI.mutedText}`}>
              Última descarga completa
            </p>
            <p className="mt-0.5 text-base font-extrabold text-[#2B1D10] dark:text-[#FFF8EC]">
              {lastFullDownloadLabel}
            </p>
          </div>
          <div className="rounded-2xl border border-[#E8D9B8] bg-[#FFFDF7] p-4 dark:border-[#4A3625] dark:bg-[#1A120B]">
            <p className={`text-sm font-semibold ${FARM_UI.mutedText}`}>
              Registros pendientes de subir
            </p>
            <p className="mt-0.5 font-display text-2xl font-extrabold tabular-nums text-[#2B1D10] dark:text-[#FFF8EC]">
              {formatInteger(pendingUploadCount)}
            </p>
          </div>
        </div>

        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#E8D9B8] bg-[#FFFDF7] px-4 py-3 dark:border-[#4A3625] dark:bg-[#1A120B]">
          <div>
            <p className={`text-sm font-semibold ${FARM_UI.mutedText}`}>Versión de la app</p>
            <p className="font-mono text-base font-extrabold text-[#2B1D10] dark:text-[#FFF8EC]">
              v{APP_VERSION}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {appUpdate.updateAvailable ? (
              <button
                type="button"
                disabled={appUpdate.updating}
                onClick={() => void applyAppUpdate(false)}
                className={`${FARM_UI.btnPrimary} !min-h-[44px] !px-4 text-sm`}
              >
                <RefreshCw
                  className={`h-4 w-4 ${appUpdate.updating ? 'animate-spin' : ''}`}
                  strokeWidth={2}
                />
                {appUpdate.updating ? 'Actualizando…' : 'Actualizar ahora'}
              </button>
            ) : (
              <button
                type="button"
                disabled={checkingUpdate}
                onClick={async () => {
                  setCheckingUpdate(true);
                  try {
                    const st = await checkForAppUpdate();
                    if (st.updateAvailable) {
                      onToast('Hay una versión nueva disponible.');
                    } else {
                      onToast(`Estás usando la versión más reciente (v${APP_VERSION}).`);
                    }
                  } finally {
                    setCheckingUpdate(false);
                  }
                }}
                className={`${FARM_UI.btnSecondary} !min-h-[44px] !px-3.5 text-sm`}
              >
                <RefreshCw
                  className={`h-4 w-4 ${checkingUpdate ? 'animate-spin' : ''}`}
                  strokeWidth={2}
                />
                {checkingUpdate ? 'Revisando…' : 'Buscar versión'}
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Cuenta, rol y granja */}
      <div className={`space-y-4 p-5 ${FARM_UI.card}`}>
        <div>
          <p className={`text-sm font-semibold ${FARM_UI.mutedText}`}>Cuenta y rol</p>
          <p className="mt-0.5 break-all text-lg font-extrabold text-[#2B1D10] dark:text-[#FFF8EC]">
            {authEmail || 'Sin correo activo'}
          </p>
          <span
            className={`mt-2 inline-block rounded-full px-3.5 py-1 text-sm font-extrabold ${
              activeUser.rol === 'Administrador'
                ? 'bg-[#EAF5EB] text-[#1F4A2A] dark:bg-[#1B341E] dark:text-[#A8E6AC]'
                : 'bg-[#FFF1D6] text-[#8A5300] dark:bg-[#3D290D] dark:text-[#FFD27D]'
            }`}
          >
            Rol: {activeUser.rol}
          </span>
        </div>

        <div className="border-t border-[#E8D9B8] pt-4 dark:border-[#4A3625]">
          <p className={`text-sm font-semibold ${FARM_UI.mutedText}`}>Granja conectada</p>
          <p className="mt-0.5 text-lg font-extrabold text-[#2B1D10] dark:text-[#FFF8EC]">
            {settings.granjaNombre || 'Mi Granja Avícola'}
          </p>
          <p className="mt-1 font-mono text-base font-bold text-[#5E4630] select-all dark:text-[#F5B536]">
            Código: {settings.granjaId || 'Sin código'}
          </p>
        </div>
      </div>

      {/* Conteo de lotes local vs servidor */}
      <div className={`p-5 ${FARM_UI.card}`}>
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Database className="h-5 w-5 text-[#1F4A2A] dark:text-[#7CD481]" strokeWidth={2} />
            <h2 className={`text-lg ${FARM_UI.headingText}`}>Cantidad de lotes</h2>
          </div>
          <button
            type="button"
            onClick={() => void loadCloudLotesCount()}
            disabled={cloudLotesState.status === 'loading'}
            className={`${FARM_UI.btnSecondary} !min-h-[44px] !px-3.5 text-sm`}
          >
            <RefreshCw
              className={`h-4 w-4 ${cloudLotesState.status === 'loading' ? 'animate-spin' : ''}`}
              strokeWidth={2}
            />
            Consultar nube
          </button>
        </div>

        <div className="mt-4 grid grid-cols-2 gap-3">
          <div className="rounded-2xl border border-[#E8D9B8] bg-[#FFFDF7] p-4 dark:border-[#4A3625] dark:bg-[#1A120B]">
            <p className={`text-sm font-semibold ${FARM_UI.mutedText}`}>En este teléfono</p>
            <p className="mt-1 font-display text-3xl font-extrabold tabular-nums text-[#2B1D10] dark:text-[#FFF8EC]">
              {formatInteger(localLotesCount)}
            </p>
          </div>
          <div className="rounded-2xl border border-[#E8D9B8] bg-[#FFFDF7] p-4 dark:border-[#4A3625] dark:bg-[#1A120B]">
            <p className={`text-sm font-semibold ${FARM_UI.mutedText}`}>En la nube (servidor)</p>
            <p className="mt-1 font-display text-3xl font-extrabold tabular-nums text-[#2B1D10] dark:text-[#FFF8EC]">
              {cloudLotesState.status === 'loading'
                ? '…'
                : cloudLotesState.status === 'loaded' && cloudLotesState.count !== null
                ? formatInteger(cloudLotesState.count)
                : '—'}
            </p>
          </div>
        </div>

        {cloudLotesState.status === 'error' && cloudLotesState.errorText && (
          <p className={`${FARM_UI.alertDanger} mt-3 p-3 text-sm font-bold`}>
            No se pudo consultar la nube: {cloudLotesState.errorText}
          </p>
        )}
      </div>

      {/* Diagnóstico y subida individual 1 a 1 para registros pendientes rechazados */}
      {(onDiagnosePendingUploads || onUploadPendingOneByOne) && (
        <div className={`p-5 ${FARM_UI.card}`}>
          <div className="flex items-start gap-2.5">
            <Wrench
              className="mt-0.5 h-5 w-5 shrink-0 text-[#8A5300] dark:text-[#F5B536]"
              strokeWidth={2}
            />
            <div>
              <h2 className={`text-lg ${FARM_UI.headingText}`}>
                Revisar y subir pendientes uno por uno
              </h2>
              <p className={`mt-0.5 text-sm ${FARM_UI.mutedText}`}>
                Compara cada registro pendiente campo por campo contra las reglas de seguridad, corrige datos antiguos conservando cantidades, calidades y fechas originales (marcándolos como &ldquo;migrado&rdquo;) y sube uno por uno sin perder datos locales.
              </p>
            </div>
          </div>

          <div className="mt-4 flex flex-wrap gap-2.5">
            {onDiagnosePendingUploads && (
              <button
                type="button"
                disabled={diagnosingPending || uploadingOneByOne}
                onClick={() => void handleDiagnosePending()}
                className={`${FARM_UI.btnSecondary} !min-h-[48px] flex-1 px-4 text-sm`}
              >
                <Activity
                  className={`h-4 w-4 ${diagnosingPending ? 'animate-spin' : ''}`}
                  strokeWidth={2}
                />
                {diagnosingPending ? 'Analizando pendientes…' : 'Analizar pendientes vs reglas'}
              </button>
            )}
            {onUploadPendingOneByOne && (
              <button
                type="button"
                disabled={uploadingOneByOne || diagnosingPending || pendingUploadCount === 0}
                onClick={() => void handleUploadOneByOne()}
                className={`${FARM_UI.btnPrimary} !min-h-[48px] flex-1 px-4 text-sm`}
              >
                <UploadCloud
                  className={`h-4 w-4 ${uploadingOneByOne ? 'animate-bounce' : ''}`}
                  strokeWidth={2}
                />
                {uploadingOneByOne
                  ? 'Subiendo 1 por 1…'
                  : `Subir ${formatInteger(pendingUploadCount)} pendientes (1 por 1)`}
              </button>
            )}
          </div>

          {uploadOneByOneProgress && (
            <div className="mt-3 rounded-2xl border border-[#E8D9B8] bg-[#FFFDF7] p-3 dark:border-[#4A3625] dark:bg-[#1A120B]">
              <p className="text-xs font-extrabold text-[#2B1D10] dark:text-[#FFF8EC]">
                Procesando {formatInteger(uploadOneByOneProgress.done)} de{' '}
                {formatInteger(uploadOneByOneProgress.total)}…
              </p>
              {uploadOneByOneProgress.currentPath && (
                <p className={`mt-0.5 truncate font-mono text-xs ${FARM_UI.mutedText}`}>
                  {uploadOneByOneProgress.currentPath}
                </p>
              )}
            </div>
          )}

          {uploadOneByOneError && (
            <div className={`${FARM_UI.alertDanger} mt-3 p-3 text-sm font-bold`}>
              {uploadOneByOneError}
            </div>
          )}

          {pendingDiagReport && (
            <div className="mt-4 space-y-3 rounded-2xl border border-[#E8D9B8] bg-[#FFFDF7] p-3.5 text-sm dark:border-[#4A3625] dark:bg-[#1A120B]">
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                <div className="rounded-xl border border-[#E8D9B8] bg-white p-2.5 dark:border-[#4A3625] dark:bg-[#261B12]">
                  <p className={`text-xs font-semibold ${FARM_UI.mutedText}`}>Pendientes cola</p>
                  <p className="font-display text-xl font-extrabold tabular-nums">
                    {formatInteger(pendingDiagReport.totalOutboxItems)}
                  </p>
                </div>
                <div className="rounded-xl border border-[#E8D9B8] bg-white p-2.5 dark:border-[#4A3625] dark:bg-[#261B12]">
                  <p className={`text-xs font-semibold ${FARM_UI.mutedText}`}>Listos sin ajuste</p>
                  <p className="font-display text-xl font-extrabold tabular-nums text-[#1F4A2A] dark:text-[#7CD481]">
                    {formatInteger(pendingDiagReport.readyCount)}
                  </p>
                </div>
                <div className="rounded-xl border border-[#E8D9B8] bg-white p-2.5 dark:border-[#4A3625] dark:bg-[#261B12]">
                  <p className={`text-xs font-semibold ${FARM_UI.mutedText}`}>Corregibles al subir</p>
                  <p className="font-display text-xl font-extrabold tabular-nums text-[#8A5300] dark:text-[#F5B536]">
                    {formatInteger(pendingDiagReport.needsRepairCount)}
                  </p>
                </div>
                <div className="rounded-xl border border-[#E8D9B8] bg-white p-2.5 dark:border-[#4A3625] dark:bg-[#261B12]">
                  <p className={`text-xs font-semibold ${FARM_UI.mutedText}`}>Bloq. / No auto</p>
                  <p className="font-display text-xl font-extrabold tabular-nums text-[#B3261E] dark:text-[#FFDAD6]">
                    {formatInteger(
                      pendingDiagReport.blockedByRoleCount + pendingDiagReport.unfixableCount
                    )}
                  </p>
                </div>
              </div>

              <p className="text-xs font-bold text-[#2B1D10] dark:text-[#FFF8EC]">
                En <span className="font-mono">movimientos_huevo</span>:{' '}
                {formatInteger(pendingDiagReport.movimientosHuevoCount)} pendientes ·{' '}
                {formatInteger(pendingDiagReport.movimientosHuevoFailingCount)} con campos por
                ajustar o revisar.
              </p>

              {Object.keys(pendingDiagReport.byCollection).length > 0 && (
                <div className="divide-y divide-[#E8D9B8] rounded-xl border border-[#E8D9B8] bg-white text-xs dark:divide-[#4A3625] dark:border-[#4A3625] dark:bg-[#261B12]">
                  {Object.entries(pendingDiagReport.byCollection).map(([col, stats]) => (
                    <div key={col} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2">
                      <span className="font-mono font-bold text-[#2B1D10] dark:text-[#FFF8EC]">
                        {col}
                      </span>
                      <span className={FARM_UI.mutedText}>
                        Total: {stats.total} · Listos: {stats.ready} · Ajustar: {stats.needsRepair} · Error: {stats.blockedByRole + stats.unfixable}
                      </span>
                    </div>
                  ))}
                </div>
              )}

              {pendingDiagReport.items.some((it) => it.status !== 'ready') && (
                <div className="space-y-1.5">
                  <p className="text-xs font-extrabold text-[#5E4630] dark:text-[#DFCEB4]">
                    Muestra de registros con hallazgos (primeros 15):
                  </p>
                  <div className="max-h-56 space-y-1.5 overflow-y-auto pr-1 text-xs">
                    {pendingDiagReport.items
                      .filter((it) => it.status !== 'ready')
                      .slice(0, 15)
                      .map((it) => (
                        <div
                          key={`${it.outboxId}-${it.path}`}
                          className="rounded-xl border border-[#E8D9B8] bg-white p-2.5 dark:border-[#4A3625] dark:bg-[#261B12]"
                        >
                          <p className="font-mono font-bold text-[#2B1D10] dark:text-[#FFF8EC]">
                            {it.path}
                          </p>
                          <p className={`mt-0.5 ${FARM_UI.mutedText}`}>
                            {it.postRepairIssues.length > 0
                              ? it.postRepairIssues.map((x) => `${x.field}: ${x.message}`).join(' · ')
                              : it.rawIssues.length > 0
                              ? it.rawIssues.map((x) => `${x.field}: ${x.message}`).join(' · ')
                              : it.repairReasons.join(' · ')}
                          </p>
                        </div>
                      ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {uploadOneByOneResult && (
            <div className="mt-4 space-y-3 rounded-2xl border-2 border-[#C9B38C] bg-[#FFFDF7] p-3.5 text-sm dark:border-[#5C4531] dark:bg-[#1A120B]">
              <p className="font-extrabold text-[#2B1D10] dark:text-[#FFF8EC]">
                Resultado de subida 1 por 1 ({formatInteger(uploadOneByOneResult.totalItemsProcessed)}{' '}
                documentos procesados)
              </p>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 text-xs">
                <div className="rounded-xl bg-[#EAF5EB] p-2.5 text-[#1F4A2A] dark:bg-[#1B341E] dark:text-[#A8E6AC]">
                  <span className="block font-semibold">Subidos</span>
                  <span className="font-display text-lg font-extrabold tabular-nums">
                    {formatInteger(uploadOneByOneResult.uploadedCount)}
                  </span>
                </div>
                <div className="rounded-xl bg-[#FFF1D6] p-2.5 text-[#8A5300] dark:bg-[#3D290D] dark:text-[#FFD27D]">
                  <span className="block font-semibold">Migrados/corregidos</span>
                  <span className="font-display text-lg font-extrabold tabular-nums">
                    {formatInteger(uploadOneByOneResult.repairedAndMigratedCount)}
                  </span>
                </div>
                <div className="rounded-xl border border-[#E8D9B8] bg-white p-2.5 dark:border-[#4A3625] dark:bg-[#261B12]">
                  <span className="block font-semibold">Ya en nube (sin duplicar)</span>
                  <span className="font-display text-lg font-extrabold tabular-nums">
                    {formatInteger(uploadOneByOneResult.skippedAlreadySyncedCount)}
                  </span>
                </div>
                <div className="rounded-xl bg-[#FDECEB] p-2.5 text-[#B3261E] dark:bg-[#4A1D19] dark:text-[#FFDAD6]">
                  <span className="block font-semibold">Rechazados</span>
                  <span className="font-display text-lg font-extrabold tabular-nums">
                    {formatInteger(uploadOneByOneResult.failedCount)}
                  </span>
                </div>
              </div>

              {uploadOneByOneResult.abortedByQuotaOrOffline && (
                <p className={`${FARM_UI.alertWarning} p-2.5 text-xs font-bold`}>
                  Detenido temporalmente: {uploadOneByOneResult.abortedByQuotaOrOffline}
                </p>
              )}

              {uploadOneByOneResult.failures.length > 0 && (
                <div className="space-y-1.5">
                  <p className="text-xs font-extrabold text-[#B3261E] dark:text-[#FFDAD6]">
                    Detalle exacto de cada registro rechazado (conservados localmente):
                  </p>
                  <div className="max-h-60 space-y-1.5 overflow-y-auto pr-1 text-xs">
                    {uploadOneByOneResult.failures.map((f, idx) => (
                      <div
                        key={`${f.outboxId}-${idx}`}
                        className="rounded-xl border border-[#E5A9A4] bg-[#FDECEB] p-2.5 text-[#B3261E] dark:border-[#F27C74]/50 dark:bg-[#4A1D19] dark:text-[#FFDAD6]"
                      >
                        <p className="font-mono font-bold">{f.path}</p>
                        <p className="mt-0.5 font-semibold">{f.reason}</p>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {onVerifyBodegaSaldo && (
                <button
                  type="button"
                  disabled={verifyingBodega}
                  onClick={() => void handleVerifyBodegaSaldo()}
                  className={`${FARM_UI.btnSecondary} !min-h-[44px] w-full text-sm`}
                >
                  <Scale className="h-4 w-4" strokeWidth={2} />
                  Verificar saldo de bodega ahora
                </button>
              )}
            </div>
          )}
        </div>
      )}

      {/* Verificador de saldo de bodega: teléfono vs servidor */}
      {onVerifyBodegaSaldo && (
        <div className={`p-5 ${FARM_UI.card}`}>
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex items-start gap-2.5">
              <Scale
                className="mt-0.5 h-5 w-5 shrink-0 text-[#1F4A2A] dark:text-[#7CD481]"
                strokeWidth={2}
              />
              <div>
                <h2 className={`text-lg ${FARM_UI.headingText}`}>
                  Saldo de bodega: teléfono vs servidor
                </h2>
                <p className={`mt-0.5 text-sm ${FARM_UI.mutedText}`}>
                  Compara el saldo por calidad calculado en este teléfono con el del servidor sin modificar tus datos.
                </p>
              </div>
            </div>
          </div>

          <div className="mt-4 flex flex-wrap gap-2.5">
            <button
              type="button"
              disabled={verifyingBodega || downloadingAll}
              onClick={() => void handleVerifyBodegaSaldo()}
              className={`${FARM_UI.btnSecondary} !min-h-[48px] flex-1 px-4 text-sm`}
            >
              <RefreshCw
                className={`h-4 w-4 ${verifyingBodega ? 'animate-spin' : ''}`}
                strokeWidth={2}
              />
              {verifyingBodega ? 'Verificando saldo…' : 'Verificar saldo de bodega'}
            </button>

            <button
              type="button"
              disabled={downloadingAll || verifyingBodega}
              onClick={handlePressDownloadAll}
              className="inline-flex min-h-[48px] flex-1 items-center justify-center gap-2 rounded-[14px] bg-[#0B5D73] px-4 py-2.5 text-sm font-extrabold text-white shadow-sm transition-colors hover:bg-[#08495B] disabled:cursor-not-allowed disabled:opacity-60 dark:bg-[#13748F] dark:hover:bg-[#0E5B70]"
            >
              <CloudDownload
                className={`h-4 w-4 ${downloadingAll ? 'animate-bounce' : ''}`}
                strokeWidth={2}
              />
              {downloadingAll ? 'Descargando todo…' : 'Corregir descargando todo'}
            </button>
          </div>

          {verifyBodegaError && (
            <div className={`${FARM_UI.alertDanger} mt-3 p-3 text-sm font-bold`}>
              {verifyBodegaError}
            </div>
          )}

          {bodegaReport && (
            <div className="mt-4 space-y-3">
              {bodegaReport.allMatch ? (
                <div className="rounded-2xl border-2 border-[#2E7D32] bg-[#EAF5EB] p-3.5 text-sm text-[#1F4A2A] dark:border-[#7CD481] dark:bg-[#1B341E] dark:text-[#A8E6AC]">
                  <p className="flex items-center gap-2 font-extrabold">
                    <CheckCircle2 className="h-5 w-5 shrink-0" strokeWidth={2.2} />
                    Todo coincide: este teléfono y el servidor tienen el mismo saldo por calidad.
                  </p>
                  <p className="mt-1 text-xs opacity-90">
                    Verificado: {formatDateTimeCO(bodegaReport.verifiedAt)} · Total bodega:{' '}
                    {formatPanalesYHuevos(bodegaReport.totalLocalHuevos, huevosPorPanal)}
                  </p>
                </div>
              ) : (
                <div className={`${FARM_UI.alertDanger} border-2 p-3.5 text-sm`}>
                  <p className="flex items-center gap-2 font-extrabold">
                    <XCircle className="h-5 w-5 shrink-0" strokeWidth={2.2} />
                    Hay diferencias entre este teléfono y el servidor.
                  </p>
                  {bodegaReport.overallCauses.length > 0 && (
                    <ul className="mt-2 list-disc space-y-1 pl-5 text-xs font-semibold">
                      {bodegaReport.overallCauses.map((cause, idx) => (
                        <li key={idx}>{cause}</li>
                      ))}
                    </ul>
                  )}
                  <p className="mt-2 text-xs font-bold">
                    Usa &ldquo;Corregir descargando todo&rdquo; para igualar este teléfono con la nube.
                  </p>
                </div>
              )}

              <div className="divide-y divide-[#E8D9B8] rounded-2xl border border-[#E8D9B8] bg-[#FFFDF7] dark:divide-[#4A3625] dark:border-[#4A3625] dark:bg-[#1A120B]">
                {bodegaReport.rows.map((row) => (
                  <div key={row.calidad} className="px-3.5 py-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-bold text-[#2B1D10] dark:text-[#FFF8EC]">
                        {row.label}
                      </span>
                      {row.matches ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-[#EAF5EB] px-2.5 py-0.5 text-xs font-extrabold text-[#1F4A2A] dark:bg-[#1B341E] dark:text-[#A8E6AC]">
                          <CheckCircle2 className="h-3.5 w-3.5" strokeWidth={2.2} />
                          Coincide
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 rounded-full bg-[#FDECEB] px-2.5 py-0.5 text-xs font-extrabold text-[#B3261E] dark:bg-[#4A1D19] dark:text-[#FFDAD6]">
                          <XCircle className="h-3.5 w-3.5" strokeWidth={2.2} />
                          No coincide
                        </span>
                      )}
                    </div>

                    <div className="mt-1.5 grid grid-cols-2 gap-2 text-xs">
                      <div className="rounded-xl border border-[#E8D9B8]/70 bg-[#FFFFFF] px-2.5 py-1.5 dark:border-[#4A3625] dark:bg-[#261B12]">
                        <span className={`block font-semibold ${FARM_UI.mutedText}`}>Teléfono</span>
                        <span className="font-extrabold tabular-nums text-[#2B1D10] dark:text-[#FFF8EC]">
                          {formatPanalesYHuevos(row.localSaldo, huevosPorPanal)}
                        </span>
                      </div>
                      <div className="rounded-xl border border-[#E8D9B8]/70 bg-[#FFFFFF] px-2.5 py-1.5 dark:border-[#4A3625] dark:bg-[#261B12]">
                        <span className={`block font-semibold ${FARM_UI.mutedText}`}>Servidor</span>
                        <span className="font-extrabold tabular-nums text-[#2B1D10] dark:text-[#FFF8EC]">
                          {formatPanalesYHuevos(row.serverSaldo, huevosPorPanal)}
                        </span>
                      </div>
                    </div>

                    {!row.matches && row.probableCause && (
                      <p className="mt-1.5 text-xs font-bold text-[#B3261E] dark:text-[#FFDAD6]">
                        Causa probable: {row.probableCause}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Última persona que modificó cada tipo de dato */}
      {lastModifiers.length > 0 && (
        <div className={`p-5 ${FARM_UI.card}`}>
          <h2 className={`text-lg ${FARM_UI.headingText}`}>
            Último en modificar cada tipo de dato
          </h2>
          <p className={`mt-1 text-sm ${FARM_UI.mutedText}`}>
            Revisa quién subió el cambio más reciente en cada parte de la granja.
          </p>
          <div className="mt-3 divide-y divide-[#E8D9B8] rounded-2xl border border-[#E8D9B8] bg-[#FFFDF7] dark:divide-[#4A3625] dark:border-[#4A3625] dark:bg-[#1A120B]">
            {lastModifiers.map((row) => (
              <div
                key={row.key}
                className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 text-sm"
              >
                <span className="font-bold text-[#2B1D10] dark:text-[#FFF8EC]">{row.tipo}</span>
                <div className="text-right">
                  <p className="font-extrabold text-[#1F4A2A] dark:text-[#7CD481]">{row.autor}</p>
                  <p className={`text-xs ${FARM_UI.mutedText}`}>{row.horaLabel}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Último error técnico y dispositivo */}
      <div className={`space-y-4 p-5 ${FARM_UI.card}`}>
        <div>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Activity className="h-5 w-5 text-[#8A5300] dark:text-[#F5B536]" strokeWidth={2} />
              <h2 className={`text-lg ${FARM_UI.headingText}`}>Último error técnico</h2>
            </div>
            <button
              type="button"
              onClick={() => void handleCopyError()}
              className={`${FARM_UI.btnSecondary} !min-h-[44px] !px-3.5 text-sm`}
            >
              {copiedError ? (
                <Check className="h-4 w-4 text-[#1F4A2A] dark:text-[#7CD481]" strokeWidth={2} />
              ) : (
                <Copy className="h-4 w-4" strokeWidth={2} />
              )}
              {copiedError ? 'Copiado' : 'Copiar error'}
            </button>
          </div>
          <pre className="mt-2.5 overflow-x-auto whitespace-pre-wrap break-words rounded-2xl border border-[#E8D9B8] bg-[#FFFDF7] p-3.5 font-mono text-sm text-[#2B1D10] select-all dark:border-[#4A3625] dark:bg-[#1A120B] dark:text-[#FFF8EC]">
            {lastErrorText}
          </pre>
          {lastError?.timestamp && (
            <p className={`mt-1.5 text-sm ${FARM_UI.mutedText}`}>
              Ocurrió: {formatDateTimeCO(lastError.timestamp)}
            </p>
          )}
        </div>

        <div className="border-t border-[#E8D9B8] pt-4 dark:border-[#4A3625]">
          <div className="flex items-center gap-2">
            <Smartphone className="h-5 w-5 text-[#5E4630] dark:text-[#F5B536]" strokeWidth={2} />
            <h2 className={`text-lg ${FARM_UI.headingText}`}>Navegador y teléfono</h2>
          </div>
          <p className="mt-1.5 text-base font-bold text-[#2B1D10] dark:text-[#FFF8EC]">
            {browserSummary}
          </p>
          <p className={`mt-1 text-sm ${FARM_UI.mutedText}`}>
            Almacenamiento: {memoryModeLabel}
          </p>
        </div>
      </div>

      {/* Acciones principales */}
      <div className="space-y-3">
        <button
          type="button"
          disabled={downloadingAll}
          onClick={handlePressDownloadAll}
          className="inline-flex min-h-[56px] w-full items-center justify-center gap-2.5 rounded-[16px] bg-[#0B5D73] px-5 py-3 text-base font-extrabold text-white shadow-sm transition-colors hover:bg-[#08495B] disabled:cursor-not-allowed disabled:opacity-60 dark:bg-[#13748F] dark:hover:bg-[#0E5B70]"
        >
          <CloudDownload className={`h-5 w-5 ${downloadingAll ? 'animate-bounce' : ''}`} strokeWidth={2} />
          {downloadingAll ? 'Descargando datos de la nube…' : 'Descargar todo de la nube ahora'}
        </button>

        <button
          type="button"
          onClick={() => void handleCopyDiagnostic()}
          className={`${FARM_UI.btnSecondary} !min-h-[54px] w-full text-base`}
        >
          {copiedReport ? (
            <Check className="h-5 w-5 text-[#1F4A2A] dark:text-[#7CD481]" strokeWidth={2} />
          ) : (
            <Copy className="h-5 w-5" strokeWidth={2} />
          )}
          {copiedReport ? 'Diagnóstico copiado para WhatsApp' : 'Copiar diagnóstico'}
        </button>

        <button
          type="button"
          disabled={clearingLocal}
          onClick={() => setConfirmClearLocal(true)}
          className="inline-flex min-h-[54px] w-full items-center justify-center gap-2.5 rounded-[16px] border-2 border-[#B3261E] bg-[#FFFFFF] px-5 py-3 text-base font-extrabold text-[#B3261E] transition-colors hover:bg-[#FDECEB] disabled:opacity-60 dark:border-[#F27C74] dark:bg-[#261B12] dark:text-[#FFDAD6] dark:hover:bg-[#4A1D19]"
        >
          <RotateCcw className="h-5 w-5" strokeWidth={2} />
          {clearingLocal ? 'Borrando memoria local…' : 'Borrar memoria local y volver a cargar'}
        </button>
      </div>

      {/* Aviso si hay cambios locales sin subir antes de reemplazar */}
      <ConfirmModal
        open={confirmOverwriteUnsynced}
        title="Tienes cambios locales sin subir"
        description={`Hay ${formatInteger(
          unsyncedCount
        )} cambio(s) en este teléfono que todavía no se han subido a la nube. Si continúas, se descargarán todos los datos del servidor y reemplazarán los datos locales.`}
        confirmLabel="Sí, descargar y reemplazar"
        tone="danger"
        onConfirm={() => {
          setConfirmOverwriteUnsynced(false);
          void runDownloadAll();
        }}
        onCancel={() => setConfirmOverwriteUnsynced(false)}
      />

      {/* Advertencia para borrar solo copia local */}
      <ConfirmModal
        open={confirmClearLocal}
        title="¿Borrar memoria local y volver a cargar?"
        description="Esta acción borra SOLO la copia guardada en este teléfono (nunca borra los datos de la nube) y recargará la app descargando todo de nuevo desde el servidor."
        confirmLabel={clearingLocal ? 'Borrando…' : 'Sí, borrar copia local'}
        tone="danger"
        onConfirm={async () => {
          setClearingLocal(true);
          try {
            await onClearLocalAndReload();
          } finally {
            setClearingLocal(false);
            setConfirmClearLocal(false);
          }
        }}
        onCancel={() => {
          if (!clearingLocal) setConfirmClearLocal(false);
        }}
      />

      {unsyncedCount > 0 && (
        <div className={`${FARM_UI.alertWarning} flex items-start gap-2.5 p-3.5 text-sm font-bold`}>
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" strokeWidth={2} />
          <span>
            Hay {formatInteger(unsyncedCount)} cambio(s) pendientes por enviar en este teléfono.
          </span>
        </div>
      )}

      {!isConnected && (
        <div className={`${FARM_UI.cardSoft} flex items-start gap-2.5 p-3.5 text-sm ${FARM_UI.mutedText}`}>
          <CloudOff className="mt-0.5 h-4 w-4 shrink-0" strokeWidth={2} />
          <p className="font-semibold">
            Para descargar lotes o consultar el servidor necesitas conexión a internet.
          </p>
        </div>
      )}
    </div>
  );
};
