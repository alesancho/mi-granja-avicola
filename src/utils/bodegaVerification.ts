import {
  AjusteBodegaHuevo,
  ClasificacionHuevoDiaria,
  Lote,
  OtraSalidaHuevo,
  RecogidaHuevo,
  SalidaHuevo,
  TipoSalidaHuevo,
  VentaHuevo,
} from '../types/farm';
import {
  BodegaEstadoResult,
  CALIDADES_VENTA_HUEVO,
  SYNC_WINDOW_DAYS,
  computeBodegaEstado,
  getCalidadLabel,
  getSyncWindowStartDate,
  mergeClasificacionesConRecogidas,
} from './calculations';
import { todayISO } from './formatters';

export interface BodegaComparisonDataset {
  lotes: Lote[];
  clasificaciones: ClasificacionHuevoDiaria[];
  recogidas: RecogidaHuevo[];
  ventas: VentaHuevo[];
  otrasSalidas: OtraSalidaHuevo[];
  ajustes: AjusteBodegaHuevo[];
  legacySalidas: SalidaHuevo[];
}

export interface BodegaQualityComparisonRow {
  calidad: TipoSalidaHuevo;
  label: string;
  localSaldo: number;
  serverSaldo: number;
  diferenciaHuevos: number;
  matches: boolean;
  probableCause: string | null;
}

export interface BodegaVerificationReport {
  verifiedAt: string;
  allMatch: boolean;
  totalLocalHuevos: number;
  totalServerHuevos: number;
  pendingUploadCount: number;
  rows: BodegaQualityComparisonRow[];
  overallCauses: string[];
  serverEstado?: BodegaEstadoResult;
}

function splitMissingAndExtraIds<T extends { id: string; eliminadoEn?: string | null }>(
  localItems: T[],
  serverItems: T[]
): { missingOnLocal: T[]; extraOrActiveOnlyLocal: T[]; changedActiveState: T[] } {
  const localActiveMap = new Map(
    localItems.filter((x) => !x.eliminadoEn).map((x) => [x.id, x])
  );
  const serverActiveMap = new Map(
    serverItems.filter((x) => !x.eliminadoEn).map((x) => [x.id, x])
  );
  const serverAllMap = new Map(serverItems.map((x) => [x.id, x]));

  const missingOnLocal: T[] = [];
  for (const s of serverActiveMap.values()) {
    if (!localActiveMap.has(s.id)) {
      missingOnLocal.push(s);
    }
  }

  const extraOrActiveOnlyLocal: T[] = [];
  const changedActiveState: T[] = [];
  for (const l of localActiveMap.values()) {
    if (!serverActiveMap.has(l.id)) {
      extraOrActiveOnlyLocal.push(l);
      if (serverAllMap.has(l.id)) {
        changedActiveState.push(l);
      }
    }
  }

  return { missingOnLocal, extraOrActiveOnlyLocal, changedActiveState };
}

function getInlineQualityHuevos(rec: RecogidaHuevo, calidad: TipoSalidaHuevo): number {
  if (calidad === 'Sin clasificar') return 0;
  return Math.max(0, Math.round(rec.clasificacion?.[calidad] ?? 0));
}

function getClasificacionQualityHuevos(
  c: ClasificacionHuevoDiaria,
  calidad: TipoSalidaHuevo
): number {
  if (calidad === 'Sin clasificar') return 0;
  return Math.max(0, Math.round(c[calidad] ?? 0));
}

function getVentaQualityHuevos(v: VentaHuevo, calidad: TipoSalidaHuevo): number {
  if (v.eliminadoEn || v.estado === 'anulada') return 0;
  return v.items
    .filter((i) => i.calidad === calidad)
    .reduce((acc, i) => acc + Math.max(0, Math.round(i.cantidadHuevos || 0)), 0);
}

function getTotalEggsInClasificacion(c: ClasificacionHuevoDiaria): number {
  return CALIDADES_VENTA_HUEVO.reduce((acc, cat) => {
    if (cat.key === 'Sin clasificar') return acc;
    return acc + Math.max(0, Math.round(c[cat.key] ?? 0));
  }, 0);
}

