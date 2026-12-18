import { describe, expect, it } from 'vitest';
import {
  AlertaProductiva,
  CierreDiaBodega,
  CierreRecogidaLote,
  DEFAULT_ALERTAS_CONFIG,
  DEFAULT_CATEGORIAS_GASTO,
  DEFAULT_COSTOS_PARAMETROS,
  DEFAULT_EGG_WEIGHTS,
  DEFAULT_INVENTARIO_CONFIG,
  FarmMember,
  GastoGeneral,
  GastoRecurrente,
  HistorialCambio,
  Lote,
  ManejoSanitario,
  MovimientoConcentrado,
  MovimientoInventario,
  PedidoHuevo,
  ProductoConcentrado,
  RecogidaHuevo,
  RegistroAlimentoDia,
  RegistroDiarioLevante,
  RegistroDiarioProduccion,
  ClasificacionHuevoDiaria,
  ClienteHuevo,
  CobroAbono,
  CostoLevanteSemana,
  OtraSalidaHuevo,
  PrecioCalidadHuevo,
  SyncOutboxItem,
  UserProfile,
  VentaHuevo,
} from '../types/farm';
import {
  applyIdsDeletionToArray,
  assertAdminDeletionPermission,
  buildCierreWhatsAppText,
  buildHistorialCambioDraft,
  buildLotReviewSummaries,
  buildMigratedConcentradoData,
  buildPreciosPorUnidades,
  buildResumenSemanaDocsForLote,
  calcularLineaVenta,
  calcularTotalesVenta,
  canUpdateNumeroInicialFacturacion,
  canUserEditDeleteRecogida,
  checkCleanupVersionSync,
  chunkIntoBatches,
  clasificacionPanalesSueltosDraftToEggCounts,
  clasificacionRecordToPanalesSueltosDraft,
  cleanNombrePersona,
  coalesceOutboxMutations,
  computeAmortizacionAvesSemana,
  computeBodegaEstado,
  computeBodegaParaManana,
  computeCarteraPorCliente,
  computeCierresEstado,
  computeClasificacionAvance,
  computeClasificacionDia,
  computeConcentradoEstado,
  computeCostosLevante,
  computeCostosProduccion,
  computeFarmWeightedAvgCostCOP,
  computeGastosAsignadosALotePorSemana,
  computeGastosGeneralesEstado,
  computeLoteAnalytics,
  computeMigrationParitySnapshot,
  computeRepartoGastoPorLote,
  computeResumenDinero,
  computeSaldoHuevosPorCalidad,
  computeSaldosDesdeUltimoCierre,
  computeVentasEstado,
  convertirPrecioEntreUnidades,
  convertirUnidadAHuevos,
  countActiveAdmins,
  decomposeRecogidaEnPanalesYSueltos,
  detectFacturacionConflicts,
  detectaPalabraConcentrado,
  emptyClasificacionPanalesSueltosDraft,
  evaluateAlertasProductivasForLote,
  evaluateCloudQuotaStatus,
  evaluateSeguimientoAlerta3Dias,
  filterHistorialCambiosForRole,
  formatConsecutiveCode,
  formatRegistroAutoria,
  formatRemoteChangeNotice,
  getHistorialRetentionCutoffISO,
  getNextFacturaNumber,
  getNextFechaRecurrente,
  getNextReciboNumber,
  getPrecioPorUnidadDesdeVigente,
  getPreciosProgramadosFuturos,
  getPrecioVigentePorCalidad,
  isDiaRecogidaCerrado,
  isHistorialCambioVigente,
  isPendienteNumero,
  mergeSyncCollection,
  normalizeRecogidaPanalesSueltos,
  parseNonNegativeIntInput,
  PENDIENTE_NUMERO_LABEL,
  planMigrationBatches,
  resolveDeviceSeriesLetter,
  summarizeDeletionExampleData,
  summarizeDeletionForDay,
  summarizeDeletionForLots,
  summarizeDeletionForRange,
  summarizeFactoryReset,
  validateFarmMemberChange,
  validateNuevoAbono,
  validateRecogidaVsAvesVivas,
  validateSalidaConcentrado,
  verifyBodegaMigrationParity,
} from './calculations';
import { decomposePanalesYHuevos, formatHora12CO, formatPanalesYHuevos } from './formatters';

const baseMeta = (id: string, dispositivoId = 'dev-a', hlc = '0000000001000-0001-dev-a') => ({
  id,
  granjaId: 'ECOHUEV1',
  dispositivoId,
  creadoEn: '2025-04-15T08:00:00.000Z',
  actualizadoEn: hlc,
  eliminadoEn: null,
  autor: 'Alejandro Sánchez (Administrador)',
});

const loteTest: Lote = {
  ...baseMeta('lote-1'),
  razonSocial: 'Granja Eco Huevos',
  lineaGenetica: 'Isa Brown',
  numeroLote: 'Lote 3',
  fechaNacimiento: '2025-04-15',
  pollitasRecibidas: 1000,
  avesEncasetadasManual: null,
  directorProduccion: 'Alejandro Sánchez',
  granjaLevante: 'Levante',
  granjaProduccion: 'Producción',
  localizacion: 'Quimbaya',
  altitud: '1.001-1.400',
  numeroGalpon: '1',
  tipoAlojamiento: 'Piso de tierra',
  programaLuz: 'Natural',
  equipoComederosBebederos: 'Plato manual',
  marcaAlimento: 'Italcol',
  presentacionAlimento: 'bulto_40',
  semanaTrasladoProduccion: 18,
  servicioTecnico: 'Viviana Rocío Rojas',
  pesosHuevoConfig: { ...DEFAULT_EGG_WEIGHTS },
};

