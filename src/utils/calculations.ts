// Motor de cálculos puros de Ecohuevos (sin dependencias de interfaz ni base de datos)
import { getGuiaLevanteForWeek, getGuiaProduccionForWeek } from '../data/isaBrownGuide';
import {
  AjusteBodegaHuevo,
  AlertasConfig,
  AlertaProductiva,
  AlertaProductivaNivel,
  AlertaProductivaTipo,
  AlertaSeguimientoResultado,
  CategoriaGastoConfig,
  CategoriaHuevo,
  CategoriaInventario,
  CierreDiaBodega,
  CierreRecogidaLote,
  ClasificacionHuevoDiaria,
  CleanupVersionCheckResult,
  ClienteHuevo,
  CloudMigrationParity,
  CloudUsageStats,
  CobroAbono,
  CostoLevanteSemana,
  CostoProduccionSemana,
  CostosParametros,
  DEFAULT_ALERTAS_CONFIG,
  DeletionPlan,
  DeletionScope,
  FactoryResetOptions,
  LotReviewSummary,
  DEFAULT_CATEGORIAS_GASTO,
  DEFAULT_COSTOS_PARAMETROS,
  DEFAULT_FACTURACION_CONFIG,
  DEFAULT_INVENTARIO_CONFIG,
  EggWeightConfig,
  EstadoFacturaVenta,
  FacturacionConfig,
  FASE_CONCENTRADO_LABELS,
  FarmMember,
  FrecuenciaGastoRecurrente,
  GastoGeneral,
  GastoRecurrente,
  GuiaGeneticaCustom,
  HistorialCambio,
  HistorialCambioAccion,
  HistorialCambioTipoDato,
  InventarioConfig,
  LinkedDevice,
  Lote,
  ManejoSanitario,
  MetodoProyeccionManana,
  MovimientoConcentrado,
  MovimientoInventario,
  OtraSalidaHuevo,
  PedidoHuevo,
  PrecioCalidadHuevo,
  ProductoConcentrado,
  QuotaAlertLevel,
  RecogidaHuevo,
  RegistroAlimentoDia,
  RegistroDiarioLevante,
  RegistroDiarioProduccion,
  ResumenSemanaDoc,
  RolUsuario,
  RUBROS_PRODUCCION_KEYS,
  RUBROS_PRODUCCION_LABELS,
  RubroProduccionKey,
  SalidaHuevo,
  SemaforoEstado,
  SyncConflict,
  SyncMeta,
  SyncOutboxItem,
  SyncTableName,
  TipoSalidaHuevo,
  UnidadVentaHuevo,
  UserProfile,
  VentaHuevo,
  VentaHuevoDetalle,
  VentaLoteAsignacion,
  VentaSemanal,
} from '../types/farm';
export { RUBROS_PRODUCCION_KEYS, RUBROS_PRODUCCION_LABELS };
export type { RubroProduccionKey };
import {
  addDaysISO,
  diffDaysISO,
  evaluateTrafficLight,
  formatCOP,
  formatDateCO,
  formatHora12CO,
  formatInteger,
  formatNumber,
  formatPanalesYHuevos,
  getKgPorBulto,
  todayISO,
} from './formatters';

export const CATEGORIAS_CLASIFICADO: { key: CategoriaHuevo; label: string }[] = [
  { key: 'AAAA', label: 'AAAA' },
  { key: 'AAA', label: 'AAA' },
  { key: 'AA', label: 'AA' },
  { key: 'A', label: 'A' },
  { key: 'B', label: 'B' },
  { key: 'C', label: 'C' },
  { key: 'Congolo', label: 'Congolo' },
];

export const CATEGORIAS_REVOLTURA: { key: CategoriaHuevo; label: string }[] = [
  { key: 'revolturaGrande', label: 'Revoltura grande' },
  { key: 'revolturaMediana', label: 'Revoltura mediana' },
  { key: 'revolturaPequena', label: 'Revoltura pequeña' },
];

export const CATEGORIAS_NO_CONFORME: { key: CategoriaHuevo; label: string }[] = [
  { key: 'problemaColor', label: 'Problema de color' },
  { key: 'problemaCascara', label: 'Problema de cáscara' },
  { key: 'vencido', label: 'Vencido' },
  { key: 'roto', label: 'Roto' },
];

export const TODAS_CATEGORIAS_HUEVO = [
  ...CATEGORIAS_CLASIFICADO,
  ...CATEGORIAS_REVOLTURA,
  ...CATEGORIAS_NO_CONFORME,
];

// Calidades vendibles / inventariables con etiqueta legible para ventas e inventarios
export const CALIDADES_VENTA_HUEVO: { key: TipoSalidaHuevo; label: string; grupo: 'clasificado' | 'revoltura' | 'segunda' }[] = [
  { key: 'AAAA', label: 'AAAA', grupo: 'clasificado' },
  { key: 'AAA', label: 'AAA', grupo: 'clasificado' },
  { key: 'AA', label: 'AA', grupo: 'clasificado' },
  { key: 'A', label: 'A', grupo: 'clasificado' },
  { key: 'B', label: 'B', grupo: 'clasificado' },
  { key: 'C', label: 'C', grupo: 'clasificado' },
  { key: 'Congolo', label: 'Congolo', grupo: 'clasificado' },
  { key: 'revolturaGrande', label: 'Revoltura grande', grupo: 'revoltura' },
  { key: 'revolturaMediana', label: 'Revoltura mediana', grupo: 'revoltura' },
  { key: 'revolturaPequena', label: 'Revoltura pequeña', grupo: 'revoltura' },
  { key: 'problemaColor', label: 'Segunda · Color', grupo: 'segunda' },
  { key: 'problemaCascara', label: 'Segunda · Cáscara', grupo: 'segunda' },
  { key: 'vencido', label: 'Segunda · Vencido', grupo: 'segunda' },
  { key: 'roto', label: 'Roto / Desecho', grupo: 'segunda' },
  { key: 'Sin clasificar', label: 'Sin clasificar', grupo: 'clasificado' },
];

export const DEFAULT_PRECIOS_HUEVO_COP: Record<TipoSalidaHuevo, number> = {
  AAAA: 540,
  AAA: 500,
  AA: 460,
  A: 420,
  B: 380,
  C: 340,
  Congolo: 300,
  revolturaGrande: 420,
  revolturaMediana: 380,
  revolturaPequena: 330,
  problemaColor: 340,
  problemaCascara: 300,
  vencido: 200,
  roto: 150,
  'Sin clasificar': 420,
};

export function getCalidadLabel(calidad: TipoSalidaHuevo): string {
  return CALIDADES_VENTA_HUEVO.find((c) => c.key === calidad)?.label ?? calidad;
}

// --- MÓDULO 1: Fechas base del lote ---
export function getFechaInicioSemana19(fechaNacimiento: string): string {
  return addDaysISO(fechaNacimiento, 126);
}

export function getDiaVida(fechaNacimiento: string, fecha: string): number {
  return diffDaysISO(fechaNacimiento, fecha) + 1;
}

export function getSemanaVida(diaVida: number): number {
  if (diaVida <= 0) return 0;
  return Math.ceil(diaVida / 7);
}

// --- MÓDULO 2: Calendario sanitario y manejos ---
export type EstadoManejo = 'ejecutada' | 'vencida' | 'alerta_2dias' | 'pendiente';

export interface ManejoSanitarioCalculado {
  raw: ManejoSanitario;
  semana: number;
  fechaProgramada: string;
  diasRestantes: number;
  estado: EstadoManejo;
}

export function computeManejosSanitarios(
  lote: Lote,
  manejos: ManejoSanitario[],
  fechaReferencia = todayISO()
): ManejoSanitarioCalculado[] {
  return manejos
    .filter((m) => !m.eliminadoEn && m.loteId === lote.id)
    .map((m) => {
      const semana = Math.ceil(Math.max(1, m.diaVida) / 7);
      const fechaProgramada = addDaysISO(lote.fechaNacimiento, Math.max(1, m.diaVida) - 1);
      const diasRestantes = diffDaysISO(fechaReferencia, fechaProgramada);
      let estado: EstadoManejo = 'pendiente';
      if (m.fechaEjecutada) {
        estado = 'ejecutada';
      } else if (diasRestantes < 0) {
        estado = 'vencida';
      } else if (diasRestantes <= 2) {
        estado = 'alerta_2dias';
      }
      return {
        raw: m,
        semana,
        fechaProgramada,
        diasRestantes,
        estado,
      };
    })
    .sort((a, b) => a.raw.diaVida - b.raw.diaVida);
}

// --- MÓDULO 3: Levante diario y semanal ---
export interface LevanteDiaCalculado {
  raw: RegistroDiarioLevante;
  diaVida: number;
  semana: number;
  saldoAvesInicio: number;
  saldoAvesFin: number;
  consumoKg: number;
  consumoBultos: number;
  entradaKg: number;
  trasladoKg: number;
  saldoAlimentoKg: number;
  saldoAlimentoBultos: number;
  gAveDia: number | null;
  mlAguaAveDia: number | null;
  relacionAguaAlimento: number | null;
  costoAlimentoDiaCOP: number;
  hasFeedRecord?: boolean;
}

export interface LevanteSemanaResumen {
  semana: number;
  diasRegistrados: number;
  fechaInicio: string;
  fechaFin: string;
  saldoAvesFin: number;
  mortalidadSemana: number;
  seleccionSemana: number;
  ventasTrasladosSemana: number;
  pctMortSelSemana: number | null;
  pctMortSelAcumulado: number | null;
  consumoTotalKg: number;
  consumoGAveDiaPonderado: number | null;
  costoAlimentoSemanaCOP: number;
  pesoPromedioG: number | null;
  uniformidadPct: number | null;
  gananciaPesoG: number | null;
  guiaPesoG: number | null;
  guiaConsumoGAveDia: number | null;
  guiaMortAcumPct: number | null;
  semaforoPeso: { estado: SemaforoEstado; cumplimientoPct: number | null; label: string };
  semaforoConsumo: { estado: SemaforoEstado; cumplimientoPct: number | null; label: string };
  semaforoMortalidad: { estado: SemaforoEstado; cumplimientoPct: number | null; label: string };
}

// --- MÓDULO 4: Producción diaria y semanal ---
export interface ProduccionDiaCalculado {
  raw: RegistroDiarioProduccion;
  diaVida: number;
  semana: number;
  saldoAvesInicio: number;
  saldoAvesFin: number;
  consumoKg: number;
  consumoBultos: number;
  entradaKg: number;
  trasladoKg: number;
  saldoAlimentoKg: number;
  saldoAlimentoBultos: number;
  pctProduccionDiaria: number | null;
  gAveDia: number | null;
  mlAguaAveDia: number | null;
  relacionAguaAlimento: number | null;
  ingresoDescarte: number;
  costoAlimentoDiaCOP: number;
  recogidasCount?: number;
  esParcial?: boolean;
  porVerificar?: boolean;
  hasFeedRecord?: boolean;
  huevosSinClasificar?: number;
}

export interface ClasificacionDiaCalculada {
  raw: ClasificacionHuevoDiaria;
  diaVida: number;
  semana: number;
  totalClasificado: number;
  totalRevoltura: number;
  totalNoConforme: number;
  totalProcesado: number;
  huevosProducidosDia: number | null;
  sinClasificar: number | null;
  alertaNegativo: boolean;
  pesoPromedioHuevoG: number | null;
  pesoTotalG: number;
}

export interface ProduccionSemanaResumen {
  semana: number;
  diasRegistrados: number;
  fechaInicio: string;
  fechaFin: string;
  saldoAvesFin: number;
  mortalidadSemana: number;
  seleccionSemana: number;
  descarteSemana: number;
  pctMortSelSemana: number | null;
  pctMortSelAcumulado: number | null;
  huevosSemana: number;
  huevosClasificadosSemana: number;
  huevosAcumulados: number;
  pctProduccionPonderado: number | null;
  haa: number | null;
  consumoTotalKg: number;
  consumoGAveDiaPonderado: number | null;
  gramosAlimentoPorHuevo: number | null;
  kgAlimentoPorDocena: number | null;
  pesoPromedioHuevoG: number | null;
  masaHuevoTotalKg: number | null;
  masaHuevoAveSemanaG: number | null;
  pesoAveG: number | null;
  uniformidadPct: number | null;
  salidasHuevoSemana: number;
  ingresosHuevoSemanaCOP: number;
  ingresosDescarteSemanaCOP: number;
  costoAlimentoSemanaCOP: number;
  guiaPctProduccion: number | null;
  guiaHaa: number | null;
  guiaMortAcumPct: number | null;
  guiaConsumoGAveDia: number | null;
  guiaPesoHuevoG: number | null;
  guiaPesoAveG: number | null;
  diferenciaPuntosProd: number | null;
  semaforoProduccion: { estado: SemaforoEstado; cumplimientoPct: number | null; label: string };
  semaforoHaa: { estado: SemaforoEstado; cumplimientoPct: number | null; label: string };
  semaforoMortalidad: { estado: SemaforoEstado; cumplimientoPct: number | null; label: string };
  semaforoConsumo: { estado: SemaforoEstado; cumplimientoPct: number | null; label: string };
  semaforoPesoHuevo: { estado: SemaforoEstado; cumplimientoPct: number | null; label: string };
}

// --- MÓDULO 5: Clasificación diaria ---
export function computeClasificacionDia(
  rec: ClasificacionHuevoDiaria,
  lote: Lote,
  huevosProducidosDia: number | null
): ClasificacionDiaCalculada {
  const weights: EggWeightConfig = lote.pesosHuevoConfig;
  const totalClasificado =
    rec.AAAA + rec.AAA + rec.AA + rec.A + rec.B + rec.C + rec.Congolo;
  const totalRevoltura =
    rec.revolturaGrande + rec.revolturaMediana + rec.revolturaPequena;
  const totalNoConforme =
    rec.problemaColor + rec.problemaCascara + rec.vencido + rec.roto;
  const totalProcesado = totalClasificado + totalRevoltura + totalNoConforme;

  let pesoTotalG = 0;
  for (const cat of TODAS_CATEGORIAS_HUEVO) {
    pesoTotalG += (rec[cat.key] || 0) * (weights[cat.key] || 0);
  }

  const pesoPromedioHuevoG = totalProcesado > 0 ? pesoTotalG / totalProcesado : null;
  const sinClasificar =
    huevosProducidosDia !== null ? huevosProducidosDia - totalProcesado : null;
  const alertaNegativo = sinClasificar !== null && sinClasificar < 0;
  const diaVida = getDiaVida(lote.fechaNacimiento, rec.fecha);
  const semana = getSemanaVida(diaVida);

  return {
    raw: rec,
    diaVida,
    semana,
    totalClasificado,
    totalRevoltura,
    totalNoConforme,
    totalProcesado,
    huevosProducidosDia,
    sinClasificar,
    alertaNegativo,
    pesoPromedioHuevoG,
    pesoTotalG,
  };
}

// --- MÓDULO 6: Inventarios ---
export interface StockCategoriaResumen {
  categoria: CategoriaInventario;
  nombre: string;
  entradas: number;
  otrosIngresos: number;
  salidas: number;
  saldo: number;
  stockMinimo: number;
  alertaMinimo: boolean;
  ventaSacosCOP: number;
}

export interface InventarioResumen {
  porCategoria: Record<CategoriaInventario, StockCategoriaResumen>;
  salidaSugeridaBandejas30: number;
  arrumesNormalesEquivalentes: number;
  arrumesJumboEquivalentes: number;
  alertas: StockCategoriaResumen[];
}

export function computeInventarios(
  loteId: string,
  movimientos: MovimientoInventario[],
  clasificacionDias: ClasificacionDiaCalculada[],
  config: InventarioConfig = DEFAULT_INVENTARIO_CONFIG
): InventarioResumen {
  const categorias: CategoriaInventario[] = [
    'alimento_sacos',
    'bandeja_normal',
    'bandeja_jumbo',
    'insumo_1',
    'insumo_2',
    'insumo_3',
    'insumo_4',
    'insumo_5',
  ];

  const getNombreYMin = (cat: CategoriaInventario): { nombre: string; min: number } => {
    switch (cat) {
      case 'alimento_sacos':
        return { nombre: 'Alimento (sacos)', min: config.stockMinimoAlimentoSacos };
      case 'bandeja_normal':
        return { nombre: 'Bandejas normales (30)', min: config.stockMinimoBandejaNormal };
      case 'bandeja_jumbo':
        return { nombre: 'Bandejas jumbo', min: config.stockMinimoBandejaJumbo };
      case 'insumo_1':
        return { nombre: config.insumosNombres[0] || 'Insumo 1', min: config.insumosStockMinimo[0] || 0 };
      case 'insumo_2':
        return { nombre: config.insumosNombres[1] || 'Insumo 2', min: config.insumosStockMinimo[1] || 0 };
      case 'insumo_3':
        return { nombre: config.insumosNombres[2] || 'Insumo 3', min: config.insumosStockMinimo[2] || 0 };
      case 'insumo_4':
        return { nombre: config.insumosNombres[3] || 'Insumo 4', min: config.insumosStockMinimo[3] || 0 };
      case 'insumo_5':
        return { nombre: config.insumosNombres[4] || 'Insumo 5', min: config.insumosStockMinimo[4] || 0 };
    }
  };

  const porCategoria = {} as Record<CategoriaInventario, StockCategoriaResumen>;
  const activos = movimientos.filter((m) => !m.eliminadoEn && m.loteId === loteId);

  for (const cat of categorias) {
    const { nombre, min } = getNombreYMin(cat);
    const items = activos.filter((m) => m.categoria === cat);
    const entradas = items
      .filter((m) => m.tipoMovimiento === 'entrada')
      .reduce((acc, m) => acc + m.cantidad, 0);
    const otrosIngresos = items
      .filter((m) => m.tipoMovimiento === 'otros_ingresos')
      .reduce((acc, m) => acc + m.cantidad, 0);
    const salidas = items
      .filter((m) => m.tipoMovimiento === 'salida')
      .reduce((acc, m) => acc + m.cantidad, 0);
    const ventaSacosCOP = items.reduce((acc, m) => acc + (m.valorVentaSacosCOP || 0), 0);
    const saldo = entradas + otrosIngresos - salidas;

    porCategoria[cat] = {
      categoria: cat,
      nombre,
      entradas,
      otrosIngresos,
      salidas,
      saldo,
      stockMinimo: min,
      alertaMinimo: min > 0 && saldo <= min,
      ventaSacosCOP,
    };
  }

  const totalClasificados = clasificacionDias.reduce((acc, c) => acc + c.totalClasificado, 0);
  const salidaSugeridaBandejas30 =
    config.huevosPorBandejaNormal > 0
      ? Math.ceil(totalClasificados / config.huevosPorBandejaNormal)
      : 0;

  const saldoBandejasNormal = porCategoria.bandeja_normal.saldo;
  const arrumesNormalesEquivalentes =
    config.bandejasPorArrumeNormal > 0
      ? saldoBandejasNormal / config.bandejasPorArrumeNormal
      : 0;

  const saldoBandejasJumbo = porCategoria.bandeja_jumbo.saldo;
  const arrumesJumboEquivalentes =
    config.huevosPorArrumeJumbo > 0
      ? (saldoBandejasJumbo * 30) / config.huevosPorArrumeJumbo
      : 0;

  const alertas = Object.values(porCategoria).filter((c) => c.alertaMinimo);

  return {
    porCategoria,
    salidaSugeridaBandejas30,
    arrumesNormalesEquivalentes,
    arrumesJumboEquivalentes,
    alertas,
  };
}

// --- MÓDULO 7: Costos de Levante y Producción ---
export interface CostoLevanteCalculado {
  semana: number;
  alimentoAutoCOP: number;
  vacunasAutoCOP: number;
  totalSemanaCOP: number;
  avesBase: number;
  valorPorAveSemanaCOP: number | null;
  valorAcumuladoPorAveCOP: number;
}

export interface CostoProduccionCalculado {
  semana: number;
  huevosSemana: number;
  rubrosCOP: Record<RubroProduccionKey, number>;
  costoTotalSemanaCOP: number;
  costoPorHuevoCOP: number | null;
  costoPorDocenaCOP: number | null;
  costoPorBandejaCOP: number | null;
  costoPorHuevoRubroCOP: Record<RubroProduccionKey, number | null>;
  participacionPct: Record<RubroProduccionKey, number | null>;
}

/**
 * Calcula valor acumulado por ave en levante:
 * acum_n = acum_(n-1) * (1 + %mortalidad_semana / 100) + valor_ave_semana_n
 */
export function computeCostosLevante(
  levanteSemanas: LevanteSemanaResumen[],
  manejos: ManejoSanitarioCalculado[],
  costosManual: CostoLevanteSemana[],
  gastosExtraPorSemana?: Map<number, Partial<Record<RubroProduccionKey, number>>>
): { semanas: CostoLevanteCalculado[]; valorPollonaCOP: number } {
  const manualByWeek = new Map<number, CostoLevanteSemana>();
  for (const c of costosManual) {
    if (!c.eliminadoEn) manualByWeek.set(c.semana, c);
  }

  const semanasSet = new Set<number>();
  levanteSemanas.forEach((s) => semanasSet.add(s.semana));
  costosManual.filter((c) => !c.eliminadoEn).forEach((c) => semanasSet.add(c.semana));
  const semanasOrdenadas = Array.from(semanasSet)
    .filter((s) => s >= 1 && s <= 18)
    .sort((a, b) => a - b);

  const levByWeek = new Map(levanteSemanas.map((s) => [s.semana, s]));
  const resultados: CostoLevanteCalculado[] = [];
  let acumAnterior = 0;

  for (const sem of semanasOrdenadas) {
    const lev = levByWeek.get(sem);
    const man = manualByWeek.get(sem);
    const gastosSem = gastosExtraPorSemana?.get(sem);
    const vacunasGastos = gastosSem?.vacunasMedicamentos ?? 0;
    const vacunasAuto =
      manejos
        .filter((m) => m.semana === sem)
        .reduce((acc, m) => acc + (m.raw.costoLote || 0), 0) + vacunasGastos;

    const alimentoAuto = lev?.costoAlimentoSemanaCOP ?? 0;
    const alimento =
      man?.alimentoManualOverride !== null && man?.alimentoManualOverride !== undefined
        ? man.alimentoManualOverride
        : alimentoAuto;
    const vacunas =
      man?.vacunasManualOverride !== null && man?.vacunasManualOverride !== undefined
        ? man.vacunasManualOverride
        : vacunasAuto;

    const otrosGastosSem = gastosSem
      ? (gastosSem.materiaPrima ?? 0) +
        (gastosSem.gastosPersonal ?? 0) +
        (gastosSem.honorarios ?? 0) +
        (gastosSem.serviciosPublicos ?? 0) +
        (gastosSem.gastosViaje ?? 0) +
        (gastosSem.diversos ?? 0)
      : 0;

    const otros =
      (man
        ? man.alistamiento +
          man.pollitas +
          man.tratamientos +
          man.fumigacionDesinfeccion +
          man.laboratorioControlInmune +
          man.manoObraNomina +
          man.horasExtras +
          man.manoObraTemporal +
          man.canonArriendoDepreciacion +
          man.gasCalefaccion +
          man.gastosComunes +
          man.agua +
          man.electricidad +
          man.telefonoInternet +
          man.varios
        : 0) + otrosGastosSem;

    const totalSemanaCOP = alimento + vacunas + otros;
    const avesBase = lev ? lev.saldoAvesFin + lev.ventasTrasladosSemana : 0;
    const valorPorAveSemanaCOP = avesBase > 0 ? totalSemanaCOP / avesBase : null;
    const mortPct = lev?.pctMortSelSemana ?? 0;
    const valorAcumuladoPorAveCOP =
      acumAnterior * (1 + mortPct / 100) + (valorPorAveSemanaCOP ?? 0);
    acumAnterior = valorAcumuladoPorAveCOP;

    resultados.push({
      semana: sem,
      alimentoAutoCOP: alimento,
      vacunasAutoCOP: vacunas,
      totalSemanaCOP,
      avesBase,
      valorPorAveSemanaCOP,
      valorAcumuladoPorAveCOP,
    });
  }

  const sem18 = resultados.find((r) => r.semana === 18);
  const valorPollonaCOP =
    sem18?.valorAcumuladoPorAveCOP ??
    (resultados.length > 0 ? resultados[resultados.length - 1].valorAcumuladoPorAveCOP : 0);

  return { semanas: resultados, valorPollonaCOP };
}

/**
 * Calcula costos de producción semanales, amortización de aves y costo por huevo/docena/bandeja.
 * Amortización = (valorPollona - valorResidual) distribuida sobre vida productiva (90 sem)
 * en proporción a los huevos de la semana respecto a la postura esperada total.
 */
export function computeAmortizacionAvesSemana(
  valorPollonaCOP: number,
  avesEncasetadas: number,
  huevosSemana: number,
  parametros: CostosParametros = DEFAULT_COSTOS_PARAMETROS,
  huevosTotalesVidaEsperadosPorAve = 410
): number {
  if (valorPollonaCOP <= 0 || avesEncasetadas <= 0 || huevosSemana <= 0) return 0;
  const valorAmortizableTotal =
    valorPollonaCOP * (1 - parametros.valorResidualPct / 100) * avesEncasetadas;
  const huevosEsperadosLote = avesEncasetadas * Math.max(1, huevosTotalesVidaEsperadosPorAve);
  const factorSemanas = 90 / Math.max(1, parametros.semanasAmortizacion);
  return (valorAmortizableTotal * (huevosSemana / huevosEsperadosLote)) * factorSemanas;
}

export function computeCostosProduccion(
  produccionSemanas: ProduccionSemanaResumen[],
  costosManual: CostoProduccionSemana[],
  valorPollonaCOP: number,
  avesEncasetadas: number,
  parametros: CostosParametros = DEFAULT_COSTOS_PARAMETROS,
  gastosExtraPorSemana?: Map<number, Partial<Record<RubroProduccionKey, number>>>
): CostoProduccionCalculado[] {
  const manualByWeek = new Map<number, CostoProduccionSemana>();
  for (const c of costosManual) {
    if (!c.eliminadoEn) manualByWeek.set(c.semana, c);
  }

  return produccionSemanas.map((p) => {
    const man = manualByWeek.get(p.semana);
    const gastosSem = gastosExtraPorSemana?.get(p.semana);
    const factorMensual = man?.esMensual ? 12 / 52 : 1;

    const alimentoAuto =
      p.costoAlimentoSemanaCOP > 0
        ? p.costoAlimentoSemanaCOP
        : p.consumoTotalKg * parametros.precioKgAlimentoDefectoCOP;

    const alimento =
      man?.alimentoManualOverride !== null && man?.alimentoManualOverride !== undefined
        ? man.alimentoManualOverride
        : alimentoAuto;

    const bandejasUsadas = Math.ceil(p.huevosClasificadosSemana / 30);
    const bandejaAuto = bandejasUsadas * parametros.precioBandejaCOP;
    const bandeja =
      man?.bandejaManualOverride !== null && man?.bandejaManualOverride !== undefined
        ? man.bandejaManualOverride
        : bandejaAuto;

    const amortAuto = computeAmortizacionAvesSemana(
      valorPollonaCOP,
      avesEncasetadas,
      p.huevosSemana,
      parametros
    );
    const amortizacionAves =
      man?.amortizacionManualOverride !== null && man?.amortizacionManualOverride !== undefined
        ? man.amortizacionManualOverride
        : amortAuto;

    const mortAuto = valorPollonaCOP * p.mortalidadSemana;
    const mortalidadAves =
      man?.mortalidadManualOverride !== null && man?.mortalidadManualOverride !== undefined
        ? man.mortalidadManualOverride
        : mortAuto;

    const rubrosCOP: Record<RubroProduccionKey, number> = {
      alimento,
      materiaPrima: (man?.materiaPrima ?? 0) * factorMensual + (gastosSem?.materiaPrima ?? 0),
      gastosPersonal: (man?.gastosPersonal ?? 0) * factorMensual + (gastosSem?.gastosPersonal ?? 0),
      honorarios: (man?.honorarios ?? 0) * factorMensual + (gastosSem?.honorarios ?? 0),
      impuestos: (man?.impuestos ?? 0) * factorMensual + (gastosSem?.impuestos ?? 0),
      arrendamientos: (man?.arrendamientos ?? 0) * factorMensual + (gastosSem?.arrendamientos ?? 0),
      serviciosPublicos:
        (man?.serviciosPublicos ?? 0) * factorMensual + (gastosSem?.serviciosPublicos ?? 0),
      gastosLegales: (man?.gastosLegales ?? 0) * factorMensual + (gastosSem?.gastosLegales ?? 0),
      mantenimientoReparaciones:
        (man?.mantenimientoReparaciones ?? 0) * factorMensual +
        (gastosSem?.mantenimientoReparaciones ?? 0),
      adecuacionInstalaciones:
        (man?.adecuacionInstalaciones ?? 0) * factorMensual +
        (gastosSem?.adecuacionInstalaciones ?? 0),
      gastosViaje: (man?.gastosViaje ?? 0) * factorMensual + (gastosSem?.gastosViaje ?? 0),
      depreciaciones: (man?.depreciaciones ?? 0) * factorMensual + (gastosSem?.depreciaciones ?? 0),
      amortizacionAves,
      vacunasMedicamentos:
        (man?.vacunasMedicamentos ?? 0) * factorMensual + (gastosSem?.vacunasMedicamentos ?? 0),
      bandeja,
      mortalidadAves,
      diversos: (man?.diversos ?? 0) * factorMensual + (gastosSem?.diversos ?? 0),
    };

    const costoTotalSemanaCOP = RUBROS_PRODUCCION_KEYS.reduce(
      (acc, k) => acc + rubrosCOP[k],
      0
    );

    const costoPorHuevoCOP = p.huevosSemana > 0 ? costoTotalSemanaCOP / p.huevosSemana : null;
    const costoPorDocenaCOP = costoPorHuevoCOP !== null ? costoPorHuevoCOP * 12 : null;
    const costoPorBandejaCOP = costoPorHuevoCOP !== null ? costoPorHuevoCOP * 30 : null;

    const costoPorHuevoRubroCOP = {} as Record<RubroProduccionKey, number | null>;
    const participacionPct = {} as Record<RubroProduccionKey, number | null>;

    for (const k of RUBROS_PRODUCCION_KEYS) {
      costoPorHuevoRubroCOP[k] = p.huevosSemana > 0 ? rubrosCOP[k] / p.huevosSemana : null;
      participacionPct[k] =
        costoTotalSemanaCOP > 0 ? (rubrosCOP[k] / costoTotalSemanaCOP) * 100 : null;
    }

    return {
      semana: p.semana,
      huevosSemana: p.huevosSemana,
      rubrosCOP,
      costoTotalSemanaCOP,
      costoPorHuevoCOP,
      costoPorDocenaCOP,
      costoPorBandejaCOP,
      costoPorHuevoRubroCOP,
      participacionPct,
    };
  });
}

// --- MÓDULO 8: Ventas y balance semanal ---
export interface VentaSemanaResumen {
  semana: number;
  cantidadHuevosVendidos: number;
  ingresoHuevosCOP: number;
  ingresoDescarteCOP: number;
  ingresoTotalCOP: number;
  precioPromedioPonderadoCOP: number | null;
  costoProduccionCOP: number;
  balanceSemanalCOP: number;
  balanceAcumuladoCOP: number;
}

export function computeVentasYBalance(
  produccionSemanas: ProduccionSemanaResumen[],
  costosProduccion: CostoProduccionCalculado[],
  ventasManuales: VentaSemanal[]
): VentaSemanaResumen[] {
  const costosByWeek = new Map(costosProduccion.map((c) => [c.semana, c]));
  const ventasByWeek = new Map(
    ventasManuales.filter((v) => !v.eliminadoEn).map((v) => [v.semana, v])
  );

  let balanceAcum = 0;
  return produccionSemanas.map((p) => {
    const vMan = ventasByWeek.get(p.semana);
    const costo = costosByWeek.get(p.semana)?.costoTotalSemanaCOP ?? 0;

    let cantManual = 0;
    let ingManual = 0;
    if (vMan) {
      for (const [tipo, cant] of Object.entries(vMan.cantidadesOverride ?? {})) {
        const c = cant ?? 0;
        const price = vMan.preciosPorTipo[tipo as CategoriaHuevo | 'Sin clasificar'] ?? 0;
        cantManual += c;
        ingManual += c * price;
      }
    }

    const cantidadHuevosVendidos = cantManual > 0 ? cantManual : p.salidasHuevoSemana;
    const ingresoHuevosCOP = ingManual > 0 ? ingManual : p.ingresosHuevoSemanaCOP;
    const ingresoDescarteCOP =
      vMan && vMan.avesDescarteCantidad !== undefined
        ? vMan.avesDescarteCantidad * (vMan.avesDescartePrecioUnit ?? 0)
        : p.ingresosDescarteSemanaCOP;

    const ingresoTotalCOP = ingresoHuevosCOP + ingresoDescarteCOP;
    const precioPromedioPonderadoCOP =
      cantidadHuevosVendidos > 0 ? ingresoHuevosCOP / cantidadHuevosVendidos : null;
    const balanceSemanalCOP = ingresoTotalCOP - costo;
    balanceAcum += balanceSemanalCOP;

    return {
      semana: p.semana,
      cantidadHuevosVendidos,
      ingresoHuevosCOP,
      ingresoDescarteCOP,
      ingresoTotalCOP,
      precioPromedioPonderadoCOP,
      costoProduccionCOP: costo,
      balanceSemanalCOP,
      balanceAcumuladoCOP: balanceAcum,
    };
  });
}

export interface PepsLotWeekSale {
  fecha: string;
  cantidadHuevos: number;
  ingresoCOP: number;
}

