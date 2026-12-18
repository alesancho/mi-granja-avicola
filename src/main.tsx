import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import App from './App.tsx';
import './index.css';
import {
  markNewVersionAvailable,
  registerServiceWorkerControls,
} from './services/appUpdate';

// Registrar Service Worker de PWA en modo controlado para avisar o actualizar automáticamente sin perder cambios locales
try {
  if ('serviceWorker' in navigator) {
    const updateSW = registerSW({
      immediate: true,
      onNeedRefresh() {
        markNewVersionAvailable(null);
      },
      onRegisteredSW(_swUrl, registration) {
        registerServiceWorkerControls({
          updateSW,
          registration: registration ?? null,
        });
        if (registration?.waiting) {
          markNewVersionAvailable(null);
        }
      },
      onRegisterError() {
        // Ignorar en entornos de vista previa sin soporte de Service Worker
      },
    });
    registerServiceWorkerControls({ updateSW });
  }
} catch {
  // La app funciona normalmente aunque el Service Worker no pueda registrarse
}

createRoot(document.getElementById('root')!).render(<App />);
