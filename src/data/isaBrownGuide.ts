import { GuiaGeneticaCustom, GuiaLevanteSemana, GuiaProduccionSemana } from '../types/farm';

// Guía oficial Isa Brown Levante (Semanas 1 a 18) tomada del archivo CSV adjunto:
// public/assets/aistudio/guia_levante_isa_brown_5e94e84a.csv
export const ISA_BROWN_GUIA_LEVANTE: GuiaLevanteSemana[] = [
  { semana: 1, pesoObjetivoG: 65.5, consumoGAveDia: 11, consumoAcumuladoG: 77, mortalidadAcumPct: 0.4 },
  { semana: 2, pesoObjetivoG: 135.5, consumoGAveDia: 17, consumoAcumuladoG: 196, mortalidadAcumPct: 0.7 },
  { semana: 3, pesoObjetivoG: 216, consumoGAveDia: 25, consumoAcumuladoG: 371, mortalidadAcumPct: 0.9 },
  { semana: 4, pesoObjetivoG: 304, consumoGAveDia: 32, consumoAcumuladoG: 595, mortalidadAcumPct: 1.0 },
  { semana: 5, pesoObjetivoG: 398, consumoGAveDia: 37, consumoAcumuladoG: 854, mortalidadAcumPct: 1.1 },
  { semana: 6, pesoObjetivoG: 497.5, consumoGAveDia: 42, consumoAcumuladoG: 1148, mortalidadAcumPct: 1.2 },
  { semana: 7, pesoObjetivoG: 599, consumoGAveDia: 46, consumoAcumuladoG: 1470, mortalidadAcumPct: 1.3 },
  { semana: 8, pesoObjetivoG: 702.5, consumoGAveDia: 50, consumoAcumuladoG: 1820, mortalidadAcumPct: 1.3 },
  { semana: 9, pesoObjetivoG: 806, consumoGAveDia: 54, consumoAcumuladoG: 2198, mortalidadAcumPct: 1.4 },
  { semana: 10, pesoObjetivoG: 909, consumoGAveDia: 58, consumoAcumuladoG: 2604, mortalidadAcumPct: 1.5 },
  { semana: 11, pesoObjetivoG: 1009, consumoGAveDia: 61, consumoAcumuladoG: 3031, mortalidadAcumPct: 1.5 },
  { semana: 12, pesoObjetivoG: 1106.5, consumoGAveDia: 64, consumoAcumuladoG: 3479, mortalidadAcumPct: 1.6 },
  { semana: 13, pesoObjetivoG: 1199, consumoGAveDia: 67, consumoAcumuladoG: 3948, mortalidadAcumPct: 1.6 },
  { semana: 14, pesoObjetivoG: 1287, consumoGAveDia: 70, consumoAcumuladoG: 4438, mortalidadAcumPct: 1.7 },
  { semana: 15, pesoObjetivoG: 1369.5, consumoGAveDia: 73, consumoAcumuladoG: 4949, mortalidadAcumPct: 1.7 },
  { semana: 16, pesoObjetivoG: 1445, consumoGAveDia: 76, consumoAcumuladoG: 5481, mortalidadAcumPct: 1.8 },
  { semana: 17, pesoObjetivoG: 1514, consumoGAveDia: 79, consumoAcumuladoG: 6034, mortalidadAcumPct: 1.9 },
  { semana: 18, pesoObjetivoG: 1576, consumoGAveDia: 84, consumoAcumuladoG: 6622, mortalidadAcumPct: 2.0 },
];

