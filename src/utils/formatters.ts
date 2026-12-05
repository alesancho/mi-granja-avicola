import { ClimaLabel, PresentacionAlimento, RangoAltitud, SemaforoEstado } from '../types/farm';

export function formatCOP(value: number | null | undefined): string {
  if (value === null || value === undefined || Number.isNaN(value) || !Number.isFinite(value)) {
    return '-';
  }
  const rounded = Math.round(value);
  const sign = rounded < 0 ? '-' : '';
  const absStr = Math.abs(rounded).toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return `${sign}$ ${absStr}`;
}

export function formatInteger(value: number | null | undefined): string {
  if (value === null || value === undefined || Number.isNaN(value) || !Number.isFinite(value)) {
    return '-';
  }
  const rounded = Math.round(value);
  const sign = rounded < 0 ? '-' : '';
  const absStr = Math.abs(rounded).toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return `${sign}${absStr}`;
}

export function formatNumber(value: number | null | undefined, decimals = 1): string {
  if (value === null || value === undefined || Number.isNaN(value) || !Number.isFinite(value)) {
    return '-';
  }
  const fixed = value.toFixed(decimals);
  const [intPart, decPart] = fixed.split('.');
  const sign = intPart.startsWith('-') ? '-' : '';
  const cleanInt = intPart.replace('-', '').replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return decPart !== undefined ? `${sign}${cleanInt},${decPart}` : `${sign}${cleanInt}`;
}

export function formatPercent(value: number | null | undefined, decimals = 1): string {
  if (value === null || value === undefined || Number.isNaN(value) || !Number.isFinite(value)) {
    return '-';
  }
  return `${formatNumber(value, decimals)} %`;
}