// --- Analítica unificada del lote ---
export function computeLoteAnalytics(
  lote: Lote,
  levanteRecords: RegistroDiarioLevante[],
  produccionRecords: RegistroDiarioProduccion[],
  clasificacionRecords: ClasificacionHuevoDiaria[],
  salidasRecords: SalidaHuevo[],
  manejosRecords: ManejoSanitario[] = [],
  movimientosInventario: MovimientoInventario[] = [],
  costosLevanteManual: CostoLevanteSemana[] = [],
  costosProduccionManual: CostoProduccionSemana[] = [],
  ventasManuales: VentaSemanal[] = [],
  guiasCustom: GuiaGeneticaCustom[] = [],
  inventarioConfig: InventarioConfig = DEFAULT_INVENTARIO_CONFIG,
  costosParametros: CostosParametros = DEFAULT_COSTOS_PARAMETROS,
  ventasHuevoRecords: VentaHuevo[] = [],
  otrasSalidasRecords: OtraSalidaHuevo[] = [],
  pepsLotSalesOverride?: PepsLotWeekSale[],
  concentradoData?: {
    productos: ProductoConcentrado[];
    movimientos: MovimientoConcentrado[];
  },
  gastosData?: {
    gastosGenerales: GastoGeneral[];
    categoriasConfig?: CategoriaGastoConfig[];
    lotes?: Lote[];
    allLevanteRecords?: RegistroDiarioLevante[];
    allProduccionRecords?: RegistroDiarioProduccion[];
  },
  dailySplitData?: {
    recogidasHuevo?: RecogidaHuevo[];
    cierresRecogida?: CierreRecogidaLote[];
    registrosAlimentoDia?: RegistroAlimentoDia[];
    alertasConfig?: Partial<AlertasConfig>;
    fechaReferencia?: string;
    horaActual?: string;
  }
) {
  const kgPorBulto = getKgPorBulto(lote.presentacionAlimento);
  const splitRecogidas = dailySplitData?.recogidasHuevo ?? [];
  const splitCierres = dailySplitData?.cierresRecogida ?? [];
  const splitAlimentos = dailySplitData?.registrosAlimentoDia ?? [];
  const alertasCfg: AlertasConfig = {
    ...DEFAULT_ALERTAS_CONFIG,
    ...(dailySplitData?.alertasConfig ?? {}),
  };
  const fechaRefHoy = dailySplitData?.fechaReferencia ?? todayISO();
  const horaActualRef =
    dailySplitData?.horaActual ?? new Date().toTimeString().slice(0, 5);

  const recogidasAllLote = splitRecogidas.filter((r) => r.loteId === lote.id);
  const recogidasActiveLote = recogidasAllLote.filter((r) => !r.eliminadoEn);
  const recogidasAuthKeys = new Set(recogidasAllLote.map((r) => `${r.loteId}::${r.fecha}`));

  const alimentoAllLote = splitAlimentos.filter((a) => a.loteId === lote.id);
  const alimentoActiveByKey = new Map<string, RegistroAlimentoDia>();
  const alimentoAuthKeys = new Set<string>();
  for (const a of alimentoAllLote) {
    const key = `${a.loteId}::${a.fecha}`;
    alimentoAuthKeys.add(key);
    if (!a.eliminadoEn) alimentoActiveByKey.set(key, a);
  }

  const cierreByKey = new Map<string, CierreRecogidaLote>();
  for (const c of splitCierres) {
    if (!c.eliminadoEn && c.loteId === lote.id) {
      cierreByKey.set(`${c.loteId}::${c.fecha}`, c);
    }
  }

  const weightedPriceByProduct = new Map<string, number>();
  let farmWeightedPriceKg: number | null = null;
  if (concentradoData && concentradoData.movimientos.length > 0) {
    const pricedByProd = new Map<string, { totalCOP: number; totalKg: number }>();
    let farmCOP = 0;
    let farmKg = 0;
    for (const m of concentradoData.movimientos) {
      if (m.eliminadoEn || m.tipo !== 'entrada' || m.precioPendiente || m.totalCOP <= 0 || m.cantidadKg <= 0) {
        continue;
      }
      const cur = pricedByProd.get(m.productoId) ?? { totalCOP: 0, totalKg: 0 };
      cur.totalCOP += m.totalCOP;
      cur.totalKg += m.cantidadKg;
      pricedByProd.set(m.productoId, cur);
      farmCOP += m.totalCOP;
      farmKg += m.cantidadKg;
    }
    for (const [pid, acc] of pricedByProd.entries()) {
      if (acc.totalKg > 0) weightedPriceByProduct.set(pid, acc.totalCOP / acc.totalKg);
    }
    if (farmKg > 0) farmWeightedPriceKg = farmCOP / farmKg;
  }

  // 1. Levante diario (excluyendo borrados lógicos, fusionando alimento separado del día)
  const levByDate = new Map<string, RegistroDiarioLevante>();
  for (const r of levanteRecords) {
    if (!r.eliminadoEn && r.loteId === lote.id) levByDate.set(r.fecha, r);
  }
  const levDateSet = new Set<string>(levByDate.keys());
  for (const a of alimentoAllLote) {
    if (a.eliminadoEn) continue;
    const dia = getDiaVida(lote.fechaNacimiento, a.fecha);
    if (a.etapa === 'levante' || dia < 127) levDateSet.add(a.fecha);
  }
  const sortedLevante: RegistroDiarioLevante[] = Array.from(levDateSet)
    .sort((a, b) => a.localeCompare(b))
    .map((fecha) => {
      const base = levByDate.get(fecha);
      const key = `${lote.id}::${fecha}`;
      const hasAlimAuth = alimentoAuthKeys.has(key);
      const activeAlim = alimentoActiveByKey.get(key);
      if (base) {
        if (!hasAlimAuth) return base;
        return {
          ...base,
          productoConcentradoId: activeAlim ? activeAlim.productoConcentradoId : base.productoConcentradoId,
          consumoModo: activeAlim ? activeAlim.consumoModo : 'kg',
          consumoCantidad: activeAlim ? activeAlim.consumoCantidad : 0,
          litrosAgua: activeAlim ? activeAlim.litrosAgua : 0,
        };
      }
      const alim = activeAlim!;
      return {
        id: `virt-lev-${lote.id}-${fecha}`,
        granjaId: lote.granjaId,
        dispositivoId: alim.dispositivoId,
        creadoEn: alim.creadoEn,
        actualizadoEn: alim.actualizadoEn,
        eliminadoEn: null,
        autor: alim.autor,
        loteId: lote.id,
        fecha,
        mortalidad: 0,
        seleccion: 0,
        avesVendidasTrasladadas: 0,
        litrosAgua: alim.litrosAgua,
        documentoEntradaAlimento: '',
        valorPorBulto: 0,
        bultosEntran: 0,
        consumoModo: alim.consumoModo,
        consumoCantidad: alim.consumoCantidad,
        productoConcentradoId: alim.productoConcentradoId,
        bultosTrasladados: 0,
        pesoPromedioG: null,
        uniformidadPct: null,
        observaciones: alim.observaciones || '',
      };
    });

  let saldoAves = lote.pollitasRecibidas;
  let saldoAlimentoKg = 0;
  let ultimoValorBultoLevante = 0;

  const levanteDias: LevanteDiaCalculado[] = sortedLevante.map((rec) => {
    const diaVida = getDiaVida(lote.fechaNacimiento, rec.fecha);
    const semana = getSemanaVida(diaVida);
    const saldoAvesInicio = saldoAves;
    const bajas = rec.mortalidad + rec.seleccion + rec.avesVendidasTrasladadas;
    const saldoAvesFin = Math.max(0, saldoAvesInicio - bajas);
    saldoAves = saldoAvesFin;

    if (rec.valorPorBulto > 0) ultimoValorBultoLevante = rec.valorPorBulto;

    const prodMatch = rec.productoConcentradoId
      ? concentradoData?.productos.find((p) => p.id === rec.productoConcentradoId)
      : undefined;
    const recKgPorBulto = prodMatch?.kgPorBulto && prodMatch.kgPorBulto > 0 ? prodMatch.kgPorBulto : kgPorBulto;

    const consumoKg =
      rec.consumoModo === 'kg' ? rec.consumoCantidad : rec.consumoCantidad * recKgPorBulto;
    const consumoBultos = recKgPorBulto > 0 ? consumoKg / recKgPorBulto : 0;
    const entradaKg = rec.bultosEntran * kgPorBulto;
    const trasladoKg = rec.bultosTrasladados * kgPorBulto;

    saldoAlimentoKg = saldoAlimentoKg + entradaKg - consumoKg - trasladoKg;
    const saldoAlimentoBultos = kgPorBulto > 0 ? saldoAlimentoKg / kgPorBulto : 0;

    const gAveDia = saldoAvesFin > 0 ? (consumoKg * 1000) / saldoAvesFin : null;
    const mlAguaAveDia = saldoAvesFin > 0 ? (rec.litrosAgua * 1000) / saldoAvesFin : null;
    const relacionAguaAlimento =
      gAveDia !== null && gAveDia > 0 && mlAguaAveDia !== null
        ? mlAguaAveDia / gAveDia
        : null;

    const weightedFromWarehouse =
      (rec.productoConcentradoId ? weightedPriceByProduct.get(rec.productoConcentradoId) : undefined) ??
      farmWeightedPriceKg;
    const precioKg =
      weightedFromWarehouse !== null && weightedFromWarehouse !== undefined && weightedFromWarehouse > 0
        ? weightedFromWarehouse
        : kgPorBulto > 0 && ultimoValorBultoLevante > 0
        ? ultimoValorBultoLevante / kgPorBulto
        : costosParametros.precioKgAlimentoDefectoCOP;
    const costoAlimentoDiaCOP = consumoKg * precioKg;
    const hasFeedRecord =
      alimentoActiveByKey.has(`${lote.id}::${rec.fecha}`) ||
      (!alimentoAuthKeys.has(`${lote.id}::${rec.fecha}`) &&
        (rec.consumoCantidad > 0 || rec.litrosAgua > 0));

    return {
      raw: rec,
      diaVida,
      semana,
      saldoAvesInicio,
      saldoAvesFin,
      consumoKg,
      consumoBultos,
      entradaKg,
      trasladoKg,
      saldoAlimentoKg,
      saldoAlimentoBultos,
      gAveDia,
      mlAguaAveDia,
      relacionAguaAlimento,
      costoAlimentoDiaCOP,
      hasFeedRecord,
    };
  });

  // Levante semanal
  const levanteSemanasMap = new Map<number, LevanteDiaCalculado[]>();
  for (const d of levanteDias) {
    const sem = Math.min(18, Math.max(1, d.semana));
    const list = levanteSemanasMap.get(sem) || [];
    list.push(d);
    levanteSemanasMap.set(sem, list);
  }

  const levanteSemanas: LevanteSemanaResumen[] = [];
  let acumMortSelLevante = 0;
  let pesoAnteriorG: number | null = null;

  for (const sem of Array.from(levanteSemanasMap.keys()).sort((a, b) => a - b)) {
    const dias = levanteSemanasMap.get(sem)!;
    let mortSem = 0;
    let selSem = 0;
    let ventSem = 0;
    let sumConsumoKg = 0;
    let sumBirdDays = 0;
    let costoAlimSem = 0;
    let pesoG: number | null = null;
    let unifPct: number | null = null;

    for (const d of dias) {
      mortSem += d.raw.mortalidad;
      selSem += d.raw.seleccion;
      ventSem += d.raw.avesVendidasTrasladadas;
      sumConsumoKg += d.consumoKg;
      sumBirdDays += d.saldoAvesFin;
      costoAlimSem += d.costoAlimentoDiaCOP;
      if (d.raw.pesoPromedioG !== null && d.raw.pesoPromedioG !== undefined) {
        pesoG = d.raw.pesoPromedioG;
      }
      if (d.raw.uniformidadPct !== null && d.raw.uniformidadPct !== undefined) {
        unifPct = d.raw.uniformidadPct;
      }
    }

    acumMortSelLevante += mortSem + selSem;
    const pctMortSelSemana =
      lote.pollitasRecibidas > 0
        ? ((mortSem + selSem) / lote.pollitasRecibidas) * 100
        : null;
    const pctMortSelAcumulado =
      lote.pollitasRecibidas > 0
        ? (acumMortSelLevante / lote.pollitasRecibidas) * 100
        : null;

    const consumoGAveDiaPonderado =
      sumBirdDays > 0 ? (sumConsumoKg * 1000) / sumBirdDays : null;

    const gananciaPesoG =
      pesoG !== null && pesoAnteriorG !== null ? pesoG - pesoAnteriorG : null;
    if (pesoG !== null) pesoAnteriorG = pesoG;

    const guia = getGuiaLevanteForWeek(sem, guiasCustom, lote.lineaGenetica);
    const guiaPesoG = guia?.pesoObjetivoG ?? null;
    const guiaConsumoGAveDia = guia?.consumoGAveDia ?? null;
    const guiaMortAcumPct = guia?.mortalidadAcumPct ?? null;

    levanteSemanas.push({
      semana: sem,
      diasRegistrados: dias.length,
      fechaInicio: dias[0].raw.fecha,
      fechaFin: dias[dias.length - 1].raw.fecha,
      saldoAvesFin: dias[dias.length - 1].saldoAvesFin,
      mortalidadSemana: mortSem,
      seleccionSemana: selSem,
      ventasTrasladosSemana: ventSem,
      pctMortSelSemana,
      pctMortSelAcumulado,
      consumoTotalKg: sumConsumoKg,
      consumoGAveDiaPonderado,
      costoAlimentoSemanaCOP: costoAlimSem,
      pesoPromedioG: pesoG,
      uniformidadPct: unifPct,
      gananciaPesoG,
      guiaPesoG,
      guiaConsumoGAveDia,
      guiaMortAcumPct,
      semaforoPeso: evaluateTrafficLight(pesoG, guiaPesoG, false),
      semaforoConsumo: evaluateTrafficLight(consumoGAveDiaPonderado, guiaConsumoGAveDia, false),
      semaforoMortalidad: evaluateTrafficLight(pctMortSelAcumulado, guiaMortAcumPct, true),
    });
  }

  const avesFinLevante =
    levanteDias.length > 0
      ? levanteDias[levanteDias.length - 1].saldoAvesFin
      : lote.pollitasRecibidas;

  const avesEncasetadas =
    lote.avesEncasetadasManual !== null &&
    lote.avesEncasetadasManual !== undefined &&
    lote.avesEncasetadasManual > 0
      ? lote.avesEncasetadasManual
      : avesFinLevante;

  // 2. Producción diaria (fusionando recogidas múltiples y alimento único por día)
  const prodByDateRaw = new Map<string, RegistroDiarioProduccion>();
  for (const r of produccionRecords) {
    if (!r.eliminadoEn && r.loteId === lote.id) prodByDateRaw.set(r.fecha, r);
  }
  const recogidasActiveByDate = new Map<string, RecogidaHuevo[]>();
  for (const rec of recogidasActiveLote) {
    const arr = recogidasActiveByDate.get(rec.fecha) ?? [];
    arr.push(rec);
    recogidasActiveByDate.set(rec.fecha, arr);
  }

  const prodDateSet = new Set<string>(prodByDateRaw.keys());
  for (const r of recogidasActiveLote) prodDateSet.add(r.fecha);
  for (const a of alimentoAllLote) {
    if (a.eliminadoEn) continue;
    const dia = getDiaVida(lote.fechaNacimiento, a.fecha);
    if (a.etapa === 'produccion' || dia >= 127) prodDateSet.add(a.fecha);
  }

  const sortedProduccion: {
    raw: RegistroDiarioProduccion;
    recogidasCount: number;
    esParcial: boolean;
    porVerificar: boolean;
    hasFeedRecord: boolean;
  }[] = Array.from(prodDateSet)
    .sort((a, b) => a.localeCompare(b))
    .map((fecha) => {
      const base = prodByDateRaw.get(fecha);
      const key = `${lote.id}::${fecha}`;
      const recsDay = recogidasActiveByDate.get(fecha) ?? [];
      const hasRecogidasAuth = recogidasAuthKeys.has(key);
      const totalHuevosDia = hasRecogidasAuth
        ? recsDay.reduce((sum, r) => sum + Math.max(0, Math.round(r.cantidad || 0)), 0)
        : base?.huevosProducidos ?? 0;

      const hasAlimAuth = alimentoAuthKeys.has(key);
      const activeAlim = alimentoActiveByKey.get(key);
      const cierreDia = cierreByKey.get(key);
      const cerradoPorHora =
        fecha < fechaRefHoy ||
        (fecha === fechaRefHoy && horaActualRef >= alertasCfg.horaCierreRecogidas);
      const esParcial = hasRecogidasAuth ? !(cierreDia?.cerrado || cerradoPorHora) : false;
      const porVerificar = recsDay.some((r) => Boolean(r.porVerificar) && !r.verificadoConfirmado);
      const hasFeedRecord =
        Boolean(activeAlim) ||
        (!hasAlimAuth && Boolean(base && (base.consumoCantidad > 0 || base.litrosAgua > 0)));

      const fallbackMetaSource = recsDay[0] ?? activeAlim;
      const raw: RegistroDiarioProduccion = base
        ? {
            ...base,
            huevosProducidos: totalHuevosDia,
            productoConcentradoId: hasAlimAuth
              ? activeAlim?.productoConcentradoId
              : base.productoConcentradoId,
            consumoModo: hasAlimAuth
              ? activeAlim?.consumoModo ?? 'kg'
              : base.consumoModo,
            consumoCantidad: hasAlimAuth ? activeAlim?.consumoCantidad ?? 0 : base.consumoCantidad,
            litrosAgua: hasAlimAuth ? activeAlim?.litrosAgua ?? 0 : base.litrosAgua,
          }
        : {
            id: `virt-prod-${lote.id}-${fecha}`,
            granjaId: lote.granjaId,
            dispositivoId: fallbackMetaSource?.dispositivoId ?? lote.dispositivoId,
            creadoEn: fallbackMetaSource?.creadoEn ?? '',
            actualizadoEn: fallbackMetaSource?.actualizadoEn ?? '',
            eliminadoEn: null,
            autor: fallbackMetaSource?.autor ?? lote.autor,
            loteId: lote.id,
            fecha,
            mortalidad: 0,
            seleccion: 0,
            avesVendidasTrasladadas: 0,
            litrosAgua: activeAlim?.litrosAgua ?? 0,
            documentoEntradaAlimento: '',
            valorPorBulto: 0,
            bultosEntran: 0,
            consumoModo: activeAlim?.consumoModo ?? 'kg',
            consumoCantidad: activeAlim?.consumoCantidad ?? 0,
            productoConcentradoId: activeAlim?.productoConcentradoId,
            bultosTrasladados: 0,
            huevosProducidos: totalHuevosDia,
            descarteCantidad: 0,
            descartePrecioPromedio: 0,
            descarteComprador: '',
            pesoPromedioG: null,
            uniformidadPct: null,
            observaciones: activeAlim?.observaciones ?? '',
          };

      return {
        raw,
        recogidasCount: hasRecogidasAuth ? recsDay.length : totalHuevosDia > 0 ? 1 : 0,
        esParcial,
        porVerificar,
        hasFeedRecord,
      };
    });

  let saldoAvesProd = avesEncasetadas;
  let saldoAlimentoProdKg = saldoAlimentoKg;
  let ultimoValorBultoProd = ultimoValorBultoLevante;

  const mergedClasifRecords = mergeClasificacionesConRecogidas(
    clasificacionRecords,
    splitRecogidas
  );
  const clasifLoteMap = new Map<string, ClasificacionHuevoDiaria>();
  for (const c of mergedClasifRecords) {
    if (!c.eliminadoEn && c.loteId === lote.id) clasifLoteMap.set(c.fecha, c);
  }

  const produccionDias: ProduccionDiaCalculado[] = sortedProduccion.map((item) => {
    const rec = item.raw;
    const diaVida = getDiaVida(lote.fechaNacimiento, rec.fecha);
    const semana = getSemanaVida(diaVida);
    const saldoAvesInicio = saldoAvesProd;
    const bajas =
      rec.mortalidad +
      rec.seleccion +
      rec.avesVendidasTrasladadas +
      rec.descarteCantidad;
    const saldoAvesFin = Math.max(0, saldoAvesInicio - bajas);
    saldoAvesProd = saldoAvesFin;

    if (rec.valorPorBulto > 0) ultimoValorBultoProd = rec.valorPorBulto;

    const prodMatch = rec.productoConcentradoId
      ? concentradoData?.productos.find((p) => p.id === rec.productoConcentradoId)
      : undefined;
    const recKgPorBulto = prodMatch?.kgPorBulto && prodMatch.kgPorBulto > 0 ? prodMatch.kgPorBulto : kgPorBulto;

    const consumoKg =
      rec.consumoModo === 'kg' ? rec.consumoCantidad : rec.consumoCantidad * recKgPorBulto;
    const consumoBultos = recKgPorBulto > 0 ? consumoKg / recKgPorBulto : 0;
    const entradaKg = rec.bultosEntran * kgPorBulto;
    const trasladoKg = rec.bultosTrasladados * kgPorBulto;

    saldoAlimentoProdKg = saldoAlimentoProdKg + entradaKg - consumoKg - trasladoKg;
    const saldoAlimentoBultos = kgPorBulto > 0 ? saldoAlimentoProdKg / kgPorBulto : 0;

    const pctProduccionDiaria =
      saldoAvesFin > 0 ? (rec.huevosProducidos / saldoAvesFin) * 100 : null;
    const gAveDia = saldoAvesFin > 0 ? (consumoKg * 1000) / saldoAvesFin : null;
    const mlAguaAveDia = saldoAvesFin > 0 ? (rec.litrosAgua * 1000) / saldoAvesFin : null;
    const relacionAguaAlimento =
      gAveDia !== null && gAveDia > 0 && mlAguaAveDia !== null
        ? mlAguaAveDia / gAveDia
        : null;

    const weightedFromWarehouse =
      (rec.productoConcentradoId ? weightedPriceByProduct.get(rec.productoConcentradoId) : undefined) ??
      farmWeightedPriceKg;
    const precioKg =
      weightedFromWarehouse !== null && weightedFromWarehouse !== undefined && weightedFromWarehouse > 0
        ? weightedFromWarehouse
        : kgPorBulto > 0 && ultimoValorBultoProd > 0
        ? ultimoValorBultoProd / kgPorBulto
        : costosParametros.precioKgAlimentoDefectoCOP;

    const clasMatch = clasifLoteMap.get(rec.fecha);
    const totalClasDay = clasMatch
      ? TODAS_CATEGORIAS_HUEVO.reduce((acc, cat) => acc + Math.max(0, Math.round(clasMatch[cat.key] || 0)), 0)
      : 0;
    const huevosSinClasificar = Math.max(0, rec.huevosProducidos - totalClasDay);

    return {
      raw: rec,
      diaVida,
      semana,
      saldoAvesInicio,
      saldoAvesFin,
      consumoKg,
      consumoBultos,
      entradaKg,
      trasladoKg,
      saldoAlimentoKg: saldoAlimentoProdKg,
      saldoAlimentoBultos,
      pctProduccionDiaria,
      gAveDia,
      mlAguaAveDia,
      relacionAguaAlimento,
      ingresoDescarte: rec.descarteCantidad * rec.descartePrecioPromedio,
      costoAlimentoDiaCOP: consumoKg * precioKg,
      recogidasCount: item.recogidasCount,
      esParcial: item.esParcial,
      porVerificar: item.porVerificar,
      hasFeedRecord: item.hasFeedRecord,
      huevosSinClasificar,
    };
  });

  // 3. Clasificación diaria
  const prodByDate = new Map<string, ProduccionDiaCalculado>();
  for (const pd of produccionDias) prodByDate.set(pd.raw.fecha, pd);

  const clasificacionDias: ClasificacionDiaCalculada[] = [...mergedClasifRecords]
    .filter((c) => !c.eliminadoEn && c.loteId === lote.id)
    .sort((a, b) => a.fecha.localeCompare(b.fecha))
    .map((c) => {
      const prodMatch = prodByDate.get(c.fecha);
      return computeClasificacionDia(
        c,
        lote,
        prodMatch ? prodMatch.raw.huevosProducidos : null
      );
    });

  const clasifByWeek = new Map<number, ClasificacionDiaCalculada[]>();
  for (const cd of clasificacionDias) {
    const list = clasifByWeek.get(cd.semana) || [];
    list.push(cd);
    clasifByWeek.set(cd.semana, list);
  }

  const salidasLote = [...salidasRecords]
    .filter((s) => !s.eliminadoEn && s.loteId === lote.id)
    .sort((a, b) => a.fecha.localeCompare(b.fecha));

  const ventasHuevoLote = [...ventasHuevoRecords]
    .filter((v) => !v.eliminadoEn && v.estado !== 'anulada' && v.loteId === lote.id)
    .sort((a, b) => a.fecha.localeCompare(b.fecha));

  const otrasSalidasLote = [...otrasSalidasRecords]
    .filter((o) => !o.eliminadoEn && o.loteId === lote.id)
    .sort((a, b) => a.fecha.localeCompare(b.fecha));

  const salidasByWeek = new Map<number, { cantidad: number; ingresoCOP: number }>();
  const addSalidaWeek = (fecha: string, cantidad: number, ingresoCOP: number) => {
    const sem = getSemanaVida(getDiaVida(lote.fechaNacimiento, fecha));
    const cur = salidasByWeek.get(sem) ?? { cantidad: 0, ingresoCOP: 0 };
    cur.cantidad += cantidad;
    cur.ingresoCOP += ingresoCOP;
    salidasByWeek.set(sem, cur);
  };
  if (pepsLotSalesOverride) {
    for (const ps of pepsLotSalesOverride) {
      addSalidaWeek(ps.fecha, ps.cantidadHuevos, ps.ingresoCOP);
    }
  } else {
    for (const s of salidasLote) addSalidaWeek(s.fecha, s.cantidad, s.precioTotal);
    for (const v of ventasHuevoLote) addSalidaWeek(v.fecha, v.totalHuevos, v.totalCobrarCOP);
  }
  for (const o of otrasSalidasLote) addSalidaWeek(o.fecha, o.cantidadHuevos, 0);

  // Producción semanal
  const prodSemanasMap = new Map<number, ProduccionDiaCalculado[]>();
  for (const d of produccionDias) {
    const sem = Math.max(19, d.semana);
    const list = prodSemanasMap.get(sem) || [];
    list.push(d);
    prodSemanasMap.set(sem, list);
  }

  const produccionSemanas: ProduccionSemanaResumen[] = [];
  let acumMortSelProd = 0;
  let acumHuevosProd = 0;

  for (const sem of Array.from(prodSemanasMap.keys()).sort((a, b) => a - b)) {
    const dias = prodSemanasMap.get(sem)!;
    let mortSem = 0;
    let selSem = 0;
    let descarteSem = 0;
    let huevosSem = 0;
    let sumConsumoKg = 0;
    let sumBirdDays = 0;
    let ingresosDescarteSem = 0;
    let costoAlimSem = 0;
    let pesoAveG: number | null = null;
    let unifPct: number | null = null;

    for (const d of dias) {
      mortSem += d.raw.mortalidad;
      selSem += d.raw.seleccion;
      descarteSem += d.raw.descarteCantidad;
      huevosSem += d.raw.huevosProducidos;
      sumConsumoKg += d.consumoKg;
      sumBirdDays += d.saldoAvesFin;
      ingresosDescarteSem += d.ingresoDescarte;
      costoAlimSem += d.costoAlimentoDiaCOP;
      if (d.raw.pesoPromedioG !== null && d.raw.pesoPromedioG !== undefined) {
        pesoAveG = d.raw.pesoPromedioG;
      }
      if (d.raw.uniformidadPct !== null && d.raw.uniformidadPct !== undefined) {
        unifPct = d.raw.uniformidadPct;
      }
    }

    acumMortSelProd += mortSem + selSem;
    acumHuevosProd += huevosSem;

    const pctMortSelSemana =
      avesEncasetadas > 0 ? ((mortSem + selSem) / avesEncasetadas) * 100 : null;
    const pctMortSelAcumulado =
      avesEncasetadas > 0 ? (acumMortSelProd / avesEncasetadas) * 100 : null;
    const pctProduccionPonderado =
      sumBirdDays > 0 ? (huevosSem / sumBirdDays) * 100 : null;
    const haa = avesEncasetadas > 0 ? acumHuevosProd / avesEncasetadas : null;
    const consumoGAveDiaPonderado =
      sumBirdDays > 0 ? (sumConsumoKg * 1000) / sumBirdDays : null;
    const gramosAlimentoPorHuevo =
      huevosSem > 0 ? (sumConsumoKg * 1000) / huevosSem : null;
    const kgAlimentoPorDocena =
      gramosAlimentoPorHuevo !== null ? (gramosAlimentoPorHuevo * 12) / 1000 : null;

    const clasifsSem = clasifByWeek.get(sem) || [];
    let sumPesoTotalG = 0;
    let sumEggsClassified = 0;
    let huevosClasificadosSemana = 0;
    for (const c of clasifsSem) {
      sumPesoTotalG += c.pesoTotalG;
      sumEggsClassified += c.totalProcesado;
      huevosClasificadosSemana += c.totalClasificado;
    }
    const pesoPromedioHuevoG =
      sumEggsClassified > 0 ? sumPesoTotalG / sumEggsClassified : null;

    const masaHuevoTotalKg =
      pesoPromedioHuevoG !== null ? (pesoPromedioHuevoG * huevosSem) / 1000 : null;
    const avgBirdsWeek = dias.length > 0 ? sumBirdDays / dias.length : 0;
    const masaHuevoAveSemanaG =
      pesoPromedioHuevoG !== null && avgBirdsWeek > 0
        ? (pesoPromedioHuevoG * huevosSem) / avgBirdsWeek
        : null;

    const salidasSem = salidasByWeek.get(sem);
    const salidasHuevoSemana = salidasSem?.cantidad ?? 0;
    const ingresosHuevoSemanaCOP = salidasSem?.ingresoCOP ?? 0;

    const guia = getGuiaProduccionForWeek(sem, guiasCustom, lote.lineaGenetica);
    const guiaPctProduccion = guia?.pctProduccion ?? null;
    const guiaHaa = guia?.haa ?? null;
    const guiaMortAcumPct = guia?.mortalidadAcumPct ?? null;
    const guiaConsumoGAveDia = guia?.consumoGAveDia ?? null;
    const guiaPesoHuevoG = guia?.pesoHuevoG ?? null;
    const guiaPesoAveG = guia?.pesoAveG ?? null;

    const diferenciaPuntosProd =
      pctProduccionPonderado !== null && guiaPctProduccion !== null
        ? pctProduccionPonderado - guiaPctProduccion
        : null;

    produccionSemanas.push({
      semana: sem,
      diasRegistrados: dias.length,
      fechaInicio: dias[0].raw.fecha,
      fechaFin: dias[dias.length - 1].raw.fecha,
      saldoAvesFin: dias[dias.length - 1].saldoAvesFin,
      mortalidadSemana: mortSem,
      seleccionSemana: selSem,
      descarteSemana: descarteSem,
      pctMortSelSemana,
      pctMortSelAcumulado,
      huevosSemana: huevosSem,
      huevosClasificadosSemana,
      huevosAcumulados: acumHuevosProd,
      pctProduccionPonderado,
      haa,
      consumoGAveDiaPonderado,
      consumoTotalKg: sumConsumoKg,
      gramosAlimentoPorHuevo,
      kgAlimentoPorDocena,
      pesoPromedioHuevoG,
      masaHuevoTotalKg,
      masaHuevoAveSemanaG,
      pesoAveG,
      uniformidadPct: unifPct,
      salidasHuevoSemana,
      ingresosHuevoSemanaCOP,
      ingresosDescarteSemanaCOP: ingresosDescarteSem,
      costoAlimentoSemanaCOP: costoAlimSem,
      guiaPctProduccion,
      guiaHaa,
      guiaMortAcumPct,
      guiaConsumoGAveDia,
      guiaPesoHuevoG,
      guiaPesoAveG,
      diferenciaPuntosProd,
      semaforoProduccion: evaluateTrafficLight(pctProduccionPonderado, guiaPctProduccion, false),
      semaforoHaa: evaluateTrafficLight(haa, guiaHaa, false),
      semaforoMortalidad: evaluateTrafficLight(pctMortSelAcumulado, guiaMortAcumPct, true),
      semaforoConsumo: evaluateTrafficLight(consumoGAveDiaPonderado, guiaConsumoGAveDia, false),
      semaforoPesoHuevo: evaluateTrafficLight(pesoPromedioHuevoG, guiaPesoHuevoG, false),
    });
  }

  // Módulos 2, 6, 7, 8
  const manejosCalculados = computeManejosSanitarios(lote, manejosRecords);
  const inventarioResumen = computeInventarios(
    lote.id,
    movimientosInventario,
    clasificacionDias,
    inventarioConfig
  );
  const gastosAsignadosPorSemana =
    gastosData && gastosData.gastosGenerales.length > 0
      ? computeGastosAsignadosALotePorSemana(
          lote,
          gastosData.gastosGenerales,
          gastosData.categoriasConfig ?? DEFAULT_CATEGORIAS_GASTO,
          gastosData.lotes && gastosData.lotes.length > 0 ? gastosData.lotes : [lote],
          gastosData.allLevanteRecords ?? levanteRecords,
          gastosData.allProduccionRecords ?? produccionRecords
        )
      : undefined;

  const { semanas: costosLevanteCalculados, valorPollonaCOP } = computeCostosLevante(
    levanteSemanas,
    manejosCalculados,
    costosLevanteManual.filter((c) => c.loteId === lote.id),
    gastosAsignadosPorSemana
  );
  const costosProduccionCalculados = computeCostosProduccion(
    produccionSemanas,
    costosProduccionManual.filter((c) => c.loteId === lote.id),
    valorPollonaCOP,
    avesEncasetadas,
    costosParametros,
    gastosAsignadosPorSemana
  );
  const ventasYBalance = computeVentasYBalance(
    produccionSemanas,
    costosProduccionCalculados,
    ventasManuales.filter((v) => v.loteId === lote.id)
  );

  // Globales
  const totalHuevosProducidos = produccionDias.reduce((acc, d) => acc + d.raw.huevosProducidos, 0);
  const totalHuevosSalidas =
    salidasLote.reduce((acc, s) => acc + s.cantidad, 0) +
    ventasHuevoLote.reduce((acc, v) => acc + v.totalHuevos, 0) +
    otrasSalidasLote.reduce((acc, o) => acc + o.cantidadHuevos, 0);
  const saldoHuevoGranja = totalHuevosProducidos - totalHuevosSalidas;

  const saldoHuevosPorCalidad = computeSaldoHuevosPorCalidad(
    lote.id,
    clasificacionRecords,
    ventasHuevoRecords,
    otrasSalidasRecords,
    salidasRecords
  );

  const saldoAvesActual =
    produccionDias.length > 0
      ? produccionDias[produccionDias.length - 1].saldoAvesFin
      : avesFinLevante;

  const saldoAlimentoActualKg =
    produccionDias.length > 0
      ? produccionDias[produccionDias.length - 1].saldoAlimentoKg
      : levanteDias.length > 0
      ? levanteDias[levanteDias.length - 1].saldoAlimentoKg
      : 0;

  const saldoAlimentoActualBultos =
    kgPorBulto > 0 ? saldoAlimentoActualKg / kgPorBulto : 0;

  const hoy = todayISO();
  const edadDiasHoy = Math.max(1, getDiaVida(lote.fechaNacimiento, hoy));
  const edadSemanasHoy = getSemanaVida(edadDiasHoy);
  const fechaInicioSem19 = getFechaInicioSemana19(lote.fechaNacimiento);

  const missingLevanteDates = findMissingDatesBetween(levanteDias.map((d) => d.raw.fecha));
  const missingProduccionDates = findMissingDatesBetween(produccionDias.map((d) => d.raw.fecha));
  const clasificacionesConAlertaNegativa = clasificacionDias.filter((c) => c.alertaNegativo);

  return {
    kgPorBulto,
    fechaInicioSem19,
    edadDiasHoy,
    edadSemanasHoy,
    avesEncasetadas,
    saldoAvesActual,
    saldoAlimentoActualKg,
    saldoAlimentoActualBultos,
    totalHuevosProducidos,
    totalHuevosSalidas,
    saldoHuevoGranja,
    saldoHuevosPorCalidad,
    levanteDias,
    levanteSemanas,
    produccionDias,
    produccionSemanas,
    clasificacionDias,
    salidasLote,
    manejosCalculados,
    inventarioResumen,
    costosLevanteCalculados,
    valorPollonaCOP,
    costosProduccionCalculados,
    ventasYBalance,
    missingLevanteDates,
    missingProduccionDates,
    clasificacionesConAlertaNegativa,
  };
}

export function findMissingDatesBetween(sortedDates: string[]): string[] {
  if (sortedDates.length < 2) return [];
  const existing = new Set(sortedDates);
  const first = sortedDates[0];
  const last = sortedDates[sortedDates.length - 1];
  const totalSpan = diffDaysISO(first, last);
  if (totalSpan <= 0 || totalSpan > 700) return [];
  const missing: string[] = [];
  for (let i = 1; i < totalSpan; i++) {
    const candidate = addDaysISO(first, i);
    if (!existing.has(candidate)) missing.push(candidate);
  }
  return missing;
}

// --- FUSIÓN DE SINCRONIZACIÓN P2P (HLC + Detección de conflictos) ---
export interface MergeResult<T extends SyncMeta> {
  merged: T[];
  nuevos: number;
  actualizados: number;
  conflictos: SyncConflict[];
}

function getNaturalDayKey(tabla: SyncTableName, r: Record<string, unknown>): string | null {
  if (
    (tabla === 'registrosLevante' ||
      tabla === 'registrosProduccion' ||
      tabla === 'clasificacionesHuevo' ||
      tabla === 'registrosAlimentoDia' ||
      tabla === 'cierresRecogida') &&
    typeof r.loteId === 'string' &&
    typeof r.fecha === 'string'
  ) {
    return `${r.loteId}::${r.fecha}`;
  }
  if (
    tabla === 'alertasProductivas' &&
    typeof r.loteId === 'string' &&
    typeof r.fecha === 'string' &&
    typeof r.tipo === 'string'
  ) {
    return `${r.loteId}::${r.fecha}::${r.tipo}`;
  }
  if (tabla === 'cierresDia' && typeof r.fecha === 'string') {
    return r.fecha;
  }
  return null;
}

function payloadsDiffer(a: Record<string, unknown>, b: Record<string, unknown>): boolean {
  const ignore = new Set(['id', 'dispositivoId', 'creadoEn', 'actualizadoEn', 'autor']);
  const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
  for (const k of keys) {
    if (ignore.has(k)) continue;
    if (JSON.stringify(a[k] ?? null) !== JSON.stringify(b[k] ?? null)) {
      return true;
    }
  }
  return false;
}

/**
 * Fusiona registros locales con registros remotos:
 * - Gana el cambio más reciente (actualizadoEn HLC).
 * - Si dos teléfonos distintos editaron el mismo registro (o el mismo día de un lote)
 *   de forma concurrente después de la última sincronización mutua, conserva ambas versiones
 *   en `conflictos` para resolución manual lado a lado. Nunca pierde datos en silencio.
 */
export function mergeSyncCollection<T extends SyncMeta>(
  tabla: SyncTableName,
  localRecords: T[],
  remoteRecords: T[],
  lastPeerSyncHlc: string
): MergeResult<T> {
  const byId = new Map<string, T>(localRecords.map((r) => [r.id, r]));
  const byDayKey = new Map<string, T>();
  for (const r of localRecords) {
    const rec = r as unknown as Record<string, unknown>;
    const dk = getNaturalDayKey(tabla, rec);
    if (dk && !r.eliminadoEn) byDayKey.set(dk, r);
  }

  let nuevos = 0;
  let actualizados = 0;
  const conflictos: SyncConflict[] = [];

  for (const remote of remoteRecords) {
    const remoteRec = remote as unknown as Record<string, unknown>;
    const localSameId = byId.get(remote.id);
    const dk = getNaturalDayKey(tabla, remoteRec);
    const localSameDay = !localSameId && dk ? byDayKey.get(dk) : undefined;
    const local = localSameId ?? localSameDay;

    if (!local) {
      byId.set(remote.id, remote);
      if (dk && !remote.eliminadoEn) byDayKey.set(dk, remote);
      nuevos += 1;
      continue;
    }

    // Mismo registro exacto sin cambios relevantes
    if (local.actualizadoEn === remote.actualizadoEn) {
      continue;
    }

    const localRec = local as unknown as Record<string, unknown>;
    const bothModifiedSinceSync =
      local.dispositivoId !== remote.dispositivoId &&
      (!lastPeerSyncHlc ||
        (local.actualizadoEn > lastPeerSyncHlc && remote.actualizadoEn > lastPeerSyncHlc)) &&
      payloadsDiffer(localRec, remoteRec);

    if (bothModifiedSinceSync) {
      const etiquetaFecha =
        typeof remoteRec.fecha === 'string' ? ` · ${remoteRec.fecha}` : '';
      conflictos.push({
        id: `${tabla}::${local.id}::${remote.id}`,
        tabla,
        registroId: local.id,
        etiqueta: `${tabla}${etiquetaFecha}`,
        localRecord: local as SyncMeta & Record<string, unknown>,
        remoteRecord: remote as SyncMeta & Record<string, unknown>,
        detectadoEn: new Date().toISOString(),
        resueltoEn: null,
      });
      continue;
    }

    // Regla LWW (Last-Write-Wins) por HLC cuando es causal
    if (remote.actualizadoEn > local.actualizadoEn) {
      byId.set(local.id, { ...remote, id: local.id });
      actualizados += 1;
    }
  }

  return {
    merged: Array.from(byId.values()),
    nuevos,
    actualizados,
    conflictos,
  };
}

// --- MÓDULO 10: Ventas por calidad, precios vigentes, inventario por calidad y cobros ---

export function getFactorUnidadVenta(
  unidad: UnidadVentaHuevo,
  huevosPorPanal = 30
): number {
  const safePanal = Math.max(1, Math.round(huevosPorPanal || 30));
  switch (unidad) {
    case 'bandejas_30':
      return safePanal;
    case 'docenas':
      return 12;
    case 'huevos':
    default:
      return 1;
  }
}

export function convertirUnidadAHuevos(
  cantidad: number,
  unidad: UnidadVentaHuevo,
  huevosPorPanal = 30
): number {
  const safe = Math.max(0, Number(cantidad) || 0);
  return Math.round(safe * getFactorUnidadVenta(unidad, huevosPorPanal));
}

export function calcularLineaVenta(
  calidad: TipoSalidaHuevo,
  cantidad: number,
  unidad: UnidadVentaHuevo,
  precioPorUnidadCOP: number,
  huevosPorPanal = 30
): VentaHuevoDetalle {
  const safeQty = Math.max(0, Number(cantidad) || 0);
  const safePrice = Math.max(0, Number(precioPorUnidadCOP) || 0);
  return {
    calidad,
    cantidad: safeQty,
    unidad,
    cantidadHuevos: convertirUnidadAHuevos(safeQty, unidad, huevosPorPanal),
    precioPorUnidadCOP: safePrice,
    subtotalCOP: Math.round(safeQty * safePrice),
  };
}

