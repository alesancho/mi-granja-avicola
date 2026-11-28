import React from 'react';
import { TipoSalidaHuevo } from '../../types/farm';
import { QUALITY_EGG_THEMES } from '../../theme/farmTheme';
import { getCalidadLabel } from '../../utils/calculations';

/**
 * Saludo contextual según la hora local del dispositivo.
 */
export function getGreetingByHour(granjaNombre: string): string {
  const hour = new Date().getHours();
  const saludo =
    hour < 12 ? 'Buenos días' : hour < 19 ? 'Buenas tardes' : 'Buenas noches';
  const cleanName = granjaNombre.trim() || 'Granja Avícola';
  return `${saludo}, ${cleanName}`;
}

/**
 * Ilustración SVG plana y amable de gallina de perfil con cresta roja y plumaje marrón cálido.
 */
export const HenProfileIllustration: React.FC<{
  className?: string;
  alt?: string;
}> = ({
  className = 'h-16 w-16',
  alt = 'Ilustración de gallina ponedora de perfil con cresta roja y plumaje marrón',
}) => (
  <svg
    viewBox="0 0 120 120"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={className}
    role="img"
    aria-label={alt}
  >
    {/* Patas en amarillo yema */}
    <path
      d="M52 92V107M52 107L44 111M52 107L58 111M68 92V107M68 107L60 111M68 107L75 111"
      stroke="#F2A81D"
      strokeWidth="4.5"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    {/* Cresta roja cresta */}
    <path
      d="M72 28C70 19 77 14 82 18C85 11 94 12 96 20C102 18 106 25 100 32C94 37 78 35 72 28Z"
      fill="#C8372D"
    />
    {/* Cola marrón tierra */}
    <path
      d="M36 52C21 38 14 45 19 57C12 58 13 68 23 70C18 75 23 84 35 80L46 66Z"
      fill="#6B4A2E"
    />
    {/* Cuerpo principal redondeado */}
    <path
      d="M32 64C32 45 48 36 65 40C72 30 82 24 91 27C100 30 103 41 99 52C95 62 96 76 88 86C79 96 63 98 49 94C36 90 32 78 32 64Z"
      fill="#9E6236"
    />
    {/* Pecho cálido */}
    <path
      d="M76 48C89 51 96 64 90 79C85 90 72 95 61 93C74 86 78 69 76 48Z"
      fill="#BA7A49"
    />
    {/* Ala curva */}
    <path
      d="M44 58C44 51 54 48 65 52C74 56 76 67 69 75C61 82 44 76 44 58Z"
      fill="#7A4926"
    />
    {/* Pico y barbilla */}
    <path d="M98 37L111 41L99 47Z" fill="#F2A81D" />
    <path d="M92 47C96 47 99 52 96 57C93 61 87 58 88 52C88 49 90 47 92 47Z" fill="#C8372D" />
    {/* Ojo expresivo */}
    <circle cx="88" cy="37" r="3.4" fill="#3B2314" />
    <circle cx="89.1" cy="35.8" r="1.1" fill="#FFFDF7" />
  </svg>
);

/**
 * Ilustración SVG de gallina sobre nido de paja con tres huevos.
 */
