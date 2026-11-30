import {
  CobroAbono,
  DEFAULT_FACTURACION_CONFIG,
  FacturacionConfig,
} from '../types/farm';
import {
  CarteraClienteResumen,
  getCalidadLabel,
  VentaHuevoCalculada,
} from './calculations';
import { formatCOP, formatDateCO, formatInteger, todayISO } from './formatters';

export interface GeneratedReceiptPng {
  blob: Blob;
  dataUrl: string;
  filename: string;
  title: string;
  shareText: string;
  kind: 'venta' | 'abono' | 'estado_cuenta';
  ventaId?: string;
}

const CANVAS_WIDTH = 1080;
const OUTER_PAD = 20;
const CARD_X = OUTER_PAD;
const CARD_Y = OUTER_PAD;
const CARD_W = CANVAS_WIDTH - OUTER_PAD * 2; // 1040 px
const INNER_PAD_X = 40; // 40 px de margen izquierdo/derecho dentro del comprobante
const INNER_X = CARD_X + INNER_PAD_X; // 60 px
const INNER_W = CARD_W - INNER_PAD_X * 2; // 960 px
const INNER_RIGHT = INNER_X + INNER_W; // 1020 px
const BLOCK_GAP = 22; // 20 a 24 px entre bloques

const C_BG = '#FFF8EC';
const C_CARD = '#FFFDF7';
const C_SURFACE = '#FFF3D6';
const C_SURFACE_SOFT = '#FAF1E2';
const C_BORDER = '#DCC3A1';
const C_INK = '#3B2314';
const C_MUTED = '#6B4A2E';
const C_RED = '#C8372D';
const C_RED_BG = '#FCE8E6';
const C_YOLK = '#F2A81D';
const C_GOLD_LINE = '#D99110';
const C_GREEN = '#3F6B23';
const C_GREEN_DARK = '#1F4A2A';
const C_GREEN_BG = '#EDF5E6';
const C_AMBER_BG = '#FEF4DA';
const C_AMBER_TEXT = '#8A5200';

const SANS = '"Plus Jakarta Sans", system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
const MONO = '"JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, monospace';

const LOGO_ASSET_CANDIDATES = [
  '/assets/aistudio/logo_ecohuevos_sin_fondo_e8da5ff7.png',
  '/logo_ecohuevos_sin_fondo.png',
  '/logo_ecohuevos.png',
];

function roundRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.lineTo(x + w - rad, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
  ctx.lineTo(x + w, y + h - rad);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
  ctx.lineTo(x + rad, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
  ctx.lineTo(x, y + rad);
  ctx.quadraticCurveTo(x, y, x + rad, y);
  ctx.closePath();
}

function fillRoundedBox(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
  fill: string,
  stroke?: string,
  lineWidth = 2
) {
  roundRectPath(ctx, x, y, w, h, r);
  ctx.fillStyle = fill;
  ctx.fill();
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = lineWidth;
    ctx.stroke();
  }
}

let cachedEcohuevosLogoImg: HTMLImageElement | null = null;
let ecohuevosLogoInFlight: Promise<HTMLImageElement | null> | null = null;

async function fetchLogoAsDataUrl(url: string): Promise<string | null> {
  try {
    const res = await fetch(url);
    if (!res.ok) return null;
    const blob = await res.blob();
    const dataUrl = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : '');
      reader.onerror = () => reject(reader.error ?? new Error('Error leyendo logo'));
      reader.readAsDataURL(blob);
    });
    return dataUrl || null;
  } catch {
    return null;
  }
}

async function loadEcohuevosLogoImage(): Promise<HTMLImageElement | null> {
  if (typeof window === 'undefined' || typeof Image === 'undefined') return null;
  if (cachedEcohuevosLogoImg) return cachedEcohuevosLogoImg;
  if (!ecohuevosLogoInFlight) {
    ecohuevosLogoInFlight = (async () => {
      for (const candidate of LOGO_ASSET_CANDIDATES) {
        const dataUrl = await fetchLogoAsDataUrl(candidate);
        if (!dataUrl) continue;
        const img = await new Promise<HTMLImageElement | null>((resolve) => {
          const el = new Image();
          el.onload = () => resolve(el);
          el.onerror = () => resolve(null);
          el.src = dataUrl;
        });
        if (img && img.naturalWidth > 0) {
          cachedEcohuevosLogoImg = img;
          return img;
        }
      }
      return null;
    })().finally(() => {
      ecohuevosLogoInFlight = null;
    });
  }
  return ecohuevosLogoInFlight;
}

function wrapLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  font: string
): string[] {
  ctx.font = font;
  const clean = text.trim();
  if (!clean) return [];
  const paragraphs = clean.split(/\r?\n/);
  const lines: string[] = [];
  for (const para of paragraphs) {
    const words = para.split(/\s+/).filter(Boolean);
    if (words.length === 0) {
      lines.push('');
      continue;
    }
    let current = words[0];
    for (let i = 1; i < words.length; i++) {
      const next = `${current} ${words[i]}`;
      if (ctx.measureText(next).width <= maxWidth) {
        current = next;
      } else {
        lines.push(current);
        current = words[i];
      }
    }
    lines.push(current);
  }
  return lines;
}

function fitSingleLine(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  font: string
): string {
  ctx.font = font;
  const clean = text.trim();
  if (ctx.measureText(clean).width <= maxWidth) return clean;
  let cut = clean;
  while (cut.length > 1 && ctx.measureText(`${cut}…`).width > maxWidth) {
    cut = cut.slice(0, -1);
  }
  return `${cut}…`;
}

function formatUnidadVentaShort(
  unidad: 'huevos' | 'bandejas_30' | 'docenas',
  cantidad: number,
  huevosPorPanal = 30
): string {
  if (unidad === 'bandejas_30') {
    return `${formatInteger(cantidad)} ${cantidad === 1 ? 'panal' : 'panales'} (${huevosPorPanal})`;
  }
  if (unidad === 'docenas') {
    return `${formatInteger(cantidad)} ${cantidad === 1 ? 'docena' : 'docenas'}`;
  }
  return `${formatInteger(cantidad)} h.`;
}

function formatFormaPagoLabel(forma: 'efectivo' | 'transferencia' | 'credito'): string {
  if (forma === 'efectivo') return 'Efectivo';
  if (forma === 'transferencia') return 'Transferencia';
  return 'Crédito';
}

function formatHoraDisplay(ventaHora?: string, creadoEn?: string): string {
  if (ventaHora && ventaHora.trim()) return ventaHora.trim();
  if (creadoEn) {
    const d = new Date(creadoEn);
    if (!Number.isNaN(d.getTime())) {
      return d.toLocaleTimeString('es-CO', {
        hour: '2-digit',
        minute: '2-digit',
        hour12: true,
      });
    }
  }
  return '';
}

