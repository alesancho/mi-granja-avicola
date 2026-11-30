import { ISA_BROWN_GUIA_LEVANTE, ISA_BROWN_GUIA_PRODUCCION } from './isaBrownGuide';
import {
  AlertaProductiva,
  CierreRecogidaLote,
  ClasificacionHuevoDiaria,
  ClienteHuevo,
  CobroAbono,
  CostoLevanteSemana,
  CostoProduccionSemana,
  DEFAULT_COSTOS_PARAMETROS,
  DEFAULT_EGG_WEIGHTS,
  DEFAULT_INVENTARIO_CONFIG,
  GastoGeneral,
  GastoRecurrente,
  Lote,
  ManejoSanitario,
  MovimientoConcentrado,
  MovimientoInventario,
  OtraSalidaHuevo,
  PrecioCalidadHuevo,
  ProductoConcentrado,
  RecogidaHuevo,
  RegistroAlimentoDia,
  RegistroDiarioLevante,
  RegistroDiarioProduccion,
  SalidaHuevo,
  UserProfile,
  VentaHuevo,
  VentaSemanal,
} from '../types/farm';
import { CALIDADES_VENTA_HUEVO, DEFAULT_PRECIOS_HUEVO_COP } from '../utils/calculations';
import { addDaysISO } from '../utils/formatters';
import { generateUUID } from '../utils/hlc';

export const DEFAULT_USERS: UserProfile[] = [
  { id: 'u-admin', nombre: 'Alejandro Sánchez', rol: 'Administrador', pin: '1234' },
  { id: 'u-operario', nombre: 'Operario Galpón 1', rol: 'Operario', pin: '0000' },
];

export interface FullDatasetBundle {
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
  clientesHuevo: ClienteHuevo[];
  preciosCalidad: PrecioCalidadHuevo[];
  ventasHuevo: VentaHuevo[];
  cobrosAbono: CobroAbono[];
  otrasSalidasHuevo: OtraSalidaHuevo[];
  productosConcentrado: ProductoConcentrado[];
  movimientosConcentrado: MovimientoConcentrado[];
  gastosGenerales: GastoGeneral[];
  gastosRecurrentes: GastoRecurrente[];
  recogidasHuevo: RecogidaHuevo[];
  cierresRecogida: CierreRecogidaLote[];
  registrosAlimentoDia: RegistroAlimentoDia[];
  alertasProductivas: AlertaProductiva[];
}