export const HenNestIllustration: React.FC<{
  className?: string;
  alt?: string;
}> = ({
  className = 'h-32 w-40',
  alt = 'Ilustración de gallina ponedora cuidando tres huevos en un nido de paja',
}) => (
  <svg
    viewBox="0 0 180 140"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={className}
    role="img"
    aria-label={alt}
  >
    {/* Sombra cálida suave */}
    <ellipse cx="90" cy="124" rx="70" ry="10" fill="#E8D3B3" fillOpacity="0.45" />

    {/* Nido de paja posterior */}
    <path
      d="M28 96C34 78 146 78 152 96C156 109 138 122 90 122C42 122 24 109 28 96Z"
      fill="#DDA549"
    />
    <path
      d="M36 99C54 88 126 88 144 99"
      stroke="#B87A24"
      strokeWidth="3.5"
      strokeLinecap="round"
    />

    {/* Gallina echada en el nido */}
    <path
      d="M68 31C67 23 73 19 78 22C81 16 89 17 91 24C97 22 100 28 95 34C88 38 74 37 68 31Z"
      fill="#C8372D"
    />
    <path
      d="M34 65C22 53 16 61 21 71C15 73 17 82 28 82L42 74Z"
      fill="#6B4A2E"
    />
    <path
      d="M32 76C34 57 48 48 64 51C70 38 80 31 89 34C98 37 99 48 95 57C98 67 96 81 86 90C68 96 42 94 32 76Z"
      fill="#9E6236"
    />
    <path
      d="M44 69C46 61 58 58 69 63C77 67 77 79 67 84C56 89 41 81 44 69Z"
      fill="#7A4926"
    />
    <path d="M95 41L107 45L95 50Z" fill="#F2A81D" />
    <path d="M89 50C92 50 95 54 92 58C89 61 85 59 86 54Z" fill="#C8372D" />
    <circle cx="85" cy="41" r="3" fill="#3B2314" />
    <circle cx="86" cy="40" r="1" fill="#FFFDF7" />

    {/* Tres huevos en el frente del nido */}
    <ellipse cx="98" cy="96" rx="11" ry="14" transform="rotate(-10 98 96)" fill="#FFFDF7" stroke="#D9BE96" strokeWidth="2" />
    <ellipse cx="118" cy="94" rx="11" ry="14" transform="rotate(6 118 94)" fill="#F7DFBA" stroke="#CFA674" strokeWidth="2" />
    <ellipse cx="137" cy="97" rx="10.5" ry="13.5" transform="rotate(16 137 97)" fill="#E7BC84" stroke="#B6834D" strokeWidth="2" />

    {/* Borde frontal de paja entrelazada */}
    <path
      d="M24 102C42 117 138 117 156 102C151 119 130 127 90 127C50 127 29 119 24 102Z"
      fill="#F2B84B"
    />
    <path
      d="M36 112L58 116M74 117L105 117M120 116L145 111M48 106L68 109M110 109L134 106"
      stroke="#B87A24"
      strokeWidth="2.8"
      strokeLinecap="round"
    />
  </svg>
);

/**
 * Patrón sutil de huevos y plumas para fondo de encabezados.
 */
export const HeaderFeatherPattern: React.FC = () => (
  <svg
    aria-hidden="true"
    className="pointer-events-none absolute inset-0 h-full w-full opacity-[0.06] dark:opacity-[0.08]"
    xmlns="http://www.w3.org/2000/svg"
  >
    <defs>
      <pattern id="farm-egg-feather-pattern" width="72" height="56" patternUnits="userSpaceOnUse">
        <ellipse cx="18" cy="22" rx="7" ry="9.5" fill="currentColor" transform="rotate(-12 18 22)" />
        <path
          d="M46 38C48 25 56 17 64 16C62 25 56 35 46 38ZM46 38L42 43"
          stroke="currentColor"
          strokeWidth="2.2"
          strokeLinecap="round"
          fill="none"
        />
        <circle cx="36" cy="11" r="2" fill="currentColor" />
      </pattern>
    </defs>
    <rect width="100%" height="100%" fill="url(#farm-egg-feather-pattern)" />
  </svg>
);

/**
 * Chip pequeño en forma de huevo por calidad (AAAA a C y categorías de segunda/revoltura).
 */