function createCanvasElement(width: number, height: number): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = Math.round(height);
  return canvas;
}

async function canvasToGeneratedPng(
  canvas: HTMLCanvasElement,
  filename: string,
  title: string,
  shareText: string,
  kind: GeneratedReceiptPng['kind'],
  ventaId?: string
): Promise<GeneratedReceiptPng> {
  const dataUrl = canvas.toDataURL('image/png');
  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((b) => {
      if (b) resolve(b);
      else reject(new Error('No se pudo exportar la imagen PNG.'));
    }, 'image/png');
  });
  return { blob, dataUrl, filename, title, shareText, kind, ventaId };
}

function drawStatusPill(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  label: string,
  tone: 'pagada' | 'credito' | 'anulada'
) {
  const bg =
    tone === 'pagada' ? C_GREEN_BG : tone === 'anulada' ? C_RED_BG : C_AMBER_BG;
  const border =
    tone === 'pagada' ? C_GREEN : tone === 'anulada' ? C_RED : C_YOLK;
  const fg =
    tone === 'pagada' ? C_GREEN : tone === 'anulada' ? C_RED : C_AMBER_TEXT;

  fillRoundedBox(ctx, x, y, w, h, 16, bg, border, 2.5);
  ctx.font = `800 26px ${SANS}`;
  ctx.fillStyle = fg;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, x + w / 2, y + h / 2 + 1);
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
}

interface ReceiptHeaderLayout {
  logoW: number;
  logoH: number;
  logoX: number;
  logoY: number;
  textX: number;
  nameLines: string[];
  nitTelLines: string[];
  dirLines: string[];
  companyTextH: number;
  rightBlockOnNextRow: boolean;
  docNumberText: string;
  docDateTimeText: string;
  rowMainH: number;
  headerBottomY: number;
  goldLineY: number;
  titleRowY: number;
  titleRowH: number;
  afterHeaderY: number;
}

const TOP_STRIPE_GREEN_H = 8;
const TOP_STRIPE_GOLD_H = 4;
const TOP_STRIPE_TOTAL_H = TOP_STRIPE_GREEN_H + TOP_STRIPE_GOLD_H; // 12 px exactos
const LOGO_FIXED_W = 150;
const LOGO_TEXT_GAP = 30;
const NAME_FONT = `800 32px ${SANS}`;
const NIT_TEL_FONT = `600 20px ${SANS}`;
const DIR_FONT = `600 19px ${SANS}`;
const DOC_NUM_FONT = `800 28px ${SANS}`;
const DOC_DATE_FONT = `600 20px ${SANS}`;

function computeReceiptHeaderLayout(
  ctx: CanvasRenderingContext2D,
  params: {
    granjaNombre: string;
    facturacion: FacturacionConfig;
    docNumberText: string;
    docDateTimeText: string;
    logoImg: HTMLImageElement | null;
  }
): ReceiptHeaderLayout {
  const { granjaNombre, facturacion, docNumberText, docDateTimeText, logoImg } = params;

  const logoW = logoImg ? LOGO_FIXED_W : 0;
  const logoH =
    logoImg && logoImg.naturalWidth > 0
      ? Math.round((logoImg.naturalHeight / logoImg.naturalWidth) * logoW)
      : logoImg
      ? 188
      : 0;
  const logoX = INNER_X;
  const logoY = CARD_Y + TOP_STRIPE_TOTAL_H + 16;
  const textX = logoW > 0 ? logoX + logoW + LOGO_TEXT_GAP : INNER_X;

  ctx.font = DOC_NUM_FONT;
  const numW = docNumberText ? ctx.measureText(docNumberText).width : 0;
  ctx.font = DOC_DATE_FONT;
  const dateW = docDateTimeText ? ctx.measureText(docDateTimeText).width : 0;
  const rightBlockW = Math.ceil(Math.max(numW, dateW));

  const fullTextMaxW = INNER_RIGHT - textX;
  const sideBySideGap = 24;
  const sideBySideMaxW = fullTextMaxW - sideBySideGap - rightBlockW;

  const empresaNombre = granjaNombre.trim() || 'Ecohuevos';
  const line1Parts: string[] = [];
  if (facturacion.nitCedula.trim()) line1Parts.push(`NIT/CC: ${facturacion.nitCedula.trim()}`);
  if (facturacion.telefonoGranja.trim()) line1Parts.push(`Tel: ${facturacion.telefonoGranja.trim()}`);
  const nitTelRaw = line1Parts.join(' · ');
  const dirRaw = facturacion.direccionEmpresa?.trim() || '';

  let rightBlockOnNextRow = false;
  if (sideBySideMaxW < 340) {
    rightBlockOnNextRow = true;
  } else if (nitTelRaw) {
    ctx.font = NIT_TEL_FONT;
    if (ctx.measureText(nitTelRaw).width > sideBySideMaxW) {
      rightBlockOnNextRow = true;
    }
  }

  const companyMaxW = rightBlockOnNextRow ? fullTextMaxW : sideBySideMaxW;
  const nameLines = wrapLines(ctx, empresaNombre, companyMaxW, NAME_FONT).slice(0, 2);
  const nitTelLines = nitTelRaw ? wrapLines(ctx, nitTelRaw, companyMaxW, NIT_TEL_FONT).slice(0, 2) : [];
  const dirLines = dirRaw
    ? wrapLines(ctx, dirRaw, companyMaxW, DIR_FONT).slice(0, 2)
    : !nitTelRaw
    ? ['Producción y comercialización avícola']
    : [];

  const nameH = nameLines.length * 38;
  const nitTelH = nitTelLines.length > 0 ? 4 + nitTelLines.length * 26 : 0;
  const dirH = dirLines.length > 0 ? 4 + dirLines.length * 25 : 0;
  const companyTextH = nameH + nitTelH + dirH;

  const rowMainH = rightBlockOnNextRow
    ? Math.max(logoH, companyTextH)
    : Math.max(logoH, companyTextH, 68);

  const nextRowH = rightBlockOnNextRow && (docNumberText || docDateTimeText) ? 10 + 54 : 0;
  const headerBottomY = logoY + rowMainH + nextRowH;
  const goldLineY = headerBottomY + 14;
  const titleRowY = goldLineY + 14;
  const titleRowH = 54;
  const afterHeaderY = titleRowY + titleRowH + BLOCK_GAP;

  return {
    logoW,
    logoH,
    logoX,
    logoY,
    textX,
    nameLines,
    nitTelLines,
    dirLines,
    companyTextH,
    rightBlockOnNextRow,
    docNumberText,
    docDateTimeText,
    rowMainH,
    headerBottomY,
    goldLineY,
    titleRowY,
    titleRowH,
    afterHeaderY,
  };
}

