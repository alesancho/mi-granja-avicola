// Exportación e importación de Excel (.xlsx) con SheetJS respetando las hojas de la plantilla original:
// Iniciar, Manejos, Levante, PROD, INVENTARIOS, Sem-L, ECONO, Pr-Sem, Guías
import * as XLSX from 'xlsx';
import {
  ISA_BROWN_GUIA_LEVANTE,
  ISA_BROWN_GUIA_PRODUCCION,
} from '../data/isaBrownGuide';
import {
  AjusteBodegaHuevo,
  AlertaProductiva,
  AlertasConfig,
  CategoriaGastoConfig,
  CierreDiaBodega,
  CierreRecogidaLote,
  ClienteHuevo,
  CobroAbono,
  CostosParametros,
  DEFAULT_CATEGORIAS_GASTO,
  FASE_CONCENTRADO_LABELS,
  GastoGeneral,
  GuiaGeneticaCustom,
  InventarioConfig,
  Lote,
  ManejoSanitario,
  MovimientoConcentrado,
  MovimientoInventario,
  OtraSalidaHuevo,
  PedidoHuevo,
  PrecioCalidadHuevo,
  ProductoConcentrado,
  RecogidaHuevo,
  RegistroAlimentoDia,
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
  computeCarteraPorCliente,
  computeConcentradoEstado,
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
    productosConcentrado?: ProductoConcentrado[];
    movimientosConcentrado?: MovimientoConcentrado[];
    gastosGenerales?: GastoGeneral[];
    categoriasGastoConfig?: CategoriaGastoConfig[];
    recogidasHuevo?: RecogidaHuevo[];
    cierresRecogida?: CierreRecogidaLote[];
    registrosAlimentoDia?: RegistroAlimentoDia[];
    alertasProductivas?: AlertaProductiva[];
    alertasConfig?: Partial<AlertasConfig>;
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

  const concentradoDataArg =
    allData.productosConcentrado || allData.movimientosConcentrado
      ? {
          productos: allData.productosConcentrado ?? [],
          movimientos: allData.movimientosConcentrado ?? [],
        }
      : undefined;

  const categoriasGastoCfg =
    allData.categoriasGastoConfig && allData.categoriasGastoConfig.length > 0
      ? allData.categoriasGastoConfig
      : DEFAULT_CATEGORIAS_GASTO;

  const gastosDataArg =
    allData.gastosGenerales && allData.gastosGenerales.length > 0
      ? {
          gastosGenerales: allData.gastosGenerales,
          categoriasConfig: categoriasGastoCfg,
          lotes: allData.lotes,
          allLevanteRecords: allData.registrosLevante,
          allProduccionRecords: allData.registrosProduccion,
        }
      : undefined;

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
      allData.otrasSalidasHuevo ?? [],
      undefined,
      concentradoDataArg,
      gastosDataArg,
      {
        recogidasHuevo: allData.recogidasHuevo,
        cierresRecogida: allData.cierresRecogida,
        registrosAlimentoDia: allData.registrosAlimentoDia,
        alertasConfig: allData.alertasConfig,
      }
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
      (allData.otrasSalidasHuevo ?? []).filter((o) => inDateRange(o.fecha)),
      undefined,
      concentradoDataArg,
      gastosDataArg,
      {
        recogidasHuevo: (allData.recogidasHuevo ?? []).filter((r) => inDateRange(r.fecha)),
        cierresRecogida: (allData.cierresRecogida ?? []).filter((c) => inDateRange(c.fecha)),
        registrosAlimentoDia: (allData.registrosAlimentoDia ?? []).filter((a) => inDateRange(a.fecha)),
        alertasConfig: allData.alertasConfig,
      }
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

  const hpp = allData.inventarioConfig.huevosPorBandejaNormal || 30;

  // 10. VENTAS (1 fila por venta + calidad con fórmulas de totales; incluye anuladas marcadas con 0)
  const targetLoteIds = new Set(targetLotes.map((l) => l.id));
  const loteNameById = new Map(allData.lotes.map((l) => [l.id, l.numeroLote]));
  const isFarmOrTargetLote = (loteId?: string) =>
    options.scope !== 'lote' || !loteId || loteId === 'GRANJA' || targetLoteIds.has(loteId);
  const ventasActivas = (allData.ventasHuevo ?? []).filter(
    (v) => !v.eliminadoEn && isFarmOrTargetLote(v.loteId) && inDateRange(v.fecha)
  );
  const abonosActivos = (allData.cobrosAbono ?? []).filter((a) => !a.eliminadoEn);
  const ventasEstado = computeVentasEstado(ventasActivas, abonosActivos, todayISO(), 15, {
    includeAnuladas: true,
  });
  const ventasRows: unknown[][] = [];
  for (const vc of ventasEstado) {
    const v = vc.raw;
    const loteNom =
      v.loteId && v.loteId !== 'GRANJA' ? loteNameById.get(v.loteId) ?? 'Bodega Granja' : 'Bodega Granja';
    const estadoLabel = vc.anulada
      ? 'ANULADA'
      : vc.pagada
      ? 'PAGADA'
      : vc.vencidaPorFechaLimite
      ? 'VENCIDA'
      : 'PENDIENTE';
    v.items.forEach((it, idx) => {
      const rowNum = ventasRows.length + 2;
      ventasRows.push([
        toExcelDate(v.fecha),
        loteNom,
        v.clienteNombre,
        v.numeroFactura || '',
        estadoLabel,
        vc.fechaLimitePago ? toExcelDate(vc.fechaLimitePago) : '',
        getCalidadLabel(it.calidad),
        it.cantidad,
        it.unidad === 'bandejas_30' ? `Panales (${hpp})` : it.unidad === 'docenas' ? 'Docenas' : 'Huevos',
        vc.anulada ? 0 : it.cantidadHuevos,
        vc.anulada ? 0 : it.precioPorUnidadCOP,
        vc.anulada ? 0 : { f: `H${rowNum}*K${rowNum}` },
        vc.anulada ? 0 : idx === 0 ? v.descuentoCOP : 0,
        vc.anulada ? 0 : idx === 0 ? vc.totalPagadoCOP : 0,
        vc.anulada ? 0 : idx === 0 ? vc.saldoPorCobrarCOP : 0,
        v.formaPago,
        idx === 0 ? (vc.anulada && v.motivoAnulacion ? `ANULADA: ${v.motivoAnulacion}` : v.notas) : '',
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
      '',
      '',
      { f: `SUM(J2:J${last})` },
      '',
      { f: `SUM(L2:L${last})` },
      { f: `SUM(M2:M${last})` },
      { f: `SUM(N2:N${last})` },
      { f: `SUM(O2:O${last})` },
      '',
      '',
    ]);
  }
  const ventasHeaders = [
    'Fecha', 'Lote / Bodega', 'Cliente', 'Factura', 'Estado', 'Fecha límite pago',
    'Calidad', 'Cantidad', 'Unidad', 'Huevos', 'Precio COP', 'Subtotal COP',
    'Descuento COP', 'Pagado COP', 'Saldo COP', 'Forma pago', 'Notas',
  ];
  const wsVentas = XLSX.utils.aoa_to_sheet([ventasHeaders, ...ventasRows], { cellDates: true });
  styleSheet(wsVentas, ventasHeaders, ventasRows.length, [10, 11, 12, 13, 14], [0, 5]);
  XLSX.utils.book_append_sheet(wb, wsVentas, 'VENTAS');

  // 11. ABONOS (Recibos de abonos a cartera)
  const ventaById = new Map((allData.ventasHuevo ?? []).map((v) => [v.id, v]));
  const cliById = new Map((allData.clientesHuevo ?? []).map((c) => [c.id, c]));
  const abonosRows: unknown[][] = [];
  for (const ab of abonosActivos
    .filter((a) => isFarmOrTargetLote(a.loteId) && inDateRange(a.fecha))
    .sort((a, b) => b.fecha.localeCompare(a.fecha))) {
    const v = ventaById.get(ab.ventaId);
    const cli = cliById.get(ab.clienteId);
    abonosRows.push([
      ab.numeroRecibo || '',
      v?.numeroFactura || '',
      toExcelDate(ab.fecha),
      cli?.nombre ?? v?.clienteNombre ?? 'Cliente',
      v ? toExcelDate(v.fecha) : '',
      ab.formaPago,
      ab.montoCOP,
      ab.notas,
    ]);
  }
  if (abonosRows.length > 0) {
    const last = abonosRows.length + 1;
    abonosRows.push(['TOTAL', '', '', '', '', '', { f: `SUM(G2:G${last})` }, '']);
  }
  const abonosHeaders = [
    'Recibo N°', 'Factura N°', 'Fecha abono', 'Cliente', 'Fecha venta', 'Forma pago', 'Valor COP', 'Notas',
  ];
  const wsAbonos = XLSX.utils.aoa_to_sheet([abonosHeaders, ...abonosRows], { cellDates: true });
  styleSheet(wsAbonos, abonosHeaders, abonosRows.length, [6], [2, 4]);
  XLSX.utils.book_append_sheet(wb, wsAbonos, 'ABONOS');

  // 11b. CARTERA (Saldo por cliente)
  const ventasAllValidas = computeVentasEstado(
    (allData.ventasHuevo ?? []).filter((v) => !v.eliminadoEn && isFarmOrTargetLote(v.loteId)),
    abonosActivos,
    todayISO(),
    15
  );
  const carteraClientes = computeCarteraPorCliente(ventasAllValidas, allData.clientesHuevo ?? []);
  const carteraRows: unknown[][] = carteraClientes.map((c) => [
    c.clienteNombre,
    c.telefono || '',
    c.ventasPendientes.length,
    c.totalCompradoCOP,
    c.totalPagadoCOP,
    c.saldoPorCobrarCOP,
    c.maxDiasSinPago,
    c.saldoPorCobrarCOP === 0 ? 'AL DÍA' : c.alertaMora ? 'EN MORA' : 'PENDIENTE',
  ]);
  if (carteraRows.length > 0) {
    const last = carteraRows.length + 1;
    carteraRows.push([
      'TOTAL',
      '',
      { f: `SUM(C2:C${last})` },
      { f: `SUM(D2:D${last})` },
      { f: `SUM(E2:E${last})` },
      { f: `SUM(F2:F${last})` },
      '',
      '',
    ]);
  }
  const carteraHeaders = [
    'Cliente', 'Teléfono', 'Facturas pend.', 'Total vendido COP', 'Abonado COP', 'Saldo pendiente COP', 'Días mora', 'Estado',
  ];
  const wsCartera = XLSX.utils.aoa_to_sheet([carteraHeaders, ...carteraRows], { cellDates: true });
  styleSheet(wsCartera, carteraHeaders, carteraRows.length, [3, 4, 5], []);
  XLSX.utils.book_append_sheet(wb, wsCartera, 'CARTERA');

  // 12. PRECIOS (Vigentes e historial)
  const preciosList = allData.preciosCalidad ?? [];
  const hoyISO = new Date().toISOString().slice(0, 10);
  const preciosRows: unknown[][] = [];
  for (const cat of CALIDADES_VENTA_HUEVO) {
    const vig = getPrecioVigentePorCalidad(cat.key, preciosList, hoyISO, null, hpp);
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
      hpp === 30 ? p.precioBandejaCOP ?? p.precioPorHuevoCOP * 30 : Math.round(p.precioPorHuevoCOP * hpp),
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
    `Panal (${hpp}) COP`,
    'Docena (12) COP',
    'Estado',
    'Notas y quién cambió',
  ];
  const wsPrecios = XLSX.utils.aoa_to_sheet([preciosHeaders, ...preciosRows], { cellDates: true });
  styleSheet(wsPrecios, preciosHeaders, preciosRows.length, [2, 3, 4, 5], [0]);
  XLSX.utils.book_append_sheet(wb, wsPrecios, 'PRECIOS');

  // 13. BODEGA (Movimientos diarios por calidad en Bodega Única de toda la granja, en huevos y panales)
  const bodegaCalc = computeBodegaEstado(
    allData.lotes,
    allData.clasificacionesHuevo,
    allData.ventasHuevo ?? [],
    allData.otrasSalidasHuevo ?? [],
    allData.ajustesBodega ?? [],
    allData.salidasHuevo,
    todayISO(),
    7,
    allData.cobrosAbono ?? [],
    allData.recogidasHuevo ?? []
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
        formatPanalesYHuevos(c.saldoInicial, hpp, 'panales', false),
        c.entraHoy,
        formatPanalesYHuevos(c.entraHoy, hpp, 'panales', false),
        c.vendidoHoy,
        formatPanalesYHuevos(c.vendidoHoy, hpp, 'panales', false),
        c.otrasSalidasHoy,
        formatPanalesYHuevos(c.otrasSalidasHoy, hpp, 'panales', false),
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
    `Saldo inicial (panales ${hpp})`,
    'Entra (h.)',
    `Entra (panales ${hpp})`,
    'Vendido (h.)',
    `Vendido (panales ${hpp})`,
    'Otras salidas (h.)',
    `Otras salidas (panales ${hpp})`,
    'Ajustes (h.)',
    'Saldo final (h.)',
    `Saldo final (panales ${hpp})`,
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

  // 15. CONCENTRADO (Saldos por producto + Movimientos cronológicos)
  const productosConc = allData.productosConcentrado ?? [];
  const movimientosConc = allData.movimientosConcentrado ?? [];
  const concEstado = computeConcentradoEstado(
    productosConc,
    movimientosConc,
    allData.registrosLevante,
    allData.registrosProduccion,
    allData.lotes,
    options.scope === 'rango' && options.hastaFecha ? options.hastaFecha : '9999-12-31',
    allData.registrosAlimentoDia ?? []
  );

  const concSaldosHeaders = [
    'Producto',
    'Fase',
    'Marca',
    'Kg/bulto',
    'Entradas (bultos)',
    'Consumo (bultos)',
    'Otras salidas (bultos)',
    'Ajustes (bultos)',
    'Saldo actual (bultos)',
    'Saldo actual (kg)',
    'Consumo prom. 7d (kg)',
    'Días autonomía',
    'Costo prom. COP/bulto',
  ];
  const concSaldosRows = concEstado.productos.map((p) => [
    p.producto.nombre,
    FASE_CONCENTRADO_LABELS[p.producto.fase],
    p.producto.marca,
    p.producto.kgPorBulto,
    Number(p.entradasBultos.toFixed(2)),
    Number(p.consumoBultos.toFixed(2)),
    Number(p.otrasSalidasBultos.toFixed(2)),
    Number(p.ajustesBultos.toFixed(2)),
    Number(p.saldoBultos.toFixed(2)),
    Number(p.saldoKg.toFixed(1)),
    Number(p.consumoDiarioPromedio7dKg.toFixed(1)),
    p.diasAutonomia !== null ? Number(p.diasAutonomia.toFixed(1)) : null,
    p.costoPromedioPonderadoBultoCOP !== null ? Math.round(p.costoPromedioPonderadoBultoCOP) : null,
  ]);

  const concMovHeaders = [
    'Fecha',
    'Producto',
    'Tipo',
    'Lote / Motivo',
    'Delta bultos',
    'Delta kg',
    'Saldo después bultos',
    'Saldo después kg',
    'Notas',
  ];
  const concMovRows: unknown[][] = [];
  for (const e of concEstado.ledger) {
    if (!inDateRange(e.fecha)) continue;
    if (options.scope === 'lote' && e.loteId && !targetLoteIds.has(e.loteId)) continue;
    const tipoLabel =
      e.tipo === 'entrada'
        ? 'Entrada (compra)'
        : e.tipo === 'consumo'
        ? 'Consumo lote'
        : e.tipo === 'otra_salida'
        ? 'Otra salida'
        : 'Ajuste físico';
    const loteMotivo = [e.loteNombre, e.motivo, e.proveedor].filter(Boolean).join(' · ');
    concMovRows.push([
      toExcelDate(e.fecha),
      e.productoNombre,
      tipoLabel,
      loteMotivo,
      Number(e.deltaBultos.toFixed(2)),
      Number(e.deltaKg.toFixed(1)),
      Number(e.saldoDespuesBultos.toFixed(2)),
      Number(e.saldoDespuesKg.toFixed(1)),
      e.notas ?? '',
    ]);
  }

  const concAoa: unknown[][] = [
    concSaldosHeaders,
    ...concSaldosRows,
    [],
    concMovHeaders,
    ...concMovRows,
  ];
  const wsConc = XLSX.utils.aoa_to_sheet(concAoa, { cellDates: true });
  styleSheet(wsConc, concSaldosHeaders, concSaldosRows.length, [12], []);
  const movHeaderRowIdx = concSaldosRows.length + 2;
  for (let c = 0; c < concMovHeaders.length; c++) {
    const addr = XLSX.utils.encode_cell({ r: movHeaderRowIdx, c });
    if (wsConc[addr]) wsConc[addr].s = { font: { bold: true } };
  }
  for (let i = 0; i < concMovRows.length; i++) {
    const addr = XLSX.utils.encode_cell({ r: movHeaderRowIdx + 1 + i, c: 0 });
    if (wsConc[addr]) wsConc[addr].z = 'dd/mm/yyyy';
  }
  XLSX.utils.book_append_sheet(wb, wsConc, 'CONCENTRADO');

  // 16. COMPRAS (Entradas / compras de concentrado)
  const prodConcById = new Map(productosConc.map((p) => [p.id, p]));
  const comprasHeaders = [
    'Fecha',
    'Producto',
    'Proveedor',
    'Factura / Remisión',
    'Bultos recibidos',
    'Kilos',
    'Precio/bulto COP',
    'Total COP',
    'Forma pago',
    'Estado',
    'Notas',
  ];
  const comprasRows: unknown[][] = [];
  for (const m of movimientosConc
    .filter((x) => !x.eliminadoEn && x.tipo === 'entrada' && inDateRange(x.fecha))
    .sort((a, b) => b.fecha.localeCompare(a.fecha))) {
    const p = prodConcById.get(m.productoId);
    const kg = m.cantidadKg || m.cantidadBultos * (p?.kgPorBulto ?? 40);
    comprasRows.push([
      toExcelDate(m.fecha),
      p ? `${p.nombre} (${FASE_CONCENTRADO_LABELS[p.fase]})` : 'Producto',
      m.proveedor || '',
      m.numeroFactura || '',
      Number(m.cantidadBultos.toFixed(2)),
      Number(kg.toFixed(1)),
      m.precioPendiente ? 0 : m.precioPorBultoCOP,
      m.precioPendiente ? 0 : m.totalCOP,
      m.formaPago,
      m.precioPendiente ? 'Precio pendiente' : 'Registrado',
      m.notas || '',
    ]);
  }
  if (comprasRows.length > 0) {
    const last = comprasRows.length + 1;
    comprasRows.push([
      'TOTAL',
      '',
      '',
      '',
      { f: `SUM(E2:E${last})` },
      { f: `SUM(F2:F${last})` },
      '',
      { f: `SUM(H2:H${last})` },
      '',
      '',
      '',
    ]);
  }
  const wsCompras = XLSX.utils.aoa_to_sheet([comprasHeaders, ...comprasRows], { cellDates: true });
  styleSheet(wsCompras, comprasHeaders, comprasRows.length, [6, 7], [0]);
  XLSX.utils.book_append_sheet(wb, wsCompras, 'COMPRAS');

  // 17. GASTOS (Gastos generales de toda la granja y por categoría)
  const gastosList = (allData.gastosGenerales ?? [])
    .filter((g) => !g.eliminadoEn && inDateRange(g.fecha))
    .filter((g) => {
      if (options.scope !== 'lote') return true;
      return g.loteIds.length === 0 || g.loteIds.includes('GRANJA') || g.loteIds.some((id) => targetLoteIds.has(id));
    })
    .sort((a, b) => b.fecha.localeCompare(a.fecha));
  const catGastoById = new Map(categoriasGastoCfg.map((c) => [c.id, c]));
  const gastosHeaders = [
    'Fecha',
    'Categoría',
    'Personalizado',
    'Descripción',
    'Valor COP',
    'Proveedor',
    'Forma pago',
    'Lote / Granja',
    'Rubro contable',
    'Revisado Admin',
  ];
  const gastosRows: unknown[][] = [];
  const totalPorCat = new Map<string, { nombre: string; total: number; cantidad: number }>();

  for (const g of gastosList) {
    const cat = catGastoById.get(g.categoriaId);
    const catNom = cat?.nombre ?? g.categoriaId;
    const rubroLabel = RUBROS_PRODUCCION_LABELS[cat?.rubroEquivalente ?? 'diversos'];
    const lotesLabel =
      g.loteIds.length === 0 || g.loteIds.includes('GRANJA')
        ? 'Toda la granja'
        : g.loteIds.map((id) => loteNameById.get(id) ?? id).join(', ');
    gastosRows.push([
      toExcelDate(g.fecha),
      catNom,
      g.nombrePersonalizado ?? '',
      g.descripcion,
      g.valorCOP,
      g.proveedor,
      g.formaPago,
      lotesLabel,
      rubroLabel,
      g.revisadoPorAdmin ? 'Sí' : 'Pendiente',
    ]);
    const prevCat = totalPorCat.get(g.categoriaId) ?? { nombre: catNom, total: 0, cantidad: 0 };
    prevCat.total += g.valorCOP;
    prevCat.cantidad += 1;
    totalPorCat.set(g.categoriaId, prevCat);
  }
  const gastosDetailLen = gastosRows.length;
  if (gastosDetailLen > 0) {
    const last = gastosDetailLen + 1;
    gastosRows.push([
      'TOTAL GASTOS',
      '',
      '',
      '',
      { f: `SUM(E2:E${last})` },
      '',
      '',
      '',
      '',
      '',
    ]);
  }
  const gastosSummaryStartOffset = gastosRows.length + 1; // +1 for header row 0, +1 blank row
  const catSummaryRows: unknown[][] = [];
  if (totalPorCat.size > 0) {
    catSummaryRows.push([]);
    catSummaryRows.push(['RESUMEN POR CATEGORÍA', 'Cantidad', 'Total COP', '% Participación']);
    const grandTotal = gastosList.reduce((a, g) => a + g.valorCOP, 0);
    for (const item of Array.from(totalPorCat.values()).sort((a, b) => b.total - a.total)) {
      catSummaryRows.push([
        item.nombre,
        item.cantidad,
        item.total,
        grandTotal > 0 ? Number(((item.total / grandTotal) * 100).toFixed(1)) : 0,
      ]);
    }
  }
  const wsGastos = XLSX.utils.aoa_to_sheet(
    [gastosHeaders, ...gastosRows, ...catSummaryRows],
    { cellDates: true }
  );
  styleSheet(wsGastos, gastosHeaders, gastosRows.length, [4], [0]);
  if (catSummaryRows.length > 2) {
    const sumHeaderR = gastosSummaryStartOffset + 1;
    for (let c = 0; c < 4; c++) {
      const addr = XLSX.utils.encode_cell({ r: sumHeaderR, c });
      if (wsGastos[addr]) wsGastos[addr].s = { font: { bold: true } };
    }
    for (let i = 2; i < catSummaryRows.length; i++) {
      const addr = XLSX.utils.encode_cell({ r: gastosSummaryStartOffset + i, c: 2 });
      if (wsGastos[addr] && typeof wsGastos[addr].v === 'number') {
        wsGastos[addr].z = '"$" #,##0';
      }
    }
  }
  XLSX.utils.book_append_sheet(wb, wsGastos, 'GASTOS');

  // 18. RECOGIDAS (Detalle de cada recogida diaria por hora, lote y autor)
  const targetLotesSet = new Set(targetLotes.map((l) => l.id));
  const recogidasList = (allData.recogidasHuevo ?? [])
    .filter((r) => !r.eliminadoEn && targetLotesSet.has(r.loteId) && inDateRange(r.fecha))
    .sort((a, b) => `${b.fecha} ${b.hora}`.localeCompare(`${a.fecha} ${a.hora}`));
  const recogidasHeaders = ['Fecha', 'Hora', 'Lote', 'Cantidad', 'Autor', 'Estado'];
  const recogidasRows: unknown[][] = recogidasList.map((r) => [
    toExcelDate(r.fecha),
    r.hora,
    loteNameById.get(r.loteId) ?? r.loteId,
    r.cantidad,
    r.autor,
    r.porVerificar
      ? 'Por verificar'
      : r.verificadoNota
      ? `Confirmada (${r.verificadoNota})`
      : r.esMigrada
      ? 'Migrada'
      : 'Normal',
  ]);
  const wsRecogidas = XLSX.utils.aoa_to_sheet([recogidasHeaders, ...recogidasRows], {
    cellDates: true,
  });
  styleSheet(wsRecogidas, recogidasHeaders, recogidasRows.length, [], [0]);
  XLSX.utils.book_append_sheet(wb, wsRecogidas, 'RECOGIDAS');

  // 19. ALERTAS (Alertas productivas y sanitarias por caída de postura, consumo o mortalidad)
  const TIPO_ALERTA_LABELS: Record<string, string> = {
    caida_postura: 'Caída brusca de postura',
    bajo_guia: 'Postura por debajo de guía',
    consumo_alimento: 'Caída en consumo de alimento',
    mortalidad_alta: 'Mortalidad diaria alta',
  };
  const alertasList = (allData.alertasProductivas ?? [])
    .filter((a) => !a.eliminadoEn && targetLotesSet.has(a.loteId) && inDateRange(a.fecha))
    .sort((a, b) => b.fecha.localeCompare(a.fecha));
  const alertasHeaders = [
    'Fecha',
    'Lote',
    'Tipo',
    'Valor',
    'Esperado',
    'Caída',
    'Estado',
    'Acción tomada',
  ];
  const alertasRows: unknown[][] = alertasList.map((a) => [
    toExcelDate(a.fecha),
    loteNameById.get(a.loteId) ?? a.loteId,
    `${TIPO_ALERTA_LABELS[a.tipo] ?? a.tipo} (${a.nivel.toUpperCase()})`,
    Number(a.valorActual.toFixed(2)),
    a.valorEsperado !== null ? Number(a.valorEsperado.toFixed(2)) : null,
    a.caidaPuntos !== null
      ? Number(a.caidaPuntos.toFixed(2))
      : a.desviacionPct !== null && a.desviacionPct !== undefined
      ? Number(a.desviacionPct.toFixed(1))
      : null,
    a.estado === 'atendida' ? 'Atendida' : 'Activa',
    [a.accionTomada, a.accionResponsable, a.accionFecha].filter(Boolean).join(' · '),
  ]);
  const wsAlertas = XLSX.utils.aoa_to_sheet([alertasHeaders, ...alertasRows], { cellDates: true });
  styleSheet(wsAlertas, alertasHeaders, alertasRows.length, [], [0]);
  XLSX.utils.book_append_sheet(wb, wsAlertas, 'ALERTAS');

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

function stableExcelSlug(raw: string): string {
  return (
    raw
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 40) || 'item'
  );
}

function deterministicExcelId(prefix: string, ...parts: Array<string | number>): string {
  const joined = parts.map((p) => String(p ?? '').trim()).join('|');
  let hash = 2166136261;
  for (let i = 0; i < joined.length; i++) {
    hash ^= joined.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const hex = (hash >>> 0).toString(16).padStart(8, '0');
  const slug = stableExcelSlug(parts[0] ? String(parts[0]) : prefix);
  return `xl-${prefix}-${slug}-${hex}`.slice(0, 120);
}

function parseExcelDateCell(val: unknown): string | null {
  if (val instanceof Date && !Number.isNaN(val.getTime())) {
    const y = val.getFullYear();
    const m = String(val.getMonth() + 1).padStart(2, '0');
    const d = String(val.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }
  if (typeof val === 'number' && val > 20000 && val < 80000) {
    const utc = Math.round((val - 25569) * 86400 * 1000);
    const dt = new Date(utc);
    if (!Number.isNaN(dt.getTime())) {
      return dt.toISOString().slice(0, 10);
    }
  }
  if (typeof val === 'string') {
    const s = val.trim();
    const dmy = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
    if (dmy) {
      return `${dmy[3]}-${dmy[2].padStart(2, '0')}-${dmy[1].padStart(2, '0')}`;
    }
    if (/^\d{4}-\d{2}-\d{2}/.test(s)) return s.slice(0, 10);
  }
  return null;
}

function numCell(v: unknown, fallback = 0): number {
  if (typeof v === 'number') return Number.isFinite(v) ? v : fallback;
  if (typeof v === 'string') {
    const cleaned = v.replace(/[$\s]/g, '').replace(/,/g, '');
    const n = Number(cleaned);
    return Number.isFinite(n) ? n : fallback;
  }
  return fallback;
}

function strCell(v: unknown): string {
  if (v === undefined || v === null) return '';
  return String(v).trim();
}

function parseCalidadFromExcelLabel(labelRaw: string): SalidaHuevo['tipo'] {
  const s = labelRaw
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
  if (s === 'aaaa') return 'AAAA';
  if (s === 'aaa') return 'AAA';
  if (s === 'aa') return 'AA';
  if (s === 'a') return 'A';
  if (s === 'b') return 'B';
  if (s === 'c') return 'C';
  if (s === 'congolo') return 'Congolo';
  if (s.includes('revoltura') && s.includes('grande')) return 'revolturaGrande';
  if (s.includes('revoltura') && s.includes('mediana')) return 'revolturaMediana';
  if (s.includes('revoltura') && (s.includes('pequena') || s.includes('peq'))) return 'revolturaPequena';
  if (s.includes('color')) return 'problemaColor';
  if (s.includes('cascara')) return 'problemaCascara';
  if (s.includes('vencido')) return 'vencido';
  if (s.includes('roto')) return 'roto';
  if (s.includes('sin clasificar')) return 'Sin clasificar';
  return 'A';
}

export interface FullExcelBackupContext {
  farmId: string;
  dispositivoId: string;
  autor: string;
  cloudCollections?: Partial<Record<string, Array<Record<string, unknown> & { id: string }>>>;
  categoriasGastoConfig?: CategoriaGastoConfig[];
  huevosPorPanal?: number;
}

export function parseFullExcelBackupFromWorkbook(
  wb: XLSX.WorkBook,
  fileName: string,
  ctx: FullExcelBackupContext
): {
  sourceType: 'excel';
  fileName: string;
  exportedAt: null;
  sourceFarmId: string;
  collections: Partial<Record<string, Array<Record<string, unknown> & { id: string }>>>;
  totalRecords: number;
  warnings: string[];
} {
  const nowIso = new Date().toISOString();
  const hpp = ctx.huevosPorPanal || 30;
  const cloud = ctx.cloudCollections ?? {};
  const warnings: string[] = [];

  const mkMeta = (id: string, extra?: Partial<{ creadoEn: string; actualizadoEn: string; autor: string }>) => ({
    id,
    granjaId: ctx.farmId,
    dispositivoId: ctx.dispositivoId || 'excel-import',
    creadoEn: extra?.creadoEn || nowIso,
    actualizadoEn: extra?.actualizadoEn || `${Date.now()}-0001-${ctx.dispositivoId || 'excel'}`,
    eliminadoEn: null,
    autor: extra?.autor || ctx.autor || 'Administrador',
  });

  // 1. Lotes ('Iniciar')
  const cloudLotes = cloud.lotes ?? [];
  const cloudLoteByNum = new Map<string, Record<string, unknown> & { id: string }>();
  for (const l of cloudLotes) {
    if (l.eliminadoEn) continue;
    const key = strCell(l.numeroLote).toLowerCase();
    if (key) cloudLoteByNum.set(key, l);
  }

  const parsedLotes: Array<Record<string, unknown> & { id: string }> = [];
  const loteIdByNum = new Map<string, string>();
  for (const [k, v] of cloudLoteByNum.entries()) {
    loteIdByNum.set(k, v.id);
  }

  const wsIniciar = wb.Sheets['Iniciar'];
  if (wsIniciar) {
    const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(wsIniciar);
    for (const r of rows) {
      const numeroLote = strCell(r['Número de lote']);
      const fechaNac = parseExcelDateCell(r['Fecha nacimiento']);
      if (!numeroLote || !fechaNac) continue;
      const key = numeroLote.toLowerCase();
      const existing = cloudLoteByNum.get(key);
      const id = existing?.id || deterministicExcelId('lote', key, fechaNac);
      loteIdByNum.set(key, id);

      const presRaw = strCell(r['Presentación alimento']).toLowerCase();
      const presentacionAlimento = presRaw.includes('50')
        ? 'bulto_50'
        : presRaw.includes('kilo') || presRaw === 'kg'
        ? 'kilos'
        : 'bulto_40';
      const altRaw = strCell(r['Altitud']);
      const altitud =
        altRaw === '0-1.000' || altRaw === '>1.400' ? altRaw : '1.001-1.400';

      parsedLotes.push({
        ...(existing ?? mkMeta(id)),
        id,
        granjaId: ctx.farmId,
        razonSocial: strCell(r['Razón social']),
        numeroLote,
        lineaGenetica: strCell(r['Línea genética']) || 'Isa Brown',
        fechaNacimiento: fechaNac,
        pollitasRecibidas: Math.max(0, Math.round(numCell(r['Pollitas recibidas'], 0))),
        avesEncasetadasManual:
          r['Aves encasetadas'] !== undefined && r['Aves encasetadas'] !== ''
            ? Math.max(0, Math.round(numCell(r['Aves encasetadas'], 0)))
            : null,
        numeroGalpon: strCell(r['Galpón']),
        localizacion: strCell(r['Localización']),
        altitud,
        tipoAlojamiento: strCell(r['Alojamiento']),
        equipoComederosBebederos: strCell(r['Comederos y bebederos']),
        programaLuz: strCell(r['Programa luz']),
        marcaAlimento: strCell(r['Marca alimento']),
        presentacionAlimento,
        semanaTrasladoProduccion: Math.max(12, Math.round(numCell(r['Sem. traslado'], 18))),
        directorProduccion: strCell(r['Director producción']),
        servicioTecnico: strCell(r['Servicio técnico']),
        granjaLevante: strCell(existing?.granjaLevante),
        granjaProduccion: strCell(existing?.granjaProduccion),
        pesosHuevoConfig: existing?.pesosHuevoConfig,
      });
    }
  }

  const resolveLoteId = (loteNameRaw: string): string => {
    const key = loteNameRaw.trim().toLowerCase();
    if (key && loteIdByNum.has(key)) return loteIdByNum.get(key)!;
    if (loteIdByNum.size === 1) return Array.from(loteIdByNum.values())[0];
    return deterministicExcelId('lote', key || 'principal');
  };

  // 2. Manejos ('Manejos')
  const cloudManejos = cloud.manejosSanitarios ?? [];
  const cloudManejoByKey = new Map<string, Record<string, unknown> & { id: string }>();
  for (const m of cloudManejos) {
    if (m.eliminadoEn) continue;
    cloudManejoByKey.set(
      `${m.loteId}::${Number(m.diaVida)}::${strCell(m.descripcion).toLowerCase()}`,
      m
    );
  }
  const parsedManejos: Array<Record<string, unknown> & { id: string }> = [];
  const wsManejos = wb.Sheets['Manejos'];
  if (wsManejos) {
    const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(wsManejos);
    for (const r of rows) {
      const desc = strCell(r['Descripción']);
      const diaVida = Math.round(numCell(r['Día vida'], 0));
      if (!desc || diaVida <= 0) continue;
      const loteId = resolveLoteId(strCell(r['Lote']));
      const nk = `${loteId}::${diaVida}::${desc.toLowerCase()}`;
      const existing = cloudManejoByKey.get(nk);
      const id = existing?.id || deterministicExcelId('man', loteId, diaVida, desc);
      const viaRaw = strCell(r['Vía']).toLowerCase();
      const via =
        viaRaw === 'ocular' || viaRaw === 'pico' || viaRaw === 'inyectada' || viaRaw === 'spray'
          ? viaRaw
          : 'agua';
      parsedManejos.push({
        ...(existing ?? mkMeta(id)),
        id,
        granjaId: ctx.farmId,
        loteId,
        diaVida,
        fechaEjecutada: parseExcelDateCell(r['Fecha ejecutada']),
        descripcion: desc,
        via,
        dosisPedir: strCell(r['Dosis']),
        proveedorEjecutante: strCell(r['Proveedor / Ejecutante']),
        identificacionProducto: strCell(r['Producto (Marca/Lote)']),
        jornales: numCell(r['Jornales'], 0),
        costoLote: numCell(r['Costo COP'], 0),
        observaciones: strCell(r['Observaciones']),
      });
    }
  }

  // 3. Levante ('Levante')
  const cloudLevByKey = new Map<string, Record<string, unknown> & { id: string }>();
  for (const r of cloud.registrosLevante ?? []) {
    if (!r.eliminadoEn) cloudLevByKey.set(`${r.loteId}::${r.fecha}`, r);
  }
  const parsedLev: Array<Record<string, unknown> & { id: string }> = [];
  const wsLev = wb.Sheets['Levante'];
  if (wsLev) {
    const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(wsLev);
    for (const r of rows) {
      const fecha = parseExcelDateCell(r['Fecha']);
      if (!fecha) continue;
      const loteId = resolveLoteId(strCell(r['Lote']));
      const existing = cloudLevByKey.get(`${loteId}::${fecha}`);
      const id = existing?.id || deterministicExcelId('lev', loteId, fecha);
      parsedLev.push({
        ...(existing ?? mkMeta(id)),
        id,
        granjaId: ctx.farmId,
        loteId,
        fecha,
        mortalidad: Math.max(0, Math.round(numCell(r['Mortalidad'], 0))),
        seleccion: Math.max(0, Math.round(numCell(r['Selección'], 0))),
        avesVendidasTrasladadas: Math.max(0, Math.round(numCell(r['Vend/Trasl'], 0))),
        litrosAgua: Math.max(0, numCell(r['Agua (L)'], 0)),
        documentoEntradaAlimento: strCell(r['Doc. alimento']),
        valorPorBulto: Math.max(0, numCell(r['Valor bulto COP'], 0)),
        bultosEntran: Math.max(0, numCell(r['Bultos entran'], 0)),
        consumoModo: 'kg',
        consumoCantidad: Math.max(0, numCell(r['Consumo kg'], 0)),
        bultosTrasladados: Math.max(0, numCell(r['Bultos trasl.'], 0)),
        pesoPromedioG:
          r['Peso ave g'] !== undefined && r['Peso ave g'] !== '' ? numCell(r['Peso ave g'], 0) : null,
        uniformidadPct:
          r['Uniformidad %'] !== undefined && r['Uniformidad %'] !== ''
            ? numCell(r['Uniformidad %'], 0)
            : null,
        observaciones: strCell(r['Observaciones']),
      });
    }
  }

  // 4. PROD ('PROD' -> registrosProduccion + clasificacionesHuevo)
  const cloudProdByKey = new Map<string, Record<string, unknown> & { id: string }>();
  for (const r of cloud.registrosProduccion ?? []) {
    if (!r.eliminadoEn) cloudProdByKey.set(`${r.loteId}::${r.fecha}`, r);
  }
  const cloudClasifByKey = new Map<string, Record<string, unknown> & { id: string }>();
  for (const c of cloud.clasificacionesHuevo ?? []) {
    if (!c.eliminadoEn) cloudClasifByKey.set(`${c.loteId}::${c.fecha}`, c);
  }
  const parsedProd: Array<Record<string, unknown> & { id: string }> = [];
  const parsedClasif: Array<Record<string, unknown> & { id: string }> = [];
  const wsProd = wb.Sheets['PROD'];
  if (wsProd) {
    const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(wsProd);
    for (const r of rows) {
      const fecha = parseExcelDateCell(r['Fecha']);
      if (!fecha) continue;
      const loteId = resolveLoteId(strCell(r['Lote']));

      const exProd = cloudProdByKey.get(`${loteId}::${fecha}`);
      const prodId = exProd?.id || deterministicExcelId('prod', loteId, fecha);
      parsedProd.push({
        ...(exProd ?? mkMeta(prodId)),
        id: prodId,
        granjaId: ctx.farmId,
        loteId,
        fecha,
        huevosProducidos: Math.max(0, Math.round(numCell(r['Huevos prod.'], 0))),
        mortalidad: Math.max(0, Math.round(numCell(r['Mort'], 0))),
        seleccion: Math.max(0, Math.round(numCell(r['Sel'], 0))),
        avesVendidasTrasladadas: Number(exProd?.avesVendidasTrasladadas ?? 0),
        descarteCantidad: Math.max(0, Math.round(numCell(r['Descarte'], 0))),
        descartePrecioPromedio: Number(exProd?.descartePrecioPromedio ?? 0),
        descarteComprador: strCell(exProd?.descarteComprador),
        litrosAgua: Math.max(0, numCell(r['Agua (L)'], 0)),
        documentoEntradaAlimento: strCell(exProd?.documentoEntradaAlimento),
        valorPorBulto: Number(exProd?.valorPorBulto ?? 0),
        bultosEntran: Number(exProd?.bultosEntran ?? 0),
        consumoModo: 'kg',
        consumoCantidad: Math.max(0, numCell(r['Consumo kg'], 0)),
        bultosTrasladados: Number(exProd?.bultosTrasladados ?? 0),
        observaciones: strCell(exProd?.observaciones),
      });

      const aaaa = Math.max(0, Math.round(numCell(r['AAAA'], 0)));
      const aaa = Math.max(0, Math.round(numCell(r['AAA'], 0)));
      const aa = Math.max(0, Math.round(numCell(r['AA'], 0)));
      const a = Math.max(0, Math.round(numCell(r['A'], 0)));
      const b = Math.max(0, Math.round(numCell(r['B'], 0)));
      const c = Math.max(0, Math.round(numCell(r['C'], 0)));
      const congolo = Math.max(0, Math.round(numCell(r['Congolo'], 0)));
      const revTotal = Math.max(0, Math.round(numCell(r['Revoltura'], 0)));
      const noConfTotal = Math.max(0, Math.round(numCell(r['No conforme'], 0)));

      if (aaaa + aaa + aa + a + b + c + congolo + revTotal + noConfTotal > 0) {
        const exClas = cloudClasifByKey.get(`${loteId}::${fecha}`);
        const clasId = exClas?.id || deterministicExcelId('clas', loteId, fecha);
        const exRevSum =
          Number(exClas?.revolturaGrande ?? 0) +
          Number(exClas?.revolturaMediana ?? 0) +
          Number(exClas?.revolturaPequena ?? 0);
        const exNoConfSum =
          Number(exClas?.problemaColor ?? 0) +
          Number(exClas?.problemaCascara ?? 0) +
          Number(exClas?.vencido ?? 0) +
          Number(exClas?.roto ?? 0);

        parsedClasif.push({
          ...(exClas ?? mkMeta(clasId)),
          id: clasId,
          granjaId: ctx.farmId,
          loteId,
          fecha,
          AAAA: aaaa,
          AAA: aaa,
          AA: aa,
          A: a,
          B: b,
          C: c,
          Congolo: congolo,
          revolturaGrande: exClas && exRevSum === revTotal ? Number(exClas.revolturaGrande ?? 0) : 0,
          revolturaMediana:
            exClas && exRevSum === revTotal ? Number(exClas.revolturaMediana ?? 0) : revTotal,
          revolturaPequena: exClas && exRevSum === revTotal ? Number(exClas.revolturaPequena ?? 0) : 0,
          problemaColor: exClas && exNoConfSum === noConfTotal ? Number(exClas.problemaColor ?? 0) : 0,
          problemaCascara:
            exClas && exNoConfSum === noConfTotal ? Number(exClas.problemaCascara ?? 0) : noConfTotal,
          vencido: exClas && exNoConfSum === noConfTotal ? Number(exClas.vencido ?? 0) : 0,
          roto: exClas && exNoConfSum === noConfTotal ? Number(exClas.roto ?? 0) : 0,
          observaciones: strCell(exClas?.observaciones),
        });
      }
    }
  }

  // 5. RECOGIDAS
  const cloudRecogidas = cloud.recogidasHuevo ?? [];
  const cloudRecByKey = new Map<string, Record<string, unknown> & { id: string }>();
  for (const rec of cloudRecogidas) {
    if (!rec.eliminadoEn) {
      cloudRecByKey.set(`${rec.loteId}::${rec.fecha}::${strCell(rec.hora)}::${Number(rec.cantidad)}`, rec);
    }
  }
  const parsedRecogidas: Array<Record<string, unknown> & { id: string }> = [];
  const wsRec = wb.Sheets['RECOGIDAS'];
  if (wsRec) {
    const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(wsRec);
    rows.forEach((r, idx) => {
      const fecha = parseExcelDateCell(r['Fecha']);
      const cantidad = Math.round(numCell(r['Cantidad'], 0));
      if (!fecha || cantidad <= 0) return;
      const hora = strCell(r['Hora']) || '12:00';
      const loteId = resolveLoteId(strCell(r['Lote']));
      const nk = `${loteId}::${fecha}::${hora}::${cantidad}`;
      const existing = cloudRecByKey.get(nk);
      const id = existing?.id || deterministicExcelId('rec', loteId, fecha, hora, cantidad, idx);
      parsedRecogidas.push({
        ...(existing ?? mkMeta(id, { autor: strCell(r['Autor']) || ctx.autor })),
        id,
        granjaId: ctx.farmId,
        loteId,
        fecha,
        hora,
        cantidad,
        autor: strCell(r['Autor']) || existing?.autor || ctx.autor,
      });
    });
  }

  // 6. CLIENTES (desde CARTERA + VENTAS + ABONOS)
  const cloudClientes = cloud.clientesHuevo ?? [];
  const clientByNormName = new Map<string, Record<string, unknown> & { id: string }>();
  for (const c of cloudClientes) {
    if (!c.eliminadoEn && c.nombre) {
      clientByNormName.set(strCell(c.nombre).toLowerCase(), c);
    }
  }
  const parsedClientesMap = new Map<string, Record<string, unknown> & { id: string }>();
  const ensureClient = (nombreRaw: string, telefono = ''): string => {
    const nombre = nombreRaw.trim() || 'Cliente general';
    const key = nombre.toLowerCase();
    const existing = clientByNormName.get(key) || parsedClientesMap.get(key);
    if (existing) {
      if (telefono && !existing.telefono) {
        parsedClientesMap.set(key, { ...existing, telefono });
      }
      return existing.id;
    }
    const id = deterministicExcelId('cli', key);
    const created = {
      ...mkMeta(id),
      nombre,
      telefono,
      notas: '',
    };
    parsedClientesMap.set(key, created);
    return id;
  };

  const wsCartera = wb.Sheets['CARTERA'];
  if (wsCartera) {
    const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(wsCartera);
    for (const r of rows) {
      const nom = strCell(r['Cliente']);
      if (!nom || nom.toUpperCase() === 'TOTAL') continue;
      ensureClient(nom, strCell(r['Teléfono']));
    }
  }

  // 7. VENTAS
  const cloudVentas = cloud.ventasHuevo ?? [];
  const cloudVentaByFactura = new Map<string, Record<string, unknown> & { id: string }>();
  const cloudVentaByFallback = new Map<string, Record<string, unknown> & { id: string }>();
  for (const v of cloudVentas) {
    if (v.eliminadoEn) continue;
    const fac = strCell(v.numeroFactura);
    if (fac && !fac.toUpperCase().includes('PENDIENTE')) {
      cloudVentaByFactura.set(`${fac.toLowerCase()}::${v.fecha}`, v);
    }
    cloudVentaByFallback.set(
      `${v.fecha}::${strCell(v.clienteNombre).toLowerCase()}::${Number(v.totalHuevos || 0)}`,
      v
    );
  }

  const parsedVentas: Array<Record<string, unknown> & { id: string }> = [];
  const wsVentas = wb.Sheets['VENTAS'];
  if (wsVentas) {
    const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(wsVentas);
    const grouped = new Map<string, Array<Record<string, unknown>>>();
    for (const r of rows) {
      const fecha = parseExcelDateCell(r['Fecha']);
      const cli = strCell(r['Cliente']);
      if (!fecha || !cli || strCell(r['Fecha']).toUpperCase() === 'TOTAL') continue;
      const fac = strCell(r['Factura']);
      const gKey = `${fecha}::${cli.toLowerCase()}::${fac}`;
      const arr = grouped.get(gKey) ?? [];
      arr.push(r);
      grouped.set(gKey, arr);
    }

    for (const [, groupRows] of grouped.entries()) {
      const first = groupRows[0];
      const fecha = parseExcelDateCell(first['Fecha'])!;
      const clienteNombre = strCell(first['Cliente']);
      const clienteId = ensureClient(clienteNombre);
      const numeroFactura = strCell(first['Factura']);
      const estadoStr = strCell(first['Estado']).toUpperCase();
      const anulada = estadoStr === 'ANULADA';
      const loteStr = strCell(first['Lote / Bodega']);
      const loteId =
        loteStr && !loteStr.toLowerCase().includes('bodega')
          ? resolveLoteId(loteStr)
          : undefined;
      const fechaLimitePago = parseExcelDateCell(first['Fecha límite pago']);
      const formaPagoRaw = strCell(first['Forma pago']).toLowerCase();
      const formaPago =
        formaPagoRaw === 'transferencia' || formaPagoRaw === 'credito' || formaPagoRaw === 'mixto'
          ? formaPagoRaw
          : 'efectivo';

      const items = groupRows.map((gr) => {
        const calidad = parseCalidadFromExcelLabel(strCell(gr['Calidad']));
        const cantidad = numCell(gr['Cantidad'], 0);
        const unitRaw = strCell(gr['Unidad']).toLowerCase();
        const unidad = unitRaw.includes('panal')
          ? 'bandejas_30'
          : unitRaw.includes('docena')
          ? 'docenas'
          : 'huevos';
        const cantidadHuevos =
          numCell(gr['Huevos'], 0) ||
          (unidad === 'bandejas_30'
            ? Math.round(cantidad * hpp)
            : unidad === 'docenas'
            ? Math.round(cantidad * 12)
            : Math.round(cantidad));
        const precioPorUnidadCOP = numCell(gr['Precio COP'], 0);
        const subtotalCOP = Math.round(cantidad * precioPorUnidadCOP);
        return {
          calidad,
          cantidad,
          unidad,
          cantidadHuevos,
          precioPorUnidadCOP,
          subtotalCOP,
        };
      });

      const totalHuevos = items.reduce((acc, it) => acc + it.cantidadHuevos, 0);
      const subtotalVentaCOP = items.reduce((acc, it) => acc + it.subtotalCOP, 0);
      const descuentoCOP = numCell(first['Descuento COP'], 0);
      const totalCobrarCOP = Math.max(0, subtotalVentaCOP - descuentoCOP);
      const pagadoCol = numCell(first['Pagado COP'], 0);
      const saldoCol = numCell(first['Saldo COP'], 0);
      const valorPagadoInicialCOP =
        formaPago === 'credito'
          ? 0
          : Math.min(totalCobrarCOP, Math.max(0, totalCobrarCOP - saldoCol || pagadoCol));

      const exFac = numeroFactura
        ? cloudVentaByFactura.get(`${numeroFactura.toLowerCase()}::${fecha}`)
        : undefined;
      const exFb = cloudVentaByFallback.get(
        `${fecha}::${clienteNombre.toLowerCase()}::${totalHuevos}`
      );
      const existing = exFac || exFb;
      const id =
        existing?.id ||
        deterministicExcelId('ven', fecha, clienteNombre, numeroFactura || String(totalHuevos));

      parsedVentas.push({
        ...(existing ?? mkMeta(id)),
        id,
        granjaId: ctx.farmId,
        ...(loteId ? { loteId } : {}),
        fecha,
        clienteId,
        clienteNombre,
        numeroFactura: numeroFactura || String(existing?.numeroFactura || 'PENDIENTE'),
        serieDispositivo: strCell(existing?.serieDispositivo),
        numeroPendiente: !numeroFactura || numeroFactura.toUpperCase().includes('PENDIENTE'),
        items,
        totalHuevos,
        subtotalVentaCOP,
        descuentoCOP,
        totalCobrarCOP,
        formaPago,
        valorPagadoInicialCOP: Number(existing?.valorPagadoInicialCOP ?? valorPagadoInicialCOP),
        fechaLimitePago,
        fechaCancelacion: estadoStr === 'PAGADA' ? fecha : null,
        estado: anulada ? 'anulada' : estadoStr === 'PAGADA' ? 'pagada' : 'pendiente',
        valorPendiente: false,
        notas: strCell(first['Notas']),
        asignacionesLote: Array.isArray(existing?.asignacionesLote) ? existing.asignacionesLote : [],
      });
    }
  }

  // 8. ABONOS
  const parsedAbonos: Array<Record<string, unknown> & { id: string }> = [];
  const cloudAbonoByKey = new Map<string, Record<string, unknown> & { id: string }>();
  for (const a of cloud.cobrosAbono ?? []) {
    if (!a.eliminadoEn) {
      const rec = strCell(a.numeroRecibo);
      if (rec) cloudAbonoByKey.set(`${rec.toLowerCase()}::${a.fecha}::${Number(a.montoCOP)}`, a);
    }
  }
  const ventaIdByFac = new Map<string, string>();
  for (const v of [...cloudVentas, ...parsedVentas]) {
    if (v.numeroFactura) ventaIdByFac.set(strCell(v.numeroFactura).toLowerCase(), v.id);
  }
  const wsAbonos = wb.Sheets['ABONOS'];
  if (wsAbonos) {
    const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(wsAbonos);
    rows.forEach((r, idx) => {
      const fecha = parseExcelDateCell(r['Fecha abono']);
      const montoCOP = numCell(r['Valor COP'], 0);
      if (!fecha || montoCOP <= 0 || strCell(r['Recibo N°']).toUpperCase() === 'TOTAL') return;
      const numeroRecibo = strCell(r['Recibo N°']);
      const fac = strCell(r['Factura N°']);
      const clienteNombre = strCell(r['Cliente']);
      const clienteId = ensureClient(clienteNombre);
      const ventaId = (fac && ventaIdByFac.get(fac.toLowerCase())) || deterministicExcelId('ven-ref', fac || clienteNombre, fecha);
      const existing = numeroRecibo
        ? cloudAbonoByKey.get(`${numeroRecibo.toLowerCase()}::${fecha}::${montoCOP}`)
        : undefined;
      const id = existing?.id || deterministicExcelId('abo', numeroRecibo || clienteNombre, fecha, montoCOP, idx);
      parsedAbonos.push({
        ...(existing ?? mkMeta(id)),
        id,
        granjaId: ctx.farmId,
        ventaId: existing?.ventaId || ventaId,
        clienteId,
        numeroRecibo: numeroRecibo || 'PENDIENTE',
        serieDispositivo: strCell(existing?.serieDispositivo),
        numeroPendiente: !numeroRecibo || numeroRecibo.toUpperCase().includes('PENDIENTE'),
        fecha,
        montoCOP,
        formaPago: strCell(r['Forma pago']).toLowerCase() === 'transferencia' ? 'transferencia' : 'efectivo',
        notas: strCell(r['Notas']),
      });
    });
  }

  // 9. PRECIOS
  const parsedPrecios: Array<Record<string, unknown> & { id: string }> = [];
  const cloudPrecioByKey = new Map<string, Record<string, unknown> & { id: string }>();
  for (const p of cloud.preciosCalidad ?? []) {
    if (!p.eliminadoEn) cloudPrecioByKey.set(`${p.calidad}::${p.fechaVigencia}`, p);
  }
  const wsPrecios = wb.Sheets['PRECIOS'];
  if (wsPrecios) {
    const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(wsPrecios);
    for (const r of rows) {
      const estado = strCell(r['Estado']).toLowerCase();
      if (estado === 'vigente hoy') continue;
      const fechaVigencia = parseExcelDateCell(r['Fecha vigencia']);
      if (!fechaVigencia) continue;
      const calidad = parseCalidadFromExcelLabel(strCell(r['Calidad']));
      const precioPorHuevoCOP = numCell(r['Precio huevo COP'], 0);
      if (precioPorHuevoCOP <= 0) continue;
      const existing = cloudPrecioByKey.get(`${calidad}::${fechaVigencia}`);
      const id = existing?.id || deterministicExcelId('pre', calidad, fechaVigencia);
      parsedPrecios.push({
        ...(existing ?? mkMeta(id)),
        id,
        granjaId: ctx.farmId,
        calidad,
        precioPorHuevoCOP,
        precioBandejaCOP: Math.round(precioPorHuevoCOP * hpp),
        precioDocenaCOP: Math.round(precioPorHuevoCOP * 12),
        precioAnteriorPorHuevoCOP:
          r['Precio anterior huevo COP'] !== undefined && r['Precio anterior huevo COP'] !== ''
            ? numCell(r['Precio anterior huevo COP'], 0)
            : null,
        fechaVigencia,
        origen: existing?.origen || 'manual',
        notas: strCell(r['Notas y quién cambió']),
      });
    }
  }

  // 10. CIERRES
  const parsedCierres: Array<Record<string, unknown> & { id: string }> = [];
  const cloudCierreByFecha = new Map<string, Record<string, unknown> & { id: string }>();
  for (const c of cloud.cierresDia ?? []) {
    if (!c.eliminadoEn) cloudCierreByFecha.set(strCell(c.fecha), c);
  }
  const wsCierres = wb.Sheets['CIERRES'];
  if (wsCierres) {
    const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(wsCierres);
    for (const r of rows) {
      const fecha = parseExcelDateCell(r['Fecha']);
      if (!fecha) continue;
      const confirmado = strCell(r['Estado cierre']).toLowerCase() === 'confirmado';
      const existing = cloudCierreByFecha.get(fecha);
      if (!confirmado && !existing) continue;
      const id = existing?.id || deterministicExcelId('cie', fecha);
      parsedCierres.push({
        ...(existing ?? mkMeta(id)),
        id,
        granjaId: ctx.farmId,
        fecha,
        confirmado,
        sinVentas: strCell(r['Actividad ventas']).toLowerCase().includes('sin ventas'),
        saldoInicialHuevos: Math.round(numCell(r['Saldo inicial (h.)'], 0)),
        entraHoyHuevos: Math.round(numCell(r['Entra (h.)'], 0)),
        vendidoHoyHuevos: Math.round(numCell(r['Vendido (h.)'], 0)),
        otrasSalidasHoyHuevos: Math.round(numCell(r['Otras salidas (h.)'], 0)),
        ajustesHoyHuevos: Math.round(numCell(r['Ajustes (h.)'], 0)),
        saldoFinalHuevos: Math.round(numCell(r['Saldo final (h.)'], 0)),
        vendidoCOP: Math.round(numCell(r['Vendido COP'], 0)),
        ingresadoCOP: Math.round(numCell(r['Ingresado COP'], 0)),
        porCobrarCOP: Math.round(numCell(r['Por cobrar COP'], 0)),
        saldoFinalPorCalidad: existing?.saldoFinalPorCalidad ?? {},
        saldoConcentradoPorProducto: existing?.saldoConcentradoPorProducto ?? {},
        notas: strCell(r['Notas']),
      });
    }
  }

  // 11. INVENTARIOS
  const parsedInv: Array<Record<string, unknown> & { id: string }> = [];
  const wsInv = wb.Sheets['INVENTARIOS'];
  if (wsInv) {
    const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(wsInv);
    rows.forEach((r, idx) => {
      const fecha = parseExcelDateCell(r['Fecha']);
      if (!fecha) return;
      const loteId = resolveLoteId(strCell(r['Lote']));
      const categoria = strCell(r['Categoría']) || 'alimento_sacos';
      const tipoRaw = strCell(r['Movimiento']);
      const tipoMovimiento =
        tipoRaw === 'otros_ingresos' || tipoRaw === 'salida' ? tipoRaw : 'entrada';
      const cantidad = numCell(r['Cantidad'], 0);
      const id = deterministicExcelId('inv', loteId, fecha, categoria, tipoMovimiento, cantidad, idx);
      parsedInv.push({
        ...mkMeta(id),
        loteId,
        fecha,
        categoria,
        tipoMovimiento,
        cantidad,
        numeroDocumento: strCell(r['Documento']),
        valorVentaSacosCOP: numCell(r['Venta sacos COP'], 0),
        observaciones: strCell(r['Observaciones']),
      });
    });
  }

  // 12. GASTOS
  const parsedGastos: Array<Record<string, unknown> & { id: string }> = [];
  const cloudGastoByKey = new Map<string, Record<string, unknown> & { id: string }>();
  for (const g of cloud.gastosGenerales ?? []) {
    if (!g.eliminadoEn) {
      cloudGastoByKey.set(`${g.fecha}::${strCell(g.descripcion).toLowerCase()}::${Number(g.valorCOP)}`, g);
    }
  }
  const catByNombre = new Map<string, string>();
  for (const cat of ctx.categoriasGastoConfig ?? []) {
    catByNombre.set(cat.nombre.toLowerCase(), cat.id);
  }
  const wsGastos = wb.Sheets['GASTOS'];
  if (wsGastos) {
    const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(wsGastos);
    rows.forEach((r, idx) => {
      const fechaRaw = strCell(r['Fecha']).toUpperCase();
      if (fechaRaw.startsWith('TOTAL') || fechaRaw.startsWith('RESUMEN')) return;
      const fecha = parseExcelDateCell(r['Fecha']);
      const valorCOP = numCell(r['Valor COP'], 0);
      if (!fecha || valorCOP <= 0) return;
      const catNombre = strCell(r['Categoría']);
      const descripcion = strCell(r['Descripción']) || catNombre || 'Gasto importado';
      const existing = cloudGastoByKey.get(`${fecha}::${descripcion.toLowerCase()}::${valorCOP}`);
      const id = existing?.id || deterministicExcelId('gas', fecha, descripcion, valorCOP, idx);
      parsedGastos.push({
        ...(existing ?? mkMeta(id)),
        id,
        granjaId: ctx.farmId,
        fecha,
        categoriaId: existing?.categoriaId || catByNombre.get(catNombre.toLowerCase()) || 'otro',
        nombrePersonalizado: strCell(r['Personalizado']) || undefined,
        descripcion,
        valorCOP,
        proveedor: strCell(r['Proveedor']),
        formaPago: strCell(r['Forma pago']) || 'efectivo',
        loteIds: existing?.loteIds ?? ['GRANJA'],
        revisadoPorAdmin: strCell(r['Revisado Admin']).toLowerCase() === 'sí' || strCell(r['Revisado Admin']).toLowerCase() === 'si',
      });
    });
  }

  // 13. CONCENTRADO + COMPRAS
  const parsedProdConc: Array<Record<string, unknown> & { id: string }> = [];
  const parsedMovConc: Array<Record<string, unknown> & { id: string }> = [];
  const prodConcByName = new Map<string, string>();
  for (const p of cloud.productosConcentrado ?? []) {
    if (!p.eliminadoEn && p.nombre) {
      prodConcByName.set(strCell(p.nombre).toLowerCase(), p.id);
    }
  }
  const wsConc = wb.Sheets['CONCENTRADO'];
  if (wsConc) {
    const aoa = XLSX.utils.sheet_to_json<unknown[]>(wsConc, { header: 1 });
    let idx = 1;
    while (idx < aoa.length && Array.isArray(aoa[idx]) && aoa[idx].length > 0 && strCell(aoa[idx][0])) {
      const row = aoa[idx];
      const nombre = strCell(row[0]);
      const faseRaw = strCell(row[1]).toLowerCase();
      const fase = faseRaw.includes('inici')
        ? 'iniciacion'
        : faseRaw.includes('pre')
        ? 'prepostura'
        : faseRaw.includes('fase 2') || faseRaw.includes('postura 2')
        ? 'postura_2'
        : faseRaw.includes('postura')
        ? 'postura_1'
        : 'levante';
      const key = nombre.toLowerCase();
      const id = prodConcByName.get(key) || deterministicExcelId('pconc', key);
      prodConcByName.set(key, id);
      parsedProdConc.push({
        ...mkMeta(id),
        nombre,
        fase,
        marca: strCell(row[2]),
        kgPorBulto: Math.max(1, numCell(row[3], 40)),
        stockMinimoBultos: 0,
        activo: true,
      });
      idx += 1;
    }
  }

  const wsCompras = wb.Sheets['COMPRAS'];
  if (wsCompras) {
    const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(wsCompras);
    rows.forEach((r, idx) => {
      if (strCell(r['Fecha']).toUpperCase() === 'TOTAL') return;
      const fecha = parseExcelDateCell(r['Fecha']);
      if (!fecha) return;
      const prodLabel = strCell(r['Producto']).replace(/\s*\([^)]*\)\s*$/, '').trim();
      const productoId =
        prodConcByName.get(prodLabel.toLowerCase()) || deterministicExcelId('pconc', prodLabel || 'conc');
      const bultos = numCell(r['Bultos recibidos'], 0);
      const kg = numCell(r['Kilos'], bultos * 40);
      const precioBulto = numCell(r['Precio/bulto COP'], 0);
      const totalCOP = numCell(r['Total COP'], Math.round(bultos * precioBulto));
      const id = deterministicExcelId('mconc', fecha, prodLabel, strCell(r['Factura / Remisión']), bultos, idx);
      parsedMovConc.push({
        ...mkMeta(id),
        fecha,
        productoId,
        tipo: 'entrada',
        cantidadBultos: bultos,
        cantidadKg: kg,
        proveedor: strCell(r['Proveedor']),
        numeroFactura: strCell(r['Factura / Remisión']),
        precioPorBultoCOP: precioBulto,
        totalCOP,
        formaPago: strCell(r['Forma pago']) || 'efectivo',
        precioPendiente: strCell(r['Estado']).toLowerCase().includes('pendiente'),
        notas: strCell(r['Notas']),
      });
    });
  }

  const collections: Partial<Record<string, Array<Record<string, unknown> & { id: string }>>> = {};
  const putIfNonEmpty = (key: string, arr: Array<Record<string, unknown> & { id: string }>) => {
    if (arr.length > 0) collections[key] = arr;
  };

  putIfNonEmpty('lotes', parsedLotes);
  putIfNonEmpty('manejosSanitarios', parsedManejos);
  putIfNonEmpty('registrosLevante', parsedLev);
  putIfNonEmpty('registrosProduccion', parsedProd);
  putIfNonEmpty('clasificacionesHuevo', parsedClasif);
  putIfNonEmpty('recogidasHuevo', parsedRecogidas);
  putIfNonEmpty('clientesHuevo', Array.from(parsedClientesMap.values()));
  putIfNonEmpty('ventasHuevo', parsedVentas);
  putIfNonEmpty('cobrosAbono', parsedAbonos);
  putIfNonEmpty('preciosCalidad', parsedPrecios);
  putIfNonEmpty('cierresDia', parsedCierres);
  putIfNonEmpty('movimientosInventario', parsedInv);
  putIfNonEmpty('gastosGenerales', parsedGastos);
  putIfNonEmpty('productosConcentrado', parsedProdConc);
  putIfNonEmpty('movimientosConcentrado', parsedMovConc);

  const totalRecords = Object.values(collections).reduce((acc, arr) => acc + (arr?.length ?? 0), 0);
  if (totalRecords === 0) {
    warnings.push('No se encontraron filas reconocibles en las hojas del Excel seleccionado.');
  }

  return {
    sourceType: 'excel',
    fileName,
    exportedAt: null,
    sourceFarmId: ctx.farmId,
    collections,
    totalRecords,
    warnings,
  };
}

export async function parseFullExcelBackup(
  file: File,
  ctx: FullExcelBackupContext
): Promise<ReturnType<typeof parseFullExcelBackupFromWorkbook>> {
  const buf = await file.arrayBuffer();
  const wb = XLSX.read(buf, { type: 'array', cellDates: true });
  return parseFullExcelBackupFromWorkbook(wb, file.name, ctx);
}

