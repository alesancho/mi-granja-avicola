// Modelos de datos de Ecohuevos (módulos productivos, contables y sincronización en la nube)

export const LINEAS_GENETICAS = [
  'Babcock Brown',
  'Bovans Black',
  'Bovans Brown',
  'Bovans White',
  'H&N Brown',
  'Hy Line Brown',
  'Hy Line W-36',
  'Hy Line W-80',
  'Isa Brown',
  'Lohmann Brown',
  'Lohmann LSL',
  'Novogen',
  'Shaver Brown',
] as const;

export type LineaGenetica = (typeof LINEAS_GENETICAS)[number];

export type RangoAltitud = '0-1.000' | '1.001-1.400' | '>1.400';
export type ClimaLabel = 'Cálido' | 'Templado' | 'Frío';
export type PresentacionAlimento = 'bulto_40' | 'bulto_50' | 'kilos';
export type ConsumoModo = 'bultos' | 'kg';

// Metadatos obligatorios de sincronización y borrado lógico/controlado en cada registro
export interface SyncMeta {
  id: string; // UUID v4
  granjaId: string; // Código de granja (8 caracteres)
  dispositivoId: string; // ID del teléfono que creó/modificó el registro
  creadoEn: string; // Marca de tiempo ISO
  actualizadoEn: string; // Reloj Lógico Híbrido (HLC): epochMs13-counter4-dispositivoId
  eliminadoEn: string | null; // Borrado lógico
  autor: string; // Nombre y rol de quien creó o editó
  creadoPor?: string; // Nombre de quien creó el registro
  editadoPor?: string | null; // Nombre de quien realizó la última edición
  editadoEn?: string | null; // Marca ISO de la última edición
  esEjemplo?: boolean; // Marcador para datos de demostración
  migrado?: boolean; // Marcador para registros antiguos saneados al subir a la nube
  migradoEn?: string | null; // Fecha ISO de migración/saneamiento
}

export type RolUsuario = 'Administrador' | 'Operario';

export interface UserProfile {
  id: string;
  nombre: string;
  rol: RolUsuario;
  pin: string; // 4 dígitos numéricos
}

export interface EggWeightConfig {
  AAAA: number;
  AAA: number;
  AA: number;
  A: number;
  B: number;
  C: number;
  Congolo: number;
  revolturaGrande: number;
  revolturaMediana: number;
  revolturaPequena: number;
  problemaColor: number;
  problemaCascara: number;
  vencido: number;
  roto: number;
}

export const DEFAULT_EGG_WEIGHTS: EggWeightConfig = {
  AAAA: 80,
  AAA: 72.45,
  AA: 63.45,
  A: 56.45,
  B: 49.45,
  C: 44,
  Congolo: 40,
  revolturaGrande: 68,
  revolturaMediana: 56.5,
  revolturaPequena: 46.7,
  problemaColor: 59,
  problemaCascara: 63,
  vencido: 66,
  roto: 63,
};

// Módulo 1: Ficha del lote
export interface Lote extends SyncMeta {
  razonSocial: string;
  lineaGenetica: LineaGenetica;
  numeroLote: string;
  fechaNacimiento: string; // YYYY-MM-DD (día 1 de vida)
  pollitasRecibidas: number;
  avesEncasetadasManual?: number | null;
  directorProduccion: string;
  granjaLevante: string;
  granjaProduccion: string;
  localizacion: string;
  altitud: RangoAltitud;
  numeroGalpon: string;
  tipoAlojamiento: string;
  programaLuz: string;
  equipoComederosBebederos: string;
  marcaAlimento: string;
  presentacionAlimento: PresentacionAlimento;
  semanaTrasladoProduccion: number;
  servicioTecnico: string;
  pesosHuevoConfig: EggWeightConfig;
}

// Módulo 2: Calendario sanitario y manejos
export type ViaAplicacion = 'agua' | 'ocular' | 'pico' | 'inyectada' | 'spray';

export interface ManejoSanitario extends SyncMeta {
  loteId: string;
  diaVida: number;
  fechaEjecutada: string | null; // YYYY-MM-DD o null si pendiente
  descripcion: string;
  via: ViaAplicacion;
  dosisPedir: string;
  proveedorEjecutante: string;
  identificacionProducto: string; // Marca y lote
  jornales: number;
  costoLote: number; // COP
  observaciones: string;
}

// Módulo 3: Registro diario de levante (semanas 1-18, días 1-126)
export interface RegistroDiarioLevante extends SyncMeta {
  loteId: string;
  fecha: string; // YYYY-MM-DD
  mortalidad: number;
  seleccion: number;
  avesVendidasTrasladadas: number;
  litrosAgua: number;
  documentoEntradaAlimento: string;
  valorPorBulto: number; // COP
  bultosEntran: number;
  consumoModo: ConsumoModo;
  consumoCantidad: number;
  productoConcentradoId?: string;
  bultosTrasladados: number;
  pesoPromedioG?: number | null;
  uniformidadPct?: number | null;
  observaciones: string;
}

