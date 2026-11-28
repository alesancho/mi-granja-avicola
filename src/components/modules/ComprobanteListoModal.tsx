import React, { useState } from 'react';
import {
  CheckCircle2,
  Download,
  FileText,
  Info,
  Share2,
  ShoppingBag,
  X,
} from 'lucide-react';
import { FARM_UI } from '../../theme/farmTheme';
import {
  downloadReceiptPng,
  GeneratedReceiptPng,
  shareOrDownloadReceiptPng,
} from '../../utils/receiptCanvas';

interface ComprobanteListoModalProps {
  receipt: GeneratedReceiptPng | null;
  onClose: () => void;
  onNewSale?: () => void;
  onViewFactura?: (ventaId: string) => void;
}

export const ComprobanteListoModal: React.FC<ComprobanteListoModalProps> = ({
  receipt,
  onClose,
  onNewSale,
  onViewFactura,
}) => {
  const [feedback, setFeedback] = useState<string | null>(null);
  const [sharing, setSharing] = useState(false);

  if (!receipt) return null;

  const handleShare = async () => {
    setSharing(true);
    try {
      const res = await shareOrDownloadReceiptPng(receipt);
      setFeedback(res.message);
    } finally {
      setSharing(false);
    }
  };

  const handleDownload = () => {
    downloadReceiptPng(receipt);
    setFeedback(`Imagen guardada: ${receipt.filename}`);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
    >
      <div className={`${FARM_UI.card} flex max-h-[94vh] w-full max-w-2xl flex-col overflow-hidden shadow-2xl`}>
        {/* Encabezado */}
        <div className="flex items-center justify-between border-b border-[#DCC3A1] bg-[#EDF5E6] px-5 py-3.5 dark:border-[#5C402D] dark:bg-[#233818]">
          <div className="flex items-center gap-2.5">
            <CheckCircle2 className="h-6 w-6 shrink-0 text-[#3F6B23] dark:text-[#82B95C]" strokeWidth={2.25} />
            <div>
              <h2 className="font-display text-lg font-extrabold text-[#234312] dark:text-[#D5F0BE]">
                Comprobante listo
              </h2>
              <p className="text-xs font-medium text-[#3F6B23] dark:text-[#B9E29A]">
                {receipt.title} · Imagen PNG vertical (1080 px)
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full text-[#3B2314] hover:bg-black/10 dark:text-[#FFF4E2] dark:hover:bg-white/10"
            aria-label="Cerrar comprobante"
          >
            <X className="h-5 w-5" strokeWidth={2.25} />
          </button>
        </div>

        {/* Vista previa de imagen */}
        <div className="flex-1 overflow-y-auto bg-[#F5E6CC]/60 p-4 dark:bg-[#1C120C]">
          {feedback && (
            <div className="mb-3 flex items-start gap-2 rounded-2xl border border-[#D99110]/50 bg-[#FFF8EC] px-3.5 py-2.5 text-xs font-semibold text-[#3B2314] dark:border-[#F2A81D]/40 dark:bg-[#33231A] dark:text-[#FFF4E2]">
              <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#C8372D] dark:text-[#F7BC46]" strokeWidth={2.25} />
              <span>{feedback}</span>
            </div>
          )}

          <div className="mx-auto max-w-md overflow-hidden rounded-2xl border border-[#DCC3A1] bg-[#FFFDF7] shadow-md dark:border-[#5C402D]">
            <img
              src={receipt.dataUrl}
              alt={receipt.title}
              className="block h-auto w-full select-none"
            />
          </div>
        </div>

        {/* Botones grandes para compartir / guardar / continuar */}
        <div className="border-t border-[#DCC3A1] bg-[#FFFDF7] p-4 dark:border-[#5C402D] dark:bg-[#33231A]">
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            <button
              type="button"
              disabled={sharing}
              onClick={handleShare}
              className={`${FARM_UI.btnPrimary} min-h-[52px] w-full text-sm`}
            >
              <Share2 className="h-5 w-5" strokeWidth={2.25} />
              {sharing ? 'Preparando imagen...' : 'Compartir (WhatsApp / Correo)'}
            </button>

            <button
              type="button"
              onClick={handleDownload}
              className={`${FARM_UI.btnSecondary} min-h-[52px] w-full text-sm`}
            >
              <Download className="h-5 w-5 text-[#3F6B23] dark:text-[#82B95C]" strokeWidth={2.25} />
              Guardar imagen
            </button>
          </div>

          <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              {onNewSale && receipt.kind === 'venta' && (
                <button
                  type="button"
                  onClick={onNewSale}
                  className={`${FARM_UI.btnYolk} !min-h-[46px] !px-4 text-xs`}
                >
                  <ShoppingBag className="h-4 w-4" strokeWidth={2.25} />
                  Nueva venta
                </button>
              )}
              {onViewFactura && receipt.ventaId && (
                <button
                  type="button"
                  onClick={() => onViewFactura(receipt.ventaId!)}
                  className={`${FARM_UI.btnSecondary} !min-h-[46px] !px-4 text-xs`}
                >
                  <FileText className="h-4 w-4" strokeWidth={2.25} />
                  Ver factura
                </button>
              )}
            </div>

            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] rounded-full px-4 text-xs font-bold text-[#6B4A2E] hover:bg-[#F7EBD5] dark:text-[#DFC5A6] dark:hover:bg-[#3F2B20]"
            >
              Listo
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
