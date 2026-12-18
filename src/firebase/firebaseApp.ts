import React from 'react';
import { initializeApp } from 'firebase/app';
import { GoogleAuthProvider, getAuth } from 'firebase/auth';
import {
  Firestore,
  doc,
  getDocFromServer,
  getFirestore,
  initializeFirestore,
  memoryLocalCache,
  persistentLocalCache,
  persistentMultipleTabManager,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export interface CloudTechnicalError {
  code: string;
  message: string;
  operation: string;
  path: string | null;
  timestamp: string;
}

const LAST_CLOUD_ERROR_STORAGE_KEY = 'ecohuevos_last_cloud_error_v1';
const LAST_SYNC_AT_STORAGE_KEY = 'ecohuevos_last_sync_at_v1';
const LAST_FULL_DOWNLOAD_AT_STORAGE_KEY = 'ecohuevos_last_full_download_at_v1';

let lastCloudErrorState: CloudTechnicalError | null = null;
try {
  const raw = typeof localStorage !== 'undefined' ? localStorage.getItem(LAST_CLOUD_ERROR_STORAGE_KEY) : null;
  if (raw) {
    lastCloudErrorState = JSON.parse(raw) as CloudTechnicalError;
  }
} catch {
  lastCloudErrorState = null;
}

let lastSuccessfulSyncState: string | null = null;
try {
  lastSuccessfulSyncState =
    typeof localStorage !== 'undefined' ? localStorage.getItem(LAST_SYNC_AT_STORAGE_KEY) : null;
} catch {
  lastSuccessfulSyncState = null;
}

let lastFullDownloadAtState: string | null = null;
try {
  lastFullDownloadAtState =
    typeof localStorage !== 'undefined' ? localStorage.getItem(LAST_FULL_DOWNLOAD_AT_STORAGE_KEY) : null;
} catch {
  lastFullDownloadAtState = null;
}

const cloudErrorListeners = new Set<(err: CloudTechnicalError | null) => void>();
const lastSyncListeners = new Set<(iso: string | null) => void>();
const lastFullDownloadListeners = new Set<(iso: string | null) => void>();

export function getLastCloudError(): CloudTechnicalError | null {
  return lastCloudErrorState;
}

export function subscribeLastCloudError(
  cb: (err: CloudTechnicalError | null) => void
): () => void {
  cloudErrorListeners.add(cb);
  return () => {
    cloudErrorListeners.delete(cb);
  };
}

export function clearLastCloudError(): void {
  lastCloudErrorState = null;
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.removeItem(LAST_CLOUD_ERROR_STORAGE_KEY);
    }
  } catch {
    // Ignorar en navegadores restringidos
  }
  cloudErrorListeners.forEach((cb) => cb(null));
}

export function getLastSuccessfulSync(): string | null {
  return lastSuccessfulSyncState;
}

export function subscribeLastSuccessfulSync(cb: (iso: string | null) => void): () => void {
  lastSyncListeners.add(cb);
  return () => {
    lastSyncListeners.delete(cb);
  };
}

export function recordLastSuccessfulSync(iso?: string): string {
  const next = iso || new Date().toISOString();
  lastSuccessfulSyncState = next;
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(LAST_SYNC_AT_STORAGE_KEY, next);
    }
  } catch {
    // Ignorar en navegadores restringidos
  }
  lastSyncListeners.forEach((cb) => cb(next));
  return next;
}

export function getLastFullDownloadAt(): string | null {
  return lastFullDownloadAtState;
}

export function subscribeLastFullDownloadAt(cb: (iso: string | null) => void): () => void {
  lastFullDownloadListeners.add(cb);
  return () => {
    lastFullDownloadListeners.delete(cb);
  };
}

export function recordLastFullDownloadAt(iso?: string): string {
  const next = iso || new Date().toISOString();
  lastFullDownloadAtState = next;
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(LAST_FULL_DOWNLOAD_AT_STORAGE_KEY, next);
    }
  } catch {
    // Ignorar en navegadores restringidos
  }
  lastFullDownloadListeners.forEach((cb) => cb(next));
  return next;
}

