import React, { useState } from 'react';
import { ArrowLeft, ArrowRight, Check, HelpCircle, X } from 'lucide-react';
import { FARM_UI } from '../../theme/farmTheme';

interface TutorialModalProps {
  open: boolean;
  onClose: () => void;
}

const SLIDES = [
  {
    titulo: '1. Registra el día en menos de 30 segundos',
    texto:
      'Toca el botón amarillo con forma de huevo "Registrar". Solo anota las aves muertas, los huevos recogidos, el alimento y el agua. Cada campo se guarda automáticamente aunque se cierre el celular.',
  },
  {
    titulo: '2. Funciona 100 % sin internet en el galpón',
    texto:
      'Toda la información queda guardada en tu teléfono. Puedes instalar la app en la pantalla de inicio para abrirla como una aplicación normal, incluso en modo avión.',
  },
  {
    titulo: '3. Comparte cambios entre teléfonos y descarga a Excel',
    texto:
      'En "Más > Sincronizar" puedes enviar los cambios por WhatsApp o Bluetooth a los demás teléfonos de la granja, o descargar el archivo Excel completo con fórmulas listas para tu contador.',
  },
];

export const TutorialModal: React.FC<TutorialModalProps> = ({ open, onClose }) => {
  const [step, setStep] = useState(0);
  if (!open) return null;

  const slide = SLIDES[step];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4"
      role="dialog"
      aria-modal="true"
    >
      <div className={`${FARM_UI.card} w-full max-w-md p-6 shadow-xl`}>
        <div className="flex items-center justify-between">
          <span className="text-xs font-extrabold text-[#C8372D] dark:text-[#F7BC46]">
            Guía rápida · Paso {step + 1} de {SLIDES.length}
          </span>
          <button
            type="button"
            onClick={onClose}
            className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full text-[#6B4A2E] hover:bg-[#F7EBD5] dark:text-[#DFC5A6] dark:hover:bg-[#3F2B20]"
            aria-label="Cerrar tutorial"
          >
            <X className="h-5 w-5" strokeWidth={2.25} />
          </button>
        </div>

        <div className="mt-3 flex items-center gap-3">
          {step === 0 && (
            <div className="flex h-16 w-14 shrink-0 items-center justify-center rounded-2xl border border-[#DCC3A1] bg-[#FFF8EC] p-1 shadow-sm dark:border-[#5C402D] dark:bg-[#241710]">
              <img
                src="/logo_ecohuevos_sin_fondo.png"
                alt="Ecohuevos"
                className="h-full w-auto object-contain"
              />
            </div>
          )}
          <h3 className="font-display text-lg font-extrabold text-[#3B2314] dark:text-[#FFF4E2]">
            {slide.titulo}
          </h3>
        </div>

        <p className="mt-3 text-base leading-relaxed text-[#6B4A2E] dark:text-[#DFC5A6]">
          {slide.texto}
        </p>

        <div className="mt-6 flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => setStep((s) => Math.max(0, s - 1))}
            disabled={step === 0}
            className={`${FARM_UI.btnSecondary} px-4`}
          >
            <ArrowLeft className="h-4 w-4" strokeWidth={2.25} />
            Anterior
          </button>

          {step < SLIDES.length - 1 ? (
            <button
              type="button"
              onClick={() => setStep((s) => s + 1)}
              className={FARM_UI.btnPrimary}
            >
              Siguiente
              <ArrowRight className="h-4 w-4" strokeWidth={2.25} />
            </button>
          ) : (
            <button
              type="button"
              onClick={() => {
                setStep(0);
                onClose();
              }}
              className={FARM_UI.btnPrimary}
            >
              <Check className="h-4 w-4" strokeWidth={2.25} />
              Empezar
            </button>
          )}
        </div>
      </div>
    </div>
  );
};

interface ScreenHelpModalProps {
  title: string;
  body: string;
}

export const HelpButton: React.FC<ScreenHelpModalProps> = ({ title, body }) => {
  const [open, setOpen] = useState(false);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full border-2 border-[#DCC3A1] bg-[#FFFDF7] text-[#6B4A2E] hover:bg-[#F7EBD5] dark:border-[#5C402D] dark:bg-[#33231A] dark:text-[#DFC5A6]"
        aria-label={`Ayuda: ${title}`}
        title="Ayuda de esta pantalla"
      >
        <HelpCircle className="h-5 w-5" strokeWidth={2.25} />
      </button>

      {open && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className={`${FARM_UI.card} w-full max-w-md p-6 shadow-xl`}>
            <div className="flex items-center justify-between">
              <h3 className="font-display text-base font-extrabold text-[#3B2314] dark:text-[#FFF4E2]">
                {title}
              </h3>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full text-[#6B4A2E] dark:text-[#DFC5A6]"
              >
                <X className="h-5 w-5" strokeWidth={2.25} />
              </button>
            </div>
            <p className="mt-3 text-sm leading-relaxed text-[#6B4A2E] dark:text-[#DFC5A6]">
              {body}
            </p>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className={`${FARM_UI.btnPrimary} mt-5 w-full`}
            >
              Entendido
            </button>
          </div>
        </div>
      )}
    </>
  );
};