function drawCardFrameAndHeader(
  ctx: CanvasRenderingContext2D,
  totalHeight: number,
  params: {
    granjaNombre: string;
    facturacion: FacturacionConfig;
    docNumberText: string;
    docDateTimeText: string;
    titulo: string;
    badgeLabel: string;
    badgeTone: 'pagada' | 'credito' | 'anulada';
    logoImg: HTMLImageElement | null;
  }
): ReceiptHeaderLayout {
  const layout = computeReceiptHeaderLayout(ctx, params);

  // Fondo crema cálido y tarjeta principal
  ctx.fillStyle = C_BG;
  ctx.fillRect(0, 0, CANVAS_WIDTH, totalHeight);

  const cardH = totalHeight - OUTER_PAD * 2;
  fillRoundedBox(ctx, CARD_X, CARD_Y, CARD_W, cardH, 28, C_CARD);

  // Franja superior verde oscuro (8 px) + amarilla (4 px) = 12 px máx., recortada a las esquinas
  ctx.save();
  roundRectPath(ctx, CARD_X, CARD_Y, CARD_W, cardH, 28);
  ctx.clip();
  ctx.fillStyle = C_GREEN_DARK;
  ctx.fillRect(CARD_X, CARD_Y, CARD_W, TOP_STRIPE_GREEN_H);
  ctx.fillStyle = C_YOLK;
  ctx.fillRect(CARD_X, CARD_Y + TOP_STRIPE_GREEN_H, CARD_W, TOP_STRIPE_GOLD_H);
  ctx.restore();

  roundRectPath(ctx, CARD_X, CARD_Y, CARD_W, cardH, 28);
  ctx.strokeStyle = C_BORDER;
  ctx.lineWidth = 3;
  ctx.stroke();

  // Logo pequeño a la izquierda (150 px ancho), sin recuadro, sin borde, sin sombra ni fondo
  if (params.logoImg && layout.logoW > 0 && layout.logoH > 0) {
    ctx.drawImage(params.logoImg, layout.logoX, layout.logoY, layout.logoW, layout.logoH);
  }

  // Datos de la empresa a la derecha del logo, centrados verticalmente con el logo
  const verticalBaseH = layout.logoH > 0 ? Math.max(layout.logoH, layout.companyTextH) : layout.companyTextH;
  let textY = layout.logoY + Math.max(0, Math.round((verticalBaseH - layout.companyTextH) / 2));

  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';

  ctx.fillStyle = C_INK;
  ctx.font = NAME_FONT;
  for (const ln of layout.nameLines) {
    ctx.fillText(ln, layout.textX, textY + 19);
    textY += 38;
  }

  if (layout.nitTelLines.length > 0) {
    textY += 4;
    ctx.fillStyle = C_MUTED;
    ctx.font = NIT_TEL_FONT;
    for (const ln of layout.nitTelLines) {
      ctx.fillText(ln, layout.textX, textY + 13);
      textY += 26;
    }
  }

  if (layout.dirLines.length > 0) {
    textY += 4;
    ctx.fillStyle = C_MUTED;
    ctx.font = DIR_FONT;
    for (const ln of layout.dirLines) {
      ctx.fillText(ln, layout.textX, textY + 12.5);
      textY += 25;
    }
  }

  // Número del comprobante y fecha/hora alineados a la derecha
  ctx.textAlign = 'right';
  if (!layout.rightBlockOnNextRow) {
    const rightTopY = layout.logoY + 14;
    if (layout.docNumberText) {
      ctx.fillStyle = C_INK;
      ctx.font = DOC_NUM_FONT;
      ctx.fillText(layout.docNumberText, INNER_RIGHT, rightTopY + 12);
    }
    if (layout.docDateTimeText) {
      ctx.fillStyle = C_MUTED;
      ctx.font = DOC_DATE_FONT;
      ctx.fillText(layout.docDateTimeText, INNER_RIGHT, rightTopY + (layout.docNumberText ? 44 : 14));
    }
  } else if (layout.docNumberText || layout.docDateTimeText) {
    const row2Y = layout.logoY + layout.rowMainH + 10;
    if (layout.docNumberText) {
      ctx.fillStyle = C_INK;
      ctx.font = DOC_NUM_FONT;
      ctx.fillText(layout.docNumberText, INNER_RIGHT, row2Y + 14);
    }
    if (layout.docDateTimeText) {
      ctx.fillStyle = C_MUTED;
      ctx.font = DOC_DATE_FONT;
      ctx.fillText(layout.docDateTimeText, INNER_RIGHT, row2Y + (layout.docNumberText ? 42 : 14));
    }
  }
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';

  // Línea fina dorada debajo del encabezado
  ctx.strokeStyle = C_GOLD_LINE;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(INNER_X, layout.goldLineY);
  ctx.lineTo(INNER_RIGHT, layout.goldLineY);
  ctx.stroke();

  // Fila compacta: título del documento + etiqueta de estado
  fillRoundedBox(ctx, INNER_X, layout.titleRowY, INNER_W, layout.titleRowH, 16, C_SURFACE, C_BORDER, 2);
  ctx.fillStyle = C_RED;
  ctx.font = `800 30px ${SANS}`;
  ctx.textBaseline = 'middle';
  ctx.fillText(params.titulo, INNER_X + 22, layout.titleRowY + layout.titleRowH / 2 + 1);
  ctx.textBaseline = 'alphabetic';

  drawStatusPill(
    ctx,
    INNER_RIGHT - 216,
    layout.titleRowY + 6,
    206,
    layout.titleRowH - 12,
    params.badgeLabel,
    params.badgeTone
  );

  return layout;
}

type SummaryRowSpec =
  | { kind: 'divider' }
  | {
      kind: 'item';
      label: string;
      value: string;
      bold?: boolean;
      big?: boolean;
      color?: string;
    }
  | { kind: 'note'; text: string; color?: string };

function measureSummaryBoxHeight(rows: SummaryRowSpec[]): number {
  let h = 18; // padding superior exacto
  for (const r of rows) {
    if (r.kind === 'divider') h += 14;
    else if (r.kind === 'note') h += 32;
    else h += r.big ? 46 : 36;
  }
  return h + 16; // padding inferior exacto
}

