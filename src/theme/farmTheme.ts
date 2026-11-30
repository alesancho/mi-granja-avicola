// Sistema visual centralizado de Ecohuevos (Paleta alineada al logo + alto contraste en campo)
import { TipoSalidaHuevo } from '../types/farm';

export const FARM_PALETTE = {
  // Modo claro
  creamBg: '#FFF8EC',
  warmSurface: '#FFFFFF',
  softTray: '#FFF8EC',
  borderLight: '#E8D9B8',
  textPrimary: '#2B1D10',
  textSecondary: '#5E4630',
  placeholder: '#8A7358',

  // Acentos de marca
  forestGreen: '#1F4A2A',
  forestGreenPressed: '#173A21',
  forestGreenSoft: '#E4F2E6',
  yolkYellow: '#F2A81D',
  yolkYellowHover: '#DF9710',
  yolkYellowDark: '#F5B536',
  petrolBlue: '#1E5A78',
  petrolBluePressed: '#16445B',
  petrolBlueSoft: '#E6F1F6',

  // Semánticos (rojo solo para borrar, errores y alertas críticas)
  dangerRed: '#B3261E',
  dangerRedHover: '#931E18',
  dangerBg: '#FDECEB',
  successGreen: '#2E7D32',
  successBg: '#EAF5EB',
  warningText: '#8A5300',
  warningBg: '#FFF1D6',

  // Aliases compatibles para gráficas y componentes existentes
  crestRed: '#B3261E',
  crestRedHover: '#931E18',
  crestRedDark: '#F27C74',
  pastureGreen: '#1F4A2A',
  pastureGreenText: '#1F4A2A',
  pastureGreenDark: '#7CD481',

  // Modo oscuro (misma jerarquía con contraste AA/AAA)
  darkBg: '#1A120B',
  darkSurface: '#261B12',
  darkSurfaceAlt: '#312317',
  darkBorder: '#4A3625',
  darkTextPrimary: '#FFF8EC',
  darkTextSecondary: '#DFCEB4',
  darkPlaceholder: '#B49B7C',
} as const;

export const FARM_CHART_COLORS = {
  real: '#1F4A2A',
  guia: '#8A5300',
  ingresos: '#2E7D32',
  costos: '#B3261E',
  yema: '#F2A81D',
  gridLight: '#E8D9B8',
} as const;