// Módulo 4: Registro diario de producción (desde semana 19)
export interface RegistroDiarioProduccion extends SyncMeta {
  loteId: string;
  fecha: string; // YYYY-MM-DD
  mortalidad: number;
  seleccion: number;
  avesVendidasTrasladadas: number;
  litrosAgua: number;
  documentoEntradaAlimento: string;
  valorPorBulto: number; // COP
  bultosEntran: number;
  consumoModo: ConsumoModo;
  consumoCantidad: number;
  productoConcentradoId?: string;
  bultosTrasladados: number;
  huevosProducidos: number;
  descarteCantidad: number;
  descartePrecioPromedio: number; // COP
  descarteComprador: string;
  pesoPromedioG?: number | null;
  uniformidadPct?: number | null;
  observaciones: string;
}

// Módulo 5: Clasificación y salidas de huevo
export type CategoriaHuevo =
  | 'AAAA'
  | 'AAA'
  | 'AA'
  | 'A'
  | 'B'
  | 'C'
  | 'Congolo'
  | 'revolturaGrande'
  | 'revolturaMediana'
  | 'revolturaPequena'
  | 'problemaColor'
  | 'problemaCascara'
  | 'vencido'
  | 'roto';

export interface ClasificacionHuevoDiaria extends SyncMeta {
  loteId: string;
  fecha: string; // YYYY-MM-DD
  AAAA: number;
  AAA: number;
  AA: number;
  A: number;
  B: number;
  C: number;
  Congolo: number;
  revolturaGrande: number;
  revolturaMediana: number;
  revolturaPequena: number;
  problemaColor: number;
  problemaCascara: number;
  vencido: number;
  roto: number;
  observaciones: string;
}

export type TipoSalidaHuevo = CategoriaHuevo | 'Sin clasificar';

export interface SalidaHuevo extends SyncMeta {
  loteId: string;
  fecha: string; // YYYY-MM-DD
  cantidad: number;
  tipo: TipoSalidaHuevo;
  numeroDocumento: string;
  destinoCliente: string;
  precioTotal: number; // COP
}

// Módulo 6: Inventarios
export type CategoriaInventario =
  | 'alimento_sacos'
  | 'bandeja_normal'
  | 'bandeja_jumbo'
  | 'insumo_1'
  | 'insumo_2'
  | 'insumo_3'
  | 'insumo_4'
  | 'insumo_5';

export interface MovimientoInventario extends SyncMeta {
  loteId: string;
  fecha: string; // YYYY-MM-DD
  categoria: CategoriaInventario;
  tipoMovimiento: 'entrada' | 'otros_ingresos' | 'salida';
  cantidad: number;
  numeroDocumento: string;
  valorVentaSacosCOP: number; // Para venta de sacos vacíos
  observaciones: string;
}

export interface InventarioConfig {
  huevosPorBandejaNormal: number; // 30
  bandejasPorArrumeNormal: number; // 10 + 1 base = 11
  huevosPorArrumeJumbo: number; // 150
  stockMinimoAlimentoSacos: number;
  stockMinimoBandejaNormal: number;
  stockMinimoBandejaJumbo: number;
  insumosNombres: [string, string, string, string, string];
  insumosStockMinimo: [number, number, number, number, number];
}

export const DEFAULT_INVENTARIO_CONFIG: InventarioConfig = {
  huevosPorBandejaNormal: 30,
  bandejasPorArrumeNormal: 11, // 10 + 1 de base
  huevosPorArrumeJumbo: 150,
  stockMinimoAlimentoSacos: 15,
  stockMinimoBandejaNormal: 100,
  stockMinimoBandejaJumbo: 20,
  insumosNombres: ['Cal agrícola', 'Desinfectante', 'Vitaminas', 'Insumo 4', 'Insumo 5'],
  insumosStockMinimo: [5, 2, 2, 0, 0],
};

// Módulo 7: Costos y gastos
export interface CostoLevanteSemana extends SyncMeta {
  loteId: string;
  semana: number; // 1..18
  alistamiento: number;
  pollitas: number;
  // alimento se calcula automáticamente desde consumo * valorBulto (opcional override)
  alimentoManualOverride?: number | null;
  tratamientos: number;
  fumigacionDesinfeccion: number;
  laboratorioControlInmune: number;
  // vacunas se toma automáticamente del calendario sanitario (opcional override)
  vacunasManualOverride?: number | null;
  manoObraNomina: number;
  horasExtras: number;
  manoObraTemporal: number;
  canonArriendoDepreciacion: number;
  gasCalefaccion: number;
  gastosComunes: number;
  agua: number;
  electricidad: number;
  telefonoInternet: number;
  varios: number;
  observaciones: string;
}

export interface CostoProduccionSemana extends SyncMeta {
  loteId: string;
  semana: number; // >= 19
  esMensual?: boolean; // Si se ingresa valor mensual se multiplica por 12/52
  alimentoManualOverride?: number | null; // Por defecto kg consumidos * precio/kg
  materiaPrima: number;
  gastosPersonal: number;
  honorarios: number;
  impuestos: number;
  arrendamientos: number;
  serviciosPublicos: number;
  gastosLegales: number;
  mantenimientoReparaciones: number;
  adecuacionInstalaciones: number;
  gastosViaje: number;
  depreciaciones: number;
  amortizacionManualOverride?: number | null; // Por defecto calculado
  vacunasMedicamentos: number;
  bandejaManualOverride?: number | null; // Por defecto bandejas usadas * precio
  mortalidadManualOverride?: number | null; // Por defecto valor pollona * muertas
  diversos: number;
  observaciones: string;
}