function drawSummaryBox(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  rows: SummaryRowSpec[],
  bg = C_SURFACE,
  border = C_BORDER,
  lineWidth = 2
): number {
  const boxH = measureSummaryBoxHeight(rows);
  fillRoundedBox(ctx, x, y, w, boxH, 20, bg, border, lineWidth);

  let ry = y + 18;
  ctx.textBaseline = 'middle';
  for (const r of rows) {
    if (r.kind === 'divider') {
      ctx.strokeStyle = C_BORDER;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(x + 24, ry + 7);
      ctx.lineTo(x + w - 24, ry + 7);
      ctx.stroke();
      ry += 14;
    } else if (r.kind === 'note') {
      ctx.fillStyle = r.color ?? C_GREEN;
      ctx.font = `800 21px ${SANS}`;
      ctx.fillText(r.text, x + 26, ry + 16);
      ry += 32;
    } else {
      const rowH = r.big ? 46 : 36;
      const midY = ry + rowH / 2;
      ctx.fillStyle = r.color ?? (r.bold ? C_INK : C_MUTED);
      ctx.font = `${r.bold ? 800 : 600} ${r.big ? 30 : 23}px ${SANS}`;
      ctx.fillText(r.label, x + 26, midY);

      ctx.textAlign = 'right';
      ctx.font = `${r.bold ? 800 : 700} ${r.big ? 34 : 24}px ${MONO}`;
      ctx.fillText(r.value, x + w - 26, midY);
      ctx.textAlign = 'left';
      ry += rowH;
    }
  }
  ctx.textBaseline = 'alphabetic';
  return boxH;
}

function measureFooterHeight(footerLinesCount: number): number {
  return 60 + Math.max(1, footerLinesCount) * 25 + 6;
}

function drawFooterSection(
  ctx: CanvasRenderingContext2D,
  yStart: number,
  facturacion: FacturacionConfig,
  footerLines: string[]
): number {
  ctx.strokeStyle = C_BORDER;
  ctx.lineWidth = 2;
  ctx.setLineDash([8, 8]);
  ctx.beginPath();
  ctx.moveTo(INNER_X, yStart);
  ctx.lineTo(INNER_RIGHT, yStart);
  ctx.stroke();
  ctx.setLineDash([]);

  const thanks =
    facturacion.mensajeAgradecimiento.trim() || '¡Gracias por su compra y confianza!';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `800 24px ${SANS}`;
  ctx.fillStyle = C_INK;
  ctx.fillText(thanks, CANVAS_WIDTH / 2, yStart + 28);

  let ly = yStart + 60;
  ctx.font = `600 19px ${SANS}`;
  ctx.fillStyle = C_MUTED;
  for (const ln of footerLines) {
    ctx.fillText(ln, CANVAS_WIDTH / 2, ly);
    ly += 25;
  }
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  return ly + 6;
}

