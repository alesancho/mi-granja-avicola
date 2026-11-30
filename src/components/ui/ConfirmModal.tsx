import React from 'react';
import { AlertTriangle, Trash2, X } from 'lucide-react';
import { FARM_UI } from '../../theme/farmTheme';

interface ConfirmModalProps {
  open: boolean;
  title: string;
  description: string;
  confirmLabel?: string;
  cancelLabel?: string;
  tone?: 'danger' | 'primary';
  onConfirm: () => void;
  onCancel: () => void;
}

export const ConfirmModal: React.FC<ConfirmModalProps> = ({
  open,
  title,
  description,
  confirmLabel = 'Confirmar',
  cancelLabel = 'Cancelar',
  tone = 'primary',
  onConfirm,
  onCancel,
}) => {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-modal-title"
    >
      <div className={`${FARM_UI.card} w-full max-w-md p-6 shadow-xl`}>
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-start gap-3">
            {tone === 'danger' && (
              <div className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#FDECEB] text-[#B3261E] dark:bg-[#4A1D19] dark:text-[#F27C74]">
                <AlertTriangle className="h-5 w-5" strokeWidth={2} />
              </div>
            )}
            <div>
              <h3
                id="confirm-modal-title"
                className="font-display text-base font-extrabold text-[#2B1D10] dark:text-[#FFF8EC]"
              >
                {title}
              </h3>
              <p className="mt-1.5 text-sm leading-relaxed text-[#5E4630] dark:text-[#DFCEB4]">
                {description}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onCancel}
            className="flex min-h-[48px] min-w-[48px] items-center justify-center rounded-full text-[#5E4630] hover:bg-[#FFF8EC] dark:text-[#DFCEB4] dark:hover:bg-[#312317]"
            aria-label="Cerrar"
          >
            <X className="h-5 w-5" strokeWidth={2} />
          </button>
        </div>

        <div className="mt-6 flex flex-wrap items-center justify-end gap-3">
          <button type="button" onClick={onCancel} className={FARM_UI.btnSecondary}>
            {cancelLabel}
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className={tone === 'danger' ? FARM_UI.btnDanger : FARM_UI.btnPrimary}
          >
            {tone === 'danger' && <Trash2 className="h-4 w-4" strokeWidth={2} />}
            <span>{confirmLabel}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