export interface CostosParametros {
  valorResidualPct: number; // Por defecto 40 %
  semanasAmortizacion: number; // Por defecto 90 semanas
  precioBandejaCOP: number; // Costo unitario de bandeja para cálculo en producción
  precioKgAlimentoDefectoCOP: number; // Si no hay entrada de bulto reciente
}

export const DEFAULT_COSTOS_PARAMETROS: CostosParametros = {
  valorResidualPct: 40,
  semanasAmortizacion: 90,
  precioBandejaCOP: 450,
  precioKgAlimentoDefectoCOP: 2150,
};

// Módulo 8: Ventas semanales
export interface VentaSemanal extends SyncMeta {
  loteId: string;
  semana: number;
  preciosPorTipo: Partial<Record<CategoriaHuevo | 'Sin clasificar', number>>; // Precio unitario COP por huevo
  cantidadesOverride?: Partial<Record<CategoriaHuevo | 'Sin clasificar', number>>; // Si difiere de salidas
  avesDescarteCantidad?: number;
  avesDescartePrecioUnit?: number;
  observaciones: string;
}

// Módulo 9: Guías por línea genética
export interface GuiaLevanteSemana {
  semana: number; // 1..18
  pesoObjetivoG: number;
  consumoGAveDia: number;
  consumoAcumuladoG: number;
  mortalidadAcumPct: number;
}

export interface GuiaProduccionSemana {
  semana: number; // 18..90
  pctProduccion: number;
  haa: number;
  mortalidadAcumPct: number;
  consumoGAveDia: number;
  pesoHuevoG: number;
  pesoHuevoAcumG: number;
  masaHuevoSemanalG: number;
  masaHuevoAcumG: number;
  pesoAveG: number;
}

export interface GuiaGeneticaCustom extends SyncMeta {
  lineaGenetica: string;
  etapa: 'levante' | 'produccion';
  semana: number;
  pesoObjetivoG?: number;
  consumoGAveDia: number;
  consumoAcumuladoG?: number;
  pctProduccion?: number;
  haa?: number;
  mortalidadAcumPct: number;
  pesoHuevoG?: number;
  pesoHuevoAcumG?: number;
  masaHuevoSemanalG?: number;
  masaHuevoAcumG?: number;
  pesoAveG?: number;
}

// Módulo 10: Ventas de huevo por calidad, precios, clientes y cobros
export type UnidadVentaHuevo = 'huevos' | 'bandejas_30' | 'docenas';
export type FormaPagoVenta = 'efectivo' | 'transferencia' | 'credito';
export type MotivoOtraSalida = 'regalo' | 'consumo_propio' | 'dano' | 'otro';

export interface ClientePrecioEspecial {
  precioPorHuevoCOP: number;
  precioBandejaCOP?: number;
  precioDocenaCOP?: number;
  fechaVigencia: string; // YYYY-MM-DD
  actualizadoEn: string;
}

export interface ClienteHuevo extends SyncMeta {
  nombre: string;
  telefono: string;
  notas: string;
  preciosEspeciales?: Partial<Record<TipoSalidaHuevo, ClientePrecioEspecial>>;
}

export interface PrecioCalidadHuevo extends SyncMeta {
  calidad: TipoSalidaHuevo;
  precioPorHuevoCOP: number; // Precio vigente por 1 huevo (COP)
  precioBandejaCOP?: number; // Precio vigente por bandeja de 30 (COP)
  precioDocenaCOP?: number; // Precio vigente por docena de 12 (COP)
  precioAnteriorPorHuevoCOP?: number | null; // Para mostrar cambio en historial
  fechaVigencia: string; // YYYY-MM-DD (puede ser futura para programados)
  origen?: 'manual' | 'venta';
  notas: string;
}

export interface VentaHuevoDetalle {
  calidad: TipoSalidaHuevo;
  cantidad: number; // Cantidad en la unidad seleccionada
  unidad: UnidadVentaHuevo;
  cantidadHuevos: number; // Convertido a huevos
  precioPorUnidadCOP: number; // COP por unidad seleccionada
  subtotalCOP: number; // cantidad * precioPorUnidadCOP
}

export interface VentaLoteAsignacion {
  loteId: string;
  numeroLote: string;
  calidad: TipoSalidaHuevo;
  fechaProduccion: string;
  cantidadHuevos: number;
}

export type EstadoFacturaVenta = 'pagada_cerrada' | 'pendiente' | 'anulada';

export interface VentaHuevo extends SyncMeta {
  loteId?: string; // Opcional o 'GRANJA' en bodega única; PEPS asigna lotes debajo
  fecha: string; // YYYY-MM-DD
  horaCreacion?: string; // HH:mm para comprobante PNG
  clienteId: string;
  clienteNombre: string;
  numeroFactura: string;
  serieDispositivo?: string; // '' para serie principal (admin), 'A', 'B'... para teléfonos secundarios
  items: VentaHuevoDetalle[];
  totalHuevos: number;
  subtotalVentaCOP: number;
  descuentoCOP: number;
  totalCobrarCOP: number;
  formaPago: FormaPagoVenta;
  valorPagadoInicialCOP: number;
  fechaLimitePago?: string | null; // YYYY-MM-DD opcional para ventas a crédito
  fechaCancelacion?: string | null; // YYYY-MM-DD fecha en que saldo llegó a 0
  estado?: EstadoFacturaVenta; // 'pagada_cerrada' | 'pendiente' | 'anulada'
  valorPendiente?: boolean; // Venta registrada por Operario sin precios (completa Admin)
  numeroPendiente?: boolean; // Venta offline sin serie que espera consecutivo al volver internet
  motivoAnulacion?: string | null;
  anuladaEn?: string | null;
  anuladaPor?: string | null;
  reabiertaEn?: string | null;
  reabiertaPor?: string | null;
  motivoReapertura?: string | null;
  notas: string;
  asignacionesLote?: VentaLoteAsignacion[];
}