export async function buildVentaReceiptPng(params: {
  ventaCalc: VentaHuevoCalculada;
  granjaNombre: string;
  facturacion?: Partial<FacturacionConfig>;
  clienteTelefono?: string;
  huevosPorPanal?: number;
}): Promise<GeneratedReceiptPng> {
  const {
    ventaCalc,
    granjaNombre,
    facturacion: partialFac = {},
    clienteTelefono = '',
    huevosPorPanal = 30,
  } = params;
  const facturacion: FacturacionConfig = { ...DEFAULT_FACTURACION_CONFIG, ...partialFac };
  const v = ventaCalc.raw;
  const logoImg = await loadEcohuevosLogoImage();
  const measureCtx = createCanvasElement(10, 10).getContext('2d')!;

  const horaStr = formatHoraDisplay(v.horaCreacion, v.creadoEn);
  const docNumberText = `N° ${v.numeroFactura || 'S/N'}`;
  const docDateTimeText = `${formatDateCO(v.fecha)}${horaStr ? ` · ${horaStr}` : ''}`;

  const headerLayout = computeReceiptHeaderLayout(measureCtx, {
    granjaNombre,
    facturacion,
    docNumberText,
    docDateTimeText,
    logoImg,
  });

  const motivoLines =
    ventaCalc.anulada && v.motivoAnulacion
      ? wrapLines(measureCtx, `Motivo anulación: ${v.motivoAnulacion}`, INNER_W - 48, `700 21px ${SANS}`)
      : [];
  const notasLines = v.notas?.trim()
    ? wrapLines(measureCtx, `Notas: ${v.notas.trim()}`, INNER_W - 24, `600 21px ${SANS}`)
    : [];
  const footerLines = wrapLines(
    measureCtx,
    facturacion.piePagina.trim() || DEFAULT_FACTURACION_CONFIG.piePagina,
    INNER_W - 40,
    `600 19px ${SANS}`
  );

  const totalsRows: SummaryRowSpec[] = [
    { kind: 'item', label: 'Subtotal huevos', value: formatCOP(v.subtotalVentaCOP) },
  ];
  if (v.descuentoCOP > 0) {
    totalsRows.push({
      kind: 'item',
      label: 'Descuento',
      value: `- ${formatCOP(v.descuentoCOP)}`,
      color: C_RED,
    });
  }
  totalsRows.push({
    kind: 'item',
    label: 'TOTAL A COBRAR',
    value: formatCOP(v.totalCobrarCOP),
    bold: true,
    big: true,
  });
  totalsRows.push({ kind: 'divider' });
  totalsRows.push({
    kind: 'item',
    label: 'Valor pagado',
    value: formatCOP(ventaCalc.anulada ? 0 : ventaCalc.totalPagadoCOP),
    bold: true,
    color: C_GREEN,
  });
  if (ventaCalc.saldoPorCobrarCOP > 0) {
    totalsRows.push({
      kind: 'item',
      label: 'SALDO PENDIENTE',
      value: formatCOP(ventaCalc.saldoPorCobrarCOP),
      bold: true,
      big: true,
      color: C_RED,
    });
  } else {
    totalsRows.push({
      kind: 'item',
      label: 'Saldo pendiente',
      value: formatCOP(0),
      bold: true,
      color: C_GREEN,
    });
  }
  if (ventaCalc.fechaLimitePago) {
    totalsRows.push({
      kind: 'item',
      label: 'Fecha límite de pago',
      value: formatDateCO(ventaCalc.fechaLimitePago),
      color: ventaCalc.vencidaPorFechaLimite ? C_RED : C_MUTED,
    });
  }
  if (ventaCalc.pagada && ventaCalc.fechaCancelacion && ventaCalc.fechaCancelacion !== v.fecha) {
    totalsRows.push({
      kind: 'item',
      label: 'Fecha cancelación total',
      value: formatDateCO(ventaCalc.fechaCancelacion),
      color: C_GREEN,
    });
  }

  const anuladaBoxH = ventaCalc.anulada ? 62 + motivoLines.length * 26 : 0;
  const clientBoxH = 82;
  const tableHeaderH = 46;
  const tableRowH = 74;
  const tableRowGap = 4;
  const itemsBlockH =
    tableHeaderH + 6 + Math.max(1, v.items.length) * (tableRowH + tableRowGap) - tableRowGap;
  const totalsBoxH = measureSummaryBoxHeight(totalsRows);
  const notesBoxH = notasLines.length > 0 ? notasLines.length * 26 + 14 : 0;
  const footerH = measureFooterHeight(footerLines.length);

  const totalHeight =
    headerLayout.afterHeaderY +
    (ventaCalc.anulada ? anuladaBoxH + BLOCK_GAP : 0) +
    clientBoxH +
    BLOCK_GAP +
    itemsBlockH +
    BLOCK_GAP +
    totalsBoxH +
    BLOCK_GAP +
    notesBoxH +
    footerH +
    12 +
    OUTER_PAD;

  const canvas = createCanvasElement(CANVAS_WIDTH, totalHeight);
  const ctx = canvas.getContext('2d')!;

  const badgeLabel = ventaCalc.anulada
    ? 'ANULADA'
    : ventaCalc.pagada
    ? 'PAGADA'
    : 'A CRÉDITO';
  const badgeTone = ventaCalc.anulada
    ? 'anulada'
    : ventaCalc.pagada
    ? 'pagada'
    : 'credito';

  const drawnHeader = drawCardFrameAndHeader(ctx, canvas.height, {
    granjaNombre,
    facturacion,
    docNumberText,
    docDateTimeText,
    titulo: 'Comprobante de venta',
    badgeLabel,
    badgeTone,
    logoImg,
  });

  let y = drawnHeader.afterHeaderY;

  if (ventaCalc.anulada) {
    fillRoundedBox(ctx, INNER_X, y, INNER_W, anuladaBoxH, 16, C_RED_BG, C_RED, 2.5);
    ctx.fillStyle = C_RED;
    ctx.font = `800 24px ${SANS}`;
    ctx.fillText('FACTURA ANULADA — HUEVOS DEVUELTOS A BODEGA', INNER_X + 22, y + 36);
    let my = y + 66;
    ctx.font = `700 21px ${SANS}`;
    for (const ln of motivoLines) {
      ctx.fillText(ln, INNER_X + 22, my);
      my += 26;
    }
    y += anuladaBoxH + BLOCK_GAP;
  }

  // Bloque cliente + forma de pago
  fillRoundedBox(ctx, INNER_X, y, INNER_W, clientBoxH, 18, C_SURFACE_SOFT, C_BORDER, 2);
  ctx.fillStyle = C_MUTED;
  ctx.font = `700 19px ${SANS}`;
  ctx.fillText('CLIENTE', INNER_X + 22, y + 28);
  ctx.fillText('FORMA DE PAGO', INNER_RIGHT - 250, y + 28);

  ctx.fillStyle = C_INK;
  const clientFont = `800 26px ${SANS}`;
  const cliTxt = clienteTelefono ? `${v.clienteNombre} · ${clienteTelefono}` : v.clienteNombre;
  const cliSafe = fitSingleLine(ctx, cliTxt, INNER_RIGHT - 270 - (INNER_X + 22), clientFont);
  ctx.font = clientFont;
  ctx.fillText(cliSafe, INNER_X + 22, y + 64);
  ctx.fillText(formatFormaPagoLabel(v.formaPago), INNER_RIGHT - 250, y + 64);
  y += clientBoxH + BLOCK_GAP;

  // Tabla de calidades vendidas
  fillRoundedBox(ctx, INNER_X, y, INNER_W, tableHeaderH, 14, C_INK);
  ctx.fillStyle = '#FFFDF7';
  ctx.font = `700 20px ${SANS}`;
  ctx.textBaseline = 'middle';
  ctx.fillText('CALIDAD', INNER_X + 22, y + tableHeaderH / 2 + 1);
  ctx.fillText('CANTIDAD', INNER_X + 290, y + tableHeaderH / 2 + 1);
  ctx.textAlign = 'right';
  ctx.fillText('VR. UNIT', INNER_RIGHT - 210, y + tableHeaderH / 2 + 1);
  ctx.fillText('SUBTOTAL', INNER_RIGHT - 22, y + tableHeaderH / 2 + 1);
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  y += tableHeaderH + 6;

  v.items.forEach((it, idx) => {
    const rowY = y;
    const rowBg = idx % 2 === 0 ? '#FFFDF7' : '#FFF8EC';
    fillRoundedBox(ctx, INNER_X, rowY, INNER_W, tableRowH, 12, rowBg, '#EBDAC2', 1.5);

    ctx.fillStyle = C_INK;
    ctx.font = `800 23px ${SANS}`;
    ctx.textBaseline = 'middle';
    ctx.fillText(getCalidadLabel(it.calidad), INNER_X + 22, rowY + tableRowH / 2);

    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = C_MUTED;
    ctx.font = `600 19px ${SANS}`;
    ctx.fillText(
      formatUnidadVentaShort(it.unidad, it.cantidad, huevosPorPanal),
      INNER_X + 290,
      rowY + 31
    );
    ctx.font = `700 18px ${MONO}`;
    ctx.fillText(`${formatInteger(it.cantidadHuevos)} huevos`, INNER_X + 290, rowY + 57);

    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = C_MUTED;
    ctx.font = `600 21px ${MONO}`;
    ctx.fillText(formatCOP(it.precioPorUnidadCOP), INNER_RIGHT - 210, rowY + tableRowH / 2);

    ctx.fillStyle = C_INK;
    ctx.font = `800 24px ${MONO}`;
    ctx.fillText(formatCOP(it.subtotalCOP), INNER_RIGHT - 22, rowY + tableRowH / 2);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';

    y += tableRowH + tableRowGap;
  });

  y += BLOCK_GAP - tableRowGap;

  // Bloque de totales y saldo ajustado al contenido exacto
  const drawnTotalsH = drawSummaryBox(ctx, INNER_X, y, INNER_W, totalsRows);
  y += drawnTotalsH + BLOCK_GAP;

  if (notasLines.length > 0) {
    ctx.font = `600 21px ${SANS}`;
    ctx.fillStyle = C_MUTED;
    for (const ln of notasLines) {
      ctx.fillText(ln, INNER_X + 12, y + 16);
      y += 26;
    }
    y += 14;
  }

  drawFooterSection(ctx, y, facturacion, footerLines);

  const safeNum = (v.numeroFactura || 'SN').replace(/[^a-zA-Z0-9_-]/g, '');
  return canvasToGeneratedPng(
    canvas,
    `Comprobante-Venta-${safeNum}.png`,
    `Comprobante de venta N° ${v.numeroFactura}`,
    `Comprobante de venta N° ${v.numeroFactura} — ${granjaNombre} (${v.clienteNombre})`,
    'venta',
    v.id
  );
}