// Guía Isa Brown Producción (Semanas 18 a 90)
export const ISA_BROWN_GUIA_PRODUCCION: GuiaProduccionSemana[] = [
  { semana: 18, pctProduccion: 2.0, haa: 0.1, mortalidadAcumPct: 0.1, consumoGAveDia: 84, pesoHuevoG: 45.0, pesoHuevoAcumG: 45.0, masaHuevoSemanalG: 6.3, masaHuevoAcumG: 6, pesoAveG: 1576 },
  { semana: 19, pctProduccion: 12.0, haa: 1.0, mortalidadAcumPct: 0.2, consumoGAveDia: 88, pesoHuevoG: 47.5, pesoHuevoAcumG: 47.1, masaHuevoSemanalG: 39.9, masaHuevoAcumG: 46, pesoAveG: 1635 },
  { semana: 20, pctProduccion: 38.0, haa: 3.6, mortalidadAcumPct: 0.3, consumoGAveDia: 96, pesoHuevoG: 50.8, pesoHuevoAcumG: 49.8, masaHuevoSemanalG: 135.1, masaHuevoAcumG: 181, pesoAveG: 1700 },
  { semana: 21, pctProduccion: 68.0, haa: 8.4, mortalidadAcumPct: 0.4, consumoGAveDia: 104, pesoHuevoG: 54.0, pesoHuevoAcumG: 52.2, masaHuevoSemanalG: 257.0, masaHuevoAcumG: 438, pesoAveG: 1755 },
  { semana: 22, pctProduccion: 86.0, haa: 14.4, mortalidadAcumPct: 0.5, consumoGAveDia: 109, pesoHuevoG: 56.5, pesoHuevoAcumG: 54.0, masaHuevoSemanalG: 340.1, masaHuevoAcumG: 778, pesoAveG: 1805 },
  { semana: 23, pctProduccion: 92.5, haa: 20.8, mortalidadAcumPct: 0.6, consumoGAveDia: 112, pesoHuevoG: 58.2, pesoHuevoAcumG: 55.3, masaHuevoSemanalG: 376.8, masaHuevoAcumG: 1155, pesoAveG: 1845 },
  { semana: 24, pctProduccion: 95.0, haa: 27.4, mortalidadAcumPct: 0.7, consumoGAveDia: 114, pesoHuevoG: 59.5, pesoHuevoAcumG: 56.3, masaHuevoSemanalG: 395.7, masaHuevoAcumG: 1551, pesoAveG: 1875 },
  { semana: 25, pctProduccion: 95.8, haa: 34.1, mortalidadAcumPct: 0.8, consumoGAveDia: 115, pesoHuevoG: 60.4, pesoHuevoAcumG: 57.1, masaHuevoSemanalG: 405.0, masaHuevoAcumG: 1956, pesoAveG: 1895 },
  { semana: 26, pctProduccion: 96.0, haa: 40.8, mortalidadAcumPct: 0.9, consumoGAveDia: 115, pesoHuevoG: 61.1, pesoHuevoAcumG: 57.8, masaHuevoSemanalG: 410.6, masaHuevoAcumG: 2367, pesoAveG: 1910 },
  { semana: 27, pctProduccion: 95.8, haa: 47.4, mortalidadAcumPct: 1.0, consumoGAveDia: 115, pesoHuevoG: 61.6, pesoHuevoAcumG: 58.3, masaHuevoSemanalG: 413.1, masaHuevoAcumG: 2780, pesoAveG: 1920 },
  { semana: 28, pctProduccion: 95.5, haa: 54.0, mortalidadAcumPct: 1.1, consumoGAveDia: 115, pesoHuevoG: 62.0, pesoHuevoAcumG: 58.8, masaHuevoSemanalG: 414.5, masaHuevoAcumG: 3194, pesoAveG: 1928 },
  { semana: 29, pctProduccion: 95.2, haa: 60.6, mortalidadAcumPct: 1.2, consumoGAveDia: 115, pesoHuevoG: 62.3, pesoHuevoAcumG: 59.2, masaHuevoSemanalG: 415.2, masaHuevoAcumG: 3609, pesoAveG: 1933 },
  { semana: 30, pctProduccion: 94.8, haa: 67.1, mortalidadAcumPct: 1.3, consumoGAveDia: 115, pesoHuevoG: 62.6, pesoHuevoAcumG: 59.5, masaHuevoSemanalG: 415.4, masaHuevoAcumG: 4025, pesoAveG: 1938 },
  { semana: 31, pctProduccion: 94.4, haa: 73.7, mortalidadAcumPct: 1.4, consumoGAveDia: 115, pesoHuevoG: 62.8, pesoHuevoAcumG: 59.8, masaHuevoSemanalG: 415.0, masaHuevoAcumG: 4440, pesoAveG: 1942 },
  { semana: 32, pctProduccion: 94.0, haa: 80.1, mortalidadAcumPct: 1.5, consumoGAveDia: 115, pesoHuevoG: 63.0, pesoHuevoAcumG: 60.1, masaHuevoSemanalG: 414.5, masaHuevoAcumG: 4854, pesoAveG: 1945 },
  { semana: 33, pctProduccion: 93.6, haa: 86.6, mortalidadAcumPct: 1.6, consumoGAveDia: 115, pesoHuevoG: 63.2, pesoHuevoAcumG: 60.3, masaHuevoSemanalG: 414.1, masaHuevoAcumG: 5268, pesoAveG: 1948 },
  { semana: 34, pctProduccion: 93.1, haa: 93.0, mortalidadAcumPct: 1.7, consumoGAveDia: 115, pesoHuevoG: 63.3, pesoHuevoAcumG: 60.5, masaHuevoSemanalG: 412.5, masaHuevoAcumG: 5681, pesoAveG: 1950 },
  { semana: 35, pctProduccion: 92.7, haa: 99.4, mortalidadAcumPct: 1.8, consumoGAveDia: 115, pesoHuevoG: 63.5, pesoHuevoAcumG: 60.7, masaHuevoSemanalG: 412.0, masaHuevoAcumG: 6093, pesoAveG: 1952 },
  { semana: 36, pctProduccion: 92.2, haa: 105.7, mortalidadAcumPct: 1.9, consumoGAveDia: 115, pesoHuevoG: 63.6, pesoHuevoAcumG: 60.9, masaHuevoSemanalG: 410.5, masaHuevoAcumG: 6503, pesoAveG: 1955 },
  { semana: 37, pctProduccion: 91.8, haa: 112.0, mortalidadAcumPct: 2.0, consumoGAveDia: 115, pesoHuevoG: 63.7, pesoHuevoAcumG: 61.1, masaHuevoSemanalG: 409.3, masaHuevoAcumG: 6913, pesoAveG: 1958 },
  { semana: 38, pctProduccion: 91.3, haa: 118.2, mortalidadAcumPct: 2.1, consumoGAveDia: 115, pesoHuevoG: 63.8, pesoHuevoAcumG: 61.2, masaHuevoSemanalG: 407.7, masaHuevoAcumG: 7320, pesoAveG: 1960 },
  { semana: 39, pctProduccion: 90.8, haa: 124.5, mortalidadAcumPct: 2.2, consumoGAveDia: 115, pesoHuevoG: 63.9, pesoHuevoAcumG: 61.3, masaHuevoSemanalG: 406.1, masaHuevoAcumG: 7727, pesoAveG: 1962 },
  { semana: 40, pctProduccion: 90.3, haa: 130.6, mortalidadAcumPct: 2.3, consumoGAveDia: 115, pesoHuevoG: 64.0, pesoHuevoAcumG: 61.5, masaHuevoSemanalG: 404.5, masaHuevoAcumG: 8131, pesoAveG: 1965 },
  { semana: 45, pctProduccion: 87.8, haa: 160.8, mortalidadAcumPct: 2.8, consumoGAveDia: 115, pesoHuevoG: 64.4, pesoHuevoAcumG: 62.0, masaHuevoSemanalG: 395.8, masaHuevoAcumG: 10125, pesoAveG: 1975 },
  { semana: 50, pctProduccion: 85.2, haa: 189.9, mortalidadAcumPct: 3.3, consumoGAveDia: 115, pesoHuevoG: 64.7, pesoHuevoAcumG: 62.4, masaHuevoSemanalG: 385.9, masaHuevoAcumG: 12075, pesoAveG: 1985 },
  { semana: 55, pctProduccion: 82.4, haa: 217.8, mortalidadAcumPct: 3.8, consumoGAveDia: 114, pesoHuevoG: 64.9, pesoHuevoAcumG: 62.7, masaHuevoSemanalG: 374.3, masaHuevoAcumG: 13970, pesoAveG: 1990 },
  { semana: 60, pctProduccion: 79.6, haa: 244.5, mortalidadAcumPct: 4.3, consumoGAveDia: 114, pesoHuevoG: 65.1, pesoHuevoAcumG: 63.0, masaHuevoSemanalG: 362.7, masaHuevoAcumG: 15805, pesoAveG: 1995 },
  { semana: 65, pctProduccion: 76.8, haa: 270.1, mortalidadAcumPct: 4.8, consumoGAveDia: 114, pesoHuevoG: 65.2, pesoHuevoAcumG: 63.2, masaHuevoSemanalG: 350.5, masaHuevoAcumG: 17580, pesoAveG: 2000 },
  { semana: 70, pctProduccion: 74.0, haa: 294.5, mortalidadAcumPct: 5.3, consumoGAveDia: 113, pesoHuevoG: 65.3, pesoHuevoAcumG: 63.4, masaHuevoSemanalG: 338.3, masaHuevoAcumG: 19295, pesoAveG: 2005 },
  { semana: 75, pctProduccion: 71.2, haa: 317.8, mortalidadAcumPct: 5.8, consumoGAveDia: 113, pesoHuevoG: 65.4, pesoHuevoAcumG: 63.5, masaHuevoSemanalG: 326.0, masaHuevoAcumG: 20950, pesoAveG: 2010 },
  { semana: 80, pctProduccion: 68.5, haa: 340.0, mortalidadAcumPct: 6.3, consumoGAveDia: 112, pesoHuevoG: 65.5, pesoHuevoAcumG: 63.7, masaHuevoSemanalG: 314.1, masaHuevoAcumG: 22545, pesoAveG: 2015 },
  { semana: 85, pctProduccion: 65.8, haa: 361.0, mortalidadAcumPct: 6.8, consumoGAveDia: 112, pesoHuevoG: 65.6, pesoHuevoAcumG: 63.8, masaHuevoSemanalG: 302.2, masaHuevoAcumG: 24080, pesoAveG: 2020 },
  { semana: 90, pctProduccion: 63.0, haa: 381.0, mortalidadAcumPct: 7.3, consumoGAveDia: 111, pesoHuevoG: 65.7, pesoHuevoAcumG: 63.9, masaHuevoSemanalG: 289.7, masaHuevoAcumG: 25555, pesoAveG: 2025 },
];