describe('Motor de cálculos de Ecohuevos', () => {
  it('calcula saldo de aves y g/ave/día correctamente en levante', () => {
    const levante: RegistroDiarioLevante[] = [
      {
        ...baseMeta('lev-1'),
        loteId: 'lote-1',
        fecha: '2025-04-15',
        mortalidad: 5,
        seleccion: 5,
        avesVendidasTrasladadas: 0,
        litrosAgua: 40,
        documentoEntradaAlimento: 'REM-1',
        valorPorBulto: 80000,
        bultosEntran: 10,
        consumoModo: 'kg',
        consumoCantidad: 19.8,
        bultosTrasladados: 0,
        pesoPromedioG: 66,
        uniformidadPct: 85,
        observaciones: '',
      },
    ];

    const res = computeLoteAnalytics(loteTest, levante, [], [], []);
    expect(res.levanteDias[0].saldoAvesFin).toBe(990);
    // g/ave/día = 19.8 * 1000 / 990 = 20 g
    expect(res.levanteDias[0].gAveDia).toBeCloseTo(20, 4);
    expect(res.avesEncasetadas).toBe(990);
  });

  it('calcula % producción, HAA y evita división por cero', () => {
    const prod: RegistroDiarioProduccion[] = [
      {
        ...baseMeta('p-1'),
        loteId: 'lote-1',
        fecha: '2025-08-19', // día 127 = semana 19
        mortalidad: 10,
        seleccion: 0,
        avesVendidasTrasladadas: 0,
        litrosAgua: 180,
        documentoEntradaAlimento: '',
        valorPorBulto: 80000,
        bultosEntran: 10,
        consumoModo: 'kg',
        consumoCantidad: 89.1,
        bultosTrasladados: 0,
        huevosProducidos: 495,
        descarteCantidad: 0,
        descartePrecioPromedio: 0,
        descarteComprador: '',
        observaciones: '',
      },
      {
        ...baseMeta('p-2'),
        loteId: 'lote-1',
        fecha: '2025-08-20',
        mortalidad: 0,
        seleccion: 0,
        avesVendidasTrasladadas: 0,
        litrosAgua: 180,
        documentoEntradaAlimento: '',
        valorPorBulto: 80000,
        bultosEntran: 0,
        consumoModo: 'kg',
        consumoCantidad: 99,
        bultosTrasladados: 0,
        huevosProducidos: 594,
        descarteCantidad: 0,
        descartePrecioPromedio: 0,
        descarteComprador: '',
        observaciones: '',
      },
    ];

    const res = computeLoteAnalytics(loteTest, [], prod, [], []);
    // Saldo día 1 = 1000 - 10 = 990 -> % prod = 495/990*100 = 50 %
    expect(res.produccionDias[0].pctProduccionDiaria).toBeCloseTo(50, 4);
    // HAA = (495 + 594) / 1000 = 1.089
    expect(res.produccionSemanas[0].haa).toBeCloseTo(1.089, 4);
    // Ponderado semanal = (495 + 594) / (990 + 990) * 100 = 55 %
    expect(res.produccionSemanas[0].pctProduccionPonderado).toBeCloseTo(55, 4);
  });

  it('calcula peso promedio ponderado del huevo y detecta sin clasificar negativo', () => {
    const clas: ClasificacionHuevoDiaria = {
      ...baseMeta('c-1'),
      loteId: 'lote-1',
      fecha: '2025-08-19',
      AAAA: 10, // 80g = 800
      AAA: 0,
      AA: 0,
      A: 0,
      B: 0,
      C: 10, // 44g = 440
      Congolo: 0,
      revolturaGrande: 0,
      revolturaMediana: 0,
      revolturaPequena: 0,
      problemaColor: 0,
      problemaCascara: 0,
      vencido: 0,
      roto: 0,
      observaciones: '',
    };

    const res = computeClasificacionDia(clas, loteTest, 15);
    expect(res.pesoPromedioHuevoG).toBeCloseTo(62, 4); // (800+440)/20
    expect(res.sinClasificar).toBe(-5);
    expect(res.alertaNegativo).toBe(true);
  });

  it('calcula valor acumulado por ave en levante, amortización y costo por huevo', () => {
    const levante: RegistroDiarioLevante[] = [
      {
        ...baseMeta('l-1'),
        loteId: 'lote-1',
        fecha: '2025-04-15', // semana 1
        mortalidad: 10, // 1 % sobre 1000
        seleccion: 0,
        avesVendidasTrasladadas: 0,
        litrosAgua: 20,
        documentoEntradaAlimento: '',
        valorPorBulto: 80000, // 2000 COP/kg
        bultosEntran: 10,
        consumoModo: 'kg',
        consumoCantidad: 10, // 20.000 COP alimento
        bultosTrasladados: 0,
        observaciones: '',
      },
      {
        ...baseMeta('l-2'),
        loteId: 'lote-1',
        fecha: '2025-04-22', // semana 2
        mortalidad: 10, // 1 % sobre 1000
        seleccion: 0,
        avesVendidasTrasladadas: 0,
        litrosAgua: 25,
        documentoEntradaAlimento: '',
        valorPorBulto: 80000,
        bultosEntran: 0,
        consumoModo: 'kg',
        consumoCantidad: 20, // 40.000 COP alimento
        bultosTrasladados: 0,
        observaciones: '',
      },
    ];

    const manejos: ManejoSanitario[] = [
      {
        ...baseMeta('m-1'),
        loteId: 'lote-1',
        diaVida: 8, // semana 2
        fechaEjecutada: '2025-04-22',
        descripcion: 'Newcastle',
        via: 'agua',
        dosisPedir: '1000',
        proveedorEjecutante: 'Vet',
        identificacionProducto: 'L1',
        jornales: 1,
        costoLote: 58000,
        observaciones: '',
      },
    ];

    const costosManual: CostoLevanteSemana[] = [
      {
        ...baseMeta('cl-1'),
        loteId: 'lote-1',
        semana: 1,
        alistamiento: 0,
        pollitas: 970000, // + 20.000 alimento = 990.000 / 990 aves = 1.000 COP/ave
        tratamientos: 0,
        fumigacionDesinfeccion: 0,
        laboratorioControlInmune: 0,
        manoObraNomina: 0,
        horasExtras: 0,
        manoObraTemporal: 0,
        canonArriendoDepreciacion: 0,
        gasCalefaccion: 0,
        gastosComunes: 0,
        agua: 0,
        electricidad: 0,
        telefonoInternet: 0,
        varios: 0,
        observaciones: '',
      },
    ];

    const analytics = computeLoteAnalytics(loteTest, levante, [], [], [], manejos, [], costosManual);
    const { semanas, valorPollonaCOP } = computeCostosLevante(
      analytics.levanteSemanas,
      analytics.manejosCalculados,
      costosManual
    );

    expect(semanas[0].valorPorAveSemanaCOP).toBeCloseTo(1000, 2);
    // Sem 2: alim 40.000 + vac 58.000 = 98.000 / 980 aves = 100 COP/ave
    // Acum_2 = 1000 * (1 + 0.01) + 100 = 1110 COP/ave
    expect(semanas[1].valorPorAveSemanaCOP).toBeCloseTo(100, 2);
    expect(valorPollonaCOP).toBeCloseTo(1110, 2);

    // Amortización: valorPollona 20.000, residual 40% -> amortizable 12.000/ave
    const amort = computeAmortizacionAvesSemana(
      20000,
      1000,
      6000,
      DEFAULT_COSTOS_PARAMETROS,
      400
    );
    // 12.000 * 1000 * (6000 / 400000) = 180.000 COP
    expect(amort).toBeCloseTo(180000, 2);

    const costosProd = computeCostosProduccion(
      [
        {
          semana: 19,
          diasRegistrados: 7,
          fechaInicio: '2025-08-19',
          fechaFin: '2025-08-25',
          saldoAvesFin: 980,
          mortalidadSemana: 1,
          seleccionSemana: 0,
          descarteSemana: 0,
          pctMortSelSemana: 0.1,
          pctMortSelAcumulado: 0.1,
          huevosSemana: 1000,
          huevosClasificadosSemana: 900,
          huevosAcumulados: 1000,
          pctProduccionPonderado: 15,
          haa: 1,
          consumoTotalKg: 100,
          consumoGAveDiaPonderado: 100,
          gramosAlimentoPorHuevo: 100,
          kgAlimentoPorDocena: 1.2,
          pesoPromedioHuevoG: 50,
          masaHuevoTotalKg: 50,
          masaHuevoAveSemanaG: 50,
          pesoAveG: 1600,
          uniformidadPct: 88,
          salidasHuevoSemana: 0,
          ingresosHuevoSemanaCOP: 0,
          ingresosDescarteSemanaCOP: 0,
          costoAlimentoSemanaCOP: 200000,
          guiaPctProduccion: 12,
          guiaHaa: 1,
          guiaMortAcumPct: 0.2,
          guiaConsumoGAveDia: 88,
          guiaPesoHuevoG: 47.5,
          guiaPesoAveG: 1635,
          diferenciaPuntosProd: 3,
          semaforoProduccion: { estado: 'verde', cumplimientoPct: 25, label: 'Cumple guía' },
          semaforoHaa: { estado: 'verde', cumplimientoPct: 0, label: 'Cumple guía' },
          semaforoMortalidad: { estado: 'verde', cumplimientoPct: 50, label: 'Cumple guía' },
          semaforoConsumo: { estado: 'verde', cumplimientoPct: 13.6, label: 'Cumple guía' },
          semaforoPesoHuevo: { estado: 'verde', cumplimientoPct: 5.2, label: 'Cumple guía' },
        },
      ],
      [],
      20000,
      1000,
      DEFAULT_COSTOS_PARAMETROS
    );
    expect(costosProd[0].costoTotalSemanaCOP).toBeGreaterThan(200000);
    expect(costosProd[0].costoPorHuevoCOP).toBeCloseTo(
      costosProd[0].costoTotalSemanaCOP / 1000,
      4
    );
  });

  it('fusiona registros de días distintos entre dos teléfonos y detecta conflicto en el mismo día editado', () => {
    const recTel1Dia1: RegistroDiarioProduccion = {
      ...baseMeta('uuid-1', 'tel-1', '0000000002000-0001-tel-1'),
      loteId: 'lote-1',
      fecha: '2025-08-19',
      huevosProducidos: 500,
      mortalidad: 0,
      seleccion: 0,
      avesVendidasTrasladadas: 0,
      litrosAgua: 150,
      documentoEntradaAlimento: '',
      valorPorBulto: 0,
      bultosEntran: 0,
      consumoModo: 'kg',
      consumoCantidad: 90,
      bultosTrasladados: 0,
      descarteCantidad: 0,
      descartePrecioPromedio: 0,
      descarteComprador: '',
      observaciones: '',
    };

    const recTel2Dia2: RegistroDiarioProduccion = {
      ...recTel1Dia1,
      id: 'uuid-2',
      dispositivoId: 'tel-2',
      actualizadoEn: '0000000003000-0001-tel-2',
      fecha: '2025-08-20',
      huevosProducidos: 520,
    };

    // Días distintos -> se fusionan sin conflicto
    const mergeOk = mergeSyncCollection(
      'registrosProduccion',
      [recTel1Dia1],
      [recTel2Dia2],
      '0000000001000-0001-tel-1'
    );
    expect(mergeOk.merged).toHaveLength(2);
    expect(mergeOk.nuevos).toBe(1);
    expect(mergeOk.conflictos).toHaveLength(0);

    // Mismo día editado en ambos teléfonos después del último sync -> genera conflicto lado a lado
    const recTel2Dia1Editado: RegistroDiarioProduccion = {
      ...recTel1Dia1,
      id: 'uuid-3',
      dispositivoId: 'tel-2',
      actualizadoEn: '0000000003500-0001-tel-2',
      huevosProducidos: 512,
    };
    const mergeConflicto = mergeSyncCollection(
      'registrosProduccion',
      [recTel1Dia1],
      [recTel2Dia1Editado],
      '0000000001000-0001-tel-1'
    );
    expect(mergeConflicto.conflictos).toHaveLength(1);
    expect(mergeConflicto.merged).toHaveLength(1);
  });

  it('convierte unidades de venta a huevos y calcula subtotales, descuento y saldo por cobrar', () => {
    expect(convertirUnidadAHuevos(3, 'bandejas_30')).toBe(90);
    expect(convertirUnidadAHuevos(5, 'docenas')).toBe(60);
    expect(convertirUnidadAHuevos(15, 'huevos')).toBe(15);

    const itemAAA = calcularLineaVenta('AAA', 2, 'bandejas_30', 18000); // 60 huevos, $36.000
    const itemAA = calcularLineaVenta('AA', 4, 'docenas', 6000); // 48 huevos, $24.000
    expect(itemAAA.cantidadHuevos).toBe(60);
    expect(itemAAA.subtotalCOP).toBe(36000);
    expect(itemAA.cantidadHuevos).toBe(48);
    expect(itemAA.subtotalCOP).toBe(24000);

    const totales = calcularTotalesVenta([itemAAA, itemAA], 5000, 20000);
    expect(totales.totalHuevos).toBe(108);
    expect(totales.subtotalVentaCOP).toBe(60000);
    expect(totales.descuentoCOP).toBe(5000);
    expect(totales.totalCobrarCOP).toBe(55000);
    expect(totales.saldoPorCobrarCOP).toBe(35000);
  });

  it('obtiene el precio vigente más reciente por calidad y descuenta saldo por calidad', () => {
    const precios: PrecioCalidadHuevo[] = [
      {
        ...baseMeta('pr-1', 'dev-a', '0000000001000-0001-dev-a'),
        calidad: 'AA',
        precioPorHuevoCOP: 420,
        fechaVigencia: '2025-08-01',
        notas: 'Inicial',
      },
      {
        ...baseMeta('pr-2', 'dev-a', '0000000002000-0001-dev-a'),
        calidad: 'AA',
        precioPorHuevoCOP: 460,
        fechaVigencia: '2025-08-20',
        notas: 'Alza semanal',
      },
    ];
    const vigente = getPrecioVigentePorCalidad('AA', precios);
    expect(vigente.precioPorHuevoCOP).toBe(460);
    expect(vigente.fechaVigencia).toBe('2025-08-20');

    const clasificaciones: ClasificacionHuevoDiaria[] = [
      {
        ...baseMeta('cl-1'),
        loteId: 'lote-1',
        fecha: '2025-08-19',
        AAAA: 0,
        AAA: 120,
        AA: 300,
        A: 100,
        B: 0,
        C: 0,
        Congolo: 0,
        revolturaGrande: 0,
        revolturaMediana: 0,
        revolturaPequena: 0,
        problemaColor: 0,
        problemaCascara: 0,
        vencido: 0,
        roto: 10,
        observaciones: '',
      },
    ];

    const ventas: VentaHuevo[] = [
      {
        ...baseMeta('v-1'),
        loteId: 'lote-1',
        fecha: '2025-08-20',
        clienteId: 'cli-1',
        clienteNombre: 'Tienda La 14',
        numeroFactura: 'REM-101',
        items: [
          calcularLineaVenta('AA', 5, 'bandejas_30', 13800), // 150 huevos
          calcularLineaVenta('AAA', 2, 'docenas', 6600), // 24 huevos
        ],
        totalHuevos: 174,
        subtotalVentaCOP: 82200,
        descuentoCOP: 0,
        totalCobrarCOP: 82200,
        formaPago: 'efectivo',
        valorPagadoInicialCOP: 82200,
        notas: '',
      },
    ];

    const otrasSalidas: OtraSalidaHuevo[] = [
      {
        ...baseMeta('os-1'),
        loteId: 'lote-1',
        fecha: '2025-08-20',
        calidad: 'AA',
        cantidad: 1,
        unidad: 'bandejas_30',
        cantidadHuevos: 30,
        motivo: 'consumo_propio',
        notas: 'Cocina granja',
      },
    ];

    const saldos = computeSaldoHuevosPorCalidad('lote-1', clasificaciones, ventas, otrasSalidas);
    const aa = saldos.find((s) => s.calidad === 'AA')!;
    const aaa = saldos.find((s) => s.calidad === 'AAA')!;
    expect(aa.clasificado).toBe(300);
    expect(aa.vendido).toBe(150);
    expect(aa.otrasSalidas).toBe(30);
    expect(aa.saldo).toBe(120);
    expect(aaa.saldo).toBe(96);
  });

  it('controla abonos, marca pagada en $0, detecta mora y calcula resumen + balance semanal', () => {
    const clientes: ClienteHuevo[] = [
      {
        ...baseMeta('cli-1'),
        nombre: 'Distribuidora Quimbaya',
        telefono: '3105550101',
        notas: '',
      },
    ];

    const prod: RegistroDiarioProduccion[] = [
      {
        ...baseMeta('p-1'),
        loteId: 'lote-1',
        fecha: '2025-08-19', // semana 19
        mortalidad: 0,
        seleccion: 0,
        avesVendidasTrasladadas: 0,
        litrosAgua: 180,
        documentoEntradaAlimento: '',
        valorPorBulto: 80000, // 2.000 COP/kg
        bultosEntran: 10,
        consumoModo: 'kg',
        consumoCantidad: 100, // 200.000 COP
        bultosTrasladados: 0,
        huevosProducidos: 900,
        descarteCantidad: 2,
        descartePrecioPromedio: 15000, // 30.000 COP
        descarteComprador: 'Finca Vecina',
        observaciones: '',
      },
    ];

    const ventas: VentaHuevo[] = [
      {
        ...baseMeta('v-cred'),
        loteId: 'lote-1',
        fecha: '2025-08-19', // semana 19
        clienteId: 'cli-1',
        clienteNombre: 'Distribuidora Quimbaya',
        numeroFactura: 'FAC-01',
        items: [calcularLineaVenta('AA', 10, 'bandejas_30', 15000)], // 300 huevos, 150.000 COP
        totalHuevos: 300,
        subtotalVentaCOP: 150000,
        descuentoCOP: 0,
        totalCobrarCOP: 150000,
        formaPago: 'credito',
        valorPagadoInicialCOP: 50000,
        notas: '',
      },
    ];

    const abonoParcial: CobroAbono[] = [
      {
        ...baseMeta('ab-1'),
        ventaId: 'v-cred',
        clienteId: 'cli-1',
        loteId: 'lote-1',
        fecha: '2025-08-22',
        montoCOP: 40000,
        formaPago: 'transferencia',
        notas: 'Primer abono',
      },
    ];

    // Con referencia 20 días después del último abono (2025-09-11), alerta de 15 días debe activarse
    const estadoMora = computeVentasEstado(ventas, abonoParcial, '2025-09-11', 15);
    expect(estadoMora[0].totalPagadoCOP).toBe(90000);
    expect(estadoMora[0].saldoPorCobrarCOP).toBe(60000);
    expect(estadoMora[0].pagada).toBe(false);
    expect(estadoMora[0].diasSinPago).toBe(20);
    expect(estadoMora[0].alertaMora).toBe(true);

    const cartera = computeCarteraPorCliente(estadoMora, clientes);
    expect(cartera[0].saldoPorCobrarCOP).toBe(60000);
    expect(cartera[0].desdeFecha).toBe('2025-08-19');
    expect(cartera[0].alertaMora).toBe(true);

    // Abono final que lleva el saldo a $0
    const abonoTotal: CobroAbono[] = [
      ...abonoParcial,
      {
        ...baseMeta('ab-2'),
        ventaId: 'v-cred',
        clienteId: 'cli-1',
        loteId: 'lote-1',
        fecha: '2025-09-12',
        montoCOP: 60000,
        formaPago: 'efectivo',
        notas: 'Cancelación total',
      },
    ];
    const estadoPagada = computeVentasEstado(ventas, abonoTotal, '2025-09-12', 15);
    expect(estadoPagada[0].saldoPorCobrarCOP).toBe(0);
    expect(estadoPagada[0].pagada).toBe(true);
    expect(estadoPagada[0].alertaMora).toBe(false);

    // Integración con computeLoteAnalytics y computeResumenDinero
    const analytics = computeLoteAnalytics(
      loteTest,
      [],
      prod,
      [],
      [],
      [],
      [],
      [],
      [],
      [],
      [],
      undefined,
      DEFAULT_COSTOS_PARAMETROS,
      ventas,
      []
    );
    expect(analytics.ventasYBalance[0].ingresoHuevosCOP).toBe(150000);
    expect(analytics.ventasYBalance[0].ingresoDescarteCOP).toBe(30000);
    expect(analytics.ventasYBalance[0].ingresoTotalCOP).toBe(180000);
    expect(analytics.ventasYBalance[0].balanceSemanalCOP).toBe(
      analytics.ventasYBalance[0].ingresoTotalCOP - analytics.ventasYBalance[0].costoProduccionCOP
    );

    const resumen = computeResumenDinero(
      estadoMora,
      clientes,
      analytics.produccionDias,
      analytics.costosProduccionCalculados
    );
    expect(resumen.totalVendidoCOP).toBe(150000);
    expect(resumen.dineroRecibidoCOP).toBe(90000);
    expect(resumen.dineroPorCobrarCOP).toBe(60000);
    expect(resumen.totalDescarteCOP).toBe(30000);
    expect(resumen.porCalidad[0].precioPromedioPonderadoCOP).toBeCloseTo(500, 4);
    expect(resumen.porCalidad[0].participacionPct).toBeCloseTo(100, 4);
  });

  it('precarga precios vigentes por calidad, prioriza precio de cliente y respeta fechas futuras', () => {
    const precios: PrecioCalidadHuevo[] = [
      {
        ...baseMeta('pr-aa-1', 'dev-a', '0000000001000-0001-dev-a'),
        calidad: 'AA',
        precioPorHuevoCOP: 460,
        precioBandejaCOP: 13800,
        precioDocenaCOP: 5520,
        fechaVigencia: '2025-08-01',
        notas: 'Tarifa general vigente',
      },
      {
        ...baseMeta('pr-aa-fut', 'dev-a', '0000000002000-0001-dev-a'),
        calidad: 'AA',
        precioPorHuevoCOP: 500,
        precioBandejaCOP: 15000,
        precioDocenaCOP: 6000,
        fechaVigencia: '2025-09-01',
        notas: 'Alza programada septiembre',
      },
    ];

    // Antes del 1 de septiembre sigue vigente el de $460/$13.800
    const vigenteAgosto = getPrecioVigentePorCalidad('AA', precios, '2025-08-20');
    expect(vigenteAgosto.precioPorHuevoCOP).toBe(460);
    expect(vigenteAgosto.precioBandejaCOP).toBe(13800);
    expect(vigenteAgosto.precioDocenaCOP).toBe(5520);
    expect(vigenteAgosto.fechaVigencia).toBe('2025-08-01');
    expect(vigenteAgosto.esPrecioCliente).toBe(false);
    expect(vigenteAgosto.origen).toBe('lista');

    const programados = getPreciosProgramadosFuturos(precios, '2025-08-20');
    expect(programados).toHaveLength(1);
    expect(programados[0].id).toBe('pr-aa-fut');

    // Al llegar el 1 de septiembre entra en vigencia automáticamente el programado
    const vigenteSept = getPrecioVigentePorCalidad('AA', precios, '2025-09-01');
    expect(vigenteSept.precioPorHuevoCOP).toBe(500);
    expect(vigenteSept.precioBandejaCOP).toBe(15000);

    // Cliente con precio especial de AA tiene prioridad sobre la lista general
    const clienteEspecial: ClienteHuevo = {
      ...baseMeta('cli-esp'),
      nombre: 'Panadería El Sol',
      telefono: '3110001122',
      notas: '',
      preciosEspeciales: {
        AA: {
          precioPorHuevoCOP: 440,
          precioBandejaCOP: 13200,
          precioDocenaCOP: 5280,
          fechaVigencia: '2025-08-10',
          actualizadoEn: '2025-08-10T09:00:00.000Z',
        },
      },
    };
    const vigenteCliente = getPrecioVigentePorCalidad('AA', precios, '2025-08-20', clienteEspecial);
    expect(vigenteCliente.esPrecioCliente).toBe(true);
    expect(vigenteCliente.origen).toBe('cliente');
    expect(getPrecioPorUnidadDesdeVigente(vigenteCliente, 'bandejas_30')).toBe(13200);
    expect(getPrecioPorUnidadDesdeVigente(vigenteCliente, 'docenas')).toBe(5280);
    expect(getPrecioPorUnidadDesdeVigente(vigenteCliente, 'huevos')).toBe(440);
  });

  it('actualiza precio vigente cuando el administrador lo cambia y lo conserva intacto en modo "Solo para esta venta"', () => {
    const listaPrecios: PrecioCalidadHuevo[] = [
      {
        ...baseMeta('pr-aaa-1', 'dev-a', '0000000001000-0001-dev-a'),
        calidad: 'AAA',
        precioPorHuevoCOP: 500,
        precioBandejaCOP: 15000,
        precioDocenaCOP: 6000,
        fechaVigencia: '2025-08-01',
        notas: 'Base AAA',
      },
    ];

    // Caso 1: "Solo para esta venta" -> se vende a $14.400 bandeja pero NO se inserta nuevo PrecioCalidadHuevo
    const lineaSoloEstaVenta = calcularLineaVenta('AAA', 2, 'bandejas_30', 14400);
    expect(lineaSoloEstaVenta.subtotalCOP).toBe(28800);
    const vigenteTrasSoloEstaVenta = getPrecioVigentePorCalidad('AAA', listaPrecios, '2025-08-22');
    expect(vigenteTrasSoloEstaVenta.precioBandejaCOP).toBe(15000);
    expect(vigenteTrasSoloEstaVenta.precioPorHuevoCOP).toBe(500);

    // Caso 2: Cambio permanente -> el admin cambia bandeja a $15.600 (520/huevo) y se guarda nuevo PrecioCalidadHuevo
    const unidadesNuevas = buildPreciosPorUnidades(15600, 'bandejas_30');
    expect(unidadesNuevas.precioPorHuevoCOP).toBe(520);
    expect(unidadesNuevas.precioBandejaCOP).toBe(15600);
    expect(unidadesNuevas.precioDocenaCOP).toBe(6240);

    const listaActualizada: PrecioCalidadHuevo[] = [
      ...listaPrecios,
      {
        ...baseMeta('pr-aaa-2', 'dev-a', '0000000002000-0001-dev-a'),
        calidad: 'AAA',
        ...unidadesNuevas,
        precioAnteriorPorHuevoCOP: 500,
        fechaVigencia: '2025-08-22',
        notas: 'Actualizado desde venta',
      },
    ];

    const vigenteNuevo = getPrecioVigentePorCalidad('AAA', listaActualizada, '2025-08-22');
    expect(vigenteNuevo.precioPorHuevoCOP).toBe(520);
    expect(vigenteNuevo.precioBandejaCOP).toBe(15600);
    expect(vigenteNuevo.precioDocenaCOP).toBe(6240);
  });

  it('convierte precios entre unidades de venta y mantiene inmutables las ventas ya registradas', () => {
    // Conversión entre huevo, bandeja de 30 y docena
    expect(convertirPrecioEntreUnidades(500, 'huevos', 'bandejas_30')).toBe(15000);
    expect(convertirPrecioEntreUnidades(500, 'huevos', 'docenas')).toBe(6000);
    expect(convertirPrecioEntreUnidades(15000, 'bandejas_30', 'docenas')).toBe(6000);
    expect(convertirPrecioEntreUnidades(15000, 'bandejas_30', 'huevos')).toBe(500);

    // Venta histórica registrada con precio $13.500 / bandeja ($450 / huevo)
    const ventaAntigua: VentaHuevo = {
      ...baseMeta('v-hist'),
      loteId: 'lote-1',
      fecha: '2025-08-10',
      clienteId: 'cli-1',
      clienteNombre: 'Minimercado Central',
      numeroFactura: 'REM-090',
      items: [calcularLineaVenta('AA', 4, 'bandejas_30', 13500)], // 120 huevos, $54.000
      totalHuevos: 120,
      subtotalVentaCOP: 54000,
      descuentoCOP: 0,
      totalCobrarCOP: 54000,
      formaPago: 'efectivo',
      valorPagadoInicialCOP: 54000,
      notas: '',
    };

    // Luego el administrador sube el precio de AA a $600 / huevo ($18.000 / bandeja)
    const preciosPosteriores: PrecioCalidadHuevo[] = [
      {
        ...baseMeta('pr-aa-subida', 'dev-a', '0000000005000-0001-dev-a'),
        calidad: 'AA',
        precioPorHuevoCOP: 600,
        precioBandejaCOP: 18000,
        precioDocenaCOP: 7200,
        fechaVigencia: '2025-08-25',
        notas: 'Alza posterior',
      },
    ];
    expect(getPrecioVigentePorCalidad('AA', preciosPosteriores, '2025-08-25').precioBandejaCOP).toBe(
      18000
    );

    // La venta histórica conserva exactamente sus montos originales
    const estado = computeVentasEstado([ventaAntigua], [], '2025-08-26', 15);
    expect(estado[0].raw.items[0].precioPorUnidadCOP).toBe(13500);
    expect(estado[0].raw.items[0].subtotalCOP).toBe(54000);
    expect(estado[0].raw.totalCobrarCOP).toBe(54000);
    expect(estado[0].totalPagadoCOP).toBe(54000);
    expect(estado[0].pagada).toBe(true);

    const resumen = computeResumenDinero(estado, [], [], []);
    expect(resumen.totalVendidoCOP).toBe(54000);
    expect(resumen.porCalidad[0].precioPromedioPonderadoCOP).toBeCloseTo(450, 4);
  });

  it('suma la clasificación diaria de varios lotes activos en la Bodega Única de huevo sin separar por lote', () => {
    const lote1: Lote = { ...loteTest, id: 'lote-1', numeroLote: 'Lote 1' };
    const lote2: Lote = { ...loteTest, id: 'lote-2', numeroLote: 'Lote 2' };

    const clasificaciones: ClasificacionHuevoDiaria[] = [
      {
        ...baseMeta('c-l1'),
        loteId: 'lote-1',
        fecha: '2025-09-01',
        AAAA: 0,
        AAA: 0,
        AA: 20 * 30, // 20 panales = 600 huevos
        A: 14 * 30, // 14 panales = 420 huevos
        B: 3 * 30, // 3 panales = 90 huevos
        C: 0,
        Congolo: 0,
        revolturaGrande: 0,
        revolturaMediana: 0,
        revolturaPequena: 0,
        problemaColor: 0,
        problemaCascara: 0,
        vencido: 0,
        roto: 0,
        observaciones: '',
      },
      {
        ...baseMeta('c-l2'),
        loteId: 'lote-2',
        fecha: '2025-09-01',
        AAAA: 0,
        AAA: 10 * 30, // 10 panales = 300 huevos
        AA: 14 * 30, // 14 panales = 420 huevos
        A: 0,
        B: 2 * 30, // 2 panales = 60 huevos
        C: 0,
        Congolo: 0,
        revolturaGrande: 0,
        revolturaMediana: 0,
        revolturaPequena: 0,
        problemaColor: 0,
        problemaCascara: 0,
        vencido: 0,
        roto: 0,
        observaciones: '',
      },
    ];

    const bodega = computeBodegaEstado([lote1, lote2], clasificaciones, [], [], [], [], '2025-09-01');
    const getSaldo = (k: string) => bodega.saldoActualPorCalidad.find((s) => s.calidad === k)!.saldo;

    // AA = 34 panales (1.020 h.), A = 14 panales (420 h.), AAA = 10 panales (300 h.), B = 5 panales (150 h.)
    expect(getSaldo('AA')).toBe(34 * 30);
    expect(getSaldo('A')).toBe(14 * 30);
    expect(getSaldo('AAA')).toBe(10 * 30);
    expect(getSaldo('B')).toBe(5 * 30);
    expect(bodega.totalSaldoActualHuevos).toBe((34 + 14 + 10 + 5) * 30);

    // El detalle desplegable por lote conserva cuánto aportó cada lote
    const rowAA = bodega.diaSeleccionado.porCalidad.find((r) => r.calidad === 'AA')!;
    expect(rowAA.detallePorLote).toHaveLength(2);
    expect(rowAA.detallePorLote.find((d) => d.loteId === 'lote-1')?.cantidadHuevos).toBe(600);
    expect(rowAA.detallePorLote.find((d) => d.loteId === 'lote-2')?.cantidadHuevos).toBe(420);
  });

  it('formatea cantidades en panales y huevos sueltos, huevos o docenas con tamaño de panal configurable', () => {
    const d30 = decomposePanalesYHuevos(1032, 30);
    expect(d30.panales).toBe(34);
    expect(d30.sueltos).toBe(12);
    expect(d30.totalHuevos).toBe(1032);
    expect(formatPanalesYHuevos(1032, 30, 'panales')).toBe('34 panales y 12 huevos (1.032 h.)');
    expect(formatPanalesYHuevos(1032, 30, 'huevos')).toBe('1.032 huevos');
    expect(formatPanalesYHuevos(36, 30, 'docenas')).toBe('3,0 doc. (36 h.)');

    // Tamaño de panal configurable (ej. 24 huevos por panal)
    const d24 = decomposePanalesYHuevos(50, 24);
    expect(d24.panales).toBe(2);
    expect(d24.sueltos).toBe(2);
    expect(formatPanalesYHuevos(50, 24, 'panales', false)).toBe('2 panales y 2 huevos');
  });

  it('asigna ventas de bodega única usando PEPS (FIFO) por lote y calcula costo promedio ponderado de la granja', () => {
    const loteA: Lote = { ...loteTest, id: 'lote-a', numeroLote: 'Lote A', fechaNacimiento: '2025-04-01' };
    const loteB: Lote = { ...loteTest, id: 'lote-b', numeroLote: 'Lote B', fechaNacimiento: '2025-04-15' };

    const clasificaciones: ClasificacionHuevoDiaria[] = [
      {
        ...baseMeta('cl-a1'),
        loteId: 'lote-a',
        fecha: '2025-09-01', // más antiguo: 60 AA
        AAAA: 0, AAA: 0, AA: 60, A: 0, B: 0, C: 0, Congolo: 0,
        revolturaGrande: 0, revolturaMediana: 0, revolturaPequena: 0,
        problemaColor: 0, problemaCascara: 0, vencido: 0, roto: 0, observaciones: '',
      },
      {
        ...baseMeta('cl-b1'),
        loteId: 'lote-b',
        fecha: '2025-09-02', // más nuevo: 90 AA
        AAAA: 0, AAA: 0, AA: 90, A: 0, B: 0, C: 0, Congolo: 0,
        revolturaGrande: 0, revolturaMediana: 0, revolturaPequena: 0,
        problemaColor: 0, problemaCascara: 0, vencido: 0, roto: 0, observaciones: '',
      },
    ];

    // Venta única desde Bodega Única ('GRANJA') por 100 huevos AA ($500/huevo = $50.000)
    const ventaUnica: VentaHuevo = {
      ...baseMeta('v-peps'),
      loteId: 'GRANJA',
      fecha: '2025-09-03',
      clienteId: 'cli-1',
      clienteNombre: 'Cliente Bodega',
      numeroFactura: 'REM-200',
      items: [calcularLineaVenta('AA', 100, 'huevos', 500)],
      totalHuevos: 100,
      subtotalVentaCOP: 50000,
      descuentoCOP: 0,
      totalCobrarCOP: 50000,
      formaPago: 'efectivo',
      valorPagadoInicialCOP: 50000,
      notas: '',
    };

    const bodega = computeBodegaEstado(
      [loteA, loteB],
      clasificaciones,
      [ventaUnica],
      [],
      [],
      [],
      '2025-09-03'
    );

    const asigs = bodega.asignacionesPorVentaId['v-peps'];
    expect(asigs).toHaveLength(2);
    expect(asigs[0]).toMatchObject({ loteId: 'lote-a', cantidadHuevos: 60, fechaProduccion: '2025-09-01' });
    expect(asigs[1]).toMatchObject({ loteId: 'lote-b', cantidadHuevos: 40, fechaProduccion: '2025-09-02' });

    expect(bodega.pepsSalesByLote['lote-a'][0]).toMatchObject({ cantidadHuevos: 60, ingresoCOP: 30000 });
    expect(bodega.pepsSalesByLote['lote-b'][0]).toMatchObject({ cantidadHuevos: 40, ingresoCOP: 20000 });

    // Costo promedio ponderado de la granja combinando producción de ambos lotes
    const prodA: RegistroDiarioProduccion = {
      ...baseMeta('pa-1'),
      loteId: 'lote-a',
      fecha: '2025-09-01',
      mortalidad: 0, seleccion: 0, avesVendidasTrasladadas: 0, litrosAgua: 150,
      documentoEntradaAlimento: '', valorPorBulto: 80000, bultosEntran: 10,
      consumoModo: 'kg', consumoCantidad: 100, bultosTrasladados: 0,
      huevosProducidos: 500, descarteCantidad: 0, descartePrecioPromedio: 0, descarteComprador: '', observaciones: '',
    };
    const prodB: RegistroDiarioProduccion = {
      ...prodA,
      ...baseMeta('pb-1'),
      loteId: 'lote-b',
      fecha: '2025-09-02',
      consumoCantidad: 120,
      huevosProducidos: 500,
    };
    const avgCost = computeFarmWeightedAvgCostCOP(
      [loteA, loteB],
      [],
      [prodA, prodB],
      clasificaciones,
      [],
      [],
      [],
      [],
      [],
      [],
      DEFAULT_INVENTARIO_CONFIG,
      DEFAULT_COSTOS_PARAMETROS
    );
    expect(avgCost).not.toBeNull();
    expect(avgCost!).toBeGreaterThan(400);
  });

  it('arrastra el saldo en días sin ventas, detecta días pasados sin cierre confirmado y genera resumen WhatsApp', () => {
    const clasDia1: ClasificacionHuevoDiaria = {
      ...baseMeta('c-d1'),
      loteId: 'lote-1',
      fecha: '2025-09-10',
      AAAA: 0, AAA: 0, AA: 300, A: 120, B: 0, C: 0, Congolo: 0,
      revolturaGrande: 0, revolturaMediana: 0, revolturaPequena: 0,
      problemaColor: 0, problemaCascara: 0, vencido: 0, roto: 0, observaciones: '',
    };
    const prodDia1: RegistroDiarioProduccion = {
      ...baseMeta('p-d1'),
      loteId: 'lote-1',
      fecha: '2025-09-10',
      mortalidad: 0, seleccion: 0, avesVendidasTrasladadas: 0, litrosAgua: 180,
      documentoEntradaAlimento: '', valorPorBulto: 80000, bultosEntran: 5,
      consumoModo: 'kg', consumoCantidad: 100, bultosTrasladados: 0,
      huevosProducidos: 450, // 30 huevos sin clasificar
      descarteCantidad: 0, descartePrecioPromedio: 0, descarteComprador: '', observaciones: '',
    };

    const bodega = computeBodegaEstado([loteTest], [clasDia1], [], [], [], [], '2025-09-11');
    const dia10 = bodega.dias.find((d) => d.fecha === '2025-09-10')!;
    const dia11 = bodega.dias.find((d) => d.fecha === '2025-09-11')!;

    expect(dia10.sinVentas).toBe(true);
    expect(dia10.totalSaldoFinal).toBe(420);
    // El saldo final de ayer pasa intacto como saldo inicial de hoy
    expect(dia11.totalSaldoInicial).toBe(420);
    expect(dia11.totalSaldoFinal).toBe(420);
    expect(dia11.sinVentas).toBe(true);

    const cierresGuardados: CierreDiaBodega[] = [];
    const estadoCierre = computeCierresEstado(
      '2025-09-10',
      bodega,
      [loteTest],
      [prodDia1],
      [clasDia1],
      [],
      [],
      cierresGuardados,
      '2025-09-11'
    );
    expect(estadoCierre.lotesSinClasificar).toHaveLength(1);
    expect(estadoCierre.lotesSinClasificar[0].sinClasificar).toBe(30);
    expect(estadoCierre.diasSinCierreConfirmado).toHaveLength(1);
    expect(estadoCierre.diasSinCierreConfirmado[0].fecha).toBe('2025-09-10');

    const waText = buildCierreWhatsAppText('Granja Eco Huevos', estadoCierre, null, 30);
    expect(waText).toContain('CIERRE DEL DÍA · GRANJA ECO HUEVOS');
    expect(waText).toContain('Hoy no hubo ventas; todo queda en bodega.');
    expect(waText).toContain('14 panales (420 h.)');
  });

  it('proyecta bodega para mañana por guía y por promedio 7 días y evalúa semáforo de pedidos', () => {
    // Lote en semana 26 de producción (~94.5% postura en guía Isa Brown)
    const loteProd: Lote = { ...loteTest, fechaNacimiento: '2025-03-01' };
    const fechaHoy = '2025-08-30';
    const fechaManana = '2025-08-31';

    const clasReciente: ClasificacionHuevoDiaria = {
      ...baseMeta('c-rec'),
      loteId: loteProd.id,
      fecha: '2025-08-29',
      AAAA: 0, AAA: 300, AA: 600, A: 0, B: 0, C: 0, Congolo: 0,
      revolturaGrande: 0, revolturaMediana: 0, revolturaPequena: 0,
      problemaColor: 0, problemaCascara: 0, vencido: 0, roto: 0, observaciones: '',
    };

    const bodegaHoy = computeBodegaEstado([loteProd], [clasReciente], [], [], [], [], fechaHoy);

    // Pedidos para mañana: AAA = 300 (en bodega 300 + estimado > 0 -> verde), AA = 2000 (supera disponible -> rojo)
    const pedidos: PedidoHuevo[] = [
      {
        ...baseMeta('ped-1'),
        fechaPedido: fechaHoy,
        fechaEntrega: fechaManana,
        clienteId: 'cli-1',
        clienteNombre: 'Cliente Mañana',
        items: [
          { calidad: 'AAA', cantidad: 300, unidad: 'huevos', cantidadHuevos: 300 },
          { calidad: 'AA', cantidad: 2000, unidad: 'huevos', cantidadHuevos: 2000 },
        ],
        totalHuevos: 2300,
        estado: 'pendiente',
        notas: '',
      },
    ];

    const mananaGuia = computeBodegaParaManana(
      fechaHoy,
      bodegaHoy,
      [loteProd],
      [],
      [],
      [clasReciente],
      pedidos,
      [],
      'guia',
      30
    );
    expect(mananaGuia.totalEnBodegaHuevos).toBe(900);
    expect(mananaGuia.totalEstimadoMananaHuevos).toBeGreaterThan(800);
    expect(mananaGuia.semaforoGlobal).toBe('rojo');
    const rowAAA = mananaGuia.porCalidad.find((r) => r.calidad === 'AAA')!;
    const rowAA = mananaGuia.porCalidad.find((r) => r.calidad === 'AA')!;
    expect(rowAAA.semaforoPedido).toBe('verde');
    expect(rowAA.semaforoPedido).toBe('rojo');
    expect(rowAA.diferenciaHuevos).toBeLessThan(0);

    // Modo promedio 7 días
    const mananaProm = computeBodegaParaManana(
      fechaHoy,
      bodegaHoy,
      [loteProd],
      [],
      [],
      [clasReciente],
      pedidos,
      [],
      'promedio_7_dias',
      30
    );
    expect(mananaProm.totalEstimadoMananaHuevos).toBe(900);
    expect(mananaProm.totalDisponibleMananaHuevos).toBe(1800);
  });

  it('detecta huevos envejecidos cuando superan los días configurados en bodega', () => {
    const clasVieja: ClasificacionHuevoDiaria = {
      ...baseMeta('c-old'),
      loteId: 'lote-1',
      fecha: '2025-08-01',
      AAAA: 0, AAA: 0, AA: 150, A: 90, B: 0, C: 0, Congolo: 0,
      revolturaGrande: 0, revolturaMediana: 0, revolturaPequena: 0,
      problemaColor: 0, problemaCascara: 0, vencido: 0, roto: 0, observaciones: '',
    };
    const ventaParcial: VentaHuevo = {
      ...baseMeta('v-old'),
      loteId: 'GRANJA',
      fecha: '2025-08-05',
      clienteId: 'cli-1',
      clienteNombre: 'Cliente',
      numeroFactura: '',
      items: [calcularLineaVenta('AA', 150, 'huevos', 500)], // Se vendió todo el AA, quedó el A sin vender
      totalHuevos: 150,
      subtotalVentaCOP: 75000,
      descuentoCOP: 0,
      totalCobrarCOP: 75000,
      formaPago: 'efectivo',
      valorPagadoInicialCOP: 75000,
      notas: '',
    };

    // 10 días después del 2025-08-01 con umbral de 7 días -> solo A (90 h.) está envejecido
    const bodega = computeBodegaEstado(
      [loteTest],
      [clasVieja],
      [ventaParcial],
      [],
      [],
      [],
      '2025-08-11',
      7
    );
    expect(bodega.huevosEnvejecidos).toHaveLength(1);
    expect(bodega.huevosEnvejecidos[0]).toMatchObject({
      calidad: 'A',
      cantidadHuevos: 90,
      diasEnBodega: 10,
    });
  });

  it('verifica la paridad del 100 % de huevos al migrar de lotes separados a Bodega Única sin perder datos', () => {
    const lote1: Lote = { ...loteTest, id: 'lote-1', numeroLote: 'Lote 1' };
    const lote2: Lote = { ...loteTest, id: 'lote-2', numeroLote: 'Lote 2' };
    const clasificaciones: ClasificacionHuevoDiaria[] = [
      {
        ...baseMeta('m-c1'),
        loteId: 'lote-1',
        fecha: '2025-09-01',
        AAAA: 30, AAA: 120, AA: 300, A: 60, B: 0, C: 0, Congolo: 0,
        revolturaGrande: 0, revolturaMediana: 0, revolturaPequena: 0,
        problemaColor: 0, problemaCascara: 0, vencido: 0, roto: 15, observaciones: '',
      },
      {
        ...baseMeta('m-c2'),
        loteId: 'lote-2',
        fecha: '2025-09-02',
        AAAA: 0, AAA: 90, AA: 180, A: 30, B: 10, C: 0, Congolo: 0,
        revolturaGrande: 0, revolturaMediana: 0, revolturaPequena: 0,
        problemaColor: 0, problemaCascara: 0, vencido: 0, roto: 5, observaciones: '',
      },
    ];
    const ventas: VentaHuevo[] = [
      {
        ...baseMeta('m-v1'),
        loteId: 'lote-1',
        fecha: '2025-09-02',
        clienteId: 'cli-1',
        clienteNombre: 'Cliente 1',
        numeroFactura: '1',
        items: [calcularLineaVenta('AA', 4, 'bandejas_30', 14000)],
        totalHuevos: 120,
        subtotalVentaCOP: 56000,
        descuentoCOP: 0,
        totalCobrarCOP: 56000,
        formaPago: 'efectivo',
        valorPagadoInicialCOP: 56000,
        notas: '',
      },
      {
        ...baseMeta('m-v2'),
        loteId: 'GRANJA',
        fecha: '2025-09-03',
        clienteId: 'cli-1',
        clienteNombre: 'Cliente 1',
        numeroFactura: '2',
        items: [calcularLineaVenta('AAA', 2, 'bandejas_30', 15000)],
        totalHuevos: 60,
        subtotalVentaCOP: 30000,
        descuentoCOP: 0,
        totalCobrarCOP: 30000,
        formaPago: 'efectivo',
        valorPagadoInicialCOP: 30000,
        notas: '',
      },
    ];
    const otras: OtraSalidaHuevo[] = [
      {
        ...baseMeta('m-o1'),
        loteId: 'lote-2',
        fecha: '2025-09-03',
        calidad: 'roto',
        cantidad: 10,
        unidad: 'huevos',
        cantidadHuevos: 10,
        motivo: 'dano',
        notas: '',
      },
    ];
    const parity = verifyBodegaMigrationParity([lote1, lote2], clasificaciones, ventas, otras, []);
    expect(parity.parityOk).toBe(true);
    expect(parity.diferenciaHuevos).toBe(0);
    expect(parity.postTotalHuevos).toBe(840 - 120 - 60 - 10);
  });

  it('calcula unidades y precios correctamente con tamaño de panal configurable (ej. 24 huevos)', () => {
    expect(convertirUnidadAHuevos(3, 'bandejas_30', 24)).toBe(72);
    const linea = calcularLineaVenta('AA', 2, 'bandejas_30', 12000, 24);
    expect(linea.cantidadHuevos).toBe(48);
    expect(linea.subtotalCOP).toBe(24000);

    const units = buildPreciosPorUnidades(12000, 'bandejas_30', 24);
    expect(units.precioPorHuevoCOP).toBe(500);
    expect(units.precioBandejaCOP).toBe(12000);
    expect(units.precioDocenaCOP).toBe(6000);

    expect(convertirPrecioEntreUnidades(500, 'huevos', 'bandejas_30', 24)).toBe(12000);
    expect(convertirPrecioEntreUnidades(12000, 'bandejas_30', 'docenas', 24)).toBe(6000);

    const precios: PrecioCalidadHuevo[] = [
      {
        ...baseMeta('p-24'),
        calidad: 'AA',
        precioPorHuevoCOP: 500,
        precioBandejaCOP: 15000,
        precioDocenaCOP: 6000,
        fechaVigencia: '2025-09-01',
        notas: '',
      },
    ];
    const vig24 = getPrecioVigentePorCalidad('AA', precios, '2025-09-02', null, 24);
    expect(vig24.precioBandejaCOP).toBe(12000);
    expect(getPrecioPorUnidadDesdeVigente(vig24, 'bandejas_30', 24)).toBe(12000);
  });

  it('incluye vendido, ingresado, por cobrar y bodega para mañana por calidad en el texto de WhatsApp', () => {
    const fechaHoy = '2025-09-12';
    const loteProd: Lote = { ...loteTest, fechaNacimiento: '2025-03-01' };
    const clas: ClasificacionHuevoDiaria = {
      ...baseMeta('c-wa'),
      loteId: loteProd.id,
      fecha: fechaHoy,
      AAAA: 0, AAA: 150, AA: 300, A: 0, B: 0, C: 0, Congolo: 0,
      revolturaGrande: 0, revolturaMediana: 0, revolturaPequena: 0,
      problemaColor: 0, problemaCascara: 0, vencido: 0, roto: 0, observaciones: '',
    };
    const ventaCred: VentaHuevo = {
      ...baseMeta('v-wa'),
      loteId: 'GRANJA',
      fecha: fechaHoy,
      clienteId: 'cli-1',
      clienteNombre: 'Tienda Central',
      numeroFactura: 'FV-10',
      items: [calcularLineaVenta('AA', 5, 'bandejas_30', 14000, 30)], // 150 h, $70.000
      totalHuevos: 150,
      subtotalVentaCOP: 70000,
      descuentoCOP: 0,
      totalCobrarCOP: 70000,
      formaPago: 'credito',
      valorPagadoInicialCOP: 30000,
      notas: '',
    };

    const bodega = computeBodegaEstado(
      [loteProd],
      [clas],
      [ventaCred],
      [],
      [],
      [],
      fechaHoy,
      7,
      []
    );
    const cierre = computeCierresEstado(
      fechaHoy,
      bodega,
      [loteProd],
      [],
      [clas],
      [ventaCred],
      [],
      [],
      fechaHoy
    );
    const manana = computeBodegaParaManana(
      fechaHoy,
      bodega,
      [loteProd],
      [],
      [],
      [clas],
      [],
      [],
      'promedio_7_dias',
      30
    );

    const waText = buildCierreWhatsAppText('Granja Eco Huevos', cierre, manana, 30);
    expect(waText).toContain('Vendido: $ 70.000 | Ingresado: $ 30.000 | Por cobrar: $ 40.000');
    expect(waText).toContain('*Bodega para mañana por calidad:*');
    expect(waText).toContain('• AA:');
    expect(waText).toContain('• AAA:');
  });

  it('suma ventas concurrentes entre dos teléfonos y detecta saldo negativo en bodega tras sincronizar', () => {
    const clas: ClasificacionHuevoDiaria = {
      ...baseMeta('c-sync'),
      loteId: 'lote-1',
      fecha: '2025-09-15',
      AAAA: 0, AAA: 0, AA: 120, A: 0, B: 0, C: 0, Congolo: 0,
      revolturaGrande: 0, revolturaMediana: 0, revolturaPequena: 0,
      problemaColor: 0, problemaCascara: 0, vencido: 0, roto: 0, observaciones: '',
    };
    const ventaTel1: VentaHuevo = {
      ...baseMeta('v-t1', 'tel-1', '0000000002000-0001-tel-1'),
      loteId: 'GRANJA',
      fecha: '2025-09-15',
      clienteId: 'cli-1',
      clienteNombre: 'Cliente A',
      numeroFactura: 'A-1',
      items: [calcularLineaVenta('AA', 3, 'bandejas_30', 14000)], // 90 h
      totalHuevos: 90,
      subtotalVentaCOP: 42000,
      descuentoCOP: 0,
      totalCobrarCOP: 42000,
      formaPago: 'efectivo',
      valorPagadoInicialCOP: 42000,
      notas: '',
    };
    const ventaTel2: VentaHuevo = {
      ...baseMeta('v-t2', 'tel-2', '0000000002500-0001-tel-2'),
      loteId: 'GRANJA',
      fecha: '2025-09-15',
      clienteId: 'cli-2',
      clienteNombre: 'Cliente B',
      numeroFactura: 'B-1',
      items: [calcularLineaVenta('AA', 2, 'bandejas_30', 14000)], // 60 h
      totalHuevos: 60,
      subtotalVentaCOP: 28000,
      descuentoCOP: 0,
      totalCobrarCOP: 28000,
      formaPago: 'efectivo',
      valorPagadoInicialCOP: 28000,
      notas: '',
    };

    const mergeRes = mergeSyncCollection(
      'ventasHuevo',
      [ventaTel1],
      [ventaTel2],
      '0000000001000-0001-tel-1'
    );
    expect(mergeRes.merged).toHaveLength(2);
    expect(mergeRes.conflictos).toHaveLength(0);

    // 120 - (90 + 60) = -30 huevos AA -> alerta de saldo negativo post-sync
    const bodegaPostSync = computeBodegaEstado(
      [loteTest],
      [clas],
      mergeRes.merged as VentaHuevo[],
      [],
      [],
      [],
      '2025-09-15'
    );
    expect(bodegaPostSync.calidadesNegativas).toHaveLength(1);
    expect(bodegaPostSync.calidadesNegativas[0]).toMatchObject({
      calidad: 'AA',
      saldo: -30,
    });
  });

  it('calcula saldos por producto, autonomía en días y alertas amarilla/roja en Bodega de concentrado', () => {
    const prodPonedora: ProductoConcentrado = {
      ...baseMeta('pc-pon'),
      nombre: 'Ponedora Fase 1',
      fase: 'postura_1',
      marca: 'Italcol',
      kgPorBulto: 40,
      stockMinimoBultos: 12,
      activo: true,
    };
    const prodLevante: ProductoConcentrado = {
      ...baseMeta('pc-lev'),
      nombre: 'Levante 50 kg',
      fase: 'levante',
      marca: 'Solla',
      kgPorBulto: 50,
      stockMinimoBultos: 5,
      activo: true,
    };
    const movimientos: MovimientoConcentrado[] = [
      {
        ...baseMeta('mc-1'),
        fecha: '2025-08-18',
        productoId: 'pc-pon',
        tipo: 'entrada',
        cantidadBultos: 15,
        cantidadKg: 600,
        proveedor: 'Distrigranjas',
        numeroFactura: 'FC-100',
        precioPorBultoCOP: 80000,
        totalCOP: 1200000,
        precioPendiente: false,
        formaPago: 'efectivo',
        notas: '',
      },
      {
        ...baseMeta('mc-2'),
        fecha: '2025-08-18',
        productoId: 'pc-lev',
        tipo: 'entrada',
        cantidadBultos: 10,
        cantidadKg: 500,
        proveedor: 'Agroinsumos',
        numeroFactura: 'FC-101',
        precioPorBultoCOP: 0,
        totalCOP: 0,
        precioPendiente: true,
        formaPago: 'credito',
        notas: '',
      },
    ];
    const prodRecords: RegistroDiarioProduccion[] = [
      {
        ...baseMeta('pr-1'),
        loteId: 'lote-1',
        fecha: '2025-08-19',
        mortalidad: 0,
        seleccion: 0,
        avesVendidasTrasladadas: 0,
        litrosAgua: 180,
        documentoEntradaAlimento: '',
        valorPorBulto: 0,
        bultosEntran: 0,
        consumoModo: 'bultos',
        consumoCantidad: 2.5, // 100 kg
        productoConcentradoId: 'pc-pon',
        bultosTrasladados: 0,
        huevosProducidos: 800,
        descarteCantidad: 0,
        descartePrecioPromedio: 0,
        descarteComprador: '',
        observaciones: '',
      },
      {
        ...baseMeta('pr-2'),
        loteId: 'lote-1',
        fecha: '2025-08-20',
        mortalidad: 0,
        seleccion: 0,
        avesVendidasTrasladadas: 0,
        litrosAgua: 180,
        documentoEntradaAlimento: '',
        valorPorBulto: 0,
        bultosEntran: 0,
        consumoModo: 'bultos',
        consumoCantidad: 2.5, // 100 kg
        productoConcentradoId: 'pc-pon',
        bultosTrasladados: 0,
        huevosProducidos: 820,
        descarteCantidad: 0,
        descartePrecioPromedio: 0,
        descarteComprador: '',
        observaciones: '',
      },
    ];

    const estado = computeConcentradoEstado(
      [prodPonedora, prodLevante],
      movimientos,
      [],
      prodRecords,
      [loteTest]
    );

    const pPon = estado.productos.find((p) => p.producto.id === 'pc-pon')!;
    const pLev = estado.productos.find((p) => p.producto.id === 'pc-lev')!;

    // Entró 15 bultos (600 kg), consumió 5 bultos (200 kg) -> queda 10 bultos (400 kg)
    expect(pPon.saldoBultos).toBeCloseTo(10, 4);
    expect(pPon.saldoKg).toBeCloseTo(400, 4);
    // 10 <= stockMinimoBultos (12) -> alerta amarilla activa
    expect(pPon.alertaStockMinimo).toBe(true);
    // Promedio 7d = 200 / 2 días = 100 kg/día -> autonomía = 400 / 100 = 4 días (>= 3)
    expect(pPon.consumoDiarioPromedio7dKg).toBeCloseTo(100, 4);
    expect(pPon.diasAutonomia).toBeCloseTo(4, 4);
    expect(pPon.alertaPocosDias).toBe(false);

    // Si hay otra salida de 4 bultos (160 kg) el 2025-08-20, queda 240 kg / 100 = 2.4 días -> alerta roja (< 3 días)
    const estadoCritico = computeConcentradoEstado(
      [prodPonedora, prodLevante],
      [
        ...movimientos,
        {
          ...baseMeta('mc-out'),
          fecha: '2025-08-20',
          productoId: 'pc-pon',
          tipo: 'otra_salida',
          cantidadBultos: 4,
          cantidadKg: 160,
          proveedor: '',
          numeroFactura: '',
          precioPorBultoCOP: 0,
          totalCOP: 0,
          precioPendiente: false,
          formaPago: 'efectivo',
          motivo: 'traslado_granja',
          notas: '',
        },
      ],
      [],
      prodRecords,
      [loteTest]
    );
    const pPonCrit = estadoCritico.productos.find((p) => p.producto.id === 'pc-pon')!;
    expect(pPonCrit.diasAutonomia).toBeCloseTo(2.4, 4);
    expect(pPonCrit.alertaPocosDias).toBe(true);
    expect(estadoCritico.comprasPrecioPendienteTotal).toBe(1);
    expect(pLev.comprasPrecioPendiente).toBe(1);
  });

  it('bloquea consumos sin saldo, valida cronológicamente días anteriores y permite editar dentro de capacidad', () => {
    const prodPonedora: ProductoConcentrado = {
      ...baseMeta('pc-val'),
      nombre: 'Ponedora',
      fase: 'postura_1',
      marca: 'Italcol',
      kgPorBulto: 40,
      stockMinimoBultos: 5,
      activo: true,
    };

    // 1. Sin entradas -> bloquea con mensaje exacto
    const resVacio = validateSalidaConcentrado({
      productoId: 'pc-val',
      fecha: '2025-08-19',
      nuevoConsumoKg: 80, // 2 bultos
      productos: [prodPonedora],
      movimientosConcentrado: [],
      registrosLevante: [],
      registrosProduccion: [],
      lotes: [loteTest],
    });
    expect(resVacio.ok).toBe(false);
    expect(resVacio.message).toContain('No hay suficiente concentrado en bodega.');
    expect(resVacio.message).toContain('Registra primero la entrada de concentrado');

    // 2. Entrada de 10 bultos el 18/08 y consumo existente de 7 bultos el 20/08
    const movs: MovimientoConcentrado[] = [
      {
        ...baseMeta('mv-in'),
        fecha: '2025-08-18',
        productoId: 'pc-val',
        tipo: 'entrada',
        cantidadBultos: 10,
        cantidadKg: 400,
        proveedor: 'Prov',
        numeroFactura: 'F-1',
        precioPorBultoCOP: 80000,
        totalCOP: 800000,
        precioPendiente: false,
        formaPago: 'efectivo',
        notas: '',
      },
    ];
    const prodExistente: RegistroDiarioProduccion[] = [
      {
        ...baseMeta('pr-exist'),
        loteId: 'lote-1',
        fecha: '2025-08-20',
        mortalidad: 0,
        seleccion: 0,
        avesVendidasTrasladadas: 0,
        litrosAgua: 180,
        documentoEntradaAlimento: '',
        valorPorBulto: 0,
        bultosEntran: 0,
        consumoModo: 'bultos',
        consumoCantidad: 7, // 280 kg
        productoConcentradoId: 'pc-val',
        bultosTrasladados: 0,
        huevosProducidos: 700,
        descarteCantidad: 0,
        descartePrecioPromedio: 0,
        descarteComprador: '',
        observaciones: '',
      },
    ];

    // Intentar registrar 4 bultos el 19/08 haría que el 20/08 quede en -1 bulto -> debe bloquear
    const resRetroBloqueado = validateSalidaConcentrado({
      productoId: 'pc-val',
      fecha: '2025-08-19',
      nuevoConsumoKg: 160, // 4 bultos > 3 disponibles antes del consumo del 20/08
      productos: [prodPonedora],
      movimientosConcentrado: movs,
      registrosLevante: [],
      registrosProduccion: prodExistente,
      lotes: [loteTest],
    });
    expect(resRetroBloqueado.ok).toBe(false);
    expect(resRetroBloqueado.fechaConflicto).toBe('2025-08-20');
    expect(resRetroBloqueado.disponibleBultos).toBeCloseTo(3, 4);

    // Editar el mismo registro del 20/08 a 9 bultos sí cabe en los 10 bultos totales
    const resEdicionOk = validateSalidaConcentrado({
      productoId: 'pc-val',
      fecha: '2025-08-20',
      nuevoConsumoKg: 360, // 9 bultos
      editingConsumoRecordId: 'pr-exist',
      productos: [prodPonedora],
      movimientosConcentrado: movs,
      registrosLevante: [],
      registrosProduccion: prodExistente,
      lotes: [loteTest],
    });
    expect(resEdicionOk.ok).toBe(true);
  });

  it('alimenta el costo de alimento por promedio ponderado de compras y migra datos legacy sin pérdidas', () => {
    const prodPonedora: ProductoConcentrado = {
      ...baseMeta('pc-cost'),
      nombre: 'Ponedora Italcol',
      fase: 'postura_1',
      marca: 'Italcol',
      kgPorBulto: 40,
      stockMinimoBultos: 5,
      activo: true,
    };
    const movs: MovimientoConcentrado[] = [
      {
        ...baseMeta('mc-c1'),
        fecha: '2025-08-17',
        productoId: 'pc-cost',
        tipo: 'entrada',
        cantidadBultos: 10, // 400 kg @ 80.000 = 800.000
        cantidadKg: 400,
        proveedor: 'Prov A',
        numeroFactura: 'F1',
        precioPorBultoCOP: 80000,
        totalCOP: 800000,
        precioPendiente: false,
        formaPago: 'efectivo',
        notas: '',
      },
      {
        ...baseMeta('mc-c2'),
        fecha: '2025-08-18',
        productoId: 'pc-cost',
        tipo: 'entrada',
        cantidadBultos: 10, // 400 kg @ 100.000 = 1.000.000 -> promedio = 90.000/bulto (2.250/kg)
        cantidadKg: 400,
        proveedor: 'Prov B',
        numeroFactura: 'F2',
        precioPorBultoCOP: 100000,
        totalCOP: 1000000,
        precioPendiente: false,
        formaPago: 'efectivo',
        notas: '',
      },
    ];
    const prodRecs: RegistroDiarioProduccion[] = [
      {
        ...baseMeta('pr-c1'),
        loteId: 'lote-1',
        fecha: '2025-08-19', // semana 19
        mortalidad: 0,
        seleccion: 0,
        avesVendidasTrasladadas: 0,
        litrosAgua: 180,
        documentoEntradaAlimento: '',
        valorPorBulto: 0,
        bultosEntran: 0,
        consumoModo: 'bultos',
        consumoCantidad: 4, // 160 kg * 2.250 = 360.000 COP
        productoConcentradoId: 'pc-cost',
        bultosTrasladados: 0,
        huevosProducidos: 900,
        descarteCantidad: 0,
        descartePrecioPromedio: 0,
        descarteComprador: '',
        observaciones: '',
      },
    ];

    const analytics = computeLoteAnalytics(
      loteTest,
      [],
      prodRecs,
      [],
      [],
      [],
      [],
      [],
      [],
      [],
      [],
      DEFAULT_INVENTARIO_CONFIG,
      DEFAULT_COSTOS_PARAMETROS,
      [],
      [],
      undefined,
      { productos: [prodPonedora], movimientos: movs }
    );
    expect(analytics.costosProduccionCalculados).toHaveLength(1);
    expect(analytics.costosProduccionCalculados[0].rubrosCOP.alimento).toBeCloseTo(360000, 2);

    // Migración legacy sin duplicar espejos de alimento_sacos
    const levLegacy: RegistroDiarioLevante[] = [
      {
        ...baseMeta('lev-mig'),
        loteId: 'lote-1',
        fecha: '2025-04-15',
        mortalidad: 0,
        seleccion: 0,
        avesVendidasTrasladadas: 0,
        litrosAgua: 40,
        documentoEntradaAlimento: 'REM-10',
        valorPorBulto: 82000,
        bultosEntran: 10, // 400 kg
        consumoModo: 'kg',
        consumoCantidad: 20,
        bultosTrasladados: 1, // -40 kg
        pesoPromedioG: 65,
        uniformidadPct: 85,
        observaciones: '',
      },
    ];
    const movInvLegacy: MovimientoInventario[] = [
      // Espejo de lev-mig -> NO debe duplicarse
      {
        ...baseMeta('inv-mirror'),
        loteId: 'lote-1',
        fecha: '2025-04-15',
        categoria: 'alimento_sacos',
        tipoMovimiento: 'entrada',
        cantidad: 10,
        numeroDocumento: 'REM-10',
        valorVentaSacosCOP: 0,
        observaciones: 'REM-10',
      },
      // Entrada adicional directa en inventario -> SÍ debe migrarse (+5 bultos = +200 kg)
      {
        ...baseMeta('inv-extra'),
        loteId: 'lote-1',
        fecha: '2025-04-16',
        categoria: 'alimento_sacos',
        tipoMovimiento: 'entrada',
        cantidad: 5,
        numeroDocumento: 'REM-11',
        valorVentaSacosCOP: 0,
        observaciones: 'REM-11',
      },
    ];
    const mig = buildMigratedConcentradoData({
      granjaId: 'ECOHUEV1',
      dispositivoId: 'dev-a',
      autor: 'Admin',
      lotes: [loteTest],
      registrosLevante: levLegacy,
      registrosProduccion: [],
      movimientosInventario: movInvLegacy,
    });
    expect(mig.parityOk).toBe(true);
    expect(Math.abs(mig.diferenciaKg)).toBeLessThan(0.01);
    // 10*40 (entra) - 20 (consumo) - 1*40 (traslado) + 5*40 (inv extra sin duplicar espejo) = 540 kg
    expect(mig.postTotalKg).toBeCloseTo(540, 2);
  });

  it('reparte Gastos generales proporcionalmente por aves vivas, alimenta el costo/huevo, detecta concentrado y calcula recurrencia', () => {
    const loteA: Lote = { ...loteTest, id: 'lote-a', numeroLote: 'Lote A', fechaNacimiento: '2025-03-01', pollitasRecibidas: 1000 };
    const loteB: Lote = { ...loteTest, id: 'lote-b', numeroLote: 'Lote B', fechaNacimiento: '2025-03-01', pollitasRecibidas: 500 };

    const prodBajaA: RegistroDiarioProduccion[] = [
      {
        ...baseMeta('pa-1'),
        loteId: 'lote-a',
        fecha: '2025-08-19',
        mortalidad: 100, // loteA queda en 900 aves
        seleccion: 0,
        avesVendidasTrasladadas: 0,
        litrosAgua: 200,
        documentoEntradaAlimento: '',
        valorPorBulto: 0,
        bultosEntran: 0,
        consumoModo: 'kg',
        consumoCantidad: 0,
        bultosTrasladados: 0,
        huevosProducidos: 800,
        descarteCantidad: 0,
        descartePrecioPromedio: 0,
        descarteComprador: '',
        observaciones: '',
      },
      {
        ...baseMeta('pb-1'),
        loteId: 'lote-b',
        fecha: '2025-08-19',
        mortalidad: 200, // loteB queda en 300 aves -> total granja = 1200 aves (75% / 25%)
        seleccion: 0,
        avesVendidasTrasladadas: 0,
        litrosAgua: 80,
        documentoEntradaAlimento: '',
        valorPorBulto: 0,
        bultosEntran: 0,
        consumoModo: 'kg',
        consumoCantidad: 0,
        bultosTrasladados: 0,
        huevosProducidos: 200,
        descarteCantidad: 0,
        descartePrecioPromedio: 0,
        descarteComprador: '',
        observaciones: '',
      },
    ];

    const gastoAgua: GastoGeneral = {
      ...baseMeta('g-agua'),
      fecha: '2025-08-19',
      categoriaId: 'agua', // rubroEquivalente: 'serviciosPublicos'
      descripcion: 'Recibo acueducto granja',
      valorCOP: 400000,
      proveedor: 'Empresas Públicas',
      formaPago: 'transferencia',
      loteIds: ['GRANJA'],
      revisadoPorAdmin: true,
    };

    const reparto = computeRepartoGastoPorLote(gastoAgua, [loteA, loteB], [], prodBajaA);
    const repA = reparto.find((r) => r.loteId === 'lote-a')!;
    const repB = reparto.find((r) => r.loteId === 'lote-b')!;
    expect(repA.avesVivasFecha).toBe(900);
    expect(repB.avesVivasFecha).toBe(300);
    expect(repA.porcentaje).toBeCloseTo(75, 4);
    expect(repA.valorAsignadoCOP).toBeCloseTo(300000, 2);
    expect(repB.valorAsignadoCOP).toBeCloseTo(100000, 2);

    const porSemA = computeGastosAsignadosALotePorSemana(
      loteA,
      [gastoAgua],
      DEFAULT_CATEGORIAS_GASTO,
      [loteA, loteB],
      [],
      prodBajaA
    );
    // loteA nació 2025-03-01, fecha 2025-08-19 => semana 25
    const sem25 = Array.from(porSemA.values())[0];
    expect(sem25.serviciosPublicos).toBeCloseTo(300000, 2);

    const analyticsSinGastos = computeLoteAnalytics(loteA, [], prodBajaA, [], []);
    const analyticsA = computeLoteAnalytics(
      loteA,
      [],
      prodBajaA,
      [],
      [],
      [],
      [],
      [],
      [],
      [],
      [],
      DEFAULT_INVENTARIO_CONFIG,
      DEFAULT_COSTOS_PARAMETROS,
      [],
      [],
      undefined,
      undefined,
      {
        gastosGenerales: [gastoAgua],
        categoriasConfig: DEFAULT_CATEGORIAS_GASTO,
        lotes: [loteA, loteB],
        allLevanteRecords: [],
        allProduccionRecords: prodBajaA,
      }
    );
    expect(analyticsA.costosProduccionCalculados[0].rubrosCOP.serviciosPublicos).toBeCloseTo(
      300000,
      2
    );
    // Los $300.000 repartidos al Lote A incrementan su costo/huevo exactamente en $375 (300.000 / 800 huevos)
    expect(analyticsA.costosProduccionCalculados[0].costoPorHuevoCOP).not.toBeNull();
    expect(
      (analyticsA.costosProduccionCalculados[0].costoPorHuevoCOP ?? 0) -
        (analyticsSinGastos.costosProduccionCalculados[0].costoPorHuevoCOP ?? 0)
    ).toBeCloseTo(300000 / 800, 2);

    // Detección de palabras de concentrado y fechas recurrentes
    expect(detectaPalabraConcentrado('Compra de 10 bultos de Purina Ponedora')).toBe(true);
    expect(detectaPalabraConcentrado('Arreglo tubería bebederos')).toBe(false);
    expect(getNextFechaRecurrente('2025-08-01', 'semanal')).toBe('2025-08-08');
    expect(getNextFechaRecurrente('2025-08-01', 'quincenal')).toBe('2025-08-16');
    expect(getNextFechaRecurrente('2025-01-31', 'mensual')).toBe('2025-02-28');

    // Estado general y comparación contra ventas
    const rec: GastoRecurrente = {
      ...baseMeta('gr-1'),
      categoriaId: 'trabajador',
      descripcion: 'Nómina semanal galponero',
      valorCOP: 350000,
      proveedor: 'Pedro',
      formaPago: 'efectivo',
      loteIds: ['GRANJA'],
      frecuencia: 'semanal',
      proximoVencimiento: '2025-08-19',
      activo: true,
    };
    const estadoGastos = computeGastosGeneralesEstado({
      gastos: [
        gastoAgua,
        {
          ...baseMeta('g-pend'),
          fecha: '2025-08-19',
          categoriaId: 'transporte',
          descripcion: 'Flete cubetas',
          valorCOP: 50000,
          proveedor: 'Transportes',
          formaPago: 'efectivo',
          loteIds: ['GRANJA'],
          revisadoPorAdmin: false,
        },
      ],
      gastosRecurrentes: [rec],
      categoriasConfig: DEFAULT_CATEGORIAS_GASTO,
      ventasHuevo: [],
      hoy: '2025-08-19',
    });
    expect(estadoGastos.totalGastosCOP).toBe(450000);
    expect(estadoGastos.pendientesRevisionCount).toBe(1);
    expect(estadoGastos.recurrentesVencidos).toHaveLength(1);
  });

  it('asigna numeración consecutiva con prefijo/dígitos, bloquea bajar número inicial y conserva folio al anular', () => {
    expect(formatConsecutiveCode(1, { prefijo: '', digitosMinimos: 2 })).toBe('01');
    expect(formatConsecutiveCode(9, { prefijo: 'F-', digitosMinimos: 2 })).toBe('F-09');
    expect(formatConsecutiveCode(100, { prefijo: 'F-', digitosMinimos: 2 })).toBe('F-100');
    expect(formatConsecutiveCode(3, { prefijo: 'F-', digitosMinimos: 3 }, 'B')).toBe('F-B-003');

    const configBase = { prefijo: '', numeroInicial: 1, digitosMinimos: 2 };
    const first = getNextFacturaNumber([], configBase, '');
    expect(first.numeroFactura).toBe('01');

    const venta1: VentaHuevo = {
      ...baseMeta('vf-1', 'dev-admin'),
      loteId: 'GRANJA',
      fecha: '2025-09-01',
      clienteId: 'cli-1',
      clienteNombre: 'Tienda La 14',
      numeroFactura: '01',
      serieDispositivo: '',
      items: [calcularLineaVenta('AA', 2, 'bandejas_30', 14000)],
      totalHuevos: 60,
      subtotalVentaCOP: 28000,
      descuentoCOP: 0,
      totalCobrarCOP: 28000,
      formaPago: 'efectivo',
      valorPagadoInicialCOP: 28000,
      estado: 'pagada_cerrada',
      notas: '',
    };
    const venta2Anulada: VentaHuevo = {
      ...venta1,
      ...baseMeta('vf-2', 'dev-admin'),
      numeroFactura: '02',
      estado: 'anulada',
      motivoAnulacion: 'Error en cantidad del cliente',
      anuladaEn: '2025-09-01T10:00:00.000Z',
    };

    // Aunque la 02 esté ANULADA, el siguiente consecutivo debe ser 03 (nunca reutiliza 02)
    const third = getNextFacturaNumber([venta1, venta2Anulada], configBase, '');
    expect(third.numeroFactura).toBe('03');

    // No se puede cambiar número inicial a 1 si ya se emitió la 02
    const checkDown = canUpdateNumeroInicialFacturacion(1, [venta1, venta2Anulada], configBase);
    expect(checkDown.ok).toBe(false);
    expect(checkDown.maxEmitido).toBe(2);

    const checkUp = canUpdateNumeroInicialFacturacion(10, [venta1, venta2Anulada], configBase);
    expect(checkUp.ok).toBe(true);
    expect(getNextFacturaNumber([venta1, venta2Anulada], { ...configBase, numeroInicial: 10 }, '').numeroFactura).toBe('10');

    // La factura anulada devuelve sus huevos a la bodega y queda en $0 en ventas y cartera
    const clas: ClasificacionHuevoDiaria = {
      ...baseMeta('cl-an'),
      loteId: 'lote-1',
      fecha: '2025-09-01',
      AAAA: 0, AAA: 0, AA: 120, A: 0, B: 0, C: 0, Congolo: 0,
      revolturaGrande: 0, revolturaMediana: 0, revolturaPequena: 0,
      problemaColor: 0, problemaCascara: 0, vencido: 0, roto: 0, observaciones: '',
    };
    const bodega = computeBodegaEstado([loteTest], [clas], [venta1, venta2Anulada], [], [], [], '2025-09-01');
    const aaSaldo = bodega.saldoActualPorCalidad.find((s) => s.calidad === 'AA')!.saldo;
    expect(aaSaldo).toBe(60); // 120 - 60 (venta1); venta2Anulada no descuenta

    const calcConAnuladas = computeVentasEstado([venta1, venta2Anulada], [], '2025-09-01', 15, {
      includeAnuladas: true,
    });
    expect(calcConAnuladas).toHaveLength(2);
    expect(calcConAnuladas.find((c) => c.raw.id === 'vf-2')!.anulada).toBe(true);
    expect(calcConAnuladas.find((c) => c.raw.id === 'vf-2')!.saldoPorCobrarCOP).toBe(0);

    const resumenSinAnulada = computeResumenDinero(calcConAnuladas, [], [], []);
    expect(resumenSinAnulada.totalVendidoCOP).toBe(28000);
    expect(resumenSinAnulada.totalHuevosVendidos).toBe(60);
  });

  it('asigna serie por teléfono sin internet y detecta facturas/recibos duplicados o sobrepagos al sincronizar', () => {
    const config = {
      prefijo: 'F-',
      numeroInicial: 1,
      digitosMinimos: 2,
      adminDispositivoId: 'dev-admin',
    };
    const linked = [
      {
        id: 'dev-admin',
        granjaId: 'ECOHUEV1',
        nombre: 'Admin',
        ultimaSincronizacionHlc: '',
        ultimaSincronizacionFecha: '',
        totalRegistrosRecibidos: 0,
      },
      {
        id: 'dev-op1',
        granjaId: 'ECOHUEV1',
        nombre: 'Galpón 1',
        ultimaSincronizacionHlc: '',
        ultimaSincronizacionFecha: '',
        totalRegistrosRecibidos: 0,
      },
      {
        id: 'dev-op2',
        granjaId: 'ECOHUEV1',
        nombre: 'Galpón 2',
        ultimaSincronizacionHlc: '',
        ultimaSincronizacionFecha: '',
        totalRegistrosRecibidos: 0,
      },
    ];

    expect(
      resolveDeviceSeriesLetter({
        dispositivoId: 'dev-admin',
        config,
        isAdminUser: true,
        linkedDevices: linked,
      })
    ).toBe('');
    const serieOp1 = resolveDeviceSeriesLetter({
      dispositivoId: 'dev-op1',
      config,
      isAdminUser: false,
      linkedDevices: linked,
    });
    const serieOp2 = resolveDeviceSeriesLetter({
      dispositivoId: 'dev-op2',
      config,
      isAdminUser: false,
      linkedDevices: linked,
    });
    expect(serieOp1).toBe('A');
    expect(serieOp2).toBe('B');

    const vOp1 = getNextFacturaNumber([], config, serieOp1);
    expect(vOp1.numeroFactura).toBe('F-A-01');

    // Simular conflicto post-sync: dos teléfonos emitieron el mismo folio y un abono excede el saldo
    const dupA: VentaHuevo = {
      ...baseMeta('va', 'dev-1'),
      loteId: 'GRANJA',
      fecha: '2025-09-02',
      clienteId: 'cli-1',
      clienteNombre: 'Cliente A',
      numeroFactura: 'F-05',
      items: [calcularLineaVenta('AA', 1, 'bandejas_30', 15000)],
      totalHuevos: 30,
      subtotalVentaCOP: 15000,
      descuentoCOP: 0,
      totalCobrarCOP: 15000,
      formaPago: 'credito',
      valorPagadoInicialCOP: 0,
      notas: '',
    };
    const dupB: VentaHuevo = {
      ...dupA,
      ...baseMeta('vb', 'dev-2'),
      clienteNombre: 'Cliente B',
      numeroFactura: 'F-05',
    };
    const ab1: CobroAbono = {
      ...baseMeta('ab-x1', 'dev-1'),
      ventaId: 'va',
      clienteId: 'cli-1',
      loteId: 'GRANJA',
      fecha: '2025-09-03',
      montoCOP: 10000,
      formaPago: 'efectivo',
      numeroRecibo: '01',
      notas: '',
    };
    const ab2: CobroAbono = {
      ...ab1,
      ...baseMeta('ab-x2', 'dev-2'),
      montoCOP: 10000, // 10.000 + 10.000 = 20.000 > 15.000 -> excedente 5.000
      numeroRecibo: '01',
    };

    const conflicts = detectFacturacionConflicts([dupA, dupB], [ab1, ab2]);
    expect(conflicts.facturasDuplicadas).toHaveLength(1);
    expect(conflicts.facturasDuplicadas[0].numeroFactura).toBe('F-05');
    expect(conflicts.recibosDuplicados).toHaveLength(1);
    expect(conflicts.recibosDuplicados[0].numeroRecibo).toBe('01');
    expect(conflicts.facturasSobrepagadas).toHaveLength(1);
    expect(conflicts.facturasSobrepagadas[0].excedenteCOP).toBe(5000);
  });

  it('valida abonos sin superar saldo, cierra factura en $0 y calcula ingresos por fecha real de caja', () => {
    expect(validateNuevoAbono(50000, 0).ok).toBe(false);
    expect(validateNuevoAbono(50000, 60000).ok).toBe(false);
    expect(validateNuevoAbono(50000, 50000).ok).toBe(true);

    const vCred: VentaHuevo = {
      ...baseMeta('vc-1'),
      loteId: 'GRANJA',
      fecha: '2025-09-01',
      clienteId: 'cli-1',
      clienteNombre: 'Panadería Central',
      numeroFactura: '01',
      items: [calcularLineaVenta('AA', 4, 'bandejas_30', 15000)], // 60.000
      totalHuevos: 120,
      subtotalVentaCOP: 60000,
      descuentoCOP: 0,
      totalCobrarCOP: 60000,
      formaPago: 'credito',
      valorPagadoInicialCOP: 10000,
      fechaLimitePago: '2025-09-05',
      estado: 'pendiente',
      notas: '',
    };

    const abSep02: CobroAbono = {
      ...baseMeta('ab-sep2'),
      ventaId: 'vc-1',
      clienteId: 'cli-1',
      loteId: 'GRANJA',
      fecha: '2025-09-02',
      montoCOP: 20000,
      formaPago: 'efectivo',
      numeroRecibo: '01',
      notas: '',
    };
    const abSep10: CobroAbono = {
      ...baseMeta('ab-sep10'),
      ventaId: 'vc-1',
      clienteId: 'cli-1',
      loteId: 'GRANJA',
      fecha: '2025-09-10',
      montoCOP: 30000,
      formaPago: 'transferencia',
      numeroRecibo: '02',
      notas: '',
    };

    expect(getNextReciboNumber([abSep02], { digitosMinimos: 2 }, '').numeroRecibo).toBe('02');

    // Al día 2025-09-06 con fecha límite 2025-09-05 y solo el abono del 02/09 -> vencida y semáforo rojo
    const estVencida = computeVentasEstado([vCred], [abSep02], '2025-09-06', 15);
    expect(estVencida[0].vencidaPorFechaLimite).toBe(true);
    expect(estVencida[0].semaforoAntiguedad).toBe('rojo');
    expect(estVencida[0].bloqueadaEdicion).toBe(false);

    // Con el abono final el 10/09 -> saldo $0 y bloqueadaEdicion = true
    const estPagada = computeVentasEstado([vCred], [abSep02, abSep10], '2025-09-10', 15);
    expect(estPagada[0].saldoPorCobrarCOP).toBe(0);
    expect(estPagada[0].pagada).toBe(true);
    expect(estPagada[0].bloqueadaEdicion).toBe(true);
    expect(estPagada[0].fechaCancelacion).toBe('2025-09-10');

    // Si Admin reabre la factura, bloqueadaEdicion vuelve a false aunque saldo sea 0
    const vReabierta: VentaHuevo = {
      ...vCred,
      reabiertaEn: '2025-09-11T09:00:00.000Z',
      motivoReapertura: 'Corrección de forma de pago',
    };
    const estReabierta = computeVentasEstado([vReabierta], [abSep02, abSep10], '2025-09-11', 15);
    expect(estReabierta[0].bloqueadaEdicion).toBe(false);

    // Flujo real de caja: si filtramos ventas de 2025-09-01..2025-09-05, solo entra pago inicial $10.000 + abono del 02/09 $20.000 = $30.000 (NO el abono del 10/09)
    const resumenCajaPeriodo1 = computeResumenDinero(
      estPagada,
      [],
      [],
      [],
      null,
      [abSep02],
      new Set<string>()
    );
    expect(resumenCajaPeriodo1.totalVendidoCOP).toBe(60000);
    expect(resumenCajaPeriodo1.dineroRecibidoCOP).toBe(30000);

    // Si solo miramos el periodo 2025-09-08..2025-09-12 (sin nuevas ventas, solo el abono del 10/09 = $30.000)
    const resumenSoloAbonoPeriodo2 = computeResumenDinero(
      [],
      [],
      [],
      [],
      null,
      [abSep10],
      new Set<string>()
    );
    expect(resumenSoloAbonoPeriodo2.totalVendidoCOP).toBe(0);
    expect(resumenSoloAbonoPeriodo2.dineroRecibidoCOP).toBe(30000);
  });

  it('PARTE A: suma recogidas múltiples, ingresa "Sin clasificar" el mismo día a Bodega y sincroniza sin pisarse', () => {
    const fecha = '2025-09-01'; // semana 21 (loteTest 2025-04-15)
    const rec1: RecogidaHuevo = {
      ...baseMeta('rec-1', 'tel-op1', '0000000002000-0001-tel-op1'),
      autor: 'Carlos (Operario)',
      loteId: loteTest.id,
      fecha,
      hora: '08:30',
      cantidad: 500,
      clasificacion: { AA: 300, A: 200 },
    };
    const rec2: RecogidaHuevo = {
      ...baseMeta('rec-2', 'tel-op2', '0000000002001-0001-tel-op2'),
      autor: 'María (Operario)',
      loteId: loteTest.id,
      fecha,
      hora: '14:30',
      cantidad: 400, // sin clasificar -> entra como "Sin clasificar" el mismo día
    };

    // Al sincronizar dos teléfonos con recogidas distintas del mismo lote y día, no hay conflicto y se suman
    const syncRes = mergeSyncCollection<RecogidaHuevo>('recogidasHuevo', [rec1], [rec2], '');
    expect(syncRes.conflictos).toHaveLength(0);
    expect(syncRes.merged).toHaveLength(2);

    const an = computeLoteAnalytics(
      loteTest,
      [],
      [],
      [],
      [],
      [],
      [],
      [],
      [],
      [],
      [],
      DEFAULT_INVENTARIO_CONFIG,
      DEFAULT_COSTOS_PARAMETROS,
      [],
      [],
      undefined,
      undefined,
      undefined,
      {
        recogidasHuevo: syncRes.merged,
        cierresRecogida: [],
        registrosAlimentoDia: [],
        fechaReferencia: fecha,
        horaActual: '15:00',
      }
    );

    expect(an.produccionDias).toHaveLength(1);
    expect(an.produccionDias[0].raw.huevosProducidos).toBe(900);
    expect(an.produccionDias[0].recogidasCount).toBe(2);
    expect(an.produccionDias[0].esParcial).toBe(true); // No cerrada ni llegada hora límite
    expect(an.produccionDias[0].pctProduccionDiaria).toBeCloseTo(90, 2);

    // En Bodega Única entran 300 AA, 200 A y 400 Sin clasificar ese mismo día
    const bodega = computeBodegaEstado([loteTest], [], [], [], [], [], fecha, 7, [], syncRes.merged);
    expect(bodega.saldoActualPorCalidad.find((s) => s.calidad === 'AA')!.saldo).toBe(300);
    expect(bodega.saldoActualPorCalidad.find((s) => s.calidad === 'A')!.saldo).toBe(200);
    expect(bodega.saldoActualPorCalidad.find((s) => s.calidad === 'Sin clasificar')!.saldo).toBe(400);
    expect(bodega.totalSaldoActualHuevos).toBe(900);
  });

  it('PARTE A: valida límite del 100 % de aves vivas y permisos de edición Operario vs Administrador', () => {
    // Validación > 100 % del día y > 100 % de una sola recogida
    const valOk = validateRecogidaVsAvesVivas({
      cantidadNueva: 450,
      totalDiaConNueva: 950,
      avesVivas: 1000,
    });
    expect(valOk.supera100Dia).toBe(false);
    expect(valOk.supera100Individual).toBe(false);

    const valDia = validateRecogidaVsAvesVivas({
      cantidadNueva: 600,
      totalDiaConNueva: 1050,
      avesVivas: 1000,
    });
    expect(valDia.supera100Dia).toBe(true);
    expect(valDia.supera100Individual).toBe(false);
    expect(valDia.alertaRojaMsg).toContain('1.050');

    const valIndividual = validateRecogidaVsAvesVivas({
      cantidadNueva: 1020,
      totalDiaConNueva: 1020,
      avesVivas: 1000,
    });
    expect(valIndividual.supera100Dia).toBe(true);
    expect(valIndividual.supera100Individual).toBe(true);
    expect(valIndividual.alertaAmarillaMsg).toBeTruthy();

    // Permisos: Operario edita solo las suyas del mismo día; Admin edita cualquiera
    const opCarlos: UserProfile = { id: 'u-carlos', nombre: 'Carlos', rol: 'Operario', pin: '0000' };
    const opMaria: UserProfile = { id: 'u-maria', nombre: 'María', rol: 'Operario', pin: '0000' };
    const adminUser: UserProfile = { id: 'u-admin', nombre: 'Alejandro', rol: 'Administrador', pin: '1234' };

    const recHoyCarlos: RecogidaHuevo = {
      ...baseMeta('r-c1'),
      autor: 'Carlos (Operario)',
      loteId: loteTest.id,
      fecha: '2025-09-05',
      hora: '09:00',
      cantidad: 300,
    };
    const recAyerCarlos: RecogidaHuevo = { ...recHoyCarlos, id: 'r-c2', fecha: '2025-09-04' };

    expect(canUserEditDeleteRecogida(recHoyCarlos, opCarlos, '2025-09-05')).toBe(true);
    expect(canUserEditDeleteRecogida(recHoyCarlos, opMaria, '2025-09-05')).toBe(false);
    expect(canUserEditDeleteRecogida(recAyerCarlos, opCarlos, '2025-09-05')).toBe(false);
    expect(canUserEditDeleteRecogida(recAyerCarlos, adminUser, '2025-09-05')).toBe(true);
    expect(canUserEditDeleteRecogida(recHoyCarlos, adminUser, '2025-09-05')).toBe(true);
  });

  it('PARTE B: alimento único diario ajusta saldo de concentrado por diferencia y detecta conflicto al sincronizar', () => {
    const prodConc: ProductoConcentrado = {
      ...baseMeta('pc-1'),
      nombre: 'Ponedora Fase 1',
      fase: 'postura_1',
      marca: 'Solla',
      kgPorBulto: 40,
      stockMinimoBultos: 5,
      activo: true,
    };
    const entrada: MovimientoConcentrado = {
      ...baseMeta('mc-ent'),
      fecha: '2025-08-30',
      productoId: prodConc.id,
      tipo: 'entrada',
      cantidadBultos: 10, // 400 kg
      cantidadKg: 400,
      proveedor: 'Solla',
      numeroFactura: 'C-1',
      precioPorBultoCOP: 80000,
      totalCOP: 800000,
      precioPendiente: false,
      formaPago: 'efectivo',
      notas: '',
    };

    const alimOriginal: RegistroAlimentoDia = {
      ...baseMeta('ali-1', 'tel-a', '0000000001000-0001-tel-a'),
      loteId: loteTest.id,
      fecha: '2025-09-01',
      hora: '07:15',
      etapa: 'produccion',
      productoConcentradoId: prodConc.id,
      consumoModo: 'bultos',
      consumoCantidad: 3, // 120 kg -> quedan 7 bultos (280 kg)
      litrosAgua: 210,
      observaciones: '',
    };

    const est1 = computeConcentradoEstado(
      [prodConc],
      [entrada],
      [],
      [],
      [loteTest],
      '2025-09-01',
      [alimOriginal]
    );
    expect(est1.totalSaldoBultos).toBeCloseTo(7, 2);

    // Editar ese registro a 4 bultos (160 kg): se valida sin duplicar descuento (disponibles 10 bultos, no 7)
    const valEditOk = validateSalidaConcentrado({
      productoId: prodConc.id,
      fecha: '2025-09-01',
      nuevoConsumoKg: 400, // 10 bultos completos (reemplaza los 3 previos)
      editingAlimentoDiaId: alimOriginal.id,
      productos: [prodConc],
      movimientosConcentrado: [entrada],
      registrosLevante: [],
      registrosProduccion: [],
      registrosAlimentoDia: [alimOriginal],
      lotes: [loteTest],
    });
    expect(valEditOk.ok).toBe(true);

    const valEditExceso = validateSalidaConcentrado({
      productoId: prodConc.id,
      fecha: '2025-09-01',
      nuevoConsumoKg: 440, // 11 bultos > 10 disponibles
      editingAlimentoDiaId: alimOriginal.id,
      productos: [prodConc],
      movimientosConcentrado: [entrada],
      registrosLevante: [],
      registrosProduccion: [],
      registrosAlimentoDia: [alimOriginal],
      lotes: [loteTest],
    });
    expect(valEditExceso.ok).toBe(false);

    // Al sincronizar dos teléfonos que crearon alimento distinto para el mismo lote y día -> conflicto
    const alimOtroTel: RegistroAlimentoDia = {
      ...alimOriginal,
      id: 'ali-2-otro',
      dispositivoId: 'tel-b',
      actualizadoEn: '0000000001001-0001-tel-b',
      consumoCantidad: 4,
    };
    const syncAlim = mergeSyncCollection<RegistroAlimentoDia>(
      'registrosAlimentoDia',
      [alimOriginal],
      [alimOtroTel],
      ''
    );
    expect(syncAlim.conflictos).toHaveLength(1);
    expect(syncAlim.conflictos[0].tabla).toBe('registrosAlimentoDia');
    expect(syncAlim.merged).toHaveLength(1); // No los suma ni duplica
  });

  it('PARTE C: evalúa caída brusca respetando guía, excluye "Por verificar" y parciales, y monitorea 3 días', () => {
    const lotePosturaPico: Lote = {
      ...loteTest,
      id: 'lote-pico',
      fechaNacimiento: '2025-02-01', // ~30-31 semanas en sep 2025 (curva estable en pico de postura)
    };
    // 10 días base limpios (~90 % postura) del 2025-09-01 al 2025-09-10
    // más 1 día "Por verificar" (2025-09-11 con 1500 huevos > 1000 aves) que NO debe dañar la base
    const fechasBase = Array.from({ length: 10 }, (_, idx) => {
      const day = String(idx + 1).padStart(2, '0');
      return `2025-09-${day}`;
    });
    const recsBase: RecogidaHuevo[] = fechasBase.map((f, idx) => ({
      ...baseMeta(`r-b-${idx}`),
      loteId: lotePosturaPico.id,
      fecha: f,
      hora: '10:00',
      cantidad: 900, // 90 %
    }));
    const recPorVerificar: RecogidaHuevo = {
      ...baseMeta('r-pv'),
      loteId: lotePosturaPico.id,
      fecha: '2025-09-11',
      hora: '10:00',
      cantidad: 1500, // 150 % -> Por verificar!
      porVerificar: true,
    };
    const fechaCaida = '2025-09-12';
    const recCaida: RecogidaHuevo = {
      ...baseMeta('r-caida'),
      loteId: lotePosturaPico.id,
      fecha: fechaCaida,
      hora: '10:00',
      cantidad: 840, // 84 % -> caída > 4 pts respecto a ~90 % esperado ajustado por guía
    };

    const cierresSinHoy: CierreRecogidaLote[] = [...fechasBase, '2025-09-11'].map((f, idx) => ({
      ...baseMeta(`cie-${idx}`),
      loteId: lotePosturaPico.id,
      fecha: f,
      cerrado: true,
      cerradoHora: '17:00',
      cerradoPor: 'Admin',
      cerradoEn: `${f}T17:00:00.000Z`,
    }));

    const allRecs = [...recsBase, recPorVerificar, recCaida];
    const anParcial = computeLoteAnalytics(
      lotePosturaPico,
      [],
      [],
      [],
      [],
      [],
      [],
      [],
      [],
      [],
      [],
      DEFAULT_INVENTARIO_CONFIG,
      DEFAULT_COSTOS_PARAMETROS,
      [],
      [],
      undefined,
      undefined,
      undefined,
      {
        recogidasHuevo: allRecs,
        cierresRecogida: cierresSinHoy,
        alertasConfig: { ...DEFAULT_ALERTAS_CONFIG, horaCierreRecogidas: '17:00' },
        fechaReferencia: fechaCaida,
        horaActual: '11:00', // antes de hora de cierre y sin botón terminar
      }
    );

    // Mientras es parcial, NO debe disparar alertas de caída de postura
    expect(
      evaluateAlertasProductivasForLote({
        lote: lotePosturaPico,
        fecha: fechaCaida,
        produccionDias: anParcial.produccionDias,
        cierresRecogida: cierresSinHoy,
        fechaHoy: fechaCaida,
        horaActual: '11:00',
      })
    ).toHaveLength(0);

    // Al cerrar recogidas (o pasar hora límite), sí dispara alerta ROJA de caída brusca de postura
    const cierresConHoy: CierreRecogidaLote[] = [
      ...cierresSinHoy,
      {
        ...baseMeta('cie-hoy'),
        loteId: lotePosturaPico.id,
        fecha: fechaCaida,
        cerrado: true,
        cerradoHora: '15:00',
        cerradoPor: 'Admin',
        cerradoEn: `${fechaCaida}T15:00:00.000Z`,
      },
    ];
    expect(
      isDiaRecogidaCerrado({
        loteId: lotePosturaPico.id,
        fecha: fechaCaida,
        cierresRecogida: cierresConHoy,
        fechaHoy: fechaCaida,
        horaActual: '15:00',
      })
    ).toBe(true);

    const anCerrado = computeLoteAnalytics(
      lotePosturaPico,
      [],
      [],
      [],
      [],
      [],
      [],
      [],
      [],
      [],
      [],
      DEFAULT_INVENTARIO_CONFIG,
      DEFAULT_COSTOS_PARAMETROS,
      [],
      [],
      undefined,
      undefined,
      undefined,
      {
        recogidasHuevo: allRecs,
        cierresRecogida: cierresConHoy,
        alertasConfig: DEFAULT_ALERTAS_CONFIG,
        fechaReferencia: fechaCaida,
        horaActual: '15:00',
      }
    );

    const alertasHoy = evaluateAlertasProductivasForLote({
      lote: lotePosturaPico,
      fecha: fechaCaida,
      produccionDias: anCerrado.produccionDias,
      cierresRecogida: cierresConHoy,
      fechaHoy: fechaCaida,
      horaActual: '15:00',
    });
    const alertaPostura = alertasHoy.find((a) => a.tipo === 'caida_postura');
    expect(alertaPostura).toBeDefined();
    expect(alertaPostura!.nivel).toBe('rojo');
    expect(alertaPostura!.valorBase10d).toBeCloseTo(90, 2); // Excluyó el 150 % "Por verificar"!
    expect(alertaPostura!.caidaPuntos!).toBeGreaterThanOrEqual(4);

    // También verifica alerta de consumo de alimento (> 10 % caída) y mortalidad alta (> 2x guía)
    const prodExtra: RegistroDiarioProduccion[] = fechasBase.map((f, idx) => ({
      ...baseMeta(`pr-f-${idx}`),
      loteId: lotePosturaPico.id,
      fecha: f,
      mortalidad: 0,
      seleccion: 0,
      avesVendidasTrasladadas: 0,
      litrosAgua: 200,
      documentoEntradaAlimento: '',
      valorPorBulto: 0,
      bultosEntran: 0,
      consumoModo: 'kg',
      consumoCantidad: 110, // 110 g/ave
      bultosTrasladados: 0,
      huevosProducidos: 0,
      descarteCantidad: 0,
      descartePrecioPromedio: 0,
      descarteComprador: '',
      observaciones: '',
    }));
    prodExtra.push({
      ...prodExtra[0],
      ...baseMeta('pr-f-caida'),
      fecha: fechaCaida,
      consumoCantidad: 80, // -27 % consumo -> alerta consumo
      mortalidad: 10, // 1 % diario >> 2x guía -> alerta mortalidad alta
    });
    const anCompleto = computeLoteAnalytics(
      lotePosturaPico,
      [],
      prodExtra,
      [],
      [],
      [],
      [],
      [],
      [],
      [],
      [],
      DEFAULT_INVENTARIO_CONFIG,
      DEFAULT_COSTOS_PARAMETROS,
      [],
      [],
      undefined,
      undefined,
      undefined,
      {
        recogidasHuevo: allRecs,
        cierresRecogida: cierresConHoy,
        alertasConfig: DEFAULT_ALERTAS_CONFIG,
        fechaReferencia: fechaCaida,
        horaActual: '15:00',
      }
    );
    const alertasSanitarias = evaluateAlertasProductivasForLote({
      lote: lotePosturaPico,
      fecha: fechaCaida,
      produccionDias: anCompleto.produccionDias,
      cierresRecogida: cierresConHoy,
      fechaHoy: fechaCaida,
      horaActual: '15:00',
    });
    expect(alertasSanitarias.some((a) => a.tipo === 'consumo_alimento')).toBe(true);
    expect(alertasSanitarias.some((a) => a.tipo === 'mortalidad_alta')).toBe(true);

    // Seguimiento a 3 días: si al día siguiente recupera postura >= esperado - 2 pts -> "recuperado"
    const recRecup: RecogidaHuevo = {
      ...baseMeta('r-recup'),
      loteId: lotePosturaPico.id,
      fecha: '2025-09-13',
      hora: '10:00',
      cantidad: 910, // > 90 %
    };
    const anConRecup = computeLoteAnalytics(
      lotePosturaPico,
      [],
      [],
      [],
      [],
      [],
      [],
      [],
      [],
      [],
      [],
      DEFAULT_INVENTARIO_CONFIG,
      DEFAULT_COSTOS_PARAMETROS,
      [],
      [],
      undefined,
      undefined,
      undefined,
      {
        recogidasHuevo: [...allRecs, recRecup],
        cierresRecogida: [
          ...cierresConHoy,
          {
            ...baseMeta('cie-13'),
            loteId: lotePosturaPico.id,
            fecha: '2025-09-13',
            cerrado: true,
            cerradoHora: '17:00',
            cerradoPor: 'Admin',
            cerradoEn: '2025-09-13T17:00:00.000Z',
          },
        ],
        alertasConfig: DEFAULT_ALERTAS_CONFIG,
        fechaReferencia: '2025-09-14',
        horaActual: '17:00',
      }
    );
    const alertaObjeto: AlertaProductiva = {
      ...baseMeta('al-1'),
      loteId: lotePosturaPico.id,
      fecha: fechaCaida,
      tipo: 'caida_postura',
      nivel: 'rojo',
      estado: 'atendida',
      valorActual: alertaPostura!.valorActual,
      valorBase10d: alertaPostura!.valorBase10d,
      valorEsperado: alertaPostura!.valorEsperado,
      valorGuia: alertaPostura!.valorGuia,
      caidaPuntos: alertaPostura!.caidaPuntos,
      desviacionPct: null,
      diasBaseUsados: 10,
      checklist: {},
      accionTomada: 'Revisión de bebederos',
      accionFecha: fechaCaida,
      accionResponsable: 'Admin',
      seguimientoResultado: 'en_monitoreo',
    };
    const seg = evaluateSeguimientoAlerta3Dias({
      alerta: alertaObjeto,
      produccionDias: anConRecup.produccionDias,
      fechaHoy: '2025-09-14',
    });
    expect(seg.resultado).toBe('recuperado');
  });
});

