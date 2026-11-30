import React from 'react';
import { initializeApp } from 'firebase/app';
import { GoogleAuthProvider, getAuth } from 'firebase/auth';
import {
  Firestore,
  doc,
  getDocFromServer,
  initializeFirestore,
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

export const firestoreDb: Firestore = initializeFirestore(
  firebaseApp,
  {
    localCache: persistentLocalCache({
      tabManager: persistentMultipleTabManager(),
    }),
  },
  firebaseConfig.firestoreDatabaseId
);

export function getFirebaseErrorCode(error: unknown): string {
  if (error && typeof error === 'object' && 'code' in error) {
    return String((error as { code?: unknown }).code ?? '');
  }
  return '';
}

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
    msg.includes('network')
  );
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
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