export function getGuiaLevanteForWeek(
  semana: number,
  customRows: GuiaGeneticaCustom[] = [],
  lineaGenetica = 'Isa Brown'
): GuiaLevanteSemana | null {
  const custom = customRows.find(
    (r) =>
      !r.eliminadoEn &&
      r.etapa === 'levante' &&
      r.lineaGenetica === lineaGenetica &&
      r.semana === semana
  );
  if (custom) {
    return {
      semana: custom.semana,
      pesoObjetivoG: custom.pesoObjetivoG ?? 0,
      consumoGAveDia: custom.consumoGAveDia,
      consumoAcumuladoG: custom.consumoAcumuladoG ?? 0,
      mortalidadAcumPct: custom.mortalidadAcumPct,
    };
  }
  return ISA_BROWN_GUIA_LEVANTE.find((g) => g.semana === semana) ?? null;
}

export function getGuiaProduccionForWeek(
  semana: number,
  customRows: GuiaGeneticaCustom[] = [],
  lineaGenetica = 'Isa Brown'
): GuiaProduccionSemana | null {
  const activeCustom = customRows
    .filter(
      (r) =>
        !r.eliminadoEn && r.etapa === 'produccion' && r.lineaGenetica === lineaGenetica
    )
    .map<GuiaProduccionSemana>((c) => ({
      semana: c.semana,
      pctProduccion: c.pctProduccion ?? 0,
      haa: c.haa ?? 0,
      mortalidadAcumPct: c.mortalidadAcumPct,
      consumoGAveDia: c.consumoGAveDia,
      pesoHuevoG: c.pesoHuevoG ?? 0,
      pesoHuevoAcumG: c.pesoHuevoAcumG ?? 0,
      masaHuevoSemanalG: c.masaHuevoSemanalG ?? 0,
      masaHuevoAcumG: c.masaHuevoAcumG ?? 0,
      pesoAveG: c.pesoAveG ?? 0,
    }));

  const source = activeCustom.length > 0 ? activeCustom : ISA_BROWN_GUIA_PRODUCCION;
  const exact = source.find((g) => g.semana === semana);
  if (exact) return exact;
  if (semana < 18 || semana > 110) return null;

  const sorted = [...source].sort((a, b) => a.semana - b.semana);
  for (let i = 0; i < sorted.length - 1; i++) {
    const a = sorted[i];
    const b = sorted[i + 1];
    if (semana > a.semana && semana < b.semana) {
      const t = (semana - a.semana) / (b.semana - a.semana);
      return {
        semana,
        pctProduccion: a.pctProduccion + t * (b.pctProduccion - a.pctProduccion),
        haa: a.haa + t * (b.haa - a.haa),
        mortalidadAcumPct: a.mortalidadAcumPct + t * (b.mortalidadAcumPct - a.mortalidadAcumPct),
        consumoGAveDia: a.consumoGAveDia + t * (b.consumoGAveDia - a.consumoGAveDia),
        pesoHuevoG: a.pesoHuevoG + t * (b.pesoHuevoG - a.pesoHuevoG),
        pesoHuevoAcumG: a.pesoHuevoAcumG + t * (b.pesoHuevoAcumG - a.pesoHuevoAcumG),
        masaHuevoSemanalG: a.masaHuevoSemanalG + t * (b.masaHuevoSemanalG - a.masaHuevoSemanalG),
        masaHuevoAcumG: a.masaHuevoAcumG + t * (b.masaHuevoAcumG - a.masaHuevoAcumG),
        pesoAveG: a.pesoAveG + t * (b.pesoAveG - a.pesoAveG),
      };
    }
  }
  return sorted[sorted.length - 1] ?? null;
}

