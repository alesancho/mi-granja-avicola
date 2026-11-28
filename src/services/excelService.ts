// Exportación e importación de Excel (.xlsx) con SheetJS respetando las hojas de la plantilla original:
// Iniciar, Manejos, Levante, PROD, INVENTARIOS, Sem-L, ECONO, Pr-Sem, Guías
import * as XLSX from 'xlsx';
import {
  ISA_BROWN_GUIA_LEVANTE,
  ISA_BROWN_GUIA_PRODUCCION,
} from '../data/isaBrownGuide';
import {
  AjusteBodegaHuevo,
  CierreDiaBodega,
  ClienteHuevo,
  CobroAbono,
  CostosParametros,
  GuiaGeneticaCustom,
  InventarioConfig,
  Lote,
  ManejoSanitario,
  MovimientoInventario,
  OtraSalidaHuevo,
  PedidoHuevo,
  PrecioCalidadHuevo,
  RegistroDiarioLevante,
  RegistroDiarioProduccion,
  ClasificacionHuevoDiaria,
  SalidaHuevo,
  CostoLevanteSemana,
  CostoProduccionSemana,
  VentaHuevo,
  VentaSemanal,
} from '../types/farm';
import {
  CALIDADES_VENTA_HUEVO,
  computeBodegaEstado,
  computeLoteAnalytics,
  computeVentasEstado,
  getCalidadLabel,
  getPrecioVigentePorCalidad,
  RUBROS_PRODUCCION_KEYS,
  RUBROS_PRODUCCION_LABELS,
} from '../utils/calculations';
import {
  formatPanalesYHuevos,
  getClimaFromAltitud,
  getPresentacionLabel,
  todayISO,
} from '../utils/formatters';

export interface ExcelExportOptions {
  scope: 'lote' | 'rango' | 'todo';
  loteId?: string;
  desdeFecha?: string;
  hastaFecha?: string;
}

function toExcelDate(isoDate: string): Date | string {
  if (!isoDate) return '';
  const [y, m, d] = isoDate.slice(0, 10).split('-').map(Number);
  if (!y || !m || !d) return isoDate;
  return new Date(y, m - 1, d);
}

function styleSheet(
  ws: XLSX.WorkSheet,
  headers: string[],
  rowsCount: number,
  currencyCols: number[] = [],
  dateCols: number[] = [],
  colWidths: number[] = []
) {
  ws['!freeze'] = { xSplit: 0, ySplit: 1 };
  ws['!views'] = [{ state: 'frozen', ySplit: 1 }];
  ws['!cols'] = headers.map((h, i) => ({
    wch: colWidths[i] ?? Math.max(h.length + 4, 14),
  }));

  for (let c = 0; c < headers.length; c++) {
    const addr = XLSX.utils.encode_cell({ r: 0, c });
    if (ws[addr]) {
      ws[addr].s = { font: { bold: true } };
    }
  }

  for (let r = 1; r <= rowsCount; r++) {
    for (const c of currencyCols) {
      const addr = XLSX.utils.encode_cell({ r, c });
      if (ws[addr] && typeof ws[addr].v === 'number') {
        ws[addr].z = '"$" #,##0';
      }
    }
    for (const c of dateCols) {
      const addr = XLSX.utils.encode_cell({ r, c });
      if (ws[addr]) {
        ws[addr].z = 'dd/mm/yyyy';
      }
    }
  }
}