export interface CobroAbono extends SyncMeta {
  ventaId: string;
  clienteId: string;
  loteId?: string;
  numeroRecibo?: string;
  serieDispositivo?: string;
  numeroPendiente?: boolean;
  fecha: string; // YYYY-MM-DD
  montoCOP: number;
  formaPago: Exclude<FormaPagoVenta, 'credito'>;
  notas: string;
}

export interface OtraSalidaHuevo extends SyncMeta {
  loteId?: string;
  fecha: string; // YYYY-MM-DD
  calidad: TipoSalidaHuevo;
  cantidad: number;
  unidad: UnidadVentaHuevo;
  cantidadHuevos: number;
  motivo: MotivoOtraSalida;
  notas: string;
}

export type AjusteBodegaMotivo = 'merma' | 'rotura' | 'error_conteo' | 'otro';
export type ModoVistaBodega = 'panales' | 'huevos' | 'docenas';

export interface AjusteBodegaHuevo extends SyncMeta {
  fecha: string; // YYYY-MM-DD
  calidad: TipoSalidaHuevo;
  conteoFisicoHuevos: number;
  saldoSistemaHuevos: number;
  diferenciaHuevos: number; // positivo = sobrante; negativo = faltante
  motivo: AjusteBodegaMotivo;
  notas: string;
}

export interface CierreDiaBodega extends SyncMeta {
  fecha: string; // YYYY-MM-DD
  confirmado: boolean;
  confirmadoPor?: string;
  confirmadoEn?: string;
  sinVentas: boolean;
  saldoInicialHuevos: number;
  entraHoyHuevos: number;
  vendidoHoyHuevos: number;
  otrasSalidasHoyHuevos: number;
  ajustesHoyHuevos: number;
  saldoFinalHuevos: number;
  vendidoCOP: number;
  ingresadoCOP: number;
  porCobrarCOP: number;
  saldoFinalPorCalidad?: Partial<Record<TipoSalidaHuevo, number>>;
  saldoConcentradoPorProducto?: Record<string, { bultos: number; kg: number }>;
  notas: string;
}

export interface PedidoHuevoDetalle {
  calidad: TipoSalidaHuevo;
  cantidad: number;
  unidad: UnidadVentaHuevo;
  cantidadHuevos: number;
}

export type EstadoPedidoHuevo = 'pendiente' | 'entregado' | 'cancelado';

export interface PedidoHuevo extends SyncMeta {
  fechaPedido: string; // YYYY-MM-DD
  fechaEntrega: string; // YYYY-MM-DD
  clienteId: string;
  clienteNombre: string;
  items: PedidoHuevoDetalle[];
  totalHuevos: number;
  estado: EstadoPedidoHuevo;
  notas: string;
}

// Módulo 11: Bodega única de concentrado (separada de Bodega de huevo)
export const FASES_CONCENTRADO = [
  'preiniciador',
  'iniciador',
  'levante',
  'prepostura',
  'pico',
  'postura_1',
  'postura_2',
  'postura_3',
  'postura_4',
  'postura_5',
  'medicado',
] as const;

export type FaseConcentrado = (typeof FASES_CONCENTRADO)[number];

export const FASE_CONCENTRADO_LABELS: Record<FaseConcentrado, string> = {
  preiniciador: 'Preiniciador',
  iniciador: 'Iniciador',
  levante: 'Levante',
  prepostura: 'Prepostura',
  pico: 'Pico',
  postura_1: 'Postura Fase 1',
  postura_2: 'Postura Fase 2',
  postura_3: 'Postura Fase 3',
  postura_4: 'Postura Fase 4',
  postura_5: 'Postura Fase 5',
  medicado: 'Medicado',
};

export interface ProductoConcentrado extends SyncMeta {
  nombre: string;
  fase: FaseConcentrado;
  marca: string;
  kgPorBulto: number; // 40, 50 o configurable
  stockMinimoBultos: number;
  activo: boolean;
}

export type TipoMovimientoConcentrado = 'entrada' | 'otra_salida' | 'ajuste';
export type MotivoOtraSalidaConcentrado =
  | 'traslado_granja'
  | 'venta_bultos'
  | 'perdida'
  | 'dano'
  | 'otro';
export type MotivoAjusteConcentrado = 'merma' | 'error_conteo' | 'humedad' | 'otro';