export function formatDateCO(isoDate: string | null | undefined): string {
  if (!isoDate) return '-';
  const clean = isoDate.slice(0, 10);
  const parts = clean.split('-');
  if (parts.length !== 3) return isoDate;
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

export function formatDateTimeCO(isoTimestamp: string | null | undefined): string {
  if (!isoTimestamp) return '-';
  const d = new Date(isoTimestamp);
  if (Number.isNaN(d.getTime())) return isoTimestamp;
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const yyyy = d.getFullYear();
  const hh = String(d.getHours()).padStart(2, '0');
  const min = String(d.getMinutes()).padStart(2, '0');
  return `${dd}/${mm}/${yyyy} ${hh}:${min}`;
}

export function formatHora12CO(isoOrHHMM: string | null | undefined): string {
  if (!isoOrHHMM) return '';
  let hours = 0;
  let minutes = 0;
  const hhmm = /^(\d{1,2}):(\d{2})$/.exec(isoOrHHMM.trim());
  if (hhmm) {
    hours = Number(hhmm[1]);
    minutes = Number(hhmm[2]);
  } else {
    const d = new Date(isoOrHHMM);
    if (Number.isNaN(d.getTime())) return isoOrHHMM;
    hours = d.getHours();
    minutes = d.getMinutes();
  }
  if (!Number.isFinite(hours) || !Number.isFinite(minutes)) return '';
  const suffix = hours >= 12 ? 'p. m.' : 'a. m.';
  const h12 = hours % 12 === 0 ? 12 : hours % 12;
  const mm = String(minutes).padStart(2, '0');
  return `${h12}:${mm} ${suffix}`;
}

export function todayISO(): string {
  const now = new Date();
  const yyyy = now.getFullYear();
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const dd = String(now.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

export function addDaysISO(isoDate: string, days: number): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  const yyyy = dt.getUTCFullYear();
  const mm = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(dt.getUTCDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

export function diffDaysISO(fromISO: string, toISO: string): number {
  const [y1, m1, d1] = fromISO.split('-').map(Number);
  const [y2, m2, d2] = toISO.split('-').map(Number);
  const t1 = Date.UTC(y1, m1 - 1, d1);
  const t2 = Date.UTC(y2, m2 - 1, d2);
  return Math.round((t2 - t1) / 86400000);
}

export function getClimaFromAltitud(altitud: RangoAltitud): ClimaLabel {
  switch (altitud) {
    case '0-1.000':
      return 'Cálido';
    case '1.001-1.400':
      return 'Templado';
    case '>1.400':
      return 'Frío';
  }
}

export function getKgPorBulto(presentacion: PresentacionAlimento): number {
  switch (presentacion) {
    case 'bulto_40':
      return 40;
    case 'bulto_50':
      return 50;
    case 'kilos':
      return 1;
  }
}

export function getPresentacionLabel(presentacion: PresentacionAlimento): string {
  switch (presentacion) {
    case 'bulto_40':
      return 'Bulto de 40 kg';
    case 'bulto_50':
      return 'Bulto de 50 kg';
    case 'kilos':
      return 'Kilos a granel';
  }
}

/**
 * Evalúa el semáforo según regla:
 * - Verde: cumple la guía (>= 0 % de cumplimiento)
 * - Amarillo: entre 0 % y -5 %
 * - Rojo: peor que -5 %
 * Para mortalidad (`lowerIsBetter = true`), un valor menor o igual a guía cumple (>= 0 %).
 */
export function evaluateTrafficLight(
  real: number | null | undefined,
  guia: number | null | undefined,
  lowerIsBetter = false
): { estado: SemaforoEstado; cumplimientoPct: number | null; label: string } {
  if (
    real === null ||
    real === undefined ||
    guia === null ||
    guia === undefined ||
    Number.isNaN(real) ||
    Number.isNaN(guia) ||
    guia === 0
  ) {
    return { estado: 'sin_dato', cumplimientoPct: null, label: 'Sin referencia' };
  }

  const cumplimientoPct = lowerIsBetter
    ? ((guia - real) / guia) * 100
    : ((real - guia) / guia) * 100;

  if (cumplimientoPct >= 0) {
    return { estado: 'verde', cumplimientoPct, label: 'Cumple guía' };
  }
  if (cumplimientoPct >= -5) {
    return { estado: 'amarillo', cumplimientoPct, label: 'Atención (0 a -5 %)' };
  }
  return { estado: 'rojo', cumplimientoPct, label: 'Bajo guía (< -5 %)' };
}

export interface PanalesDesglose {
  totalHuevos: number;
  panales: number;
  sueltos: number;
  docenas: number;
  huevosPorPanal: number;
}

export function decomposePanalesYHuevos(
  huevos: number,
  huevosPorPanal = 30
): PanalesDesglose {
  const safePanal = Math.max(1, Math.round(huevosPorPanal || 30));
  const totalHuevos = Math.round(huevos || 0);
  const sign = totalHuevos < 0 ? -1 : 1;
  const abs = Math.abs(totalHuevos);
  const panales = Math.floor(abs / safePanal) * sign;
  const sueltos = (abs % safePanal) * sign;
  const docenas = totalHuevos / 12;
  return {
    totalHuevos,
    panales,
    sueltos,
    docenas,
    huevosPorPanal: safePanal,
  };
}

export function formatPanalesYHuevos(
  huevos: number,
  huevosPorPanal = 30,
  mode: 'panales' | 'huevos' | 'docenas' = 'panales',
  includeTotal = true
): string {
  const d = decomposePanalesYHuevos(huevos, huevosPorPanal);
  if (mode === 'huevos') {
    return `${formatInteger(d.totalHuevos)} huevos`;
  }
  if (mode === 'docenas') {
    return `${formatNumber(d.docenas, 1)} doc. (${formatInteger(d.totalHuevos)} h.)`;
  }
  const absP = Math.abs(d.panales);
  const absS = Math.abs(d.sueltos);
  const sign = d.totalHuevos < 0 ? '-' : '';
  const panalText = `${absP} ${absP === 1 ? 'panal' : 'panales'}`;
  const sueltoText = `${absS} ${absS === 1 ? 'huevo' : 'huevos'}`;
  let base: string;
  if (absP === 0) {
    base = `${sign}${sueltoText}`;
  } else if (absS === 0) {
    base = `${sign}${panalText}`;
  } else {
    base = `${sign}${panalText} y ${sueltoText}`;
  }
  return includeTotal ? `${base} (${formatInteger(d.totalHuevos)} h.)` : base;
}