export const QualityEggChip: React.FC<{
  calidad: TipoSalidaHuevo;
  compact?: boolean;
}> = ({ calidad, compact = false }) => {
  const theme = QUALITY_EGG_THEMES[calidad] ?? QUALITY_EGG_THEMES['Sin clasificar'];
  const label = compact ? theme.shortLabel : getCalidadLabel(calidad);

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-[50%_50%_46%_46%_/_56%_56%_44%_44%] border px-2.5 py-1 text-xs font-extrabold whitespace-nowrap ${theme.bg} ${theme.border} ${theme.text}`}
    >
      <svg
        width="11"
        height="14"
        viewBox="0 0 12 15"
        aria-hidden="true"
        className="shrink-0"
      >
        <path
          d="M6 1C3.1 1 1 5.2 1 9.1C1 12.4 3.2 14 6 14C8.8 14 11 12.4 11 9.1C11 5.2 8.9 1 6 1Z"
          fill={theme.shellFill}
          stroke="currentColor"
          strokeWidth="1.2"
          strokeOpacity="0.45"
        />
      </svg>
      <span>{label}</span>
    </span>
  );
};

/**
 * Barra de progreso estilizada como bandeja de huevos / franja de puntos.
 */
export const EggTrayProgressBar: React.FC<{
  percent: number | null | undefined;
  tone?: 'verde' | 'amarillo' | 'rojo' | 'yema';
  label?: string;
}> = ({ percent, tone = 'verde', label }) => {
  const clamped = Math.max(0, Math.min(100, Number(percent) || 0));
  const totalSlots = 10;
  const filledSlots = Math.round((clamped / 100) * totalSlots);

  const fillClass =
    tone === 'rojo'
      ? 'bg-[#C8372D] border-[#9E2820]'
      : tone === 'amarillo' || tone === 'yema'
      ? 'bg-[#F2A81D] border-[#C9850B]'
      : 'bg-[#5B8C3A] border-[#3F6526]';

  return (
    <div className="space-y-1">
      {label && (
        <div className="flex items-center justify-between text-[11px] font-semibold text-[#6B4A2E] dark:text-[#DFC5A6]">
          <span>{label}</span>
          <span className="tabular-nums-mono">{Math.round(clamped)} %</span>
        </div>
      )}
      <div
        className="flex items-center gap-1 rounded-full border border-[#DEC7A7] bg-[#F7EBD5] p-1 dark:border-[#5C402D] dark:bg-[#241710]"
        role="progressbar"
        aria-valuenow={Math.round(clamped)}
        aria-valuemin={0}
        aria-valuemax={100}
      >
        {Array.from({ length: totalSlots }).map((_, idx) => {
          const active = idx < filledSlots;
          return (
            <span
              key={idx}
              className={`h-3 flex-1 rounded-[50%_50%_46%_46%_/_60%_60%_40%_40%] border transition-colors ${
                active
                  ? fillClass
                  : 'border-[#D9BE96] bg-[#FFFDF7]/80 dark:border-[#5C402D] dark:bg-[#33231A]'
              }`}
            />
          );
        })}
      </div>
    </div>
  );
};

/**
 * Micro-animación suave (< 550ms) al guardar un registro del día: huevo cayendo en bandeja.
 */
export const EggDropCelebration: React.FC<{
  visible: boolean;
  message: string;
}> = ({ visible, message }) => {
  if (!visible) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="pointer-events-none fixed left-1/2 top-16 z-50 flex -translate-x-1/2 items-center gap-3 rounded-full border-2 border-[#5B8C3A] bg-[#FFFDF7] px-4 py-2 text-sm font-bold text-[#3B2314] shadow-lg dark:border-[#82B95C] dark:bg-[#33231A] dark:text-[#FFF4E2]"
    >
      <span className="relative flex h-8 w-8 items-center justify-center">
        <svg
          viewBox="0 0 36 36"
          className="h-8 w-8"
          aria-hidden="true"
        >
          {/* Bandeja */}
          <path
            d="M5 24C5 22 8 21 18 21C28 21 31 22 31 24L29 30C28 31.5 24 32 18 32C12 32 8 31.5 7 30Z"
            fill="#C99B68"
            stroke="#6B4A2E"
            strokeWidth="1.5"
          />
          {/* Huevo cayendo */}
          <path
            d="M18 5C14.2 5 11.5 10.5 11.5 15.4C11.5 19.6 14.3 22 18 22C21.7 22 24.5 19.6 24.5 15.4C24.5 10.5 21.8 5 18 5Z"
            fill="#FFFDF7"
            stroke="#6B4A2E"
            strokeWidth="1.5"
            className="animate-egg-drop"
          />
        </svg>
      </span>
      <span className="whitespace-nowrap">{message}</span>
    </div>
  );
};