export interface MovimientoConcentrado extends SyncMeta {
  fecha: string; // YYYY-MM-DD
  productoId: string;
  tipo: TipoMovimientoConcentrado;
  cantidadBultos: number; // + en entrada, >0 en otra_salida, delta con signo en ajuste
  cantidadKg: number; // + en entrada, >0 en otra_salida, delta con signo en ajuste
  proveedor: string;
  numeroFactura: string;
  precioPorBultoCOP: number;
  totalCOP: number;
  precioPendiente: boolean;
  formaPago: FormaPagoVenta;
  motivo?: string;
  conteoFisicoBultos?: number;
  conteoFisicoKg?: number;
  valorVentaCOP?: number;
  notas: string;
  origenLegacyKey?: string;
}

// Módulo 12: Gastos generales
export const RUBROS_PRODUCCION_KEYS = [
  'alimento',
  'materiaPrima',
  'gastosPersonal',
  'honorarios',
  'impuestos',
  'arrendamientos',
  'serviciosPublicos',
  'gastosLegales',
  'mantenimientoReparaciones',
  'adecuacionInstalaciones',
  'gastosViaje',
  'depreciaciones',
  'amortizacionAves',
  'vacunasMedicamentos',
  'bandeja',
  'mortalidadAves',
  'diversos',
] as const;

export type RubroProduccionKey = (typeof RUBROS_PRODUCCION_KEYS)[number];

export const RUBROS_PRODUCCION_LABELS: Record<RubroProduccionKey, string> = {
  alimento: 'Alimento',
  materiaPrima: 'Materia prima',
  gastosPersonal: 'Gastos de personal',
  honorarios: 'Honorarios',
  impuestos: 'Impuestos',
  arrendamientos: 'Arrendamientos',
  serviciosPublicos: 'Servicios públicos',
  gastosLegales: 'Gastos legales',
  mantenimientoReparaciones: 'Mantenimiento y reparaciones',
  adecuacionInstalaciones: 'Adecuación de instalaciones',
  gastosViaje: 'Gastos de viaje',
  depreciaciones: 'Depreciaciones',
  amortizacionAves: 'Amortización de aves',
  vacunasMedicamentos: 'Vacunas y medicamentos',
  bandeja: 'Bandeja',
  mortalidadAves: 'Mortalidad de aves',
  diversos: 'Diversos',
};

export interface CategoriaGastoConfig {
  id: string;
  nombre: string;
  colorHex: string;
  icono: string;
  rubroEquivalente: RubroProduccionKey;
  oculta: boolean;
  operarioPermitido: boolean;
}

export const DEFAULT_CATEGORIAS_GASTO: CategoriaGastoConfig[] = [
  {
    id: 'transporte',
    nombre: 'Transporte',
    colorHex: '#2563EB',
    icono: 'truck',
    rubroEquivalente: 'gastosViaje',
    oculta: false,
    operarioPermitido: true,
  },
  {
    id: 'alimento',
    nombre: 'Alimento',
    colorHex: '#D97706',
    icono: 'wheat',
    rubroEquivalente: 'materiaPrima',
    oculta: false,
    operarioPermitido: false,
  },
  {
    id: 'agua',
    nombre: 'Agua',
    colorHex: '#0284C7',
    icono: 'droplets',
    rubroEquivalente: 'serviciosPublicos',
    oculta: false,
    operarioPermitido: true,
  },
  {
    id: 'medicina',
    nombre: 'Medicina',
    colorHex: '#C8372D',
    icono: 'pill',
    rubroEquivalente: 'vacunasMedicamentos',
    oculta: false,
    operarioPermitido: false,
  },
  {
    id: 'trabajador',
    nombre: 'Trabajador',
    colorHex: '#5B8C3A',
    icono: 'users',
    rubroEquivalente: 'gastosPersonal',
    oculta: false,
    operarioPermitido: false,
  },
  {
    id: 'veterinario',
    nombre: 'Veterinario',
    colorHex: '#7C3AED',
    icono: 'stethoscope',
    rubroEquivalente: 'honorarios',
    oculta: false,
    operarioPermitido: false,
  },
  {
    id: 'otro',
    nombre: 'Otro',
    colorHex: '#6B4A2E',
    icono: 'tag',
    rubroEquivalente: 'diversos',
    oculta: false,
    operarioPermitido: true,
  },
];

export type FrecuenciaGastoRecurrente = 'semanal' | 'quincenal' | 'mensual';

export interface GastoGeneral extends SyncMeta {
  fecha: string; // YYYY-MM-DD
  categoriaId: string;
  nombrePersonalizado?: string;
  descripcion: string;
  valorCOP: number;
  proveedor: string;
  formaPago: FormaPagoVenta;
  loteIds: string[]; // ['GRANJA'] para toda la granja o IDs de lotes
  fotoComprobanteDataUrl?: string | null;
  revisadoPorAdmin: boolean;
  recurrenteOrigenId?: string | null;
}

export interface GastoRecurrente extends SyncMeta {
  categoriaId: string;
  nombrePersonalizado?: string;
  descripcion: string;
  valorCOP: number;
  proveedor: string;
  formaPago: FormaPagoVenta;
  loteIds: string[];
  frecuencia: FrecuenciaGastoRecurrente;
  proximoVencimiento: string; // YYYY-MM-DD
  ultimaAplicacion?: string | null;
  activo: boolean;
}

