import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import App from './App.tsx';
import './index.css';

// Registrar Service Worker de PWA sin bloquear la app en vistas previas donde no está permitido
try {
  if ('serviceWorker' in navigator) {
    registerSW({
      immediate: true,
      onRegisterError() {
        // Ignorar en entornos de vista previa sin soporte de Service Worker
      },
    });
  }
} catch {
  // La app funciona normalmente aunque el Service Worker no pueda registrarse
}

createRoot(document.getElementById('root')!).render(<App />);