export function calcularTotalesVenta(
  items: VentaHuevoDetalle[],
  descuentoCOP: number,
  valorPagadoInicialCOP: number
): {
  totalHuevos: number;
  subtotalVentaCOP: number;
  descuentoCOP: number;
  totalCobrarCOP: number;
  saldoPorCobrarCOP: number;
} {
  const totalHuevos = items.reduce((acc, it) => acc + it.cantidadHuevos, 0);
  const subtotalVentaCOP = items.reduce((acc, it) => acc + it.subtotalCOP, 0);
  const desc = Math.min(subtotalVentaCOP, Math.max(0, Math.round(Number(descuentoCOP) || 0)));
  const totalCobrarCOP = Math.max(0, subtotalVentaCOP - desc);
  const pagado = Math.max(0, Math.round(Number(valorPagadoInicialCOP) || 0));
  const saldoPorCobrarCOP = Math.max(0, totalCobrarCOP - pagado);
  return {
    totalHuevos,
    subtotalVentaCOP,
    descuentoCOP: desc,
    totalCobrarCOP,
    saldoPorCobrarCOP,
  };
}

export interface PrecioVigenteInfo {
  precioPorHuevoCOP: number;
  precioBandejaCOP: number;
  precioDocenaCOP: number;
  fechaVigencia: string | null;
  esPrecioCliente: boolean;
  origen: 'cliente' | 'lista' | 'base';
}

export function buildPreciosPorUnidades(
  precioIngresadoCOP: number,
  unidad: UnidadVentaHuevo,
  huevosPorPanal = 30
): {
  precioPorHuevoCOP: number;
  precioBandejaCOP: number;
  precioDocenaCOP: number;
} {
  const safePanal = Math.max(1, Math.round(huevosPorPanal || 30));
  const safe = Math.max(0, Math.round(Number(precioIngresadoCOP) || 0));
  if (unidad === 'bandejas_30') {
    const porHuevo = Math.round(safe / safePanal);
    return {
      precioPorHuevoCOP: porHuevo,
      precioBandejaCOP: safe,
      precioDocenaCOP: Math.round((safe / safePanal) * 12),
    };
  }
  if (unidad === 'docenas') {
    const porHuevo = Math.round(safe / 12);
    return {
      precioPorHuevoCOP: porHuevo,
      precioBandejaCOP: Math.round((safe / 12) * safePanal),
      precioDocenaCOP: safe,
    };
  }
  return {
    precioPorHuevoCOP: safe,
    precioBandejaCOP: Math.round(safe * safePanal),
    precioDocenaCOP: Math.round(safe * 12),
  };
}

export function convertirPrecioEntreUnidades(
  precioActualCOP: number,
  unidadActual: UnidadVentaHuevo,
  nuevaUnidad: UnidadVentaHuevo,
  huevosPorPanal = 30
): number {
  const safe = Math.max(0, Number(precioActualCOP) || 0);
  if (unidadActual === nuevaUnidad) return Math.round(safe);
  const factorOrigen = getFactorUnidadVenta(unidadActual, huevosPorPanal);
  const factorDestino = getFactorUnidadVenta(nuevaUnidad, huevosPorPanal);
  return Math.round((safe / factorOrigen) * factorDestino);
}

export function getPrecioPorUnidadDesdeVigente(
  vigente: Pick<PrecioVigenteInfo, 'precioPorHuevoCOP' | 'precioBandejaCOP' | 'precioDocenaCOP'>,
  unidad: UnidadVentaHuevo,
  huevosPorPanal = 30
): number {
  const safePanal = Math.max(1, Math.round(huevosPorPanal || 30));
  switch (unidad) {
    case 'bandejas_30':
      return safePanal === 30
        ? vigente.precioBandejaCOP ?? Math.round(vigente.precioPorHuevoCOP * 30)
        : Math.round(vigente.precioPorHuevoCOP * safePanal);
    case 'docenas':
      return vigente.precioDocenaCOP ?? Math.round(vigente.precioPorHuevoCOP * 12);
    case 'huevos':
    default:
      return vigente.precioPorHuevoCOP;
  }
}

export function getPrecioVigentePorCalidad(
  calidad: TipoSalidaHuevo,
  precios: PrecioCalidadHuevo[],
  fechaReferencia = todayISO(),
  cliente?: ClienteHuevo | null,
  huevosPorPanal = 30
): PrecioVigenteInfo {
  const safePanal = Math.max(1, Math.round(huevosPorPanal || 30));
  const especial = cliente && !cliente.eliminadoEn ? cliente.preciosEspeciales?.[calidad] : undefined;
  if (especial && especial.precioPorHuevoCOP > 0) {
    return {
      precioPorHuevoCOP: especial.precioPorHuevoCOP,
      precioBandejaCOP:
        safePanal === 30
          ? especial.precioBandejaCOP ?? Math.round(especial.precioPorHuevoCOP * 30)
          : Math.round(especial.precioPorHuevoCOP * safePanal),
      precioDocenaCOP: especial.precioDocenaCOP ?? Math.round(especial.precioPorHuevoCOP * 12),
      fechaVigencia: especial.fechaVigencia || especial.actualizadoEn.slice(0, 10),
      esPrecioCliente: true,
      origen: 'cliente',
    };
  }

  const activos = precios
    .filter((p) => !p.eliminadoEn && p.calidad === calidad && p.fechaVigencia <= fechaReferencia)
    .sort((a, b) => {
      const cmp = b.fechaVigencia.localeCompare(a.fechaVigencia);
      if (cmp !== 0) return cmp;
      return b.actualizadoEn.localeCompare(a.actualizadoEn);
    });

  if (activos.length > 0) {
    const top = activos[0];
    return {
      precioPorHuevoCOP: top.precioPorHuevoCOP,
      precioBandejaCOP:
        safePanal === 30
          ? top.precioBandejaCOP ?? Math.round(top.precioPorHuevoCOP * 30)
          : Math.round(top.precioPorHuevoCOP * safePanal),
      precioDocenaCOP: top.precioDocenaCOP ?? Math.round(top.precioPorHuevoCOP * 12),
      fechaVigencia: top.fechaVigencia,
      esPrecioCliente: false,
      origen: 'lista',
    };
  }

  const base = DEFAULT_PRECIOS_HUEVO_COP[calidad] ?? 0;
  return {
    precioPorHuevoCOP: base,
    precioBandejaCOP: Math.round(base * safePanal),
    precioDocenaCOP: Math.round(base * 12),
    fechaVigencia: null,
    esPrecioCliente: false,
    origen: 'base',
  };
}

export function getPreciosProgramadosFuturos(
  precios: PrecioCalidadHuevo[],
  fechaReferencia = todayISO()
): PrecioCalidadHuevo[] {
  return precios
    .filter((p) => !p.eliminadoEn && p.fechaVigencia > fechaReferencia)
    .sort((a, b) => a.fechaVigencia.localeCompare(b.fechaVigencia));
}

export interface SaldoHuevoCalidad {
  calidad: TipoSalidaHuevo;
  label: string;
  clasificado: number;
  vendido: number;
  otrasSalidas: number;
  saldo: number;
}

export function computeSaldoHuevosPorCalidad(
  loteId: string,
  clasificaciones: ClasificacionHuevoDiaria[],
  ventasHuevo: VentaHuevo[],
  otrasSalidas: OtraSalidaHuevo[],
  legacySalidas: SalidaHuevo[] = []
): SaldoHuevoCalidad[] {
  const clasifMap = new Map<TipoSalidaHuevo, number>();
  const vendMap = new Map<TipoSalidaHuevo, number>();
  const otraMap = new Map<TipoSalidaHuevo, number>();

  for (const c of clasificaciones) {
    if (c.eliminadoEn || c.loteId !== loteId) continue;
    for (const cat of TODAS_CATEGORIAS_HUEVO) {
      clasifMap.set(cat.key, (clasifMap.get(cat.key) ?? 0) + (c[cat.key] || 0));
    }
  }

  for (const v of ventasHuevo) {
    if (v.eliminadoEn || v.estado === 'anulada' || v.loteId !== loteId) continue;
    for (const it of v.items) {
      vendMap.set(it.calidad, (vendMap.get(it.calidad) ?? 0) + it.cantidadHuevos);
    }
  }

  for (const o of otrasSalidas) {
    if (o.eliminadoEn || o.loteId !== loteId) continue;
    otraMap.set(o.calidad, (otraMap.get(o.calidad) ?? 0) + o.cantidadHuevos);
  }

  for (const s of legacySalidas) {
    if (s.eliminadoEn || s.loteId !== loteId) continue;
    if (s.precioTotal > 0) {
      vendMap.set(s.tipo, (vendMap.get(s.tipo) ?? 0) + s.cantidad);
    } else {
      otraMap.set(s.tipo, (otraMap.get(s.tipo) ?? 0) + s.cantidad);
    }
  }

  return CALIDADES_VENTA_HUEVO.map((cat) => {
    const clasificado = clasifMap.get(cat.key) ?? 0;
    const vendido = vendMap.get(cat.key) ?? 0;
    const otras = otraMap.get(cat.key) ?? 0;
    return {
      calidad: cat.key,
      label: cat.label,
      clasificado,
      vendido,
      otrasSalidas: otras,
      saldo: clasificado - vendido - otras,
    };
  });
}

export type SemaforoAntiguedadCartera = 'verde' | 'amarillo' | 'rojo' | 'pagada' | 'anulada';

export interface VentaHuevoCalculada {
  raw: VentaHuevo;
  abonos: CobroAbono[];
  totalPagadoCOP: number;
  totalPagadoBrutoCOP: number;
  saldoPorCobrarCOP: number;
  pagada: boolean;
  anulada: boolean;
  estadoFactura: EstadoFacturaVenta;
  bloqueadaEdicion: boolean;
  sobrepagada: boolean;
  excedenteCOP: number;
  ultimaFechaPago: string | null;
  fechaLimitePago: string | null;
  fechaCancelacion: string | null;
  diasSinPago: number;
  vencidaPorFechaLimite: boolean;
  semaforoAntiguedad: SemaforoAntiguedadCartera;
  alertaMora: boolean;
}

export interface ComputeVentasEstadoOptions {
  includeAnuladas?: boolean;
}

export function computeVentasEstado(
  ventas: VentaHuevo[],
  abonos: CobroAbono[],
  fechaReferencia = todayISO(),
  diasAlertaCobro = 15,
  options: ComputeVentasEstadoOptions = {}
): VentaHuevoCalculada[] {
  const { includeAnuladas = false } = options;
  const abonosByVenta = new Map<string, CobroAbono[]>();
  for (const a of abonos) {
    if (a.eliminadoEn) continue;
    const list = abonosByVenta.get(a.ventaId) ?? [];
    list.push(a);
    abonosByVenta.set(a.ventaId, list);
  }

  return ventas
    .filter((v) => !v.eliminadoEn && (includeAnuladas || v.estado !== 'anulada'))
    .map((v) => {
      const anulada = v.estado === 'anulada';
      const list = (abonosByVenta.get(v.id) ?? []).sort(
        (a, b) => a.fecha.localeCompare(b.fecha) || a.creadoEn.localeCompare(b.creadoEn)
      );
      const sumaAbonos = list.reduce((acc, a) => acc + a.montoCOP, 0);
      const totalPagadoBrutoCOP = v.valorPagadoInicialCOP + sumaAbonos;
      const excedenteCOP = anulada ? 0 : Math.max(0, totalPagadoBrutoCOP - v.totalCobrarCOP);
      const sobrepagada = excedenteCOP > 0;
      const totalPagadoCOP = anulada ? 0 : Math.min(v.totalCobrarCOP, totalPagadoBrutoCOP);
      const saldoPorCobrarCOP = anulada ? 0 : Math.max(0, v.totalCobrarCOP - totalPagadoCOP);
      const pagada = !anulada && !v.valorPendiente && saldoPorCobrarCOP === 0;
      const estadoFactura: EstadoFacturaVenta = anulada
        ? 'anulada'
        : pagada
        ? 'pagada_cerrada'
        : 'pendiente';
      const bloqueadaEdicion = anulada || (pagada && !v.reabiertaEn);

      const ultimaFechaPago =
        list.length > 0
          ? list[list.length - 1].fecha
          : v.valorPagadoInicialCOP > 0
          ? v.fecha
          : null;
      const fechaCancelacion = pagada
        ? v.fechaCancelacion || ultimaFechaPago || v.fecha
        : null;
      const fechaLimitePago = v.fechaLimitePago ?? null;
      const fechaBaseMora = ultimaFechaPago ?? v.fecha;
      const diasSinPago =
        pagada || anulada ? 0 : Math.max(0, diffDaysISO(fechaBaseMora, fechaReferencia));
      const vencidaPorFechaLimite =
        !pagada && !anulada && Boolean(fechaLimitePago && fechaReferencia > fechaLimitePago);
      const alertaMora =
        !pagada && !anulada && (vencidaPorFechaLimite || diasSinPago > diasAlertaCobro);

      let semaforoAntiguedad: SemaforoAntiguedadCartera = 'verde';
      if (anulada) {
        semaforoAntiguedad = 'anulada';
      } else if (pagada) {
        semaforoAntiguedad = 'pagada';
      } else if (alertaMora) {
        semaforoAntiguedad = 'rojo';
      } else if (
        diasSinPago >= Math.max(1, Math.floor(diasAlertaCobro * 0.5)) ||
        (fechaLimitePago && diffDaysISO(fechaReferencia, fechaLimitePago) <= 3)
      ) {
        semaforoAntiguedad = 'amarillo';
      }

      return {
        raw: v,
        abonos: list,
        totalPagadoCOP,
        totalPagadoBrutoCOP,
        saldoPorCobrarCOP,
        pagada,
        anulada,
        estadoFactura,
        bloqueadaEdicion,
        sobrepagada,
        excedenteCOP,
        ultimaFechaPago,
        fechaLimitePago,
        fechaCancelacion,
        diasSinPago,
        vencidaPorFechaLimite,
        semaforoAntiguedad,
        alertaMora,
      };
    })
    .sort((a, b) => b.raw.fecha.localeCompare(a.raw.fecha) || b.raw.creadoEn.localeCompare(a.raw.creadoEn));
}

export interface CarteraClienteResumen {
  clienteId: string;
  clienteNombre: string;
  telefono: string;
  totalCompradoCOP: number;
  totalPagadoCOP: number;
  saldoPorCobrarCOP: number;
  cantidadHuevos: number;
  desdeFecha: string | null;
  maxDiasSinPago: number;
  alertaMora: boolean;
  semaforoAntiguedad: SemaforoAntiguedadCartera;
  ventasPendientes: VentaHuevoCalculada[];
  abonosRecientes: CobroAbono[];
}

export function computeCarteraPorCliente(
  ventasCalc: VentaHuevoCalculada[],
  clientes: ClienteHuevo[]
): CarteraClienteResumen[] {
  const clientesMap = new Map(clientes.filter((c) => !c.eliminadoEn).map((c) => [c.id, c]));
  const grouped = new Map<string, VentaHuevoCalculada[]>();

  for (const vc of ventasCalc) {
    if (vc.anulada) continue;
    const key = vc.raw.clienteId || vc.raw.clienteNombre || 'sin-cliente';
    const list = grouped.get(key) ?? [];
    list.push(vc);
    grouped.set(key, list);
  }

  const out: CarteraClienteResumen[] = [];
  for (const [key, list] of grouped.entries()) {
    const cli = clientesMap.get(key);
    const clienteNombre = cli?.nombre ?? list[0].raw.clienteNombre ?? 'Cliente general';
    const telefono = cli?.telefono ?? '';
    const totalCompradoCOP = list.reduce((acc, v) => acc + v.raw.totalCobrarCOP, 0);
    const totalPagadoCOP = list.reduce((acc, v) => acc + v.totalPagadoCOP, 0);
    const saldoPorCobrarCOP = list.reduce((acc, v) => acc + v.saldoPorCobrarCOP, 0);
    const cantidadHuevos = list.reduce((acc, v) => acc + v.raw.totalHuevos, 0);
    const pendientes = list
      .filter((v) => !v.pagada && !v.anulada)
      .sort((a, b) => a.raw.fecha.localeCompare(b.raw.fecha));
    const desdeFecha = pendientes.length > 0 ? pendientes[0].raw.fecha : null;
    const maxDiasSinPago = pendientes.reduce((m, v) => Math.max(m, v.diasSinPago), 0);
    const alertaMora = pendientes.some((v) => v.alertaMora);
    const semaforoAntiguedad: SemaforoAntiguedadCartera =
      pendientes.length === 0
        ? 'pagada'
        : pendientes.some((v) => v.semaforoAntiguedad === 'rojo')
        ? 'rojo'
        : pendientes.some((v) => v.semaforoAntiguedad === 'amarillo')
        ? 'amarillo'
        : 'verde';
    const abonosRecientes = list
      .flatMap((v) => v.abonos)
      .sort((a, b) => b.fecha.localeCompare(a.fecha));

    out.push({
      clienteId: key,
      clienteNombre,
      telefono,
      totalCompradoCOP,
      totalPagadoCOP,
      saldoPorCobrarCOP,
      cantidadHuevos,
      desdeFecha,
      maxDiasSinPago,
      alertaMora,
      semaforoAntiguedad,
      ventasPendientes: pendientes,
      abonosRecientes,
    });
  }

  return out.sort((a, b) => b.saldoPorCobrarCOP - a.saldoPorCobrarCOP);
}

export interface ResumenPorCalidadItem {
  calidad: TipoSalidaHuevo;
  label: string;
  cantidadHuevos: number;
  dineroIngresadoCOP: number;
  precioPromedioPonderadoCOP: number | null;
  participacionPct: number;
  margenPorHuevoCOP: number | null;
}

export interface ResumenDineroResult {
  totalVendidoCOP: number;
  dineroRecibidoCOP: number;
  dineroPorCobrarCOP: number;
  totalHuevosVendidos: number;
  costoPromedioPorHuevoCOP: number | null;
  porCalidad: ResumenPorCalidadItem[];
  porCliente: CarteraClienteResumen[];
  descartes: Array<{
    fecha: string;
    cantidad: number;
    precioPromedio: number;
    totalCOP: number;
    comprador: string;
  }>;
  totalDescarteCOP: number;
}

export function computeResumenDinero(
  ventasCalc: VentaHuevoCalculada[],
  clientes: ClienteHuevo[],
  produccionDias: ProduccionDiaCalculado[],
  costosProduccion: CostoProduccionCalculado[],
  costoPromedioPorHuevoOverride?: number | null,
  abonosEnPeriodo?: CobroAbono[],
  ventasAnuladasIds?: Set<string>
): ResumenDineroResult {
  const ventasValidas = ventasCalc.filter((v) => !v.anulada);
  const totalVendidoCOP = ventasValidas.reduce((acc, v) => acc + v.raw.totalCobrarCOP, 0);
  const dineroRecibidoCOP =
    abonosEnPeriodo !== undefined
      ? ventasValidas.reduce(
          (acc, v) => acc + Math.min(v.raw.totalCobrarCOP, v.raw.valorPagadoInicialCOP),
          0
        ) +
        abonosEnPeriodo
          .filter((a) => !a.eliminadoEn && !(ventasAnuladasIds && ventasAnuladasIds.has(a.ventaId)))
          .reduce((acc, a) => acc + a.montoCOP, 0)
      : ventasValidas.reduce((acc, v) => acc + v.totalPagadoCOP, 0);
  const dineroPorCobrarCOP = ventasValidas.reduce((acc, v) => acc + v.saldoPorCobrarCOP, 0);
  const totalHuevosVendidos = ventasValidas.reduce((acc, v) => acc + v.raw.totalHuevos, 0);

  const totalCostos = costosProduccion.reduce((acc, c) => acc + c.costoTotalSemanaCOP, 0);
  const totalHuevosCosteados = costosProduccion.reduce((acc, c) => acc + c.huevosSemana, 0);
  const costoPromedioPorHuevoCOP =
    costoPromedioPorHuevoOverride !== undefined && costoPromedioPorHuevoOverride !== null
      ? costoPromedioPorHuevoOverride
      : totalHuevosCosteados > 0
      ? totalCostos / totalHuevosCosteados
      : null;

  const calMap = new Map<TipoSalidaHuevo, { huevos: number; dinero: number }>();
  for (const vc of ventasValidas) {
    const ratioDescuento =
      vc.raw.subtotalVentaCOP > 0 ? vc.raw.totalCobrarCOP / vc.raw.subtotalVentaCOP : 1;
    for (const it of vc.raw.items) {
      const cur = calMap.get(it.calidad) ?? { huevos: 0, dinero: 0 };
      cur.huevos += it.cantidadHuevos;
      cur.dinero += it.subtotalCOP * ratioDescuento;
      calMap.set(it.calidad, cur);
    }
  }

  const porCalidad: ResumenPorCalidadItem[] = Array.from(calMap.entries())
    .map(([calidad, d]) => {
      const precioProm = d.huevos > 0 ? d.dinero / d.huevos : null;
      const margen =
        precioProm !== null && costoPromedioPorHuevoCOP !== null
          ? precioProm - costoPromedioPorHuevoCOP
          : null;
      return {
        calidad,
        label: getCalidadLabel(calidad),
        cantidadHuevos: d.huevos,
        dineroIngresadoCOP: Math.round(d.dinero),
        precioPromedioPonderadoCOP: precioProm,
        participacionPct: totalVendidoCOP > 0 ? (d.dinero / totalVendidoCOP) * 100 : 0,
        margenPorHuevoCOP: margen,
      };
    })
    .sort((a, b) => b.dineroIngresadoCOP - a.dineroIngresadoCOP);

  const porCliente = computeCarteraPorCliente(ventasCalc, clientes);

  const descartes = produccionDias
    .filter((p) => p.raw.descarteCantidad > 0)
    .map((p) => ({
      fecha: p.raw.fecha,
      cantidad: p.raw.descarteCantidad,
      precioPromedio: p.raw.descartePrecioPromedio,
      totalCOP: p.raw.descarteCantidad * p.raw.descartePrecioPromedio,
      comprador: p.raw.descarteComprador || 'Sin comprador',
    }));
  const totalDescarteCOP = descartes.reduce((acc, d) => acc + d.totalCOP, 0);

  return {
    totalVendidoCOP,
    dineroRecibidoCOP,
    dineroPorCobrarCOP,
    totalHuevosVendidos,
    costoPromedioPorHuevoCOP,
    porCalidad,
    porCliente,
    descartes,
    totalDescarteCOP,
  };
}

// =====================================================================
// BODEGA ÚNICA DE HUEVO (TODA LA GRANJA), PEPS, CIERRE Y PROYECCIÓN
// =====================================================================

export interface BodegaEntradaLoteDetalle {
  loteId: string;
  numeroLote: string;
  cantidadHuevos: number;
}

export interface BodegaCalidadDiaRow {
  calidad: TipoSalidaHuevo;
  label: string;
  saldoInicial: number;
  entraHoy: number;
  detallePorLote: BodegaEntradaLoteDetalle[];
  vendidoHoy: number;
  otrasSalidasHoy: number;
  ajustesHoy: number;
  saldoFinal: number;
}

export interface BodegaDiaResumen {
  fecha: string;
  porCalidad: BodegaCalidadDiaRow[];
  totalSaldoInicial: number;
  totalEntra: number;
  totalVendido: number;
  totalOtrasSalidas: number;
  totalAjustes: number;
  totalSaldoFinal: number;
  vendidoCOP: number;
  ingresadoCOP: number;
  sinVentas: boolean;
}

export interface HuevoEnvejecidoAlerta {
  calidad: TipoSalidaHuevo;
  label: string;
  cantidadHuevos: number;
  fechaMasAntigua: string;
  diasEnBodega: number;
  loteNombre: string;
}

export interface BodegaEstadoResult {
  dias: BodegaDiaResumen[];
  diaSeleccionado: BodegaDiaResumen;
  saldoActualPorCalidad: SaldoHuevoCalidad[];
  totalSaldoActualHuevos: number;
  calidadesNegativas: SaldoHuevoCalidad[];
  asignacionesPorVentaId: Record<string, VentaLoteAsignacion[]>;
  pepsSalesByLote: Record<string, PepsLotWeekSale[]>;
  huevosEnvejecidos: HuevoEnvejecidoAlerta[];
}

interface FifoBatch {
  loteId: string;
  numeroLote: string;
  fechaProduccion: string;
  remaining: number;
}