export function compareLocalAndServerBodega(params: {
  local: BodegaComparisonDataset;
  server: BodegaComparisonDataset;
  pendingUploadCount?: number;
  fechaReferencia?: string;
  diasAlertaVejezHuevo?: number;
  windowDays?: number;
}): BodegaVerificationReport {
  const {
    local,
    server,
    pendingUploadCount = 0,
    fechaReferencia = todayISO(),
    diasAlertaVejezHuevo = 7,
    windowDays = SYNC_WINDOW_DAYS,
  } = params;

  const windowStart = getSyncWindowStartDate(fechaReferencia, windowDays);

  const localEstado = computeBodegaEstado(
    local.lotes,
    local.clasificaciones,
    local.ventas,
    local.otrasSalidas,
    local.ajustes,
    local.legacySalidas,
    fechaReferencia,
    diasAlertaVejezHuevo,
    [],
    local.recogidas
  );

  const serverEstado = computeBodegaEstado(
    server.lotes,
    server.clasificaciones,
    server.ventas,
    server.otrasSalidas,
    server.ajustes,
    server.legacySalidas,
    fechaReferencia,
    diasAlertaVejezHuevo,
    [],
    server.recogidas
  );

  const localEffectiveClas = mergeClasificacionesConRecogidas(
    local.clasificaciones,
    local.recogidas
  );
  const serverEffectiveClas = mergeClasificacionesConRecogidas(
    server.clasificaciones,
    server.recogidas
  );

  const lotesDiff = splitMissingAndExtraIds(local.lotes, server.lotes);
  const recogidasDiff = splitMissingAndExtraIds(local.recogidas, server.recogidas);
  const clasDiff = splitMissingAndExtraIds(local.clasificaciones, server.clasificaciones);
  const ventasActiveLocal = local.ventas.filter((v) => !v.eliminadoEn && v.estado !== 'anulada');
  const ventasActiveServer = server.ventas.filter((v) => !v.eliminadoEn && v.estado !== 'anulada');
  const ventasDiff = splitMissingAndExtraIds(ventasActiveLocal, ventasActiveServer);
  const otrasDiff = splitMissingAndExtraIds(local.otrasSalidas, server.otrasSalidas);
  const ajustesDiff = splitMissingAndExtraIds(local.ajustes, server.ajustes);
  const legacyDiff = splitMissingAndExtraIds(local.legacySalidas, server.legacySalidas);

  const overallCauses: string[] = [];

  if (lotesDiff.missingOnLocal.length > 0 || lotesDiff.extraOrActiveOnlyLocal.length > 0) {
    overallCauses.push(
      `Diferencia en lotes activos (faltan ${lotesDiff.missingOnLocal.length} en este teléfono, sobran ${lotesDiff.extraOrActiveOnlyLocal.length}).`
    );
  }

  const missingRecOld = recogidasDiff.missingOnLocal.filter((r) => r.fecha < windowStart).length;
  const missingRecNew = recogidasDiff.missingOnLocal.length - missingRecOld;
  if (missingRecOld > 0) {
    overallCauses.push(
      `Faltan recogidas (y clasificaciones dentro de recogidas) de fechas anteriores en este teléfono (${missingRecOld}).`
    );
  }
  if (missingRecNew > 0) {
    overallCauses.push(`Faltan recogidas recientes en este teléfono (${missingRecNew}).`);
  }
  if (recogidasDiff.extraOrActiveOnlyLocal.length > 0) {
    overallCauses.push(
      `Hay ${recogidasDiff.extraOrActiveOnlyLocal.length} recogida(s) en este teléfono que no están activas en el servidor.`
    );
  }

  const missingClasOld = clasDiff.missingOnLocal.filter((c) => c.fecha < windowStart).length;
  const missingClasNew = clasDiff.missingOnLocal.length - missingClasOld;
  if (missingClasOld > 0) {
    overallCauses.push(
      `Faltan clasificaciones de fechas anteriores en este teléfono (${missingClasOld}).`
    );
  }
  if (missingClasNew > 0) {
    overallCauses.push(`Faltan clasificaciones recientes en este teléfono (${missingClasNew}).`);
  }
  if (clasDiff.extraOrActiveOnlyLocal.length > 0) {
    overallCauses.push(
      `Hay ${clasDiff.extraOrActiveOnlyLocal.length} clasificación(es) en este teléfono que no coinciden con el servidor.`
    );
  }

  const missingVentasOld = ventasDiff.missingOnLocal.filter((v) => v.fecha < windowStart).length;
  const missingVentasNew = ventasDiff.missingOnLocal.length - missingVentasOld;
  if (missingVentasOld > 0) {
    overallCauses.push(
      `Faltan ventas de fechas anteriores en este teléfono (${missingVentasOld}).`
    );
  }
  if (missingVentasNew > 0) {
    overallCauses.push(`Faltan ventas recientes en este teléfono (${missingVentasNew}).`);
  }
  if (ventasDiff.extraOrActiveOnlyLocal.length > 0) {
    const serverAllVentasMap = new Map(server.ventas.map((v) => [v.id, v]));
    const anuladasEnNube = ventasDiff.extraOrActiveOnlyLocal.filter((v) => {
      const sv = serverAllVentasMap.get(v.id);
      return sv && (sv.estado === 'anulada' || Boolean(sv.eliminadoEn));
    }).length;
    if (anuladasEnNube > 0) {
      overallCauses.push(
        `Hay ${anuladasEnNube} venta(s) anuladas o eliminadas en la nube que siguen descontando en este teléfono.`
      );
    } else {
      overallCauses.push(
        `Hay ${ventasDiff.extraOrActiveOnlyLocal.length} venta(s) en este teléfono que aún no están en el servidor.`
      );
    }
  }

  const missingOtrasOld = otrasDiff.missingOnLocal.filter((o) => o.fecha < windowStart).length;
  if (missingOtrasOld > 0 || otrasDiff.missingOnLocal.length > 0 || otrasDiff.extraOrActiveOnlyLocal.length > 0) {
    overallCauses.push(
      missingOtrasOld > 0
        ? `Faltan salidas sin venta de fechas anteriores en este teléfono (${missingOtrasOld}).`
        : 'Diferencia en salidas sin venta respecto al servidor.'
    );
  }

  if (ajustesDiff.missingOnLocal.length > 0 || ajustesDiff.extraOrActiveOnlyLocal.length > 0) {
    overallCauses.push('Diferencia en ajustes de bodega respecto al servidor.');
  }

  if (legacyDiff.missingOnLocal.length > 0 || legacyDiff.extraOrActiveOnlyLocal.length > 0) {
    overallCauses.push('Diferencia en registros históricos de salidas respecto al servidor.');
  }

  if (pendingUploadCount > 0) {
    overallCauses.push(
      `Este teléfono tiene ${pendingUploadCount} cambio(s) pendientes por subir a la nube.`
    );
  }

  const diagnoseQualityCause = (
    calidad: TipoSalidaHuevo,
    localSaldo: number,
    serverSaldo: number
  ): string | null => {
    if (localSaldo === serverSaldo) return null;

    const causes: string[] = [];

    // 1. Entradas para esta calidad
    if (calidad === 'Sin clasificar') {
      const recOld = recogidasDiff.missingOnLocal.filter((r) => r.fecha < windowStart && r.cantidad > 0);
      const recNew = recogidasDiff.missingOnLocal.filter((r) => r.fecha >= windowStart && r.cantidad > 0);
      if (recOld.length > 0) {
        causes.push(`Faltan recogidas de fechas anteriores en este teléfono (${recOld.length})`);
      } else if (recNew.length > 0) {
        causes.push(`Faltan recogidas recientes en este teléfono (${recNew.length})`);
      }
      if (recogidasDiff.extraOrActiveOnlyLocal.some((r) => r.cantidad > 0)) {
        causes.push('Hay recogidas locales que no están activas en el servidor');
      }
    } else {
      const missingInlineOld = recogidasDiff.missingOnLocal.filter(
        (r) => r.fecha < windowStart && getInlineQualityHuevos(r, calidad) > 0
      ).length;
      const missingInlineNew = recogidasDiff.missingOnLocal.filter(
        (r) => r.fecha >= windowStart && getInlineQualityHuevos(r, calidad) > 0
      ).length;
      const missingClasOld = clasDiff.missingOnLocal.filter(
        (c) => c.fecha < windowStart && getClasificacionQualityHuevos(c, calidad) > 0
      ).length;
      const missingClasNew = clasDiff.missingOnLocal.filter(
        (c) => c.fecha >= windowStart && getClasificacionQualityHuevos(c, calidad) > 0
      ).length;

      if (missingInlineOld + missingClasOld > 0) {
        causes.push(
          `Faltan clasificaciones de fechas anteriores en este teléfono (${missingInlineOld + missingClasOld})`
        );
      } else if (missingInlineNew + missingClasNew > 0) {
        causes.push(
          `Faltan clasificaciones recientes en este teléfono (${missingInlineNew + missingClasNew})`
        );
      }

      const localExtraClas =
        clasDiff.extraOrActiveOnlyLocal.some((c) => getClasificacionQualityHuevos(c, calidad) > 0) ||
        recogidasDiff.extraOrActiveOnlyLocal.some((r) => getInlineQualityHuevos(r, calidad) > 0);
      if (localExtraClas) {
        causes.push('Hay clasificaciones en este teléfono que no están igual en el servidor');
      }

      // Check modified existing clasificaciones (same ID, different eggs)
      if (causes.length === 0) {
        const localByKey = new Map(
          localEffectiveClas
            .filter((c) => !c.eliminadoEn)
            .map((c) => [`${c.loteId}__${c.fecha}`, getClasificacionQualityHuevos(c, calidad)])
        );
        const serverByKey = new Map(
          serverEffectiveClas
            .filter((c) => !c.eliminadoEn)
            .map((c) => [`${c.loteId}__${c.fecha}`, getClasificacionQualityHuevos(c, calidad)])
        );
        let modifiedOlder = false;
        let modifiedRecent = false;
        for (const [k, sVal] of serverByKey.entries()) {
          const lVal = localByKey.get(k) ?? 0;
          if (lVal !== sVal) {
            const fecha = k.split('__')[1] ?? '';
            if (fecha && fecha < windowStart) modifiedOlder = true;
            else modifiedRecent = true;
          }
        }
        if (modifiedOlder) {
          causes.push('Faltan clasificaciones o cambios de fechas anteriores en este teléfono');
        } else if (modifiedRecent) {
          causes.push('Clasificación modificada en la nube pendiente de actualizar en este teléfono');
        }
      }
    }

    // 2. Ventas para esta calidad
    const missingVentasCalOld = ventasDiff.missingOnLocal.filter(
      (v) => v.fecha < windowStart && getVentaQualityHuevos(v, calidad) > 0
    ).length;
    const missingVentasCalNew = ventasDiff.missingOnLocal.filter(
      (v) => v.fecha >= windowStart && getVentaQualityHuevos(v, calidad) > 0
    ).length;
    if (missingVentasCalOld > 0) {
      causes.push(`Faltan ventas de fechas anteriores en este teléfono (${missingVentasCalOld})`);
    } else if (missingVentasCalNew > 0) {
      causes.push(`Faltan ventas recientes en este teléfono (${missingVentasCalNew})`);
    }

    const extraVentasCal = ventasDiff.extraOrActiveOnlyLocal.filter(
      (v) => getVentaQualityHuevos(v, calidad) > 0
    );
    if (extraVentasCal.length > 0) {
      const serverAllVentasMap = new Map(server.ventas.map((v) => [v.id, v]));
      const anuladas = extraVentasCal.some((v) => {
        const sv = serverAllVentasMap.get(v.id);
        return sv && (sv.estado === 'anulada' || Boolean(sv.eliminadoEn));
      });
      causes.push(
        anuladas
          ? 'Hay ventas anuladas o eliminadas en la nube que siguen descontando aquí'
          : 'Hay ventas en este teléfono que no están en el servidor'
      );
    }

    // 3. Otras salidas y ajustes
    if (
      otrasDiff.missingOnLocal.some((o) => o.calidad === calidad) ||
      otrasDiff.extraOrActiveOnlyLocal.some((o) => o.calidad === calidad)
    ) {
      causes.push('Diferencia en salidas sin venta para esta calidad');
    }
    if (
      ajustesDiff.missingOnLocal.some((a) => a.calidad === calidad) ||
      ajustesDiff.extraOrActiveOnlyLocal.some((a) => a.calidad === calidad)
    ) {
      causes.push('Diferencia en ajustes físicos para esta calidad');
    }

    // 4. Lotes filtrando clasificaciones/recogidas
    if (
      causes.length === 0 &&
      (lotesDiff.missingOnLocal.length > 0 || lotesDiff.extraOrActiveOnlyLocal.length > 0)
    ) {
      causes.push('Faltan lotes activos en este teléfono o hay diferencia en lotes');
    }

    // 5. Fallback por si una clasificación de otro día impactó 'Sin clasificar'
    if (causes.length === 0 && calidad === 'Sin clasificar') {
      const localSum = local.clasificaciones
        .filter((c) => !c.eliminadoEn)
        .reduce((acc, c) => acc + getTotalEggsInClasificacion(c), 0);
      const serverSum = server.clasificaciones
        .filter((c) => !c.eliminadoEn)
        .reduce((acc, c) => acc + getTotalEggsInClasificacion(c), 0);
      if (localSum !== serverSum) {
        causes.push('Faltan o difieren clasificaciones de huevos respecto al servidor');
      }
    }

    if (causes.length === 0) {
      causes.push(
        pendingUploadCount > 0
          ? 'Hay cambios locales pendientes de subir o datos sin sincronizar del servidor'
          : 'Diferencia en movimientos históricos entre este teléfono y el servidor'
      );
    }

    return causes.join(' · ');
  };

  const localMap = new Map(localEstado.saldoActualPorCalidad.map((s) => [s.calidad, s.saldo]));
  const serverMap = new Map(serverEstado.saldoActualPorCalidad.map((s) => [s.calidad, s.saldo]));

  const activeCalidades = new Set<TipoSalidaHuevo>();
  for (const d of localEstado.diaSeleccionado.porCalidad) {
    if (
      d.saldoFinal !== 0 ||
      d.saldoInicial !== 0 ||
      d.entraHoy !== 0 ||
      d.vendidoHoy !== 0 ||
      d.otrasSalidasHoy !== 0 ||
      d.ajustesHoy !== 0
    ) {
      activeCalidades.add(d.calidad);
    }
  }
  for (const d of serverEstado.diaSeleccionado.porCalidad) {
    if (
      d.saldoFinal !== 0 ||
      d.saldoInicial !== 0 ||
      d.entraHoy !== 0 ||
      d.vendidoHoy !== 0 ||
      d.otrasSalidasHoy !== 0 ||
      d.ajustesHoy !== 0
    ) {
      activeCalidades.add(d.calidad);
    }
  }
  for (const cat of CALIDADES_VENTA_HUEVO) {
    const ls = localMap.get(cat.key) ?? 0;
    const ss = serverMap.get(cat.key) ?? 0;
    if (ls !== 0 || ss !== 0 || ls !== ss) {
      activeCalidades.add(cat.key);
    }
  }

  if (activeCalidades.size === 0) {
    for (const k of ['AAAA', 'AAA', 'AA', 'A', 'B', 'C', 'Congolo'] as TipoSalidaHuevo[]) {
      activeCalidades.add(k);
    }
  }

  const rows: BodegaQualityComparisonRow[] = [];
  for (const cat of CALIDADES_VENTA_HUEVO) {
    if (!activeCalidades.has(cat.key)) continue;
    const localSaldo = localMap.get(cat.key) ?? 0;
    const serverSaldo = serverMap.get(cat.key) ?? 0;
    const diferenciaHuevos = localSaldo - serverSaldo;
    const matches = diferenciaHuevos === 0;
    rows.push({
      calidad: cat.key,
      label: getCalidadLabel(cat.key),
      localSaldo,
      serverSaldo,
      diferenciaHuevos,
      matches,
      probableCause: matches ? null : diagnoseQualityCause(cat.key, localSaldo, serverSaldo),
    });
  }

  const allMatch = rows.every((r) => r.matches);
  if (!allMatch && overallCauses.length === 0) {
    overallCauses.push('Hay diferencias en los movimientos de bodega entre este teléfono y el servidor.');
  }

  return {
    verifiedAt: new Date().toISOString(),
    allMatch,
    totalLocalHuevos: localEstado.totalSaldoActualHuevos,
    totalServerHuevos: serverEstado.totalSaldoActualHuevos,
    pendingUploadCount,
    rows,
    overallCauses,
    serverEstado,
  };
}

