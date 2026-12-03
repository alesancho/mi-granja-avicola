import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Check,
  Cloud,
  CloudDownload,
  CloudOff,
  Copy,
  Database,
  RefreshCw,
  RotateCcw,
  ShieldAlert,
  Smartphone,
} from 'lucide-react';
import { isDexieMemoryFallback } from '../../db/dexieDb';
import {
  CloudTechnicalError,
  formatTechnicalErrorText,
  getLastCloudError,
  getLastSuccessfulSync,
  isFirestoreUsingMemoryCache,
  subscribeLastCloudError,
  subscribeLastSuccessfulSync,
} from '../../firebase/firebaseApp';
import { fetchCloudLotesCountFromServer } from '../../services/firebaseSync';
import { FARM_UI } from '../../theme/farmTheme';
import { AppSettings, CloudSyncState, UserProfile } from '../../types/farm';
import { formatDiagnosticReport, summarizeUserAgent } from '../../utils/browserCompat';
import { formatDateTimeCO, formatInteger } from '../../utils/formatters';
import { ConfirmModal } from '../ui/ConfirmModal';

interface SyncStatusViewProps {
  settings: AppSettings;
  activeUser: UserProfile;
  authEmail: string | null;
  cloudSyncState: CloudSyncState;
  unsyncedCount: number;
  localLotesCount: number;
  compatWarning: string | null;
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
  onDownloadAllFromCloud,
  onClearLocalAndReload,
  onToast,
}) => {
  const [lastError, setLastError] = useState<CloudTechnicalError | null>(() => getLastCloudError());
  const [lastSyncAt, setLastSyncAt] = useState<string | null>(
    () => getLastSuccessfulSync() || cloudSyncState.lastSyncedAt || null
  );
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
    return () => {
      unsubErr();
      unsubSync();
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

  const runDownloadAll = async () => {
    setDownloadingAll(true);
    try {
      await onDownloadAllFromCloud();
      await loadCloudLotesCount();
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
              : unsyncedCount > 0
              ? `${formatInteger(unsyncedCount)} cambios sin subir`
              : 'Al día'}
          </span>
        </div>

        <div className="mt-4 rounded-2xl border border-[#E8D9B8] bg-[#FFFDF7] p-4 dark:border-[#4A3625] dark:bg-[#1A120B]">
          <p className={`text-sm font-semibold ${FARM_UI.mutedText}`}>
            Última sincronización exitosa
          </p>
          <p className="mt-0.5 text-lg font-extrabold text-[#2B1D10] dark:text-[#FFF8EC]">
            {lastSyncedLabel}
          </p>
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