describe('Utilidades de sincronización en la nube (Firebase Spark)', () => {
  it('evalúa alertas de cuota gratuita al 70%, 90% y excedida', () => {
    expect(
      evaluateCloudQuotaStatus({ readsToday: 1000, writesToday: 500, quotaExceededFlag: false }).level
    ).toBe('ok');
    expect(
      evaluateCloudQuotaStatus({ readsToday: 36000, writesToday: 100, quotaExceededFlag: false }).level
    ).toBe('warning_70');
    expect(
      evaluateCloudQuotaStatus({ readsToday: 100, writesToday: 18500, quotaExceededFlag: false }).level
    ).toBe('critical_90');
    expect(
      evaluateCloudQuotaStatus({ readsToday: 100, writesToday: 100, quotaExceededFlag: true }).level
    ).toBe('exceeded');
  });

  it('divide lotes de migración en máximo 400 documentos y pausa al tope diario de 15,000', () => {
    const items = Array.from({ length: 850 }, (_, i) => i);
    const batches = chunkIntoBatches(items, 400);
    expect(batches).toHaveLength(3);
    expect(batches[0]).toHaveLength(400);
    expect(batches[2]).toHaveLength(50);

    const plan = planMigrationBatches(20000, 1000, 15000, 400);
    expect(plan.allowedTodayDocs).toBe(14000);
    expect(plan.remainingForTomorrowDocs).toBe(6000);
    expect(plan.pausedByDailyCap).toBe(true);
    expect(plan.batchesToday).toBe(35);
  });

  it('compacta mutaciones repetidas en la cola offline conservando la más reciente por documento', () => {
    const raw: SyncOutboxItem[] = [
      {
        id: 'recogidasHuevo::r1',
        tableName: 'recogidasHuevo',
        docId: 'r1',
        granjaId: 'G1',
        action: 'upsert',
        queuedAt: '2025-09-10T10:00:00.000Z',
        attempts: 0,
      },
      {
        id: 'recogidasHuevo::r1',
        tableName: 'recogidasHuevo',
        docId: 'r1',
        granjaId: 'G1',
        action: 'delete',
        queuedAt: '2025-09-10T10:01:00.000Z',
        attempts: 0,
      },
      {
        id: 'ventasHuevo::v1',
        tableName: 'ventasHuevo',
        docId: 'v1',
        granjaId: 'G1',
        action: 'upsert',
        queuedAt: '2025-09-10T09:59:00.000Z',
        attempts: 0,
      },
    ];
    const coalesced = coalesceOutboxMutations(raw);
    expect(coalesced).toHaveLength(2);
    expect(coalesced.find((x) => x.docId === 'r1')?.action).toBe('delete');
  });

  it('construye documentos resumenes_semana por etapa con IDs deterministas', () => {
    const an = computeLoteAnalytics(
      loteTest,
      [],
      [],
      [],
      [],
      [],
      [],
      [],
      [],
      [],
      [],
      DEFAULT_INVENTARIO_CONFIG,
      DEFAULT_COSTOS_PARAMETROS
    );
    const docs = buildResumenSemanaDocsForLote({
      lote: loteTest,
      levanteSemanas: an.levanteSemanas,
      produccionSemanas: an.produccionSemanas,
      granjaId: 'ECOHUEV1',
      dispositivoId: 'dev-a',
      autor: 'Admin',
    });
    expect(Array.isArray(docs)).toBe(true);
    for (const d of docs) {
      expect(d.id).toMatch(/^res-lote-1-(lev|prod)-\d+$/);
    }
  });

  it('calcula saldos actuales desde el último cierre confirmado más movimientos posteriores', () => {
    const prodConc: ProductoConcentrado = {
      ...baseMeta('prod-1'),
      nombre: 'Postura Pico',
      fase: 'pico',
      marca: 'Finca',
      kgPorBulto: 40,
      stockMinimoBultos: 5,
      activo: true,
    };
    const cierrePrevio: CierreDiaBodega = {
      ...baseMeta('cie-1'),
      fecha: '2025-09-10',
      confirmado: true,
      sinVentas: false,
      saldoInicialHuevos: 0,
      entraHoyHuevos: 1000,
      vendidoHoyHuevos: 0,
      otrasSalidasHoyHuevos: 0,
      ajustesHoyHuevos: 0,
      saldoFinalHuevos: 1000,
      vendidoCOP: 0,
      ingresadoCOP: 0,
      porCobrarCOP: 0,
      saldoFinalPorCalidad: { AA: 600, A: 400 },
      saldoConcentradoPorProducto: { 'prod-1': { bultos: 10, kg: 400 } },
      notas: '',
    };
    const clasPosterior: ClasificacionHuevoDiaria = {
      ...baseMeta('clas-post'),
      loteId: loteTest.id,
      fecha: '2025-09-11',
      AAAA: 0,
      AAA: 0,
      AA: 300,
      A: 0,
      B: 0,
      C: 0,
      Congolo: 0,
      revolturaGrande: 0,
      revolturaMediana: 0,
      revolturaPequena: 0,
      problemaColor: 0,
      problemaCascara: 0,
      vencido: 0,
      roto: 0,
      observaciones: '',
    };
    const ventaPosterior: VentaHuevo = {
      ...baseMeta('ven-post'),
      fecha: '2025-09-11',
      clienteId: 'c1',
      clienteNombre: 'Tienda',
      numeroFactura: '01',
      serieDispositivo: '',
      items: [
        {
          calidad: 'A',
          cantidad: 150,
          unidad: 'huevos',
          cantidadHuevos: 150,
          precioPorUnidadCOP: 500,
          subtotalCOP: 75000,
        },
      ],
      totalHuevos: 150,
      subtotalVentaCOP: 75000,
      descuentoCOP: 0,
      totalCobrarCOP: 75000,
      formaPago: 'efectivo',
      valorPagadoInicialCOP: 75000,
      fechaLimitePago: null,
      fechaCancelacion: '2025-09-11',
      estado: 'pagada_cerrada',
      notas: '',
    };
    const alimPosterior: RegistroAlimentoDia = {
      ...baseMeta('lote-1_2025-09-11'),
      loteId: loteTest.id,
      fecha: '2025-09-11',
      hora: '07:00',
      etapa: 'produccion',
      productoConcentradoId: 'prod-1',
      consumoModo: 'bultos',
      consumoCantidad: 2,
      litrosAgua: 120,
      observaciones: '',
    };

    const res = computeSaldosDesdeUltimoCierre({
      cierresDia: [cierrePrevio],
      clasificaciones: [clasPosterior],
      recogidas: [],
      ventas: [ventaPosterior],
      otrasSalidas: [],
      ajustesBodega: [],
      productosConcentrado: [prodConc],
      movimientosConcentrado: [],
      registrosAlimentoDia: [alimPosterior],
      lotes: [loteTest],
    });

    expect(res.ultimoCierreFecha).toBe('2025-09-10');
    expect(res.saldoHuevosPorCalidad.AA).toBe(900);
    expect(res.saldoHuevosPorCalidad.A).toBe(250);
    expect(res.saldoHuevosTotal).toBe(1150);
    expect(res.saldoConcentradoPorProducto['prod-1'].bultos).toBe(8);
    expect(res.saldoConcentradoPorProducto['prod-1'].kg).toBe(320);
  });

  it('detecta numeración pendiente y formatea avisos breves de cambios remotos', () => {
    expect(isPendienteNumero(PENDIENTE_NUMERO_LABEL)).toBe(true);
    expect(isPendienteNumero('')).toBe(true);
    expect(isPendienteNumero('F-004')).toBe(false);

    const notice = formatRemoteChangeNotice(
      'recogidasHuevo',
      { autor: 'Juan Pérez (Operario)', loteId: loteTest.id },
      [loteTest],
      3
    );
    expect(notice).toBe('Juan Pérez registró la recogida 3 de Lote 3');

    const parity = computeMigrationParitySnapshot({
      lotes: [loteTest],
      recogidas: [{ ...baseMeta('r1'), loteId: loteTest.id, fecha: '2025-09-10', hora: '09:00', cantidad: 850 }],
      registrosProduccion: [],
      registrosLevante: [],
      movimientosConcentrado: [],
      ventas: [],
    });
    expect(parity.ok).toBe(true);
    expect(parity.preEggs).toBe(850);
  });

  it('impide quitarse a sí mismo el rol de Administrador o desactivarse cuando es el único administrador activo', () => {
    const admin1: FarmMember = {
      ...baseMeta('admin1@gmail.com'),
      email: 'admin1@gmail.com',
      nombre: 'Admin Uno',
      rol: 'Administrador',
      uid: 'u1',
      activo: true,
    };
    const operario1: FarmMember = {
      ...baseMeta('op1@gmail.com'),
      email: 'op1@gmail.com',
      nombre: 'Operario Uno',
      rol: 'Operario',
      uid: 'u2',
      activo: true,
    };
    const admin2Inactivo: FarmMember = {
      ...baseMeta('admin2@gmail.com'),
      email: 'admin2@gmail.com',
      nombre: 'Admin Inactivo',
      rol: 'Administrador',
      uid: 'u3',
      activo: false,
    };

    expect(countActiveAdmins([admin1, operario1, admin2Inactivo])).toBe(1);

    const selfDemote = validateFarmMemberChange({
      members: [admin1, operario1, admin2Inactivo],
      targetEmail: 'admin1@gmail.com',
      nextRol: 'Operario',
      nextActivo: true,
      currentUserEmail: 'admin1@gmail.com',
    });
    expect(selfDemote.ok).toBe(false);
    expect(selfDemote.error).toBe('La granja debe tener al menos un administrador.');

    const selfDeactivate = validateFarmMemberChange({
      members: [admin1, operario1],
      targetEmail: 'admin1@gmail.com',
      nextRol: 'Administrador',
      nextActivo: false,
      currentUserEmail: 'admin1@gmail.com',
    });
    expect(selfDeactivate.ok).toBe(false);
    expect(selfDeactivate.error).toBe('La granja debe tener al menos un administrador.');

    // Si existe otro administrador activo, sí permite cambiar el rol o desactivar
    const admin2Activo: FarmMember = { ...admin2Inactivo, activo: true };
    expect(countActiveAdmins([admin1, admin2Activo])).toBe(2);
    const allowedWhenTwoAdmins = validateFarmMemberChange({
      members: [admin1, admin2Activo, operario1],
      targetEmail: 'admin1@gmail.com',
      nextRol: 'Operario',
      nextActivo: true,
      currentUserEmail: 'admin1@gmail.com',
    });
    expect(allowedWhenTwoAdmins.ok).toBe(true);

    // Permite promover o desactivar a un operario
    const opChange = validateFarmMemberChange({
      members: [admin1, operario1],
      targetEmail: 'op1@gmail.com',
      nextRol: 'Operario',
      nextActivo: false,
      currentUserEmail: 'admin1@gmail.com',
    });
    expect(opChange.ok).toBe(true);
  });

  it('exige rol Administrador para herramientas de borrado y limpieza', () => {
    expect(() => assertAdminDeletionPermission('Administrador')).not.toThrow();
    expect(() => assertAdminDeletionPermission('Operario')).toThrow();
    expect(() =>
      summarizeDeletionForDay({ lotes: [loteTest] }, loteTest.id, '2025-09-10', 'Operario')
    ).toThrow();
    expect(() =>
      summarizeFactoryReset(
        { lotes: [loteTest] },
        {
          lotesYDiarios: true,
          ventasYFacturas: false,
          gastos: false,
          bodegas: false,
          clientes: false,
          reiniciarConsecutivos: false,
        },
        'Operario'
      )
    ).toThrow();
  });

  it('resume lotes antiguos o de ejemplo y planifica borrados por día, rango, lote completo y reinicio desde cero', () => {
    const loteEjemplo: Lote = {
      ...loteTest,
      id: 'lote-ex',
      numeroLote: 'Lote Ejemplo',
      esEjemplo: true,
    };
    const recogida1: RecogidaHuevo = {
      ...baseMeta('rec-d1'),
      loteId: loteTest.id,
      fecha: '2025-09-10',
      hora: '09:00',
      cantidad: 500,
    };
    const recogida2: RecogidaHuevo = {
      ...baseMeta('rec-d2'),
      loteId: loteTest.id,
      fecha: '2025-09-12',
      hora: '10:00',
      cantidad: 600,
    };
    const alim1: RegistroAlimentoDia = {
      ...baseMeta('lote-1_2025-09-10'),
      loteId: loteTest.id,
      fecha: '2025-09-10',
      hora: '07:00',
      etapa: 'produccion',
      productoConcentradoId: 'prod-1',
      consumoModo: 'bultos',
      consumoCantidad: 2,
      litrosAgua: 120,
      observaciones: '',
    };
    const prod1: RegistroDiarioProduccion = {
      ...baseMeta('prod-d1'),
      loteId: loteTest.id,
      fecha: '2025-09-10',
      mortalidad: 2,
      seleccion: 0,
      avesVendidasTrasladadas: 0,
      litrosAgua: 120,
      documentoEntradaAlimento: '',
      valorPorBulto: 0,
      bultosEntran: 0,
      consumoModo: 'bultos',
      consumoCantidad: 2,
      bultosTrasladados: 0,
      huevosProducidos: 500,
      descarteCantidad: 0,
      descartePrecioPromedio: 0,
      descarteComprador: '',
      observaciones: '',
    };
    const gastoEx: GastoGeneral = {
      ...baseMeta('g-ex'),
      esEjemplo: true,
      fecha: '2025-09-10',
      categoriaId: 'agua',
      descripcion: 'Demo',
      valorCOP: 50000,
      proveedor: 'Demo',
      formaPago: 'efectivo',
      loteIds: ['lote-ex'],
      revisadoPorAdmin: true,
    };
    const clienteReal: ClienteHuevo = {
      ...baseMeta('cli-real'),
      nombre: 'Tienda Real',
      telefono: '3000000000',
      notas: '',
    };

    const review = buildLotReviewSummaries({
      lotes: [loteTest, loteEjemplo],
      recogidasHuevo: [recogida1, recogida2],
      registrosAlimentoDia: [alim1],
      registrosProduccion: [prod1],
      gastosGenerales: [gastoEx],
    });
    expect(review).toHaveLength(2);
    const revReal = review.find((r) => r.loteId === loteTest.id)!;
    const revEx = review.find((r) => r.loteId === 'lote-ex')!;
    expect(revReal.recogidasCount).toBe(2);
    expect(revReal.alimentoCount).toBe(1);
    expect(revReal.avesCount).toBe(1);
    expect(revEx.esEjemplo).toBe(true);
    expect(revEx.gastosCount).toBe(1);

    // Borrar un día específico (2025-09-10)
    const dayPlan = summarizeDeletionForDay(
      {
        lotes: [loteTest],
        recogidasHuevo: [recogida1, recogida2],
        registrosAlimentoDia: [alim1],
        registrosProduccion: [prod1],
      },
      loteTest.id,
      '2025-09-10',
      'Administrador'
    );
    expect(dayPlan.idsByTable.recogidasHuevo).toEqual(['rec-d1']);
    expect(dayPlan.idsByTable.registrosAlimentoDia).toEqual(['lote-1_2025-09-10']);
    expect(dayPlan.idsByTable.registrosProduccion).toEqual(['prod-d1']);

    // Borrar rango 2025-09-10 .. 2025-09-12
    const rangePlan = summarizeDeletionForRange(
      {
        lotes: [loteTest],
        recogidasHuevo: [recogida1, recogida2],
      },
      loteTest.id,
      '2025-09-10',
      '2025-09-12',
      'Administrador'
    );
    expect(rangePlan.idsByTable.recogidasHuevo).toEqual(['rec-d1', 'rec-d2']);

    // Borrar lote de ejemplo completo + solo datos de ejemplo
    const exPlan = summarizeDeletionExampleData(
      {
        lotes: [loteTest, loteEjemplo],
        gastosGenerales: [gastoEx],
        clientesHuevo: [clienteReal],
      },
      'Administrador'
    );
    expect(exPlan.idsByTable.lotes).toEqual(['lote-ex']);
    expect(exPlan.idsByTable.gastosGenerales).toEqual(['g-ex']);
    expect(exPlan.idsByTable.clientesHuevo ?? []).toEqual([]);

    // Borrar lote completo real
    const lotPlan = summarizeDeletionForLots(
      {
        lotes: [loteTest, loteEjemplo],
        recogidasHuevo: [recogida1, recogida2],
        registrosAlimentoDia: [alim1],
      },
      [loteTest.id],
      'Administrador'
    );
    expect(lotPlan.idsByTable.lotes).toEqual([loteTest.id]);
    expect(lotPlan.idsByTable.recogidasHuevo).toHaveLength(2);

    // Reinicio desde cero: conserva clientes si no está marcado
    const resetPlan = summarizeFactoryReset(
      {
        lotes: [loteTest],
        recogidasHuevo: [recogida1],
        clientesHuevo: [clienteReal],
      },
      {
        lotesYDiarios: true,
        ventasYFacturas: true,
        gastos: true,
        bodegas: true,
        clientes: false,
        reiniciarConsecutivos: true,
      },
      'Administrador'
    );
    expect(resetPlan.idsByTable.lotes).toEqual([loteTest.id]);
    expect(resetPlan.idsByTable.clientesHuevo).toBeUndefined();
    expect(resetPlan.resetConsecutivos).toBe(true);
  });

  it('recalcula saldos de bodega, concentrado y cartera tras eliminar registros', () => {
    const clas1: ClasificacionHuevoDiaria = {
      ...baseMeta('cl-1'),
      loteId: loteTest.id,
      fecha: '2025-09-10',
      AAAA: 0,
      AAA: 0,
      AA: 300,
      A: 120,
      B: 0,
      C: 0,
      Congolo: 0,
      revolturaGrande: 0,
      revolturaMediana: 0,
      revolturaPequena: 0,
      problemaColor: 0,
      problemaCascara: 0,
      vencido: 0,
      roto: 0,
      observaciones: '',
    };
    const clas2: ClasificacionHuevoDiaria = {
      ...clas1,
      ...baseMeta('cl-2'),
      fecha: '2025-09-11',
      AA: 180,
      A: 0,
    };

    const clasAfter = applyIdsDeletionToArray([clas1, clas2], ['cl-2']);
    const bodegaRecalc = computeBodegaEstado([loteTest], clasAfter, [], [], [], [], '2025-09-11');
    expect(bodegaRecalc.totalSaldoActualHuevos).toBe(420);

    const prodConc: ProductoConcentrado = {
      ...baseMeta('pc-1'),
      nombre: 'Postura',
      fase: 'postura_1',
      marca: 'Italcol',
      kgPorBulto: 40,
      stockMinimoBultos: 5,
      activo: true,
    };
    const mov1: MovimientoConcentrado = {
      ...baseMeta('mc-1'),
      fecha: '2025-09-09',
      productoId: 'pc-1',
      tipo: 'entrada',
      cantidadBultos: 10,
      cantidadKg: 400,
      proveedor: 'Prov',
      numeroFactura: 'F-1',
      precioPorBultoCOP: 80000,
      totalCOP: 800000,
      precioPendiente: false,
      formaPago: 'efectivo',
      notas: '',
    };
    const alimConsum: RegistroAlimentoDia = {
      ...baseMeta('al-1'),
      loteId: loteTest.id,
      fecha: '2025-09-10',
      hora: '08:00',
      etapa: 'produccion',
      productoConcentradoId: 'pc-1',
      consumoModo: 'bultos',
      consumoCantidad: 3,
      litrosAgua: 150,
      observaciones: '',
    };
    const concAntes = computeConcentradoEstado([prodConc], [mov1], [], [], [loteTest], '2025-09-11', [
      alimConsum,
    ]);
    expect(concAntes.totalSaldoBultos).toBe(7);

    const alimAfter = applyIdsDeletionToArray([alimConsum], ['al-1']);
    const concDespues = computeConcentradoEstado([prodConc], [mov1], [], [], [loteTest], '2025-09-11', alimAfter);
    expect(concDespues.totalSaldoBultos).toBe(10);

    // Recalcular cartera al borrar un abono
    const ventaCred: VentaHuevo = {
      ...baseMeta('v-cred'),
      loteId: 'GRANJA',
      fecha: '2025-09-10',
      clienteId: 'cli-1',
      clienteNombre: 'Cliente Crédito',
      numeroFactura: '01',
      items: [calcularLineaVenta('AA', 2, 'bandejas_30', 15000)],
      totalHuevos: 60,
      subtotalVentaCOP: 30000,
      descuentoCOP: 0,
      totalCobrarCOP: 30000,
      formaPago: 'credito',
      valorPagadoInicialCOP: 0,
      notas: '',
    };
    const abono: CobroAbono = {
      ...baseMeta('ab-1'),
      ventaId: 'v-cred',
      clienteId: 'cli-1',
      loteId: 'GRANJA',
      numeroRecibo: '01',
      fecha: '2025-09-11',
      montoCOP: 12000,
      formaPago: 'efectivo',
      notas: '',
    };
    const ventasEstadoConAbono = computeVentasEstado([ventaCred], [abono], '2025-09-12', 15);
    expect(computeCarteraPorCliente(ventasEstadoConAbono, [])[0].saldoPorCobrarCOP).toBe(18000);

    const abonosAfter = applyIdsDeletionToArray([abono], ['ab-1']);
    const ventasEstadoSinAbono = computeVentasEstado([ventaCred], abonosAfter, '2025-09-12', 15);
    expect(computeCarteraPorCliente(ventasEstadoSinAbono, [])[0].saldoPorCobrarCOP).toBe(30000);
  });

  it('detecta cleanupVersion remoto mayor y fuerza purga anti-zombi al reconectar', () => {
    const stalePhone = checkCleanupVersionSync({
      localVersion: 2,
      remoteVersion: 4,
      isLocalCleanupInFlight: false,
    });
    expect(stalePhone.shouldPurgeLocal).toBe(true);
    expect(stalePhone.clearOutbox).toBe(true);
    expect(stalePhone.nextVersion).toBe(4);
    expect(stalePhone.noticeMsg).toBe('Se limpiaron datos en esta granja; se actualizó tu teléfono');

    const upToDatePhone = checkCleanupVersionSync({
      localVersion: 4,
      remoteVersion: 4,
      isLocalCleanupInFlight: false,
    });
    expect(upToDatePhone.shouldPurgeLocal).toBe(false);
    expect(upToDatePhone.clearOutbox).toBe(false);

    const initiatorPhone = checkCleanupVersionSync({
      localVersion: 3,
      remoteVersion: 4,
      isLocalCleanupInFlight: true,
    });
    expect(initiatorPhone.shouldPurgeLocal).toBe(false);
  });

  it('calcula y normaliza recogidas en panales (30) y huevos sueltos sin negativos ni decimales', () => {
    // 6 panales y 23 huevos = 203 huevos
    const res203 = normalizeRecogidaPanalesSueltos(6, 23);
    expect(res203).toEqual({ panales: 6, sueltos: 23, totalHuevos: 203 });

    // 0 panales y 35 sueltos -> 1 panal y 5 sueltos = 35 huevos
    const res35 = normalizeRecogidaPanalesSueltos(0, 35);
    expect(res35).toEqual({ panales: 1, sueltos: 5, totalHuevos: 35 });

    // Al editar 203 huevos -> 6 panales y 23 sueltos
    expect(decomposeRecogidaEnPanalesYSueltos(203)).toEqual({
      panales: 6,
      sueltos: 23,
      totalHuevos: 203,
    });

    // Rechaza negativos y decimales
    expect(normalizeRecogidaPanalesSueltos(-2, -5)).toEqual({
      panales: 0,
      sueltos: 0,
      totalHuevos: 0,
    });
    expect(parseNonNegativeIntInput('-12')).toBe(12);
    expect(parseNonNegativeIntInput('abc')).toBe(0);
    expect(parseNonNegativeIntInput('')).toBe(0);
  });

  it('registra historial automático con valor anterior/nuevo, formatea autoría y purga a los 90 días', () => {
    expect(cleanNombrePersona('Carlos Pérez (Operario)')).toBe('Carlos Pérez');
    expect(cleanNombrePersona('Alejandro (Administrador)')).toBe('Alejandro');

    const horaLocal = formatHora12CO(new Date(2026, 8, 10, 16, 32).toISOString());
    expect(horaLocal).toContain('4:32');
    expect(horaLocal).toContain('p.');

    // Autoría en tarjeta: creado y editado
    const editedRec: RecogidaHuevo = {
      ...baseMeta('rec-h1'),
      creadoPor: 'Carlos Pérez',
      editadoPor: 'Alejandro',
      editadoEn: new Date(2026, 8, 10, 16, 32).toISOString(),
      loteId: loteTest.id,
      fecha: '2026-09-10',
      hora: '08:00',
      cantidad: 203,
    };
    const autoriaEdited = formatRegistroAutoria(editedRec);
    expect(autoriaEdited).toContain('Creado por Carlos Pérez · editado por Alejandro a las 4:32');

    // Autoría solo creación (sin edición)
    const createdRec: RecogidaHuevo = {
      ...baseMeta('rec-h2'),
      creadoEn: new Date(2026, 8, 10, 9, 15).toISOString(),
      creadoPor: 'María Gómez',
      loteId: loteTest.id,
      fecha: '2026-09-10',
      hora: '09:15',
      cantidad: 180,
    };
    expect(formatRegistroAutoria(createdRec)).toContain('Creado por María Gómez · 9:15');

    // Draft de edición recogida: "Recogida Lote 3: 180 huevos pasó a 203"
    const draftEdit = buildHistorialCambioDraft({
      tabla: 'recogidasHuevo',
      accion: 'edito',
      record: { ...createdRec, cantidad: 203 },
      prevRecord: { ...createdRec, cantidad: 180 },
      context: { lotes: [loteTest] },
    });
    expect(draftEdit).not.toBeNull();
    expect(draftEdit?.tipoDato).toBe('recogida');
    expect(draftEdit?.resumenCorto).toBe('Recogida Lote 3: 180 huevos pasó a 203');
    expect(draftEdit?.contieneDinero).toBe(false);

    // Draft de gasto y precio marcan contieneDinero=true
    const draftGasto = buildHistorialCambioDraft({
      tabla: 'gastosGenerales',
      accion: 'creo',
      record: {
        ...baseMeta('g-hist'),
        fecha: '2026-09-10',
        categoriaId: 'agua',
        descripcion: 'Acueducto',
        valorCOP: 120000,
        formaPago: 'efectivo',
        loteIds: ['GRANJA'],
        revisadoPorAdmin: true,
      },
    });
    expect(draftGasto?.tipoDato).toBe('gasto');
    expect(draftGasto?.contieneDinero).toBe(true);
    expect(draftGasto?.resumenCorto).toContain('120.000');

    // Retención 90 días
    expect(getHistorialRetentionCutoffISO('2026-09-10')).toBe('2026-06-12');
    expect(isHistorialCambioVigente({ fecha: '2026-06-12', eliminadoEn: null }, '2026-09-10')).toBe(true);
    expect(isHistorialCambioVigente({ fecha: '2026-06-11', eliminadoEn: null }, '2026-09-10')).toBe(false);
  });

  it('muestra al Administrador todo el historial y restringe al Operario a sus cambios de hoy sin dinero', () => {
    const hoy = '2026-09-10';
    const entries: HistorialCambio[] = [
      {
        ...baseMeta('h-op-hoy'),
        fecha: hoy,
        hora: '09:00',
        fechaHoraISO: '2026-09-10T14:00:00.000Z',
        autorUid: 'uid-carlos',
        autorNombre: 'Carlos',
        autorRol: 'Operario',
        accion: 'creo',
        tipoDato: 'recogida',
        registroTabla: 'recogidasHuevo',
        registroId: 'r1',
        loteId: 'lote-1',
        loteNombre: 'Lote 3',
        resumenCorto: 'Recogida Lote 3: 203 huevos',
        detalleCompleto: 'Detalle recogida Carlos',
        valorAnterior: null,
        valorNuevo: '203 huevos',
        contieneDinero: false,
      },
      {
        ...baseMeta('h-op-ayer'),
        fecha: '2026-09-09',
        hora: '09:00',
        fechaHoraISO: '2026-09-09T14:00:00.000Z',
        autorUid: 'uid-carlos',
        autorNombre: 'Carlos',
        autorRol: 'Operario',
        accion: 'edito',
        tipoDato: 'alimento',
        registroTabla: 'registrosAlimentoDia',
        registroId: 'a1',
        loteId: 'lote-1',
        loteNombre: 'Lote 3',
        resumenCorto: 'Alimento Lote 3: 2 bultos pasó a 3 bultos',
        detalleCompleto: 'Detalle alimento ayer',
        valorAnterior: '2 bultos',
        valorNuevo: '3 bultos',
        contieneDinero: false,
      },
      {
        ...baseMeta('h-op-otro'),
        fecha: hoy,
        hora: '10:00',
        fechaHoraISO: '2026-09-10T15:00:00.000Z',
        autorUid: 'uid-maria',
        autorNombre: 'María',
        autorRol: 'Operario',
        accion: 'creo',
        tipoDato: 'recogida',
        registroTabla: 'recogidasHuevo',
        registroId: 'r2',
        loteId: 'lote-1',
        loteNombre: 'Lote 3',
        resumenCorto: 'Recogida Lote 3: 180 huevos',
        detalleCompleto: 'Detalle recogida María',
        valorAnterior: null,
        valorNuevo: '180 huevos',
        contieneDinero: false,
      },
      {
        ...baseMeta('h-op-dinero-filtrado'),
        fecha: hoy,
        hora: '10:30',
        fechaHoraISO: '2026-09-10T15:30:00.000Z',
        autorUid: 'uid-carlos',
        autorNombre: 'Carlos',
        autorRol: 'Operario',
        accion: 'creo',
        tipoDato: 'gasto',
        registroTabla: 'gastosGenerales',
        registroId: 'g1',
        loteId: null,
        loteNombre: null,
        resumenCorto: 'Gasto Transporte: $ 50.000',
        detalleCompleto: 'Con monto',
        valorAnterior: null,
        valorNuevo: '$ 50.000',
        contieneDinero: true,
      },
      {
        ...baseMeta('h-admin-precio'),
        fecha: hoy,
        hora: '11:00',
        fechaHoraISO: '2026-09-10T16:00:00.000Z',
        autorUid: 'uid-admin',
        autorNombre: 'Alejandro',
        autorRol: 'Administrador',
        accion: 'edito',
        tipoDato: 'precio',
        registroTabla: 'preciosCalidad',
        registroId: 'p1',
        loteId: null,
        loteNombre: null,
        resumenCorto: 'Precio AA: $ 500/huevo pasó a $ 550/huevo',
        detalleCompleto: 'Cambio precio',
        valorAnterior: '$ 500/huevo',
        valorNuevo: '$ 550/huevo',
        contieneDinero: true,
      },
      {
        ...baseMeta('h-expirada'),
        fecha: '2026-01-01', // > 90 días atrás
        hora: '05:00',
        fechaHoraISO: '2026-01-01T10:00:00.000Z',
        autorUid: 'uid-admin',
        autorNombre: 'Alejandro',
        autorRol: 'Administrador',
        accion: 'elimino',
        tipoDato: 'lote',
        registroTabla: 'lotes',
        registroId: 'l-old',
        loteId: 'l-old',
        loteNombre: 'Lote 1',
        resumenCorto: 'Lote 1 eliminado',
        detalleCompleto: 'Antiguo',
        valorAnterior: 'Lote 1',
        valorNuevo: 'Eliminado',
        contieneDinero: false,
      },
    ];

    // Administrador ve cambios de ambos roles (Carlos, María, Alejandro), excluyendo >90 días, ordenado más reciente primero
    const vistaAdmin = filterHistorialCambiosForRole({
      entries,
      rol: 'Administrador',
      hoy,
    });
    expect(vistaAdmin.map((e) => e.id)).toEqual([
      'h-admin-precio',
      'h-op-dinero-filtrado',
      'h-op-otro',
      'h-op-hoy',
      'h-op-ayer',
    ]);

    // Operario Carlos ve ÚNICAMENTE su cambio de hoy sin dinero
    const vistaOperario = filterHistorialCambiosForRole({
      entries,
      rol: 'Operario',
      actorUid: 'uid-carlos',
      actorNombre: 'Carlos',
      hoy,
    });
    expect(vistaOperario.map((e) => e.id)).toEqual(['h-op-hoy']);
    expect(vistaOperario.every((e) => !e.contieneDinero)).toBe(true);
  });
});