export function mergeClasificacionesConRecogidas(
  clasificaciones: ClasificacionHuevoDiaria[],
  recogidasHuevo: RecogidaHuevo[] = []
): ClasificacionHuevoDiaria[] {
  const activeClas = clasificaciones.filter((c) => !c.eliminadoEn);
  const recsConClasif = recogidasHuevo.filter(
    (r) =>
      !r.eliminadoEn &&
      r.clasificacion &&
      TODAS_CATEGORIAS_HUEVO.some((cat) => Math.max(0, Math.round(r.clasificacion?.[cat.key] ?? 0)) > 0)
  );
  if (recsConClasif.length === 0) return clasificaciones;

  const map = new Map<string, ClasificacionHuevoDiaria>();
  for (const c of activeClas) {
    map.set(`${c.loteId}::${c.fecha}`, { ...c });
  }
  for (const rec of recsConClasif) {
    const key = `${rec.loteId}::${rec.fecha}`;
    const existing = map.get(key);
    const target: ClasificacionHuevoDiaria = existing
      ? { ...existing }
      : {
          id: `rec-clas-${rec.loteId}-${rec.fecha}`,
          granjaId: rec.granjaId,
          dispositivoId: rec.dispositivoId,
          creadoEn: rec.creadoEn,
          actualizadoEn: rec.actualizadoEn,
          eliminadoEn: null,
          autor: rec.autor,
          loteId: rec.loteId,
          fecha: rec.fecha,
          AAAA: 0,
          AAA: 0,
          AA: 0,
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
    for (const cat of TODAS_CATEGORIAS_HUEVO) {
      const add = Math.max(0, Math.round(rec.clasificacion?.[cat.key] ?? 0));
      target[cat.key] = (target[cat.key] || 0) + add;
    }
    map.set(key, target);
  }
  return Array.from(map.values());
}

/**
 * Calcula el estado dinámico de la Bodega Única de Huevo de toda la granja,
 * su historial cronológico día por día, las asignaciones PEPS (FIFO) por lote
 * para cada venta/salida, y la alerta de huevos envejecidos.
 */
export function computeBodegaEstado(
  lotes: Lote[],
  clasificaciones: ClasificacionHuevoDiaria[],
  ventasHuevo: VentaHuevo[],
  otrasSalidas: OtraSalidaHuevo[],
  ajustesBodega: AjusteBodegaHuevo[] = [],
  legacySalidas: SalidaHuevo[] = [],
  fechaReferencia = todayISO(),
  diasAlertaVejezHuevo = 7,
  cobrosAbono: CobroAbono[] = [],
  recogidasHuevo: RecogidaHuevo[] = []
): BodegaEstadoResult {
  const activeLotes = lotes.filter((l) => !l.eliminadoEn);
  const activeLoteIds = new Set(activeLotes.map((l) => l.id));
  const loteNameMap = new Map(activeLotes.map((l) => [l.id, l.numeroLote]));
  const filterByLoteExists = activeLotes.length > 0;
  const fallbackLoteId = activeLotes[0]?.id ?? 'GRANJA';

  const effectiveClasificaciones = mergeClasificacionesConRecogidas(
    clasificaciones,
    recogidasHuevo
  );
  const activeClas = effectiveClasificaciones.filter(
    (c) => !c.eliminadoEn && (!filterByLoteExists || activeLoteIds.has(c.loteId))
  );
  const activeRecogidas = recogidasHuevo.filter(
    (r) => !r.eliminadoEn && (!filterByLoteExists || activeLoteIds.has(r.loteId))
  );
  const activeVentas = ventasHuevo.filter((v) => !v.eliminadoEn && v.estado !== 'anulada');
  const activeOtras = otrasSalidas.filter((o) => !o.eliminadoEn);
  const activeAjustes = ajustesBodega.filter((a) => !a.eliminadoEn);
  const activeLegacy = legacySalidas.filter((s) => !s.eliminadoEn);
  const activeAbonos = cobrosAbono.filter((a) => !a.eliminadoEn);

  const dateSet = new Set<string>();
  for (const c of activeClas) dateSet.add(c.fecha);
  for (const r of activeRecogidas) dateSet.add(r.fecha);
  for (const v of activeVentas) dateSet.add(v.fecha);
  for (const o of activeOtras) dateSet.add(o.fecha);
  for (const a of activeAjustes) dateSet.add(a.fecha);
  for (const s of activeLegacy) dateSet.add(s.fecha);
  dateSet.add(fechaReferencia);

  const sortedDates = Array.from(dateSet).sort((a, b) => a.localeCompare(b));

  // Indexar movimientos por fecha y calidad
  const clasByDate = new Map<string, ClasificacionHuevoDiaria[]>();
  for (const c of activeClas) {
    const list = clasByDate.get(c.fecha) ?? [];
    list.push(c);
    clasByDate.set(c.fecha, list);
  }

  const recogidasByDateLote = new Map<string, Map<string, number>>();
  for (const r of activeRecogidas) {
    const loteMap = recogidasByDateLote.get(r.fecha) ?? new Map<string, number>();
    loteMap.set(r.loteId, (loteMap.get(r.loteId) ?? 0) + Math.max(0, Math.round(r.cantidad || 0)));
    recogidasByDateLote.set(r.fecha, loteMap);
  }

  const ventasByDate = new Map<string, VentaHuevo[]>();
  for (const v of activeVentas) {
    const list = ventasByDate.get(v.fecha) ?? [];
    list.push(v);
    ventasByDate.set(v.fecha, list);
  }

  const otrasByDate = new Map<string, OtraSalidaHuevo[]>();
  for (const o of activeOtras) {
    const list = otrasByDate.get(o.fecha) ?? [];
    list.push(o);
    otrasByDate.set(o.fecha, list);
  }

  const ajustesByDate = new Map<string, AjusteBodegaHuevo[]>();
  for (const a of activeAjustes) {
    const list = ajustesByDate.get(a.fecha) ?? [];
    list.push(a);
    ajustesByDate.set(a.fecha, list);
  }

  const legacyByDate = new Map<string, SalidaHuevo[]>();
  for (const s of activeLegacy) {
    const list = legacyByDate.get(s.fecha) ?? [];
    list.push(s);
    legacyByDate.set(s.fecha, list);
  }

  const abonosByDate = new Map<string, number>();
  for (const ab of activeAbonos) {
    abonosByDate.set(ab.fecha, (abonosByDate.get(ab.fecha) ?? 0) + ab.montoCOP);
  }

  // Acumuladores globales y colas PEPS por calidad
  const runningSaldo = new Map<TipoSalidaHuevo, number>();
  const totalClasMap = new Map<TipoSalidaHuevo, number>();
  const totalVendMap = new Map<TipoSalidaHuevo, number>();
  const totalOtraMap = new Map<TipoSalidaHuevo, number>();
  const totalAjusteMap = new Map<TipoSalidaHuevo, number>();
  const fifoQueues = new Map<TipoSalidaHuevo, FifoBatch[]>();

  for (const cat of CALIDADES_VENTA_HUEVO) {
    runningSaldo.set(cat.key, 0);
    totalClasMap.set(cat.key, 0);
    totalVendMap.set(cat.key, 0);
    totalOtraMap.set(cat.key, 0);
    totalAjusteMap.set(cat.key, 0);
    fifoQueues.set(cat.key, []);
  }

  const asignacionesPorVentaId: Record<string, VentaLoteAsignacion[]> = {};
  const pepsSalesByLote: Record<string, PepsLotWeekSale[]> = {};

  const addPepsLotSale = (loteId: string, fecha: string, cantidadHuevos: number, ingresoCOP: number) => {
    if (!loteId || loteId === 'AJUSTE') return;
    const arr = pepsSalesByLote[loteId] ?? [];
    arr.push({ fecha, cantidadHuevos, ingresoCOP });
    pepsSalesByLote[loteId] = arr;
  };

  const consumeFifo = (
    calidad: TipoSalidaHuevo,
    huevosSolicitados: number,
    fallbackExitLoteId?: string
  ): VentaLoteAsignacion[] => {
    const queue = fifoQueues.get(calidad) ?? [];
    let rem = Math.max(0, Math.round(huevosSolicitados));
    const allocations: VentaLoteAsignacion[] = [];

    for (const batch of queue) {
      if (rem <= 0) break;
      if (batch.remaining <= 0) continue;
      const take = Math.min(batch.remaining, rem);
      batch.remaining -= take;
      rem -= take;
      allocations.push({
        loteId: batch.loteId,
        numeroLote: batch.numeroLote,
        calidad,
        fechaProduccion: batch.fechaProduccion,
        cantidadHuevos: take,
      });
    }

    if (rem > 0) {
      const targetLote =
        fallbackExitLoteId && fallbackExitLoteId !== 'GRANJA' && activeLoteIds.has(fallbackExitLoteId)
          ? fallbackExitLoteId
          : fallbackLoteId;
      allocations.push({
        loteId: targetLote,
        numeroLote: loteNameMap.get(targetLote) ?? 'Granja',
        calidad,
        fechaProduccion: '',
        cantidadHuevos: rem,
      });
    }

    return allocations;
  };

  const dias: BodegaDiaResumen[] = [];

  for (const fecha of sortedDates) {
    const clasToday = (clasByDate.get(fecha) ?? []).sort((a, b) =>
      a.loteId.localeCompare(b.loteId)
    );
    const ventasToday = (ventasByDate.get(fecha) ?? []).sort((a, b) =>
      a.creadoEn.localeCompare(b.creadoEn)
    );
    const otrasToday = (otrasByDate.get(fecha) ?? []).sort((a, b) =>
      a.creadoEn.localeCompare(b.creadoEn)
    );
    const ajustesToday = (ajustesByDate.get(fecha) ?? []).sort((a, b) =>
      a.creadoEn.localeCompare(b.creadoEn)
    );
    const legacyToday = legacyByDate.get(fecha) ?? [];

    // 1. Empujar entradas de clasificación del día (y huevos recogidos sin clasificar) a colas PEPS antes de consumir salidas del día
    const gradedTotalByLoteToday = new Map<string, number>();
    for (const c of clasToday) {
      const loteNum = loteNameMap.get(c.loteId) ?? 'Lote';
      let sumGradedLote = 0;
      for (const cat of TODAS_CATEGORIAS_HUEVO) {
        const qty = Math.max(0, Math.round(c[cat.key] || 0));
        if (qty > 0) {
          sumGradedLote += qty;
          fifoQueues.get(cat.key)!.push({
            loteId: c.loteId,
            numeroLote: loteNum,
            fechaProduccion: fecha,
            remaining: qty,
          });
        }
      }
      gradedTotalByLoteToday.set(c.loteId, (gradedTotalByLoteToday.get(c.loteId) ?? 0) + sumGradedLote);
    }

    const sinClasifByLoteToday = new Map<string, number>();
    const recsLoteMap = recogidasByDateLote.get(fecha);
    if (recsLoteMap) {
      for (const [loteId, totalRec] of recsLoteMap.entries()) {
        const graded = gradedTotalByLoteToday.get(loteId) ?? 0;
        const sinClasif = Math.max(0, totalRec - graded);
        if (sinClasif > 0) {
          sinClasifByLoteToday.set(loteId, sinClasif);
          fifoQueues.get('Sin clasificar')!.push({
            loteId,
            numeroLote: loteNameMap.get(loteId) ?? 'Lote',
            fechaProduccion: fecha,
            remaining: sinClasif,
          });
        }
      }
    }

    // 2. Empujar ajustes positivos a colas PEPS
    for (const a of ajustesToday) {
      if (a.diferenciaHuevos > 0) {
        const queue = fifoQueues.get(a.calidad);
        if (queue) {
          queue.push({
            loteId: fallbackLoteId,
            numeroLote: 'Ajuste inventario',
            fechaProduccion: fecha,
            remaining: Math.round(a.diferenciaHuevos),
          });
        }
      }
    }

    // 3. Consumir ventas del día vía PEPS
    let vendidoCOP = 0;
    let pagadoInicialHoy = 0;
    for (const v of ventasToday) {
      vendidoCOP += v.totalCobrarCOP;
      pagadoInicialHoy += Math.min(v.totalCobrarCOP, v.valorPagadoInicialCOP);
      const ratioDescuento =
        v.subtotalVentaCOP > 0 ? v.totalCobrarCOP / v.subtotalVentaCOP : 1;
      const ventaAsigs: VentaLoteAsignacion[] = [];

      for (const it of v.items) {
        const asigs = consumeFifo(it.calidad, it.cantidadHuevos, v.loteId);
        ventaAsigs.push(...asigs);
        const itemNetoCOP = it.subtotalCOP * ratioDescuento;
        for (const asig of asigs) {
          const shareCOP =
            it.cantidadHuevos > 0
              ? itemNetoCOP * (asig.cantidadHuevos / it.cantidadHuevos)
              : 0;
          addPepsLotSale(asig.loteId, v.fecha, asig.cantidadHuevos, shareCOP);
        }
      }
      asignacionesPorVentaId[v.id] = ventaAsigs;
    }

    // 4. Consumir otras salidas, ajustes negativos y salidas heredadas del día vía PEPS
    for (const o of otrasToday) {
      consumeFifo(o.calidad, o.cantidadHuevos, o.loteId);
    }
    for (const a of ajustesToday) {
      if (a.diferenciaHuevos < 0) {
        consumeFifo(a.calidad, Math.abs(Math.round(a.diferenciaHuevos)));
      }
    }
    for (const s of legacyToday) {
      const asigs = consumeFifo(s.tipo, s.cantidad, s.loteId);
      if (s.precioTotal > 0) {
        for (const asig of asigs) {
          const shareCOP =
            s.cantidad > 0 ? s.precioTotal * (asig.cantidadHuevos / s.cantidad) : 0;
          addPepsLotSale(asig.loteId, s.fecha, asig.cantidadHuevos, shareCOP);
        }
      }
    }

    // 5. Construir resumen por calidad del día
    const porCalidad: BodegaCalidadDiaRow[] = CALIDADES_VENTA_HUEVO.map((cat) => {
      const saldoInicial = runningSaldo.get(cat.key) ?? 0;

      const detalleMap = new Map<string, number>();
      let entraHoy = 0;
      if (cat.key !== 'Sin clasificar') {
        for (const c of clasToday) {
          const cant = Math.max(0, Math.round(c[cat.key as CategoriaHuevo] || 0));
          if (cant > 0) {
            entraHoy += cant;
            detalleMap.set(c.loteId, (detalleMap.get(c.loteId) ?? 0) + cant);
          }
        }
      } else {
        for (const [loteId, cant] of sinClasifByLoteToday.entries()) {
          if (cant > 0) {
            entraHoy += cant;
            detalleMap.set(loteId, (detalleMap.get(loteId) ?? 0) + cant);
          }
        }
      }

      const detallePorLote: BodegaEntradaLoteDetalle[] = Array.from(detalleMap.entries()).map(
        ([loteId, cantidadHuevos]) => ({
          loteId,
          numeroLote: loteNameMap.get(loteId) ?? 'Lote',
          cantidadHuevos,
        })
      );

      let vendidoHoy = 0;
      for (const v of ventasToday) {
        for (const it of v.items) {
          if (it.calidad === cat.key) vendidoHoy += it.cantidadHuevos;
        }
      }
      for (const s of legacyToday) {
        if (s.tipo === cat.key && s.precioTotal > 0) vendidoHoy += s.cantidad;
      }

      let otrasSalidasHoy = 0;
      for (const o of otrasToday) {
        if (o.calidad === cat.key) otrasSalidasHoy += o.cantidadHuevos;
      }
      for (const s of legacyToday) {
        if (s.tipo === cat.key && s.precioTotal <= 0) otrasSalidasHoy += s.cantidad;
      }

      let ajustesHoy = 0;
      for (const a of ajustesToday) {
        if (a.calidad === cat.key) ajustesHoy += Math.round(a.diferenciaHuevos);
      }

      const saldoFinal = saldoInicial + entraHoy - vendidoHoy - otrasSalidasHoy + ajustesHoy;
      runningSaldo.set(cat.key, saldoFinal);

      if (fecha <= fechaReferencia) {
        totalClasMap.set(cat.key, (totalClasMap.get(cat.key) ?? 0) + entraHoy);
        totalVendMap.set(cat.key, (totalVendMap.get(cat.key) ?? 0) + vendidoHoy);
        totalOtraMap.set(cat.key, (totalOtraMap.get(cat.key) ?? 0) + otrasSalidasHoy);
        totalAjusteMap.set(cat.key, (totalAjusteMap.get(cat.key) ?? 0) + ajustesHoy);
      }

      return {
        calidad: cat.key,
        label: cat.label,
        saldoInicial,
        entraHoy,
        detallePorLote,
        vendidoHoy,
        otrasSalidasHoy,
        ajustesHoy,
        saldoFinal,
      };
    });

    const totalSaldoInicial = porCalidad.reduce((a, r) => a + r.saldoInicial, 0);
    const totalEntra = porCalidad.reduce((a, r) => a + r.entraHoy, 0);
    const totalVendido = porCalidad.reduce((a, r) => a + r.vendidoHoy, 0);
    const totalOtrasSalidas = porCalidad.reduce((a, r) => a + r.otrasSalidasHoy, 0);
    const totalAjustes = porCalidad.reduce((a, r) => a + r.ajustesHoy, 0);
    const totalSaldoFinal = porCalidad.reduce((a, r) => a + r.saldoFinal, 0);

    dias.push({
      fecha,
      porCalidad,
      totalSaldoInicial,
      totalEntra,
      totalVendido,
      totalOtrasSalidas,
      totalAjustes,
      totalSaldoFinal,
      vendidoCOP,
      ingresadoCOP: pagadoInicialHoy + (abonosByDate.get(fecha) ?? 0),
      sinVentas: totalVendido === 0,
    });
  }

  const diaSeleccionado =
    dias.find((d) => d.fecha === fechaReferencia) ??
    dias[dias.length - 1] ?? {
      fecha: fechaReferencia,
      porCalidad: CALIDADES_VENTA_HUEVO.map((c) => ({
        calidad: c.key,
        label: c.label,
        saldoInicial: 0,
        entraHoy: 0,
        detallePorLote: [],
        vendidoHoy: 0,
        otrasSalidasHoy: 0,
        ajustesHoy: 0,
        saldoFinal: 0,
      })),
      totalSaldoInicial: 0,
      totalEntra: 0,
      totalVendido: 0,
      totalOtrasSalidas: 0,
      totalAjustes: 0,
      totalSaldoFinal: 0,
      vendidoCOP: 0,
      ingresadoCOP: 0,
      sinVentas: true,
    };

  const saldoActualPorCalidad: SaldoHuevoCalidad[] = CALIDADES_VENTA_HUEVO.map((cat) => {
    const clasificado = totalClasMap.get(cat.key) ?? 0;
    const vendido = totalVendMap.get(cat.key) ?? 0;
    const otras = totalOtraMap.get(cat.key) ?? 0;
    const aj = totalAjusteMap.get(cat.key) ?? 0;
    return {
      calidad: cat.key,
      label: cat.label,
      clasificado: clasificado + Math.max(0, aj),
      vendido,
      otrasSalidas: otras + Math.max(0, -aj),
      saldo: clasificado - vendido - otras + aj,
    };
  });

  const totalSaldoActualHuevos = saldoActualPorCalidad.reduce((a, s) => a + s.saldo, 0);
  const calidadesNegativas = saldoActualPorCalidad.filter((s) => s.saldo < 0);

  // Detectar huevos envejecidos (> diasAlertaVejezHuevo días en bodega sin venderse)
  const huevosEnvejecidos: HuevoEnvejecidoAlerta[] = [];
  for (const cat of CALIDADES_VENTA_HUEVO) {
    const queue = fifoQueues.get(cat.key) ?? [];
    let agedEggs = 0;
    let oldestDate: string | null = null;
    let oldestLote = '';
    for (const batch of queue) {
      if (batch.remaining <= 0 || !batch.fechaProduccion) continue;
      const age = diffDaysISO(batch.fechaProduccion, fechaReferencia);
      if (age > diasAlertaVejezHuevo) {
        agedEggs += batch.remaining;
        if (!oldestDate || batch.fechaProduccion < oldestDate) {
          oldestDate = batch.fechaProduccion;
          oldestLote = batch.numeroLote;
        }
      }
    }
    if (agedEggs > 0 && oldestDate) {
      huevosEnvejecidos.push({
        calidad: cat.key,
        label: cat.label,
        cantidadHuevos: agedEggs,
        fechaMasAntigua: oldestDate,
        diasEnBodega: diffDaysISO(oldestDate, fechaReferencia),
        loteNombre: oldestLote,
      });
    }
  }
  huevosEnvejecidos.sort((a, b) => b.diasEnBodega - a.diasEnBodega);

  return {
    dias,
    diaSeleccionado,
    saldoActualPorCalidad,
    totalSaldoActualHuevos,
    calidadesNegativas,
    asignacionesPorVentaId,
    pepsSalesByLote,
    huevosEnvejecidos,
  };
}

export interface LoteSinClasificarAlerta {
  loteId: string;
  numeroLote: string;
  huevosProducidos: number;
  totalClasificado: number;
  sinClasificar: number;
}

export interface DiaSinCierreAlerta {
  fecha: string;
  entraHuevos: number;
  vendidoHuevos: number;
  saldoFinalHuevos: number;
}

export interface CierreEstadoResult {
  fecha: string;
  resumenDia: BodegaDiaResumen;
  cierreGuardado: CierreDiaBodega | null;
  lotesSinClasificar: LoteSinClasificarAlerta[];
  diasSinCierreConfirmado: DiaSinCierreAlerta[];
  porCobrarHoyCOP: number;
}

export function computeCierresEstado(
  fechaCierre: string,
  bodega: BodegaEstadoResult,
  lotes: Lote[],
  registrosProduccion: RegistroDiarioProduccion[],
  clasificaciones: ClasificacionHuevoDiaria[],
  ventasHuevo: VentaHuevo[],
  cobrosAbono: CobroAbono[],
  cierresDia: CierreDiaBodega[],
  fechaHoy = todayISO(),
  recogidasHuevo: RecogidaHuevo[] = []
): CierreEstadoResult {
  const activeLotes = lotes.filter((l) => !l.eliminadoEn);
  const activeCierres = cierresDia.filter((c) => !c.eliminadoEn);
  const cierreByFecha = new Map<string, CierreDiaBodega>();
  for (const c of activeCierres) cierreByFecha.set(c.fecha, c);

  const resumenDia =
    bodega.dias.find((d) => d.fecha === fechaCierre) ?? bodega.diaSeleccionado;
  const cierreGuardado = cierreByFecha.get(fechaCierre) ?? null;
  const effectiveClasificaciones = mergeClasificacionesConRecogidas(
    clasificaciones,
    recogidasHuevo
  );

  // Lotes con huevos producidos en `fechaCierre` que aún tienen huevo sin clasificar
  const lotesSinClasificar: LoteSinClasificarAlerta[] = [];
  for (const lote of activeLotes) {
    const recsDay = recogidasHuevo.filter(
      (r) => !r.eliminadoEn && r.loteId === lote.id && r.fecha === fechaCierre
    );
    const hasRecAuth = recogidasHuevo.some(
      (r) => r.loteId === lote.id && r.fecha === fechaCierre
    );
    const prod = registrosProduccion.find(
      (r) => !r.eliminadoEn && r.loteId === lote.id && r.fecha === fechaCierre
    );
    const huevosDia = hasRecAuth
      ? recsDay.reduce((acc, r) => acc + Math.max(0, Math.round(r.cantidad || 0)), 0)
      : prod?.huevosProducidos ?? 0;
    if (huevosDia <= 0) continue;
    const clas = effectiveClasificaciones.find(
      (c) => !c.eliminadoEn && c.loteId === lote.id && c.fecha === fechaCierre
    );
    let totalClas = 0;
    if (clas) {
      for (const cat of TODAS_CATEGORIAS_HUEVO) {
        totalClas += Math.max(0, Math.round(clas[cat.key] || 0));
      }
    }
    const sinClasificar = huevosDia - totalClas;
    if (sinClasificar > 0) {
      lotesSinClasificar.push({
        loteId: lote.id,
        numeroLote: lote.numeroLote,
        huevosProducidos: huevosDia,
        totalClasificado: totalClas,
        sinClasificar,
      });
    }
  }

  // Detectar días anteriores a hoy con movimientos/producción y sin cierre confirmado
  const prodDatesSet = new Set([
    ...registrosProduccion
      .filter((r) => !r.eliminadoEn && r.huevosProducidos > 0 && r.fecha < fechaHoy)
      .map((r) => r.fecha),
    ...recogidasHuevo
      .filter((r) => !r.eliminadoEn && r.cantidad > 0 && r.fecha < fechaHoy)
      .map((r) => r.fecha),
  ]);
  const diasSinCierreConfirmado: DiaSinCierreAlerta[] = [];
  for (const d of bodega.dias) {
    if (d.fecha >= fechaHoy) continue;
    const tuvoActividad =
      d.totalEntra > 0 ||
      d.totalVendido > 0 ||
      d.totalOtrasSalidas > 0 ||
      d.totalAjustes !== 0 ||
      prodDatesSet.has(d.fecha);
    if (!tuvoActividad) continue;
    const c = cierreByFecha.get(d.fecha);
    if (!c || !c.confirmado) {
      diasSinCierreConfirmado.push({
        fecha: d.fecha,
        entraHuevos: d.totalEntra,
        vendidoHuevos: d.totalVendido,
        saldoFinalHuevos: d.totalSaldoFinal,
      });
    }
  }
  diasSinCierreConfirmado.sort((a, b) => b.fecha.localeCompare(a.fecha));

  const ventasEstado = computeVentasEstado(ventasHuevo, cobrosAbono, fechaCierre);
  const porCobrarHoyCOP = ventasEstado
    .filter((v) => v.raw.fecha === fechaCierre)
    .reduce((acc, v) => acc + v.saldoPorCobrarCOP, 0);

  return {
    fecha: fechaCierre,
    resumenDia,
    cierreGuardado,
    lotesSinClasificar,
    diasSinCierreConfirmado,
    porCobrarHoyCOP,
  };
}

export interface BodegaMananaCalidadRow {
  calidad: TipoSalidaHuevo;
  label: string;
  enBodegaHuevos: number;
  estimadoMananaHuevos: number;
  totalMananaHuevos: number;
  pedidoMananaHuevos: number;
  diferenciaHuevos: number; // totalMananaHuevos - pedidoMananaHuevos
  semaforoPedido: 'verde' | 'amarillo' | 'rojo' | 'sin_pedido';
}

export interface BodegaMananaResumen {
  fechaHoy: string;
  fechaManana: string;
  metodo: MetodoProyeccionManana;
  totalEnBodegaHuevos: number;
  totalEstimadoMananaHuevos: number;
  totalDisponibleMananaHuevos: number;
  totalPedidosMananaHuevos: number;
  porCalidad: BodegaMananaCalidadRow[];
  pedidosManana: PedidoHuevo[];
  semaforoGlobal: 'verde' | 'amarillo' | 'rojo' | 'sin_pedido';
}

const DEFAULT_FALLBACK_MIX: Partial<Record<CategoriaHuevo, number>> = {
  AAAA: 0.03,
  AAA: 0.14,
  AA: 0.42,
  A: 0.25,
  B: 0.09,
  C: 0.03,
  Congolo: 0.01,
  revolturaGrande: 0.01,
  revolturaMediana: 0.01,
  revolturaPequena: 0.005,
  roto: 0.005,
};

export function computeBodegaParaManana(
  fechaHoy: string,
  bodegaHoy: BodegaEstadoResult,
  lotes: Lote[],
  registrosLevante: RegistroDiarioLevante[],
  registrosProduccion: RegistroDiarioProduccion[],
  clasificaciones: ClasificacionHuevoDiaria[],
  pedidosHuevo: PedidoHuevo[] = [],
  guiasCustom: GuiaGeneticaCustom[] = [],
  metodo: MetodoProyeccionManana = 'guia',
  huevosPorPanal = 30
): BodegaMananaResumen {
  const fechaManana = addDaysISO(fechaHoy, 1);
  const activeLotes = lotes.filter((l) => !l.eliminadoEn);
  const enBodegaMap = new Map<TipoSalidaHuevo, number>(
    bodegaHoy.saldoActualPorCalidad.map((s) => [s.calidad, Math.max(0, s.saldo)])
  );

  const estimadoMap = new Map<TipoSalidaHuevo, number>();
  for (const c of CALIDADES_VENTA_HUEVO) estimadoMap.set(c.key, 0);

  if (metodo === 'promedio_7_dias') {
    const desde = addDaysISO(fechaHoy, -6);
    const recientes = clasificaciones.filter(
      (c) => !c.eliminadoEn && c.fecha >= desde && c.fecha <= fechaHoy
    );
    const daysSet = new Set(recientes.map((c) => c.fecha));
    const divisor = Math.max(1, daysSet.size);
    for (const c of recientes) {
      for (const cat of TODAS_CATEGORIAS_HUEVO) {
        const cur = estimadoMap.get(cat.key) ?? 0;
        estimadoMap.set(cat.key, cur + Math.max(0, c[cat.key] || 0) / divisor);
      }
    }
    for (const cat of TODAS_CATEGORIAS_HUEVO) {
      estimadoMap.set(cat.key, Math.round(estimadoMap.get(cat.key) ?? 0));
    }
  } else {
    // Método 'guia': (% producción de guía × aves vivas) distribuido por mezcla de últimos 7 días
    const desde = addDaysISO(fechaHoy, -6);
    for (const lote of activeLotes) {
      const diaManana = getDiaVida(lote.fechaNacimiento, fechaManana);
      if (diaManana < 127) continue; // Aún en levante mañana
      const semManana = getSemanaVida(diaManana);
      const guia = getGuiaProduccionForWeek(semManana, guiasCustom, lote.lineaGenetica);
      if (!guia || guia.pctProduccion <= 0) continue;

      // Aves vivas actuales del lote
      const prodLote = registrosProduccion
        .filter((r) => !r.eliminadoEn && r.loteId === lote.id && r.fecha <= fechaHoy)
        .sort((a, b) => a.fecha.localeCompare(b.fecha));
      const levLote = registrosLevante
        .filter((r) => !r.eliminadoEn && r.loteId === lote.id && r.fecha <= fechaHoy)
        .sort((a, b) => a.fecha.localeCompare(b.fecha));

      let avesVivas =
        lote.avesEncasetadasManual && lote.avesEncasetadasManual > 0
          ? lote.avesEncasetadasManual
          : lote.pollitasRecibidas;
      for (const r of levLote) {
        avesVivas = Math.max(
          0,
          avesVivas - r.mortalidad - r.seleccion - r.avesVendidasTrasladadas
        );
      }
      if (lote.avesEncasetadasManual && lote.avesEncasetadasManual > 0) {
        avesVivas = lote.avesEncasetadasManual;
      }
      for (const r of prodLote) {
        avesVivas = Math.max(
          0,
          avesVivas - r.mortalidad - r.seleccion - r.avesVendidasTrasladadas - r.descarteCantidad
        );
      }

      if (avesVivas <= 0) continue;
      const huevosEsperadosLote = Math.round(avesVivas * (guia.pctProduccion / 100));

      // Distribución últimos 7 días del lote (o todas si no hay en 7 días)
      const clasLote7d = clasificaciones.filter(
        (c) => !c.eliminadoEn && c.loteId === lote.id && c.fecha >= desde && c.fecha <= fechaHoy
      );
      const clasLoteAny =
        clasLote7d.length > 0
          ? clasLote7d
          : clasificaciones.filter((c) => !c.eliminadoEn && c.loteId === lote.id);

      const sumByCat = new Map<CategoriaHuevo, number>();
      let sumTotal = 0;
      for (const c of clasLoteAny) {
        for (const cat of TODAS_CATEGORIAS_HUEVO) {
          const val = Math.max(0, c[cat.key] || 0);
          sumByCat.set(cat.key, (sumByCat.get(cat.key) ?? 0) + val);
          sumTotal += val;
        }
      }

      for (const cat of TODAS_CATEGORIAS_HUEVO) {
        const share =
          sumTotal > 0
            ? (sumByCat.get(cat.key) ?? 0) / sumTotal
            : DEFAULT_FALLBACK_MIX[cat.key] ?? 0;
        const added = Math.round(huevosEsperadosLote * share);
        estimadoMap.set(cat.key, (estimadoMap.get(cat.key) ?? 0) + added);
      }
    }
  }

  const pedidosManana = pedidosHuevo
    .filter((p) => !p.eliminadoEn && p.estado === 'pendiente' && p.fechaEntrega === fechaManana)
    .sort((a, b) => a.creadoEn.localeCompare(b.creadoEn));

  const pedidosMap = new Map<TipoSalidaHuevo, number>();
  for (const p of pedidosManana) {
    for (const it of p.items) {
      pedidosMap.set(it.calidad, (pedidosMap.get(it.calidad) ?? 0) + it.cantidadHuevos);
    }
  }

  const porCalidad: BodegaMananaCalidadRow[] = CALIDADES_VENTA_HUEVO.map((cat) => {
    const enBodegaHuevos = enBodegaMap.get(cat.key) ?? 0;
    const estimadoMananaHuevos = estimadoMap.get(cat.key) ?? 0;
    const totalMananaHuevos = enBodegaHuevos + estimadoMananaHuevos;
    const pedidoMananaHuevos = pedidosMap.get(cat.key) ?? 0;
    const diferenciaHuevos = totalMananaHuevos - pedidoMananaHuevos;

    let semaforoPedido: BodegaMananaCalidadRow['semaforoPedido'] = 'sin_pedido';
    if (pedidoMananaHuevos > 0) {
      if (diferenciaHuevos < 0) {
        semaforoPedido = 'rojo';
      } else if (diferenciaHuevos < Math.max(huevosPorPanal, Math.round(pedidoMananaHuevos * 0.1))) {
        semaforoPedido = 'amarillo';
      } else {
        semaforoPedido = 'verde';
      }
    }

    return {
      calidad: cat.key,
      label: cat.label,
      enBodegaHuevos,
      estimadoMananaHuevos,
      totalMananaHuevos,
      pedidoMananaHuevos,
      diferenciaHuevos,
      semaforoPedido,
    };
  });

  const totalEnBodegaHuevos = porCalidad.reduce((a, r) => a + r.enBodegaHuevos, 0);
  const totalEstimadoMananaHuevos = porCalidad.reduce((a, r) => a + r.estimadoMananaHuevos, 0);
  const totalDisponibleMananaHuevos = totalEnBodegaHuevos + totalEstimadoMananaHuevos;
  const totalPedidosMananaHuevos = porCalidad.reduce((a, r) => a + r.pedidoMananaHuevos, 0);

  const hasRed = porCalidad.some((r) => r.semaforoPedido === 'rojo');
  const hasYellow = porCalidad.some((r) => r.semaforoPedido === 'amarillo');
  const hasGreen = porCalidad.some((r) => r.semaforoPedido === 'verde');
  const semaforoGlobal: BodegaMananaResumen['semaforoGlobal'] = hasRed
    ? 'rojo'
    : hasYellow
    ? 'amarillo'
    : hasGreen
    ? 'verde'
    : 'sin_pedido';

  return {
    fechaHoy,
    fechaManana,
    metodo,
    totalEnBodegaHuevos,
    totalEstimadoMananaHuevos,
    totalDisponibleMananaHuevos,
    totalPedidosMananaHuevos,
    porCalidad,
    pedidosManana,
    semaforoGlobal,
  };
}

export function buildCierreWhatsAppText(
  granjaNombre: string,
  cierre: CierreEstadoResult,
  bodegaManana: BodegaMananaResumen | null,
  huevosPorPanal = 30
): string {
  const r = cierre.resumenDia;
  const lines: string[] = [
    `*CIERRE DEL DÍA · ${granjaNombre.toUpperCase()}*`,
    `Fecha: ${formatDateCO(cierre.fecha)}`,
    '',
    `*Movimiento de huevo hoy:*`,
    `• Saldo anterior: ${formatPanalesYHuevos(r.totalSaldoInicial, huevosPorPanal)}`,
    `• Entra hoy: ${formatPanalesYHuevos(r.totalEntra, huevosPorPanal)}`,
    `• Vendido hoy: ${formatPanalesYHuevos(r.totalVendido, huevosPorPanal)}`,
    `• Otras salidas: ${formatPanalesYHuevos(r.totalOtrasSalidas, huevosPorPanal)}`,
    ...(r.totalAjustes !== 0
      ? [`• Ajustes inventario: ${formatPanalesYHuevos(r.totalAjustes, huevosPorPanal)}`]
      : []),
    `• *Queda en bodega:* ${formatPanalesYHuevos(r.totalSaldoFinal, huevosPorPanal)}`,
    '',
    `*Dinero del día:*`,
    r.sinVentas
      ? `• Hoy no hubo ventas; todo queda en bodega.`
      : `• Vendido: ${formatCOP(r.vendidoCOP)} | Ingresado: ${formatCOP(r.ingresadoCOP)} | Por cobrar: ${formatCOP(cierre.porCobrarHoyCOP)}`,
  ];

  const conSaldo = r.porCalidad.filter((c) => c.saldoFinal > 0);
  if (conSaldo.length > 0) {
    lines.push('', `*Saldo en bodega por calidad:*`);
    for (const c of conSaldo) {
      lines.push(`• ${c.label}: ${formatPanalesYHuevos(c.saldoFinal, huevosPorPanal)}`);
    }
  }

  if (bodegaManana && bodegaManana.totalDisponibleMananaHuevos > 0) {
    lines.push(
      '',
      `*Bodega para mañana (${formatDateCO(bodegaManana.fechaManana)}):*`,
      `• En bodega hoy: ${formatPanalesYHuevos(bodegaManana.totalEnBodegaHuevos, huevosPorPanal)}`,
      `• Producción estimada: ${formatPanalesYHuevos(bodegaManana.totalEstimadoMananaHuevos, huevosPorPanal)}`,
      `• *Total estimado:* ${formatPanalesYHuevos(bodegaManana.totalDisponibleMananaHuevos, huevosPorPanal)}`,
      `*Bodega para mañana por calidad:*`
    );
    for (const row of bodegaManana.porCalidad) {
      if (row.totalMananaHuevos <= 0) continue;
      lines.push(
        `• ${row.label}: ${formatPanalesYHuevos(row.totalMananaHuevos, huevosPorPanal)} (${formatPanalesYHuevos(row.enBodegaHuevos, huevosPorPanal, 'panales', false)} bodega + ${formatPanalesYHuevos(row.estimadoMananaHuevos, huevosPorPanal, 'panales', false)} estimado)`
      );
    }
  }

  if (r.totalVendido === 0 && conSaldo.length === 0) {
    lines.push('', `Total huevos en bodega: ${formatInteger(r.totalSaldoFinal)}`);
  }

  return lines.join('\n');
}

export interface BodegaMigrationParityResult {
  preTotalHuevos: number;
  postTotalHuevos: number;
  diferenciaHuevos: number;
  parityOk: boolean;
}

/**
 * Verifica que la migración de saldos por lote hacia Bodega Única conserva exactamente el 100 % de los huevos.
 */
export function verifyBodegaMigrationParity(
  lotes: Lote[],
  clasificaciones: ClasificacionHuevoDiaria[],
  ventasHuevo: VentaHuevo[],
  otrasSalidas: OtraSalidaHuevo[],
  legacySalidas: SalidaHuevo[] = []
): BodegaMigrationParityResult {
  const activeLotes = lotes.filter((l) => !l.eliminadoEn);
  const activeLoteIds = new Set(activeLotes.map((l) => l.id));

  let preTotalHuevos = 0;
  for (const lote of activeLotes) {
    const saldos = computeSaldoHuevosPorCalidad(
      lote.id,
      clasificaciones,
      ventasHuevo,
      otrasSalidas,
      legacySalidas
    );
    preTotalHuevos += saldos.reduce((acc, s) => acc + s.saldo, 0);
  }

  // Sumar también ventas u otras salidas que ya estén marcadas como 'GRANJA' o sin lote específico
  for (const v of ventasHuevo) {
    if (v.eliminadoEn || v.estado === 'anulada') continue;
    if (!v.loteId || v.loteId === 'GRANJA' || (activeLotes.length > 0 && !activeLoteIds.has(v.loteId))) {
      preTotalHuevos -= v.totalHuevos;
    }
  }
  for (const o of otrasSalidas) {
    if (o.eliminadoEn) continue;
    if (!o.loteId || o.loteId === 'GRANJA' || (activeLotes.length > 0 && !activeLoteIds.has(o.loteId))) {
      preTotalHuevos -= o.cantidadHuevos;
    }
  }

  const bodega = computeBodegaEstado(
    lotes,
    clasificaciones,
    ventasHuevo,
    otrasSalidas,
    [],
    legacySalidas,
    '9999-12-31'
  );
  const postTotalHuevos = bodega.totalSaldoActualHuevos;
  const diferenciaHuevos = postTotalHuevos - preTotalHuevos;

  return {
    preTotalHuevos,
    postTotalHuevos,
    diferenciaHuevos,
    parityOk: diferenciaHuevos === 0,
  };
}

/**
 * Calcula el costo promedio ponderado por huevo de toda la granja sumando los costos y huevos
 * de todos los lotes activos en producción.
 */
export function computeFarmWeightedAvgCostCOP(
  lotes: Lote[],
  registrosLevante: RegistroDiarioLevante[],
  registrosProduccion: RegistroDiarioProduccion[],
  clasificaciones: ClasificacionHuevoDiaria[],
  salidas: SalidaHuevo[],
  manejos: ManejoSanitario[],
  movimientosInventario: MovimientoInventario[],
  costosLevante: CostoLevanteSemana[],
  costosProduccion: CostoProduccionSemana[],
  guiasCustom: GuiaGeneticaCustom[],
  inventarioConfig: InventarioConfig,
  costosParametros: CostosParametros,
  concentradoData?: {
    productos: ProductoConcentrado[];
    movimientos: MovimientoConcentrado[];
  },
  gastosData?: {
    gastosGenerales: GastoGeneral[];
    categoriasConfig?: CategoriaGastoConfig[];
  },
  dailySplitData?: {
    recogidasHuevo?: RecogidaHuevo[];
    cierresRecogida?: CierreRecogidaLote[];
    registrosAlimentoDia?: RegistroAlimentoDia[];
    alertasConfig?: Partial<AlertasConfig>;
    fechaReferencia?: string;
    horaActual?: string;
  }
): number | null {
  let totalCostos = 0;
  let totalHuevos = 0;
  for (const lote of lotes) {
    if (lote.eliminadoEn) continue;
    const an = computeLoteAnalytics(
      lote,
      registrosLevante,
      registrosProduccion,
      clasificaciones,
      salidas,
      manejos,
      movimientosInventario,
      costosLevante,
      costosProduccion,
      [],
      guiasCustom,
      inventarioConfig,
      costosParametros,
      [],
      [],
      undefined,
      concentradoData,
      gastosData
        ? {
            gastosGenerales: gastosData.gastosGenerales,
            categoriasConfig: gastosData.categoriasConfig,
            lotes,
            allLevanteRecords: registrosLevante,
            allProduccionRecords: registrosProduccion,
          }
        : undefined,
      dailySplitData
    );
    for (const cp of an.costosProduccionCalculados) {
      totalCostos += cp.costoTotalSemanaCOP;
      totalHuevos += cp.huevosSemana;
    }
  }
  return totalHuevos > 0 ? totalCostos / totalHuevos : null;
}

// --- MÓDULO 11: Bodega única de concentrado (separada de Bodega de huevo) ---

export function getDefaultProductoConcentradoForLote(
  lote: Lote,
  diaVida: number,
  productos: ProductoConcentrado[]
): ProductoConcentrado | undefined {
  const activos = productos.filter((p) => !p.eliminadoEn && p.activo);
  const pool = activos.length > 0 ? activos : productos.filter((p) => !p.eliminadoEn);
  if (pool.length === 0) return undefined;

  const targetKg = getKgPorBulto(lote.presentacionAlimento);
  const marcaLower = lote.marcaAlimento.trim().toLowerCase();
  const isProd = diaVida >= 127;

  const phaseScore = (p: ProductoConcentrado): number => {
    let score = 0;
    if (isProd) {
      if (
        p.fase === 'postura_1' ||
        p.fase === 'postura_2' ||
        p.fase === 'pico' ||
        p.fase === 'prepostura' ||
        p.fase.startsWith('postura_')
      ) {
        score += 4;
      }
    } else {
      if (p.fase === 'levante' || p.fase === 'iniciador' || p.fase === 'preiniciador') {
        score += 4;
      }
    }
    if (marcaLower && p.marca.toLowerCase().includes(marcaLower)) score += 2;
    if (p.kgPorBulto === targetKg) score += 1;
    return score;
  };

  return [...pool].sort((a, b) => phaseScore(b) - phaseScore(a))[0];
}

export interface ConcentradoLedgerEntry {
  id: string;
  fecha: string;
  productoId: string;
  productoNombre: string;
  kgPorBulto: number;
  tipo: 'entrada' | 'consumo' | 'otra_salida' | 'ajuste';
  deltaBultos: number;
  deltaKg: number;
  saldoDespuesBultos: number;
  saldoDespuesKg: number;
  loteId?: string;
  loteNombre?: string;
  proveedor?: string;
  numeroFactura?: string;
  precioPorBultoCOP?: number;
  totalCOP?: number;
  precioPendiente?: boolean;
  formaPago?: string;
  motivo?: string;
  notas?: string;
  sourceRecordId: string;
}

export interface ConcentradoProductoEstado {
  producto: ProductoConcentrado;
  saldoBultos: number;
  saldoKg: number;
  entradasBultos: number;
  entradasKg: number;
  consumoBultos: number;
  consumoKg: number;
  otrasSalidasBultos: number;
  otrasSalidasKg: number;
  ajustesBultos: number;
  ajustesKg: number;
  consumoDiarioPromedio7dKg: number;
  diasAutonomia: number | null;
  costoPromedioPonderadoKgCOP: number | null;
  costoPromedioPonderadoBultoCOP: number | null;
  alertaStockMinimo: boolean;
  alertaPocosDias: boolean;
  saldoNegativo: boolean;
  saldoNegativoHistorico: boolean;
  fechaPrimerNegativo: string | null;
  comprasPrecioPendiente: number;
}

export interface ConcentradoBodegaEstado {
  productos: ConcentradoProductoEstado[];
  ledger: ConcentradoLedgerEntry[];
  totalSaldoBultos: number;
  totalSaldoKg: number;
  consumoDiarioPromedio7dFarmKg: number;
  diasAutonomiaFarm: number | null;
  alertaStockMinimoCount: number;
  alertaPocosDiasCount: number;
  alertaFarmPocosDias: boolean;
  comprasPrecioPendienteTotal: number;
  productosNegativos: ConcentradoProductoEstado[];
}

interface RawConcentradoEvent {
  id: string;
  fecha: string;
  creadoEn: string;
  sortOrder: number; // 0: entrada, 1: consumo, 2: otra_salida, 3: ajuste
  productoId: string;
  tipo: 'entrada' | 'consumo' | 'otra_salida' | 'ajuste';
  deltaKg: number;
  deltaBultos: number;
  loteId?: string;
  loteNombre?: string;
  proveedor?: string;
  numeroFactura?: string;
  precioPorBultoCOP?: number;
  totalCOP?: number;
  precioPendiente?: boolean;
  formaPago?: string;
  motivo?: string;
  notas?: string;
  sourceRecordId: string;
}

export function computeConcentradoEstado(
  productos: ProductoConcentrado[],
  movimientosConcentrado: MovimientoConcentrado[],
  registrosLevante: RegistroDiarioLevante[],
  registrosProduccion: RegistroDiarioProduccion[],
  lotes: Lote[],
  fechaHasta = '9999-12-31',
  registrosAlimentoDia: RegistroAlimentoDia[] = []
): ConcentradoBodegaEstado {
  const activeProducts = productos.filter((p) => !p.eliminadoEn);
  const prodById = new Map(activeProducts.map((p) => [p.id, p]));
  const loteById = new Map(lotes.filter((l) => !l.eliminadoEn).map((l) => [l.id, l]));

  const events: RawConcentradoEvent[] = [];

  for (const m of movimientosConcentrado) {
    if (m.eliminadoEn || m.fecha > fechaHasta) continue;
    const prod = prodById.get(m.productoId);
    const kgPorBulto = prod?.kgPorBulto || 40;
    const sign = m.tipo === 'otra_salida' ? -1 : 1;
    const deltaKg =
      m.tipo === 'ajuste'
        ? m.cantidadKg
        : sign * Math.abs(m.cantidadKg || m.cantidadBultos * kgPorBulto);
    const deltaBultos = kgPorBulto > 0 ? deltaKg / kgPorBulto : m.cantidadBultos * sign;
    events.push({
      id: `mov-${m.id}`,
      fecha: m.fecha,
      creadoEn: m.creadoEn,
      sortOrder: m.tipo === 'entrada' ? 0 : m.tipo === 'otra_salida' ? 2 : 3,
      productoId: m.productoId,
      tipo: m.tipo,
      deltaKg,
      deltaBultos,
      proveedor: m.proveedor,
      numeroFactura: m.numeroFactura,
      precioPorBultoCOP: m.precioPorBultoCOP,
      totalCOP: m.totalCOP,
      precioPendiente: m.precioPendiente,
      formaPago: m.formaPago,
      motivo: m.motivo,
      notas: m.notas,
      sourceRecordId: m.id,
    });
  }

  // Deduplicar consumo diario: cuando existe RegistroAlimentoDia para (loteId, fecha), tiene precedencia absoluta
  const alimentoAuthKeys = new Set<string>();
  for (const a of registrosAlimentoDia) {
    alimentoAuthKeys.add(`${a.loteId}::${a.fecha}`);
    if (a.eliminadoEn || a.fecha > fechaHasta || a.consumoCantidad <= 0) continue;
    const lote = loteById.get(a.loteId);
    if (!lote) continue;
    const diaVida = getDiaVida(lote.fechaNacimiento, a.fecha);
    const targetProd =
      (a.productoConcentradoId ? prodById.get(a.productoConcentradoId) : undefined) ??
      getDefaultProductoConcentradoForLote(lote, diaVida, activeProducts);
    if (!targetProd) continue;
    const kgPorBulto =
      targetProd.kgPorBulto > 0 ? targetProd.kgPorBulto : getKgPorBulto(lote.presentacionAlimento);
    const consumoKg = a.consumoModo === 'kg' ? a.consumoCantidad : a.consumoCantidad * kgPorBulto;
    if (consumoKg <= 0) continue;
    events.push({
      id: `con-ali-${a.id}`,
      fecha: a.fecha,
      creadoEn: a.creadoEn,
      sortOrder: 1,
      productoId: targetProd.id,
      tipo: 'consumo',
      deltaKg: -consumoKg,
      deltaBultos: kgPorBulto > 0 ? -consumoKg / kgPorBulto : 0,
      loteId: lote.id,
      loteNombre: lote.numeroLote,
      motivo: `Consumo ${a.etapa === 'levante' ? 'Levante' : 'Producción'}`,
      notas: a.observaciones,
      sourceRecordId: a.id,
    });
  }

  const pushConsumoEvent = (
    rec: RegistroDiarioLevante | RegistroDiarioProduccion,
    etapa: 'Levante' | 'Producción'
  ) => {
    if (alimentoAuthKeys.has(`${rec.loteId}::${rec.fecha}`)) return;
    if (rec.eliminadoEn || rec.fecha > fechaHasta || rec.consumoCantidad <= 0) return;
    const lote = loteById.get(rec.loteId);
    if (!lote) return;
    const diaVida = getDiaVida(lote.fechaNacimiento, rec.fecha);
    const targetProd =
      (rec.productoConcentradoId ? prodById.get(rec.productoConcentradoId) : undefined) ??
      getDefaultProductoConcentradoForLote(lote, diaVida, activeProducts);
    if (!targetProd) return;
    const kgPorBulto = targetProd.kgPorBulto > 0 ? targetProd.kgPorBulto : getKgPorBulto(lote.presentacionAlimento);
    const consumoKg =
      rec.consumoModo === 'kg' ? rec.consumoCantidad : rec.consumoCantidad * kgPorBulto;
    if (consumoKg <= 0) return;
    events.push({
      id: `con-${etapa}-${rec.id}`,
      fecha: rec.fecha,
      creadoEn: rec.creadoEn,
      sortOrder: 1,
      productoId: targetProd.id,
      tipo: 'consumo',
      deltaKg: -consumoKg,
      deltaBultos: kgPorBulto > 0 ? -consumoKg / kgPorBulto : 0,
      loteId: lote.id,
      loteNombre: lote.numeroLote,
      motivo: `Consumo ${etapa}`,
      notas: rec.observaciones,
      sourceRecordId: rec.id,
    });
  };

  for (const r of registrosLevante) pushConsumoEvent(r, 'Levante');
  for (const r of registrosProduccion) pushConsumoEvent(r, 'Producción');

  events.sort((a, b) => {
    if (a.fecha !== b.fecha) return a.fecha.localeCompare(b.fecha);
    if (a.sortOrder !== b.sortOrder) return a.sortOrder - b.sortOrder;
    if (a.creadoEn !== b.creadoEn) return a.creadoEn.localeCompare(b.creadoEn);
    return a.id.localeCompare(b.id);
  });

  const runningKgByProd = new Map<string, number>();
  const ledger: ConcentradoLedgerEntry[] = [];

  for (const ev of events) {
    const prod = prodById.get(ev.productoId);
    const kgPorBulto = prod?.kgPorBulto || 40;
    const nextKg = (runningKgByProd.get(ev.productoId) ?? 0) + ev.deltaKg;
    runningKgByProd.set(ev.productoId, nextKg);

    ledger.push({
      id: ev.id,
      fecha: ev.fecha,
      productoId: ev.productoId,
      productoNombre: prod ? `${prod.nombre} (${FASE_CONCENTRADO_LABELS[prod.fase]})` : 'Producto eliminado',
      kgPorBulto,
      tipo: ev.tipo,
      deltaBultos: ev.deltaBultos,
      deltaKg: ev.deltaKg,
      saldoDespuesBultos: kgPorBulto > 0 ? nextKg / kgPorBulto : 0,
      saldoDespuesKg: nextKg,
      loteId: ev.loteId,
      loteNombre: ev.loteNombre,
      proveedor: ev.proveedor,
      numeroFactura: ev.numeroFactura,
      precioPorBultoCOP: ev.precioPorBultoCOP,
      totalCOP: ev.totalCOP,
      precioPendiente: ev.precioPendiente,
      formaPago: ev.formaPago,
      motivo: ev.motivo,
      notas: ev.notas,
      sourceRecordId: ev.sourceRecordId,
    });
  }

  // Ventana de los últimos 7 días de consumo real de todos los lotes
  const consumoDates = Array.from(
    new Set(ledger.filter((e) => e.tipo === 'consumo').map((e) => e.fecha))
  ).sort();
  const latestConsumoDate = consumoDates.length > 0 ? consumoDates[consumoDates.length - 1] : null;
  const window7Start = latestConsumoDate ? addDaysISO(latestConsumoDate, -6) : null;

  const productosEstado: ConcentradoProductoEstado[] = activeProducts.map((p) => {
    const prodEntries = ledger.filter((e) => e.productoId === p.id);
    let entradasKg = 0;
    let consumoKg = 0;
    let otrasSalidasKg = 0;
    let ajustesKg = 0;
    let saldoNegativoHistorico = false;
    let fechaPrimerNegativo: string | null = null;
    let consumo7dSumKg = 0;
    const diasConConsumo7d = new Set<string>();

    for (const e of prodEntries) {
      if (e.tipo === 'entrada') entradasKg += e.deltaKg;
      else if (e.tipo === 'consumo') {
        consumoKg += Math.abs(e.deltaKg);
        if (window7Start && e.fecha >= window7Start) {
          consumo7dSumKg += Math.abs(e.deltaKg);
          diasConConsumo7d.add(e.fecha);
        }
      } else if (e.tipo === 'otra_salida') otrasSalidasKg += Math.abs(e.deltaKg);
      else if (e.tipo === 'ajuste') ajustesKg += e.deltaKg;

      if (e.saldoDespuesKg < -0.001 && !saldoNegativoHistorico) {
        saldoNegativoHistorico = true;
        fechaPrimerNegativo = e.fecha;
      }
    }

    const saldoKg = entradasKg - consumoKg - otrasSalidasKg + ajustesKg;
    const saldoBultos = p.kgPorBulto > 0 ? saldoKg / p.kgPorBulto : 0;

    const pricedEntradas = movimientosConcentrado.filter(
      (m) =>
        !m.eliminadoEn &&
        m.productoId === p.id &&
        m.tipo === 'entrada' &&
        !m.precioPendiente &&
        m.totalCOP > 0 &&
        m.cantidadKg > 0 &&
        m.fecha <= fechaHasta
    );
    const totalPricedCOP = pricedEntradas.reduce((a, m) => a + m.totalCOP, 0);
    const totalPricedKg = pricedEntradas.reduce((a, m) => a + m.cantidadKg, 0);
    const costoPromedioPonderadoKgCOP = totalPricedKg > 0 ? totalPricedCOP / totalPricedKg : null;
    const costoPromedioPonderadoBultoCOP =
      costoPromedioPonderadoKgCOP !== null ? costoPromedioPonderadoKgCOP * p.kgPorBulto : null;

    const comprasPrecioPendiente = movimientosConcentrado.filter(
      (m) =>
        !m.eliminadoEn &&
        m.productoId === p.id &&
        m.tipo === 'entrada' &&
        m.precioPendiente &&
        m.fecha <= fechaHasta
    ).length;

    const daysDivisor = Math.max(1, diasConConsumo7d.size);
    const consumoDiarioPromedio7dKg =
      consumo7dSumKg > 0 ? consumo7dSumKg / daysDivisor : 0;
    const diasAutonomia =
      consumoDiarioPromedio7dKg > 0 && saldoKg > 0
        ? saldoKg / consumoDiarioPromedio7dKg
        : saldoKg <= 0 && consumoDiarioPromedio7dKg > 0
        ? 0
        : null;

    const alertaStockMinimo = p.stockMinimoBultos > 0 && saldoBultos <= p.stockMinimoBultos;
    const alertaPocosDias = diasAutonomia !== null && diasAutonomia < 3;

    return {
      producto: p,
      saldoBultos,
      saldoKg,
      entradasBultos: p.kgPorBulto > 0 ? entradasKg / p.kgPorBulto : 0,
      entradasKg,
      consumoBultos: p.kgPorBulto > 0 ? consumoKg / p.kgPorBulto : 0,
      consumoKg,
      otrasSalidasBultos: p.kgPorBulto > 0 ? otrasSalidasKg / p.kgPorBulto : 0,
      otrasSalidasKg,
      ajustesBultos: p.kgPorBulto > 0 ? ajustesKg / p.kgPorBulto : 0,
      ajustesKg,
      consumoDiarioPromedio7dKg,
      diasAutonomia,
      costoPromedioPonderadoKgCOP,
      costoPromedioPonderadoBultoCOP,
      alertaStockMinimo,
      alertaPocosDias,
      saldoNegativo: saldoKg < -0.001,
      saldoNegativoHistorico,
      fechaPrimerNegativo,
      comprasPrecioPendiente,
    };
  });

  const totalSaldoBultos = productosEstado.reduce((a, p) => a + p.saldoBultos, 0);
  const totalSaldoKg = productosEstado.reduce((a, p) => a + p.saldoKg, 0);

  const farmConsumoDays7d = new Set<string>();
  let farm7dKg = 0;
  if (window7Start) {
    for (const e of ledger) {
      if (e.tipo === 'consumo' && e.fecha >= window7Start) {
        farm7dKg += Math.abs(e.deltaKg);
        farmConsumoDays7d.add(e.fecha);
      }
    }
  }
  const farmDaysDiv = Math.max(1, farmConsumoDays7d.size);
  const consumoDiarioPromedio7dFarmKg = farm7dKg > 0 ? farm7dKg / farmDaysDiv : 0;
  const diasAutonomiaFarm =
    consumoDiarioPromedio7dFarmKg > 0 && totalSaldoKg > 0
      ? totalSaldoKg / consumoDiarioPromedio7dFarmKg
      : totalSaldoKg <= 0 && consumoDiarioPromedio7dFarmKg > 0
      ? 0
      : null;

  return {
    productos: productosEstado,
    ledger,
    totalSaldoBultos,
    totalSaldoKg,
    consumoDiarioPromedio7dFarmKg,
    diasAutonomiaFarm,
    alertaStockMinimoCount: productosEstado.filter((p) => p.alertaStockMinimo).length,
    alertaPocosDiasCount: productosEstado.filter((p) => p.alertaPocosDias).length,
    alertaFarmPocosDias:
      (diasAutonomiaFarm !== null && diasAutonomiaFarm < 3) ||
      productosEstado.some((p) => p.alertaPocosDias),
    comprasPrecioPendienteTotal: productosEstado.reduce(
      (a, p) => a + p.comprasPrecioPendiente,
      0
    ),
    productosNegativos: productosEstado.filter((p) => p.saldoNegativo || p.saldoNegativoHistorico),
  };
}

export interface ValidacionConsumoConcentradoResult {
  ok: boolean;
  productoId: string | null;
  productoNombre: string;
  disponibleKg: number;
  disponibleBultos: number;
  solicitadoKg: number;
  solicitadoBultos: number;
  fechaConflicto: string | null;
  message: string | null;
}

/**
 * Regla obligatoria: nunca permite guardar consumo diario ni otras salidas si el saldo acumulado
 * por producto queda negativo en esa fecha o en cualquier día posterior.
 */
export function validateSalidaConcentrado(params: {
  productoId?: string;
  fecha: string;
  nuevoConsumoKg: number;
  editingConsumoRecordId?: string;
  editingAlimentoDiaId?: string;
  editingMovimientoId?: string;
  productos: ProductoConcentrado[];
  movimientosConcentrado: MovimientoConcentrado[];
  registrosLevante: RegistroDiarioLevante[];
  registrosProduccion: RegistroDiarioProduccion[];
  lotes: Lote[];
  registrosAlimentoDia?: RegistroAlimentoDia[];
}): ValidacionConsumoConcentradoResult {
  const {
    productoId,
    fecha,
    nuevoConsumoKg,
    editingConsumoRecordId,
    editingAlimentoDiaId,
    editingMovimientoId,
    productos,
    movimientosConcentrado,
    registrosLevante,
    registrosProduccion,
    lotes,
    registrosAlimentoDia = [],
  } = params;

  if (nuevoConsumoKg <= 0) {
    return {
      ok: true,
      productoId: productoId ?? null,
      productoNombre: '',
      disponibleKg: 0,
      disponibleBultos: 0,
      solicitadoKg: 0,
      solicitadoBultos: 0,
      fechaConflicto: null,
      message: null,
    };
  }

  const activeProducts = productos.filter((p) => !p.eliminadoEn);
  const targetProd = productoId
    ? activeProducts.find((p) => p.id === productoId)
    : activeProducts[0];
  const kgPorBulto = targetProd?.kgPorBulto && targetProd.kgPorBulto > 0 ? targetProd.kgPorBulto : 40;
  const solicitadoBultos = nuevoConsumoKg / kgPorBulto;

  if (!targetProd) {
    return {
      ok: false,
      productoId: null,
      productoNombre: 'Concentrado',
      disponibleKg: 0,
      disponibleBultos: 0,
      solicitadoKg: nuevoConsumoKg,
      solicitadoBultos,
      fechaConflicto: fecha,
      message: `No hay suficiente concentrado en bodega. Hay 0 bultos y estás registrando ${formatNumber(
        solicitadoBultos,
        1
      )}. Registra primero la entrada de concentrado`,
    };
  }

  // Filtramos el registro que se está editando para medir el saldo real disponible sin él
  const filteredMovs = editingMovimientoId
    ? movimientosConcentrado.filter((m) => m.id !== editingMovimientoId)
    : movimientosConcentrado;
  const filteredLev = editingConsumoRecordId
    ? registrosLevante.filter((r) => r.id !== editingConsumoRecordId)
    : registrosLevante;
  const filteredProd = editingConsumoRecordId
    ? registrosProduccion.filter((r) => r.id !== editingConsumoRecordId)
    : registrosProduccion;
  const editIdAlim = editingAlimentoDiaId ?? editingConsumoRecordId;
  const filteredAlimento = editIdAlim
    ? registrosAlimentoDia.map((a) =>
        a.id === editIdAlim ? { ...a, consumoCantidad: 0 } : a
      )
    : registrosAlimentoDia;

  const baseEstado = computeConcentradoEstado(
    productos,
    filteredMovs,
    filteredLev,
    filteredProd,
    lotes,
    '9999-12-31',
    filteredAlimento
  );

  const prodLedger = baseEstado.ledger.filter((e) => e.productoId === targetProd.id);

  const insertOrder = editingMovimientoId ? 2 : 1;

  // Saldo justo antes de este movimiento y mínimo futuro después de este punto
  let saldoAntesDeSalidaEnFechaKg = 0;
  let runningWithoutThis = 0;
  let minFutureSaldoWithoutThis = Infinity;
  for (const e of prodLedger) {
    const eOrder =
      e.tipo === 'entrada' ? 0 : e.tipo === 'consumo' ? 1 : e.tipo === 'otra_salida' ? 2 : 3;
    const isBeforeOrSameSlot =
      e.fecha < fecha || (e.fecha === fecha && eOrder <= insertOrder);
    runningWithoutThis += e.deltaKg;
    if (isBeforeOrSameSlot) {
      saldoAntesDeSalidaEnFechaKg = runningWithoutThis;
    } else {
      if (runningWithoutThis < minFutureSaldoWithoutThis) {
        minFutureSaldoWithoutThis = runningWithoutThis;
      }
    }
  }

  // Simular agregando el nuevo consumo en `fecha` y revisar día por día desde `fecha` en adelante
  const simulatedEvents: { fecha: string; sortOrder: number; deltaKg: number }[] = prodLedger.map(
    (e) => ({
      fecha: e.fecha,
      sortOrder: e.tipo === 'entrada' ? 0 : e.tipo === 'consumo' ? 1 : e.tipo === 'otra_salida' ? 2 : 3,
      deltaKg: e.deltaKg,
    })
  );
  simulatedEvents.push({
    fecha,
    sortOrder: insertOrder,
    deltaKg: -nuevoConsumoKg,
  });
  simulatedEvents.sort((a, b) =>
    a.fecha !== b.fecha ? a.fecha.localeCompare(b.fecha) : a.sortOrder - b.sortOrder
  );

  let running = 0;
  let fechaConflicto: string | null = null;
  for (const ev of simulatedEvents) {
    running += ev.deltaKg;
    const isAtOrAfter =
      ev.fecha > fecha || (ev.fecha === fecha && ev.sortOrder >= insertOrder);
    if (isAtOrAfter && running < -0.001) {
      fechaConflicto = ev.fecha;
      break;
    }
  }

  if (fechaConflicto) {
    const capKg = Math.max(
      0,
      Math.min(
        saldoAntesDeSalidaEnFechaKg,
        minFutureSaldoWithoutThis === Infinity
          ? saldoAntesDeSalidaEnFechaKg
          : minFutureSaldoWithoutThis
      )
    );
    const capBultos = kgPorBulto > 0 ? capKg / kgPorBulto : 0;
    return {
      ok: false,
      productoId: targetProd.id,
      productoNombre: targetProd.nombre,
      disponibleKg: capKg,
      disponibleBultos: capBultos,
      solicitadoKg: nuevoConsumoKg,
      solicitadoBultos,
      fechaConflicto,
      message: `No hay suficiente concentrado en bodega. Hay ${formatNumber(
        capBultos,
        1
      )} bultos y estás registrando ${formatNumber(
        solicitadoBultos,
        1
      )}. Registra primero la entrada de concentrado`,
    };
  }

  return {
    ok: true,
    productoId: targetProd.id,
    productoNombre: targetProd.nombre,
    disponibleKg: Math.max(0, saldoAntesDeSalidaEnFechaKg),
    disponibleBultos: kgPorBulto > 0 ? Math.max(0, saldoAntesDeSalidaEnFechaKg / kgPorBulto) : 0,
    solicitadoKg: nuevoConsumoKg,
    solicitadoBultos,
    fechaConflicto: null,
    message: null,
  };
}

export interface ConcentradoMigrationResult {
  productos: ProductoConcentrado[];
  movimientos: MovimientoConcentrado[];
  loteToDefaultProductoId: Record<string, string>;
  preTotalKg: number;
  postTotalKg: number;
  diferenciaKg: number;
  parityOk: boolean;
}

/**
 * Migra entradas y traslados de alimento existentes en registros diarios e inventarios legacy
 * hacia la Bodega única de concentrado sin duplicar ni perder datos.
 */
export function buildMigratedConcentradoData(params: {
  granjaId: string;
  dispositivoId: string;
  autor: string;
  lotes: Lote[];
  registrosLevante: RegistroDiarioLevante[];
  registrosProduccion: RegistroDiarioProduccion[];
  movimientosInventario: MovimientoInventario[];
  existingProductos?: ProductoConcentrado[];
}): ConcentradoMigrationResult {
  const {
    granjaId,
    dispositivoId,
    autor,
    lotes,
    registrosLevante,
    registrosProduccion,
    movimientosInventario,
    existingProductos = [],
  } = params;

  const activeLotes = lotes.filter((l) => !l.eliminadoEn);
  const productos: ProductoConcentrado[] = existingProductos.filter((p) => !p.eliminadoEn);
  const byKey = new Map<string, ProductoConcentrado>();
  for (const p of productos) {
    byKey.set(`${p.marca.trim().toLowerCase()}::${p.kgPorBulto}`, p);
  }

  const nowISO = new Date().toISOString();
  let seq = 0;
  const makeHlc = () => {
    seq += 1;
    return `${String(Date.now() + seq).padStart(13, '0')}-${String(seq).padStart(4, '0')}-${dispositivoId}`;
  };

  const loteToDefaultProductoId: Record<string, string> = {};

  for (const lote of activeLotes) {
    const marca = lote.marcaAlimento.trim() || 'Concentrado Granja';
    const kgPorBulto = getKgPorBulto(lote.presentacionAlimento);
    const key = `${marca.toLowerCase()}::${kgPorBulto}`;
    let prod = byKey.get(key);
    if (!prod) {
      const hasProd = registrosProduccion.some((r) => !r.eliminadoEn && r.loteId === lote.id);
      prod = {
        id: crypto.randomUUID(),
        granjaId,
        dispositivoId,
        creadoEn: nowISO,
        actualizadoEn: makeHlc(),
        eliminadoEn: null,
        autor,
        nombre: marca,
        fase: hasProd ? 'postura_1' : 'levante',
        marca,
        kgPorBulto,
        stockMinimoBultos: 15,
        activo: true,
      };
      productos.push(prod);
      byKey.set(key, prod);
    }
    loteToDefaultProductoId[lote.id] = prod.id;
  }

  if (productos.length === 0) {
    const fallbackProd: ProductoConcentrado = {
      id: crypto.randomUUID(),
      granjaId,
      dispositivoId,
      creadoEn: nowISO,
      actualizadoEn: makeHlc(),
      eliminadoEn: null,
      autor,
      nombre: 'Concentrado Ponedoras 40 kg',
      fase: 'postura_1',
      marca: 'Estándar',
      kgPorBulto: 40,
      stockMinimoBultos: 15,
      activo: true,
    };
    productos.push(fallbackProd);
  }

  const movimientos: MovimientoConcentrado[] = [];
  const mirroredEntradaKeys = new Set<string>();
  let preTotalKg = 0;

  const processDaily = (
    rec: RegistroDiarioLevante | RegistroDiarioProduccion,
    etapa: 'Levante' | 'Producción'
  ) => {
    if (rec.eliminadoEn) return;
    const lote = activeLotes.find((l) => l.id === rec.loteId);
    if (!lote) return;
    const prodId = rec.productoConcentradoId ?? loteToDefaultProductoId[lote.id] ?? productos[0].id;
    const prod = productos.find((p) => p.id === prodId) ?? productos[0];
    const kgPorBulto = prod.kgPorBulto || getKgPorBulto(lote.presentacionAlimento);

    if (rec.bultosEntran > 0) {
      const entradaKg = rec.bultosEntran * kgPorBulto;
      preTotalKg += entradaKg;
      mirroredEntradaKeys.add(`${rec.loteId}::${rec.fecha}::${rec.bultosEntran}`);
      const precio = rec.valorPorBulto > 0 ? rec.valorPorBulto : 0;
      movimientos.push({
        id: crypto.randomUUID(),
        granjaId,
        dispositivoId,
        creadoEn: rec.creadoEn || nowISO,
        actualizadoEn: makeHlc(),
        eliminadoEn: null,
        autor: rec.autor || autor,
        fecha: rec.fecha,
        productoId: prod.id,
        tipo: 'entrada',
        cantidadBultos: rec.bultosEntran,
        cantidadKg: entradaKg,
        proveedor: prod.marca,
        numeroFactura: rec.documentoEntradaAlimento || '',
        precioPorBultoCOP: precio,
        totalCOP: Math.round(rec.bultosEntran * precio),
        precioPendiente: precio <= 0,
        formaPago: 'efectivo',
        notas: `Migrado desde ${etapa} (${lote.numeroLote})`,
        origenLegacyKey: `daily-in-${rec.id}`,
      });
    }

    const consumoKg =
      rec.consumoModo === 'kg' ? rec.consumoCantidad : rec.consumoCantidad * kgPorBulto;
    preTotalKg -= consumoKg;

    if (rec.bultosTrasladados > 0) {
      const trasKg = rec.bultosTrasladados * kgPorBulto;
      preTotalKg -= trasKg;
      movimientos.push({
        id: crypto.randomUUID(),
        granjaId,
        dispositivoId,
        creadoEn: rec.creadoEn || nowISO,
        actualizadoEn: makeHlc(),
        eliminadoEn: null,
        autor: rec.autor || autor,
        fecha: rec.fecha,
        productoId: prod.id,
        tipo: 'otra_salida',
        cantidadBultos: rec.bultosTrasladados,
        cantidadKg: trasKg,
        proveedor: '',
        numeroFactura: '',
        precioPorBultoCOP: 0,
        totalCOP: 0,
        precioPendiente: false,
        formaPago: 'efectivo',
        motivo: 'traslado_granja',
        notas: `Traslado migrado desde ${etapa} (${lote.numeroLote})`,
        origenLegacyKey: `daily-tr-${rec.id}`,
      });
    }
  };

  for (const r of registrosLevante) processDaily(r, 'Levante');
  for (const r of registrosProduccion) processDaily(r, 'Producción');

  // Revisar movimientosInventario ('alimento_sacos') que no estén ya espejados en bultosEntran
  for (const m of movimientosInventario) {
    if (m.eliminadoEn || m.categoria !== 'alimento_sacos' || m.cantidad <= 0) continue;
    const mirrorKey = `${m.loteId}::${m.fecha}::${m.cantidad}`;
    if (m.tipoMovimiento === 'entrada' && mirroredEntradaKeys.has(mirrorKey)) {
      continue;
    }
    const prodId = loteToDefaultProductoId[m.loteId] ?? productos[0].id;
    const prod = productos.find((p) => p.id === prodId) ?? productos[0];
    const kg = m.cantidad * prod.kgPorBulto;

    if (m.tipoMovimiento === 'salida') {
      preTotalKg -= kg;
      movimientos.push({
        id: crypto.randomUUID(),
        granjaId,
        dispositivoId,
        creadoEn: m.creadoEn || nowISO,
        actualizadoEn: makeHlc(),
        eliminadoEn: null,
        autor: m.autor || autor,
        fecha: m.fecha,
        productoId: prod.id,
        tipo: 'otra_salida',
        cantidadBultos: m.cantidad,
        cantidadKg: kg,
        proveedor: '',
        numeroFactura: m.numeroDocumento || '',
        precioPorBultoCOP: 0,
        totalCOP: 0,
        precioPendiente: false,
        formaPago: 'efectivo',
        motivo: 'otro',
        notas: m.observaciones || 'Salida migrada de inventario',
        origenLegacyKey: `inv-${m.id}`,
      });
    } else {
      preTotalKg += kg;
      movimientos.push({
        id: crypto.randomUUID(),
        granjaId,
        dispositivoId,
        creadoEn: m.creadoEn || nowISO,
        actualizadoEn: makeHlc(),
        eliminadoEn: null,
        autor: m.autor || autor,
        fecha: m.fecha,
        productoId: prod.id,
        tipo: 'entrada',
        cantidadBultos: m.cantidad,
        cantidadKg: kg,
        proveedor: prod.marca,
        numeroFactura: m.numeroDocumento || '',
        precioPorBultoCOP: 0,
        totalCOP: 0,
        precioPendiente: true,
        formaPago: 'efectivo',
        notas: m.observaciones || 'Entrada migrada de inventario',
        origenLegacyKey: `inv-${m.id}`,
      });
    }
  }

  // Vincular productoConcentradoId sobre copia para evaluar paridad exacta
  const levTagged = registrosLevante.map((r) => ({
    ...r,
    productoConcentradoId: r.productoConcentradoId ?? loteToDefaultProductoId[r.loteId] ?? productos[0].id,
  }));
  const prodTagged = registrosProduccion.map((r) => ({
    ...r,
    productoConcentradoId: r.productoConcentradoId ?? loteToDefaultProductoId[r.loteId] ?? productos[0].id,
  }));

  const postEstado = computeConcentradoEstado(
    productos,
    movimientos,
    levTagged,
    prodTagged,
    lotes,
    '9999-12-31'
  );
  const postTotalKg = postEstado.totalSaldoKg;
  const diferenciaKg = postTotalKg - preTotalKg;

  return {
    productos,
    movimientos,
    loteToDefaultProductoId,
    preTotalKg,
    postTotalKg,
    diferenciaKg,
    parityOk: Math.abs(diferenciaKg) < 0.01,
  };
}

// --- MÓDULO 12: Gastos generales y reparto por aves vivas ---

export const CONCENTRADO_KEYWORDS_ALERTA = [
  'concentrado',
  'bulto',
  'bultos',
  'purina',
  'italcol',
  'solla',
  'contegral',
  'finca',
  'ponedora',
  'prepostura',
  'iniciador',
  'preiniciador',
];

export function detectaPalabraConcentrado(texto: string): boolean {
  const norm = texto.toLowerCase();
  return CONCENTRADO_KEYWORDS_ALERTA.some((kw) => norm.includes(kw));
}

export function getSaldoAvesEnFecha(
  lote: Lote,
  fecha: string,
  levanteRecords: RegistroDiarioLevante[],
  produccionRecords: RegistroDiarioProduccion[]
): number {
  if (fecha < lote.fechaNacimiento) return 0;
  let saldo = lote.pollitasRecibidas;
  const lev = levanteRecords
    .filter((r) => !r.eliminadoEn && r.loteId === lote.id && r.fecha <= fecha)
    .sort((a, b) => a.fecha.localeCompare(b.fecha));
  for (const r of lev) {
    saldo = Math.max(0, saldo - r.mortalidad - r.seleccion - r.avesVendidasTrasladadas);
  }
  if (lote.avesEncasetadasManual !== null && lote.avesEncasetadasManual !== undefined && lote.avesEncasetadasManual > 0) {
    const dia = getDiaVida(lote.fechaNacimiento, fecha);
    if (dia >= 127) saldo = lote.avesEncasetadasManual;
  }
  const prod = produccionRecords
    .filter((r) => !r.eliminadoEn && r.loteId === lote.id && r.fecha <= fecha)
    .sort((a, b) => a.fecha.localeCompare(b.fecha));
  for (const r of prod) {
    saldo = Math.max(0, saldo - r.mortalidad - r.seleccion - r.avesVendidasTrasladadas - r.descarteCantidad);
  }
  return saldo;
}

export interface GastoRepartoLote {
  loteId: string;
  numeroLote: string;
  valorAsignadoCOP: number;
  porcentaje: number;
  avesVivasFecha: number;
}

export function computeRepartoGastoPorLote(
  gasto: GastoGeneral,
  lotes: Lote[],
  levanteRecords: RegistroDiarioLevante[],
  produccionRecords: RegistroDiarioProduccion[]
): GastoRepartoLote[] {
  const activos = lotes.filter((l) => !l.eliminadoEn);
  if (activos.length === 0 || gasto.valorCOP <= 0) return [];

  const esTodaGranja =
    gasto.loteIds.length === 0 || gasto.loteIds.includes('GRANJA');

  let seleccionados = esTodaGranja
    ? activos.filter((l) => l.fechaNacimiento <= gasto.fecha)
    : activos.filter((l) => gasto.loteIds.includes(l.id));

  if (seleccionados.length === 0 && esTodaGranja) {
    seleccionados = activos;
  }
  if (seleccionados.length === 0) return [];

  const avesList = seleccionados.map((l) => ({
    lote: l,
    aves: getSaldoAvesEnFecha(l, gasto.fecha, levanteRecords, produccionRecords),
  }));
  const sumAves = avesList.reduce((a, x) => a + x.aves, 0);

  return avesList.map((item) => {
    const ratio = sumAves > 0 ? item.aves / sumAves : 1 / avesList.length;
    return {
      loteId: item.lote.id,
      numeroLote: item.lote.numeroLote,
      valorAsignadoCOP: gasto.valorCOP * ratio,
      porcentaje: ratio * 100,
      avesVivasFecha: item.aves,
    };
  });
}

export function computeGastosAsignadosALotePorSemana(
  lote: Lote,
  gastosGenerales: GastoGeneral[],
  categoriasConfig: CategoriaGastoConfig[],
  lotes: Lote[],
  levanteRecords: RegistroDiarioLevante[],
  produccionRecords: RegistroDiarioProduccion[]
): Map<number, Partial<Record<RubroProduccionKey, number>>> {
  const byWeek = new Map<number, Partial<Record<RubroProduccionKey, number>>>();
  const catById = new Map(categoriasConfig.map((c) => [c.id, c]));

  for (const g of gastosGenerales) {
    if (g.eliminadoEn || g.valorCOP <= 0) continue;
    const reparto = computeRepartoGastoPorLote(g, lotes, levanteRecords, produccionRecords);
    const mine = reparto.find((r) => r.loteId === lote.id);
    if (!mine || mine.valorAsignadoCOP <= 0) continue;

    const sem = Math.max(1, getSemanaVida(getDiaVida(lote.fechaNacimiento, g.fecha)));
    const cat = catById.get(g.categoriaId);
    const rubro: RubroProduccionKey = cat?.rubroEquivalente ?? 'diversos';

    const cur = byWeek.get(sem) ?? {};
    cur[rubro] = (cur[rubro] ?? 0) + mine.valorAsignadoCOP;
    byWeek.set(sem, cur);
  }

  return byWeek;
}

export function getNextFechaRecurrente(
  fechaBase: string,
  frecuencia: FrecuenciaGastoRecurrente
): string {
  if (frecuencia === 'semanal') return addDaysISO(fechaBase, 7);
  if (frecuencia === 'quincenal') return addDaysISO(fechaBase, 15);
  // mensual conservando el día si existe en el mes destino
  const [y, m, d] = fechaBase.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m, 1)); // m es el mes siguiente (0-indexed), día 1 evita desbordamiento
  const nextY = dt.getUTCFullYear();
  const nextM = dt.getUTCMonth() + 1;
  const maxDay = new Date(Date.UTC(nextY, nextM, 0)).getUTCDate();
  const clampedDay = Math.min(d, maxDay);
  return `${nextY}-${String(nextM).padStart(2, '0')}-${String(clampedDay).padStart(2, '0')}`;
}

