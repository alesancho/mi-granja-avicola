// Sistema visual centralizado de Granja Contable (Paleta Avícola + Formas + Chips por calidad)
import { TipoSalidaHuevo } from '../types/farm';

export const FARM_PALETTE = {
  // Modo claro
  creamBg: '#FFF8EC',
  warmSurface: '#FFFDF7',
  softTray: '#F7EBD5',
  borderLight: '#DCC3A1',
  textPrimary: '#3B2314',
  textSecondary: '#6B4A2E',

  // Acentos de marca
  crestRed: '#C8372D',
  crestRedHover: '#A82A21',
  crestRedDark: '#E66358',
  yolkYellow: '#F2A81D',
  yolkYellowHover: '#DDA014',
  yolkYellowDark: '#F7BC46',
  pastureGreen: '#5B8C3A',
  pastureGreenText: '#3F6B23', // Contraste >= 4.5:1 sobre crema/blanco
  pastureGreenDark: '#82B95C',

  // Modo oscuro
  darkBg: '#241710',
  darkSurface: '#33231A',
  darkSurfaceAlt: '#3F2B20',
  darkBorder: '#5C402D',
  darkTextPrimary: '#FFF4E2',
  darkTextSecondary: '#DFC5A6',
} as const;

export const FARM_CHART_COLORS = {
  real: '#C8372D',
  guia: '#6B4A2E',
  ingresos: '#5B8C3A',
  costos: '#C8372D',
  yema: '#F2A81D',
  gridLight: '#E8D6BC',
} as const;

export const FARM_UI = {
  // Superficies y tarjetas (20 px de radio y borde marrón claro)
  card: 'rounded-[20px] border border-[#DCC3A1] bg-[#FFFDF7] shadow-[0_2px_8px_rgba(59,35,20,0.04)] dark:border-[#5C402D] dark:bg-[#33231A] dark:shadow-none',
  cardSoft:
    'rounded-[20px] border border-[#E5D1B3] bg-[#FFF8EC] dark:border-[#5C402D] dark:bg-[#2C1D14]',

  // Botón principal: píldora redondeada en rojo cresta con sombra inferior y efecto presionado
  btnPrimary:
    'inline-flex min-h-[48px] items-center justify-center gap-2 rounded-full bg-[#C8372D] px-6 py-2.5 text-sm font-bold text-white shadow-[0_4px_0_#92221B] transition-all hover:bg-[#AE2C23] active:translate-y-[2px] active:shadow-[0_2px_0_#92221B] disabled:opacity-50 dark:bg-[#D94B41] dark:shadow-[0_4px_0_#7F1E17] dark:hover:bg-[#C8372D]',

  // Botón secundario yema (marrón oscuro sobre amarillo yema)
  btnYolk:
    'inline-flex min-h-[48px] items-center justify-center gap-2 rounded-full bg-[#F2A81D] px-5 py-2.5 text-sm font-extrabold text-[#3B2314] shadow-[0_3px_0_#C0810F] transition-all hover:bg-[#E49B12] active:translate-y-[2px] active:shadow-[0_1px_0_#C0810F] disabled:opacity-50',

  // Botón secundario con borde 2px y fondo transparente
  btnSecondary:
    'inline-flex min-h-[48px] items-center justify-center gap-2 rounded-full border-2 border-[#6B4A2E] bg-transparent px-5 py-2 text-sm font-bold text-[#3B2314] transition-colors hover:bg-[#F7EBD5]/70 active:scale-[0.98] disabled:opacity-45 dark:border-[#C9A682] dark:text-[#FFF4E2] dark:hover:bg-[#3F2B20]',

  // Botón destructivo rojo cresta
  btnDanger:
    'inline-flex min-h-[48px] items-center justify-center gap-2 rounded-full bg-[#C8372D] px-5 py-2.5 text-sm font-bold text-white shadow-[0_3px_0_#8E211A] transition-all hover:bg-[#AE2C23] active:translate-y-[2px]',

  // Botón éxito verde pasto
  btnSuccess:
    'inline-flex min-h-[48px] items-center justify-center gap-2 rounded-full bg-[#5B8C3A] px-5 py-2.5 text-sm font-bold text-white shadow-[0_3px_0_#3F6526] transition-all hover:bg-[#4D7930] active:translate-y-[2px]',

  // Campos de formulario
  input:
    'min-h-[48px] w-full rounded-2xl border border-[#C9A882] bg-[#FFFDF7] px-3.5 text-base font-medium text-[#3B2314] placeholder:text-[#8E6D50] focus:border-[#C8372D] dark:border-[#6B4A2E] dark:bg-[#241710] dark:text-[#FFF4E2] dark:placeholder:text-[#B99878]',

  // Etiqueta secundaria
  mutedText: 'text-[#6B4A2E] dark:text-[#DFC5A6]',
  headingText: 'font-display font-extrabold text-[#3B2314] dark:text-[#FFF4E2]',
} as const;

export interface QualityEggVisual {
  bg: string;
  border: string;
  text: string;
  shellFill: string;
  shortLabel: string;
}

