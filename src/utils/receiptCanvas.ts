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
const MARGIN_X = 56;
const CARD_X = MARGIN_X;
const CARD_W = CANVAS_WIDTH - MARGIN_X * 2; // 968 px
const INNER_X = CARD_X + 44;
const INNER_W = CARD_W - 88; // 880 px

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
const C_GREEN = '#3F6B23';
const C_GREEN_BG = '#EDF5E6';
const C_AMBER_BG = '#FEF4DA';
const C_AMBER_TEXT = '#8A5200';

const SANS = '"Plus Jakarta Sans", system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
const MONO = '"JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, monospace';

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

let ecohuevosLogoPromise: Promise<HTMLImageElement | null> | null = null;

async function loadEcohuevosLogoImage(): Promise<HTMLImageElement | null> {
  if (typeof window === 'undefined' || typeof Image === 'undefined') return null;
  if (!ecohuevosLogoPromise) {
    ecohuevosLogoPromise = (async () => {
      try {
        const res = await fetch('/logo_ecohuevos.png');
        if (!res.ok) return null;
        const blob = await res.blob();
        const dataUrl = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : '');
          reader.onerror = () => reject(reader.error ?? new Error('Error leyendo logo'));
          reader.readAsDataURL(blob);
        });
        if (!dataUrl) return null;
        return await new Promise<HTMLImageElement | null>((resolve) => {
          const img = new Image();
          img.onload = () => resolve(img);
          img.onerror = () => resolve(null);
          img.src = dataUrl;
        });
      } catch {
        return null;
      }
    })();
  }
  return ecohuevosLogoPromise;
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

  fillRoundedBox(ctx, x, y, w, h, 20, bg, border, 3);
  ctx.font = `800 30px ${SANS}`;
  ctx.fillStyle = fg;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, x + w / 2, y + h / 2 + 1);
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
}

function computeReceiptHeaderLayout(
  ctx: CanvasRenderingContext2D,
  granjaNombre: string,
  facturacion: FacturacionConfig,
  logoImg: HTMLImageElement | null
): {
  logoW: number;
  logoH: number;
  farmLines: string[];
  metaLines: string[];
  headerContentHeight: number;
} {
  const logoW = logoImg ? 280 : 0;
  const logoH =
    logoImg && logoImg.naturalWidth > 0
      ? Math.round((logoImg.naturalHeight / logoImg.naturalWidth) * logoW)
      : logoImg
      ? 340
      : 0;
  const farmLines = wrapLines(
    ctx,
    granjaNombre.trim() || 'Ecohuevos',
    INNER_W - 40,
    `800 36px ${SANS}`
  ).slice(0, 2);

  const line1Parts: string[] = [];
  if (facturacion.nitCedula.trim()) line1Parts.push(`NIT/CC: ${facturacion.nitCedula.trim()}`);
  if (facturacion.telefonoGranja.trim()) line1Parts.push(`Tel: ${facturacion.telefonoGranja.trim()}`);
  const metaParts: string[] = [];
  if (line1Parts.length > 0) metaParts.push(line1Parts.join('  ·  '));
  if (facturacion.direccionEmpresa?.trim()) {
    metaParts.push(facturacion.direccionEmpresa.trim());
  }
  const metaRaw = metaParts.join('\n');
  const metaLines = metaRaw
    ? wrapLines(ctx, metaRaw, INNER_W - 60, `600 22px ${SANS}`).slice(0, 3)
    : ['Producción y comercialización avícola'];

  const headerContentHeight =
    42 + // top stripe + spacing
    (logoH > 0 ? logoH + 18 : 12) +
    farmLines.length * 42 +
    metaLines.length * 29 +
    22 +
    124 + // title & status badge box
    24;

  return { logoW, logoH, farmLines, metaLines, headerContentHeight };
}