// Sincronización entre teléfonos y conflictos
export type SyncTableName =
  | 'lotes'
  | 'manejosSanitarios'
  | 'registrosLevante'
  | 'registrosProduccion'
  | 'clasificacionesHuevo'
  | 'salidasHuevo'
  | 'movimientosInventario'
  | 'costosLevante'
  | 'costosProduccion'
  | 'ventasSemanales'
  | 'guiasGeneticas'
  | 'clientesHuevo'
  | 'preciosCalidad'
  | 'ventasHuevo'
  | 'cobrosAbono'
  | 'otrasSalidasHuevo'
  | 'ajustesBodega'
  | 'cierresDia'
  | 'pedidosHuevo'
  | 'productosConcentrado'
  | 'movimientosConcentrado'
  | 'gastosGenerales'
  | 'gastosRecurrentes'
  | 'recogidasHuevo'
  | 'cierresRecogida'
  | 'registrosAlimentoDia'
  | 'alertasProductivas'
  | 'resumenesSemana'
  | 'historialCambios';

export interface RecogidaHuevo extends SyncMeta {
  loteId: string;
  fecha: string; // YYYY-MM-DD
  hora: string; // HH:mm
  cantidad: number;
  clasificacion?: Partial<EggWeightConfig> | null;
  esMigrada?: boolean;
  porVerificar?: boolean;
  supera100Individual?: boolean;
  verificadoConfirmado?: boolean;
  verificadoNota?: string;
  verificadoPor?: string;
  verificadoEn?: string;
  observaciones?: string;
}

export interface CierreRecogidaLote extends SyncMeta {
  loteId: string;
  fecha: string; // YYYY-MM-DD
  cerrado: boolean;
  cerradoHora?: string; // HH:mm
  cerradoPor?: string;
  cerradoEn?: string;
}

export interface RegistroAlimentoDia extends SyncMeta {
  loteId: string;
  fecha: string; // YYYY-MM-DD
  hora: string; // HH:mm
  etapa: 'levante' | 'produccion';
  productoConcentradoId?: string;
  consumoModo: ConsumoModo;
  consumoCantidad: number;
  litrosAgua: number;
  observaciones: string;
}

export type AlertaProductivaTipo =
  | 'caida_postura'
  | 'bajo_guia'
  | 'consumo_alimento'
  | 'mortalidad_alta';

export type AlertaProductivaNivel = 'amarillo' | 'rojo';
export type AlertaProductivaEstado = 'activa' | 'atendida';
export type AlertaSeguimientoResultado = 'recuperado' | 'persiste_baja' | 'en_monitoreo';

export const ALERTA_CHECKLIST_ITEMS: { key: string; label: string }[] = [
  { key: 'mortalidad_enfermas', label: 'Revisar mortalidad y aves enfermas o decaídas' },
  { key: 'sintomas_respiratorios_diarrea', label: 'Revisar síntomas respiratorios o diarrea' },
  { key: 'consumo_alimento_agua', label: 'Revisar consumo de alimento y agua vs últimos días' },
  { key: 'temperatura_ventilacion_luz', label: 'Revisar temperatura, ventilación y programa de luz' },
  {
    key: 'estres_manejo',
    label: 'Revisar factores de estrés (ruidos, depredadores, manejo, cambio de alimento)',
  },
  { key: 'vacunas_tratamientos', label: 'Revisar vacunas o tratamientos recientes' },
  { key: 'calidad_cascara_piso', label: 'Revisar calidad de cáscara y huevos en piso o rotos' },
  { key: 'conteo_recogidas_completo', label: 'Verificar si el conteo de recogidas del día está completo' },
];

export interface AlertaProductiva extends SyncMeta {
  loteId: string;
  fecha: string; // YYYY-MM-DD
  tipo: AlertaProductivaTipo;
  nivel: AlertaProductivaNivel;
  valorActual: number;
  valorBase10d: number | null;
  valorEsperado: number | null;
  valorGuia: number | null;
  caidaPuntos: number | null;
  desviacionPct?: number | null;
  diasBaseUsados: number;
  checklist: Record<string, boolean>;
  estado: AlertaProductivaEstado;
  accionTomada?: string;
  accionFecha?: string;
  accionResponsable?: string;
  seguimientoResultado?: AlertaSeguimientoResultado | null;
  seguimientoDetalle?: string | null;
}

export interface AlertasConfig {
  horaCierreRecogidas: string; // HH:mm por defecto '17:00'
  caidaAmarilloPts: number; // 2 puntos por defecto
  caidaRojoPts: number; // 4 puntos por defecto
  bajoGuiaAmarilloPts: number; // 5 puntos por defecto
  alertaConsumoActiva: boolean; // true por defecto
  alertaConsumoCaidaPct: number; // 10 % por defecto
  alertaMortalidadActiva: boolean; // true por defecto
  alertaMortalidadFactor: number; // 2x guía por defecto
  telefonoVeterinario: string; // opcional
  notificacionesNavegadorActivas: boolean; // true por defecto
}

export const DEFAULT_ALERTAS_CONFIG: AlertasConfig = {
  horaCierreRecogidas: '17:00',
  caidaAmarilloPts: 2,
  caidaRojoPts: 4,
  bajoGuiaAmarilloPts: 5,
  alertaConsumoActiva: true,
  alertaConsumoCaidaPct: 10,
  alertaMortalidadActiva: true,
  alertaMortalidadFactor: 2,
  telefonoVeterinario: '',
  notificacionesNavegadorActivas: true,
};

