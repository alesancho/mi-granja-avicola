import React, { useState } from 'react';
import {
  Banknote,
  CheckCircle2,
  Download,
  FileText,
  Info,
  Share2,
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
      className="fixed inset-0 z-50 flex items-end justify-center bg-[#1A120B]/70 sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
    >
      <div className={`${FARM_UI.card} flex max-h-[94vh] w-full max-w-2xl flex-col overflow-hidden shadow-2xl`}>
        {/* Encabezado */}
        <div className="flex items-center justify-between border-b border-[#E8D9B8] bg-[#EAF5EB] px-5 py-3.5 dark:border-[#4A3625] dark:bg-[#1B341E]">
          <div className="flex items-center gap-2.5">
            <CheckCircle2 className="h-6 w-6 shrink-0 text-[#1F4A2A] dark:text-[#7CD481]" strokeWidth={2} />
            <div>
              <h2 className="font-display text-lg font-extrabold text-[#1F4A2A] dark:text-[#A8E6AC]">
                Comprobante listo
              </h2>
              <p className="text-[13px] font-medium text-[#2E7D32] dark:text-[#A8E6AC]">
                {receipt.title} · Imagen PNG vertical (1080 px)
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full text-[#2B1D10] hover:bg-black/10 dark:text-[#FFF8EC] dark:hover:bg-white/10"
            aria-label="Cerrar comprobante"
          >
            <X className="h-5 w-5" strokeWidth={2} />
          </button>
        </div>

        {/* Vista previa de imagen */}
        <div className="flex-1 overflow-y-auto bg-[#FFF8EC] p-4 dark:bg-[#1A120B]">
          {feedback && (
            <div className={`${FARM_UI.alertWarning} mb-3 flex items-start gap-2 px-3.5 py-2.5 text-[13px] font-semibold`}>
              <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#1F4A2A] dark:text-[#7CD481]" strokeWidth={2} />
              <span className="text-[#2B1D10] dark:text-[#FFF8EC]">{feedback}</span>
            </div>
          )}

          <div className="mx-auto max-w-md overflow-hidden rounded-[16px] border border-[#E8D9B8] bg-[#FFFFFF] shadow-md dark:border-[#4A3625]">
            <img
              src={receipt.dataUrl}
              alt={receipt.title}
              className="block h-auto w-full select-none"
            />
          </div>
        </div>

        {/* Botones grandes para compartir / guardar / continuar */}
        <div className="border-t border-[#E8D9B8] bg-[#FFFFFF] p-4 dark:border-[#4A3625] dark:bg-[#261B12]">
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            <button
              type="button"
              disabled={sharing}
              onClick={handleShare}
              className={`${FARM_UI.btnPrimary} min-h-[52px] w-full text-sm`}
            >
              <Share2 className="h-5 w-5" strokeWidth={2} />
              {sharing ? 'Preparando imagen...' : 'Compartir (WhatsApp / Correo)'}
            </button>

            <button
              type="button"
              onClick={handleDownload}
              className={`${FARM_UI.btnSecondary} min-h-[52px] w-full text-sm`}
            >
              <Download className="h-5 w-5 text-[#1F4A2A] dark:text-[#7CD481]" strokeWidth={2} />
              Guardar imagen
            </button>
          </div>

          <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              {onNewSale && receipt.kind === 'venta' && (
                <button
                  type="button"
                  onClick={onNewSale}
                  className={`${FARM_UI.btnMoney} !min-h-[48px] !px-4 text-[15px]`}
                >
                  <Banknote className="h-5 w-5 shrink-0" strokeWidth={2} />
                  <span>Vender huevos</span>
                </button>
              )}
              {onViewFactura && receipt.ventaId && (
                <button
                  type="button"
                  onClick={() => onViewFactura(receipt.ventaId!)}
                  className={`${FARM_UI.btnSecondary} !min-h-[46px] !px-4 text-[13px]`}
                >
                  <FileText className="h-4 w-4" strokeWidth={2} />
                  Ver factura
                </button>
              )}
            </div>

            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] rounded-full px-4 text-sm font-bold text-[#5E4630] hover:bg-[#FFF8EC] dark:text-[#DFCEB4] dark:hover:bg-[#312317]"
            >
              Listo
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
