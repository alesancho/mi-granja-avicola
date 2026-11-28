import React, { useEffect, useRef, useState } from 'react';
import jsQR from 'jsqr';
import { Camera, X } from 'lucide-react';
import { FARM_UI } from '../../theme/farmTheme';

interface QrScannerModalProps {
  open: boolean;
  title?: string;
  onScan: (decodedText: string) => void;
  onClose: () => void;
}

export const QrScannerModal: React.FC<QrScannerModalProps> = ({
  open,
  title = 'Escanear código QR',
  onScan,
  onClose,
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [camError, setCamError] = useState<string | null>(null);
  const [manualText, setManualText] = useState('');

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    let stream: MediaStream | null = null;
    let rafId = 0;

    const startCamera = async () => {
      setCamError(null);
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        setCamError('Tu navegador no permite abrir la cámara aquí. Pega el texto o código abajo.');
        return;
      }

      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: 'environment' },
        });
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        const video = videoRef.current;
        if (video) {
          video.srcObject = stream;
          await video.play();
        }

        const tick = () => {
          if (cancelled) return;
          const vid = videoRef.current;
          const canvas = canvasRef.current;
          if (vid && canvas && vid.readyState === vid.HAVE_ENOUGH_DATA) {
            canvas.width = vid.videoWidth;
            canvas.height = vid.videoHeight;
            const ctx = canvas.getContext('2d');
            if (ctx) {
              ctx.drawImage(vid, 0, 0, canvas.width, canvas.height);
              const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
              const code = jsQR(imgData.data, imgData.width, imgData.height);
              if (code && code.data) {
                onScan(code.data);
                return;
              }
            }
          }
          rafId = requestAnimationFrame(tick);
        };
        rafId = requestAnimationFrame(tick);
      } catch {
        setCamError(
          'No pudimos acceder a la cámara. Puedes escribir o pegar el código manualmente abajo.'
        );
      }
    };

    startCamera();

    return () => {
      cancelled = true;
      cancelAnimationFrame(rafId);
      if (stream) stream.getTracks().forEach((t) => t.stop());
    };
  }, [open, onScan]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
      role="dialog"
      aria-modal="true"
    >
      <div className={`${FARM_UI.card} w-full max-w-md p-5 shadow-xl`}>
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Camera className="h-5 w-5 text-[#C8372D] dark:text-[#F7BC46]" strokeWidth={2.25} />
            <h3 className="font-display text-base font-extrabold text-[#3B2314] dark:text-[#FFF4E2]">
              {title}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full text-[#6B4A2E] hover:bg-[#F7EBD5] dark:text-[#DFC5A6] dark:hover:bg-[#3F2B20]"
            aria-label="Cerrar escáner"
          >
            <X className="h-5 w-5" strokeWidth={2.25} />
          </button>
        </div>

        <div className="mt-4 overflow-hidden rounded-2xl border border-[#DCC3A1] bg-black dark:border-[#5C402D]">
          {camError ? (
            <div className="flex h-48 items-center justify-center p-4 text-center text-sm text-white">
              {camError}
            </div>
          ) : (
            <video
              ref={videoRef}
              playsInline
              muted
              className="h-56 w-full object-cover"
            />
          )}
          <canvas ref={canvasRef} className="hidden" />
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (manualText.trim()) onScan(manualText.trim());
          }}
          className="mt-4 space-y-2"
        >
          <label className="block text-xs font-semibold text-[#6B4A2E] dark:text-[#DFC5A6]">
            O escribe / pega el código manualmente:
          </label>
          <div className="flex gap-2">
            <input
              type="text"
              value={manualText}
              onChange={(e) => setManualText(e.target.value)}
              placeholder="Código de granja o señal"
              className={`${FARM_UI.input} flex-1`}
            />
            <button type="submit" className={FARM_UI.btnPrimary}>
              Usar
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