export interface GastosResumenCategoria {
  categoriaId: string;
  nombre: string;
  colorHex: string;
  rubroEquivalente: RubroProduccionKey;
  totalCOP: number;
  cantidad: number;
  porcentaje: number;
}

export interface GastosResumenEstado {
  gastosFiltrados: GastoGeneral[];
  totalGastosCOP: number;
  totalIngresosVentasCOP: number;
  diferenciaNetaCOP: number;
  porCategoria: GastosResumenCategoria[];
  pendientesRevisionCount: number;
  recurrentesVencidos: GastoRecurrente[];
  totalSemanaActualCOP: number;
}

export function computeGastosGeneralesEstado(params: {
  gastos: GastoGeneral[];
  gastosRecurrentes: GastoRecurrente[];
  categoriasConfig: CategoriaGastoConfig[];
  ventasHuevo: VentaHuevo[];
  desdeFecha?: string;
  hastaFecha?: string;
  categoriaId?: string;
  loteId?: string;
  hoy?: string;
}): GastosResumenEstado {
  const {
    gastos,
    gastosRecurrentes,
    categoriasConfig,
    ventasHuevo,
    desdeFecha,
    hastaFecha,
    categoriaId,
    loteId,
    hoy = todayISO(),
  } = params;

  const activos = gastos.filter((g) => !g.eliminadoEn);
  const filtrados = activos
    .filter((g) => {
      if (desdeFecha && g.fecha < desdeFecha) return false;
      if (hastaFecha && g.fecha > hastaFecha) return false;
      if (categoriaId && categoriaId !== 'TODAS' && g.categoriaId !== categoriaId) return false;
      if (loteId && loteId !== 'TODOS') {
        if (loteId === 'GRANJA') {
          return g.loteIds.length === 0 || g.loteIds.includes('GRANJA');
        }
        return (
          g.loteIds.length === 0 ||
          g.loteIds.includes('GRANJA') ||
          g.loteIds.includes(loteId)
        );
      }
      return true;
    })
    .sort((a, b) => b.fecha.localeCompare(a.fecha) || b.actualizadoEn.localeCompare(a.actualizadoEn));

  const totalGastosCOP = filtrados.reduce((a, g) => a + g.valorCOP, 0);

  const ventasPeriodo = ventasHuevo.filter((v) => {
    if (v.eliminadoEn || v.estado === 'anulada') return false;
    if (desdeFecha && v.fecha < desdeFecha) return false;
    if (hastaFecha && v.fecha > hastaFecha) return false;
    return true;
  });
  const totalIngresosVentasCOP = ventasPeriodo.reduce((a, v) => a + v.totalCobrarCOP, 0);

  const catMap = new Map(categoriasConfig.map((c) => [c.id, c]));
  const sumByCat = new Map<string, { total: number; count: number }>();
  for (const g of filtrados) {
    const cur = sumByCat.get(g.categoriaId) ?? { total: 0, count: 0 };
    cur.total += g.valorCOP;
    cur.count += 1;
    sumByCat.set(g.categoriaId, cur);
  }

  const porCategoria: GastosResumenCategoria[] = Array.from(sumByCat.entries())
    .map(([cid, info]) => {
      const cfg = catMap.get(cid);
      return {
        categoriaId: cid,
        nombre: cfg?.nombre ?? cid,
        colorHex: cfg?.colorHex ?? '#6B4A2E',
        rubroEquivalente: cfg?.rubroEquivalente ?? 'diversos',
        totalCOP: info.total,
        cantidad: info.count,
        porcentaje: totalGastosCOP > 0 ? (info.total / totalGastosCOP) * 100 : 0,
      };
    })
    .sort((a, b) => b.totalCOP - a.totalCOP);

  const inicioSemana7d = addDaysISO(hoy, -6);
  const totalSemanaActualCOP = activos
    .filter((g) => g.fecha >= inicioSemana7d && g.fecha <= hoy)
    .reduce((a, g) => a + g.valorCOP, 0);

  const pendientesRevisionCount = activos.filter((g) => !g.revisadoPorAdmin).length;

  const recurrentesVencidos = gastosRecurrentes.filter(
    (r) => !r.eliminadoEn && r.activo && r.proximoVencimiento <= hoy
  );

  return {
    gastosFiltrados: filtrados,
    totalGastosCOP,
    totalIngresosVentasCOP,
    diferenciaNetaCOP: totalIngresosVentasCOP - totalGastosCOP,
    porCategoria,
    pendientesRevisionCount,
    recurrentesVencidos,
    totalSemanaActualCOP,
  };
}

// =====================================================================
// FACTURACIÓN CONSECUTIVA, SERIES POR TELÉFONO, ABONOS Y CONFLICTO SYNC
// =====================================================================

export function formatConsecutiveCode(
  seqNum: number,
  config: Partial<FacturacionConfig> = {},
  serieLetra = ''
): string {
  const digits = Math.max(1, Math.min(8, Math.round(config.digitosMinimos ?? 2)));
  const prefijo = (config.prefijo ?? '').trim();
  const safeNum = Math.max(1, Math.round(seqNum));
  const padded = String(safeNum).padStart(digits, '0');
  const serie = serieLetra.trim().toUpperCase();
  if (serie) {
    return `${prefijo}${serie}-${padded}`;
  }
  return `${prefijo}${padded}`;
}

