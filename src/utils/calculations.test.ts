import { describe, expect, it } from 'vitest';
import {
  CierreDiaBodega,
  DEFAULT_COSTOS_PARAMETROS,
  DEFAULT_EGG_WEIGHTS,
  DEFAULT_INVENTARIO_CONFIG,
  Lote,
  ManejoSanitario,
  PedidoHuevo,
  RegistroDiarioLevante,
  RegistroDiarioProduccion,
  ClasificacionHuevoDiaria,
  ClienteHuevo,
  CobroAbono,
  CostoLevanteSemana,
  OtraSalidaHuevo,
  PrecioCalidadHuevo,
  VentaHuevo,
} from '../types/farm';
import {
  buildCierreWhatsAppText,
  buildPreciosPorUnidades,
  calcularLineaVenta,
  calcularTotalesVenta,
  computeAmortizacionAvesSemana,
  computeBodegaEstado,
  computeBodegaParaManana,
  computeCarteraPorCliente,
  computeCierresEstado,
  computeClasificacionDia,
  computeCostosLevante,
  computeCostosProduccion,
  computeFarmWeightedAvgCostCOP,
  computeLoteAnalytics,
  computeResumenDinero,
  computeSaldoHuevosPorCalidad,
  computeVentasEstado,
  convertirPrecioEntreUnidades,
  convertirUnidadAHuevos,
  getPrecioPorUnidadDesdeVigente,
  getPreciosProgramadosFuturos,
  getPrecioVigentePorCalidad,
  mergeSyncCollection,
  verifyBodegaMigrationParity,
} from './calculations';
import { decomposePanalesYHuevos, formatPanalesYHuevos } from './formatters';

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

describe('Motor de cálculos de Granja Contable', () => {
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
        fechaEntrega: fechaManana,
        clienteId: 'cli-1',
        clienteNombre: 'Cliente Mañana',
        items: [
          { calidad: 'AAA', cantidadHuevos: 300 },
          { calidad: 'AA', cantidadHuevos: 2000 },
        ],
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
});