export function formatTechnicalErrorText(err: CloudTechnicalError | null): string {
  if (!err) return 'Ningún error técnico registrado';
  const codePart = err.code ? `[${err.code}] ` : '';
  const pathPart = err.path ? ` (${err.operation} en ${err.path})` : '';
  return `${codePart}${err.message}${pathPart}`;
}

export const firebaseApp = initializeApp({
  apiKey: firebaseConfig.apiKey,
  authDomain: firebaseConfig.authDomain,
  projectId: firebaseConfig.projectId,
  storageBucket: firebaseConfig.storageBucket,
  messagingSenderId: firebaseConfig.messagingSenderId,
  appId: firebaseConfig.appId,
});

export const firebaseAuth = getAuth(firebaseApp);
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

export function getFirebaseErrorCode(error: unknown): string {
  if (error && typeof error === 'object' && 'code' in error) {
    return String((error as { code?: unknown }).code ?? '');
  }
  return '';
}

export function recordLastCloudError(
  error: unknown,
  operation: OperationType | string,
  path: string | null
): CloudTechnicalError {
  const code = getFirebaseErrorCode(error);
  const rawMessage = error instanceof Error ? error.message : String(error || 'Error desconocido');
  const entry: CloudTechnicalError = {
    code: code || (rawMessage.toLowerCase().includes('permission') ? 'permission-denied' : ''),
    message: rawMessage,
    operation: String(operation),
    path,
    timestamp: new Date().toISOString(),
  };
  lastCloudErrorState = entry;
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(LAST_CLOUD_ERROR_STORAGE_KEY, JSON.stringify(entry));
    }
  } catch {
    // Ignorar si localStorage está bloqueado
  }
  cloudErrorListeners.forEach((cb) => cb(entry));
  return entry;
}

let firestoreMemoryFallback = false;

export function isFirestoreUsingMemoryCache(): boolean {
  return firestoreMemoryFallback;
}

function canUseIndexedDBSync(): boolean {
  try {
    return typeof indexedDB !== 'undefined' && indexedDB !== null;
  } catch {
    return false;
  }
}

function createFirestoreInstance(): Firestore {
  if (canUseIndexedDBSync()) {
    try {
      return initializeFirestore(
        firebaseApp,
        {
          localCache: persistentLocalCache({
            tabManager: persistentMultipleTabManager(),
          }),
          experimentalAutoDetectLongPolling: true,
        },
        firebaseConfig.firestoreDatabaseId
      );
    } catch (err) {
      firestoreMemoryFallback = true;
      recordLastCloudError(err, 'init_persistent_cache', null);
    }
  } else {
    firestoreMemoryFallback = true;
  }

  try {
    return initializeFirestore(
      firebaseApp,
      {
        localCache: memoryLocalCache(),
        experimentalAutoDetectLongPolling: true,
      },
      firebaseConfig.firestoreDatabaseId
    );
  } catch (err) {
    recordLastCloudError(err, 'init_memory_cache', null);
    return getFirestore(firebaseApp, firebaseConfig.firestoreDatabaseId);
  }
}

export const firestoreDb: Firestore = createFirestoreInstance();

export function isQuotaExceededError(error: unknown): boolean {
  const code = getFirebaseErrorCode(error).toLowerCase();
  const msg = error instanceof Error ? error.message.toLowerCase() : String(error).toLowerCase();
  return code.includes('resource-exhausted') || msg.includes('quota') || msg.includes('resource-exhausted');
}

export function isPermissionDeniedError(error: unknown): boolean {
  const code = getFirebaseErrorCode(error).toLowerCase();
  const msg = error instanceof Error ? error.message.toLowerCase() : String(error).toLowerCase();
  return (
    code.includes('permission-denied') ||
    msg.includes('missing or insufficient permissions') ||
    msg.includes('permission_denied')
  );
}

export function isOfflineFirestoreError(error: unknown): boolean {
  const code = getFirebaseErrorCode(error).toLowerCase();
  const msg = error instanceof Error ? error.message.toLowerCase() : String(error).toLowerCase();
  return (
    code.includes('unavailable') ||
    code.includes('failed-precondition') ||
    msg.includes('the client is offline') ||
    msg.includes('failed to get document from server') ||
    msg.includes('network')
  );
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  recordLastCloudError(error, operationType, path);
  const user = firebaseAuth.currentUser;
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: user?.uid ?? null,
      email: user?.email ?? null,
      emailVerified: user?.emailVerified ?? null,
      isAnonymous: user?.isAnonymous ?? null,
      tenantId: user?.tenantId ?? null,
      providerInfo:
        user?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) ?? [],
    },
    operationType,
    path,
  };
  const json = JSON.stringify(errInfo);
  console.error('Firestore Error: ', json);
  throw new Error(json);
}