export async function buildAbonoReceiptPng(params: {
  ventaCalc: VentaHuevoCalculada;
  abonoActual: CobroAbono;
  granjaNombre: string;
  facturacion?: Partial<FacturacionConfig>;
  clienteTelefono?: string;
}): Promise<GeneratedReceiptPng> {
  const {
    ventaCalc,
    abonoActual,
    granjaNombre,
    facturacion: partialFac = {},
    clienteTelefono = '',
  } = params;
  const facturacion: FacturacionConfig = { ...DEFAULT_FACTURACION_CONFIG, ...partialFac };
  const v = ventaCalc.raw;
  const abonosList = ventaCalc.abonos;
  const logoImg = await loadEcohuevosLogoImage();
  const measureCtx = createCanvasElement(10, 10).getContext('2d')!;

  const reciboNum = abonoActual.numeroRecibo ? `N° ${abonoActual.numeroRecibo}` : 'Recibo';
  const horaStr = formatHoraDisplay(undefined, abonoActual.creadoEn);
  const docDateTimeText = `${formatDateCO(abonoActual.fecha)}${horaStr ? ` · ${horaStr}` : ''}`;

  const headerLayout = computeReceiptHeaderLayout(measureCtx, {
    granjaNombre,
    facturacion,
    docNumberText: reciboNum,
    docDateTimeText,
    logoImg,
  });

  const footerLines = wrapLines(
    measureCtx,
    facturacion.piePagina.trim() || DEFAULT_FACTURACION_CONFIG.piePagina,
    INNER_W - 40,
    `600 19px ${SANS}`
  );

  const isPaid = ventaCalc.pagada;
  const sumAbonos = abonosList.reduce((acc, a) => acc + a.montoCOP, 0);
  const summaryRows: SummaryRowSpec[] = [
    {
      kind: 'item',
      label: 'Total factura original',
      value: formatCOP(v.totalCobrarCOP),
      bold: true,
      color: C_INK,
    },
  ];
  if (v.valorPagadoInicialCOP > 0) {
    summaryRows.push({
      kind: 'item',
      label: 'Pago inicial del día de venta',
      value: formatCOP(v.valorPagadoInicialCOP),
      color: C_MUTED,
    });
  }
  summaryRows.push({
    kind: 'item',
    label: 'Total abonado en recibos',
    value: formatCOP(sumAbonos),
    bold: true,
    color: C_GREEN,
  });
  summaryRows.push({ kind: 'divider' });
  summaryRows.push({
    kind: 'item',
    label: 'SALDO PENDIENTE',
    value: formatCOP(ventaCalc.saldoPorCobrarCOP),
    bold: true,
    big: true,
    color: isPaid ? C_GREEN : C_RED,
  });
  if (isPaid && ventaCalc.fechaCancelacion) {
    summaryRows.push({
      kind: 'note',
      text: `Factura cancelada en su totalidad el ${formatDateCO(ventaCalc.fechaCancelacion)}`,
      color: C_GREEN,
    });
  }

  const clientBoxH = 82;
  const tableHeaderH = 46;
  const tableRowH = 60;
  const tableRowGap = 4;
  const rowsBlockH =
    tableHeaderH + 6 + Math.max(1, abonosList.length) * (tableRowH + tableRowGap) - tableRowGap;
  const summaryBoxH = measureSummaryBoxHeight(summaryRows);
  const footerH = measureFooterHeight(footerLines.length);

  const totalHeight =
    headerLayout.afterHeaderY +
    clientBoxH +
    BLOCK_GAP +
    rowsBlockH +
    BLOCK_GAP +
    summaryBoxH +
    BLOCK_GAP +
    footerH +
    12 +
    OUTER_PAD;

  const canvas = createCanvasElement(CANVAS_WIDTH, totalHeight);
  const ctx = canvas.getContext('2d')!;

  const drawnHeader = drawCardFrameAndHeader(ctx, canvas.height, {
    granjaNombre,
    facturacion,
    docNumberText: reciboNum,
    docDateTimeText,
    titulo: `Abono a factura N° ${v.numeroFactura || 'S/N'}`,
    badgeLabel: isPaid ? 'PAGADA' : 'ABONO',
    badgeTone: isPaid ? 'pagada' : 'credito',
    logoImg,
  });

  let y = drawnHeader.afterHeaderY;

  // Info cliente y factura origen
  fillRoundedBox(ctx, INNER_X, y, INNER_W, clientBoxH, 18, C_SURFACE_SOFT, C_BORDER, 2);
  ctx.fillStyle = C_MUTED;
  ctx.font = `700 19px ${SANS}`;
  ctx.fillText('CLIENTE', INNER_X + 22, y + 28);
  ctx.fillText('FACTURA ORIGEN', INNER_RIGHT - 310, y + 28);

  ctx.fillStyle = C_INK;
  const abonoClientFont = `800 25px ${SANS}`;
  const cliLine = clienteTelefono ? `${v.clienteNombre} · ${clienteTelefono}` : v.clienteNombre;
  const cliSafe = fitSingleLine(ctx, cliLine, INNER_RIGHT - 330 - (INNER_X + 22), abonoClientFont);
  ctx.font = abonoClientFont;
  ctx.fillText(cliSafe, INNER_X + 22, y + 64);
  ctx.fillText(
    `N° ${v.numeroFactura} (${formatDateCO(v.fecha)})`,
    INNER_RIGHT - 310,
    y + 64
  );
  y += clientBoxH + BLOCK_GAP;

  // Historial de abonos aplicados a esta factura
  fillRoundedBox(ctx, INNER_X, y, INNER_W, tableHeaderH, 14, C_INK);
  ctx.fillStyle = '#FFFDF7';
  ctx.font = `700 19px ${SANS}`;
  ctx.textBaseline = 'middle';
  ctx.fillText('RECIBO', INNER_X + 22, y + tableHeaderH / 2 + 1);
  ctx.fillText('FECHA', INNER_X + 215, y + tableHeaderH / 2 + 1);
  ctx.fillText('FORMA DE PAGO', INNER_X + 430, y + tableHeaderH / 2 + 1);
  ctx.textAlign = 'right';
  ctx.fillText('VALOR ABONO', INNER_RIGHT - 22, y + tableHeaderH / 2 + 1);
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  y += tableHeaderH + 6;

  abonosList.forEach((ab, idx) => {
    const isCurrent = ab.id === abonoActual.id;
    const bg = isCurrent ? C_GREEN_BG : idx % 2 === 0 ? '#FFFDF7' : '#FFF8EC';
    const border = isCurrent ? C_GREEN : '#EBDAC2';
    fillRoundedBox(ctx, INNER_X, y, INNER_W, tableRowH, 12, bg, border, isCurrent ? 2.5 : 1.5);

    ctx.textBaseline = 'middle';
    ctx.fillStyle = C_INK;
    ctx.font = `800 21px ${MONO}`;
    ctx.fillText(ab.numeroRecibo ? `N° ${ab.numeroRecibo}` : 'Abono', INNER_X + 22, y + tableRowH / 2);

    ctx.font = `600 21px ${MONO}`;
    ctx.fillStyle = C_MUTED;
    ctx.fillText(formatDateCO(ab.fecha), INNER_X + 215, y + tableRowH / 2);

    ctx.font = `700 21px ${SANS}`;
    ctx.fillStyle = C_INK;
    ctx.fillText(
      ab.formaPago === 'transferencia' ? 'Transferencia' : 'Efectivo',
      INNER_X + 430,
      y + tableRowH / 2
    );

    ctx.textAlign = 'right';
    ctx.fillStyle = isCurrent ? C_GREEN : C_INK;
    ctx.font = `800 23px ${MONO}`;
    ctx.fillText(formatCOP(ab.montoCOP), INNER_RIGHT - 22, y + tableRowH / 2);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';

    y += tableRowH + tableRowGap;
  });

  y += BLOCK_GAP - tableRowGap;

  // Resumen de factura y saldo ajustado al contenido
  const drawnSumH = drawSummaryBox(
    ctx,
    INNER_X,
    y,
    INNER_W,
    summaryRows,
    isPaid ? C_GREEN_BG : C_SURFACE,
    isPaid ? C_GREEN : C_BORDER,
    2.5
  );
  y += drawnSumH + BLOCK_GAP;

  drawFooterSection(ctx, y, facturacion, footerLines);

  const safeNum = (abonoActual.numeroRecibo || abonoActual.id.slice(0, 6)).replace(/[^a-zA-Z0-9_-]/g, '');
  const reciboTitulo = abonoActual.numeroRecibo ? `Recibo N° ${abonoActual.numeroRecibo}` : 'Recibo de abono';
  return canvasToGeneratedPng(
    canvas,
    `Recibo-Abono-${safeNum}-Fact-${v.numeroFactura || 'SN'}.png`,
    `Abono a factura N° ${v.numeroFactura} (${reciboTitulo})`,
    `Recibo de abono N° ${abonoActual.numeroRecibo ?? ''} a factura N° ${v.numeroFactura} — ${granjaNombre}`,
    'abono',
    v.id
  );
}