// Tonos progresivos de crema claro a marrón cálido por calidad (contraste mínimo AA)
export const QUALITY_EGG_THEMES: Record<TipoSalidaHuevo, QualityEggVisual> = {
  AAAA: {
    bg: 'bg-[#FFF5E1] dark:bg-[#4A3222]',
    border: 'border-[#E6C594] dark:border-[#8C6546]',
    text: 'text-[#3B2314] dark:text-[#FFF4E2]',
    shellFill: '#FCE6C2',
    shortLabel: 'AAAA',
  },
  AAA: {
    bg: 'bg-[#FBE7C6] dark:bg-[#523725]',
    border: 'border-[#DCAA70] dark:border-[#9B704D]',
    text: 'text-[#3B2314] dark:text-[#FFF4E2]',
    shellFill: '#F4D0A0',
    shortLabel: 'AAA',
  },
  AA: {
    bg: 'bg-[#F5D6A8] dark:bg-[#5C3D28]',
    border: 'border-[#CC9153] dark:border-[#AC7D56]',
    text: 'text-[#3B2314] dark:text-[#FFF4E2]',
    shellFill: '#E9B97E',
    shortLabel: 'AA',
  },
  A: {
    bg: 'bg-[#EBC089] dark:bg-[#66432B]',
    border: 'border-[#B6773F] dark:border-[#BA875E]',
    text: 'text-[#3B2314] dark:text-[#FFF4E2]',
    shellFill: '#DA9E5E',
    shortLabel: 'A',
  },
  B: {
    bg: 'bg-[#DFA66A] dark:bg-[#704A30]',
    border: 'border-[#9D5F2C] dark:border-[#C49066]',
    text: 'text-[#3B2314] dark:text-[#FFF4E2]',
    shellFill: '#C58246',
    shortLabel: 'B',
  },
  C: {
    bg: 'bg-[#C98850] dark:bg-[#7B5235]',
    border: 'border-[#824B20] dark:border-[#CE9A6F]',
    text: 'text-[#2B170B] dark:text-[#FFF4E2]',
    shellFill: '#A86734',
    shortLabel: 'C',
  },
  Congolo: {
    bg: 'bg-[#B3703E] dark:bg-[#825638]',
    border: 'border-[#723F1A] dark:border-[#D49F74]',
    text: 'text-white dark:text-[#FFF4E2]',
    shellFill: '#8E5227',
    shortLabel: 'Congolo',
  },
  revolturaGrande: {
    bg: 'bg-[#F3E4CB] dark:bg-[#493424]',
    border: 'border-[#BA9364] dark:border-[#8D6848]',
    text: 'text-[#3B2314] dark:text-[#FFF4E2]',
    shellFill: '#DFC092',
    shortLabel: 'Rev. G',
  },
  revolturaMediana: {
    bg: 'bg-[#EAD3B0] dark:bg-[#533B29]',
    border: 'border-[#AD8252] dark:border-[#9A7250]',
    text: 'text-[#3B2314] dark:text-[#FFF4E2]',
    shellFill: '#CCA574',
    shortLabel: 'Rev. M',
  },
  revolturaPequena: {
    bg: 'bg-[#DEC097] dark:bg-[#5E422E]',
    border: 'border-[#9B6F40] dark:border-[#A87D58]',
    text: 'text-[#3B2314] dark:text-[#FFF4E2]',
    shellFill: '#B68957',
    shortLabel: 'Rev. P',
  },
  problemaColor: {
    bg: 'bg-[#FBE2DF] dark:bg-[#532622]',
    border: 'border-[#D9827A] dark:border-[#A94942]',
    text: 'text-[#6A1B16] dark:text-[#FFDAD6]',
    shellFill: '#E59F98',
    shortLabel: 'Color',
  },
  problemaCascara: {
    bg: 'bg-[#FCEAD2] dark:bg-[#573B1E]',
    border: 'border-[#D7A259] dark:border-[#B6813B]',
    text: 'text-[#4F2D0E] dark:text-[#FFE9C7]',
    shellFill: '#E6BC7B',
    shortLabel: 'Cáscara',
  },
  vencido: {
    bg: 'bg-[#F7D6D2] dark:bg-[#5D241F]',
    border: 'border-[#C8372D] dark:border-[#D95B52]',
    text: 'text-[#731812] dark:text-[#FFDAD6]',
    shellFill: '#D47B73',
    shortLabel: 'Vencido',
  },
  roto: {
    bg: 'bg-[#F5D2CD] dark:bg-[#60221C]',
    border: 'border-[#B83228] dark:border-[#E06055]',
    text: 'text-[#731812] dark:text-[#FFDAD6]',
    shellFill: '#C8645B',
    shortLabel: 'Roto',
  },
  'Sin clasificar': {
    bg: 'bg-[#EFE4D4] dark:bg-[#453328]',
    border: 'border-[#C0A68B] dark:border-[#7B5D47]',
    text: 'text-[#3B2314] dark:text-[#FFF4E2]',
    shellFill: '#D5C2AA',
    shortLabel: 'S/C',
  },
};