export function buildExcelWorkbook(
  allData: {
    lotes: Lote[];
    manejosSanitarios: ManejoSanitario[];
    registrosLevante: RegistroDiarioLevante[];
    registrosProduccion: RegistroDiarioProduccion[];
    clasificacionesHuevo: ClasificacionHuevoDiaria[];
    salidasHuevo: SalidaHuevo[];
    movimientosInventario: MovimientoInventario[];
    costosLevante: CostoLevanteSemana[];
    costosProduccion: CostoProduccionSemana[];
    ventasSemanales: VentaSemanal[];
    guiasGeneticas: GuiaGeneticaCustom[];
    inventarioConfig: InventarioConfig;
    costosParametros: CostosParametros;
    clientesHuevo?: ClienteHuevo[];
    preciosCalidad?: PrecioCalidadHuevo[];
    ventasHuevo?: VentaHuevo[];
    cobrosAbono?: CobroAbono[];
    otrasSalidasHuevo?: OtraSalidaHuevo[];
    ajustesBodega?: AjusteBodegaHuevo[];
    cierresDia?: CierreDiaBodega[];
    pedidosHuevo?: PedidoHuevo[];
  },
  options: ExcelExportOptions
): XLSX.WorkBook {
  const wb = XLSX.utils.book_new();
  const targetLotes =
    options.scope === 'lote' && options.loteId
      ? allData.lotes.filter((l) => !l.eliminadoEn && l.id === options.loteId)
      : allData.lotes.filter((l) => !l.eliminadoEn);

  const inDateRange = (fecha: string) => {
    if (options.scope !== 'rango') return true;
    if (options.desdeFecha && fecha < options.desdeFecha) return false;
    if (options.hastaFecha && fecha > options.hastaFecha) return false;
    return true;
  };

  // 1. Hoja: Iniciar (Ficha técnica de lotes)
  const iniciarHeaders = [
    'Razón social',
    'Número de lote',
    'Línea genética',
    'Fecha nacimiento',
    'Pollitas recibidas',
    'Aves encasetadas',
    'Galpón',
    'Localización',
    'Altitud',
    'Clima',
    'Alojamiento',
    'Comederos y bebederos',
    'Programa luz',
    'Marca alimento',
    'Presentación alimento',
    'Sem. traslado',
    'Director producción',
    'Servicio técnico',
  ];
  const iniciarRows = targetLotes.map((l) => {
    const an = computeLoteAnalytics(
      l,
      allData.registrosLevante,
      allData.registrosProduccion,
      allData.clasificacionesHuevo,
      allData.salidasHuevo,
      allData.manejosSanitarios,
      allData.movimientosInventario,
      allData.costosLevante,
      allData.costosProduccion,
      allData.ventasSemanales,
      allData.guiasGeneticas,
      allData.inventarioConfig,
      allData.costosParametros,
      allData.ventasHuevo ?? [],
      allData.otrasSalidasHuevo ?? []
    );
    return [
      l.razonSocial,
      l.numeroLote,
      l.lineaGenetica,
      toExcelDate(l.fechaNacimiento),
      l.pollitasRecibidas,
      an.avesEncasetadas,
      l.numeroGalpon,
      l.localizacion,
      l.altitud,
      getClimaFromAltitud(l.altitud),
      l.tipoAlojamiento,
      l.equipoComederosBebederos,
      l.programaLuz,
      l.marcaAlimento,
      getPresentacionLabel(l.presentacionAlimento),
      l.semanaTrasladoProduccion,
      l.directorProduccion,
      l.servicioTecnico,
    ];
  });
  const wsIniciar = XLSX.utils.aoa_to_sheet([iniciarHeaders, ...iniciarRows], { cellDates: true });
  styleSheet(wsIniciar, iniciarHeaders, iniciarRows.length, [], [3]);
  XLSX.utils.book_append_sheet(wb, wsIniciar, 'Iniciar');

  // Acumular datos calculados por lote
  const manejosRows: unknown[][] = [];
  const levanteRows: unknown[][] = [];
  const prodRows: unknown[][] = [];
  const invRows: unknown[][] = [];
  const semLRows: unknown[][] = [];
  const econoRows: unknown[][] = [];
  const prSemRows: unknown[][] = [];

  for (const lote of targetLotes) {
    const an = computeLoteAnalytics(
      lote,
      allData.registrosLevante.filter((r) => inDateRange(r.fecha)),
      allData.registrosProduccion.filter((r) => inDateRange(r.fecha)),
      allData.clasificacionesHuevo.filter((c) => inDateRange(c.fecha)),
      allData.salidasHuevo.filter((s) => inDateRange(s.fecha)),
      allData.manejosSanitarios,
      allData.movimientosInventario.filter((m) => inDateRange(m.fecha)),
      allData.costosLevante,
      allData.costosProduccion,
      allData.ventasSemanales,
      allData.guiasGeneticas,
      allData.inventarioConfig,
      allData.costosParametros,
      (allData.ventasHuevo ?? []).filter((v) => inDateRange(v.fecha)),
      (allData.otrasSalidasHuevo ?? []).filter((o) => inDateRange(o.fecha))
    );

    // 2. Manejos
    for (const m of an.manejosCalculados) {
      manejosRows.push([
        lote.numeroLote,
        m.raw.diaVida,
        m.semana,
        toExcelDate(m.fechaProgramada),
        m.raw.fechaEjecutada ? toExcelDate(m.raw.fechaEjecutada) : '',
        m.raw.descripcion,
        m.raw.via,
        m.raw.dosisPedir,
        m.raw.proveedorEjecutante,
        m.raw.identificacionProducto,
        m.raw.jornales,
        m.raw.costoLote,
        m.estado,
        m.raw.observaciones,
      ]);
    }

    // 3. Levante diario
    for (const d of an.levanteDias) {
      levanteRows.push([
        lote.numeroLote,
        toExcelDate(d.raw.fecha),
        d.diaVida,
        d.semana,
        d.raw.mortalidad,
        d.raw.seleccion,
        d.raw.avesVendidasTrasladadas,
        d.saldoAvesFin,
        d.raw.litrosAgua,
        d.raw.documentoEntradaAlimento,
        d.raw.valorPorBulto,
        d.raw.bultosEntran,
        d.consumoKg,
        d.raw.bultosTrasladados,
        Number(d.saldoAlimentoKg.toFixed(2)),
        d.gAveDia !== null ? Number(d.gAveDia.toFixed(2)) : null,
        d.mlAguaAveDia !== null ? Number(d.mlAguaAveDia.toFixed(2)) : null,
        d.relacionAguaAlimento !== null ? Number(d.relacionAguaAlimento.toFixed(2)) : null,
        d.raw.pesoPromedioG ?? null,
        d.raw.uniformidadPct ?? null,
        d.raw.observaciones,
      ]);
    }

    // 4. PROD (diario + clasificación)
    const clasifByDate = new Map(an.clasificacionDias.map((c) => [c.raw.fecha, c]));
    for (const d of an.produccionDias) {
      const c = clasifByDate.get(d.raw.fecha);
      prodRows.push([
        lote.numeroLote,
        toExcelDate(d.raw.fecha),
        d.diaVida,
        d.semana,
        d.raw.huevosProducidos,
        d.pctProduccionDiaria !== null ? Number(d.pctProduccionDiaria.toFixed(2)) : null,
        d.raw.mortalidad,
        d.raw.seleccion,
        d.raw.descarteCantidad,
        d.saldoAvesFin,
        d.consumoKg,
        d.gAveDia !== null ? Number(d.gAveDia.toFixed(2)) : null,
        d.raw.litrosAgua,
        c?.raw.AAAA ?? 0,
        c?.raw.AAA ?? 0,
        c?.raw.AA ?? 0,
        c?.raw.A ?? 0,
        c?.raw.B ?? 0,
        c?.raw.C ?? 0,
        c?.raw.Congolo ?? 0,
        c ? c.totalRevoltura : 0,
        c ? c.totalNoConforme : 0,
        c?.sinClasificar ?? null,
        c?.pesoPromedioHuevoG !== null && c?.pesoPromedioHuevoG !== undefined
          ? Number(c.pesoPromedioHuevoG.toFixed(2))
          : null,
      ]);
    }

    // 5. INVENTARIOS
    for (const m of allData.movimientosInventario.filter(
      (x) => !x.eliminadoEn && x.loteId === lote.id && inDateRange(x.fecha)
    )) {
      invRows.push([
        lote.numeroLote,
        toExcelDate(m.fecha),
        m.categoria,
        m.tipoMovimiento,
        m.cantidad,
        m.numeroDocumento,
        m.valorVentaSacosCOP,
        m.observaciones,
      ]);
    }

    // 6. Sem-L (Resumen semanal levante + fórmulas de % cumplimiento)
    for (const s of an.levanteSemanas) {
      const rowNum = semLRows.length + 2; // 1-based con encabezado en fila 1
      semLRows.push([
        lote.numeroLote,
        s.semana,
        s.diasRegistrados,
        s.saldoAvesFin,
        s.mortalidadSemana + s.seleccionSemana,
        s.pctMortSelAcumulado !== null ? Number(s.pctMortSelAcumulado.toFixed(2)) : null,
        s.consumoGAveDiaPonderado !== null ? Number(s.consumoGAveDiaPonderado.toFixed(2)) : null,
        s.guiaConsumoGAveDia,
        { f: `IF(H${rowNum}>0,(G${rowNum}-H${rowNum})/H${rowNum}*100,"")` },
        s.pesoPromedioG,
        s.guiaPesoG,
        { f: `IF(AND(J${rowNum}<>"",K${rowNum}>0),(J${rowNum}-K${rowNum})/K${rowNum}*100,"")` },
        s.uniformidadPct,
      ]);
    }

    // 7. ECONO (Costos semanales levante + producción y ventas)
    for (const cl of an.costosLevanteCalculados) {
      econoRows.push([
        lote.numeroLote,
        'Levante',
        cl.semana,
        cl.alimentoAutoCOP,
        cl.vacunasAutoCOP,
        cl.totalSemanaCOP - cl.alimentoAutoCOP - cl.vacunasAutoCOP,
        { f: `SUM(D${econoRows.length + 2}:F${econoRows.length + 2})` },
        cl.valorPorAveSemanaCOP !== null ? Math.round(cl.valorPorAveSemanaCOP) : 0,
        Math.round(cl.valorAcumuladoPorAveCOP),
        0,
        { f: `-G${econoRows.length + 2}` },
      ]);
    }
    const ventasBySem = new Map(an.ventasYBalance.map((v) => [v.semana, v]));
    for (const cp of an.costosProduccionCalculados) {
      const rowNum = econoRows.length + 2;
      const v = ventasBySem.get(cp.semana);
      const otrosCostos =
        cp.costoTotalSemanaCOP - cp.rubrosCOP.alimento - cp.rubrosCOP.vacunasMedicamentos;
      econoRows.push([
        lote.numeroLote,
        'Producción',
        cp.semana,
        Math.round(cp.rubrosCOP.alimento),
        Math.round(cp.rubrosCOP.vacunasMedicamentos),
        Math.round(otrosCostos),
        { f: `SUM(D${rowNum}:F${rowNum})` },
        cp.costoPorHuevoCOP !== null ? Math.round(cp.costoPorHuevoCOP) : 0,
        Math.round(an.valorPollonaCOP),
        Math.round(v?.ingresoTotalCOP ?? 0),
        { f: `J${rowNum}-G${rowNum}` },
      ]);
    }

    // 8. Pr-Sem (Resumen semanal producción con fórmulas Excel)
    for (const s of an.produccionSemanas) {
      const rowNum = prSemRows.length + 2;
      const cp = an.costosProduccionCalculados.find((c) => c.semana === s.semana);
      prSemRows.push([
        lote.numeroLote,
        s.semana,
        s.diasRegistrados,
        s.saldoAvesFin,
        s.huevosSemana,
        s.pctProduccionPonderado !== null ? Number(s.pctProduccionPonderado.toFixed(2)) : null,
        s.guiaPctProduccion !== null ? Number(s.guiaPctProduccion.toFixed(2)) : null,
        { f: `IF(G${rowNum}>0,(F${rowNum}-G${rowNum})/G${rowNum}*100,"")` },
        s.haa !== null ? Number(s.haa.toFixed(2)) : null,
        s.consumoGAveDiaPonderado !== null ? Number(s.consumoGAveDiaPonderado.toFixed(2)) : null,
        s.guiaConsumoGAveDia !== null ? Number(s.guiaConsumoGAveDia.toFixed(2)) : null,
        s.pesoPromedioHuevoG !== null ? Number(s.pesoPromedioHuevoG.toFixed(2)) : null,
        s.masaHuevoTotalKg !== null ? Number(s.masaHuevoTotalKg.toFixed(2)) : null,
        cp?.costoTotalSemanaCOP ? Math.round(cp.costoTotalSemanaCOP) : 0,
        { f: `IF(E${rowNum}>0,N${rowNum}/E${rowNum},0)` },
      ]);
    }
  }

  // Agregar fila de totales con fórmulas en Sem-L, ECONO y Pr-Sem
  if (semLRows.length > 0) {
    const last = semLRows.length + 1;
    semLRows.push([
      'TOTAL / PROMEDIO',
      '',
      { f: `SUM(C2:C${last})` },
      '',
      { f: `SUM(E2:E${last})` },
      '',
      { f: `AVERAGE(G2:G${last})` },
      { f: `AVERAGE(H2:H${last})` },
      '',
      '',
      '',
      '',
      { f: `AVERAGE(M2:M${last})` },
    ]);
  }
  if (econoRows.length > 0) {
    const last = econoRows.length + 1;
    econoRows.push([
      'TOTAL LOTE',
      '',
      '',
      { f: `SUM(D2:D${last})` },
      { f: `SUM(E2:E${last})` },
      { f: `SUM(F2:F${last})` },
      { f: `SUM(G2:G${last})` },
      '',
      '',
      { f: `SUM(J2:J${last})` },
      { f: `SUM(K2:K${last})` },
    ]);
  }
  if (prSemRows.length > 0) {
    const last = prSemRows.length + 1;
    prSemRows.push([
      'TOTAL / PROMEDIO',
      '',
      { f: `SUM(C2:C${last})` },
      '',
      { f: `SUM(E2:E${last})` },
      { f: `AVERAGE(F2:F${last})` },
      { f: `AVERAGE(G2:G${last})` },
      '',
      '',
      { f: `AVERAGE(J2:J${last})` },
      '',
      { f: `AVERAGE(L2:L${last})` },
      { f: `SUM(M2:M${last})` },
      { f: `SUM(N2:N${last})` },
      { f: `IF(E${last + 1}>0,N${last + 1}/E${last + 1},0)` },
    ]);
  }

  const manejosHeaders = [
    'Lote', 'Día vida', 'Semana', 'Fecha programada', 'Fecha ejecutada', 'Descripción',
    'Vía', 'Dosis', 'Proveedor / Ejecutante', 'Producto (Marca/Lote)', 'Jornales', 'Costo COP', 'Estado', 'Observaciones',
  ];
  const wsManejos = XLSX.utils.aoa_to_sheet([manejosHeaders, ...manejosRows], { cellDates: true });
  styleSheet(wsManejos, manejosHeaders, manejosRows.length, [11], [3, 4]);
  XLSX.utils.book_append_sheet(wb, wsManejos, 'Manejos');

  const levHeaders = [
    'Lote', 'Fecha', 'Día vida', 'Semana', 'Mortalidad', 'Selección', 'Vend/Trasl', 'Saldo aves',
    'Agua (L)', 'Doc. alimento', 'Valor bulto COP', 'Bultos entran', 'Consumo kg', 'Bultos trasl.',
    'Saldo alim. kg', 'g/ave/día', 'ml/ave/día', 'Rel. agua/alim', 'Peso ave g', 'Uniformidad %', 'Observaciones',
  ];
  const wsLev = XLSX.utils.aoa_to_sheet([levHeaders, ...levanteRows], { cellDates: true });
  styleSheet(wsLev, levHeaders, levanteRows.length, [10], [1]);
  XLSX.utils.book_append_sheet(wb, wsLev, 'Levante');

  const prodHeaders = [
    'Lote', 'Fecha', 'Día vida', 'Semana', 'Huevos prod.', '% Prod.', 'Mort', 'Sel', 'Descarte',
    'Saldo aves', 'Consumo kg', 'g/ave/día', 'Agua (L)', 'AAAA', 'AAA', 'AA', 'A', 'B', 'C',
    'Congolo', 'Revoltura', 'No conforme', 'Sin clasificar', 'Peso huevo g',
  ];
  const wsProd = XLSX.utils.aoa_to_sheet([prodHeaders, ...prodRows], { cellDates: true });
  styleSheet(wsProd, prodHeaders, prodRows.length, [], [1]);
  XLSX.utils.book_append_sheet(wb, wsProd, 'PROD');

  const invHeaders = [
    'Lote', 'Fecha', 'Categoría', 'Movimiento', 'Cantidad', 'Documento', 'Venta sacos COP', 'Observaciones',
  ];
  const wsInv = XLSX.utils.aoa_to_sheet([invHeaders, ...invRows], { cellDates: true });
  styleSheet(wsInv, invHeaders, invRows.length, [6], [1]);
  XLSX.utils.book_append_sheet(wb, wsInv, 'INVENTARIOS');

  const semLHeaders = [
    'Lote', 'Semana', 'Días reg.', 'Saldo aves fin', 'Mort+Sel sem', '% Mort acum',
    'Cons. g/ave/d', 'Guía cons.', '% Cump. cons.', 'Peso ave g', 'Guía peso g', '% Cump. peso', 'Uniformidad %',
  ];
  const wsSemL = XLSX.utils.aoa_to_sheet([semLHeaders, ...semLRows]);
  styleSheet(wsSemL, semLHeaders, semLRows.length);
  XLSX.utils.book_append_sheet(wb, wsSemL, 'Sem-L');

  const econoHeaders = [
    'Lote', 'Etapa', 'Semana', 'Alimento COP', 'Vacunas/Med COP', 'Otros rubros COP',
    'Total costo COP', 'Valor/ave o /huevo COP', 'Valor acum/pollona COP', 'Ingresos COP', 'Balance COP',
  ];
  const wsEcono = XLSX.utils.aoa_to_sheet([econoHeaders, ...econoRows]);
  styleSheet(wsEcono, econoHeaders, econoRows.length, [3, 4, 5, 6, 7, 8, 9, 10]);
  XLSX.utils.book_append_sheet(wb, wsEcono, 'ECONO');

  const prSemHeaders = [
    'Lote', 'Semana', 'Días reg.', 'Aves fin', 'Huevos sem.', '% Prod. real', 'Guía % Prod.',
    '% Cump. Prod.', 'HAA acum', 'g/ave/día', 'Guía g/ave/d', 'Peso huevo g', 'Masa kg',
    'Costo sem. COP', 'Costo/huevo COP',
  ];
  const wsPrSem = XLSX.utils.aoa_to_sheet([prSemHeaders, ...prSemRows]);
  styleSheet(wsPrSem, prSemHeaders, prSemRows.length, [13, 14]);
  XLSX.utils.book_append_sheet(wb, wsPrSem, 'Pr-Sem');

  // 9. Guías
  const guiaHeaders = [
    'Línea', 'Etapa', 'Semana', 'Peso ave g', 'g/ave/día', '% Mort acum', '% Prod.', 'HAA', 'Peso huevo g',
  ];
  const guiaRows = [
    ...ISA_BROWN_GUIA_LEVANTE.map((g) => [
      'Isa Brown', 'Levante', g.semana, g.pesoObjetivoG, g.consumoGAveDia, g.mortalidadAcumPct, '', '', '',
    ]),
    ...ISA_BROWN_GUIA_PRODUCCION.map((g) => [
      'Isa Brown', 'Producción', g.semana, g.pesoAveG, g.consumoGAveDia, g.mortalidadAcumPct, g.pctProduccion, g.haa, g.pesoHuevoG,
    ]),
  ];
  const wsGuias = XLSX.utils.aoa_to_sheet([guiaHeaders, ...guiaRows]);
  styleSheet(wsGuias, guiaHeaders, guiaRows.length);
  XLSX.utils.book_append_sheet(wb, wsGuias, 'Guías');

  // 10. VENTAS (1 fila por venta + calidad con fórmulas de totales; incluye ventas de Bodega Granja)
  const targetLoteIds = new Set(targetLotes.map((l) => l.id));
  const loteNameById = new Map(allData.lotes.map((l) => [l.id, l.numeroLote]));
  const isFarmOrTargetLote = (loteId?: string) =>
    options.scope !== 'lote' || !loteId || loteId === 'GRANJA' || targetLoteIds.has(loteId);
  const ventasActivas = (allData.ventasHuevo ?? []).filter(
    (v) => !v.eliminadoEn && isFarmOrTargetLote(v.loteId) && inDateRange(v.fecha)
  );
  const abonosActivos = (allData.cobrosAbono ?? []).filter((a) => !a.eliminadoEn);
  const ventasEstado = computeVentasEstado(ventasActivas, abonosActivos);
  const ventasRows: unknown[][] = [];
  for (const vc of ventasEstado) {
    const v = vc.raw;
    const loteNom =
      v.loteId && v.loteId !== 'GRANJA' ? loteNameById.get(v.loteId) ?? 'Bodega Granja' : 'Bodega Granja';
    v.items.forEach((it, idx) => {
      const rowNum = ventasRows.length + 2;
      ventasRows.push([
        toExcelDate(v.fecha),
        loteNom,
        v.clienteNombre,
        v.numeroFactura || '',
        getCalidadLabel(it.calidad),
        it.cantidad,
        it.unidad === 'bandejas_30' ? 'Bandejas (30)' : it.unidad === 'docenas' ? 'Docenas' : 'Huevos',
        it.cantidadHuevos,
        it.precioPorUnidadCOP,
        { f: `F${rowNum}*I${rowNum}` },
        idx === 0 ? v.descuentoCOP : 0,
        idx === 0 ? vc.totalPagadoCOP : 0,
        idx === 0 ? vc.saldoPorCobrarCOP : 0,
        v.formaPago,
        idx === 0 ? v.notas : '',
      ]);
    });
  }
  if (ventasRows.length > 0) {
    const last = ventasRows.length + 1;
    ventasRows.push([
      'TOTAL',
      '',
      '',
      '',
      '',
      '',
      '',
      { f: `SUM(H2:H${last})` },
      '',
      { f: `SUM(J2:J${last})` },
      { f: `SUM(K2:K${last})` },
      { f: `SUM(L2:L${last})` },
      { f: `SUM(M2:M${last})` },
      '',
      '',
    ]);
  }
  const ventasHeaders = [
    'Fecha', 'Lote / Bodega', 'Cliente', 'Factura', 'Calidad', 'Cantidad', 'Unidad',
    'Huevos', 'Precio COP', 'Subtotal COP', 'Descuento COP', 'Pagado COP', 'Saldo COP',
    'Forma pago', 'Notas',
  ];
  const wsVentas = XLSX.utils.aoa_to_sheet([ventasHeaders, ...ventasRows], { cellDates: true });
  styleSheet(wsVentas, ventasHeaders, ventasRows.length, [8, 9, 10, 11, 12], [0]);
  XLSX.utils.book_append_sheet(wb, wsVentas, 'VENTAS');

  // 11. COBROS (Abonos a cartera)
  const ventaById = new Map((allData.ventasHuevo ?? []).map((v) => [v.id, v]));
  const cliById = new Map((allData.clientesHuevo ?? []).map((c) => [c.id, c]));
  const cobrosRows: unknown[][] = [];
  for (const ab of abonosActivos
    .filter((a) => isFarmOrTargetLote(a.loteId) && inDateRange(a.fecha))
    .sort((a, b) => b.fecha.localeCompare(a.fecha))) {
    const v = ventaById.get(ab.ventaId);
    const cli = cliById.get(ab.clienteId);
    cobrosRows.push([
      toExcelDate(ab.fecha),
      cli?.nombre ?? v?.clienteNombre ?? 'Cliente',
      ab.loteId && ab.loteId !== 'GRANJA' ? loteNameById.get(ab.loteId) ?? 'Bodega Granja' : 'Bodega Granja',
      v?.numeroFactura ?? '',
      v ? toExcelDate(v.fecha) : '',
      ab.formaPago,
      ab.montoCOP,
      ab.notas,
    ]);
  }
  if (cobrosRows.length > 0) {
    const last = cobrosRows.length + 1;
    cobrosRows.push(['TOTAL', '', '', '', '', '', { f: `SUM(G2:G${last})` }, '']);
  }
  const cobrosHeaders = [
    'Fecha abono', 'Cliente', 'Lote / Bodega', 'Factura', 'Fecha venta', 'Forma pago', 'Monto abono COP', 'Notas',
  ];
  const wsCobros = XLSX.utils.aoa_to_sheet([cobrosHeaders, ...cobrosRows], { cellDates: true });
  styleSheet(wsCobros, cobrosHeaders, cobrosRows.length, [6], [0, 4]);
  XLSX.utils.book_append_sheet(wb, wsCobros, 'COBROS');

  // 12. PRECIOS (Vigentes e historial)
  const preciosList = allData.preciosCalidad ?? [];
  const hoyISO = new Date().toISOString().slice(0, 10);
  const preciosRows: unknown[][] = [];
  for (const cat of CALIDADES_VENTA_HUEVO) {
    const vig = getPrecioVigentePorCalidad(cat.key, preciosList, hoyISO);
    preciosRows.push([
      vig.fechaVigencia ? toExcelDate(vig.fechaVigencia) : 'Base',
      cat.label,
      null,
      vig.precioPorHuevoCOP,
      vig.precioBandejaCOP,
      vig.precioDocenaCOP,
      'Vigente hoy',
      'Lista general vigente',
    ]);
  }
  for (const p of preciosList
    .filter((x) => !x.eliminadoEn)
    .sort((a, b) => b.fechaVigencia.localeCompare(a.fechaVigencia))) {
    preciosRows.push([
      toExcelDate(p.fechaVigencia),
      getCalidadLabel(p.calidad),
      p.precioAnteriorPorHuevoCOP ?? null,
      p.precioPorHuevoCOP,
      p.precioBandejaCOP ?? p.precioPorHuevoCOP * 30,
      p.precioDocenaCOP ?? p.precioPorHuevoCOP * 12,
      p.fechaVigencia > hoyISO ? 'Programado' : 'Historial',
      [p.notas, p.autor].filter(Boolean).join(' · '),
    ]);
  }
  const preciosHeaders = [
    'Fecha vigencia',
    'Calidad',
    'Precio anterior huevo COP',
    'Precio huevo COP',
    'Bandeja (30) COP',
    'Docena (12) COP',
    'Estado',
    'Notas y quién cambió',
  ];
  const wsPrecios = XLSX.utils.aoa_to_sheet([preciosHeaders, ...preciosRows], { cellDates: true });
  styleSheet(wsPrecios, preciosHeaders, preciosRows.length, [2, 3, 4, 5], [0]);
  XLSX.utils.book_append_sheet(wb, wsPrecios, 'PRECIOS');

  // 13. BODEGA (Movimientos diarios por calidad en Bodega Única de toda la granja)
  const hpp = allData.inventarioConfig.huevosPorBandejaNormal || 30;
  const bodegaCalc = computeBodegaEstado(
    allData.lotes,
    allData.clasificacionesHuevo,
    allData.ventasHuevo ?? [],
    allData.otrasSalidasHuevo ?? [],
    allData.ajustesBodega ?? [],
    allData.salidasHuevo,
    todayISO(),
    7,
    allData.cobrosAbono ?? []
  );
  const bodegaRows: unknown[][] = [];
  for (const dia of bodegaCalc.dias) {
    if (!inDateRange(dia.fecha)) continue;
    for (const c of dia.porCalidad) {
      if (
        c.saldoInicial === 0 &&
        c.entraHoy === 0 &&
        c.vendidoHoy === 0 &&
        c.otrasSalidasHoy === 0 &&
        c.ajustesHoy === 0 &&
        c.saldoFinal === 0
      ) {
        continue;
      }
      bodegaRows.push([
        toExcelDate(dia.fecha),
        c.label,
        c.saldoInicial,
        c.entraHoy,
        c.vendidoHoy,
        c.otrasSalidasHoy,
        c.ajustesHoy,
        c.saldoFinal,
        formatPanalesYHuevos(c.saldoFinal, hpp, 'panales', false),
      ]);
    }
  }
  const bodegaHeaders = [
    'Fecha',
    'Calidad',
    'Saldo inicial (h.)',
    'Entra (h.)',
    'Vendido (h.)',
    'Otras salidas (h.)',
    'Ajustes (h.)',
    'Saldo final (h.)',
    `Panales (${hpp}) y sueltos`,
  ];
  const wsBodega = XLSX.utils.aoa_to_sheet([bodegaHeaders, ...bodegaRows], { cellDates: true });
  styleSheet(wsBodega, bodegaHeaders, bodegaRows.length, [], [0]);
  XLSX.utils.book_append_sheet(wb, wsBodega, 'BODEGA');

  // 14. CIERRES (Cierres diarios de bodega y dinero del día)
  const cierresByFecha = new Map(
    (allData.cierresDia ?? []).filter((c) => !c.eliminadoEn).map((c) => [c.fecha, c])
  );
  const ventasEstadoAll = computeVentasEstado(
    allData.ventasHuevo ?? [],
    allData.cobrosAbono ?? [],
    todayISO()
  );
  const cierresRows: unknown[][] = [];
  for (const dia of bodegaCalc.dias) {
    if (!inDateRange(dia.fecha)) continue;
    const cGuardado = cierresByFecha.get(dia.fecha);
    const porCobrarDia = ventasEstadoAll
      .filter((v) => v.raw.fecha === dia.fecha)
      .reduce((acc, v) => acc + v.saldoPorCobrarCOP, 0);
    cierresRows.push([
      toExcelDate(dia.fecha),
      cGuardado?.confirmado ? 'Confirmado' : 'Automático',
      dia.sinVentas ? 'Sin ventas' : 'Con ventas',
      dia.totalSaldoInicial,
      dia.totalEntra,
      dia.totalVendido,
      dia.totalOtrasSalidas,
      dia.totalAjustes,
      dia.totalSaldoFinal,
      dia.vendidoCOP,
      dia.ingresadoCOP,
      porCobrarDia,
      cGuardado?.notas ?? '',
    ]);
  }
  const cierresHeaders = [
    'Fecha',
    'Estado cierre',
    'Actividad ventas',
    'Saldo inicial (h.)',
    'Entra (h.)',
    'Vendido (h.)',
    'Otras salidas (h.)',
    'Ajustes (h.)',
    'Saldo final (h.)',
    'Vendido COP',
    'Ingresado COP',
    'Por cobrar COP',
    'Notas',
  ];
  const wsCierres = XLSX.utils.aoa_to_sheet([cierresHeaders, ...cierresRows], { cellDates: true });
  styleSheet(wsCierres, cierresHeaders, cierresRows.length, [9, 10, 11], [0]);
  XLSX.utils.book_append_sheet(wb, wsCierres, 'CIERRES');

  // Hoja extra opcional con detalle de los 17 rubros de Producción si hay datos
  void RUBROS_PRODUCCION_KEYS;
  void RUBROS_PRODUCCION_LABELS;

  return wb;
}