export function createExampleDataset(granjaId: string, dispositivoId: string): FullDatasetBundle {
  const nowISO = new Date().toISOString();
  const baseMs = Date.now() - 100000;
  let seq = 1;
  const meta = (autor: string) => {
    seq += 1;
    const hlc = `${String(baseMs + seq).padStart(13, '0')}-0000-${dispositivoId}`;
    return {
      id: generateUUID(),
      granjaId,
      dispositivoId,
      creadoEn: nowISO,
      actualizadoEn: hlc,
      eliminadoEn: null,
      autor,
      esEjemplo: true,
    };
  };

  const autorAdmin = 'Alejandro Sánchez (Administrador)';
  const autorOperario = 'Operario Galpón 1 (Operario)';

  const loteId = generateUUID();
  const fechaNacimiento = '2025-04-15'; // 15/04/2025

  const loteEjemplo: Lote = {
    ...meta(autorAdmin),
    id: loteId,
    razonSocial: 'Granja Eco Huevos',
    lineaGenetica: 'Isa Brown',
    numeroLote: 'Lote 3',
    fechaNacimiento,
    pollitasRecibidas: 1020,
    avesEncasetadasManual: null,
    directorProduccion: 'Alejandro Sánchez',
    granjaLevante: 'Granja Eco Huevos — Levante',
    granjaProduccion: 'Granja Eco Huevos — Producción',
    localizacion: 'Arauca, Quimbaya',
    altitud: '1.001-1.400',
    numeroGalpon: '1',
    tipoAlojamiento: 'Piso de tierra',
    programaLuz: 'Luz natural + estímulo semana 18 (16 h)',
    equipoComederosBebederos: 'Comederos de plato manuales',
    marcaAlimento: 'Italcol Ponedoras',
    presentacionAlimento: 'bulto_40',
    semanaTrasladoProduccion: 18,
    servicioTecnico: 'Viviana Rocío Rojas',
    pesosHuevoConfig: { ...DEFAULT_EGG_WEIGHTS },
  };

  // Módulo 2: Calendario sanitario de ejemplo (días 8, 9, 21 + refuerzos)
  const manejosSanitarios: ManejoSanitario[] = [
    {
      ...meta(autorAdmin),
      loteId,
      diaVida: 8,
      fechaEjecutada: addDaysISO(fechaNacimiento, 7),
      descripcion: 'Newcastle + Bronquitis',
      via: 'agua',
      dosisPedir: '1.000 dosis',
      proveedorEjecutante: 'Viviana Rocío Rojas',
      identificacionProducto: 'Nobilis Ma5+Clone30 · Lote NB-44',
      jornales: 1,
      costoLote: 120000,
      observaciones: 'Aplicada en agua de bebida primera hora',
    },
    {
      ...meta(autorAdmin),
      loteId,
      diaVida: 9,
      fechaEjecutada: addDaysISO(fechaNacimiento, 8),
      descripcion: 'Gumboro',
      via: 'agua',
      dosisPedir: '1.000 dosis',
      proveedorEjecutante: 'Viviana Rocío Rojas',
      identificacionProducto: 'Bursine 2 · Lote GM-12',
      jornales: 1,
      costoLote: 110000,
      observaciones: '',
    },
    {
      ...meta(autorAdmin),
      loteId,
      diaVida: 21,
      fechaEjecutada: addDaysISO(fechaNacimiento, 20),
      descripcion: 'Refuerzo Newcastle + Viruela',
      via: 'ocular',
      dosisPedir: '1.000 dosis',
      proveedorEjecutante: 'Equipo Granja',
      identificacionProducto: 'Lote RV-89',
      jornales: 2,
      costoLote: 185000,
      observaciones: 'Vía ocular y pico según protocolo',
    },
    {
      ...meta(autorAdmin),
      loteId,
      diaVida: 185,
      fechaEjecutada: null,
      descripcion: 'Desparasitación y refuerzo vitamínico',
      via: 'agua',
      dosisPedir: '1 frasco 1L',
      proveedorEjecutante: 'Viviana Rocío Rojas',
      identificacionProducto: 'Pendiente compra',
      jornales: 1,
      costoLote: 95000,
      observaciones: 'Programado en postura',
    },
  ];

  // Módulo 3: 18 semanas completas de Levante (días 1..126)
  const registrosLevante: RegistroDiarioLevante[] = [];
  const movimientosInventario: MovimientoInventario[] = [
    {
      ...meta(autorOperario),
      loteId,
      fecha: fechaNacimiento,
      categoria: 'bandeja_normal',
      tipoMovimiento: 'entrada',
      cantidad: 500,
      numeroDocumento: 'INV-001',
      valorVentaSacosCOP: 0,
      observaciones: 'Stock inicial bandejas 30 huevos',
    },
    {
      ...meta(autorOperario),
      loteId,
      fecha: fechaNacimiento,
      categoria: 'bandeja_jumbo',
      tipoMovimiento: 'entrada',
      cantidad: 60,
      numeroDocumento: 'INV-002',
      valorVentaSacosCOP: 0,
      observaciones: 'Stock inicial bandejas jumbo',
    },
  ];

  const prodConcLevante: ProductoConcentrado = {
    ...meta(autorAdmin),
    nombre: 'Italcol Levante',
    fase: 'levante',
    marca: 'Italcol',
    kgPorBulto: 40,
    stockMinimoBultos: 8,
    activo: true,
  };
  const prodConcPostura: ProductoConcentrado = {
    ...meta(autorAdmin),
    nombre: 'Italcol Ponedoras Fase 1',
    fase: 'postura_1',
    marca: 'Italcol',
    kgPorBulto: 40,
    stockMinimoBultos: 15,
    activo: true,
  };
  const productosConcentrado: ProductoConcentrado[] = [prodConcLevante, prodConcPostura];
  const movimientosConcentrado: MovimientoConcentrado[] = [];
  const recogidasHuevo: RecogidaHuevo[] = [];
  const cierresRecogida: CierreRecogidaLote[] = [];
  const registrosAlimentoDia: RegistroAlimentoDia[] = [];
  const alertasProductivas: AlertaProductiva[] = [];

  let avesVivas = 1020;
  let alimentoSaldoKg = 0;
  const diasConMortalidad = new Set([2, 4, 6, 9, 12, 18, 25, 34, 42, 55, 68, 82, 95, 110, 121]);
  const diasConSeleccion = new Set([14, 49, 98]);

  for (let dia = 1; dia <= 126; dia++) {
    const fecha = addDaysISO(fechaNacimiento, dia - 1);
    const semana = Math.ceil(dia / 7);
    const guia = ISA_BROWN_GUIA_LEVANTE[semana - 1];

    const mortalidad = diasConMortalidad.has(dia) ? 1 : 0;
    const seleccion = diasConSeleccion.has(dia) ? 1 : 0;
    avesVivas = Math.max(0, avesVivas - mortalidad - seleccion);

    const factor = 0.99 + ((dia % 5) - 2) * 0.006;
    const consumoKg = Number(((avesVivas * guia.consumoGAveDia * factor) / 1000).toFixed(2));

    let bultosEntran = 0;
    let docEntrada = '';
    let valorBulto = 0;
    if (dia === 1 || alimentoSaldoKg - consumoKg < 160) {
      bultosEntran = semana <= 6 ? 12 : 25;
      docEntrada = `REM-L${String(semana).padStart(2, '0')}${dia}`;
      valorBulto = semana <= 6 ? 94000 : semana <= 12 ? 89000 : 85000;
      alimentoSaldoKg += bultosEntran * 40;
      movimientosConcentrado.push({
        ...meta(autorAdmin),
        fecha,
        productoId: prodConcLevante.id,
        tipo: 'entrada',
        cantidadBultos: bultosEntran,
        cantidadKg: bultosEntran * 40,
        proveedor: 'Distrigranja del Quindío',
        numeroFactura: docEntrada,
        precioPorBultoCOP: valorBulto,
        totalCOP: bultosEntran * valorBulto,
        precioPendiente: false,
        formaPago: 'transferencia',
        notas: 'Compra alimento levante',
      });
    }
    alimentoSaldoKg -= consumoKg;

    const litrosAgua = Math.round(consumoKg * (1.98 + (dia % 4) * 0.04));
    const esDiaPesaje = dia % 7 === 0;
    const pesoPromedioG = esDiaPesaje
      ? Math.round(guia.pesoObjetivoG * (semana >= 15 ? 1.01 : 0.995))
      : null;
    const uniformidadPct = esDiaPesaje ? (semana < 6 ? 82 : semana < 12 ? 86 : 89) : null;

    registrosLevante.push({
      ...meta(autorOperario),
      loteId,
      fecha,
      mortalidad,
      seleccion,
      avesVendidasTrasladadas: 0,
      litrosAgua,
      documentoEntradaAlimento: docEntrada,
      valorPorBulto: valorBulto,
      bultosEntran,
      consumoModo: 'kg',
      consumoCantidad: consumoKg,
      productoConcentradoId: prodConcLevante.id,
      bultosTrasladados: 0,
      pesoPromedioG,
      uniformidadPct,
      observaciones: esDiaPesaje ? `Pesaje muestra semana ${semana}` : '',
    });

    registrosAlimentoDia.push({
      ...meta(autorOperario),
      id: `mig-ali-${loteId}-${fecha}`,
      loteId,
      fecha,
      hora: '07:00',
      etapa: 'levante',
      productoConcentradoId: prodConcLevante.id,
      consumoModo: 'kg',
      consumoCantidad: consumoKg,
      litrosAgua,
      observaciones: '',
    });
  }

  // Costos de levante de ejemplo (S1 y gastos fijos semanales para calcular valor pollona)
  const costosLevante: CostoLevanteSemana[] = [];
  for (let sem = 1; sem <= 18; sem++) {
    costosLevante.push({
      ...meta(autorAdmin),
      loteId,
      semana: sem,
      alistamiento: sem === 1 ? 650000 : 0,
      pollitas: sem === 1 ? 4590000 : 0, // ~4.500 COP/pollita
      tratamientos: sem === 4 ? 85000 : 0,
      fumigacionDesinfeccion: sem === 1 ? 140000 : 0,
      laboratorioControlInmune: 0,
      manoObraNomina: 420000,
      horasExtras: 0,
      manoObraTemporal: 0,
      canonArriendoDepreciacion: 180000,
      gasCalefaccion: sem <= 4 ? 190000 : 0,
      gastosComunes: 45000,
      agua: 35000,
      electricidad: 65000,
      telefonoInternet: 20000,
      varios: 30000,
      observaciones: sem === 1 ? 'Ingreso pollitas Isa Brown y alistamiento' : '',
    });
  }

  // Módulo 4 y 5: 8 semanas de Producción (S19..S26, días 127..182)
  const registrosProduccion: RegistroDiarioProduccion[] = [];
  const clasificacionesHuevo: ClasificacionHuevoDiaria[] = [];
  const salidasHuevo: SalidaHuevo[] = [];
  const costosProduccion: CostoProduccionSemana[] = [];
  const ventasSemanales: VentaSemanal[] = [];

  const diasMortProd = new Set([132, 145, 159, 171, 180]);
  let saldoHuevosAcum = 0;

  const clientesHuevo: ClienteHuevo[] = [
    {
      ...meta(autorAdmin),
      nombre: 'Distribuidora Avícola Quimbaya',
      telefono: '311 452 8890',
      notas: 'Cliente mayorista semanal (precio especial AA)',
      preciosEspeciales: {
        AA: {
          precioPorHuevoCOP: 445,
          precioBandejaCOP: 13350,
          precioDocenaCOP: 5340,
          fechaVigencia: addDaysISO(fechaNacimiento, 130),
          actualizadoEn: `${String(baseMs + seq + 1).padStart(13, '0')}-0000-${dispositivoId}`,
        },
      },
    },
    {
      ...meta(autorAdmin),
      nombre: 'Mercado Campesino Armenia',
      telefono: '315 678 1234',
      notas: 'Entrega los sábados',
    },
    {
      ...meta(autorAdmin),
      nombre: 'Tiendas El Cafetal',
      telefono: '320 901 4455',
      notas: 'Crédito a 15 días',
    },
  ];

  const preciosCalidad: PrecioCalidadHuevo[] = CALIDADES_VENTA_HUEVO.map((cat) => {
    const h = DEFAULT_PRECIOS_HUEVO_COP[cat.key];
    return {
      ...meta(autorAdmin),
      calidad: cat.key,
      precioPorHuevoCOP: h,
      precioBandejaCOP: h * 30,
      precioDocenaCOP: h * 12,
      precioAnteriorPorHuevoCOP: null,
      fechaVigencia: addDaysISO(fechaNacimiento, 126),
      origen: 'manual' as const,
      notas: 'Lista inicial postura',
    };
  });

  const ventasHuevo: VentaHuevo[] = [];
  const cobrosAbono: CobroAbono[] = [];
  const otrasSalidasHuevo: OtraSalidaHuevo[] = [];

  let saldoPosturaKg = 0;

  for (let dia = 127; dia <= 182; dia++) {
    const fecha = addDaysISO(fechaNacimiento, dia - 1);
    const semana = Math.ceil(dia / 7);
    const guia =
      ISA_BROWN_GUIA_PRODUCCION.find((g) => g.semana === semana) || ISA_BROWN_GUIA_PRODUCCION[1];

    const mortalidad = diasMortProd.has(dia) ? 1 : 0;
    const seleccion = dia === 165 ? 1 : 0;
    avesVivas = Math.max(0, avesVivas - mortalidad - seleccion);

    const prodVar = ((dia % 7) - 3) * 0.4;
    const pctProd = Math.min(97.5, Math.max(4, guia.pctProduccion + prodVar));
    const huevosProducidos = Math.round((avesVivas * pctProd) / 100);
    saldoHuevosAcum += huevosProducidos;

    const factorConsumo = 0.99 + ((dia % 3) - 1) * 0.01;
    const consumoKg = Number(((avesVivas * guia.consumoGAveDia * factorConsumo) / 1000).toFixed(2));

    let bultosEntran = 0;
    let docEntrada = '';
    let valorBulto = 0;
    if (dia === 127 || saldoPosturaKg - consumoKg < 240) {
      bultosEntran = 30;
      docEntrada = `FAC-P${dia}`;
      valorBulto = 86000;
      saldoPosturaKg += bultosEntran * 40;
      movimientosConcentrado.push({
        ...meta(autorAdmin),
        fecha,
        productoId: prodConcPostura.id,
        tipo: 'entrada',
        cantidadBultos: bultosEntran,
        cantidadKg: bultosEntran * 40,
        proveedor: 'Distrigranja del Quindío',
        numeroFactura: docEntrada,
        precioPorBultoCOP: valorBulto,
        totalCOP: bultosEntran * valorBulto,
        precioPendiente: false,
        formaPago: 'credito',
        notas: 'Compra alimento postura',
      });
    }
    saldoPosturaKg -= consumoKg;

    const litrosAgua = Math.round(consumoKg * 2.05);
    const esDiaPesaje = dia % 7 === 0;

    registrosProduccion.push({
      ...meta(autorOperario),
      loteId,
      fecha,
      mortalidad,
      seleccion,
      avesVendidasTrasladadas: 0,
      litrosAgua,
      documentoEntradaAlimento: docEntrada,
      valorPorBulto: valorBulto,
      bultosEntran,
      consumoModo: 'kg',
      consumoCantidad: consumoKg,
      productoConcentradoId: prodConcPostura.id,
      bultosTrasladados: 0,
      huevosProducidos,
      descarteCantidad: 0,
      descartePrecioPromedio: 0,
      descarteComprador: '',
      pesoPromedioG: esDiaPesaje ? Math.round(guia.pesoAveG * 1.004) : null,
      uniformidadPct: esDiaPesaje ? 89 : null,
      observaciones: esDiaPesaje ? `Control postura S${semana}` : '',
    });

    const recogidaManana = Math.round(huevosProducidos * 0.65);
    const recogidaTarde = Math.max(0, huevosProducidos - recogidaManana);
    recogidasHuevo.push({
      ...meta(autorOperario),
      loteId,
      fecha,
      hora: '09:30',
      cantidad: recogidaManana,
      porVerificar: false,
      verificadoNota: '',
    });
    if (recogidaTarde > 0) {
      recogidasHuevo.push({
        ...meta(autorOperario),
        loteId,
        fecha,
        hora: '15:30',
        cantidad: recogidaTarde,
        porVerificar: false,
        verificadoNota: '',
      });
    }
    cierresRecogida.push({
      ...meta(autorOperario),
      id: `mig-cie-${loteId}-${fecha}`,
      loteId,
      fecha,
      cerrado: true,
      cerradoHora: '17:00',
      cerradoPor: autorOperario,
    });
    registrosAlimentoDia.push({
      ...meta(autorOperario),
      id: `mig-ali-${loteId}-${fecha}`,
      loteId,
      fecha,
      hora: '07:30',
      etapa: 'produccion',
      productoConcentradoId: prodConcPostura.id,
      consumoModo: 'kg',
      consumoCantidad: consumoKg,
      litrosAgua,
      observaciones: '',
    });

    const sinClasif = dia % 4 === 0 ? 4 : 0;
    const aClasificar = Math.max(0, huevosProducidos - sinClasif);
    const cAAAA = Math.floor(aClasificar * (semana >= 24 ? 0.04 : 0.01));
    const cAAA = Math.floor(aClasificar * (semana >= 24 ? 0.16 : 0.05));
    const cAA = Math.floor(aClasificar * (semana >= 23 ? 0.42 : 0.25));
    const cA = Math.floor(aClasificar * (semana >= 23 ? 0.24 : 0.35));
    const cB = Math.floor(aClasificar * (semana >= 23 ? 0.06 : 0.2));
    const cC = Math.floor(aClasificar * (semana >= 23 ? 0.02 : 0.07));
    const cCongolo = Math.floor(aClasificar * 0.01);
    const cRevG = Math.floor(aClasificar * 0.01);
    const cRevM = Math.floor(aClasificar * 0.015);
    const cRevP = Math.floor(aClasificar * 0.005);
    const cColor = Math.floor(aClasificar * 0.005);
    const cCascara = Math.floor(aClasificar * 0.005);
    const sumParcial =
      cAAAA + cAAA + cAA + cA + cB + cC + cCongolo + cRevG + cRevM + cRevP + cColor + cCascara;
    const resto = Math.max(0, aClasificar - sumParcial);
    const cRoto = Math.min(2, resto);
    const cAAFinal = cAA + Math.max(0, resto - cRoto);

    clasificacionesHuevo.push({
      ...meta(autorOperario),
      loteId,
      fecha,
      AAAA: cAAAA,
      AAA: cAAA,
      AA: cAAFinal,
      A: cA,
      B: cB,
      C: cC,
      Congolo: cCongolo,
      revolturaGrande: cRevG,
      revolturaMediana: cRevM,
      revolturaPequena: cRevP,
      problemaColor: cColor,
      problemaCascara: cCascara,
      vencido: 0,
      roto: cRoto,
      observaciones: '',
    });

    if (semana >= 20 && dia % 3 === 0 && saldoHuevosAcum >= 600) {
      const bandejasAA = Math.min(35, Math.floor((saldoHuevosAcum - 300) / 30));
      const bandejasA = 15;
      const cliIdx = ventasHuevo.length % 3;
      const cli = clientesHuevo[cliIdx];
      const items: VentaHuevo['items'] = [
        {
          calidad: 'AA',
          cantidad: bandejasAA,
          unidad: 'bandejas_30' as const,
          cantidadHuevos: bandejasAA * 30,
          precioPorUnidadCOP: 460 * 30,
          subtotalCOP: bandejasAA * 460 * 30,
        },
        {
          calidad: 'A' as const,
          cantidad: bandejasA,
          unidad: 'bandejas_30' as const,
          cantidadHuevos: bandejasA * 30,
          precioPorUnidadCOP: 420 * 30,
          subtotalCOP: bandejasA * 420 * 30,
        },
      ];
      if (semana >= 24) {
        items.push({
          calidad: 'AAA' as const,
          cantidad: 8,
          unidad: 'bandejas_30' as const,
          cantidadHuevos: 240,
          precioPorUnidadCOP: 500 * 30,
          subtotalCOP: 8 * 500 * 30,
        });
      }
      const totalHuevos = items.reduce((a, b) => a + b.cantidadHuevos, 0);
      const subtotalVentaCOP = items.reduce((a, b) => a + b.subtotalCOP, 0);
      const esCredito = cliIdx === 2 && dia >= 156;
      const pagadoInicial = esCredito ? Math.round(subtotalVentaCOP * 0.4) : subtotalVentaCOP;
      const ventaId = generateUUID();

      const numSeqFactura = String(ventasHuevo.length + 1).padStart(2, '0');
      ventasHuevo.push({
        ...meta(autorAdmin),
        id: ventaId,
        loteId,
        fecha,
        horaCreacion: '09:30',
        clienteId: cli.id,
        clienteNombre: cli.nombre,
        numeroFactura: numSeqFactura,
        serieDispositivo: '',
        items,
        totalHuevos,
        subtotalVentaCOP,
        descuentoCOP: 0,
        totalCobrarCOP: subtotalVentaCOP,
        formaPago: esCredito ? 'credito' : dia % 2 === 0 ? 'transferencia' : 'efectivo',
        valorPagadoInicialCOP: pagadoInicial,
        fechaLimitePago: esCredito ? addDaysISO(fecha, 15) : null,
        fechaCancelacion: esCredito ? null : fecha,
        estado: esCredito ? 'pendiente' : 'pagada_cerrada',
        notas: esCredito ? 'Pago parcial a 15 días' : 'Pagado al entregar',
      });

      if (esCredito && dia === 156) {
        cobrosAbono.push({
          ...meta(autorAdmin),
          ventaId,
          clienteId: cli.id,
          loteId,
          numeroRecibo: String(cobrosAbono.length + 1).padStart(2, '0'),
          serieDispositivo: '',
          fecha: addDaysISO(fecha, 4),
          montoCOP: 150000,
          formaPago: 'transferencia',
          notas: 'Abono transferencia Bancolombia',
        });
      }

      saldoHuevosAcum -= totalHuevos;
    }
  }

  otrasSalidasHuevo.push(
    {
      ...meta(autorOperario),
      loteId,
      fecha: addDaysISO(fechaNacimiento, 170),
      calidad: 'problemaCascara',
      cantidad: 2,
      unidad: 'bandejas_30',
      cantidadHuevos: 60,
      motivo: 'consumo_propio',
      notas: 'Consumo personal finca',
    },
    {
      ...meta(autorAdmin),
      loteId,
      fecha: addDaysISO(fechaNacimiento, 178),
      calidad: 'AA',
      cantidad: 1,
      unidad: 'bandejas_30',
      cantidadHuevos: 30,
      motivo: 'regalo',
      notas: 'Atención vecinos de vereda',
    }
  );

  for (let sem = 19; sem <= 26; sem++) {
    costosProduccion.push({
      ...meta(autorAdmin),
      loteId,
      semana: sem,
      esMensual: false,
      materiaPrima: 0,
      gastosPersonal: 520000,
      honorarios: 110000,
      impuestos: 35000,
      arrendamientos: 210000,
      serviciosPublicos: 115000,
      gastosLegales: 0,
      mantenimientoReparaciones: 45000,
      adecuacionInstalaciones: 0,
      gastosViaje: 25000,
      depreciaciones: 90000,
      vacunasMedicamentos: sem === 21 ? 95000 : 0,
      diversos: 40000,
      observaciones: `Costos fijos semana ${sem}`,
    });
  }

  const gastosGenerales: GastoGeneral[] = [
    {
      ...meta(autorAdmin),
      fecha: addDaysISO(fechaNacimiento, 174),
      categoriaId: 'transporte',
      descripcion: 'Flete reparto huevos Armenia y Calarcá',
      valorCOP: 65000,
      proveedor: 'Camioneta Vereda',
      formaPago: 'efectivo',
      loteIds: ['GRANJA'],
      fotoComprobanteDataUrl: null,
      revisadoPorAdmin: true,
    },
    {
      ...meta(autorAdmin),
      fecha: addDaysISO(fechaNacimiento, 177),
      categoriaId: 'agua',
      descripcion: 'Factura acueducto rural mes',
      valorCOP: 92000,
      proveedor: 'Acueducto Veredal',
      formaPago: 'transferencia',
      loteIds: ['GRANJA'],
      fotoComprobanteDataUrl: null,
      revisadoPorAdmin: true,
    },
    {
      ...meta(autorAdmin),
      fecha: addDaysISO(fechaNacimiento, 179),
      categoriaId: 'veterinario',
      descripcion: 'Visita control postura y necropsia',
      valorCOP: 140000,
      proveedor: 'Dr. Julián Restrepo',
      formaPago: 'transferencia',
      loteIds: [loteId],
      fotoComprobanteDataUrl: null,
      revisadoPorAdmin: true,
    },
  ];

  const gastosRecurrentes: GastoRecurrente[] = [
    {
      ...meta(autorAdmin),
      categoriaId: 'trabajador',
      descripcion: 'Pago quincenal galponero',
      valorCOP: 780000,
      proveedor: 'Personal Galpón',
      formaPago: 'transferencia',
      loteIds: ['GRANJA'],
      frecuencia: 'quincenal',
      proximoVencimiento: addDaysISO(fechaNacimiento, 181),
      ultimaAplicacion: addDaysISO(fechaNacimiento, 166),
      activo: true,
    },
  ];

  void DEFAULT_COSTOS_PARAMETROS;
  void DEFAULT_INVENTARIO_CONFIG;

  return {
    lotes: [loteEjemplo],
    manejosSanitarios,
    registrosLevante,
    registrosProduccion,
    clasificacionesHuevo,
    salidasHuevo,
    movimientosInventario,
    costosLevante,
    costosProduccion,
    ventasSemanales,
    clientesHuevo,
    preciosCalidad,
    ventasHuevo,
    cobrosAbono,
    otrasSalidasHuevo,
    productosConcentrado,
    movimientosConcentrado,
    gastosGenerales,
    gastosRecurrentes,
    recogidasHuevo,
    cierresRecogida,
    registrosAlimentoDia,
    alertasProductivas,
  };
}