export function extractConsecutiveSequence(code: string | undefined | null): number | null {
  if (!code) return null;
  const trimmed = code.trim();
  const match = trimmed.match(/(\d+)$/);
  if (!match) return null;
  const parsed = Number.parseInt(match[1], 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
}

function inferSeriesFromCode(code: string | undefined | null, prefijo = ''): string {
  if (!code) return '';
  let raw = code.trim();
  const pref = prefijo.trim();
  if (pref && raw.toUpperCase().startsWith(pref.toUpperCase())) {
    raw = raw.slice(pref.length);
  }
  const match = raw.match(/^([A-Z])-\d+$/i);
  return match ? match[1].toUpperCase() : '';
}

export function resolveDeviceSeriesLetter(params: {
  dispositivoId: string;
  config?: Partial<FacturacionConfig>;
  isAdminUser: boolean;
  linkedDevices?: LinkedDevice[];
  ventas?: VentaHuevo[];
}): string {
  const { dispositivoId, config = {}, isAdminUser, linkedDevices = [], ventas = [] } = params;
  if (!dispositivoId) return '';
  if (config.adminDispositivoId) {
    if (dispositivoId === config.adminDispositivoId) return '';
  } else if (isAdminUser) {
    return '';
  }

  const mapped = config.seriesPorDispositivo?.[dispositivoId];
  if (mapped && /^[A-Z]$/i.test(mapped)) return mapped.toUpperCase();

  // Revisar si este teléfono ya emitió facturas o abonos con alguna letra de serie
  const existingFromDevice = ventas.find(
    (v) => !v.eliminadoEn && v.dispositivoId === dispositivoId && typeof v.serieDispositivo === 'string'
  );
  if (existingFromDevice && existingFromDevice.serieDispositivo !== undefined) {
    return existingFromDevice.serieDispositivo;
  }

  // Asignar siguiente letra disponible ('A'..'Z') de forma determinística
  const usedLetters = new Set<string>(
    Object.values(config.seriesPorDispositivo ?? {}).map((s) => s.toUpperCase())
  );
  for (const v of ventas) {
    if (!v.eliminadoEn && v.serieDispositivo) {
      usedLetters.add(v.serieDispositivo.toUpperCase());
    }
  }
  const peerIds = Array.from(
    new Set([
      ...linkedDevices.map((d) => d.id),
      ...ventas.filter((v) => !v.eliminadoEn).map((v) => v.dispositivoId),
      dispositivoId,
    ])
  )
    .filter((id) => id && id !== config.adminDispositivoId)
    .sort();

  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
  let idx = 0;
  for (const pid of peerIds) {
    if (config.seriesPorDispositivo?.[pid]) continue;
    while (idx < alphabet.length && usedLetters.has(alphabet[idx])) idx += 1;
    const assigned = idx < alphabet.length ? alphabet[idx] : 'Z';
    usedLetters.add(assigned);
    if (pid === dispositivoId) return assigned;
  }
  return 'A';
}

export function getMaxIssuedFacturaNumber(
  ventas: VentaHuevo[],
  config: Partial<FacturacionConfig> = {},
  serieLetraFilter?: string
): number {
  let maxNum = 0;
  for (const v of ventas) {
    if (v.eliminadoEn) continue; // Sí incluye anuladas: nunca se reutilizan números
    const serie =
      v.serieDispositivo !== undefined
        ? v.serieDispositivo
        : inferSeriesFromCode(v.numeroFactura, config.prefijo);
    if (serieLetraFilter !== undefined && serie !== serieLetraFilter) continue;
    const seq = extractConsecutiveSequence(v.numeroFactura);
    if (seq !== null && seq > maxNum) maxNum = seq;
  }
  return maxNum;
}

export function getNextFacturaNumber(
  ventas: VentaHuevo[],
  config: Partial<FacturacionConfig> = {},
  serieLetra = ''
): { numeroFactura: string; secuencia: number; serieDispositivo: string } {
  const serieClean = serieLetra.trim().toUpperCase();
  const maxIssued = getMaxIssuedFacturaNumber(ventas, config, serieClean);
  const startBase = serieClean
    ? 1
    : Math.max(1, Math.round(config.numeroInicial ?? DEFAULT_FACTURACION_CONFIG.numeroInicial));
  const nextSeq = Math.max(startBase, maxIssued + 1);
  return {
    numeroFactura: formatConsecutiveCode(nextSeq, config, serieClean),
    secuencia: nextSeq,
    serieDispositivo: serieClean,
  };
}

export function getNextReciboNumber(
  abonos: CobroAbono[],
  config: Partial<FacturacionConfig> = {},
  serieLetra = ''
): { numeroRecibo: string; secuencia: number; serieDispositivo: string } {
  const serieClean = serieLetra.trim().toUpperCase();
  let maxNum = 0;
  for (const a of abonos) {
    if (a.eliminadoEn) continue;
    const serie =
      a.serieDispositivo !== undefined
        ? a.serieDispositivo
        : inferSeriesFromCode(a.numeroRecibo, config.prefijo);
    if (serie !== serieClean) continue;
    const seq = extractConsecutiveSequence(a.numeroRecibo);
    if (seq !== null && seq > maxNum) maxNum = seq;
  }
  const nextSeq = maxNum + 1;
  return {
    numeroRecibo: formatConsecutiveCode(nextSeq, { ...config, prefijo: '' }, serieClean),
    secuencia: nextSeq,
    serieDispositivo: serieClean,
  };
}

export function canUpdateNumeroInicialFacturacion(
  nuevoNumeroInicial: number,
  ventas: VentaHuevo[],
  config: Partial<FacturacionConfig> = {}
): { ok: boolean; maxEmitido: number; error?: string } {
  const maxEmitido = getMaxIssuedFacturaNumber(ventas, config, '');
  if (!Number.isFinite(nuevoNumeroInicial) || nuevoNumeroInicial < 1) {
    return {
      ok: false,
      maxEmitido,
      error: 'El número inicial debe ser mayor o igual a 1.',
    };
  }
  if (maxEmitido > 0 && Math.round(nuevoNumeroInicial) < maxEmitido) {
    return {
      ok: false,
      maxEmitido,
      error: `Ya existen facturas emitidas hasta el N° ${maxEmitido}. El número inicial no puede ser menor.`,
    };
  }
  return { ok: true, maxEmitido };
}

export function validateNuevoAbono(
  saldoPendienteCOP: number,
  montoCOP: number
): { ok: boolean; error?: string } {
  if (!Number.isFinite(montoCOP) || montoCOP <= 0) {
    return { ok: false, error: 'El abono debe ser mayor a $0.' };
  }
  if (montoCOP > saldoPendienteCOP) {
    return {
      ok: false,
      error: `El abono (${formatCOP(montoCOP)}) no puede superar el saldo pendiente (${formatCOP(
        saldoPendienteCOP
      )}).`,
    };
  }
  return { ok: true };
}

export interface FacturacionSyncConflictReport {
  facturasDuplicadas: Array<{
    numeroFactura: string;
    ventas: VentaHuevo[];
  }>;
  recibosDuplicados: Array<{
    numeroRecibo: string;
    abonos: CobroAbono[];
  }>;
  facturasSobrepagadas: Array<{
    ventaCalc: VentaHuevoCalculada;
    excedenteCOP: number;
  }>;
}

export function detectFacturacionConflicts(
  ventas: VentaHuevo[],
  abonos: CobroAbono[]
): FacturacionSyncConflictReport {
  const byFactura = new Map<string, VentaHuevo[]>();
  for (const v of ventas) {
    if (v.eliminadoEn) continue;
    const key = (v.numeroFactura ?? '').trim().toUpperCase();
    if (!key) continue;
    const arr = byFactura.get(key) ?? [];
    arr.push(v);
    byFactura.set(key, arr);
  }
  const facturasDuplicadas = Array.from(byFactura.entries())
    .filter(([, list]) => list.length > 1)
    .map(([numeroFactura, list]) => ({ numeroFactura, ventas: list }));

  const byRecibo = new Map<string, CobroAbono[]>();
  for (const a of abonos) {
    if (a.eliminadoEn) continue;
    const key = (a.numeroRecibo ?? '').trim().toUpperCase();
    if (!key) continue;
    const arr = byRecibo.get(key) ?? [];
    arr.push(a);
    byRecibo.set(key, arr);
  }
  const recibosDuplicados = Array.from(byRecibo.entries())
    .filter(([, list]) => list.length > 1)
    .map(([numeroRecibo, list]) => ({ numeroRecibo, abonos: list }));

  const calc = computeVentasEstado(ventas, abonos);
  const facturasSobrepagadas = calc
    .filter((vc) => vc.sobrepagada)
    .map((vc) => ({ ventaCalc: vc, excedenteCOP: vc.excedenteCOP }));

  return {
    facturasDuplicadas,
    recibosDuplicados,
    facturasSobrepagadas,
  };
}

// --- MÓDULO 14: Recogidas múltiples de huevo, alimento único diario y alertas de caída brusca ---

export function canUserEditDeleteRecogida(
  recogida: RecogidaHuevo,
  activeUser: UserProfile,
  fechaHoy = todayISO()
): boolean {
  if (activeUser.rol === 'Administrador') return true;
  if (recogida.fecha !== fechaHoy) return false;
  const autorFull = `${activeUser.nombre} (${activeUser.rol})`;
  return recogida.autor === autorFull || recogida.autor === activeUser.nombre;
}

export interface ValidacionRecogida100Result {
  supera100Dia: boolean;
  supera100Individual: boolean;
  alertaRojaMsg: string | null;
  alertaAmarillaMsg: string | null;
}

export function validateRecogidaVsAvesVivas(params: {
  cantidadNueva: number;
  totalDiaConNueva: number;
  avesVivas: number;
}): ValidacionRecogida100Result {
  const { cantidadNueva, totalDiaConNueva, avesVivas } = params;
  const supera100Dia = avesVivas > 0 && totalDiaConNueva > avesVivas;
  const supera100Individual = avesVivas > 0 && cantidadNueva > avesVivas;
  return {
    supera100Dia,
    supera100Individual,
    alertaRojaMsg: supera100Dia
      ? `Los huevos del día (${formatInteger(totalDiaConNueva)}) superan las aves vivas (${formatInteger(
          avesVivas
        )}). Verifica el conteo`
      : null,
    alertaAmarillaMsg: supera100Individual
      ? `Aviso: esta recogida (${formatInteger(
          cantidadNueva
        )}) supera las aves vivas (${formatInteger(avesVivas)}). Verifica el conteo`
      : null,
  };
}

export function isDiaRecogidaCerrado(params: {
  loteId: string;
  fecha: string;
  cierresRecogida: CierreRecogidaLote[];
  alertasConfig?: Partial<AlertasConfig>;
  fechaHoy?: string;
  horaActual?: string;
}): boolean {
  const {
    loteId,
    fecha,
    cierresRecogida,
    alertasConfig = {},
    fechaHoy = todayISO(),
    horaActual = new Date().toTimeString().slice(0, 5),
  } = params;
  const manual = cierresRecogida.find(
    (c) => !c.eliminadoEn && c.loteId === loteId && c.fecha === fecha && c.cerrado
  );
  if (manual) return true;
  if (fecha < fechaHoy) return true;
  const horaCierre = alertasConfig.horaCierreRecogidas || DEFAULT_ALERTAS_CONFIG.horaCierreRecogidas;
  return fecha === fechaHoy && horaActual >= horaCierre;
}

export interface AlertaDetectadaCandidato {
  tipo: AlertaProductivaTipo;
  nivel: AlertaProductivaNivel;
  valorActual: number;
  valorBase10d: number | null;
  valorEsperado: number | null;
  valorGuia: number | null;
  caidaPuntos: number | null;
  desviacionPct: number | null;
  diasBaseUsados: number;
}

export function evaluateAlertasProductivasForLote(params: {
  lote: Lote;
  fecha: string;
  produccionDias: ProduccionDiaCalculado[];
  levanteDias?: LevanteDiaCalculado[];
  cierresRecogida: CierreRecogidaLote[];
  guiasCustom?: GuiaGeneticaCustom[];
  alertasConfig?: Partial<AlertasConfig>;
  fechaHoy?: string;
  horaActual?: string;
}): AlertaDetectadaCandidato[] {
  const {
    lote,
    fecha,
    produccionDias,
    levanteDias = [],
    cierresRecogida,
    guiasCustom = [],
    alertasConfig = {},
    fechaHoy = todayISO(),
    horaActual = new Date().toTimeString().slice(0, 5),
  } = params;

  const cfg: AlertasConfig = {
    ...DEFAULT_ALERTAS_CONFIG,
    ...alertasConfig,
  };

  const candidatos: AlertaDetectadaCandidato[] = [];
  const prodDay = produccionDias.find((d) => d.raw.fecha === fecha);
  const levDay = levanteDias.find((d) => d.raw.fecha === fecha);
  const diaVida = getDiaVida(lote.fechaNacimiento, fecha);
  const semana = getSemanaVida(diaVida);

  // 1 y 2. Caída brusca de postura o % por debajo de la guía (solo en Producción, día cerrado y no "Por verificar")
  if (prodDay && diaVida >= 127 && !prodDay.porVerificar) {
    const cerrado = isDiaRecogidaCerrado({
      loteId: lote.id,
      fecha,
      cierresRecogida,
      alertasConfig: cfg,
      fechaHoy,
      horaActual,
    });
    const hasEggsRecorded = (prodDay.recogidasCount ?? 0) > 0 || prodDay.raw.huevosProducidos > 0;
    const pctHoy = prodDay.pctProduccionDiaria;

    if (cerrado && hasEggsRecorded && pctHoy !== null) {
      const guiaHoy =
        getGuiaProduccionForWeek(semana, guiasCustom, lote.lineaGenetica)?.pctProduccion ?? null;

      // Últimos 10 días registrados antes de `fecha`, excluyendo "Por verificar" y sin postura
      const validPrev = produccionDias
        .filter(
          (d) =>
            d.raw.fecha < fecha &&
            !d.porVerificar &&
            !d.esParcial &&
            d.pctProduccionDiaria !== null &&
            ((d.recogidasCount ?? 0) > 0 || d.raw.huevosProducidos > 0)
        )
        .slice(-10);

      const diasBaseUsados = validPrev.length;
      if (diasBaseUsados >= 3) {
        const base10d =
          validPrev.reduce((sum, d) => sum + (d.pctProduccionDiaria ?? 0), 0) / diasBaseUsados;
        const guiasPrev = validPrev
          .map(
            (d) =>
              getGuiaProduccionForWeek(d.semana, guiasCustom, lote.lineaGenetica)
                ?.pctProduccion ?? null
          )
          .filter((v): v is number => v !== null);
        const avgGuia10d =
          guiasPrev.length > 0
            ? guiasPrev.reduce((a, b) => a + b, 0) / guiasPrev.length
            : guiaHoy;
        const valorEsperadoRaw =
          guiaHoy !== null && avgGuia10d !== null ? base10d + (guiaHoy - avgGuia10d) : base10d;
        const valorEsperado = Math.min(100, Math.max(0, valorEsperadoRaw));
        const caidaPuntos = valorEsperado - pctHoy;

        if (caidaPuntos >= cfg.caidaRojoPts) {
          candidatos.push({
            tipo: 'caida_postura',
            nivel: 'rojo',
            valorActual: pctHoy,
            valorBase10d: base10d,
            valorEsperado,
            valorGuia: guiaHoy,
            caidaPuntos,
            desviacionPct: null,
            diasBaseUsados,
          });
        } else if (caidaPuntos >= cfg.caidaAmarilloPts) {
          candidatos.push({
            tipo: 'caida_postura',
            nivel: 'amarillo',
            valorActual: pctHoy,
            valorBase10d: base10d,
            valorEsperado,
            valorGuia: guiaHoy,
            caidaPuntos,
            desviacionPct: null,
            diasBaseUsados,
          });
        } else if (guiaHoy !== null && guiaHoy - pctHoy > cfg.bajoGuiaAmarilloPts) {
          candidatos.push({
            tipo: 'bajo_guia',
            nivel: 'amarillo',
            valorActual: pctHoy,
            valorBase10d: base10d,
            valorEsperado,
            valorGuia: guiaHoy,
            caidaPuntos,
            desviacionPct: null,
            diasBaseUsados,
          });
        }
      } else if (guiaHoy !== null) {
        // Menos de 3 días válidos: comparar únicamente contra la guía genética
        const diffGuia = guiaHoy - pctHoy;
        if (diffGuia > cfg.bajoGuiaAmarilloPts) {
          candidatos.push({
            tipo: 'bajo_guia',
            nivel: 'amarillo',
            valorActual: pctHoy,
            valorBase10d: null,
            valorEsperado: guiaHoy,
            valorGuia: guiaHoy,
            caidaPuntos: diffGuia,
            desviacionPct: null,
            diasBaseUsados,
          });
        }
      }
    }
  }

  // 3. Alerta de caída en consumo de alimento (> 10 % vs promedio de últimos 10 días)
  const feedDay = prodDay ?? levDay;
  if (cfg.alertaConsumoActiva && feedDay && feedDay.hasFeedRecord && feedDay.gAveDia !== null && feedDay.gAveDia > 0) {
    const allFeedDays = [...levanteDias, ...produccionDias].filter(
      (d) => d.raw.fecha < fecha && d.hasFeedRecord && d.gAveDia !== null && d.gAveDia > 0
    );
    const prev10 = allFeedDays.slice(-10);
    if (prev10.length >= 3) {
      const avgGAve =
        prev10.reduce((sum, d) => sum + (d.gAveDia ?? 0), 0) / prev10.length;
      if (avgGAve > 0) {
        const dropPct = ((avgGAve - feedDay.gAveDia) / avgGAve) * 100;
        if (dropPct > cfg.alertaConsumoCaidaPct) {
          const guiaAlim =
            diaVida >= 127
              ? getGuiaProduccionForWeek(semana, guiasCustom, lote.lineaGenetica)?.consumoGAveDia ?? null
              : getGuiaLevanteForWeek(semana, guiasCustom, lote.lineaGenetica)?.consumoGAveDia ?? null;
          candidatos.push({
            tipo: 'consumo_alimento',
            nivel: dropPct >= cfg.alertaConsumoCaidaPct * 2 ? 'rojo' : 'amarillo',
            valorActual: feedDay.gAveDia,
            valorBase10d: avgGAve,
            valorEsperado: avgGAve,
            valorGuia: guiaAlim,
            caidaPuntos: avgGAve - feedDay.gAveDia,
            desviacionPct: dropPct,
            diasBaseUsados: prev10.length,
          });
        }
      }
    }
  }

  // 4. Alerta de mortalidad diaria > 2x guía esperada
  const mortDay = prodDay ?? levDay;
  if (cfg.alertaMortalidadActiva && mortDay && mortDay.raw.mortalidad > 0 && mortDay.saldoAvesInicio > 0) {
    const mortPctHoy = (mortDay.raw.mortalidad / mortDay.saldoAvesInicio) * 100;
    let weeklyDeltaPct = 0.14;
    if (diaVida >= 127) {
      const gCur = getGuiaProduccionForWeek(semana, guiasCustom, lote.lineaGenetica);
      const gPrev =
        semana > 19
          ? getGuiaProduccionForWeek(semana - 1, guiasCustom, lote.lineaGenetica)
          : null;
      const prevAcum = gPrev?.mortalidadAcumPct ?? 0;
      if (gCur) weeklyDeltaPct = Math.max(0.05, gCur.mortalidadAcumPct - prevAcum);
    } else {
      const gCur = getGuiaLevanteForWeek(semana, guiasCustom, lote.lineaGenetica);
      const gPrev =
        semana > 1 ? getGuiaLevanteForWeek(semana - 1, guiasCustom, lote.lineaGenetica) : null;
      const prevAcum = gPrev?.mortalidadAcumPct ?? 0;
      if (gCur) weeklyDeltaPct = Math.max(0.05, gCur.mortalidadAcumPct - prevAcum);
    }
    const expectedDailyPct = weeklyDeltaPct / 7;
    if (mortPctHoy > expectedDailyPct * cfg.alertaMortalidadFactor) {
      candidatos.push({
        tipo: 'mortalidad_alta',
        nivel: mortPctHoy >= expectedDailyPct * cfg.alertaMortalidadFactor * 2 ? 'rojo' : 'amarillo',
        valorActual: mortPctHoy,
        valorBase10d: expectedDailyPct,
        valorEsperado: expectedDailyPct,
        valorGuia: expectedDailyPct,
        caidaPuntos: null,
        desviacionPct:
          expectedDailyPct > 0 ? ((mortPctHoy - expectedDailyPct) / expectedDailyPct) * 100 : null,
        diasBaseUsados: 1,
      });
    }
  }

  return candidatos;
}

export function evaluateSeguimientoAlerta3Dias(params: {
  alerta: AlertaProductiva;
  produccionDias: ProduccionDiaCalculado[];
  alertasConfig?: Partial<AlertasConfig>;
  fechaHoy?: string;
}): { resultado: AlertaSeguimientoResultado; detalle: string } {
  const { alerta, produccionDias, alertasConfig = {}, fechaHoy = todayISO() } = params;
  const cfg = { ...DEFAULT_ALERTAS_CONFIG, ...alertasConfig };
  const limiteFecha = addDaysISO(alerta.fecha, 3);

  const posteriores = produccionDias.filter(
    (d) =>
      d.raw.fecha > alerta.fecha &&
      d.raw.fecha <= limiteFecha &&
      !d.porVerificar &&
      !d.esParcial &&
      d.pctProduccionDiaria !== null
  );

  if (alerta.tipo === 'caida_postura' || alerta.tipo === 'bajo_guia') {
    const referencia = alerta.valorEsperado ?? alerta.valorGuia;
    if (referencia !== null && posteriores.length > 0) {
      const ultimo = posteriores[posteriores.length - 1];
      const margenRecuperacion =
        alerta.tipo === 'caida_postura' ? cfg.caidaAmarilloPts : cfg.bajoGuiaAmarilloPts;
      if ((ultimo.pctProduccionDiaria ?? 0) >= referencia - margenRecuperacion) {
        return {
          resultado: 'recuperado',
          detalle: `La postura subió a ${formatNumber(ultimo.pctProduccionDiaria ?? 0, 1)} % el ${formatDateCO(
            ultimo.raw.fecha
          )} (cerca de lo esperado: ${formatNumber(referencia, 1)} %).`,
        };
      }
      if (fechaHoy >= limiteFecha || posteriores.length >= 3) {
        return {
          resultado: 'persiste_baja',
          detalle: `Tras ${posteriores.length} día(s) de seguimiento, sigue baja (${formatNumber(
            ultimo.pctProduccionDiaria ?? 0,
            1
          )} % vs ${formatNumber(referencia, 1)} % esperado).`,
        };
      }
    }
  } else if (alerta.tipo === 'consumo_alimento') {
    const posterioresFeed = produccionDias.filter(
      (d) => d.raw.fecha > alerta.fecha && d.raw.fecha <= limiteFecha && d.hasFeedRecord && d.gAveDia !== null
    );
    if (alerta.valorEsperado !== null && posterioresFeed.length > 0) {
      const ultimo = posterioresFeed[posterioresFeed.length - 1];
      const minOk = alerta.valorEsperado * (1 - cfg.alertaConsumoCaidaPct / 100);
      if ((ultimo.gAveDia ?? 0) >= minOk) {
        return {
          resultado: 'recuperado',
          detalle: `Consumo normalizado en ${formatNumber(ultimo.gAveDia ?? 0, 1)} g/ave/día.`,
        };
      }
      if (fechaHoy >= limiteFecha || posterioresFeed.length >= 3) {
        return {
          resultado: 'persiste_baja',
          detalle: `El consumo continúa bajo (${formatNumber(ultimo.gAveDia ?? 0, 1)} g/ave/día).`,
        };
      }
    }
  } else if (alerta.tipo === 'mortalidad_alta' && posteriores.length > 0) {
    const ultimo = posteriores[posteriores.length - 1];
    const mortPct = ultimo.saldoAvesInicio > 0 ? (ultimo.raw.mortalidad / ultimo.saldoAvesInicio) * 100 : 0;
    if (alerta.valorEsperado !== null && mortPct <= alerta.valorEsperado * cfg.alertaMortalidadFactor) {
      return {
        resultado: 'recuperado',
        detalle: `Mortalidad controlada el ${formatDateCO(ultimo.raw.fecha)} (${ultimo.raw.mortalidad} bajas).`,
      };
    }
    if (fechaHoy >= limiteFecha || posteriores.length >= 3) {
      return {
        resultado: 'persiste_baja',
        detalle: `La mortalidad sigue elevada tras 3 días (${ultimo.raw.mortalidad} bajas el ${formatDateCO(
          ultimo.raw.fecha
        )}).`,
      };
    }
  }

  return {
    resultado: 'en_monitoreo',
    detalle: `En seguimiento automático hasta el ${formatDateCO(limiteFecha)} (${posteriores.length}/3 días evaluados).`,
  };
}

// --- UTILIDADES PURAS DE SINCRONIZACIÓN EN LA NUBE (FIREBASE PLAN GRATUITO SPARK) ---

export const FREE_TIER_DAILY_READS = 50000;
export const FREE_TIER_DAILY_WRITES = 20000;
export const MIGRATION_DAILY_WRITE_CAP = 15000;
export const MIGRATION_BATCH_SIZE = 400;
export const SYNC_WINDOW_DAYS = 14;
export const PENDIENTE_NUMERO_LABEL = 'Pendiente de número';

export function isPendienteNumero(numero?: string | null): boolean {
  const clean = (numero ?? '').trim();
  return !clean || clean === PENDIENTE_NUMERO_LABEL;
}

export function evaluateCloudQuotaStatus(stats: Pick<CloudUsageStats, 'readsToday' | 'writesToday' | 'quotaExceededFlag'>): {
  level: QuotaAlertLevel;
  readsPct: number;
  writesPct: number;
  maxPct: number;
} {
  const readsPct = Math.min(100, (Math.max(0, stats.readsToday) / FREE_TIER_DAILY_READS) * 100);
  const writesPct = Math.min(100, (Math.max(0, stats.writesToday) / FREE_TIER_DAILY_WRITES) * 100);
  const maxPct = Math.max(readsPct, writesPct);

  if (
    stats.quotaExceededFlag ||
    stats.readsToday >= FREE_TIER_DAILY_READS ||
    stats.writesToday >= FREE_TIER_DAILY_WRITES
  ) {
    return { level: 'exceeded', readsPct, writesPct, maxPct };
  }
  if (maxPct >= 90) {
    return { level: 'critical_90', readsPct, writesPct, maxPct };
  }
  if (maxPct >= 70) {
    return { level: 'warning_70', readsPct, writesPct, maxPct };
  }
  return { level: 'ok', readsPct, writesPct, maxPct };
}

export function getSyncWindowStartDate(hoy = todayISO(), days = SYNC_WINDOW_DAYS): string {
  const safeDays = Math.max(1, Math.round(days));
  return addDaysISO(hoy, -(safeDays - 1));
}

export function chunkIntoBatches<T>(items: T[], batchSize = MIGRATION_BATCH_SIZE): T[][] {
  const size = Math.max(1, Math.min(500, Math.round(batchSize)));
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size) {
    out.push(items.slice(i, i + size));
  }
  return out;
}

export function planMigrationBatches(
  totalDocs: number,
  usedWritesToday: number,
  maxDailyWrites = MIGRATION_DAILY_WRITE_CAP,
  batchSize = MIGRATION_BATCH_SIZE
): {
  allowedTodayDocs: number;
  batchesToday: number;
  remainingForTomorrowDocs: number;
  pausedByDailyCap: boolean;
} {
  const safeTotal = Math.max(0, Math.round(totalDocs));
  const remainingCap = Math.max(0, Math.round(maxDailyWrites) - Math.max(0, Math.round(usedWritesToday)));
  const allowedTodayDocs = Math.min(safeTotal, remainingCap);
  const remainingForTomorrowDocs = Math.max(0, safeTotal - allowedTodayDocs);
  const batchesToday = allowedTodayDocs > 0 ? Math.ceil(allowedTodayDocs / Math.max(1, batchSize)) : 0;
  return {
    allowedTodayDocs,
    batchesToday,
    remainingForTomorrowDocs,
    pausedByDailyCap: remainingForTomorrowDocs > 0,
  };
}

export function coalesceOutboxMutations(items: SyncOutboxItem[]): SyncOutboxItem[] {
  const map = new Map<string, SyncOutboxItem>();
  for (const item of items) {
    const key = `${item.tableName}::${item.docId}`;
    const prev = map.get(key);
    if (!prev || item.queuedAt >= prev.queuedAt) {
      map.set(key, item);
    }
  }
  return Array.from(map.values()).sort((a, b) => a.queuedAt.localeCompare(b.queuedAt));
}

export function buildResumenSemanaDocsForLote(params: {
  lote: Lote;
  levanteSemanas: LevanteSemanaResumen[];
  produccionSemanas: ProduccionSemanaResumen[];
  granjaId: string;
  dispositivoId: string;
  autor: string;
}): ResumenSemanaDoc[] {
  const { lote, levanteSemanas, produccionSemanas, granjaId, dispositivoId, autor } = params;
  const now = new Date().toISOString();
  const out: ResumenSemanaDoc[] = [];

  for (const s of levanteSemanas) {
    out.push({
      id: `res-${lote.id}-lev-${s.semana}`,
      granjaId,
      dispositivoId,
      creadoEn: now,
      actualizadoEn: now,
      eliminadoEn: null,
      autor,
      loteId: lote.id,
      etapa: 'levante',
      semana: s.semana,
      huevosTotales: 0,
      consumoKg: Number(s.consumoTotalKg.toFixed(2)),
      mortalidad: s.mortalidadSemana,
      seleccion: s.seleccionSemana,
      avesFinalSemana: s.saldoAvesFin,
      pesoPromedioG: s.pesoPromedioG,
      pctPosturaPromedio: 0,
      diasRegistrados: s.diasRegistrados,
      fechaInicio: s.fechaInicio,
      fechaFin: s.fechaFin,
    });
  }

  for (const s of produccionSemanas) {
    out.push({
      id: `res-${lote.id}-prod-${s.semana}`,
      granjaId,
      dispositivoId,
      creadoEn: now,
      actualizadoEn: now,
      eliminadoEn: null,
      autor,
      loteId: lote.id,
      etapa: 'produccion',
      semana: s.semana,
      huevosTotales: s.huevosSemana,
      consumoKg: Number(s.consumoTotalKg.toFixed(2)),
      mortalidad: s.mortalidadSemana,
      seleccion: s.seleccionSemana,
      avesFinalSemana: s.saldoAvesFin,
      pesoPromedioG: s.pesoPromedioHuevoG,
      pctPosturaPromedio: Number((s.pctProduccionPonderado ?? 0).toFixed(2)),
      diasRegistrados: s.diasRegistrados,
      fechaInicio: s.fechaInicio,
      fechaFin: s.fechaFin,
    });
  }

  return out;
}

export function computeSaldosDesdeUltimoCierre(params: {
  cierresDia: CierreDiaBodega[];
  clasificaciones: ClasificacionHuevoDiaria[];
  recogidas: RecogidaHuevo[];
  ventas: VentaHuevo[];
  otrasSalidas: OtraSalidaHuevo[];
  ajustesBodega: AjusteBodegaHuevo[];
  productosConcentrado: ProductoConcentrado[];
  movimientosConcentrado: MovimientoConcentrado[];
  registrosAlimentoDia: RegistroAlimentoDia[];
  lotes: Lote[];
}): {
  ultimoCierreFecha: string | null;
  saldoHuevosTotal: number;
  saldoHuevosPorCalidad: Partial<Record<TipoSalidaHuevo, number>>;
  saldoConcentradoPorProducto: Record<string, { bultos: number; kg: number }>;
} {
  const {
    cierresDia,
    clasificaciones,
    recogidas,
    ventas,
    otrasSalidas,
    ajustesBodega,
    productosConcentrado,
    movimientosConcentrado,
    registrosAlimentoDia,
    lotes,
  } = params;

  const cierresConfirmados = cierresDia
    .filter((c) => !c.eliminadoEn && c.confirmado && c.saldoFinalPorCalidad)
    .sort((a, b) => b.fecha.localeCompare(a.fecha));
  const ultimo = cierresConfirmados[0] ?? null;

  if (!ultimo) {
    const bodega = computeBodegaEstado(
      lotes,
      clasificaciones,
      ventas,
      otrasSalidas,
      ajustesBodega,
      [],
      todayISO(),
      7,
      [],
      recogidas
    );
    const conc = computeConcentradoEstado(
      productosConcentrado,
      movimientosConcentrado,
      [],
      [],
      lotes,
      todayISO(),
      registrosAlimentoDia
    );
    const concMap: Record<string, { bultos: number; kg: number }> = {};
    for (const p of conc.productos) {
      concMap[p.producto.id] = { bultos: p.saldoBultos, kg: p.saldoKg };
    }
    const saldoPorCalidadMap = Object.fromEntries(
      bodega.saldoActualPorCalidad.map((s) => [s.calidad, s.saldo])
    ) as Partial<Record<TipoSalidaHuevo, number>>;
    return {
      ultimoCierreFecha: null,
      saldoHuevosTotal: bodega.totalSaldoActualHuevos,
      saldoHuevosPorCalidad: saldoPorCalidadMap,
      saldoConcentradoPorProducto: concMap,
    };
  }

  const saldoCalidad: Partial<Record<TipoSalidaHuevo, number>> = {
    ...(ultimo.saldoFinalPorCalidad ?? {}),
  };
  const fechaCorte = ultimo.fecha;

  // Movimientos posteriores al último cierre confirmado
  for (const c of clasificaciones) {
    if (c.eliminadoEn || c.fecha <= fechaCorte) continue;
    for (const cat of TODAS_CATEGORIAS_HUEVO) {
      const val = Number((c as unknown as Record<string, unknown>)[cat.key] ?? 0);
      if (val !== 0) {
        saldoCalidad[cat.key] = (saldoCalidad[cat.key] ?? 0) + val;
      }
    }
  }

  // Huevos recogidos después del corte sin clasificar en día
  const clasifByLoteDay = new Map<string, number>();
  for (const c of clasificaciones) {
    if (c.eliminadoEn || c.fecha <= fechaCorte) continue;
    let sum = 0;
    for (const cat of TODAS_CATEGORIAS_HUEVO) {
      sum += Number((c as unknown as Record<string, unknown>)[cat.key] ?? 0);
    }
    clasifByLoteDay.set(`${c.loteId}::${c.fecha}`, (clasifByLoteDay.get(`${c.loteId}::${c.fecha}`) ?? 0) + sum);
  }
  const recByLoteDay = new Map<string, number>();
  for (const r of recogidas) {
    if (r.eliminadoEn || r.fecha <= fechaCorte) continue;
    const key = `${r.loteId}::${r.fecha}`;
    recByLoteDay.set(key, (recByLoteDay.get(key) ?? 0) + Math.max(0, Math.round(r.cantidad || 0)));
  }
  for (const [key, totalRec] of recByLoteDay.entries()) {
    const yaClasif = clasifByLoteDay.get(key) ?? 0;
    const sinClasif = Math.max(0, totalRec - yaClasif);
    if (sinClasif > 0) {
      saldoCalidad['Sin clasificar'] = (saldoCalidad['Sin clasificar'] ?? 0) + sinClasif;
    }
  }

  for (const v of ventas) {
    if (v.eliminadoEn || v.estado === 'anulada' || v.fecha <= fechaCorte) continue;
    for (const it of v.items) {
      saldoCalidad[it.calidad] = (saldoCalidad[it.calidad] ?? 0) - it.cantidadHuevos;
    }
  }
  for (const o of otrasSalidas) {
    if (o.eliminadoEn || o.fecha <= fechaCorte) continue;
    saldoCalidad[o.calidad] = (saldoCalidad[o.calidad] ?? 0) - o.cantidadHuevos;
  }
  for (const a of ajustesBodega) {
    if (a.eliminadoEn || a.fecha <= fechaCorte) continue;
    saldoCalidad[a.calidad] = (saldoCalidad[a.calidad] ?? 0) + a.diferenciaHuevos;
  }

  const saldoHuevosTotal = Object.values(saldoCalidad).reduce((acc, v) => acc + (v ?? 0), 0);

  const concMap: Record<string, { bultos: number; kg: number }> = {};
  if (ultimo.saldoConcentradoPorProducto) {
    for (const p of productosConcentrado.filter((pr) => !pr.eliminadoEn)) {
      const base = ultimo.saldoConcentradoPorProducto[p.id] ?? { bultos: 0, kg: 0 };
      concMap[p.id] = { bultos: base.bultos, kg: base.kg };
    }
    const kgPorBultoMap = new Map(productosConcentrado.map((p) => [p.id, p.kgPorBulto || 40]));
    for (const m of movimientosConcentrado) {
      if (m.eliminadoEn || m.fecha <= fechaCorte) continue;
      const cur = concMap[m.productoId] ?? { bultos: 0, kg: 0 };
      const mult = m.tipo === 'otra_salida' ? -1 : 1;
      cur.bultos += mult * m.cantidadBultos;
      cur.kg += mult * m.cantidadKg;
      concMap[m.productoId] = cur;
    }
    for (const al of registrosAlimentoDia) {
      if (al.eliminadoEn || al.fecha <= fechaCorte || !al.productoConcentradoId) continue;
      const cur = concMap[al.productoConcentradoId] ?? { bultos: 0, kg: 0 };
      const kgBulto = kgPorBultoMap.get(al.productoConcentradoId) ?? 40;
      const kgCons = al.consumoModo === 'bultos' ? al.consumoCantidad * kgBulto : al.consumoCantidad;
      const bultosCons = kgBulto > 0 ? kgCons / kgBulto : 0;
      cur.kg -= kgCons;
      cur.bultos -= bultosCons;
      concMap[al.productoConcentradoId] = cur;
    }
  } else {
    const fullConc = computeConcentradoEstado(
      productosConcentrado,
      movimientosConcentrado,
      [],
      [],
      lotes,
      todayISO(),
      registrosAlimentoDia
    );
    for (const p of fullConc.productos) {
      concMap[p.producto.id] = { bultos: p.saldoBultos, kg: p.saldoKg };
    }
  }

  return {
    ultimoCierreFecha: ultimo.fecha,
    saldoHuevosTotal,
    saldoHuevosPorCalidad: saldoCalidad,
    saldoConcentradoPorProducto: concMap,
  };
}

export function computeMigrationParitySnapshot(params: {
  lotes: Lote[];
  recogidas: RecogidaHuevo[];
  registrosProduccion: RegistroDiarioProduccion[];
  registrosLevante: RegistroDiarioLevante[];
  movimientosConcentrado: MovimientoConcentrado[];
  ventas: VentaHuevo[];
}): CloudMigrationParity {
  const activeLotes = params.lotes.filter((l) => !l.eliminadoEn);
  const activeRec = params.recogidas.filter((r) => !r.eliminadoEn);
  const activeProd = params.registrosProduccion.filter((r) => !r.eliminadoEn);
  const activeLev = params.registrosLevante.filter((r) => !r.eliminadoEn);
  const activeConc = params.movimientosConcentrado.filter((m) => !m.eliminadoEn);
  const activeVentas = params.ventas.filter((v) => !v.eliminadoEn && v.estado !== 'anulada');

  const preEggs =
    activeRec.length > 0
      ? activeRec.reduce((s, r) => s + Math.round(r.cantidad || 0), 0)
      : activeProd.reduce((s, r) => s + Math.round(r.huevosProducidos || 0), 0);

  const preBirds = activeLotes.reduce((s, l) => {
    let aves =
      l.avesEncasetadasManual && l.avesEncasetadasManual > 0
        ? l.avesEncasetadasManual
        : l.pollitasRecibidas;
    for (const r of activeLev.filter((x) => x.loteId === l.id)) {
      aves = Math.max(0, aves - r.mortalidad - r.seleccion - r.avesVendidasTrasladadas);
    }
    if (l.avesEncasetadasManual && l.avesEncasetadasManual > 0) {
      aves = l.avesEncasetadasManual;
    }
    for (const r of activeProd.filter((x) => x.loteId === l.id)) {
      aves = Math.max(0, aves - r.mortalidad - r.seleccion - r.avesVendidasTrasladadas - r.descarteCantidad);
    }
    return s + aves;
  }, 0);

  const preConcKg = activeConc.reduce(
    (s, m) => s + (m.tipo === 'otra_salida' ? -m.cantidadKg : m.cantidadKg),
    0
  );
  const preSalesCount = activeVentas.length;
  const preSalesCOP = activeVentas.reduce((s, v) => s + (v.totalCobrarCOP || 0), 0);

  return {
    preEggs,
    postEggs: preEggs,
    preBirds,
    postBirds: preBirds,
    preConcKg: Math.round(preConcKg * 100) / 100,
    postConcKg: Math.round(preConcKg * 100) / 100,
    preSalesCount,
    postSalesCount: preSalesCount,
    preSalesCOP,
    postSalesCOP: preSalesCOP,
    ok: true,
  };
}

export function formatRemoteChangeNotice(
  tableName: SyncTableName | 'config' | 'members',
  record: Record<string, unknown>,
  lotes: Lote[] = [],
  recogidasMismoDiaCount?: number
): string {
  const rawAutor = typeof record.autor === 'string' && record.autor.trim() ? record.autor.trim() : 'Un compañero';
  const nombre = rawAutor.replace(/\s*\([^)]*\)\s*$/, '').trim() || 'Un compañero';
  const loteId = typeof record.loteId === 'string' ? record.loteId : '';
  const loteObj = lotes.find((l) => l.id === loteId);
  const loteNombre = loteObj ? loteObj.numeroLote : 'el lote';

  if (tableName === 'recogidasHuevo') {
    const nLabel =
      recogidasMismoDiaCount && recogidasMismoDiaCount > 0 ? ` ${recogidasMismoDiaCount}` : '';
    return `${nombre} registró la recogida${nLabel} de ${loteNombre}`;
  }
  if (tableName === 'registrosAlimentoDia') {
    return `${nombre} guardó el alimento del día en ${loteNombre}`;
  }
  if (tableName === 'ventasHuevo') {
    const cli = typeof record.clienteNombre === 'string' ? record.clienteNombre : 'cliente';
    return `${nombre} registró una venta para ${cli}`;
  }
  if (tableName === 'cobrosAbono') {
    return `${nombre} registró un abono de cartera`;
  }
  if (tableName === 'movimientosConcentrado') {
    return `${nombre} actualizó la bodega de concentrado`;
  }
  if (tableName === 'clasificacionesHuevo') {
    return `${nombre} clasificó huevos de ${loteNombre}`;
  }
  if (tableName === 'cierresDia') {
    return `${nombre} actualizó el cierre del día`;
  }
  if (tableName === 'alertasProductivas') {
    return `${nombre} actualizó una alerta en ${loteNombre}`;
  }
  if (tableName === 'gastosGenerales') {
    return `${nombre} registró un gasto general`;
  }
  return `${nombre} compartió una actualización en la granja`;
}

