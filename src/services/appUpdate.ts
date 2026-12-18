export const APP_VERSION: string =
  typeof __APP_VERSION__ !== 'undefined' && __APP_VERSION__ ? __APP_VERSION__ : '1.26.0';

export interface AppUpdateState {
  currentVersion: string;
  remoteVersion: string | null;
  updateAvailable: boolean;
  updating: boolean;
  lastCheckedAt: string | null;
}

const AUTO_UPDATE_GUARD_KEY = 'ecohuevos_auto_updated_guard_v1';

let updateState: AppUpdateState = {
  currentVersion: APP_VERSION,
  remoteVersion: null,
  updateAvailable: false,
  updating: false,
  lastCheckedAt: null,
};

let updateSWHandler: ((reloadPage?: boolean) => Promise<void>) | null = null;
let swRegistrationRef: ServiceWorkerRegistration | null = null;

const listeners = new Set<(state: AppUpdateState) => void>();

function emitState() {
  const snapshot = { ...updateState };
  listeners.forEach((cb) => cb(snapshot));
}

export function getAppUpdateState(): AppUpdateState {
  return { ...updateState };
}

export function subscribeAppUpdate(cb: (state: AppUpdateState) => void): () => void {
  listeners.add(cb);
  cb(getAppUpdateState());
  return () => {
    listeners.delete(cb);
  };
}

export function registerServiceWorkerControls(params: {
  updateSW?: (reloadPage?: boolean) => Promise<void>;
  registration?: ServiceWorkerRegistration | null;
}) {
  if (params.updateSW) {
    updateSWHandler = params.updateSW;
  }
  if (params.registration) {
    swRegistrationRef = params.registration;
  }
}

export function markNewVersionAvailable(remoteVersion?: string | null): void {
  updateState = {
    ...updateState,
    remoteVersion: remoteVersion ?? updateState.remoteVersion,
    updateAvailable: true,
    lastCheckedAt: new Date().toISOString(),
  };
  emitState();
}

export function hasWaitingServiceWorker(reg?: ServiceWorkerRegistration | null): boolean {
  const target = reg ?? swRegistrationRef;
  return Boolean(target?.waiting);
}

export async function checkForAppUpdate(): Promise<AppUpdateState> {
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return getAppUpdateState();
  }

  try {
    if (swRegistrationRef) {
      await swRegistrationRef.update().catch(() => undefined);
      if (swRegistrationRef.waiting) {
        updateState = {
          ...updateState,
          updateAvailable: true,
          lastCheckedAt: new Date().toISOString(),
        };
      }
    }
  } catch {
    // Continuar con revisión de version.json
  }

  try {
    if (typeof fetch !== 'undefined') {
      const res = await fetch(`/version.json?t=${Date.now()}`, {
        cache: 'no-store',
        headers: { 'Cache-Control': 'no-cache' },
      });
      if (res.ok) {
        const data = (await res.json()) as { version?: unknown };
        const serverVer = typeof data?.version === 'string' ? data.version.trim() : '';
        if (serverVer && serverVer !== APP_VERSION) {
          updateState = {
            ...updateState,
            remoteVersion: serverVer,
            updateAvailable: true,
            lastCheckedAt: new Date().toISOString(),
          };
          emitState();
          return getAppUpdateState();
        }
      }
    }
  } catch {
    // Sin respuesta del servidor de versión; conservar estado previo
  }

  updateState = {
    ...updateState,
    lastCheckedAt: new Date().toISOString(),
  };
  emitState();
  return getAppUpdateState();
}

export function shouldAutoUpdateOnOpen(params: {
  updateAvailable: boolean;
  pendingUploadCount: number;
  remoteVersion?: string | null;
  nowMs?: number;
}): boolean {
  if (!params.updateAvailable) return false;
  if (params.pendingUploadCount > 0) return false;

  const targetKey = params.remoteVersion || 'sw-waiting';
  const now = params.nowMs ?? Date.now();
  try {
    if (typeof sessionStorage !== 'undefined') {
      const raw = sessionStorage.getItem(AUTO_UPDATE_GUARD_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as { target?: string; at?: number };
        if (parsed?.target === targetKey && typeof parsed.at === 'number' && now - parsed.at < 120_000) {
          return false;
        }
      }
    }
  } catch {
    // Continuar si sessionStorage no está disponible
  }
  return true;
}

function recordAutoUpdateAttempt(remoteVersion?: string | null) {
  try {
    if (typeof sessionStorage !== 'undefined') {
      sessionStorage.setItem(
        AUTO_UPDATE_GUARD_KEY,
        JSON.stringify({
          target: remoteVersion || 'sw-waiting',
          at: Date.now(),
        })
      );
    }
  } catch {
    // Ignorar en modos restringidos
  }
}

export async function applyAppUpdate(autoTriggered = false): Promise<void> {
  if (updateState.updating) return;
  if (autoTriggered) {
    recordAutoUpdateAttempt(updateState.remoteVersion);
  }
  updateState = {
    ...updateState,
    updating: true,
  };
  emitState();

  try {
    if (swRegistrationRef?.waiting && updateSWHandler) {
      await updateSWHandler(true);
      setTimeout(() => {
        if (typeof window !== 'undefined') {
          window.location.reload();
        }
      }, 900);
      return;
    }

    if (swRegistrationRef) {
      await swRegistrationRef.update().catch(() => undefined);
      if (swRegistrationRef.waiting && updateSWHandler) {
        await updateSWHandler(true);
        setTimeout(() => {
          if (typeof window !== 'undefined') {
            window.location.reload();
          }
        }, 900);
        return;
      }
    }

    // Si no había SW en espera pero /version.json detectó versión nueva, limpiar caché estática del navegador y recargar
    if (typeof caches !== 'undefined') {
      const keys = await caches.keys().catch(() => []);
      await Promise.all(keys.map((k) => caches.delete(k).catch(() => false)));
    }
    if (updateSWHandler) {
      await updateSWHandler(true).catch(() => undefined);
    }
  } finally {
    if (typeof window !== 'undefined') {
      window.location.reload();
    }
  }
}
