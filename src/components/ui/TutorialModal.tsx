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
      'Toca "Registrar" abajo y usa el botón amarillo "Anotar recogida" para los huevos que entran. En la misma pantalla puedes usar "Vender huevos", anotar alimento, agua y aves; todo se guarda automático incluso sin internet.',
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
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#1A120B]/70 p-4"
      role="dialog"
      aria-modal="true"
    >
      <div className={`${FARM_UI.card} w-full max-w-md p-6 shadow-xl`}>
        <div className="flex items-center justify-between">
          <span className="text-[13px] font-extrabold text-[#1F4A2A] dark:text-[#7CD481]">
            Guía rápida · Paso {step + 1} de {SLIDES.length}
          </span>
          <button
            type="button"
            onClick={onClose}
            className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full text-[#5E4630] hover:bg-[#FFF8EC] dark:text-[#DFCEB4] dark:hover:bg-[#312317]"
            aria-label="Cerrar tutorial"
          >
            <X className="h-5 w-5" strokeWidth={2} />
          </button>
        </div>

        <div className="mt-3 flex items-center gap-3">
          {step === 0 && (
            <div className="flex h-16 w-14 shrink-0 items-center justify-center rounded-[16px] border border-[#E8D9B8] bg-[#FFF8EC] p-1 shadow-sm dark:border-[#4A3625] dark:bg-[#312317]">
              <img
                src="/logo_ecohuevos_sin_fondo.png"
                alt="Ecohuevos"
                className="h-full w-auto object-contain"
              />
            </div>
          )}
          <h3 className={`text-lg ${FARM_UI.headingText}`}>
            {slide.titulo}
          </h3>
        </div>

        <p className="mt-3 text-base leading-relaxed text-[#5E4630] dark:text-[#DFCEB4]">
          {slide.texto}
        </p>

        <div className="mt-6 flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => setStep((s) => Math.max(0, s - 1))}
            disabled={step === 0}
            className={`${FARM_UI.btnSecondary} px-4`}
          >
            <ArrowLeft className="h-4 w-4" strokeWidth={2} />
            Anterior
          </button>

          {step < SLIDES.length - 1 ? (
            <button
              type="button"
              onClick={() => setStep((s) => s + 1)}
              className={FARM_UI.btnPrimary}
            >
              Siguiente
              <ArrowRight className="h-4 w-4" strokeWidth={2} />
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
              <Check className="h-4 w-4" strokeWidth={2} />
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
        className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full border border-[#E8D9B8] bg-[#FFFFFF] text-[#5E4630] hover:bg-[#FFF8EC] dark:border-[#4A3625] dark:bg-[#261B12] dark:text-[#DFCEB4] dark:hover:bg-[#312317]"
        aria-label={`Ayuda: ${title}`}
        title="Ayuda de esta pantalla"
      >
        <HelpCircle className="h-5 w-5" strokeWidth={2} />
      </button>

      {open && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#1A120B]/70 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className={`${FARM_UI.card} w-full max-w-md p-6 shadow-xl`}>
            <div className="flex items-center justify-between">
              <h3 className={`text-base ${FARM_UI.headingText}`}>
                {title}
              </h3>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full text-[#5E4630] hover:bg-[#FFF8EC] dark:text-[#DFCEB4] dark:hover:bg-[#312317]"
                aria-label="Cerrar ayuda"
              >
                <X className="h-5 w-5" strokeWidth={2} />
              </button>
            </div>
            <p className="mt-3 text-sm leading-relaxed text-[#5E4630] dark:text-[#DFCEB4]">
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
