import React, { useEffect, useState } from 'react';
import { Download, WifiOff, X } from 'lucide-react';
import { FARM_UI } from '../../theme/farmTheme';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

export function usePWAInstall() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isInstalled, setIsInstalled] = useState(false);
  const [isIOS, setIsIOS] = useState(false);

  useEffect(() => {
    const isStandalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      (window.navigator as unknown as { standalone?: boolean }).standalone === true;
    setIsInstalled(isStandalone);

    const ua = window.navigator.userAgent.toLowerCase();
    setIsIOS(/iphone|ipad|ipod/.test(ua));

    const handleBeforeInstall = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };

    const handleInstalled = () => {
      setIsInstalled(true);
      setDeferredPrompt(null);
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstall);
    window.addEventListener('appinstalled', handleInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstall);
      window.removeEventListener('appinstalled', handleInstalled);
    };
  }, []);

  const install = async () => {
    if (!deferredPrompt) return false;
    await deferredPrompt.prompt();
    const { outcome } = await deferredPrompt.userChoice;
    if (outcome === 'accepted') {
      setIsInstalled(true);
      setDeferredPrompt(null);
      return true;
    }
    return false;
  };

  return {
    isInstallable: !!deferredPrompt,
    isInstalled,
    isIOS,
    install,
  };
}

export function useOnlineStatus() {
  const [isOnline, setIsOnline] = useState(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );

  useEffect(() => {
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  return isOnline;
}

export const PWAInstallButton: React.FC<{ compact?: boolean }> = ({ compact = false }) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) return null;

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={install}
        className={`${FARM_UI.btnPrimary} whitespace-nowrap ${
          compact ? 'min-h-[40px] px-4 text-xs' : 'w-full'
        }`}
      >
        <Download className="h-4 w-4 shrink-0" strokeWidth={2.25} />
        <span>Instalar en el celular</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className={`${FARM_UI.btnSecondary} whitespace-nowrap ${
            compact ? 'min-h-[40px] px-4 text-xs' : 'w-full'
          }`}
        >
          <Download className="h-4 w-4 shrink-0" strokeWidth={2.25} />
          <span>Instalar en iPhone</span>
        </button>

        {showIOSGuide && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
            <div className={`${FARM_UI.card} w-full max-w-sm p-6 shadow-xl`}>
              <div className="flex items-center justify-between">
                <h3 className="font-display text-base font-extrabold text-[#3B2314] dark:text-[#FFF4E2]">
                  Instalar en iPhone / iPad
                </h3>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full"
                >
                  <X className="h-5 w-5" strokeWidth={2.25} />
                </button>
              </div>
              <p className="mt-2 text-sm leading-relaxed text-[#6B4A2E] dark:text-[#DFC5A6]">
                1. Toca el botón <strong>Compartir</strong> en Safari.
                <br />
                2. Elige <strong>Agregar a inicio</strong>.
              </p>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className={`${FARM_UI.btnPrimary} mt-4 w-full`}
              >
                Cerrar
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
};

export const OfflineStatusBanner: React.FC = () => {
  const isOnline = useOnlineStatus();
  if (isOnline) return null;

  return (
    <div className="flex items-center gap-2 rounded-2xl border border-[#F2A81D] bg-[#FEF4DA] px-3.5 py-2.5 text-xs font-bold text-[#3B2314] dark:border-[#F7BC46] dark:bg-[#473317] dark:text-[#FFF4E2]">
      <WifiOff className="h-4 w-4 shrink-0 text-[#B87B0C] dark:text-[#F7BC46]" strokeWidth={2.25} />
      <span>Modo sin internet — Todo se guarda localmente en este teléfono.</span>
    </div>
  );
};
