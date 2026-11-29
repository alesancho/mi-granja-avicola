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