export interface SyncConflict {
  id: string;
  tabla: SyncTableName;
  registroId: string;
  etiqueta: string; // Ej: "Producción · 24/08/2025"
  localRecord: SyncMeta & Record<string, unknown>;
  remoteRecord: SyncMeta & Record<string, unknown>;
  detectadoEn: string;
  resueltoEn: string | null;
}

export interface LinkedDevice {
  id: string; // dispositivoId
  granjaId: string;
  nombre: string;
  ultimaSincronizacionHlc: string;
  ultimaSincronizacionFecha: string;
  totalRegistrosRecibidos: number;
}

export interface SyncPackagePayload {
  format: 'granja-contable-sync-v1';
  granjaId: string;
  emisorDispositivoId: string;
  emisorNombre: string;
  generadoEn: string;
  maxHlc: string;
  records: Partial<Record<SyncTableName, (SyncMeta & Record<string, unknown>)[]>>;
}

export type SemaforoEstado = 'verde' | 'amarillo' | 'rojo' | 'sin_dato';

export type NavTabPrincipal = 'inicio' | 'registrar' | 'semana' | 'dinero' | 'mas';

export type SubVistaMas =
  | 'menu'
  | 'lotes'
  | 'manejos'
  | 'inventarios'
  | 'bodega'
  | 'concentrado'
  | 'cierre'
  | 'guias'
  | 'sincronizar'
  | 'estado_sincronizacion'
  | 'conflictos'
  | 'exportar'
  | 'respaldo'
  | 'nube'
  | 'historial'
  | 'ajustes'
  | 'usuarios';

export type TemaUI = 'light' | 'dark';
export type TamanoLetra = 'normal' | 'grande' | 'extragrande';
export type MetodoCosteoHuevo = 'peps_lote' | 'promedio_granja';
export type MetodoProyeccionManana = 'guia' | 'promedio_7_dias';

export interface FacturacionConfig {
  prefijo: string; // Ej: "F-" (opcional)
  numeroInicial: number; // Por defecto 1
  digitosMinimos: number; // Por defecto 2 (01, 02, ...)
  piePagina: string; // Por defecto "Comprobante interno de venta. No es factura electrónica."
  nitCedula: string; // Opcional
  telefonoGranja: string; // Opcional
  direccionEmpresa?: string; // Opcional
  mensajeAgradecimiento: string;
  adminDispositivoId: string; // Teléfono que usa la serie principal sin letra
  seriesPorDispositivo: Record<string, string>; // dispositivoId -> 'A', 'B', etc.
}

export const DEFAULT_FACTURACION_CONFIG: FacturacionConfig = {
  prefijo: '',
  numeroInicial: 1,
  digitosMinimos: 2,
  piePagina: 'Comprobante interno de venta. No es factura electrónica.',
  nitCedula: '',
  telefonoGranja: '',
  direccionEmpresa: '',
  mensajeAgradecimiento: '¡Gracias por su compra y confianza!',
  adminDispositivoId: '',
  seriesPorDispositivo: {},
};

export interface AppSettings {
  granjaId: string;
  granjaNombre: string;
  dispositivoId: string;
  dispositivoNombre: string;
  activeLoteId: string | null;
  activeUserId: string;
  theme: TemaUI;
  fontSize: TamanoLetra;
  tutorialVisto: boolean;
  ultimoRespaldoAt: string | null;
  lastExportedSyncHlc: string;
  diasAlertaCobro: number; // Por defecto 15 días
  horaRecordatorioCierre: string; // HH:MM por defecto '16:00'
  diasAlertaVejezHuevo: number; // Por defecto 7 días
  metodoCosteoHuevo: MetodoCosteoHuevo;
  metodoProyeccionManana: MetodoProyeccionManana;
  modoVistaBodega: ModoVistaBodega;
  inventarioConfig: InventarioConfig;
  costosParametros: CostosParametros;
  facturacionConfig?: FacturacionConfig;
  alertasConfig?: AlertasConfig;
  migradoConcentradoV1?: boolean;
  migradoRecogidasAlimentoV1?: boolean;
  categoriasGastoConfig?: CategoriaGastoConfig[];
  sugerenciasGastoOtro?: string[];
  // Sincronización Firebase en tiempo real y seguridad local
  facturarSinInternet?: boolean; // Si true, permite series por teléfono offline
  pinLockEnabled?: boolean; // PIN de 4 dígitos como bloqueo local de pantalla
  pinLockCode?: string; // 4 dígitos locales
  cachedAuthEmail?: string | null;
  cachedAuthUid?: string | null;
  cachedAuthRole?: RolUsuario | null;
  cachedAuthName?: string | null;
  cloudHistoryLoaded?: boolean;
  cleanupVersion?: number;
  lastCleanupAt?: string | null;
}

export interface FarmMember extends SyncMeta {
  email: string; // minúsculas, igual a id en Firestore
  nombre: string;
  rol: RolUsuario;
  uid: string | null;
  activo: boolean;
}

export interface SyncOutboxItem {
  id: string; // tableName::docId
  tableName: SyncTableName | 'config' | 'members';
  docId: string;
  granjaId: string;
  action: 'upsert' | 'delete';
  queuedAt: string;
  attempts: number;
  lastError?: string | null;
}