export interface PhysicalCountQualityEntry {
  calidad: TipoSalidaHuevo;
  panales: number;
  sueltos: number;
  saldoSistemaHuevos: number;
}

export interface ComputedPhysicalCountDiff {
  calidad: TipoSalidaHuevo;
  saldoSistemaHuevos: number;
  conteoFisicoHuevos: number;
  diferenciaHuevos: number;
}

export function computePhysicalCountDifferences(
  entries: PhysicalCountQualityEntry[],
  huevosPorPanal: number
): ComputedPhysicalCountDiff[] {
  const safePanal = Math.max(1, Math.round(huevosPorPanal || 30));
  const diffs: ComputedPhysicalCountDiff[] = [];
  for (const e of entries) {
    const panales = Math.max(0, Math.round(Number(e.panales) || 0));
    const sueltos = Math.max(0, Math.round(Number(e.sueltos) || 0));
    const conteoFisicoHuevos = panales * safePanal + sueltos;
    const saldoSistemaHuevos = Math.round(e.saldoSistemaHuevos || 0);
    const diferenciaHuevos = conteoFisicoHuevos - saldoSistemaHuevos;
    if (diferenciaHuevos !== 0) {
      diffs.push({
        calidad: e.calidad,
        saldoSistemaHuevos,
        conteoFisicoHuevos,
        diferenciaHuevos,
      });
    }
  }
  return diffs;
}