export async function buildEstadoCuentaClientePng(params: {
  clienteResumen: CarteraClienteResumen;
  granjaNombre: string;
  facturacion?: Partial<FacturacionConfig>;
  fechaCorte?: string;
}): Promise<GeneratedReceiptPng> {
  const {
    clienteResumen,
    granjaNombre,
    facturacion: partialFac = {},
    fechaCorte = todayISO(),
  } = params;
  const facturacion: FacturacionConfig = { ...DEFAULT_FACTURACION_CONFIG, ...partialFac };
  const pendientes = clienteResumen.ventasPendientes;
  const logoImg = await loadEcohuevosLogoImage();
  const measureCtx = createCanvasElement(10, 10).getContext('2d')!;

  const docNumberText = 'ESTADO DE CUENTA';
  const docDateTimeText = `Corte: ${formatDateCO(fechaCorte)}`;

  const headerLayout = computeReceiptHeaderLayout(measureCtx, {
    granjaNombre,
    facturacion,
    docNumberText,
    docDateTimeText,
    logoImg,
  });

  const footerLines = wrapLines(
    measureCtx,
    facturacion.piePagina.trim() || DEFAULT_FACTURACION_CONFIG.piePagina,
    INNER_W - 40,
    `600 19px ${SANS}`
  );

  const summaryRows: SummaryRowSpec[] = [
    {
      kind: 'item',
      label: 'Total facturado histórico',
      value: formatCOP(clienteResumen.totalCompradoCOP),
      color: C_MUTED,
    },
    {
      kind: 'item',
      label: 'Total pagado / abonado',
      value: formatCOP(clienteResumen.totalPagadoCOP),
      bold: true,
      color: C_GREEN,
    },
    { kind: 'divider' },
    {
      kind: 'item',
      label: 'SALDO TOTAL PENDIENTE',
      value: formatCOP(clienteResumen.saldoPorCobrarCOP),
      bold: true,
      big: true,
      color: clienteResumen.saldoPorCobrarCOP > 0 ? C_RED : C_GREEN,
    },
  ];

  const clientBoxH = 82;
  const tableHeaderH = 46;
  const tableRowH = 74;
  const tableRowGap = 4;
  const rowsBlockH =
    tableHeaderH + 6 + Math.max(1, pendientes.length) * (tableRowH + tableRowGap) - tableRowGap;
  const summaryBoxH = measureSummaryBoxHeight(summaryRows);
  const footerH = measureFooterHeight(footerLines.length);

  const totalHeight =
    headerLayout.afterHeaderY +
    clientBoxH +
    BLOCK_GAP +
    rowsBlockH +
    BLOCK_GAP +
    summaryBoxH +
    BLOCK_GAP +
    footerH +
    12 +
    OUTER_PAD;

  const canvas = createCanvasElement(CANVAS_WIDTH, totalHeight);
  const ctx = canvas.getContext('2d')!;

  const badgeLabel =
    pendientes.length === 0 && clienteResumen.saldoPorCobrarCOP === 0
      ? 'AL DÍA'
      : clienteResumen.alertaMora
      ? 'CON MORA'
      : 'PENDIENTE';
  const badgeTone =
    pendientes.length === 0 && clienteResumen.saldoPorCobrarCOP === 0
      ? 'pagada'
      : clienteResumen.alertaMora
      ? 'anulada'
      : 'credito';

  const drawnHeader = drawCardFrameAndHeader(ctx, canvas.height, {
    granjaNombre,
    facturacion,
    docNumberText,
    docDateTimeText,
    titulo: 'Estado de cuenta',
    badgeLabel,
    badgeTone,
    logoImg,
  });

  let y = drawnHeader.afterHeaderY;

  // Bloque cliente
  fillRoundedBox(ctx, INNER_X, y, INNER_W, clientBoxH, 18, C_SURFACE_SOFT, C_BORDER, 2);
  ctx.fillStyle = C_MUTED;
  ctx.font = `700 19px ${SANS}`;
  ctx.fillText('CLIENTE', INNER_X + 22, y + 28);
  ctx.fillText('FACTURAS PENDIENTES', INNER_RIGHT - 260, y + 28);

  ctx.fillStyle = C_INK;
  const estadoClientFont = `800 26px ${SANS}`;
  const cliLine = clienteResumen.telefono
    ? `${clienteResumen.clienteNombre} · ${clienteResumen.telefono}`
    : clienteResumen.clienteNombre;
  const cliSafe = fitSingleLine(ctx, cliLine, INNER_RIGHT - 280 - (INNER_X + 22), estadoClientFont);
  ctx.font = estadoClientFont;
  ctx.fillText(cliSafe, INNER_X + 22, y + 64);
  ctx.fillText(
    `${pendientes.length} factura(s)`,
    INNER_RIGHT - 260,
    y + 64
  );
  y += clientBoxH + BLOCK_GAP;

  // Tabla facturas pendientes
  fillRoundedBox(ctx, INNER_X, y, INNER_W, tableHeaderH, 14, C_INK);
  ctx.fillStyle = '#FFFDF7';
  ctx.font = `700 19px ${SANS}`;
  ctx.textBaseline = 'middle';
  ctx.fillText('FACTURA', INNER_X + 22, y + tableHeaderH / 2 + 1);
  ctx.fillText('FECHA / MORA', INNER_X + 195, y + tableHeaderH / 2 + 1);
  ctx.textAlign = 'right';
  ctx.fillText('TOTAL', INNER_RIGHT - 335, y + tableHeaderH / 2 + 1);
  ctx.fillText('ABONADO', INNER_RIGHT - 180, y + tableHeaderH / 2 + 1);
  ctx.fillText('SALDO', INNER_RIGHT - 22, y + tableHeaderH / 2 + 1);
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  y += tableHeaderH + 6;

  if (pendientes.length === 0) {
    fillRoundedBox(ctx, INNER_X, y, INNER_W, tableRowH, 12, C_GREEN_BG, C_GREEN, 2);
    ctx.fillStyle = C_GREEN;
    ctx.font = `800 23px ${SANS}`;
    ctx.textBaseline = 'middle';
    ctx.fillText('Sin facturas pendientes. Cuenta al día.', INNER_X + 24, y + tableRowH / 2);
    ctx.textBaseline = 'alphabetic';
    y += tableRowH + BLOCK_GAP;
  } else {
    pendientes.forEach((vc, idx) => {
      const bg = vc.alertaMora ? C_RED_BG : idx % 2 === 0 ? '#FFFDF7' : '#FFF8EC';
      fillRoundedBox(
        ctx,
        INNER_X,
        y,
        INNER_W,
        tableRowH,
        12,
        bg,
        vc.alertaMora ? C_RED : '#EBDAC2',
        1.5
      );
      ctx.fillStyle = C_INK;
      ctx.font = `800 22px ${MONO}`;
      ctx.fillText(`N° ${vc.raw.numeroFactura || 'S/N'}`, INNER_X + 22, y + 32);
      ctx.fillStyle = C_MUTED;
      ctx.font = `600 18px ${SANS}`;
      ctx.fillText(`${vc.abonos.length} abono(s)`, INNER_X + 22, y + 58);

      ctx.fillStyle = C_INK;
      ctx.font = `700 21px ${MONO}`;
      ctx.fillText(formatDateCO(vc.raw.fecha), INNER_X + 195, y + 32);
      ctx.fillStyle = vc.alertaMora ? C_RED : C_MUTED;
      ctx.font = `700 18px ${SANS}`;
      const moraTxt = vc.fechaLimitePago
        ? `Lím: ${formatDateCO(vc.fechaLimitePago)} (${vc.diasSinPago} d.)`
        : `${vc.diasSinPago} días sin abono`;
      ctx.fillText(moraTxt, INNER_X + 195, y + 58);

      ctx.textAlign = 'right';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = C_MUTED;
      ctx.font = `600 21px ${MONO}`;
      ctx.fillText(formatCOP(vc.raw.totalCobrarCOP), INNER_RIGHT - 335, y + tableRowH / 2);
      ctx.fillStyle = C_GREEN;
      ctx.fillText(formatCOP(vc.totalPagadoCOP), INNER_RIGHT - 180, y + tableRowH / 2);
      ctx.fillStyle = C_RED;
      ctx.font = `800 23px ${MONO}`;
      ctx.fillText(formatCOP(vc.saldoPorCobrarCOP), INNER_RIGHT - 22, y + tableRowH / 2);
      ctx.textAlign = 'left';
      ctx.textBaseline = 'alphabetic';

      y += tableRowH + tableRowGap;
    });
    y += BLOCK_GAP - tableRowGap;
  }

  // Resumen de saldo pendiente ajustado al contenido
  const drawnSumH = drawSummaryBox(ctx, INNER_X, y, INNER_W, summaryRows, C_SURFACE, C_BORDER, 2.5);
  y += drawnSumH + BLOCK_GAP;

  drawFooterSection(ctx, y, facturacion, footerLines);

  const safeClient = clienteResumen.clienteNombre.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 24);
  return canvasToGeneratedPng(
    canvas,
    `Estado-Cuenta-${safeClient}-${fechaCorte}.png`,
    `Estado de cuenta — ${clienteResumen.clienteNombre}`,
    `Estado de cuenta de ${clienteResumen.clienteNombre} — ${granjaNombre}. Saldo pendiente: ${formatCOP(
      clienteResumen.saldoPorCobrarCOP
    )}`,
    'estado_cuenta'
  );
}

export function downloadReceiptPng(receipt: GeneratedReceiptPng): void {
  const url = URL.createObjectURL(receipt.blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = receipt.filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function shareOrDownloadReceiptPng(
  receipt: GeneratedReceiptPng
): Promise<{ method: 'shared' | 'downloaded' | 'cancelled'; message: string }> {
  const file = new File([receipt.blob], receipt.filename, { type: 'image/png' });
  const navShare = navigator as Navigator & { canShare?: (data: ShareData) => boolean };
  if (
    typeof navShare.share === 'function' &&
    (!navShare.canShare || navShare.canShare({ files: [file] }))
  ) {
    try {
      await navShare.share({
        title: receipt.title,
        text: receipt.shareText,
        files: [file],
      });
      return {
        method: 'shared',
        message: 'Comprobante enviado correctamente.',
      };
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') {
        return {
          method: 'cancelled',
          message: 'Compartir cancelado.',
        };
      }
      // Fallback a descarga si falla en iFrame/navegador restringido
    }
  }

  downloadReceiptPng(receipt);
  return {
    method: 'downloaded',
    message:
      'Tu navegador no permitió abrir la hoja de compartir directamente. Descargamos la imagen PNG: envíala manualmente por WhatsApp o correo.',
  };
}