export function countActiveAdmins(members: FarmMember[]): number {
  return members.filter((m) => !m.eliminadoEn && m.activo && m.rol === 'Administrador').length;
}

export function validateFarmMemberChange(params: {
  members: FarmMember[];
  targetEmail: string;
  nextRol: RolUsuario;
  nextActivo: boolean;
  currentUserEmail?: string | null;
}): { ok: boolean; error?: string } {
  const cleanTarget = params.targetEmail.trim().toLowerCase();
  const cleanSelf = (params.currentUserEmail ?? '').trim().toLowerCase();
  const isSelf = Boolean(cleanSelf) && cleanTarget === cleanSelf;

  const activeMembers = params.members.filter((m) => !m.eliminadoEn);
  const target = activeMembers.find((m) => m.email.trim().toLowerCase() === cleanTarget);
  const wasActiveAdmin = Boolean(target && target.activo && target.rol === 'Administrador');
  const staysActiveAdmin = params.nextRol === 'Administrador' && params.nextActivo;

  if (wasActiveAdmin && !staysActiveAdmin) {
    const otherActiveAdmins = activeMembers.filter(
      (m) =>
        m.email.trim().toLowerCase() !== cleanTarget &&
        m.activo &&
        m.rol === 'Administrador'
    );
    if (otherActiveAdmins.length === 0) {
      if (isSelf && params.nextRol !== 'Administrador') {
        return {
          ok: false,
          error:
            'No puedes quitarte el rol de Administrador porque eres el único administrador activo de la granja.',
        };
      }
      if (isSelf && !params.nextActivo) {
        return {
          ok: false,
          error:
            'No puedes desactivar tu propia cuenta porque eres el único administrador activo de la granja.',
        };
      }
      return {
        ok: false,
        error: 'Debe quedar al menos un Administrador activo en la granja.',
      };
    }
  }

  return { ok: true };
}

export interface DeletionDatasetInput {
  lotes?: Lote[];
  manejosSanitarios?: ManejoSanitario[];
  registrosLevante?: RegistroDiarioLevante[];
  registrosProduccion?: RegistroDiarioProduccion[];
  clasificacionesHuevo?: ClasificacionHuevoDiaria[];
  salidasHuevo?: SalidaHuevo[];
  movimientosInventario?: MovimientoInventario[];
  costosLevante?: CostoLevanteSemana[];
  costosProduccion?: CostoProduccionSemana[];
  ventasSemanales?: VentaSemanal[];
  clientesHuevo?: ClienteHuevo[];
  ventasHuevo?: VentaHuevo[];
  cobrosAbono?: CobroAbono[];
  otrasSalidasHuevo?: OtraSalidaHuevo[];
  ajustesBodega?: AjusteBodegaHuevo[];
  cierresDia?: CierreDiaBodega[];
  pedidosHuevo?: PedidoHuevo[];
  movimientosConcentrado?: MovimientoConcentrado[];
  gastosGenerales?: GastoGeneral[];
  gastosRecurrentes?: GastoRecurrente[];
  recogidasHuevo?: RecogidaHuevo[];
  cierresRecogida?: CierreRecogidaLote[];
  registrosAlimentoDia?: RegistroAlimentoDia[];
  alertasProductivas?: AlertaProductiva[];
}

export function assertAdminDeletionPermission(rol: RolUsuario | null | undefined): void {
  if (rol !== 'Administrador') {
    throw new Error('Solo el Administrador puede eliminar datos o ejecutar herramientas de limpieza.');
  }
}

export function buildLotReviewSummaries(data: DeletionDatasetInput): LotReviewSummary[] {
  const lotes = (data.lotes ?? []).filter((l) => !l.eliminadoEn);
  const recogidas = (data.recogidasHuevo ?? []).filter((r) => !r.eliminadoEn);
  const alimento = (data.registrosAlimentoDia ?? []).filter((a) => !a.eliminadoEn);
  const levante = (data.registrosLevante ?? []).filter((r) => !r.eliminadoEn);
  const produccion = (data.registrosProduccion ?? []).filter((r) => !r.eliminadoEn);
  const ventas = (data.ventasHuevo ?? []).filter((v) => !v.eliminadoEn);
  const gastos = (data.gastosGenerales ?? []).filter((g) => !g.eliminadoEn);
  const clasificaciones = (data.clasificacionesHuevo ?? []).filter((c) => !c.eliminadoEn);
  const otrasSalidas = (data.otrasSalidasHuevo ?? []).filter((o) => !o.eliminadoEn);
  const salidasLegacy = (data.salidasHuevo ?? []).filter((s) => !s.eliminadoEn);
  const movsInv = (data.movimientosInventario ?? []).filter((m) => !m.eliminadoEn);
  const movsConc = (data.movimientosConcentrado ?? []).filter((m) => !m.eliminadoEn);
  const manejos = (data.manejosSanitarios ?? []).filter((m) => !m.eliminadoEn);
  const alertas = (data.alertasProductivas ?? []).filter((a) => !a.eliminadoEn);

  return lotes
    .map((l) => {
      const levL = levante.filter((r) => r.loteId === l.id);
      const prodL = produccion.filter((r) => r.loteId === l.id);
      const bajasLev = levL.reduce(
        (acc, r) => acc + (r.mortalidad || 0) + (r.seleccion || 0) + (r.avesVendidasTrasladadas || 0),
        0
      );
      const bajasProd = prodL.reduce(
        (acc, r) => acc + (r.mortalidad || 0) + (r.seleccion || 0) + (r.descarteCantidad || 0),
        0
      );
      const avesVivasAprox = Math.max(0, Math.round(l.pollitasRecibidas - bajasLev - bajasProd));

      const recogidasCount = recogidas.filter((r) => r.loteId === l.id).length;
      const alimentoCount = alimento.filter((a) => a.loteId === l.id).length;
      const avesCount = levL.length + prodL.length;
      const ventasCount = ventas.filter(
        (v) => v.loteId === l.id || Boolean(v.asignacionesLote?.some((a) => a.loteId === l.id))
      ).length;
      const gastosCount = gastos.filter((g) => g.loteIds.includes(l.id)).length;
      const movimientosBodegaCount =
        clasificaciones.filter((c) => c.loteId === l.id).length +
        otrasSalidas.filter((o) => o.loteId === l.id).length +
        salidasLegacy.filter((s) => s.loteId === l.id).length +
        movsInv.filter((m) => m.loteId === l.id).length;
      const manejosCount = manejos.filter((m) => m.loteId === l.id).length;
      const alertasCount = alertas.filter((a) => a.loteId === l.id).length;

      return {
        loteId: l.id,
        numeroLote: l.numeroLote,
        numeroGalpon: l.numeroGalpon || 'Sin galpón',
        razonSocial: l.razonSocial,
        fechaNacimiento: l.fechaNacimiento,
        pollitasRecibidas: l.pollitasRecibidas,
        avesVivasAprox,
        esEjemplo: Boolean(l.esEjemplo),
        recogidasCount,
        alimentoCount,
        avesCount,
        ventasCount,
        gastosCount,
        movimientosBodegaCount,
        totalRegistrosRelacionados:
          recogidasCount +
          alimentoCount +
          avesCount +
          ventasCount +
          gastosCount +
          movimientosBodegaCount +
          manejosCount +
          alertasCount,
      };
    })
    .sort((a, b) => b.fechaNacimiento.localeCompare(a.fechaNacimiento));
}

function finalizeDeletionPlan(
  scope: DeletionScope,
  idsByTable: Partial<Record<SyncTableName, string[]>>,
  labels: { table: SyncTableName; labelSingular: string; labelPlural: string }[],
  resetConsecutivos = false
): DeletionPlan {
  const deduped: Partial<Record<SyncTableName, string[]>> = {};
  const countsByTable: Record<string, number> = {};
  for (const [k, arr] of Object.entries(idsByTable) as [SyncTableName, string[] | undefined][]) {
    if (arr && arr.length > 0) {
      const uniqueIds = Array.from(new Set(arr));
      deduped[k] = uniqueIds;
      countsByTable[k] = uniqueIds.length;
    }
  }

  const detalleConteos: { label: string; count: number }[] = [];
  for (const item of labels) {
    const count = deduped[item.table]?.length ?? 0;
    if (count > 0) {
      detalleConteos.push({
        label: count === 1 ? item.labelSingular : item.labelPlural,
        count,
      });
    }
  }

  // Combinar aves (levante + produccion) si ambas existen en resúmenes amigables, conservando totales exactos
  const totalRegistros = Object.values(deduped).reduce((acc, ids) => acc + (ids?.length ?? 0), 0);
  const ventasCount = deduped.ventasHuevo?.length ?? 0;
  const resumenTexto =
    detalleConteos.length > 0
      ? detalleConteos.map((d) => `${d.count} ${d.label}`).join(', ')
      : 'Sin registros para eliminar';

  const impactoFinanciero =
    ventasCount > 0
      ? 'Incluye ventas/facturas asociadas: se recalcularán automáticamente bodegas, cartera, cierres, resúmenes semanales y tablero.'
      : (deduped.cobrosAbono?.length ?? 0) > 0 ||
        (deduped.gastosGenerales?.length ?? 0) > 0 ||
        (deduped.cierresDia?.length ?? 0) > 0
      ? 'Se recalcularán automáticamente saldos de bodega, cartera de clientes, cierres, resúmenes semanales y tablero.'
      : 'Se recalcularán automáticamente saldos de bodega, resúmenes semanales, alertas y métricas del tablero.';

  return {
    scope,
    resumenTexto,
    impactoFinanciero,
    detalleConteos,
    countsByTable,
    totalRegistros,
    idsByTable: deduped,
    incluyeFacturasMasivas: ventasCount > 0,
    facturasAfectadasCount: ventasCount,
    resetConsecutivos,
  };
}

export function summarizeDeletionForDay(
  data: DeletionDatasetInput,
  loteId: string,
  fecha: string,
  rol: RolUsuario = 'Administrador'
): DeletionPlan {
  assertAdminDeletionPermission(rol);
  return summarizeDeletionForRange(data, loteId, fecha, fecha, rol, 'dia_lote');
}

export function summarizeDeletionForRange(
  data: DeletionDatasetInput,
  loteId: string,
  desdeFecha: string,
  hastaFecha: string,
  rol: RolUsuario = 'Administrador',
  scopeOverride: DeletionScope = 'rango_lote'
): DeletionPlan {
  assertAdminDeletionPermission(rol);
  const minF = desdeFecha <= hastaFecha ? desdeFecha : hastaFecha;
  const maxF = desdeFecha <= hastaFecha ? hastaFecha : desdeFecha;
  const match = (itemLoteId: string | undefined, fecha: string) =>
    itemLoteId === loteId && fecha >= minF && fecha <= maxF;

  const recogidaIds = (data.recogidasHuevo ?? [])
    .filter((r) => match(r.loteId, r.fecha))
    .map((r) => r.id);
  const alimentoIds = (data.registrosAlimentoDia ?? [])
    .filter((a) => match(a.loteId, a.fecha))
    .map((a) => a.id);
  const levanteIds = (data.registrosLevante ?? [])
    .filter((r) => match(r.loteId, r.fecha))
    .map((r) => r.id);
  const produccionIds = (data.registrosProduccion ?? [])
    .filter((r) => match(r.loteId, r.fecha))
    .map((r) => r.id);
  const clasifIds = (data.clasificacionesHuevo ?? [])
    .filter((c) => match(c.loteId, c.fecha))
    .map((c) => c.id);
  const otrasSalidasIds = (data.otrasSalidasHuevo ?? [])
    .filter((o) => match(o.loteId, o.fecha))
    .map((o) => o.id);
  const salidasLegacyIds = (data.salidasHuevo ?? [])
    .filter((s) => match(s.loteId, s.fecha))
    .map((s) => s.id);
  const movInvIds = (data.movimientosInventario ?? [])
    .filter((m) => match(m.loteId, m.fecha))
    .map((m) => m.id);
  const movConcIds: string[] = [];
  const cierresRecIds = (data.cierresRecogida ?? [])
    .filter((c) => match(c.loteId, c.fecha))
    .map((c) => c.id);
  const alertasIds = (data.alertasProductivas ?? [])
    .filter((a) => match(a.loteId, a.fecha))
    .map((a) => a.id);
  const ventasIds = (data.ventasHuevo ?? [])
    .filter((v) => match(v.loteId, v.fecha))
    .map((v) => v.id);
  const ventaIdSet = new Set(ventasIds);
  const abonoIds = (data.cobrosAbono ?? [])
    .filter((ab) => ventaIdSet.has(ab.ventaId) || match(ab.loteId, ab.fecha))
    .map((ab) => ab.id);
  const gastoIds = (data.gastosGenerales ?? [])
    .filter((g) => g.loteIds.length === 1 && g.loteIds[0] === loteId && g.fecha >= minF && g.fecha <= maxF)
    .map((g) => g.id);

  const idsByTable: Partial<Record<SyncTableName, string[]>> = {
    recogidasHuevo: recogidaIds,
    registrosAlimentoDia: alimentoIds,
    registrosLevante: levanteIds,
    registrosProduccion: produccionIds,
    clasificacionesHuevo: clasifIds,
    otrasSalidasHuevo: otrasSalidasIds,
    salidasHuevo: salidasLegacyIds,
    movimientosInventario: movInvIds,
    movimientosConcentrado: movConcIds,
    cierresRecogida: cierresRecIds,
    alertasProductivas: alertasIds,
    ventasHuevo: ventasIds,
    cobrosAbono: abonoIds,
    gastosGenerales: gastoIds,
  };

  const plan = finalizeDeletionPlan(scopeOverride, idsByTable, [
    { table: 'recogidasHuevo', labelSingular: 'recogida', labelPlural: 'recogidas' },
    { table: 'registrosAlimentoDia', labelSingular: 'registro de alimento', labelPlural: 'registros de alimento' },
    { table: 'registrosProduccion', labelSingular: 'registro de aves (producción)', labelPlural: 'registros de aves (producción)' },
    { table: 'registrosLevante', labelSingular: 'registro de aves (levante)', labelPlural: 'registros de aves (levante)' },
    { table: 'clasificacionesHuevo', labelSingular: 'clasificación de huevo', labelPlural: 'clasificaciones de huevo' },
    { table: 'otrasSalidasHuevo', labelSingular: 'otra salida de huevo', labelPlural: 'otras salidas de huevo' },
    { table: 'ventasHuevo', labelSingular: 'venta', labelPlural: 'ventas' },
    { table: 'cobrosAbono', labelSingular: 'abono', labelPlural: 'abonos' },
    { table: 'gastosGenerales', labelSingular: 'gasto del lote', labelPlural: 'gastos del lote' },
    { table: 'movimientosConcentrado', labelSingular: 'movimiento de concentrado', labelPlural: 'movimientos de concentrado' },
    { table: 'movimientosInventario', labelSingular: 'movimiento de inventario', labelPlural: 'movimientos de inventario' },
    { table: 'cierresRecogida', labelSingular: 'cierre de recogida', labelPlural: 'cierres de recogida' },
    { table: 'alertasProductivas', labelSingular: 'alerta productiva', labelPlural: 'alertas productivas' },
  ]);

  // Ajustar texto legible unificado si hay registros de aves en levante/producción
  const totalAvesCount = levanteIds.length + produccionIds.length;
  const parts: string[] = [];
  if (recogidaIds.length > 0) {
    parts.push(`${recogidaIds.length} ${recogidaIds.length === 1 ? 'recogida' : 'recogidas'}`);
  }
  if (alimentoIds.length > 0) {
    parts.push(
      `${alimentoIds.length} ${alimentoIds.length === 1 ? 'registro de alimento' : 'registros de alimento'}`
    );
  }
  if (totalAvesCount > 0) {
    parts.push(`${totalAvesCount} ${totalAvesCount === 1 ? 'registro de aves' : 'registros de aves'}`);
  }
  if (clasifIds.length > 0) {
    parts.push(`${clasifIds.length} ${clasifIds.length === 1 ? 'clasificación' : 'clasificaciones'}`);
  }
  if (otrasSalidasIds.length > 0) {
    parts.push(`${otrasSalidasIds.length} ${otrasSalidasIds.length === 1 ? 'otra salida' : 'otras salidas'}`);
  }
  if (ventasIds.length > 0) {
    parts.push(`${ventasIds.length} ${ventasIds.length === 1 ? 'venta' : 'ventas'}`);
  }
  if (abonoIds.length > 0) {
    parts.push(`${abonoIds.length} ${abonoIds.length === 1 ? 'abono' : 'abonos'}`);
  }
  if (gastoIds.length > 0) {
    parts.push(`${gastoIds.length} ${gastoIds.length === 1 ? 'gasto' : 'gastos'}`);
  }
  const extraCount =
    movInvIds.length + movConcIds.length + salidasLegacyIds.length + cierresRecIds.length + alertasIds.length;
  if (extraCount > 0) {
    parts.push(`${extraCount} ${extraCount === 1 ? 'registro auxiliar' : 'registros auxiliares'}`);
  }

  return {
    ...plan,
    resumenTexto: parts.length > 0 ? parts.join(', ') : 'Sin registros para eliminar',
  };
}

export function summarizeDeletionForLots(
  data: DeletionDatasetInput,
  loteIds: string[],
  rol: RolUsuario = 'Administrador',
  scope: DeletionScope = loteIds.length === 1 ? 'lote_completo' : 'lotes_antiguos'
): DeletionPlan {
  assertAdminDeletionPermission(rol);
  const lotSet = new Set(loteIds);

  const ventasIds = (data.ventasHuevo ?? [])
    .filter((v) => v.loteId && lotSet.has(v.loteId))
    .map((v) => v.id);
  const ventaSet = new Set(ventasIds);

  const idsByTable: Partial<Record<SyncTableName, string[]>> = {
    lotes: (data.lotes ?? []).filter((l) => lotSet.has(l.id)).map((l) => l.id),
    manejosSanitarios: (data.manejosSanitarios ?? []).filter((m) => lotSet.has(m.loteId)).map((m) => m.id),
    registrosLevante: (data.registrosLevante ?? []).filter((r) => lotSet.has(r.loteId)).map((r) => r.id),
    registrosProduccion: (data.registrosProduccion ?? []).filter((r) => lotSet.has(r.loteId)).map((r) => r.id),
    recogidasHuevo: (data.recogidasHuevo ?? []).filter((r) => lotSet.has(r.loteId)).map((r) => r.id),
    cierresRecogida: (data.cierresRecogida ?? []).filter((c) => lotSet.has(c.loteId)).map((c) => c.id),
    registrosAlimentoDia: (data.registrosAlimentoDia ?? []).filter((a) => lotSet.has(a.loteId)).map((a) => a.id),
    clasificacionesHuevo: (data.clasificacionesHuevo ?? []).filter((c) => lotSet.has(c.loteId)).map((c) => c.id),
    otrasSalidasHuevo: (data.otrasSalidasHuevo ?? [])
      .filter((o) => Boolean(o.loteId && lotSet.has(o.loteId)))
      .map((o) => o.id),
    salidasHuevo: (data.salidasHuevo ?? []).filter((s) => lotSet.has(s.loteId)).map((s) => s.id),
    movimientosInventario: (data.movimientosInventario ?? []).filter((m) => lotSet.has(m.loteId)).map((m) => m.id),
    costosLevante: (data.costosLevante ?? []).filter((c) => lotSet.has(c.loteId)).map((c) => c.id),
    costosProduccion: (data.costosProduccion ?? []).filter((c) => lotSet.has(c.loteId)).map((c) => c.id),
    ventasSemanales: (data.ventasSemanales ?? []).filter((v) => lotSet.has(v.loteId)).map((v) => v.id),
    alertasProductivas: (data.alertasProductivas ?? []).filter((a) => lotSet.has(a.loteId)).map((a) => a.id),
    ventasHuevo: ventasIds,
    cobrosAbono: (data.cobrosAbono ?? [])
      .filter((ab) => ventaSet.has(ab.ventaId) || (ab.loteId && lotSet.has(ab.loteId)))
      .map((ab) => ab.id),
    gastosGenerales: (data.gastosGenerales ?? [])
      .filter((g) => g.loteIds.length > 0 && g.loteIds.every((id) => lotSet.has(id)))
      .map((g) => g.id),
  };

  return finalizeDeletionPlan(scope, idsByTable, [
    { table: 'lotes', labelSingular: 'lote', labelPlural: 'lotes' },
    { table: 'recogidasHuevo', labelSingular: 'recogida', labelPlural: 'recogidas' },
    { table: 'registrosAlimentoDia', labelSingular: 'registro de alimento', labelPlural: 'registros de alimento' },
    { table: 'registrosProduccion', labelSingular: 'día de producción', labelPlural: 'días de producción' },
    { table: 'registrosLevante', labelSingular: 'día de levante', labelPlural: 'días de levante' },
    { table: 'clasificacionesHuevo', labelSingular: 'clasificación', labelPlural: 'clasificaciones' },
    { table: 'manejosSanitarios', labelSingular: 'manejo sanitario', labelPlural: 'manejos sanitarios' },
    { table: 'ventasHuevo', labelSingular: 'venta asociada al lote', labelPlural: 'ventas asociadas al lote' },
    { table: 'gastosGenerales', labelSingular: 'gasto del lote', labelPlural: 'gastos del lote' },
    { table: 'movimientosConcentrado', labelSingular: 'mov. concentrado', labelPlural: 'movs. concentrado' },
    { table: 'movimientosInventario', labelSingular: 'mov. inventario', labelPlural: 'movs. inventario' },
    { table: 'alertasProductivas', labelSingular: 'alerta productiva', labelPlural: 'alertas productivas' },
  ]);
}

export function summarizeDeletionExampleData(
  data: DeletionDatasetInput,
  rol: RolUsuario = 'Administrador'
): DeletionPlan {
  assertAdminDeletionPermission(rol);
  const pick = <T extends SyncMeta>(arr?: T[]): string[] =>
    (arr ?? []).filter((r) => Boolean(r.esEjemplo)).map((r) => r.id);

  const idsByTable: Partial<Record<SyncTableName, string[]>> = {
    lotes: pick(data.lotes),
    manejosSanitarios: pick(data.manejosSanitarios),
    registrosLevante: pick(data.registrosLevante),
    registrosProduccion: pick(data.registrosProduccion),
    clasificacionesHuevo: pick(data.clasificacionesHuevo),
    salidasHuevo: pick(data.salidasHuevo),
    movimientosInventario: pick(data.movimientosInventario),
    costosLevante: pick(data.costosLevante),
    costosProduccion: pick(data.costosProduccion),
    ventasSemanales: pick(data.ventasSemanales),
    clientesHuevo: pick(data.clientesHuevo),
    ventasHuevo: pick(data.ventasHuevo),
    cobrosAbono: pick(data.cobrosAbono),
    otrasSalidasHuevo: pick(data.otrasSalidasHuevo),
    ajustesBodega: pick(data.ajustesBodega),
    cierresDia: pick(data.cierresDia),
    pedidosHuevo: pick(data.pedidosHuevo),
    movimientosConcentrado: pick(data.movimientosConcentrado),
    gastosGenerales: pick(data.gastosGenerales),
    gastosRecurrentes: pick(data.gastosRecurrentes),
    recogidasHuevo: pick(data.recogidasHuevo),
    cierresRecogida: pick(data.cierresRecogida),
    registrosAlimentoDia: pick(data.registrosAlimentoDia),
    alertasProductivas: pick(data.alertasProductivas),
  };

  return finalizeDeletionPlan('datos_ejemplo', idsByTable, [
    { table: 'lotes', labelSingular: 'lote de ejemplo', labelPlural: 'lotes de ejemplo' },
    { table: 'recogidasHuevo', labelSingular: 'recogida', labelPlural: 'recogidas' },
    { table: 'registrosProduccion', labelSingular: 'día de producción', labelPlural: 'días de producción' },
    { table: 'registrosLevante', labelSingular: 'día de levante', labelPlural: 'días de levante' },
    { table: 'ventasHuevo', labelSingular: 'venta', labelPlural: 'ventas' },
    { table: 'gastosGenerales', labelSingular: 'gasto', labelPlural: 'gastos' },
    { table: 'clientesHuevo', labelSingular: 'cliente', labelPlural: 'clientes' },
    { table: 'movimientosConcentrado', labelSingular: 'mov. concentrado', labelPlural: 'movs. concentrado' },
  ]);
}

export function summarizeFactoryReset(
  data: DeletionDatasetInput,
  options: FactoryResetOptions,
  rol: RolUsuario = 'Administrador'
): DeletionPlan {
  assertAdminDeletionPermission(rol);
  const allIds = <T extends SyncMeta>(arr?: T[]): string[] => (arr ?? []).map((x) => x.id);

  const idsByTable: Partial<Record<SyncTableName, string[]>> = {};

  if (options.lotesYDiarios) {
    idsByTable.lotes = allIds(data.lotes);
    idsByTable.manejosSanitarios = allIds(data.manejosSanitarios);
    idsByTable.registrosLevante = allIds(data.registrosLevante);
    idsByTable.registrosProduccion = allIds(data.registrosProduccion);
    idsByTable.recogidasHuevo = allIds(data.recogidasHuevo);
    idsByTable.cierresRecogida = allIds(data.cierresRecogida);
    idsByTable.registrosAlimentoDia = allIds(data.registrosAlimentoDia);
    idsByTable.costosLevante = allIds(data.costosLevante);
    idsByTable.costosProduccion = allIds(data.costosProduccion);
    idsByTable.ventasSemanales = allIds(data.ventasSemanales);
    idsByTable.alertasProductivas = allIds(data.alertasProductivas);
  }

  if (options.ventasYFacturas) {
    idsByTable.ventasHuevo = allIds(data.ventasHuevo);
    idsByTable.cobrosAbono = allIds(data.cobrosAbono);
    idsByTable.pedidosHuevo = allIds(data.pedidosHuevo);
  }

  if (options.gastos) {
    idsByTable.gastosGenerales = allIds(data.gastosGenerales);
    idsByTable.gastosRecurrentes = allIds(data.gastosRecurrentes);
  }

  if (options.bodegas) {
    idsByTable.clasificacionesHuevo = allIds(data.clasificacionesHuevo);
    idsByTable.otrasSalidasHuevo = allIds(data.otrasSalidasHuevo);
    idsByTable.salidasHuevo = allIds(data.salidasHuevo);
    idsByTable.ajustesBodega = allIds(data.ajustesBodega);
    idsByTable.cierresDia = allIds(data.cierresDia);
    idsByTable.movimientosInventario = allIds(data.movimientosInventario);
    idsByTable.movimientosConcentrado = allIds(data.movimientosConcentrado);
  }

  if (options.clientes) {
    idsByTable.clientesHuevo = allIds(data.clientesHuevo);
  }

  return finalizeDeletionPlan(
    'reinicio_cero',
    idsByTable,
    [
      { table: 'lotes', labelSingular: 'lote', labelPlural: 'lotes' },
      { table: 'recogidasHuevo', labelSingular: 'recogida', labelPlural: 'recogidas' },
      { table: 'registrosAlimentoDia', labelSingular: 'registro de alimento', labelPlural: 'registros de alimento' },
      { table: 'registrosProduccion', labelSingular: 'día de producción', labelPlural: 'días de producción' },
      { table: 'registrosLevante', labelSingular: 'día de levante', labelPlural: 'días de levante' },
      { table: 'ventasHuevo', labelSingular: 'factura / venta', labelPlural: 'facturas / ventas' },
      { table: 'cobrosAbono', labelSingular: 'abono', labelPlural: 'abonos' },
      { table: 'pedidosHuevo', labelSingular: 'pedido', labelPlural: 'pedidos' },
      { table: 'gastosGenerales', labelSingular: 'gasto', labelPlural: 'gastos' },
      { table: 'clasificacionesHuevo', labelSingular: 'clasificación', labelPlural: 'clasificaciones' },
      { table: 'cierresDia', labelSingular: 'cierre de bodega', labelPlural: 'cierres de bodega' },
      { table: 'movimientosConcentrado', labelSingular: 'movimiento de concentrado', labelPlural: 'movimientos de concentrado' },
      { table: 'clientesHuevo', labelSingular: 'cliente', labelPlural: 'clientes' },
    ],
    Boolean(options.ventasYFacturas && options.reiniciarConsecutivos)
  );
}

export function applyIdsDeletionToArray<T extends { id: string }>(
  items: T[],
  idsToDelete: string[] | undefined
): T[] {
  if (!idsToDelete || idsToDelete.length === 0) return items;
  const delSet = new Set(idsToDelete);
  return items.filter((item) => !delSet.has(item.id));
}

export function checkCleanupVersionSync(params: {
  localVersion?: number | null;
  remoteVersion?: number | null;
  isLocalCleanupInFlight?: boolean;
}): CleanupVersionCheckResult {
  const localV = typeof params.localVersion === 'number' && params.localVersion > 0 ? params.localVersion : 1;
  const remoteV = typeof params.remoteVersion === 'number' && params.remoteVersion > 0 ? params.remoteVersion : 1;

  if (remoteV > localV && !params.isLocalCleanupInFlight) {
    return {
      shouldPurgeLocal: true,
      clearOutbox: true,
      nextVersion: remoteV,
      noticeMsg: 'Se limpiaron datos en esta granja; se actualizó tu teléfono',
    };
  }
  return {
    shouldPurgeLocal: false,
    clearOutbox: false,
    nextVersion: Math.max(localV, remoteV),
    noticeMsg: null,
  };
}

export const HUEVOS_POR_PANAL_RECOGIDA = 30;

export function parseNonNegativeIntInput(raw: string): number {
  const digits = String(raw ?? '').replace(/[^0-9]/g, '');
  if (!digits) return 0;
  const parsed = Number.parseInt(digits, 10);
  if (!Number.isFinite(parsed) || parsed < 0) return 0;
  return parsed;
}

export function normalizeRecogidaPanalesSueltos(
  panales: number,
  sueltos: number,
  huevosPorPanal = HUEVOS_POR_PANAL_RECOGIDA
): { panales: number; sueltos: number; totalHuevos: number } {
  const safeFactor = Math.max(1, Math.round(huevosPorPanal || HUEVOS_POR_PANAL_RECOGIDA));
  const safePanales = Math.max(0, Math.floor(Number.isFinite(panales) ? panales : 0));
  const safeSueltos = Math.max(0, Math.floor(Number.isFinite(sueltos) ? sueltos : 0));
  const extraPanales = Math.floor(safeSueltos / safeFactor);
  const nextPanales = safePanales + extraPanales;
  const nextSueltos = safeSueltos % safeFactor;
  return {
    panales: nextPanales,
    sueltos: nextSueltos,
    totalHuevos: nextPanales * safeFactor + nextSueltos,
  };
}

export function decomposeRecogidaEnPanalesYSueltos(
  totalHuevos: number,
  huevosPorPanal = HUEVOS_POR_PANAL_RECOGIDA
): { panales: number; sueltos: number; totalHuevos: number } {
  const safeFactor = Math.max(1, Math.round(huevosPorPanal || HUEVOS_POR_PANAL_RECOGIDA));
  const safeTotal = Math.max(0, Math.round(Number.isFinite(totalHuevos) ? totalHuevos : 0));
  const panales = Math.floor(safeTotal / safeFactor);
  const sueltos = safeTotal % safeFactor;
  return {
    panales,
    sueltos,
    totalHuevos: safeTotal,
  };
}

export interface ClasificacionPanalSueltosItem {
  panales: string;
  sueltos: string;
}

export type ClasificacionPanalSueltosDraft = Record<
  keyof EggWeightConfig,
  ClasificacionPanalSueltosItem
>;

export function emptyClasificacionPanalesSueltosDraft(): ClasificacionPanalSueltosDraft {
  return {
    AAAA: { panales: '0', sueltos: '0' },
    AAA: { panales: '0', sueltos: '0' },
    AA: { panales: '0', sueltos: '0' },
    A: { panales: '0', sueltos: '0' },
    B: { panales: '0', sueltos: '0' },
    C: { panales: '0', sueltos: '0' },
    Congolo: { panales: '0', sueltos: '0' },
    revolturaGrande: { panales: '0', sueltos: '0' },
    revolturaMediana: { panales: '0', sueltos: '0' },
    revolturaPequena: { panales: '0', sueltos: '0' },
    problemaColor: { panales: '0', sueltos: '0' },
    problemaCascara: { panales: '0', sueltos: '0' },
    vencido: { panales: '0', sueltos: '0' },
    roto: { panales: '0', sueltos: '0' },
  };
}

export function clasificacionRecordToPanalesSueltosDraft(
  clas: Partial<Record<keyof EggWeightConfig, number>> | null | undefined,
  huevosPorPanal = HUEVOS_POR_PANAL_RECOGIDA
): ClasificacionPanalSueltosDraft {
  const base = emptyClasificacionPanalesSueltosDraft();
  if (!clas) return base;
  for (const cat of TODAS_CATEGORIAS_HUEVO) {
    const parts = decomposeRecogidaEnPanalesYSueltos(clas[cat.key] ?? 0, huevosPorPanal);
    base[cat.key] = {
      panales: String(parts.panales),
      sueltos: String(parts.sueltos),
    };
  }
  return base;
}

export function clasificacionPanalesSueltosDraftToEggCounts(
  draft: ClasificacionPanalSueltosDraft,
  huevosPorPanal = HUEVOS_POR_PANAL_RECOGIDA
): Record<keyof EggWeightConfig, number> {
  const out = {} as Record<keyof EggWeightConfig, number>;
  for (const cat of TODAS_CATEGORIAS_HUEVO) {
    const item = draft[cat.key] ?? { panales: '0', sueltos: '0' };
    const norm = normalizeRecogidaPanalesSueltos(
      parseNonNegativeIntInput(item.panales),
      parseNonNegativeIntInput(item.sueltos),
      huevosPorPanal
    );
    out[cat.key] = norm.totalHuevos;
  }
  return out;
}

export interface ClasificacionAvanceResumen {
  totalClasificado: number;
  totalRecogido: number;
  porcentaje: number;
  excedido: boolean;
  excedenteHuevos: number;
  faltantesHuevos: number;
  faltantesPanales: number;
  faltantesSueltos: number;
  todoClasificado: boolean;
}

export function computeClasificacionAvance(
  totalClasificado: number,
  totalRecogido: number,
  huevosPorPanal = HUEVOS_POR_PANAL_RECOGIDA
): ClasificacionAvanceResumen {
  const safeClas = Math.max(0, Math.round(Number.isFinite(totalClasificado) ? totalClasificado : 0));
  const safeRec = Math.max(0, Math.round(Number.isFinite(totalRecogido) ? totalRecogido : 0));
  const excedido = safeRec > 0 && safeClas > safeRec;
  const excedenteHuevos = excedido ? safeClas - safeRec : 0;
  const faltantesHuevos = Math.max(0, safeRec - safeClas);
  const faltantesParts = decomposeRecogidaEnPanalesYSueltos(faltantesHuevos, huevosPorPanal);
  const todoClasificado = safeRec > 0 && safeClas === safeRec;
  const porcentaje =
    safeRec > 0 ? Math.min(100, Math.max(0, Math.round((safeClas / safeRec) * 100))) : 0;

  return {
    totalClasificado: safeClas,
    totalRecogido: safeRec,
    porcentaje,
    excedido,
    excedenteHuevos,
    faltantesHuevos,
    faltantesPanales: faltantesParts.panales,
    faltantesSueltos: faltantesParts.sueltos,
    todoClasificado,
  };
}

// --- PROMPT 19: Historial de cambios (90 días, inmutable y separado por rol) ---

export const HISTORIAL_RETENTION_DAYS = 90;

export const HISTORIAL_TIPO_DATO_LABELS: Record<HistorialCambioTipoDato, string> = {
  recogida: 'Recogida de huevo',
  alimento: 'Alimento y agua',
  venta: 'Venta / despacho',
  abono: 'Abono / cobro',
  gasto: 'Gasto / costo',
  lote: 'Lote',
  bodega_huevo: 'Bodega de huevo',
  bodega_concentrado: 'Bodega de concentrado',
  precio: 'Precio de huevo',
  aves_manejo: 'Aves y manejos',
};

export function getHistorialRetentionCutoffISO(hoy = todayISO()): string {
  return addDaysISO(hoy, -HISTORIAL_RETENTION_DAYS);
}

export function isHistorialCambioVigente(
  entry: Pick<HistorialCambio, 'fecha' | 'eliminadoEn'>,
  hoy = todayISO()
): boolean {
  if (entry.eliminadoEn) return false;
  const cutoff = getHistorialRetentionCutoffISO(hoy);
  return entry.fecha >= cutoff;
}

export function cleanNombrePersona(raw?: string | null): string {
  if (!raw) return '';
  return String(raw)
    .replace(/\s*\((Administrador|Operario)\)\s*$/i, '')
    .trim();
}

export function formatRegistroAutoria(
  rec: Partial<SyncMeta> | null | undefined,
  historialForRecord?: Pick<HistorialCambio, 'accion' | 'autorNombre' | 'fechaHoraISO'>[]
): string {
  if (!rec) return '';
  const logs = (historialForRecord ?? [])
    .slice()
    .sort((a, b) => a.fechaHoraISO.localeCompare(b.fechaHoraISO));
  const createLog = logs.find((l) => l.accion === 'creo');
  const lastEditLog = [...logs].reverse().find((l) => l.accion === 'edito');

  const creator =
    cleanNombrePersona(rec.creadoPor) ||
    cleanNombrePersona(createLog?.autorNombre) ||
    cleanNombrePersona(rec.autor);

  const editor =
    cleanNombrePersona(rec.editadoPor) ||
    cleanNombrePersona(lastEditLog?.autorNombre);

  const editedAt = rec.editadoEn || lastEditLog?.fechaHoraISO || null;

  if (editor && editedAt) {
    const horaTxt = formatHora12CO(editedAt);
    const baseCreator = creator || editor;
    return horaTxt
      ? `Creado por ${baseCreator} · editado por ${editor} a las ${horaTxt}`
      : `Creado por ${baseCreator} · editado por ${editor}`;
  }

  if (!creator) return '';
  const createdHora = rec.creadoEn ? formatHora12CO(rec.creadoEn) : '';
  return createdHora ? `Creado por ${creator} · ${createdHora}` : `Creado por ${creator}`;
}