export interface ResumenSemanaDoc extends SyncMeta {
  loteId: string;
  etapa: 'levante' | 'produccion';
  semana: number;
  huevosTotales: number;
  consumoKg: number;
  mortalidad: number;
  seleccion: number;
  avesFinalSemana: number;
  pesoPromedioG: number | null;
  pctPosturaPromedio: number;
  diasRegistrados: number;
  fechaInicio: string;
  fechaFin: string;
}

export type CloudSyncStatus =
  | 'connected'
  | 'offline_pending'
  | 'syncing'
  | 'quota_exceeded'
  | 'unauthenticated';

export interface CloudSyncState {
  status: CloudSyncStatus;
  pendingCount: number;
  quotaPausedUntil: string | null;
  lastSyncedAt: string | null;
  activeWindowDays: number;
  fullHistoryLoaded: boolean;
}

export type QuotaAlertLevel = 'ok' | 'warning_70' | 'critical_90' | 'exceeded';

export interface CloudUsageStats {
  dateISO: string;
  readsToday: number;
  writesToday: number;
  deletesToday?: number;
  quotaExceededFlag: boolean;
  lastUpdatedAt: string;
}

export interface CloudMigrationParity {
  preEggs: number;
  postEggs: number;
  preBirds: number;
  postBirds: number;
  preConcKg: number;
  postConcKg: number;
  preSalesCount: number;
  postSalesCount: number;
  preSalesCOP: number;
  postSalesCOP: number;
  ok: boolean;
}

export interface CloudMigrationState {
  inProgress: boolean;
  completedAt: string | null;
  pausedForQuotaUntilDate: string | null;
  totalDocs: number;
  uploadedDocs: number;
  batchesDone: number;
  totalBatches: number;
  uploadedKeys: string[];
  lastError: string | null;
  parity: CloudMigrationParity | null;
}

export type DeletionScope =
  | 'registro_unico'
  | 'dia_lote'
  | 'rango_lote'
  | 'lote_completo'
  | 'datos_ejemplo'
  | 'lotes_antiguos'
  | 'reinicio_cero';

export interface BitacoraBorrado {
  id: string;
  granjaId: string;
  creadoEn: string; // ISO
  autor: string;
  autorEmail: string;
  scope: DeletionScope;
  resumen: string;
  cantidadRegistros: number;
}

export interface LotReviewSummary {
  loteId: string;
  numeroLote: string;
  numeroGalpon: string;
  razonSocial: string;
  fechaNacimiento: string;
  pollitasRecibidas: number;
  avesVivasAprox: number;
  esEjemplo: boolean;
  recogidasCount: number;
  alimentoCount: number;
  avesCount: number;
  ventasCount: number;
  gastosCount: number;
  movimientosBodegaCount: number;
  totalRegistrosRelacionados: number;
}

export interface FactoryResetOptions {
  lotesYDiarios: boolean;
  ventasYFacturas: boolean;
  gastos: boolean;
  bodegas: boolean;
  clientes: boolean;
  reiniciarConsecutivos: boolean;
}

export interface DeletionPlan {
  scope: DeletionScope;
  resumenTexto: string;
  impactoFinanciero: string;
  detalleConteos: { label: string; count: number }[];
  countsByTable: Record<string, number>;
  totalRegistros: number;
  idsByTable: Partial<Record<SyncTableName, string[]>>;
  incluyeFacturasMasivas: boolean;
  facturasAfectadasCount: number;
  resetConsecutivos?: boolean;
}

export interface CloudDeletionCheckpoint {
  id: string;
  granjaId: string;
  scope: DeletionScope;
  resumen: string;
  resumenConteo: Record<string, number>;
  startedAt: string;
  updatedAt: string;
  totalDocs: number;
  deletedDocs: number;
  remainingPaths: string[];
  resetConsecutivos: boolean;
  pausedForDailyQuota: boolean;
  pausedUntilDate?: string | null;
  pausedReason?: string | null;
}

export interface CleanupVersionCheckResult {
  shouldPurgeLocal: boolean;
  clearOutbox: boolean;
  nextVersion: number;
  noticeMsg: string | null;
}

export type HistorialCambioAccion = 'creo' | 'edito' | 'elimino';

export type HistorialCambioTipoDato =
  | 'recogida'
  | 'alimento'
  | 'venta'
  | 'abono'
  | 'gasto'
  | 'lote'
  | 'bodega_huevo'
  | 'bodega_concentrado'
  | 'precio'
  | 'aves_manejo';

export interface HistorialCambio extends SyncMeta {
  fecha: string; // YYYY-MM-DD local
  hora: string; // HH:mm
  fechaHoraISO: string; // ISO completo para ordenar de más reciente a más antigua
  autorNombre: string;
  autorRol: RolUsuario;
  autorUid: string;
  accion: HistorialCambioAccion;
  tipoDato: HistorialCambioTipoDato;
  registroTabla: SyncTableName;
  registroId: string;
  loteId?: string | null;
  loteNombre?: string | null;
  resumenCorto: string;
  detalleCompleto: string;
  valorAnterior?: string | null;
  valorNuevo?: string | null;
  contieneDinero: boolean;
}