function drawReceiptHeader(
  ctx: CanvasRenderingContext2D,
  params: {
    granjaNombre: string;
    facturacion: FacturacionConfig;
    titulo: string;
    subtituloFecha: string;
    badgeLabel: string;
    badgeTone: 'pagada' | 'credito' | 'anulada';
    logoImg: HTMLImageElement | null;
  }
): number {
  const { granjaNombre, facturacion, titulo, subtituloFecha, badgeLabel, badgeTone, logoImg } = params;
  const layout = computeReceiptHeaderLayout(ctx, granjaNombre, facturacion, logoImg);

  // Banda superior de identidad (verde bosque Ecohuevos + línea dorada)
  fillRoundedBox(ctx, CARD_X, CARD_X, CARD_W, 18, 12, '#1F4A2A');
  ctx.fillStyle = C_YOLK;
  ctx.fillRect(CARD_X + 24, CARD_X + 18, CARD_W - 48, 6);

  let curY = CARD_X + 42;

  if (logoImg && layout.logoW > 0 && layout.logoH > 0) {
    const logoX = Math.round((CANVAS_WIDTH - layout.logoW) / 2);
    fillRoundedBox(
      ctx,
      logoX - 10,
      curY - 8,
      layout.logoW + 20,
      layout.logoH + 16,
      28,
      C_BG,
      '#EBDAC2',
      2
    );
    ctx.drawImage(logoImg, logoX, curY, layout.logoW, layout.logoH);
    curY += layout.logoH + 28;
  } else {
    curY += 12;
  }

  ctx.textAlign = 'center';
  for (const ln of layout.farmLines) {
    ctx.font = `800 36px ${SANS}`;
    ctx.fillStyle = C_INK;
    ctx.fillText(ln, CANVAS_WIDTH / 2, curY);
    curY += 42;
  }

  ctx.font = `600 22px ${SANS}`;
  ctx.fillStyle = C_MUTED;
  for (const ln of layout.metaLines) {
    ctx.fillText(ln, CANVAS_WIDTH / 2, curY);
    curY += 29;
  }
  ctx.textAlign = 'left';

  const afterHeaderY = curY + 14;

  // Caja título del comprobante + sello de estado
  fillRoundedBox(ctx, INNER_X, afterHeaderY, INNER_W, 124, 24, C_SURFACE, C_BORDER, 2);
  ctx.fillStyle = C_RED;
  ctx.font = `800 34px ${SANS}`;
  ctx.fillText(titulo, INNER_X + 26, afterHeaderY + 52);

  ctx.fillStyle = C_MUTED;
  ctx.font = `600 23px ${SANS}`;
  ctx.fillText(subtituloFecha, INNER_X + 26, afterHeaderY + 94);

  drawStatusPill(
    ctx,
    INNER_X + INNER_W - 266,
    afterHeaderY + 26,
    240,
    72,
    badgeLabel,
    badgeTone
  );

  return afterHeaderY + 148;
}