export const FARM_UI = {
  // Superficies y tarjetas (blanco #FFFFFF, borde 1 px #E8D9B8, esquinas 16 px y sombra muy suave)
  card: 'rounded-[16px] border border-[#E8D9B8] bg-[#FFFFFF] shadow-[0_2px_10px_rgba(43,29,16,0.05)] dark:border-[#4A3625] dark:bg-[#261B12] dark:shadow-none',
  cardSoft:
    'rounded-[16px] border border-[#E8D9B8] bg-[#FFFFFF] shadow-[0_2px_10px_rgba(43,29,16,0.04)] dark:border-[#4A3625] dark:bg-[#261B12] dark:shadow-none',

  // Botón principal (SOLO Guardar / Confirmar): verde bosque #1F4A2A con texto blanco (presionado #173A21)
  btnPrimary:
    'inline-flex min-h-[52px] items-center justify-center gap-2.5 rounded-[16px] bg-[#1F4A2A] px-5 py-3 text-[16px] font-bold text-white shadow-sm transition-colors hover:bg-[#173A21] active:bg-[#173A21] disabled:cursor-not-allowed disabled:border disabled:border-[#E8D9B8] disabled:bg-[#FFFDF7] disabled:text-[#8A7358] disabled:shadow-none dark:bg-[#2B6A3B] dark:hover:bg-[#21542E] dark:active:bg-[#21542E] dark:disabled:border-[#4A3625] dark:disabled:bg-[#261B12] dark:disabled:text-[#B49B7C]',

  // Botón verde bosque secundario (borde 2 px verde + fondo blanco): p. ej. Recibir concentrado
  btnGreenOutline:
    'inline-flex min-h-[52px] items-center justify-center gap-2.5 rounded-[16px] border-2 border-[#1F4A2A] bg-[#FFFFFF] px-5 py-3 text-[16px] font-bold text-[#1F4A2A] shadow-sm transition-colors hover:bg-[#EAF5EB] active:bg-[#D9EDDC] disabled:cursor-not-allowed disabled:opacity-45 dark:border-[#7CD481] dark:bg-[#261B12] dark:text-[#7CD481] dark:hover:bg-[#1B341E]',

  // Botón de huevos que entran (SOLO "Anotar recogida"): amarillo yema #F2A81D con texto #2B1D10
  btnYolk:
    'inline-flex min-h-[56px] items-center justify-center gap-2.5 rounded-[16px] bg-[#F2A81D] px-5 py-3 text-[16px] font-bold text-[#2B1D10] shadow-sm transition-colors hover:bg-[#DF9710] active:bg-[#D48D0C] disabled:opacity-50 dark:bg-[#F5B536] dark:hover:bg-[#E4A526]',

  // Botón principal de dinero (Vender huevos, Cobrar, Abonos, Gastos): azul petróleo #1E5A78 con texto blanco
  btnMoney:
    'inline-flex min-h-[52px] items-center justify-center gap-2.5 rounded-[16px] bg-[#1E5A78] px-5 py-3 text-[16px] font-bold text-white shadow-sm transition-colors hover:bg-[#16445B] active:bg-[#16445B] disabled:cursor-not-allowed disabled:opacity-50 dark:bg-[#267096] dark:hover:bg-[#1E5A78]',

  // Botón secundario de dinero / salidas sin venta: blanco con borde 2 px #1E5A78 y texto #1E5A78
  btnMoneyOutline:
    'inline-flex min-h-[52px] items-center justify-center gap-2.5 rounded-[16px] border-2 border-[#1E5A78] bg-[#FFFFFF] px-5 py-3 text-[16px] font-bold text-[#1E5A78] shadow-sm transition-colors hover:bg-[#E6F1F6] active:bg-[#D5E8F1] disabled:cursor-not-allowed disabled:opacity-50 dark:border-[#7CC2E4] dark:bg-[#261B12] dark:text-[#7CC2E4] dark:hover:bg-[#193545]',

  // Botón secundario neutro: blanco #FFFFFF con borde #E8D9B8 (nunca gris)
  btnSecondary:
    'inline-flex min-h-[52px] items-center justify-center gap-2.5 rounded-[16px] border border-[#E8D9B8] bg-[#FFFFFF] px-4 py-2.5 text-[16px] font-bold text-[#2B1D10] transition-colors hover:bg-[#FFF8EC] active:bg-[#F5EBD6] disabled:opacity-45 dark:border-[#4A3625] dark:bg-[#261B12] dark:text-[#FFF8EC] dark:hover:bg-[#312317]',

  // Botón destructivo rojo #B3261E (SOLO para borrar, errores y alertas críticas)
  btnDanger:
    'inline-flex min-h-[52px] items-center justify-center gap-2.5 rounded-[16px] bg-[#B3261E] px-5 py-2.5 text-[16px] font-bold text-white shadow-sm transition-colors hover:bg-[#931E18] active:bg-[#7D1914] disabled:opacity-50 dark:bg-[#C63830] dark:hover:bg-[#A92D26]',

  // Botón confirmación / éxito en verde bosque
  btnSuccess:
    'inline-flex min-h-[52px] items-center justify-center gap-2.5 rounded-[16px] bg-[#1F4A2A] px-5 py-2.5 text-[16px] font-bold text-white shadow-sm transition-colors hover:bg-[#173A21] active:bg-[#173A21] disabled:cursor-not-allowed disabled:border disabled:border-[#E8D9B8] disabled:bg-[#FFFDF7] disabled:text-[#8A7358] disabled:shadow-none dark:bg-[#2B6A3B] dark:hover:bg-[#21542E] dark:disabled:border-[#4A3625] dark:disabled:bg-[#261B12] dark:disabled:text-[#B49B7C]',

  // Campos de formulario
  input:
    'min-h-[48px] w-full rounded-[16px] border border-[#E8D9B8] bg-[#FFFFFF] px-3.5 text-base font-medium text-[#2B1D10] placeholder:text-[#8A7358] focus:border-[#1F4A2A] dark:border-[#4A3625] dark:bg-[#1A120B] dark:text-[#FFF8EC] dark:placeholder:text-[#B49B7C] dark:focus:border-[#F2A81D]',

  // Etiquetas y textos (nunca menores a 13 px para ayudas)
  helperText: 'text-[13px] font-medium text-[#5E4630] [text-wrap:balance] dark:text-[#DFCEB4]',
  mutedText: 'text-[#5E4630] dark:text-[#DFCEB4]',
  headingText: 'font-display font-extrabold text-[#2B1D10] dark:text-[#FFF8EC]',

  // Cajas semánticas
  alertDanger:
    'rounded-[16px] border border-[#B3261E] bg-[#FDECEB] text-[#8E1C16] dark:border-[#F27C74] dark:bg-[#4A1D19] dark:text-[#FFDAD6]',
  alertWarning:
    'rounded-[16px] border border-[#E5B85C] bg-[#FFF1D6] text-[#8A5300] dark:border-[#F5B536]/70 dark:bg-[#3D290D] dark:text-[#FFD27D]',
  alertSuccess:
    'rounded-[16px] border border-[#2E7D32]/50 bg-[#EAF5EB] text-[#1F4A2A] dark:border-[#7CD481]/50 dark:bg-[#1B341E] dark:text-[#A8E6AC]',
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
    text: 'text-[#2B1D10] dark:text-[#FFF8EC]',
    shellFill: '#FCE6C2',
    shortLabel: 'AAAA',
  },
  AAA: {
    bg: 'bg-[#FBE7C6] dark:bg-[#523725]',
    border: 'border-[#DCAA70] dark:border-[#9B704D]',
    text: 'text-[#2B1D10] dark:text-[#FFF8EC]',
    shellFill: '#F4D0A0',
    shortLabel: 'AAA',
  },
  AA: {
    bg: 'bg-[#F5D6A8] dark:bg-[#5C3D28]',
    border: 'border-[#CC9153] dark:border-[#AC7D56]',
    text: 'text-[#2B1D10] dark:text-[#FFF8EC]',
    shellFill: '#E9B97E',
    shortLabel: 'AA',
  },
  A: {
    bg: 'bg-[#EBC089] dark:bg-[#66432B]',
    border: 'border-[#B6773F] dark:border-[#BA875E]',
    text: 'text-[#2B1D10] dark:text-[#FFF8EC]',
    shellFill: '#DA9E5E',
    shortLabel: 'A',
  },
  B: {
    bg: 'bg-[#DFA66A] dark:bg-[#704A30]',
    border: 'border-[#9D5F2C] dark:border-[#C49066]',
    text: 'text-[#2B1D10] dark:text-[#FFF8EC]',
    shellFill: '#C58246',
    shortLabel: 'B',
  },
  C: {
    bg: 'bg-[#C98850] dark:bg-[#7B5235]',
    border: 'border-[#824B20] dark:border-[#CE9A6F]',
    text: 'text-[#2B1D10] dark:text-[#FFF8EC]',
    shellFill: '#A86734',
    shortLabel: 'C',
  },
  Congolo: {
    bg: 'bg-[#B3703E] dark:bg-[#825638]',
    border: 'border-[#723F1A] dark:border-[#D49F74]',
    text: 'text-white dark:text-[#FFF8EC]',
    shellFill: '#8E5227',
    shortLabel: 'Congolo',
  },
  revolturaGrande: {
    bg: 'bg-[#F3E4CB] dark:bg-[#493424]',
    border: 'border-[#BA9364] dark:border-[#8D6848]',
    text: 'text-[#2B1D10] dark:text-[#FFF8EC]',
    shellFill: '#DFC092',
    shortLabel: 'Rev. G',
  },
  revolturaMediana: {
    bg: 'bg-[#EAD3B0] dark:bg-[#533B29]',
    border: 'border-[#AD8252] dark:border-[#9A7250]',
    text: 'text-[#2B1D10] dark:text-[#FFF8EC]',
    shellFill: '#CCA574',
    shortLabel: 'Rev. M',
  },
  revolturaPequena: {
    bg: 'bg-[#DEC097] dark:bg-[#5E422E]',
    border: 'border-[#9B6F40] dark:border-[#A87D58]',
    text: 'text-[#2B1D10] dark:text-[#FFF8EC]',
    shellFill: '#B68957',
    shortLabel: 'Rev. P',
  },
  problemaColor: {
    bg: 'bg-[#FDECEB] dark:bg-[#532622]',
    border: 'border-[#D9827A] dark:border-[#A94942]',
    text: 'text-[#8E1C16] dark:text-[#FFDAD6]',
    shellFill: '#E59F98',
    shortLabel: 'Color',
  },
  problemaCascara: {
    bg: 'bg-[#FFF1D6] dark:bg-[#573B1E]',
    border: 'border-[#D7A259] dark:border-[#B6813B]',
    text: 'text-[#8A5300] dark:text-[#FFE9C7]',
    shellFill: '#E6BC7B',
    shortLabel: 'Cáscara',
  },
  vencido: {
    bg: 'bg-[#FDECEB] dark:bg-[#5D241F]',
    border: 'border-[#B3261E] dark:border-[#F27C74]',
    text: 'text-[#8E1C16] dark:text-[#FFDAD6]',
    shellFill: '#D47B73',
    shortLabel: 'Vencido',
  },
  roto: {
    bg: 'bg-[#FDECEB] dark:bg-[#60221C]',
    border: 'border-[#B3261E] dark:border-[#F27C74]',
    text: 'text-[#8E1C16] dark:text-[#FFDAD6]',
    shellFill: '#C8645B',
    shortLabel: 'Roto',
  },
  'Sin clasificar': {
    bg: 'bg-[#F2E9D8] dark:bg-[#453328]',
    border: 'border-[#C9B38C] dark:border-[#7B5D47]',
    text: 'text-[#2B1D10] dark:text-[#FFF8EC]',
    shellFill: '#D5C2AA',
    shortLabel: 'S/C',
  },
};