export function workbookToBlob(wb: XLSX.WorkBook): Blob {
  const wbout = XLSX.write(wb, { bookType: 'xlsx', type: 'array' });
  return new Blob([wbout], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
}

export function exportCSV(filename: string, headers: string[], rows: (string | number)[][]): void {
  const escapeCell = (cell: string | number) => {
    const str = String(cell ?? '');
    if (str.includes(';') || str.includes('"') || str.includes('\n')) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };
  const csvContent =
    '\uFEFF' +
    [headers.map(escapeCell).join(';'), ...rows.map((r) => r.map(escapeCell).join(';'))].join('\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

/**
 * Importa registros básicos desde un Excel con la estructura de hojas de la plantilla (Levante y PROD).
 */
export async function parseExcelImport(file: File): Promise<{
  levanteRows: Array<{
    fecha: string;
    mortalidad: number;
    seleccion: number;
    litrosAgua: number;
    consumoKg: number;
    pesoPromedioG: number | null;
  }>;
  prodRows: Array<{
    fecha: string;
    huevosProducidos: number;
    mortalidad: number;
    seleccion: number;
    litrosAgua: number;
    consumoKg: number;
  }>;
}> {
  const buf = await file.arrayBuffer();
  const wb = XLSX.read(buf, { type: 'array', cellDates: true });

  const parseDateCell = (val: unknown): string | null => {
    if (val instanceof Date && !Number.isNaN(val.getTime())) {
      const y = val.getFullYear();
      const m = String(val.getMonth() + 1).padStart(2, '0');
      const d = String(val.getDate()).padStart(2, '0');
      return `${y}-${m}-${d}`;
    }
    if (typeof val === 'string') {
      const m = val.trim().match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
      if (m) return `${m[3]}-${m[2]}-${m[1]}`;
      if (/^\d{4}-\d{2}-\d{2}/.test(val.trim())) return val.trim().slice(0, 10);
    }
    return null;
  };

  const levanteRows: Array<{
    fecha: string;
    mortalidad: number;
    seleccion: number;
    litrosAgua: number;
    consumoKg: number;
    pesoPromedioG: number | null;
  }> = [];

  const wsLev = wb.Sheets['Levante'];
  if (wsLev) {
    const json = XLSX.utils.sheet_to_json<Record<string, unknown>>(wsLev);
    for (const r of json) {
      const fecha = parseDateCell(r['Fecha']);
      if (!fecha) continue;
      levanteRows.push({
        fecha,
        mortalidad: Number(r['Mortalidad'] || 0),
        seleccion: Number(r['Selección'] || 0),
        litrosAgua: Number(r['Agua (L)'] || 0),
        consumoKg: Number(r['Consumo kg'] || 0),
        pesoPromedioG: r['Peso ave g'] !== undefined && r['Peso ave g'] !== '' ? Number(r['Peso ave g']) : null,
      });
    }
  }

  const prodRows: Array<{
    fecha: string;
    huevosProducidos: number;
    mortalidad: number;
    seleccion: number;
    litrosAgua: number;
    consumoKg: number;
  }> = [];

  const wsProd = wb.Sheets['PROD'];
  if (wsProd) {
    const json = XLSX.utils.sheet_to_json<Record<string, unknown>>(wsProd);
    for (const r of json) {
      const fecha = parseDateCell(r['Fecha']);
      if (!fecha) continue;
      prodRows.push({
        fecha,
        huevosProducidos: Number(r['Huevos prod.'] || 0),
        mortalidad: Number(r['Mort'] || 0),
        seleccion: Number(r['Sel'] || 0),
        litrosAgua: Number(r['Agua (L)'] || 0),
        consumoKg: Number(r['Consumo kg'] || 0),
      });
    }
  }

  return { levanteRows, prodRows };
}