describe('PROMPT 22: clasificación de huevos por panales y sueltos', () => {
  it('calcula totales por fila, faltantes (1012 de 1050 => faltan 38 = 1p y 8s) y mantiene sin clasificar', () => {
    const draft = emptyClasificacionPanalesSueltosDraft();
    expect(draft.AAAA).toEqual({ panales: '0', sueltos: '0' });
    expect(draft.roto).toEqual({ panales: '0', sueltos: '0' });

    draft.AAAA = { panales: '0', sueltos: '14' };
    draft.AAA = { panales: '1', sueltos: '14' };
    draft.AA = { panales: '18', sueltos: '4' };
    draft.A = { panales: '12', sueltos: '24' };
    draft.B = { panales: '0', sueltos: '26' };

    const counts = clasificacionPanalesSueltosDraftToEggCounts(draft, 30);
    expect(counts.AAAA).toBe(14);
    expect(counts.AAA).toBe(44);
    expect(counts.AA).toBe(544);
    expect(counts.A).toBe(384);
    expect(counts.B).toBe(26);
    expect(counts.C).toBe(0);

    const loteMock: Lote = {
      ...loteTest,
      id: 'lote-clas-22',
      numeroLote: 'Lote 1',
    };

    const clasRec: ClasificacionHuevoDiaria = {
      ...baseMeta('clas-22'),
      loteId: loteMock.id,
      fecha: '2026-09-12',
      ...counts,
      observaciones: '',
    };

    const resumen = computeClasificacionDia(clasRec, loteMock, 1050);
    expect(resumen.totalProcesado).toBe(1012);
    expect(resumen.sinClasificar).toBe(38);

    const avance = computeClasificacionAvance(resumen.totalProcesado, 1050, 30);
    expect(avance.totalClasificado).toBe(1012);
    expect(avance.totalRecogido).toBe(1050);
    expect(avance.faltantesHuevos).toBe(38);
    expect(avance.faltantesPanales).toBe(1);
    expect(avance.faltantesSueltos).toBe(8);
    expect(avance.excedido).toBe(false);
    expect(avance.todoClasificado).toBe(false);
  });

  it('convierte automáticamente 30+ sueltos en panales, detecta todo clasificado o exceso y restaura guardados', () => {
    const autoConv = normalizeRecogidaPanalesSueltos(0, 35, 30);
    expect(autoConv).toEqual({ panales: 1, sueltos: 5, totalHuevos: 35 });

    const completo = computeClasificacionAvance(1050, 1050, 30);
    expect(completo.todoClasificado).toBe(true);
    expect(completo.excedido).toBe(false);
    expect(completo.faltantesHuevos).toBe(0);
    expect(completo.porcentaje).toBe(100);

    const excedido = computeClasificacionAvance(1060, 1050, 30);
    expect(excedido.excedido).toBe(true);
    expect(excedido.excedenteHuevos).toBe(10);
    expect(excedido.todoClasificado).toBe(false);

    const restored = clasificacionRecordToPanalesSueltosDraft(
      {
        AAAA: 14,
        AAA: 44,
        AA: 544,
        A: 384,
        B: 26,
      },
      30
    );
    expect(restored.AAAA).toEqual({ panales: '0', sueltos: '14' });
    expect(restored.AAA).toEqual({ panales: '1', sueltos: '14' });
    expect(restored.AA).toEqual({ panales: '18', sueltos: '4' });
    expect(restored.A).toEqual({ panales: '12', sueltos: '24' });
    expect(restored.B).toEqual({ panales: '0', sueltos: '26' });
    expect(restored.roto).toEqual({ panales: '0', sueltos: '0' });
  });
});