let connectionTested = false;

export async function testConnection(): Promise<void> {
  if (connectionTested) return;
  connectionTested = true;
  try {
    await getDocFromServer(doc(firestoreDb, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}

interface ErrorBoundaryProps {
  children: React.ReactNode;
  onGoHome?: () => void;
  title?: string;
}

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class FirebaseErrorBoundary extends React.Component<
  ErrorBoundaryProps,
  ErrorBoundaryState
> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: unknown): ErrorBoundaryState {
    const rawMsg = error instanceof Error ? error.message : String(error);
    let friendly = 'Ocurrió un problema inesperado al mostrar esta pantalla.';
    if (rawMsg.includes('permission') || rawMsg.includes('Missing or insufficient permissions')) {
      friendly =
        'No tienes permiso para realizar esta acción o leer estos datos. Si cambiaron tu rol, recarga la aplicación.';
    } else if (rawMsg.includes('resource-exhausted')) {
      friendly =
        'Se alcanzó el límite diario gratuito de la nube. Tus datos siguen seguros en este teléfono y se enviarán mañana.';
    }
    return { hasError: true, message: friendly };
  }

  componentDidCatch(error: unknown, info: React.ErrorInfo): void {
    console.error('UI ErrorBoundary captured error:', error, info.componentStack);
  }

  render() {
    if (this.state.hasError) {
      return React.createElement(
        'div',
        {
          className:
            'flex min-h-[60vh] items-center justify-center bg-[#FFF8EC] p-4 text-[#2B1D10] dark:bg-[#1A120B] dark:text-[#FFF8EC]',
        },
        React.createElement(
          'div',
          {
            className:
              'w-full max-w-md rounded-[16px] border-2 border-[#B3261E] bg-[#FFFFFF] p-6 text-center shadow-xl dark:border-[#F27C74] dark:bg-[#261B12]',
          },
          React.createElement(
            'h1',
            {
              className:
                'font-display text-xl font-extrabold text-[#B3261E] dark:text-[#FFDAD6]',
            },
            this.props.title ?? 'Algo salió mal en esta pantalla'
          ),
          React.createElement(
            'p',
            {
              className: 'mt-3 text-sm leading-relaxed text-[#5E4630] dark:text-[#DFCEB4]',
            },
            this.state.message
          ),
          React.createElement(
            'p',
            {
              className: 'mt-2 text-[13px] text-[#5E4630] dark:text-[#DFCEB4]',
            },
            'Tus registros guardados en este teléfono permanecen intactos.'
          ),
          React.createElement(
            'div',
            {
              className: 'mt-5 flex flex-col gap-2.5 sm:flex-row sm:justify-center',
            },
            React.createElement(
              'button',
              {
                type: 'button',
                onClick: () => {
                  this.setState({ hasError: false, message: '' });
                },
                className:
                  'inline-flex min-h-[52px] items-center justify-center rounded-[16px] bg-[#1F4A2A] px-6 text-sm font-extrabold text-white hover:bg-[#173A21]',
              },
              'Reintentar'
            ),
            React.createElement(
              'button',
              {
                type: 'button',
                onClick: () => {
                  this.setState({ hasError: false, message: '' });
                  if (this.props.onGoHome) {
                    this.props.onGoHome();
                  } else {
                    window.location.href = '/';
                  }
                },
                className:
                  'inline-flex min-h-[48px] items-center justify-center rounded-[16px] border border-[#C9B38C] bg-[#FFFFFF] px-6 text-sm font-extrabold text-[#2B1D10] dark:border-[#5C4531] dark:bg-[#261B12] dark:text-[#FFF8EC]',
              },
              'Volver al inicio'
            )
          )
        )
      );
    }
    return this.props.children;
  }
}