function drawFooterSection(
  ctx: CanvasRenderingContext2D,
  yStart: number,
  facturacion: FacturacionConfig
): number {
  let y = yStart + 8;
  ctx.strokeStyle = C_BORDER;
  ctx.lineWidth = 2;
  ctx.setLineDash([8, 8]);
  ctx.beginPath();
  ctx.moveTo(INNER_X, y);
  ctx.lineTo(INNER_X + INNER_W, y);
  ctx.stroke();
  ctx.setLineDash([]);

  y += 40;
  const thanks =
    facturacion.mensajeAgradecimiento.trim() || '¡Gracias por su compra y confianza!';
  ctx.font = `800 26px ${SANS}`;
  ctx.fillStyle = C_INK;
  ctx.textAlign = 'center';
  ctx.fillText(thanks, CANVAS_WIDTH / 2, y);

  y += 38;
  const footerText =
    facturacion.piePagina.trim() ||
    DEFAULT_FACTURACION_CONFIG.piePagina;
  const footerLines = wrapLines(ctx, footerText, INNER_W - 40, `600 20px ${SANS}`);
  ctx.font = `600 20px ${SANS}`;
  ctx.fillStyle = C_MUTED;
  for (const ln of footerLines) {
    ctx.fillText(ln, CANVAS_WIDTH / 2, y);
    y += 28;
  }
  ctx.textAlign = 'left';
  return y + 18;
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
  const headerLayout = computeReceiptHeaderLayout(measureCtx, granjaNombre, facturacion, logoImg);

  const motivoLines =
    ventaCalc.anulada && v.motivoAnulacion
      ? wrapLines(measureCtx, `Motivo anulación: ${v.motivoAnulacion}`, INNER_W - 52, `700 22px ${SANS}`)
      : [];
  const notasLines = v.notas?.trim()
    ? wrapLines(measureCtx, `Notas: ${v.notas.trim()}`, INNER_W - 52, `600 22px ${SANS}`)
    : [];
  const footerLines = wrapLines(
    measureCtx,
    facturacion.piePagina.trim() || DEFAULT_FACTURACION_CONFIG.piePagina,
    INNER_W - 40,
    `600 20px ${SANS}`
  );

  const itemsHeight = Math.max(1, v.items.length) * 84 + 62;
  const anuladaBoxH = ventaCalc.anulada ? 88 + motivoLines.length * 28 : 0;
  const notesBoxH = notasLines.length > 0 ? 32 + notasLines.length * 28 : 0;
  const totalsLinesCount =
    3 + // Subtotal + Total + Pagado
    (v.descuentoCOP > 0 ? 1 : 0) +
    (ventaCalc.saldoPorCobrarCOP > 0 ? 1 : 0) +
    (ventaCalc.fechaLimitePago ? 1 : 0) +
    (ventaCalc.pagada && ventaCalc.fechaCancelacion && ventaCalc.fechaCancelacion !== v.fecha ? 1 : 0);
  const totalsBoxH = 88 + totalsLinesCount * 46 + (ventaCalc.saldoPorCobrarCOP > 0 ? 28 : 0);
  const totalHeight =
    MARGIN_X * 2 +
    headerLayout.headerContentHeight +
    anuladaBoxH +
    118 + // Client box
    itemsHeight +
    30 +
    totalsBoxH +
    notesBoxH +
    120 +
    footerLines.length * 28;

  const canvas = createCanvasElement(CANVAS_WIDTH, totalHeight);
  const ctx = canvas.getContext('2d')!;

  // Fondo crema cálido y tarjeta principal
  ctx.fillStyle = C_BG;
  ctx.fillRect(0, 0, CANVAS_WIDTH, canvas.height);
  fillRoundedBox(ctx, CARD_X, CARD_X, CARD_W, canvas.height - MARGIN_X * 2, 34, C_CARD, C_BORDER, 3);

  const horaStr = formatHoraDisplay(v.horaCreacion, v.creadoEn);
  const subtituloFecha = `${formatDateCO(v.fecha)}${horaStr ? ` · ${horaStr}` : ''}`;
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

  let y = drawReceiptHeader(ctx, {
    granjaNombre,
    facturacion,
    titulo: `Comprobante de venta N° ${v.numeroFactura || 'S/N'}`,
    subtituloFecha,
    badgeLabel,
    badgeTone,
    logoImg,
  });

  if (ventaCalc.anulada) {
    const hAnu = 68 + motivoLines.length * 28;
    fillRoundedBox(ctx, INNER_X, y, INNER_W, hAnu, 20, C_RED_BG, C_RED, 3);
    ctx.fillStyle = C_RED;
    ctx.font = `800 26px ${SANS}`;
    ctx.fillText('FACTURA ANULADA — HUEVOS DEVUELTOS A BODEGA', INNER_X + 26, y + 40);
    let my = y + 72;
    ctx.font = `700 22px ${SANS}`;
    for (const ln of motivoLines) {
      ctx.fillText(ln, INNER_X + 26, my);
      my += 28;
    }
    y += hAnu + 20;
  }

  // Bloque cliente + forma de pago
  fillRoundedBox(ctx, INNER_X, y, INNER_W, 96, 20, C_SURFACE_SOFT, C_BORDER, 2);
  ctx.fillStyle = C_MUTED;
  ctx.font = `700 20px ${SANS}`;
  ctx.fillText('CLIENTE', INNER_X + 24, y + 32);
  ctx.fillText('FORMA DE PAGO', INNER_X + INNER_W - 280, y + 32);

  ctx.fillStyle = C_INK;
  ctx.font = `800 28px ${SANS}`;
  const cliTxt = clienteTelefono ? `${v.clienteNombre} · ${clienteTelefono}` : v.clienteNombre;
  ctx.fillText(cliTxt.slice(0, 42), INNER_X + 24, y + 72);
  ctx.fillText(formatFormaPagoLabel(v.formaPago), INNER_X + INNER_W - 280, y + 72);
  y += 118;

  // Tabla de calidades vendidas
  fillRoundedBox(ctx, INNER_X, y, INNER_W, 54, 16, C_INK);
  ctx.fillStyle = '#FFFDF7';
  ctx.font = `700 21px ${SANS}`;
  ctx.fillText('CALIDAD', INNER_X + 22, y + 34);
  ctx.fillText('CANTIDAD', INNER_X + 275, y + 34);
  ctx.textAlign = 'right';
  ctx.fillText('VR. UNIT', INNER_X + INNER_W - 210, y + 34);
  ctx.fillText('SUBTOTAL', INNER_X + INNER_W - 22, y + 34);
  ctx.textAlign = 'left';
  y += 58;

  v.items.forEach((it, idx) => {
    const rowY = y;
    const rowBg = idx % 2 === 0 ? '#FFFDF7' : '#FFF8EC';
    fillRoundedBox(ctx, INNER_X, rowY, INNER_W, 80, 14, rowBg, '#EBDAC2', 1.5);

    ctx.fillStyle = C_INK;
    ctx.font = `800 24px ${SANS}`;
    ctx.fillText(getCalidadLabel(it.calidad), INNER_X + 22, rowY + 38);

    ctx.fillStyle = C_MUTED;
    ctx.font = `600 20px ${SANS}`;
    ctx.fillText(
      formatUnidadVentaShort(it.unidad, it.cantidad, huevosPorPanal),
      INNER_X + 275,
      rowY + 34
    );
    ctx.font = `700 19px ${MONO}`;
    ctx.fillText(`${formatInteger(it.cantidadHuevos)} huevos`, INNER_X + 275, rowY + 62);

    ctx.textAlign = 'right';
    ctx.fillStyle = C_MUTED;
    ctx.font = `600 22px ${MONO}`;
    ctx.fillText(formatCOP(it.precioPorUnidadCOP), INNER_X + INNER_W - 210, rowY + 48);

    ctx.fillStyle = C_INK;
    ctx.font = `800 25px ${MONO}`;
    ctx.fillText(formatCOP(it.subtotalCOP), INNER_X + INNER_W - 22, rowY + 48);
    ctx.textAlign = 'left';

    y += 84;
  });

  y += 22;

  // Bloque de totales y saldo
  fillRoundedBox(ctx, INNER_X, y, INNER_W, totalsBoxH, 24, C_SURFACE, C_BORDER, 2);
  let ty = y + 44;
  const drawTotalRow = (
    label: string,
    val: string,
    opts: { bold?: boolean; big?: boolean; color?: string } = {}
  ) => {
    ctx.fillStyle = opts.color ?? (opts.bold ? C_INK : C_MUTED);
    ctx.font = `${opts.bold ? 800 : 600} ${opts.big ? 32 : 24}px ${SANS}`;
    ctx.fillText(label, INNER_X + 28, ty);

    ctx.textAlign = 'right';
    ctx.font = `${opts.bold ? 800 : 700} ${opts.big ? 34 : 25}px ${MONO}`;
    ctx.fillText(val, INNER_X + INNER_W - 28, ty);
    ctx.textAlign = 'left';
    ty += opts.big ? 52 : 44;
  };

  drawTotalRow('Subtotal huevos', formatCOP(v.subtotalVentaCOP));
  if (v.descuentoCOP > 0) {
    drawTotalRow('Descuento', `- ${formatCOP(v.descuentoCOP)}`, { color: C_RED });
  }
  drawTotalRow('TOTAL A COBRAR', formatCOP(v.totalCobrarCOP), { bold: true, big: true });

  ctx.strokeStyle = C_BORDER;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(INNER_X + 26, ty - 26);
  ctx.lineTo(INNER_X + INNER_W - 26, ty - 26);
  ctx.stroke();

  drawTotalRow(
    'Valor pagado',
    formatCOP(ventaCalc.anulada ? 0 : ventaCalc.totalPagadoCOP),
    { bold: true, color: C_GREEN }
  );

  if (ventaCalc.saldoPorCobrarCOP > 0) {
    drawTotalRow(
      'SALDO PENDIENTE',
      formatCOP(ventaCalc.saldoPorCobrarCOP),
      { bold: true, big: true, color: C_RED }
    );
  } else {
    drawTotalRow('Saldo pendiente', formatCOP(0), { bold: true, color: C_GREEN });
  }

  if (ventaCalc.fechaLimitePago) {
    drawTotalRow(
      'Fecha límite de pago',
      formatDateCO(ventaCalc.fechaLimitePago),
      { color: ventaCalc.vencidaPorFechaLimite ? C_RED : C_MUTED }
    );
  }
  if (ventaCalc.pagada && ventaCalc.fechaCancelacion && ventaCalc.fechaCancelacion !== v.fecha) {
    drawTotalRow('Fecha cancelación total', formatDateCO(ventaCalc.fechaCancelacion), {
      color: C_GREEN,
    });
  }

  y += totalsBoxH + 18;

  if (notasLines.length > 0) {
    for (const ln of notasLines) {
      ctx.font = `600 22px ${SANS}`;
      ctx.fillStyle = C_MUTED;
      ctx.fillText(ln, INNER_X + 12, y + 18);
      y += 28;
    }
    y += 10;
  }

  drawFooterSection(ctx, y, facturacion);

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
  const headerLayout = computeReceiptHeaderLayout(measureCtx, granjaNombre, facturacion, logoImg);
  const footerLines = wrapLines(
    measureCtx,
    facturacion.piePagina.trim() || DEFAULT_FACTURACION_CONFIG.piePagina,
    INNER_W - 40,
    `600 20px ${SANS}`
  );

  const reciboTitulo = abonoActual.numeroRecibo ? `Recibo N° ${abonoActual.numeroRecibo}` : 'Recibo de abono';
  const rowsHeight = Math.max(1, abonosList.length) * 68 + 58;
  const summaryBoxH = 260;
  const totalHeight =
    MARGIN_X * 2 +
    headerLayout.headerContentHeight +
    126 + // Client & factura info
    rowsHeight +
    28 +
    summaryBoxH +
    120 +
    footerLines.length * 28;

  const canvas = createCanvasElement(CANVAS_WIDTH, totalHeight);
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = C_BG;
  ctx.fillRect(0, 0, CANVAS_WIDTH, canvas.height);
  fillRoundedBox(ctx, CARD_X, CARD_X, CARD_W, canvas.height - MARGIN_X * 2, 34, C_CARD, C_BORDER, 3);

  const isPaid = ventaCalc.pagada;
  let y = drawReceiptHeader(ctx, {
    granjaNombre,
    facturacion,
    titulo: `Abono a factura N° ${v.numeroFactura || 'S/N'}`,
    subtituloFecha: `${reciboTitulo} · Fecha abono: ${formatDateCO(abonoActual.fecha)}`,
    badgeLabel: isPaid ? 'PAGADA' : 'ABONO',
    badgeTone: isPaid ? 'pagada' : 'credito',
    logoImg,
  });

  // Info cliente y factura origen
  fillRoundedBox(ctx, INNER_X, y, INNER_W, 106, 20, C_SURFACE_SOFT, C_BORDER, 2);
  ctx.fillStyle = C_MUTED;
  ctx.font = `700 20px ${SANS}`;
  ctx.fillText('CLIENTE', INNER_X + 24, y + 32);
  ctx.fillText('FACTURA ORIGEN', INNER_X + INNER_W - 310, y + 32);

  ctx.fillStyle = C_INK;
  ctx.font = `800 26px ${SANS}`;
  const cliLine = clienteTelefono ? `${v.clienteNombre} · ${clienteTelefono}` : v.clienteNombre;
  ctx.fillText(cliLine.slice(0, 40), INNER_X + 24, y + 72);
  ctx.fillText(
    `N° ${v.numeroFactura} (${formatDateCO(v.fecha)})`,
    INNER_X + INNER_W - 310,
    y + 72
  );
  y += 126;

  // Historial de abonos aplicados a esta factura
  fillRoundedBox(ctx, INNER_X, y, INNER_W, 52, 16, C_INK);
  ctx.fillStyle = '#FFFDF7';
  ctx.font = `700 20px ${SANS}`;
  ctx.fillText('RECIBO', INNER_X + 22, y + 33);
  ctx.fillText('FECHA', INNER_X + 205, y + 33);
  ctx.fillText('FORMA DE PAGO', INNER_X + 410, y + 33);
  ctx.textAlign = 'right';
  ctx.fillText('VALOR ABONO', INNER_X + INNER_W - 22, y + 33);
  ctx.textAlign = 'left';
  y += 56;

  abonosList.forEach((ab, idx) => {
    const isCurrent = ab.id === abonoActual.id;
    const bg = isCurrent ? C_GREEN_BG : idx % 2 === 0 ? '#FFFDF7' : '#FFF8EC';
    const border = isCurrent ? C_GREEN : '#EBDAC2';
    fillRoundedBox(ctx, INNER_X, y, INNER_W, 64, 14, bg, border, isCurrent ? 2.5 : 1.5);

    ctx.fillStyle = C_INK;
    ctx.font = `800 22px ${MONO}`;
    ctx.fillText(ab.numeroRecibo ? `N° ${ab.numeroRecibo}` : 'Abono', INNER_X + 22, y + 40);

    ctx.font = `600 22px ${MONO}`;
    ctx.fillStyle = C_MUTED;
    ctx.fillText(formatDateCO(ab.fecha), INNER_X + 205, y + 40);

    ctx.font = `700 22px ${SANS}`;
    ctx.fillStyle = C_INK;
    ctx.fillText(
      ab.formaPago === 'transferencia' ? 'Transferencia' : 'Efectivo',
      INNER_X + 410,
      y + 40
    );

    ctx.textAlign = 'right';
    ctx.fillStyle = isCurrent ? C_GREEN : C_INK;
    ctx.font = `800 24px ${MONO}`;
    ctx.fillText(formatCOP(ab.montoCOP), INNER_X + INNER_W - 22, y + 40);
    ctx.textAlign = 'left';

    y += 68;
  });

  y += 22;

  // Bloque resumen de factura y saldo grande
  fillRoundedBox(
    ctx,
    INNER_X,
    y,
    INNER_W,
    summaryBoxH,
    24,
    isPaid ? C_GREEN_BG : C_SURFACE,
    isPaid ? C_GREEN : C_BORDER,
    2.5
  );
  let sy = y + 46;
  const drawSumRow = (lbl: string, val: string, color = C_INK, bold = false) => {
    ctx.fillStyle = color;
    ctx.font = `${bold ? 800 : 600} 24px ${SANS}`;
    ctx.fillText(lbl, INNER_X + 28, sy);
    ctx.textAlign = 'right';
    ctx.font = `${bold ? 800 : 700} 25px ${MONO}`;
    ctx.fillText(val, INNER_X + INNER_W - 28, sy);
    ctx.textAlign = 'left';
    sy += 42;
  };

  drawSumRow('Total factura original', formatCOP(v.totalCobrarCOP), C_INK, true);
  if (v.valorPagadoInicialCOP > 0) {
    drawSumRow('Pago inicial del día de venta', formatCOP(v.valorPagadoInicialCOP), C_MUTED);
  }
  const sumAbonos = abonosList.reduce((acc, a) => acc + a.montoCOP, 0);
  drawSumRow('Total abonado en recibos', formatCOP(sumAbonos), C_GREEN, true);

  sy += 12;
  ctx.fillStyle = isPaid ? C_GREEN : C_RED;
  ctx.font = `800 32px ${SANS}`;
  ctx.fillText(isPaid ? 'SALDO PENDIENTE' : 'SALDO PENDIENTE', INNER_X + 28, sy + 12);
  ctx.textAlign = 'right';
  ctx.font = `800 44px ${MONO}`;
  ctx.fillText(formatCOP(ventaCalc.saldoPorCobrarCOP), INNER_X + INNER_W - 28, sy + 14);
  ctx.textAlign = 'left';

  if (isPaid && ventaCalc.fechaCancelacion) {
    ctx.fillStyle = C_GREEN;
    ctx.font = `800 22px ${SANS}`;
    ctx.fillText(
      `Factura cancelada en su totalidad el ${formatDateCO(ventaCalc.fechaCancelacion)}`,
      INNER_X + 28,
      y + summaryBoxH - 22
    );
  }

  y += summaryBoxH + 22;
  drawFooterSection(ctx, y, facturacion);

  const safeNum = (abonoActual.numeroRecibo || abonoActual.id.slice(0, 6)).replace(/[^a-zA-Z0-9_-]/g, '');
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
  const headerLayout = computeReceiptHeaderLayout(measureCtx, granjaNombre, facturacion, logoImg);
  const footerLines = wrapLines(
    measureCtx,
    facturacion.piePagina.trim() || DEFAULT_FACTURACION_CONFIG.piePagina,
    INNER_W - 40,
    `600 20px ${SANS}`
  );

  const rowsHeight = Math.max(1, pendientes.length) * 86 + 58;
  const totalHeight =
    MARGIN_X * 2 +
    headerLayout.headerContentHeight +
    112 +
    rowsHeight +
    28 +
    176 +
    120 +
    footerLines.length * 28;

  const canvas = createCanvasElement(CANVAS_WIDTH, totalHeight);
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = C_BG;
  ctx.fillRect(0, 0, CANVAS_WIDTH, canvas.height);
  fillRoundedBox(ctx, CARD_X, CARD_X, CARD_W, canvas.height - MARGIN_X * 2, 34, C_CARD, C_BORDER, 3);

  let y = drawReceiptHeader(ctx, {
    granjaNombre,
    facturacion,
    titulo: 'Estado de cuenta de cliente',
    subtituloFecha: `Fecha de corte: ${formatDateCO(fechaCorte)}`,
    badgeLabel: clienteResumen.alertaMora ? 'CON MORA' : 'PENDIENTE',
    badgeTone: clienteResumen.alertaMora ? 'anulada' : 'credito',
    logoImg,
  });

  // Bloque cliente
  fillRoundedBox(ctx, INNER_X, y, INNER_W, 92, 20, C_SURFACE_SOFT, C_BORDER, 2);
  ctx.fillStyle = C_MUTED;
  ctx.font = `700 20px ${SANS}`;
  ctx.fillText('CLIENTE', INNER_X + 24, y + 32);
  ctx.fillText('FACTURAS PENDIENTES', INNER_X + INNER_W - 280, y + 32);

  ctx.fillStyle = C_INK;
  ctx.font = `800 28px ${SANS}`;
  const cliLine = clienteResumen.telefono
    ? `${clienteResumen.clienteNombre} · ${clienteResumen.telefono}`
    : clienteResumen.clienteNombre;
  ctx.fillText(cliLine.slice(0, 40), INNER_X + 24, y + 70);
  ctx.fillText(
    `${pendientes.length} factura(s)`,
    INNER_X + INNER_W - 280,
    y + 70
  );
  y += 112;

  // Tabla facturas pendientes
  fillRoundedBox(ctx, INNER_X, y, INNER_W, 52, 16, C_INK);
  ctx.fillStyle = '#FFFDF7';
  ctx.font = `700 20px ${SANS}`;
  ctx.fillText('FACTURA', INNER_X + 22, y + 33);
  ctx.fillText('FECHA / MORA', INNER_X + 190, y + 33);
  ctx.textAlign = 'right';
  ctx.fillText('TOTAL', INNER_X + INNER_W - 335, y + 33);
  ctx.fillText('ABONADO', INNER_X + INNER_W - 180, y + 33);
  ctx.fillText('SALDO', INNER_X + INNER_W - 22, y + 33);
  ctx.textAlign = 'left';
  y += 56;

  if (pendientes.length === 0) {
    fillRoundedBox(ctx, INNER_X, y, INNER_W, 80, 14, C_GREEN_BG, C_GREEN, 2);
    ctx.fillStyle = C_GREEN;
    ctx.font = `800 24px ${SANS}`;
    ctx.fillText('Sin facturas pendientes. Cuenta al día.', INNER_X + 26, y + 48);
    y += 86;
  } else {
    pendientes.forEach((vc, idx) => {
      const bg = vc.alertaMora ? C_RED_BG : idx % 2 === 0 ? '#FFFDF7' : '#FFF8EC';
      fillRoundedBox(
        ctx,
        INNER_X,
        y,
        INNER_W,
        82,
        14,
        bg,
        vc.alertaMora ? C_RED : '#EBDAC2',
        1.5
      );
      ctx.fillStyle = C_INK;
      ctx.font = `800 23px ${MONO}`;
      ctx.fillText(`N° ${vc.raw.numeroFactura || 'S/N'}`, INNER_X + 22, y + 38);
      ctx.fillStyle = C_MUTED;
      ctx.font = `600 18px ${SANS}`;
      ctx.fillText(`${vc.abonos.length} abono(s)`, INNER_X + 22, y + 66);

      ctx.fillStyle = C_INK;
      ctx.font = `700 22px ${MONO}`;
      ctx.fillText(formatDateCO(vc.raw.fecha), INNER_X + 190, y + 38);
      ctx.fillStyle = vc.alertaMora ? C_RED : C_MUTED;
      ctx.font = `700 18px ${SANS}`;
      const moraTxt = vc.fechaLimitePago
        ? `Lím: ${formatDateCO(vc.fechaLimitePago)} (${vc.diasSinPago} d.)`
        : `${vc.diasSinPago} días sin abono`;
      ctx.fillText(moraTxt, INNER_X + 190, y + 66);

      ctx.textAlign = 'right';
      ctx.fillStyle = C_MUTED;
      ctx.font = `600 22px ${MONO}`;
      ctx.fillText(formatCOP(vc.raw.totalCobrarCOP), INNER_X + INNER_W - 335, y + 48);
      ctx.fillStyle = C_GREEN;
      ctx.fillText(formatCOP(vc.totalPagadoCOP), INNER_X + INNER_W - 180, y + 48);
      ctx.fillStyle = C_RED;
      ctx.font = `800 24px ${MONO}`;
      ctx.fillText(formatCOP(vc.saldoPorCobrarCOP), INNER_X + INNER_W - 22, y + 48);
      ctx.textAlign = 'left';

      y += 86;
    });
  }

  y += 22;

  // Gran resumen de saldo pendiente
  fillRoundedBox(ctx, INNER_X, y, INNER_W, 176, 24, C_SURFACE, C_BORDER, 2.5);
  ctx.fillStyle = C_MUTED;
  ctx.font = `700 22px ${SANS}`;
  ctx.fillText('Total facturado histórico', INNER_X + 28, y + 44);
  ctx.textAlign = 'right';
  ctx.font = `700 24px ${MONO}`;
  ctx.fillText(formatCOP(clienteResumen.totalCompradoCOP), INNER_X + INNER_W - 28, y + 44);
  ctx.textAlign = 'left';

  ctx.fillStyle = C_GREEN;
  ctx.font = `700 22px ${SANS}`;
  ctx.fillText('Total pagado / abonado', INNER_X + 28, y + 84);
  ctx.textAlign = 'right';
  ctx.font = `700 24px ${MONO}`;
  ctx.fillText(formatCOP(clienteResumen.totalPagadoCOP), INNER_X + INNER_W - 28, y + 84);
  ctx.textAlign = 'left';

  ctx.fillStyle = C_RED;
  ctx.font = `800 32px ${SANS}`;
  ctx.fillText('SALDO TOTAL PENDIENTE', INNER_X + 28, y + 144);
  ctx.textAlign = 'right';
  ctx.font = `800 44px ${MONO}`;
  ctx.fillText(formatCOP(clienteResumen.saldoPorCobrarCOP), INNER_X + INNER_W - 28, y + 146);
  ctx.textAlign = 'left';

  y += 196;
  drawFooterSection(ctx, y, facturacion);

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