export function parseCsvGuiaLevante(csvText: string): GuiaLevanteSemana[] {
  const lines = csvText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length < 2) return [];
  const sep = lines[0].includes(';') ? ';' : ',';
  const rows: GuiaLevanteSemana[] = [];
  for (let i = 1; i < lines.length; i++) {
    const cols = lines[i].split(sep).map((c) => Number(c.replace(',', '.').trim()));
    if (!Number.isFinite(cols[0]) || cols[0] <= 0) continue;
    rows.push({
      semana: Math.round(cols[0]),
      pesoObjetivoG: Number.isFinite(cols[1]) ? cols[1] : 0,
      consumoGAveDia: Number.isFinite(cols[2]) ? cols[2] : 0,
      consumoAcumuladoG: Number.isFinite(cols[3]) ? cols[3] : 0,
      mortalidadAcumPct: Number.isFinite(cols[4]) ? cols[4] : 0.4 + cols[0] * 0.08,
    });
  }
  return rows;
}

export function parseCsvGuiaProduccion(csvText: string): GuiaProduccionSemana[] {
  const lines = csvText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length < 2) return [];
  const sep = lines[0].includes(';') ? ';' : ',';
  const rows: GuiaProduccionSemana[] = [];
  for (let i = 1; i < lines.length; i++) {
    const cols = lines[i].split(sep).map((c) => Number(c.replace(',', '.').trim()));
    if (!Number.isFinite(cols[0]) || cols[0] <= 0) continue;
    rows.push({
      semana: Math.round(cols[0]),
      pctProduccion: Number.isFinite(cols[1]) ? cols[1] : 0,
      haa: Number.isFinite(cols[2]) ? cols[2] : 0,
      mortalidadAcumPct: Number.isFinite(cols[3]) ? cols[3] : 0,
      consumoGAveDia: Number.isFinite(cols[4]) ? cols[4] : 0,
      pesoHuevoG: Number.isFinite(cols[5]) ? cols[5] : 0,
      pesoHuevoAcumG: Number.isFinite(cols[6]) ? cols[6] : 0,
      masaHuevoSemanalG: Number.isFinite(cols[7]) ? cols[7] : 0,
      masaHuevoAcumG: Number.isFinite(cols[8]) ? cols[8] : 0,
      pesoAveG: Number.isFinite(cols[9]) ? cols[9] : 0,
    });
  }
  return rows;
}