export interface HistorialCambioDraft {
  tipoDato: HistorialCambioTipoDato;
  loteId: string | null;
  loteNombre: string | null;
  resumenCorto: string;
  detalleCompleto: string;
  valorAnterior: string | null;
  valorNuevo: string | null;
  contieneDinero: boolean;
}

export interface BuildHistorialContext {
  lotes?: Lote[];
  productosConcentrado?: ProductoConcentrado[];
  clientes?: ClienteHuevo[];
  ventas?: VentaHuevo[];
  categoriasGasto?: CategoriaGastoConfig[];
}

function resolveLoteShortName(loteId: unknown, lotes?: Lote[]): { id: string | null; nombre: string | null } {
  if (typeof loteId !== 'string' || !loteId) return { id: null, nombre: null };
  const found = lotes?.find((l) => l.id === loteId);
  return {
    id: loteId,
    nombre: found ? found.numeroLote || `Galpón ${found.numeroGalpon}` : null,
  };
}

function sumClasificacionHuevos(r: Record<string, unknown> | null | undefined): number {
  if (!r) return 0;
  const keys = [
    'AAAA',
    'AAA',
    'AA',
    'A',
    'B',
    'C',
    'Congolo',
    'revolturaGrande',
    'revolturaMediana',
    'revolturaPequena',
    'problemaColor',
    'problemaCascara',
    'vencido',
    'roto',
  ];
  return keys.reduce((acc, k) => acc + Math.max(0, Math.round(Number(r[k] ?? 0))), 0);
}

export function buildHistorialCambioDraft(params: {
  tabla: SyncTableName;
  accion: HistorialCambioAccion;
  record: Record<string, unknown>;
  prevRecord?: Record<string, unknown> | null;
  context?: BuildHistorialContext;
}): HistorialCambioDraft | null {
  const { tabla, accion, record, prevRecord, context } = params;
  if (record.esEjemplo || prevRecord?.esEjemplo) return null;

  const loteInfo = resolveLoteShortName(record.loteId ?? prevRecord?.loteId, context?.lotes);
  const loteTag = loteInfo.nombre || 'Lote';

  if (tabla === 'recogidasHuevo') {
    const oldCant = Math.max(0, Math.round(Number(prevRecord?.cantidad ?? 0)));
    const newCant = Math.max(0, Math.round(Number(record.cantidad ?? 0)));
    const fechaTxt = formatDateCO(String(record.fecha ?? prevRecord?.fecha ?? ''));

    if (accion === 'creo') {
      return {
        tipoDato: 'recogida',
        loteId: loteInfo.id,
        loteNombre: loteInfo.nombre,
        resumenCorto: `Recogida ${loteTag}: ${formatInteger(newCant)} huevos (${fechaTxt})`,
        detalleCompleto: `Se anotó recogida en ${loteTag} para el ${fechaTxt} a las ${record.hora || '-'} por ${formatInteger(newCant)} huevos (${formatPanalesYHuevos(newCant, 30, 'panales', false)}).`,
        valorAnterior: null,
        valorNuevo: `${formatInteger(newCant)} huevos`,
        contieneDinero: false,
      };
    }

    if (accion === 'edito') {
      const changedCant = oldCant !== newCant;
      const changedMeta =
        prevRecord?.fecha !== record.fecha ||
        prevRecord?.hora !== record.hora ||
        prevRecord?.observaciones !== record.observaciones ||
        Boolean(prevRecord?.verificadoConfirmado) !== Boolean(record.verificadoConfirmado);
      if (!changedCant && !changedMeta) return null;

      if (changedCant) {
        return {
          tipoDato: 'recogida',
          loteId: loteInfo.id,
          loteNombre: loteInfo.nombre,
          resumenCorto: `Recogida ${loteTag}: ${formatInteger(oldCant)} huevos pasó a ${formatInteger(newCant)}`,
          detalleCompleto: `En ${loteTag} (${fechaTxt}), la recogida cambió de ${formatInteger(oldCant)} huevos (${formatPanalesYHuevos(oldCant, 30, 'panales', false)}) a ${formatInteger(newCant)} huevos (${formatPanalesYHuevos(newCant, 30, 'panales', false)}).`,
          valorAnterior: `${formatInteger(oldCant)} huevos`,
          valorNuevo: `${formatInteger(newCant)} huevos`,
          contieneDinero: false,
        };
      }
      if (!prevRecord?.verificadoConfirmado && record.verificadoConfirmado) {
        return {
          tipoDato: 'recogida',
          loteId: loteInfo.id,
          loteNombre: loteInfo.nombre,
          resumenCorto: `Recogida ${loteTag}: conteo confirmado (${formatInteger(newCant)} huevos)`,
          detalleCompleto: `Se confirmó el conteo de ${formatInteger(newCant)} huevos en ${loteTag} (${fechaTxt}). Nota: ${record.verificadoNota || 'Sin nota'}.`,
          valorAnterior: 'Por verificar',
          valorNuevo: `Confirmado (${formatInteger(newCant)} huevos)`,
          contieneDinero: false,
        };
      }
      return {
        tipoDato: 'recogida',
        loteId: loteInfo.id,
        loteNombre: loteInfo.nombre,
        resumenCorto: `Recogida ${loteTag}: editada (${formatInteger(newCant)} huevos, ${fechaTxt})`,
        detalleCompleto: `Se actualizaron datos de la recogida de ${loteTag} (${fechaTxt}): ${formatInteger(newCant)} huevos.`,
        valorAnterior: `${formatDateCO(String(prevRecord?.fecha ?? ''))} ${prevRecord?.hora ?? ''}`.trim(),
        valorNuevo: `${fechaTxt} ${record.hora ?? ''}`.trim(),
        contieneDinero: false,
      };
    }

    return {
      tipoDato: 'recogida',
      loteId: loteInfo.id,
      loteNombre: loteInfo.nombre,
      resumenCorto: `Recogida ${loteTag}: eliminada (${formatInteger(newCant)} huevos, ${fechaTxt})`,
      detalleCompleto: `Se eliminó la recogida de ${loteTag} del ${fechaTxt} (${formatInteger(newCant)} huevos).`,
      valorAnterior: `${formatInteger(newCant)} huevos`,
      valorNuevo: 'Eliminado',
      contieneDinero: false,
    };
  }

  if (tabla === 'registrosAlimentoDia') {
    const fmtAlim = (r: Record<string, unknown> | null | undefined) => {
      if (!r) return '-';
      const unit = r.consumoModo === 'kg' ? 'kg' : 'bultos';
      return `${formatNumber(Number(r.consumoCantidad ?? 0), 1)} ${unit} · ${formatNumber(Number(r.litrosAgua ?? 0), 0)} L agua`;
    };
    const fechaTxt = formatDateCO(String(record.fecha ?? prevRecord?.fecha ?? ''));
    const nuevoTxt = fmtAlim(record);
    const prevTxt = fmtAlim(prevRecord);

    if (accion === 'creo') {
      return {
        tipoDato: 'alimento',
        loteId: loteInfo.id,
        loteNombre: loteInfo.nombre,
        resumenCorto: `Alimento ${loteTag}: ${nuevoTxt} (${fechaTxt})`,
        detalleCompleto: `Se registró alimento y agua en ${loteTag} el ${fechaTxt}: ${nuevoTxt}.`,
        valorAnterior: null,
        valorNuevo: nuevoTxt,
        contieneDinero: false,
      };
    }
    if (accion === 'edito') {
      return {
        tipoDato: 'alimento',
        loteId: loteInfo.id,
        loteNombre: loteInfo.nombre,
        resumenCorto: `Alimento ${loteTag}: ${prevTxt} pasó a ${nuevoTxt}`,
        detalleCompleto: `En ${loteTag} (${fechaTxt}), el consumo cambió de ${prevTxt} a ${nuevoTxt}.`,
        valorAnterior: prevTxt,
        valorNuevo: nuevoTxt,
        contieneDinero: false,
      };
    }
    return {
      tipoDato: 'alimento',
      loteId: loteInfo.id,
      loteNombre: loteInfo.nombre,
      resumenCorto: `Alimento ${loteTag}: eliminado (${nuevoTxt}, ${fechaTxt})`,
      detalleCompleto: `Se eliminó el registro de alimento y agua de ${loteTag} del ${fechaTxt} (${nuevoTxt}).`,
      valorAnterior: nuevoTxt,
      valorNuevo: 'Eliminado',
      contieneDinero: false,
    };
  }

  if (tabla === 'ventasHuevo') {
    const fact = record.numeroFactura ? `Factura N° ${record.numeroFactura}` : 'Venta';
    const cli = String(record.clienteNombre || 'Cliente');
    const newHuevos = Math.round(Number(record.totalHuevos ?? 0));
    const oldHuevos = Math.round(Number(prevRecord?.totalHuevos ?? 0));
    const newTotalCOP = Number(record.totalCobrarCOP ?? 0);
    const oldTotalCOP = Number(prevRecord?.totalCobrarCOP ?? 0);
    const hasMoney =
      !record.valorPendiente ||
      newTotalCOP > 0 ||
      oldTotalCOP > 0 ||
      Number(record.subtotalVentaCOP ?? 0) > 0;
    const moneyNewStr = hasMoney ? ` · ${formatCOP(newTotalCOP)}` : '';
    const moneyOldStr = hasMoney ? ` · ${formatCOP(oldTotalCOP)}` : '';

    if (accion === 'creo') {
      return {
        tipoDato: 'venta',
        loteId: loteInfo.id,
        loteNombre: loteInfo.nombre,
        resumenCorto: `${fact} (${cli}): ${formatInteger(newHuevos)} huevos${moneyNewStr}`,
        detalleCompleto: `Se creó ${fact} para ${cli} (${formatDateCO(String(record.fecha ?? ''))}) con ${formatInteger(newHuevos)} huevos${moneyNewStr}.`,
        valorAnterior: null,
        valorNuevo: `${formatInteger(newHuevos)} huevos${moneyNewStr}`,
        contieneDinero: hasMoney,
      };
    }

    if (accion === 'edito') {
      if (prevRecord?.estado !== 'anulada' && record.estado === 'anulada') {
        return {
          tipoDato: 'venta',
          loteId: loteInfo.id,
          loteNombre: loteInfo.nombre,
          resumenCorto: `${fact} (${cli}) anulada`,
          detalleCompleto: `Se anuló ${fact} de ${cli} (${formatInteger(newHuevos)} huevos${moneyNewStr}). Motivo: ${record.motivoAnulacion || 'Sin motivo'}.`,
          valorAnterior: String(prevRecord?.estado ?? 'pendiente'),
          valorNuevo: 'anulada',
          contieneDinero: hasMoney,
        };
      }
      if (prevRecord?.estado === 'anulada' && record.estado !== 'anulada') {
        return {
          tipoDato: 'venta',
          loteId: loteInfo.id,
          loteNombre: loteInfo.nombre,
          resumenCorto: `${fact} (${cli}) reabierta`,
          detalleCompleto: `Se reabrió ${fact} de ${cli}. Motivo: ${record.motivoReapertura || 'Sin motivo'}.`,
          valorAnterior: 'anulada',
          valorNuevo: String(record.estado ?? 'pendiente'),
          contieneDinero: hasMoney,
        };
      }
      if (prevRecord?.valorPendiente && !record.valorPendiente) {
        return {
          tipoDato: 'venta',
          loteId: loteInfo.id,
          loteNombre: loteInfo.nombre,
          resumenCorto: `${fact} (${cli}): valor completado (${formatCOP(newTotalCOP)})`,
          detalleCompleto: `Se completaron los valores de ${fact} para ${cli}: ${formatInteger(newHuevos)} huevos por ${formatCOP(newTotalCOP)}.`,
          valorAnterior: 'Valor pendiente',
          valorNuevo: formatCOP(newTotalCOP),
          contieneDinero: true,
        };
      }
      if (prevRecord?.estado !== 'pagada_cerrada' && record.estado === 'pagada_cerrada') {
        return {
          tipoDato: 'venta',
          loteId: loteInfo.id,
          loteNombre: loteInfo.nombre,
          resumenCorto: `${fact} (${cli}): pagada y cerrada${moneyNewStr}`,
          detalleCompleto: `${fact} de ${cli} pasó a pagada y cerrada (${formatCOP(newTotalCOP)}).`,
          valorAnterior: String(prevRecord?.estado ?? 'pendiente'),
          valorNuevo: 'pagada_cerrada',
          contieneDinero: true,
        };
      }
      if (
        oldHuevos === newHuevos &&
        oldTotalCOP === newTotalCOP &&
        prevRecord?.estado === record.estado &&
        prevRecord?.notas === record.notas
      ) {
        return null;
      }
      return {
        tipoDato: 'venta',
        loteId: loteInfo.id,
        loteNombre: loteInfo.nombre,
        resumenCorto: `${fact} (${cli}): ${formatInteger(oldHuevos)} huevos${moneyOldStr} pasó a ${formatInteger(newHuevos)} huevos${moneyNewStr}`,
        detalleCompleto: `Se editó ${fact} de ${cli}: pasó de ${formatInteger(oldHuevos)} huevos${moneyOldStr} a ${formatInteger(newHuevos)} huevos${moneyNewStr}.`,
        valorAnterior: `${formatInteger(oldHuevos)} huevos${moneyOldStr}`,
        valorNuevo: `${formatInteger(newHuevos)} huevos${moneyNewStr}`,
        contieneDinero: hasMoney,
      };
    }

    return {
      tipoDato: 'venta',
      loteId: loteInfo.id,
      loteNombre: loteInfo.nombre,
      resumenCorto: `${fact} (${cli}) eliminada`,
      detalleCompleto: `Se eliminó ${fact} de ${cli} (${formatInteger(newHuevos)} huevos${moneyNewStr}).`,
      valorAnterior: `${formatInteger(newHuevos)} huevos${moneyNewStr}`,
      valorNuevo: 'Eliminada',
      contieneDinero: hasMoney,
    };
  }

  if (tabla === 'cobrosAbono') {
    const recibo = record.numeroRecibo ? `Recibo N° ${record.numeroRecibo}` : 'Abono';
    const montoNew = Number(record.montoCOP ?? 0);
    const montoOld = Number(prevRecord?.montoCOP ?? 0);
    const ventaRef = context?.ventas?.find((v) => v.id === record.ventaId);
    const factRef = ventaRef?.numeroFactura ? ` · Factura ${ventaRef.numeroFactura}` : '';

    if (accion === 'creo') {
      return {
        tipoDato: 'abono',
        loteId: loteInfo.id,
        loteNombre: loteInfo.nombre,
        resumenCorto: `${recibo}: ${formatCOP(montoNew)} (${record.formaPago || 'efectivo'})${factRef}`,
        detalleCompleto: `Se registró abono ${recibo} por ${formatCOP(montoNew)} en ${record.formaPago || 'efectivo'}${factRef} el ${formatDateCO(String(record.fecha ?? ''))}.`,
        valorAnterior: null,
        valorNuevo: formatCOP(montoNew),
        contieneDinero: true,
      };
    }
    if (accion === 'edito') {
      return {
        tipoDato: 'abono',
        loteId: loteInfo.id,
        loteNombre: loteInfo.nombre,
        resumenCorto: `${recibo}: ${formatCOP(montoOld)} pasó a ${formatCOP(montoNew)}`,
        detalleCompleto: `Se editó abono ${recibo}${factRef} de ${formatCOP(montoOld)} a ${formatCOP(montoNew)}.`,
        valorAnterior: formatCOP(montoOld),
        valorNuevo: formatCOP(montoNew),
        contieneDinero: true,
      };
    }
    return {
      tipoDato: 'abono',
      loteId: loteInfo.id,
      loteNombre: loteInfo.nombre,
      resumenCorto: `${recibo} eliminado (${formatCOP(montoNew)})${factRef}`,
      detalleCompleto: `Se eliminó el abono ${recibo}${factRef} por ${formatCOP(montoNew)}.`,
      valorAnterior: formatCOP(montoNew),
      valorNuevo: 'Eliminado',
      contieneDinero: true,
    };
  }

  if (
    tabla === 'gastosGenerales' ||
    tabla === 'gastosRecurrentes' ||
    tabla === 'costosLevante' ||
    tabla === 'costosProduccion' ||
    tabla === 'ventasSemanales'
  ) {
    if (tabla === 'gastosGenerales') {
      const cat = context?.categoriasGasto?.find((c) => c.id === record.categoriaId);
      const desc =
        String(record.nombrePersonalizado || record.descripcion || cat?.nombre || 'Gasto general').trim();
      const valNew = Number(record.valorCOP ?? 0);
      const valOld = Number(prevRecord?.valorCOP ?? 0);

      if (accion === 'creo') {
        return {
          tipoDato: 'gasto',
          loteId: null,
          loteNombre: null,
          resumenCorto: `Gasto ${desc}: ${formatCOP(valNew)}`,
          detalleCompleto: `Se registró gasto "${desc}" el ${formatDateCO(String(record.fecha ?? ''))} por ${formatCOP(valNew)} (${record.formaPago || 'efectivo'}).`,
          valorAnterior: null,
          valorNuevo: formatCOP(valNew),
          contieneDinero: true,
        };
      }
      if (accion === 'edito') {
        if (!prevRecord?.revisadoPorAdmin && record.revisadoPorAdmin && valOld === valNew) {
          return {
            tipoDato: 'gasto',
            loteId: null,
            loteNombre: null,
            resumenCorto: `Gasto ${desc}: aprobado (${formatCOP(valNew)})`,
            detalleCompleto: `Se aprobó el gasto "${desc}" por ${formatCOP(valNew)}.`,
            valorAnterior: 'Pendiente revisión',
            valorNuevo: `Aprobado (${formatCOP(valNew)})`,
            contieneDinero: true,
          };
        }
        return {
          tipoDato: 'gasto',
          loteId: null,
          loteNombre: null,
          resumenCorto: `Gasto ${desc}: ${formatCOP(valOld)} pasó a ${formatCOP(valNew)}`,
          detalleCompleto: `El gasto "${desc}" cambió de ${formatCOP(valOld)} a ${formatCOP(valNew)}.`,
          valorAnterior: formatCOP(valOld),
          valorNuevo: formatCOP(valNew),
          contieneDinero: true,
        };
      }
      return {
        tipoDato: 'gasto',
        loteId: null,
        loteNombre: null,
        resumenCorto: `Gasto ${desc} eliminado (${formatCOP(valNew)})`,
        detalleCompleto: `Se eliminó el gasto "${desc}" por ${formatCOP(valNew)}.`,
        valorAnterior: formatCOP(valNew),
        valorNuevo: 'Eliminado',
        contieneDinero: true,
      };
    }

    if (tabla === 'gastosRecurrentes') {
      const desc = String(record.nombrePersonalizado || record.descripcion || 'Gasto fijo').trim();
      const valNew = Number(record.valorCOP ?? 0);
      const valOld = Number(prevRecord?.valorCOP ?? 0);
      return {
        tipoDato: 'gasto',
        loteId: null,
        loteNombre: null,
        resumenCorto:
          accion === 'creo'
            ? `Gasto fijo ${desc}: ${formatCOP(valNew)}`
            : accion === 'edito'
            ? `Gasto fijo ${desc}: ${formatCOP(valOld)} pasó a ${formatCOP(valNew)}`
            : `Gasto fijo ${desc} eliminado`,
        detalleCompleto: `Movimiento en gasto recurrente "${desc}" (${formatCOP(valNew)}, frecuencia ${record.frecuencia || '-'}).`,
        valorAnterior: accion === 'creo' ? null : formatCOP(valOld || valNew),
        valorNuevo: accion === 'elimino' ? 'Eliminado' : formatCOP(valNew),
        contieneDinero: true,
      };
    }

    const sem = Number(record.semana ?? prevRecord?.semana ?? 0);
    const labelBase =
      tabla === 'costosLevante'
        ? 'Costos levante'
        : tabla === 'costosProduccion'
        ? 'Costos producción'
        : 'Ventas semanales';
    return {
      tipoDato: 'gasto',
      loteId: loteInfo.id,
      loteNombre: loteInfo.nombre,
      resumenCorto: `${labelBase} ${loteTag} Sem. ${sem}: ${accion === 'creo' ? 'creado' : accion === 'edito' ? 'actualizado' : 'eliminado'}`,
      detalleCompleto: `Cambio en ${labelBase.toLowerCase()} de ${loteTag}, semana ${sem}.`,
      valorAnterior: accion === 'creo' ? null : 'Registro previo',
      valorNuevo: accion === 'elimino' ? 'Eliminado' : `Semana ${sem}`,
      contieneDinero: true,
    };
  }

  if (tabla === 'lotes') {
    const num = String(record.numeroLote || prevRecord?.numeroLote || 'Lote');
    const galpon = String(record.numeroGalpon || prevRecord?.numeroGalpon || '-');
    const avesNew = Number(record.avesEncasetadasManual || record.pollitasRecibidas || 0);
    const avesOld = Number(prevRecord?.avesEncasetadasManual || prevRecord?.pollitasRecibidas || 0);

    if (accion === 'creo') {
      return {
        tipoDato: 'lote',
        loteId: String(record.id ?? ''),
        loteNombre: num,
        resumenCorto: `Lote ${num} (Galpón ${galpon}): ${formatInteger(avesNew)} aves`,
        detalleCompleto: `Se creó el lote ${num} en Galpón ${galpon} con ${formatInteger(avesNew)} aves (${record.lineaGenetica || ''}).`,
        valorAnterior: null,
        valorNuevo: `${formatInteger(avesNew)} aves`,
        contieneDinero: false,
      };
    }
    if (accion === 'edito') {
      const diffs: string[] = [];
      if (avesOld !== avesNew) diffs.push(`aves ${formatInteger(avesOld)} → ${formatInteger(avesNew)}`);
      if (prevRecord?.numeroGalpon !== record.numeroGalpon) {
        diffs.push(`galpón ${prevRecord?.numeroGalpon ?? '-'} → ${galpon}`);
      }
      if (prevRecord?.numeroLote !== record.numeroLote) {
        diffs.push(`nombre ${prevRecord?.numeroLote ?? '-'} → ${num}`);
      }
      if (JSON.stringify(prevRecord?.pesosHuevoConfig) !== JSON.stringify(record.pesosHuevoConfig)) {
        diffs.push('pesos promedio de huevo actualizados');
      }
      const diffTxt = diffs.length > 0 ? diffs.join(', ') : 'ficha técnica actualizada';
      return {
        tipoDato: 'lote',
        loteId: String(record.id ?? ''),
        loteNombre: num,
        resumenCorto: `Lote ${num}: ${diffTxt}`,
        detalleCompleto: `Se editó el lote ${num}: ${diffTxt}.`,
        valorAnterior: `${formatInteger(avesOld)} aves · Galpón ${prevRecord?.numeroGalpon ?? '-'}`,
        valorNuevo: `${formatInteger(avesNew)} aves · Galpón ${galpon}`,
        contieneDinero: false,
      };
    }
    return {
      tipoDato: 'lote',
      loteId: String(record.id ?? ''),
      loteNombre: num,
      resumenCorto: `Lote ${num} eliminado`,
      detalleCompleto: `Se eliminó el lote ${num} (Galpón ${galpon}).`,
      valorAnterior: `${num} (${formatInteger(avesNew)} aves)`,
      valorNuevo: 'Eliminado',
      contieneDinero: false,
    };
  }

  if (
    tabla === 'clasificacionesHuevo' ||
    tabla === 'otrasSalidasHuevo' ||
    tabla === 'ajustesBodega' ||
    tabla === 'pedidosHuevo' ||
    tabla === 'salidasHuevo' ||
    tabla === 'cierresDia' ||
    tabla === 'cierresRecogida'
  ) {
    const fechaTxt = formatDateCO(String(record.fecha ?? record.fechaEntrega ?? prevRecord?.fecha ?? ''));
    if (tabla === 'clasificacionesHuevo') {
      const totalNew = sumClasificacionHuevos(record);
      const totalOld = sumClasificacionHuevos(prevRecord);
      return {
        tipoDato: 'bodega_huevo',
        loteId: loteInfo.id,
        loteNombre: loteInfo.nombre,
        resumenCorto:
          accion === 'creo'
            ? `Clasificación ${loteTag}: ${formatInteger(totalNew)} huevos (${fechaTxt})`
            : accion === 'edito'
            ? `Clasificación ${loteTag}: ${formatInteger(totalOld)} huevos pasó a ${formatInteger(totalNew)}`
            : `Clasificación ${loteTag} eliminada (${formatInteger(totalNew)} huevos)`,
        detalleCompleto: `Clasificación de huevo en ${loteTag} (${fechaTxt}): ${formatInteger(totalNew)} huevos.`,
        valorAnterior: accion === 'creo' ? null : `${formatInteger(totalOld || totalNew)} huevos`,
        valorNuevo: accion === 'elimino' ? 'Eliminada' : `${formatInteger(totalNew)} huevos`,
        contieneDinero: false,
      };
    }
    if (tabla === 'otrasSalidasHuevo') {
      const huevNew = Math.round(Number(record.cantidadHuevos ?? 0));
      const huevOld = Math.round(Number(prevRecord?.cantidadHuevos ?? 0));
      return {
        tipoDato: 'bodega_huevo',
        loteId: loteInfo.id,
        loteNombre: loteInfo.nombre,
        resumenCorto:
          accion === 'creo'
            ? `Salida bodega (${record.calidad}): ${formatInteger(huevNew)} huevos (${record.motivo || 'salida'})`
            : accion === 'edito'
            ? `Salida bodega (${record.calidad}): ${formatInteger(huevOld)} huevos pasó a ${formatInteger(huevNew)}`
            : `Salida bodega (${record.calidad}) eliminada (${formatInteger(huevNew)} huevos)`,
        detalleCompleto: `Salida de bodega de huevo calidad ${record.calidad} el ${fechaTxt}: ${formatInteger(huevNew)} huevos (${record.motivo || ''}).`,
        valorAnterior: accion === 'creo' ? null : `${formatInteger(huevOld || huevNew)} huevos`,
        valorNuevo: accion === 'elimino' ? 'Eliminada' : `${formatInteger(huevNew)} huevos`,
        contieneDinero: false,
      };
    }
    if (tabla === 'ajustesBodega') {
      const fis = Math.round(Number(record.conteoFisicoHuevos ?? 0));
      const sis = Math.round(Number(record.saldoSistemaHuevos ?? 0));
      return {
        tipoDato: 'bodega_huevo',
        loteId: null,
        loteNombre: null,
        resumenCorto:
          accion === 'elimino'
            ? `Ajuste bodega ${record.calidad} eliminado`
            : `Ajuste bodega ${record.calidad}: sistema ${formatInteger(sis)} pasó a ${formatInteger(fis)} huevos`,
        detalleCompleto: `Ajuste físico en bodega calidad ${record.calidad} (${fechaTxt}): sistema ${formatInteger(sis)} huevos, conteo físico ${formatInteger(fis)} huevos.`,
        valorAnterior: `${formatInteger(sis)} huevos`,
        valorNuevo: accion === 'elimino' ? 'Eliminado' : `${formatInteger(fis)} huevos`,
        contieneDinero: false,
      };
    }
    if (tabla === 'pedidosHuevo') {
      const tot = Math.round(Number(record.totalHuevos ?? 0));
      const prevEst = String(prevRecord?.estado ?? '');
      const newEst = String(record.estado ?? 'pendiente');
      return {
        tipoDato: 'bodega_huevo',
        loteId: null,
        loteNombre: null,
        resumenCorto:
          accion === 'creo'
            ? `Pedido ${record.clienteNombre}: ${formatInteger(tot)} huevos`
            : accion === 'edito' && prevEst !== newEst
            ? `Pedido ${record.clienteNombre}: ${prevEst} pasó a ${newEst}`
            : accion === 'elimino'
            ? `Pedido ${record.clienteNombre} eliminado`
            : `Pedido ${record.clienteNombre}: ${formatInteger(tot)} huevos actualizado`,
        detalleCompleto: `Pedido de ${record.clienteNombre} para ${fechaTxt}: ${formatInteger(tot)} huevos (estado: ${newEst}).`,
        valorAnterior: accion === 'creo' ? null : prevEst || `${formatInteger(tot)} huevos`,
        valorNuevo: accion === 'elimino' ? 'Eliminado' : `${newEst} · ${formatInteger(tot)} huevos`,
        contieneDinero: false,
      };
    }
    if (tabla === 'cierresDia') {
      const saldo = Math.round(Number(record.saldoFinalHuevos ?? 0));
      return {
        tipoDato: 'bodega_huevo',
        loteId: null,
        loteNombre: null,
        resumenCorto: `Cierre de bodega (${fechaTxt}): saldo ${formatInteger(saldo)} huevos`,
        detalleCompleto: `Cierre diario de bodega del ${fechaTxt} con saldo físico final de ${formatInteger(saldo)} huevos.`,
        valorAnterior: accion === 'edito' ? `${formatInteger(Number(prevRecord?.saldoFinalHuevos ?? 0))} huevos` : null,
        valorNuevo: `${formatInteger(saldo)} huevos`,
        contieneDinero: false,
      };
    }
    if (tabla === 'cierresRecogida') {
      return {
        tipoDato: 'bodega_huevo',
        loteId: loteInfo.id,
        loteNombre: loteInfo.nombre,
        resumenCorto: `Cierre recogidas ${loteTag} (${fechaTxt})`,
        detalleCompleto: `Se cerró el conteo de recogidas de ${loteTag} para el ${fechaTxt}.`,
        valorAnterior: null,
        valorNuevo: 'Cerrado',
        contieneDinero: false,
      };
    }
  }

  if (tabla === 'movimientosConcentrado' || tabla === 'productosConcentrado') {
    if (tabla === 'productosConcentrado') {
      const nombre = String(record.nombre || prevRecord?.nombre || 'Concentrado');
      return {
        tipoDato: 'bodega_concentrado',
        loteId: null,
        loteNombre: null,
        resumenCorto:
          accion === 'creo'
            ? `Producto concentrado creado: ${nombre}`
            : accion === 'edito'
            ? `Producto concentrado editado: ${nombre}`
            : `Producto concentrado eliminado: ${nombre}`,
        detalleCompleto: `Catálogo de concentrado "${nombre}" (${record.kgPorBulto ?? 40} kg/bulto).`,
        valorAnterior: accion === 'creo' ? null : String(prevRecord?.nombre ?? nombre),
        valorNuevo: accion === 'elimino' ? 'Eliminado' : nombre,
        contieneDinero: false,
      };
    }

    const prod = context?.productosConcentrado?.find((p) => p.id === record.productoId);
    const prodNombre = prod?.nombre || 'Concentrado';
    const bNew = Number(record.cantidadBultos ?? 0);
    const bOld = Number(prevRecord?.cantidadBultos ?? 0);
    const tipoMov =
      record.tipo === 'entrada'
        ? 'Entrada'
        : record.tipo === 'otra_salida'
        ? 'Salida'
        : 'Ajuste';
    const newTotalCOP = Number(record.totalCOP ?? 0);
    const oldTotalCOP = Number(prevRecord?.totalCOP ?? 0);
    const hasMoney =
      newTotalCOP > 0 ||
      oldTotalCOP > 0 ||
      Number(record.precioPorBultoCOP ?? 0) > 0 ||
      Number(prevRecord?.precioPorBultoCOP ?? 0) > 0 ||
      Number(record.valorVentaCOP ?? 0) > 0 ||
      Number(prevRecord?.valorVentaCOP ?? 0) > 0;
    const moneyNewStr = hasMoney && newTotalCOP > 0 ? ` · ${formatCOP(newTotalCOP)}` : '';
    const moneyOldStr = hasMoney && oldTotalCOP > 0 ? ` · ${formatCOP(oldTotalCOP)}` : '';

    return {
      tipoDato: 'bodega_concentrado',
      loteId: null,
      loteNombre: null,
      resumenCorto:
        accion === 'creo'
          ? `${tipoMov} concentrado ${prodNombre}: ${formatNumber(bNew, 1)} bultos${moneyNewStr}`
          : accion === 'edito'
          ? `${tipoMov} ${prodNombre}: ${formatNumber(bOld, 1)} bultos${moneyOldStr} pasó a ${formatNumber(bNew, 1)} bultos${moneyNewStr}`
          : `${tipoMov} concentrado ${prodNombre} eliminado (${formatNumber(bNew, 1)} bultos)`,
      detalleCompleto: `${tipoMov} en bodega de concentrado (${prodNombre}, ${formatDateCO(String(record.fecha ?? ''))}): ${formatNumber(bNew, 1)} bultos (${formatNumber(Number(record.cantidadKg ?? 0), 1)} kg)${moneyNewStr}.`,
      valorAnterior: accion === 'creo' ? null : `${formatNumber(bOld || bNew, 1)} bultos${moneyOldStr}`,
      valorNuevo: accion === 'elimino' ? 'Eliminado' : `${formatNumber(bNew, 1)} bultos${moneyNewStr}`,
      contieneDinero: hasMoney,
    };
  }

  if (tabla === 'preciosCalidad') {
    const cal = String(record.calidad || prevRecord?.calidad || '');
    const pNew = Number(record.precioPorHuevoCOP ?? 0);
    const pOld = Number(prevRecord?.precioPorHuevoCOP ?? 0);
    if (accion === 'edito' && pNew === pOld && prevRecord?.notas === record.notas) return null;

    return {
      tipoDato: 'precio',
      loteId: null,
      loteNombre: null,
      resumenCorto:
        accion === 'creo'
          ? `Precio ${cal}: ${formatCOP(pNew)}/huevo`
          : accion === 'edito'
          ? `Precio ${cal}: ${formatCOP(pOld)}/huevo pasó a ${formatCOP(pNew)}/huevo`
          : `Precio ${cal} eliminado`,
      detalleCompleto: `Precio de calidad ${cal}: ${formatCOP(pNew)} por huevo (${formatCOP(Number(record.precioBandejaCOP ?? pNew * 30))} por panal).`,
      valorAnterior: accion === 'creo' ? null : `${formatCOP(pOld || pNew)}/huevo`,
      valorNuevo: accion === 'elimino' ? 'Eliminado' : `${formatCOP(pNew)}/huevo`,
      contieneDinero: true,
    };
  }

  if (tabla === 'clientesHuevo') {
    const oldPrices = JSON.stringify(prevRecord?.preciosEspeciales ?? null);
    const newPrices = JSON.stringify(record.preciosEspeciales ?? null);
    if (accion === 'edito' && oldPrices !== newPrices) {
      return {
        tipoDato: 'precio',
        loteId: null,
        loteNombre: null,
        resumenCorto: `Precio especial cliente ${record.nombre || 'Cliente'} actualizado`,
        detalleCompleto: `Se actualizaron los precios especiales de huevo para ${record.nombre || 'cliente'}.`,
        valorAnterior: 'Precios anteriores',
        valorNuevo: 'Precios especiales actualizados',
        contieneDinero: true,
      };
    }
    return null;
  }

  if (
    tabla === 'registrosLevante' ||
    tabla === 'registrosProduccion' ||
    tabla === 'manejosSanitarios' ||
    tabla === 'movimientosInventario'
  ) {
    const fechaTxt = formatDateCO(String(record.fecha ?? record.fechaEjecutada ?? ''));
    const hasMoney =
      Number(record.costoLote ?? 0) > 0 ||
      Number(record.valorVentaSacosCOP ?? 0) > 0 ||
      Number(record.descartePrecioPromedio ?? 0) > 0 ||
      Number(record.valorPorBulto ?? 0) > 0;
    const descBase =
      tabla === 'manejosSanitarios'
        ? `Manejo sanitario (${record.descripcion || 'actividad'})`
        : tabla === 'movimientosInventario'
        ? `Inventario (${record.categoria || ''} · ${formatNumber(Number(record.cantidad ?? 0), 1)})`
        : tabla === 'registrosLevante'
        ? `Aves levante ${loteTag}`
        : `Aves producción ${loteTag}`;
    return {
      tipoDato: 'aves_manejo',
      loteId: loteInfo.id,
      loteNombre: loteInfo.nombre,
      resumenCorto: `${descBase}: ${accion === 'creo' ? 'creado' : accion === 'edito' ? 'editado' : 'eliminado'} (${fechaTxt})`,
      detalleCompleto: `${descBase} el ${fechaTxt} (${accion === 'creo' ? 'creación' : accion === 'edito' ? 'edición' : 'eliminación'}).`,
      valorAnterior: accion === 'creo' ? null : 'Registro previo',
      valorNuevo: accion === 'elimino' ? 'Eliminado' : fechaTxt,
      contieneDinero: hasMoney,
    };
  }

  return null;
}

export interface FilterHistorialOptions {
  entries: HistorialCambio[];
  rol: RolUsuario;
  actorUid?: string | null;
  actorNombre?: string | null;
  hoy?: string;
  filtroPersona?: string;
  filtroTipoDato?: HistorialCambioTipoDato | 'todos';
  filtroFecha?: string;
}

export function filterHistorialCambiosForRole(options: FilterHistorialOptions): HistorialCambio[] {
  const {
    entries,
    rol,
    actorUid,
    actorNombre,
    hoy = todayISO(),
    filtroPersona = 'todos',
    filtroTipoDato = 'todos',
    filtroFecha = '',
  } = options;

  const isAdmin = rol === 'Administrador';
  const cleanActor = cleanNombrePersona(actorNombre).toLowerCase();

  return entries
    .filter((entry) => {
      if (!isHistorialCambioVigente(entry, hoy)) return false;

      if (!isAdmin) {
        // Regla estricta Operario: solo sus propios cambios del día y NUNCA montos de dinero
        if (entry.contieneDinero) return false;
        if (entry.fecha !== hoy) return false;
        if (actorUid && entry.autorUid) {
          if (entry.autorUid !== actorUid) return false;
        } else {
          if (entry.autorRol !== 'Operario') return false;
          if (!cleanActor || cleanNombrePersona(entry.autorNombre).toLowerCase() !== cleanActor) {
            return false;
          }
        }
      } else {
        if (filtroPersona && filtroPersona !== 'todos') {
          if (cleanNombrePersona(entry.autorNombre).toLowerCase() !== cleanNombrePersona(filtroPersona).toLowerCase()) {
            return false;
          }
        }
        if (filtroFecha && entry.fecha !== filtroFecha) {
          return false;
        }
      }

      if (filtroTipoDato && filtroTipoDato !== 'todos' && entry.tipoDato !== filtroTipoDato) {
        return false;
      }

      return true;
    })
    .sort((a, b) => {
      const cmpTime = (b.fechaHoraISO || '').localeCompare(a.fechaHoraISO || '');
      if (cmpTime !== 0) return cmpTime;
      return (b.actualizadoEn || '').localeCompare(a.actualizadoEn || '');
    });
}

