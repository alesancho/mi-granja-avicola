// Validador y reparador campo a campo contra firestore.rules para subidas pendientes y migración segura
import {
  DEFAULT_EGG_WEIGHTS,
  RolUsuario,
  SyncTableName,
} from '../types/farm';
import { todayISO } from './formatters';

export interface RuleValidationIssue {
  field: string;
  condition: string;
  message: string;
  autoFixable: boolean;
}

export interface RuleValidationResult {
  valid: boolean;
  collection: string;
  docId: string;
  path: string;
  issues: RuleValidationIssue[];
  blockedByRole: boolean;
  alreadyImmutableInCloud: boolean;
}

export interface RawLegacyInspection {
  hasIssues: boolean;
  issues: RuleValidationIssue[];
}

export interface RepairPayloadResult {
  payload: Record<string, unknown>;
  wasRepaired: boolean;
  repairReasons: string[];
}

export interface PendingDiagnosticItem {
  outboxId: string;
  tableName: SyncTableName | 'config' | 'members';
  docId: string;
  path: string;
  collection: string;
  status: 'ready' | 'repaired_needed' | 'blocked_role' | 'already_immutable_cloud' | 'unfixable_error';
  rawIssues: RuleValidationIssue[];
  postRepairIssues: RuleValidationIssue[];
  repairReasons: string[];
  existsInCloud?: boolean | null;
}

export interface PendingUploadDiagnosticReport {
  generatedAt: string;
  farmId: string;
  rol: RolUsuario;
  totalOutboxItems: number;
  totalWriteTargets: number;
  readyCount: number;
  needsRepairCount: number;
  blockedByRoleCount: number;
  immutableAlreadyInCloudCount: number;
  unfixableCount: number;
  movimientosHuevoCount: number;
  movimientosHuevoFailingCount: number;
  byCollection: Record<
    string,
    {
      total: number;
      ready: number;
      needsRepair: number;
      blockedByRole: number;
      unfixable: number;
    }
  >;
  items: PendingDiagnosticItem[];
}

export interface OneByOneUploadFailure {
  outboxId: string;
  tableName: string;
  docId: string;
  path: string;
  reason: string;
}

export interface OneByOneUploadResult {
  startedAt: string;
  finishedAt: string;
  totalItemsProcessed: number;
  uploadedCount: number;
  skippedAlreadySyncedCount: number;
  repairedAndMigratedCount: number;
  failedCount: number;
  abortedByQuotaOrOffline: string | null;
  failures: OneByOneUploadFailure[];
}

const VALID_ID_RE = /^[a-zA-Z0-9_-]+$/;
const VALID_EMAIL_ID_RE = /^[a-zA-Z0-9_.+\-@]+$/;
const DATE_YYYY_MM_DD_RE = /^\d{4}-\d{2}-\d{2}$/;

const MOVIMIENTO_HUEVO_KEYS = new Set([
  'id',
  'granjaId',
  'dispositivoId',
  'creadoEn',
  'actualizadoEn',
  'eliminadoEn',
  'autor',
  'autorUid',
  'serverUpdatedAt',
  'esEjemplo',
  'creadoPor',
  'editadoPor',
  'editadoEn',
  'migrado',
  'migradoEn',
  'tipoMovimiento',
  'loteId',
  'fecha',
  'observaciones',
  'notas',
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
  'calidad',
  'cantidad',
  'unidad',
  'cantidadHuevos',
  'motivo',
  'conteoFisicoHuevos',
  'saldoSistemaHuevos',
  'diferenciaHuevos',
  'fechaPedido',
  'fechaEntrega',
  'clienteId',
  'clienteNombre',
  'items',
  'totalHuevos',
  'estado',
  'tipo',
  'numeroDocumento',
  'destinoCliente',
]);

const COLLECTION_ALLOWLIST_KEYS: Record<string, Set<string>> = {
  config: new Set([
    'id', 'granjaId', 'dispositivoId', 'creadoEn', 'actualizadoEn', 'eliminadoEn',
    'autor', 'autorUid', 'serverUpdatedAt', 'creadoPor', 'editadoPor', 'editadoEn',
    'migrado', 'migradoEn', 'granjaNombre', 'diasAlertaCobro', 'horaRecordatorioCierre',
    'diasAlertaVejezHuevo', 'metodoProyeccionManana', 'modoVistaBodega',
    'inventarioConfig', 'alertasConfig', 'facturacionConfig', 'facturarSinInternet',
    'migradoConcentradoV1', 'migradoRecogidasAlimentoV1',
  ]),
  lotes: new Set([
    'id', 'granjaId', 'dispositivoId', 'creadoEn', 'actualizadoEn', 'eliminadoEn',
    'autor', 'autorUid', 'serverUpdatedAt', 'esEjemplo', 'creadoPor', 'editadoPor', 'editadoEn',
    'migrado', 'migradoEn', 'razonSocial', 'lineaGenetica', 'numeroLote', 'fechaNacimiento',
    'pollitasRecibidas', 'avesEncasetadasManual', 'directorProduccion', 'granjaLevante',
    'granjaProduccion', 'localizacion', 'altitud', 'numeroGalpon', 'tipoAlojamiento',
    'programaLuz', 'equipoComederosBebederos', 'marcaAlimento', 'presentacionAlimento',
    'semanaTrasladoProduccion', 'servicioTecnico', 'pesosHuevoConfig',
  ]),
  recogidas: new Set([
    'id', 'granjaId', 'dispositivoId', 'creadoEn', 'actualizadoEn', 'eliminadoEn',
    'autor', 'autorUid', 'serverUpdatedAt', 'esEjemplo', 'creadoPor', 'editadoPor', 'editadoEn',
    'migrado', 'migradoEn', 'loteId', 'fecha', 'hora', 'cantidad', 'clasificacion', 'esMigrada',
    'porVerificar', 'supera100Individual', 'verificadoConfirmado', 'verificadoNota',
    'verificadoPor', 'verificadoEn', 'observaciones',
  ]),
  alimento_dia: new Set([
    'id', 'granjaId', 'dispositivoId', 'creadoEn', 'actualizadoEn', 'eliminadoEn',
    'autor', 'autorUid', 'serverUpdatedAt', 'esEjemplo', 'creadoPor', 'editadoPor', 'editadoEn',
    'migrado', 'migradoEn', 'loteId', 'fecha', 'hora', 'etapa', 'productoConcentradoId',
    'consumoModo', 'consumoCantidad', 'litrosAgua', 'observaciones',
  ]),
  aves_dia: new Set([
    'id', 'granjaId', 'dispositivoId', 'creadoEn', 'actualizadoEn', 'eliminadoEn',
    'autor', 'autorUid', 'serverUpdatedAt', 'esEjemplo', 'creadoPor', 'editadoPor', 'editadoEn',
    'migrado', 'migradoEn', 'tipoRegistro', 'loteId', 'fecha', 'mortalidad', 'seleccion',
    'avesVendidasTrasladadas', 'litrosAgua', 'documentoEntradaAlimento', 'bultosEntran',
    'consumoModo', 'consumoCantidad', 'productoConcentradoId', 'bultosTrasladados',
    'huevosProducidos', 'descarteCantidad', 'descarteComprador', 'pesoPromedioG',
    'uniformidadPct', 'observaciones', 'diaVida', 'fechaEjecutada', 'descripcion', 'via',
    'dosisPedir', 'proveedorEjecutante', 'identificacionProducto', 'jornales',
    'categoria', 'tipoMovimiento', 'cantidad', 'numeroDocumento',
  ]),
  movimientos_huevo: MOVIMIENTO_HUEVO_KEYS,
  movimientos_concentrado: new Set([
    'id', 'granjaId', 'dispositivoId', 'creadoEn', 'actualizadoEn', 'eliminadoEn',
    'autor', 'autorUid', 'serverUpdatedAt', 'esEjemplo', 'creadoPor', 'editadoPor', 'editadoEn',
    'migrado', 'migradoEn', 'tipoRegistro', 'nombre', 'fase', 'marca', 'kgPorBulto',
    'stockMinimoBultos', 'activo', 'fecha', 'productoId', 'tipo', 'cantidadBultos',
    'cantidadKg', 'proveedor', 'numeroFactura', 'precioPendiente', 'motivo',
    'conteoFisicoBultos', 'conteoFisicoKg', 'notas', 'origenLegacyKey',
  ]),
  cierres_dia: new Set([
    'id', 'granjaId', 'dispositivoId', 'creadoEn', 'actualizadoEn', 'eliminadoEn',
    'autor', 'autorUid', 'serverUpdatedAt', 'esEjemplo', 'creadoPor', 'editadoPor', 'editadoEn',
    'migrado', 'migradoEn', 'tipoCierre', 'fecha', 'confirmado', 'confirmadoPor', 'confirmadoEn',
    'sinVentas', 'saldoInicialHuevos', 'entraHoyHuevos', 'vendidoHoyHuevos',
    'otrasSalidasHoyHuevos', 'ajustesHoyHuevos', 'saldoFinalHuevos',
    'saldoFinalPorCalidad', 'saldoConcentradoPorProducto', 'notas',
    'loteId', 'cerrado', 'cerradoHora', 'cerradoPor', 'cerradoEn',
  ]),
  ventas: new Set([
    'id', 'granjaId', 'dispositivoId', 'creadoEn', 'actualizadoEn', 'eliminadoEn',
    'autor', 'autorUid', 'serverUpdatedAt', 'esEjemplo', 'creadoPor', 'editadoPor', 'editadoEn',
    'migrado', 'migradoEn', 'loteId', 'fecha', 'horaCreacion', 'clienteId', 'clienteNombre',
    'numeroFactura', 'serieDispositivo', 'numeroPendiente', 'items', 'totalHuevos',
    'estado', 'valorPendiente', 'motivoAnulacion', 'anuladaEn', 'anuladaPor',
    'reabiertaEn', 'reabiertaPor', 'motivoReapertura', 'notas', 'asignacionesLote',
  ]),
  ventas_valores: new Set([
    'id', 'granjaId', 'dispositivoId', 'creadoEn', 'actualizadoEn', 'eliminadoEn',
    'autor', 'autorUid', 'serverUpdatedAt', 'esEjemplo', 'creadoPor', 'editadoPor', 'editadoEn',
    'migrado', 'migradoEn', 'itemsPrecios', 'subtotalVentaCOP', 'descuentoCOP',
    'totalCobrarCOP', 'formaPago', 'valorPagadoInicialCOP', 'fechaLimitePago',
    'fechaCancelacion', 'estado',
  ]),
  abonos: new Set([
    'id', 'granjaId', 'dispositivoId', 'creadoEn', 'actualizadoEn', 'eliminadoEn',
    'autor', 'autorUid', 'serverUpdatedAt', 'esEjemplo', 'creadoPor', 'editadoPor', 'editadoEn',
    'migrado', 'migradoEn', 'ventaId', 'clienteId', 'loteId', 'numeroRecibo',
    'serieDispositivo', 'numeroPendiente', 'fecha', 'montoCOP', 'formaPago', 'notas',
  ]),
  precios: new Set([
    'id', 'granjaId', 'dispositivoId', 'creadoEn', 'actualizadoEn', 'eliminadoEn',
    'autor', 'autorUid', 'serverUpdatedAt', 'esEjemplo', 'creadoPor', 'editadoPor', 'editadoEn',
    'migrado', 'migradoEn', 'tipoPrecio', 'calidad', 'precioPorHuevoCOP', 'precioBandejaCOP',
    'precioDocenaCOP', 'precioAnteriorPorHuevoCOP', 'fechaVigencia', 'origen', 'notas',
    'clienteId', 'preciosEspeciales', 'valorResidualPct', 'semanasAmortizacion',
    'precioBandejaCostosCOP', 'precioKgAlimentoDefectoCOP', 'metodoCosteoHuevo',
  ]),
  gastos: new Set([
    'id', 'granjaId', 'dispositivoId', 'creadoEn', 'actualizadoEn', 'eliminadoEn',
    'autor', 'autorUid', 'serverUpdatedAt', 'esEjemplo', 'creadoPor', 'editadoPor', 'editadoEn',
    'migrado', 'migradoEn', 'tipoGastoDoc', 'fecha', 'categoriaId', 'nombrePersonalizado',
    'descripcion', 'valorCOP', 'proveedor', 'formaPago', 'loteIds', 'revisadoPorAdmin',
    'recurrenteOrigenId', 'frecuencia', 'proximoVencimiento', 'ultimaAplicacion', 'activo',
    'loteId', 'semana', 'esMensual', 'alistamiento', 'pollitas', 'alimentoManualOverride',
    'tratamientos', 'fumigacionDesinfeccion', 'laboratorioControlInmune', 'vacunasManualOverride',
    'manoObraNomina', 'horasExtras', 'manoObraTemporal', 'canonArriendoDepreciacion',
    'gasCalefaccion', 'gastosComunes', 'agua', 'electricidad', 'telefonoInternet', 'varios',
    'materiaPrima', 'gastosPersonal', 'honorarios', 'impuestos', 'arrendamientos',
    'serviciosPublicos', 'gastosLegales', 'mantenimientoReparaciones', 'adecuacionInstalaciones',
    'gastosViaje', 'depreciaciones', 'amortizacionManualOverride', 'vacunasMedicamentos',
    'bandejaManualOverride', 'mortalidadManualOverride', 'diversos', 'observaciones',
    'preciosPorTipo', 'cantidadesOverride', 'avesDescarteCantidad', 'avesDescartePrecioUnit',
    'movimientoId', 'precioPorBultoCOP', 'totalCOP', 'valorVentaCOP', 'valorPorBulto',
    'descartePrecioPromedio', 'costoLote', 'valorVentaSacosCOP', 'vendidoCOP',
    'ingresadoCOP', 'porCobrarCOP', 'categoriasGastoConfig', 'sugerenciasGastoOtro',
  ]),
  clientes: new Set([
    'id', 'granjaId', 'dispositivoId', 'creadoEn', 'actualizadoEn', 'eliminadoEn',
    'autor', 'autorUid', 'serverUpdatedAt', 'esEjemplo', 'creadoPor', 'editadoPor', 'editadoEn',
    'migrado', 'migradoEn', 'nombre', 'telefono', 'notas',
  ]),
  alertas: new Set([
    'id', 'granjaId', 'dispositivoId', 'creadoEn', 'actualizadoEn', 'eliminadoEn',
    'autor', 'autorUid', 'serverUpdatedAt', 'esEjemplo', 'creadoPor', 'editadoPor', 'editadoEn',
    'migrado', 'migradoEn', 'loteId', 'fecha', 'tipo', 'nivel', 'valorActual', 'valorBase10d',
    'valorEsperado', 'valorGuia', 'caidaPuntos', 'desviacionPct', 'diasBaseUsados', 'checklist',
    'estado', 'accionTomada', 'accionFecha', 'accionResponsable', 'seguimientoResultado',
    'seguimientoDetalle',
  ]),
  contadores: new Set([
    'id', 'granjaId', 'dispositivoId', 'creadoEn', 'actualizadoEn', 'eliminadoEn',
    'autor', 'autorUid', 'serverUpdatedAt', 'creadoPor', 'editadoPor', 'editadoEn',
    'migrado', 'migradoEn', 'siguienteNumero',
  ]),
  resumenes_semana: new Set([
    'id', 'granjaId', 'dispositivoId', 'creadoEn', 'actualizadoEn', 'eliminadoEn',
    'autor', 'autorUid', 'serverUpdatedAt', 'esEjemplo', 'creadoPor', 'editadoPor', 'editadoEn',
    'migrado', 'migradoEn', 'loteId', 'etapa', 'semana', 'huevosTotales', 'consumoKg',
    'mortalidad', 'seleccion', 'avesFinalSemana', 'pesoPromedioG', 'pctPosturaPromedio',
    'diasRegistrados', 'fechaInicio', 'fechaFin',
  ]),
  guias: new Set([
    'id', 'granjaId', 'dispositivoId', 'creadoEn', 'actualizadoEn', 'eliminadoEn',
    'autor', 'autorUid', 'serverUpdatedAt', 'creadoPor', 'editadoPor', 'editadoEn',
    'migrado', 'migradoEn', 'lineaGenetica', 'levante', 'produccion',
  ]),
  historial_cambios: new Set([
    'id', 'granjaId', 'dispositivoId', 'creadoEn', 'actualizadoEn', 'eliminadoEn',
    'autor', 'autorUid', 'serverUpdatedAt', 'creadoPor', 'editadoPor', 'editadoEn',
    'migrado', 'migradoEn', 'fecha', 'hora', 'fechaHoraISO', 'autorNombre', 'autorRol',
    'accion', 'tipoDato', 'registroTabla', 'registroId', 'loteId', 'loteNombre',
    'resumenCorto', 'detalleCompleto', 'valorAnterior', 'valorNuevo', 'contieneDinero',
  ]),
  historial_cambios_admin: new Set([
    'id', 'granjaId', 'dispositivoId', 'creadoEn', 'actualizadoEn', 'eliminadoEn',
    'autor', 'autorUid', 'serverUpdatedAt', 'creadoPor', 'editadoPor', 'editadoEn',
    'migrado', 'migradoEn', 'fecha', 'hora', 'fechaHoraISO', 'autorNombre', 'autorRol',
    'accion', 'tipoDato', 'registroTabla', 'registroId', 'loteId', 'loteNombre',
    'resumenCorto', 'detalleCompleto', 'valorAnterior', 'valorNuevo', 'contieneDinero',
  ]),
  members: new Set([
    'id', 'granjaId', 'email', 'nombre', 'rol', 'uid', 'activo',
    'creadoEn', 'actualizadoEn', 'eliminadoEn', 'autor', 'autorUid', 'serverUpdatedAt',
    'creadoPor', 'editadoPor', 'editadoEn',
  ]),
};

function isFiniteNum(val: unknown): val is number {
  return typeof val === 'number' && Number.isFinite(val);
}

function isStrLen(val: unknown, maxLen: number): boolean {
  return typeof val === 'string' && val.length <= maxLen;
}

function isNonEmptyStrLen(val: unknown, maxLen: number): boolean {
  return typeof val === 'string' && val.length >= 1 && val.length <= maxLen;
}

function isNullableStrLen(val: unknown, maxLen: number): boolean {
  return val === null || (typeof val === 'string' && val.length <= maxLen);
}

function isValidCalendarYMD(y: number, m: number, d: number): boolean {
  if (y < 1900 || y > 2150 || m < 1 || m > 12 || d < 1 || d > 31) return false;
  const dt = new Date(Date.UTC(y, m - 1, d));
  return (
    dt.getUTCFullYear() === y &&
    dt.getUTCMonth() === m - 1 &&
    dt.getUTCDate() === d
  );
}

/**
 * Normaliza fechas antiguas conservando la fecha original (ISO completo, YYYY/MM/DD, DD/MM/YYYY, Date)
 * y solo usa fallback cuando el valor es vacío o irrecuperable.
 */
export function normalizeDatePreservingOriginal(
  val: unknown,
  fallback = todayISO()
): string {
  if (val instanceof Date && !Number.isNaN(val.getTime())) {
    return val.toISOString().slice(0, 10);
  }
  const s = typeof val === 'string' ? val.trim() : '';
  if (!s) return fallback;
  if (DATE_YYYY_MM_DD_RE.test(s)) {
    const [y, m, d] = s.split('-').map(Number);
    if (isValidCalendarYMD(y, m, d)) return s;
  }
  // ISO timestamp: 2025-09-14T18:22:00.000Z or 2025-09-14 18:22
  const isoPrefix = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})(?:[T\s].*)?$/);
  if (isoPrefix) {
    const y = Number(isoPrefix[1]);
    const m = Number(isoPrefix[2]);
    const d = Number(isoPrefix[3]);
    if (isValidCalendarYMD(y, m, d)) {
      return `${String(y).padStart(4, '0')}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    }
  }
  // YYYY/MM/DD
  const slashYmd = s.match(/^(\d{4})\/(\d{1,2})\/(\d{1,2})$/);
  if (slashYmd) {
    const y = Number(slashYmd[1]);
    const m = Number(slashYmd[2]);
    const d = Number(slashYmd[3]);
    if (isValidCalendarYMD(y, m, d)) {
      return `${String(y).padStart(4, '0')}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    }
  }
  // DD/MM/YYYY or DD-MM-YYYY (común en Excel o importaciones CO)
  const dmy = s.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/);
  if (dmy) {
    const d = Number(dmy[1]);
    const m = Number(dmy[2]);
    const y = Number(dmy[3]);
    if (isValidCalendarYMD(y, m, d)) {
      return `${String(y).padStart(4, '0')}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    }
  }
  return fallback;
}

export function normalizeNullableDatePreservingOriginal(val: unknown): string | null {
  if (val === null || val === undefined || val === '') return null;
  const normalized = normalizeDatePreservingOriginal(val, '');
  return DATE_YYYY_MM_DD_RE.test(normalized) ? normalized : null;
}

export function normalizeFormaPagoVenta(val: unknown): 'efectivo' | 'transferencia' | 'credito' {
  const s = typeof val === 'string' ? val.trim().toLowerCase() : '';
  if (s === 'transferencia' || s.includes('transf') || s === 'nequi' || s === 'daviplata') {
    return 'transferencia';
  }
  if (s === 'credito' || s === 'crédito' || s.includes('cred')) {
    return 'credito';
  }
  return 'efectivo';
}

export function inspectRawLocalRecordForIssues(params: {
  tableName: SyncTableName | 'config' | 'members';
  rawRecord: Record<string, unknown>;
  farmId: string;
}): RawLegacyInspection {
  const { tableName, rawRecord, farmId } = params;
  const issues: RuleValidationIssue[] = [];

  if (tableName === 'config') {
    return { hasIssues: false, issues: [] };
  }

  const checkCommonMeta = () => {
    const id = rawRecord.id;
    if (tableName === 'members') {
      const email = String(rawRecord.email || '').trim().toLowerCase();
      if (!email || !VALID_EMAIL_ID_RE.test(email) || email.length > 160) {
        issues.push({
          field: 'email',
          condition: 'isValidEmailId(email)',
          message: 'El correo del miembro falta o tiene formato inválido.',
          autoFixable: false,
        });
      }
    } else {
      if (typeof id !== 'string' || !VALID_ID_RE.test(id) || id.length > 140) {
        issues.push({
          field: 'id',
          condition: 'isValidId(id)',
          message: `ID local inválido o vacío ("${String(id ?? '')}").`,
          autoFixable: true,
        });
      }
    }

    if (rawRecord.granjaId !== farmId) {
      issues.push({
        field: 'granjaId',
        condition: 'data.granjaId == farmId',
        message: `granjaId local ("${String(rawRecord.granjaId ?? '')}") difiere de la granja activa ("${farmId}").`,
        autoFixable: true,
      });
    }
    if (typeof rawRecord.creadoEn !== 'string' || rawRecord.creadoEn.trim().length === 0 || rawRecord.creadoEn.length > 64) {
      issues.push({
        field: 'creadoEn',
        condition: 'isNonEmptyStr(creadoEn, 64)',
        message: 'Falta creadoEn o supera 64 caracteres.',
        autoFixable: true,
      });
    }
    if (typeof rawRecord.actualizadoEn !== 'string' || rawRecord.actualizadoEn.trim().length === 0 || rawRecord.actualizadoEn.length > 80) {
      issues.push({
        field: 'actualizadoEn',
        condition: 'isNonEmptyStr(actualizadoEn, 80)',
        message: 'Falta actualizadoEn o supera 80 caracteres.',
        autoFixable: true,
      });
    }
    if (typeof rawRecord.dispositivoId !== 'string' || rawRecord.dispositivoId.trim().length === 0 || rawRecord.dispositivoId.length > 80) {
      issues.push({
        field: 'dispositivoId',
        condition: 'isNonEmptyStr(dispositivoId, 80)',
        message: 'Falta dispositivoId o supera 80 caracteres.',
        autoFixable: true,
      });
    }
    if (typeof rawRecord.autor !== 'string' || rawRecord.autor.trim().length === 0 || rawRecord.autor.length > 120) {
      issues.push({
        field: 'autor',
        condition: 'isNonEmptyStr(autor, 120)',
        message: 'Falta autor o supera 120 caracteres.',
        autoFixable: true,
      });
    }
    if (rawRecord.eliminadoEn !== null && rawRecord.eliminadoEn !== undefined && (typeof rawRecord.eliminadoEn !== 'string' || rawRecord.eliminadoEn.length > 64)) {
      issues.push({
        field: 'eliminadoEn',
        condition: 'isNullableStr(eliminadoEn, 64)',
        message: 'eliminadoEn debe ser null o texto de máximo 64 caracteres.',
        autoFixable: true,
      });
    }
  };

  checkCommonMeta();

  if (
    tableName === 'clasificacionesHuevo' ||
    tableName === 'otrasSalidasHuevo' ||
    tableName === 'ajustesBodega' ||
    tableName === 'salidasHuevo' ||
    tableName === 'pedidosHuevo'
  ) {
    const fechaVal = tableName === 'pedidosHuevo' ? rawRecord.fechaEntrega : rawRecord.fecha;
    if (typeof fechaVal !== 'string' || !DATE_YYYY_MM_DD_RE.test(fechaVal.trim())) {
      issues.push({
        field: tableName === 'pedidosHuevo' ? 'fechaEntrega' : 'fecha',
        condition: 'isDateStr(fecha)',
        message: `Fecha "${String(fechaVal ?? '')}" no tiene formato exacto YYYY-MM-DD.`,
        autoFixable: true,
      });
    }
    if (rawRecord.observaciones !== undefined && (typeof rawRecord.observaciones !== 'string' || rawRecord.observaciones.length > 500)) {
      issues.push({
        field: 'observaciones',
        condition: 'isStr(observaciones, 500)',
        message: 'observaciones falta como texto o supera 500 caracteres.',
        autoFixable: true,
      });
    }
    if (rawRecord.notas !== undefined && (typeof rawRecord.notas !== 'string' || rawRecord.notas.length > 500)) {
      issues.push({
        field: 'notas',
        condition: 'isStr(notas, 500)',
        message: 'notas falta como texto o supera 500 caracteres.',
        autoFixable: true,
      });
    }
  } else if (tableName === 'lotes') {
    if (!rawRecord.pesosHuevoConfig || typeof rawRecord.pesosHuevoConfig !== 'object' || Array.isArray(rawRecord.pesosHuevoConfig)) {
      issues.push({
        field: 'pesosHuevoConfig',
        condition: 'data.pesosHuevoConfig is map',
        message: 'Falta pesosHuevoConfig (mapa obligatorio en firestore.rules).',
        autoFixable: true,
      });
    }
    if (!isNonEmptyStrLen(rawRecord.lineaGenetica, 60)) {
      issues.push({
        field: 'lineaGenetica',
        condition: 'isNonEmptyStr(lineaGenetica, 60)',
        message: 'Falta lineaGenetica o supera 60 caracteres.',
        autoFixable: true,
      });
    }
    if (!isNonEmptyStrLen(rawRecord.numeroLote, 80)) {
      issues.push({
        field: 'numeroLote',
        condition: 'isNonEmptyStr(numeroLote, 80)',
        message: 'Falta numeroLote o supera 80 caracteres.',
        autoFixable: true,
      });
    }
    if (typeof rawRecord.fechaNacimiento !== 'string' || !DATE_YYYY_MM_DD_RE.test(rawRecord.fechaNacimiento)) {
      issues.push({
        field: 'fechaNacimiento',
        condition: 'isDateStr(fechaNacimiento)',
        message: 'fechaNacimiento no tiene formato YYYY-MM-DD.',
        autoFixable: true,
      });
    }
  } else if (tableName === 'ventasHuevo') {
    const items = Array.isArray(rawRecord.items) ? rawRecord.items : [];
    if (items.length === 0) {
      issues.push({
        field: 'items',
        condition: 'data.items.size() >= 1',
        message: 'La venta no tiene ítems de huevo (items vacío).',
        autoFixable: false,
      });
    }
    if (items.length > 30) {
      issues.push({
        field: 'items',
        condition: 'data.items.size() <= 30',
        message: `La venta tiene ${items.length} ítems (límite 30 en la nube).`,
        autoFixable: true,
      });
    }
    if (!rawRecord.valorPendiente && !['efectivo', 'transferencia', 'credito'].includes(String(rawRecord.formaPago || ''))) {
      issues.push({
        field: 'formaPago',
        condition: "formaPago in ['efectivo', 'transferencia', 'credito']",
        message: `formaPago "${String(rawRecord.formaPago ?? '')}" no coincide con el catálogo permitido.`,
        autoFixable: true,
      });
    }
  } else if (tableName === 'cobrosAbono') {
    if (!isNonEmptyStrLen(rawRecord.ventaId, 140) || !VALID_ID_RE.test(String(rawRecord.ventaId || ''))) {
      issues.push({
        field: 'ventaId',
        condition: 'isValidId(ventaId)',
        message: 'Falta ventaId válido en el abono.',
        autoFixable: false,
      });
    }
    if (!['efectivo', 'transferencia'].includes(String(rawRecord.formaPago || ''))) {
      issues.push({
        field: 'formaPago',
        condition: "formaPago in ['efectivo', 'transferencia']",
        message: `formaPago "${String(rawRecord.formaPago ?? '')}" inválido para abono.`,
        autoFixable: true,
      });
    }
  } else if (tableName === 'recogidasHuevo') {
    if (typeof rawRecord.verificadoNota === 'string' && rawRecord.verificadoNota.length > 300) {
      issues.push({
        field: 'verificadoNota',
        condition: 'isStr(verificadoNota, 300)',
        message: 'verificadoNota supera 300 caracteres.',
        autoFixable: true,
      });
    }
    if (typeof rawRecord.observaciones === 'string' && rawRecord.observaciones.length > 400) {
      issues.push({
        field: 'observaciones',
        condition: 'isStr(observaciones, 400)',
        message: 'observaciones supera 400 caracteres.',
        autoFixable: true,
      });
    }
  }

  return {
    hasIssues: issues.length > 0,
    issues,
  };
}

export function validatePayloadAgainstFirestoreRules(params: {
  path: string;
  payload: Record<string, unknown>;
  farmId: string;
  autorUid: string;
  rol: RolUsuario;
  existingCloudDoc?: Record<string, unknown> | null;
}): RuleValidationResult {
  const { path, payload, farmId, autorUid, rol, existingCloudDoc } = params;
  const segs = path.split('/');
  const collection = segs[0] || '';
  const docId = segs[1] || '';
  const issues: RuleValidationIssue[] = [];
  let blockedByRole = false;
  let alreadyImmutableInCloud = false;
  const isAdmin = rol === 'Administrador';

  const addIssue = (field: string, condition: string, message: string, autoFixable = true) => {
    issues.push({ field, condition, message, autoFixable });
  };

  if (collection !== 'members') {
    if (!isNonEmptyStrLen(docId, 140) || !VALID_ID_RE.test(docId)) {
      addIssue('docId', 'isValidId(docId)', `ID del documento "${docId}" no cumple ^[a-zA-Z0-9_-]+$.`, false);
    }
  } else if (!isNonEmptyStrLen(docId, 160) || !VALID_EMAIL_ID_RE.test(docId)) {
    addIssue('docId', 'isValidEmailId(memberId)', `ID de miembro "${docId}" no es un correo válido.`, false);
  }

  // Verificar allow update: if false en historiales
  if (
    existingCloudDoc &&
    (collection === 'historial_cambios' || collection === 'historial_cambios_admin')
  ) {
    alreadyImmutableInCloud = true;
    addIssue(
      'document',
      'allow update: if false',
      'Este registro de historial ya existe en la nube y las reglas prohíben sobrescribirlo (es inmutable).',
      false
    );
  }

  // Verificar isImmutableOnUpdate() cuando ya existe el doc en Firestore
  if (existingCloudDoc && !alreadyImmutableInCloud) {
    if (payload.id !== existingCloudDoc.id) {
      addIssue('id', 'incoming().id == existing().id', 'El id del documento no coincide con el existente en la nube.', false);
    }
    if (payload.granjaId !== existingCloudDoc.granjaId) {
      addIssue(
        'granjaId',
        'incoming().granjaId == existing().granjaId',
        `granjaId ("${String(payload.granjaId)}") difiere del existente en la nube ("${String(existingCloudDoc.granjaId)}").`,
        true
      );
    }
    if (payload.creadoEn !== existingCloudDoc.creadoEn) {
      addIssue(
        'creadoEn',
        'incoming().creadoEn == existing().creadoEn',
        `creadoEn local ("${String(payload.creadoEn)}") difiere del creadoEn ya guardado en la nube ("${String(existingCloudDoc.creadoEn)}").`,
        true
      );
    }
  }

  // Validación allowlist de claves (hasOnly)
  const allowedKeys = COLLECTION_ALLOWLIST_KEYS[collection];
  if (allowedKeys) {
    for (const k of Object.keys(payload)) {
      if (!allowedKeys.has(k)) {
        addIssue(k, `keys().hasOnly(...) en ${collection}`, `Campo no permitido por firestore.rules: "${k}".`, true);
      }
    }
  }

  // Validar hasValidSyncBase (todas excepto members)
  if (collection !== 'members') {
    const baseRequired = [
      'id', 'granjaId', 'dispositivoId', 'creadoEn', 'actualizadoEn',
      'eliminadoEn', 'autor', 'autorUid', 'serverUpdatedAt',
    ];
    for (const k of baseRequired) {
      if (!(k in payload)) {
        addIssue(k, 'hasValidSyncBase hasAll', `Falta el campo base obligatorio "${k}".`, true);
      }
    }
    if (!isNonEmptyStrLen(payload.id, 140) || !VALID_ID_RE.test(String(payload.id ?? ''))) {
      addIssue('id', 'isValidId(data.id)', 'Campo "id" inválido.', true);
    }
    if (payload.granjaId !== farmId) {
      addIssue('granjaId', 'data.granjaId == farmId', `granjaId debe ser "${farmId}".`, true);
    }
    if (!isNonEmptyStrLen(payload.dispositivoId, 80)) {
      addIssue('dispositivoId', 'isNonEmptyStr(dispositivoId, 80)', 'dispositivoId vacío o mayor a 80 caracteres.', true);
    }
    if (!isNonEmptyStrLen(payload.creadoEn, 64)) {
      addIssue('creadoEn', 'isNonEmptyStr(creadoEn, 64)', 'creadoEn vacío o mayor a 64 caracteres.', true);
    }
    if (!isNonEmptyStrLen(payload.actualizadoEn, 80)) {
      addIssue('actualizadoEn', 'isNonEmptyStr(actualizadoEn, 80)', 'actualizadoEn vacío o mayor a 80 caracteres.', true);
    }
    if (!isNullableStrLen(payload.eliminadoEn, 64)) {
      addIssue('eliminadoEn', 'isNullableStr(eliminadoEn, 64)', 'eliminadoEn debe ser null o texto <= 64 caracteres.', true);
    }
    if (!isNonEmptyStrLen(payload.autor, 120)) {
      addIssue('autor', 'isNonEmptyStr(autor, 120)', 'autor vacío o mayor a 120 caracteres.', true);
    }
    if ('creadoPor' in payload && !isNullableStrLen(payload.creadoPor, 120)) {
      addIssue('creadoPor', 'isNullableStr(creadoPor, 120)', 'creadoPor supera 120 caracteres o no es texto/null.', true);
    }
    if ('editadoPor' in payload && !isNullableStrLen(payload.editadoPor, 120)) {
      addIssue('editadoPor', 'isNullableStr(editadoPor, 120)', 'editadoPor supera 120 caracteres o no es texto/null.', true);
    }
    if ('editadoEn' in payload && !isNullableStrLen(payload.editadoEn, 64)) {
      addIssue('editadoEn', 'isNullableStr(editadoEn, 64)', 'editadoEn supera 64 caracteres o no es texto/null.', true);
    }
    if (payload.autorUid !== autorUid) {
      addIssue('autorUid', 'data.autorUid == request.auth.uid', 'autorUid no coincide con el usuario autenticado.', true);
    }
    if (!payload.serverUpdatedAt) {
      addIssue('serverUpdatedAt', 'data.serverUpdatedAt == request.time', 'Falta marca serverTimestamp().', true);
    }
    if ('esEjemplo' in payload && typeof payload.esEjemplo !== 'boolean') {
      addIssue('esEjemplo', 'data.esEjemplo is bool', 'esEjemplo debe ser booleano.', true);
    }
    if ('migrado' in payload && typeof payload.migrado !== 'boolean') {
      addIssue('migrado', 'data.migrado is bool', 'migrado debe ser booleano.', true);
    }
    if ('migradoEn' in payload && !isNullableStrLen(payload.migradoEn, 64)) {
      addIssue('migradoEn', 'isNullableStr(migradoEn, 64)', 'migradoEn debe ser null o texto <= 64 caracteres.', true);
    }
  }

  // Validación por colección + permisos por rol
  switch (collection) {
    case 'movimientos_huevo': {
      const tipo = payload.tipoMovimiento;
      if (!['clasificacion', 'otra_salida', 'ajuste', 'pedido', 'legacy_salida'].includes(String(tipo))) {
        addIssue('tipoMovimiento', 'tipoMovimiento enum', `tipoMovimiento inválido ("${String(tipo)}").`, false);
      }
      if ('fecha' in payload && (typeof payload.fecha !== 'string' || !DATE_YYYY_MM_DD_RE.test(payload.fecha))) {
        addIssue('fecha', 'isDateStr(data.fecha)', `Fecha "${String(payload.fecha)}" no cumple YYYY-MM-DD.`, true);
      }
      if ('observaciones' in payload && !isStrLen(payload.observaciones, 500)) {
        addIssue('observaciones', 'isStr(observaciones, 500)', 'observaciones debe ser texto <= 500 caracteres (no null).', true);
      }
      if ('notas' in payload && !isStrLen(payload.notas, 500)) {
        addIssue('notas', 'isStr(notas, 500)', 'notas debe ser texto <= 500 caracteres (no null).', true);
      }
      if (!isAdmin && !['clasificacion', 'otra_salida'].includes(String(tipo))) {
        blockedByRole = true;
        addIssue('rol', 'isFarmAdmin || clasificacion/otra_salida', `Un Operario no puede subir movimientos tipo "${String(tipo)}".`, false);
      }
      if (
        existingCloudDoc &&
        !isAdmin &&
        (String(existingCloudDoc.tipoMovimiento) !== String(tipo) ||
          !['clasificacion', 'otra_salida'].includes(String(existingCloudDoc.tipoMovimiento)))
      ) {
        blockedByRole = true;
        addIssue('tipoMovimiento', 'Operario no puede cambiar tipoMovimiento en actualización', 'Operario no puede modificar este tipo de movimiento.', false);
      }
      break;
    }

    case 'recogidas': {
      for (const reqKey of ['loteId', 'fecha', 'hora', 'cantidad']) {
        if (!(reqKey in payload)) addIssue(reqKey, 'hasAll recogidas', `Falta "${reqKey}".`, true);
      }
      if (!isNonEmptyStrLen(payload.loteId, 140) || !VALID_ID_RE.test(String(payload.loteId ?? ''))) {
        addIssue('loteId', 'isValidId(loteId)', 'loteId inválido.', false);
      }
      if (typeof payload.fecha !== 'string' || !DATE_YYYY_MM_DD_RE.test(payload.fecha)) {
        addIssue('fecha', 'isDateStr(fecha)', `Fecha inválida: "${String(payload.fecha)}".`, true);
      }
      if (!isStrLen(payload.hora, 10)) {
        addIssue('hora', 'isStr(hora, 10)', 'hora supera 10 caracteres.', true);
      }
      if (!isFiniteNum(payload.cantidad) || payload.cantidad < 0 || payload.cantidad > 2000000) {
        addIssue('cantidad', '0 <= cantidad <= 2000000', 'cantidad fuera de rango o no numérica.', true);
      }
      if ('verificadoNota' in payload && !isStrLen(payload.verificadoNota, 300)) {
        addIssue('verificadoNota', 'isStr(verificadoNota, 300)', 'verificadoNota supera 300 caracteres.', true);
      }
      if ('observaciones' in payload && !isStrLen(payload.observaciones, 400)) {
        addIssue('observaciones', 'isStr(observaciones, 400)', 'observaciones supera 400 caracteres.', true);
      }
      if (existingCloudDoc && !isAdmin) {
        if (existingCloudDoc.autorUid !== autorUid) {
          blockedByRole = true;
          addIssue('autorUid', 'existing().autorUid == request.auth.uid', 'El Operario solo puede editar sus propias recogidas.', false);
        }
        if (payload.fecha !== existingCloudDoc.fecha) {
          blockedByRole = true;
          addIssue('fecha', 'incoming().fecha == existing().fecha', 'El Operario no puede cambiar la fecha de una recogida ya subida.', false);
        }
        const operarioAllowedKeys = new Set([
          'hora', 'cantidad', 'clasificacion', 'porVerificar', 'supera100Individual',
          'verificadoConfirmado', 'verificadoNota', 'verificadoPor', 'verificadoEn',
          'observaciones', 'eliminadoEn', 'actualizadoEn', 'dispositivoId', 'autor',
          'autorUid', 'serverUpdatedAt', 'creadoPor', 'editadoPor', 'editadoEn',
        ]);
        for (const k of Object.keys(payload)) {
          if (
            JSON.stringify(payload[k]) !== JSON.stringify(existingCloudDoc[k]) &&
            !operarioAllowedKeys.has(k)
          ) {
            blockedByRole = true;
            addIssue(k, 'Operario affectedKeys.hasOnly(...)', `El Operario no puede cambiar "${k}" al actualizar una recogida.`, false);
          }
        }
      }
      break;
    }

    case 'alimento_dia': {
      const expectedId = `${String(payload.loteId ?? '')}_${String(payload.fecha ?? '')}`;
      if (docId !== expectedId) {
        addIssue('id', 'alimentoId == loteId + "_" + fecha', `ID "${docId}" debe ser "${expectedId}".`, true);
      }
      if (!isNonEmptyStrLen(payload.loteId, 140) || !VALID_ID_RE.test(String(payload.loteId ?? ''))) {
        addIssue('loteId', 'isValidId(loteId)', 'loteId inválido.', false);
      }
      if (typeof payload.fecha !== 'string' || !DATE_YYYY_MM_DD_RE.test(payload.fecha)) {
        addIssue('fecha', 'isDateStr(fecha)', 'Fecha inválida.', true);
      }
      if (!isStrLen(payload.hora, 10)) {
        addIssue('hora', 'isStr(hora, 10)', 'hora supera 10 caracteres.', true);
      }
      if (!['levante', 'produccion'].includes(String(payload.etapa))) {
        addIssue('etapa', "etapa in ['levante', 'produccion']", 'etapa inválida.', true);
      }
      if (!['bultos', 'kg'].includes(String(payload.consumoModo))) {
        addIssue('consumoModo', "consumoModo in ['bultos', 'kg']", 'consumoModo inválido.', true);
      }
      if (!isFiniteNum(payload.consumoCantidad) || payload.consumoCantidad < 0 || payload.consumoCantidad > 100000) {
        addIssue('consumoCantidad', '0 <= consumoCantidad <= 100000', 'consumoCantidad inválido o fuera de rango.', true);
      }
      if (!isFiniteNum(payload.litrosAgua) || payload.litrosAgua < 0 || payload.litrosAgua > 500000) {
        addIssue('litrosAgua', '0 <= litrosAgua <= 500000', 'litrosAgua inválido o fuera de rango.', true);
      }
      if (!isStrLen(payload.observaciones, 500)) {
        addIssue('observaciones', 'isStr(observaciones, 500)', 'observaciones falta o supera 500 caracteres.', true);
      }
      break;
    }

    case 'aves_dia': {
      if (!['levante', 'produccion', 'manejo', 'movimiento_inventario'].includes(String(payload.tipoRegistro))) {
        addIssue('tipoRegistro', 'tipoRegistro enum', 'tipoRegistro inválido.', false);
      }
      if (!isNonEmptyStrLen(payload.loteId, 140) || !VALID_ID_RE.test(String(payload.loteId ?? ''))) {
        addIssue('loteId', 'isValidId(loteId)', 'loteId inválido.', false);
      }
      if ('fecha' in payload && (typeof payload.fecha !== 'string' || !DATE_YYYY_MM_DD_RE.test(payload.fecha))) {
        addIssue('fecha', 'isDateStr(fecha)', 'Fecha inválida.', true);
      }
      if ('observaciones' in payload && !isStrLen(payload.observaciones, 500)) {
        addIssue('observaciones', 'isStr(observaciones, 500)', 'observaciones inválida.', true);
      }
      break;
    }

    case 'lotes': {
      if (!isAdmin) {
        blockedByRole = true;
        addIssue('rol', 'isFarmAdmin', 'Solo el Administrador puede guardar lotes.', false);
      }
      const req = [
        'razonSocial', 'lineaGenetica', 'numeroLote', 'fechaNacimiento',
        'pollitasRecibidas', 'directorProduccion', 'granjaLevante', 'granjaProduccion',
        'localizacion', 'altitud', 'numeroGalpon', 'tipoAlojamiento', 'programaLuz',
        'equipoComederosBebederos', 'marcaAlimento', 'presentacionAlimento',
        'semanaTrasladoProduccion', 'servicioTecnico', 'pesosHuevoConfig',
      ];
      for (const k of req) {
        if (!(k in payload)) addIssue(k, 'isValidLote hasAll', `Falta "${k}" en el lote.`, true);
      }
      if (!isStrLen(payload.razonSocial, 120)) addIssue('razonSocial', 'isStr(120)', 'razonSocial supera 120 caracteres.', true);
      if (!isNonEmptyStrLen(payload.lineaGenetica, 60)) addIssue('lineaGenetica', 'isNonEmptyStr(60)', 'lineaGenetica vacía o > 60.', true);
      if (!isNonEmptyStrLen(payload.numeroLote, 80)) addIssue('numeroLote', 'isNonEmptyStr(80)', 'numeroLote vacío o > 80.', true);
      if (typeof payload.fechaNacimiento !== 'string' || !DATE_YYYY_MM_DD_RE.test(payload.fechaNacimiento)) {
        addIssue('fechaNacimiento', 'isDateStr', 'fechaNacimiento inválida.', true);
      }
      if (!isFiniteNum(payload.pollitasRecibidas) || payload.pollitasRecibidas < 0 || payload.pollitasRecibidas > 1000000) {
        addIssue('pollitasRecibidas', '0..1000000', 'pollitasRecibidas fuera de rango.', true);
      }
      if (!isStrLen(payload.numeroGalpon, 40)) addIssue('numeroGalpon', 'isStr(40)', 'numeroGalpon supera 40 caracteres.', true);
      if (!payload.pesosHuevoConfig || typeof payload.pesosHuevoConfig !== 'object' || Array.isArray(payload.pesosHuevoConfig)) {
        addIssue('pesosHuevoConfig', 'pesosHuevoConfig is map', 'Falta pesosHuevoConfig.', true);
      }
      break;
    }

    case 'ventas': {
      const req = ['fecha', 'clienteId', 'clienteNombre', 'numeroFactura', 'items', 'totalHuevos', 'valorPendiente', 'notas'];
      for (const k of req) {
        if (!(k in payload)) addIssue(k, 'isValidVentaCantidad hasAll', `Falta "${k}".`, true);
      }
      if (typeof payload.fecha !== 'string' || !DATE_YYYY_MM_DD_RE.test(payload.fecha)) {
        addIssue('fecha', 'isDateStr(fecha)', 'Fecha inválida.', true);
      }
      if (!isNonEmptyStrLen(payload.clienteId, 100)) addIssue('clienteId', 'isNonEmptyStr(100)', 'clienteId inválido.', true);
      if (!isNonEmptyStrLen(payload.clienteNombre, 120)) addIssue('clienteNombre', 'isNonEmptyStr(120)', 'clienteNombre inválido.', true);
      if (!isNonEmptyStrLen(payload.numeroFactura, 60)) addIssue('numeroFactura', 'isNonEmptyStr(60)', 'numeroFactura inválido.', true);
      if (!Array.isArray(payload.items) || payload.items.length < 1 || payload.items.length > 30) {
        addIssue('items', '1 <= items.size() <= 30', 'items debe tener entre 1 y 30 líneas.', false);
      }
      if (!isFiniteNum(payload.totalHuevos) || payload.totalHuevos < 0 || payload.totalHuevos > 5000000) {
        addIssue('totalHuevos', '0..5000000', 'totalHuevos inválido.', true);
      }
      if (typeof payload.valorPendiente !== 'boolean') {
        addIssue('valorPendiente', 'is bool', 'valorPendiente debe ser booleano.', true);
      }
      if (!isStrLen(payload.notas, 500)) {
        addIssue('notas', 'isStr(notas, 500)', 'notas supera 500 caracteres.', true);
      }
      if (!isAdmin && payload.valorPendiente !== true) {
        blockedByRole = true;
        addIssue('valorPendiente', 'Operario valorPendiente == true', 'Un Operario solo puede subir ventas con valorPendiente=true.', false);
      }
      if (existingCloudDoc && !isAdmin) {
        blockedByRole = true;
        addIssue('rol', 'update solo Admin', 'Un Operario no puede editar ventas ya subidas.', false);
      }
      break;
    }

    case 'ventas_valores': {
      if (!isAdmin) {
        blockedByRole = true;
        addIssue('rol', 'isFarmAdmin', 'Solo el Administrador puede escribir valores monetarios de ventas.', false);
      }
      if (!Array.isArray(payload.itemsPrecios) || payload.itemsPrecios.length > 30) {
        addIssue('itemsPrecios', 'list <= 30', 'itemsPrecios inválido o > 30.', true);
      }
      for (const nKey of ['subtotalVentaCOP', 'descuentoCOP', 'totalCobrarCOP', 'valorPagadoInicialCOP']) {
        if (!isFiniteNum(payload[nKey]) || (payload[nKey] as number) < 0) {
          addIssue(nKey, `${nKey} >= 0`, `${nKey} debe ser número >= 0.`, true);
        }
      }
      if (!['efectivo', 'transferencia', 'credito'].includes(String(payload.formaPago))) {
        addIssue('formaPago', "['efectivo', 'transferencia', 'credito']", `formaPago inválido: "${String(payload.formaPago)}".`, true);
      }
      if ('fechaLimitePago' in payload && payload.fechaLimitePago !== null && (typeof payload.fechaLimitePago !== 'string' || !DATE_YYYY_MM_DD_RE.test(payload.fechaLimitePago))) {
        addIssue('fechaLimitePago', 'isNullableDateStr', 'fechaLimitePago inválida.', true);
      }
      if ('fechaCancelacion' in payload && payload.fechaCancelacion !== null && (typeof payload.fechaCancelacion !== 'string' || !DATE_YYYY_MM_DD_RE.test(payload.fechaCancelacion))) {
        addIssue('fechaCancelacion', 'isNullableDateStr', 'fechaCancelacion inválida.', true);
      }
      break;
    }

    case 'abonos': {
      if (!isAdmin) {
        blockedByRole = true;
        addIssue('rol', 'isFarmAdmin', 'Solo el Administrador puede registrar abonos.', false);
      }
      if (!isNonEmptyStrLen(payload.ventaId, 140) || !VALID_ID_RE.test(String(payload.ventaId ?? ''))) {
        addIssue('ventaId', 'isValidId(ventaId)', 'ventaId inválido.', false);
      }
      if (!isNonEmptyStrLen(payload.clienteId, 100)) {
        addIssue('clienteId', 'isNonEmptyStr(clienteId, 100)', 'clienteId inválido.', true);
      }
      if (typeof payload.fecha !== 'string' || !DATE_YYYY_MM_DD_RE.test(payload.fecha)) {
        addIssue('fecha', 'isDateStr(fecha)', 'Fecha inválida.', true);
      }
      if (!isFiniteNum(payload.montoCOP) || payload.montoCOP < 0 || payload.montoCOP > 1000000000) {
        addIssue('montoCOP', '0..1000000000', 'montoCOP inválido.', true);
      }
      if (!['efectivo', 'transferencia'].includes(String(payload.formaPago))) {
        addIssue('formaPago', "['efectivo', 'transferencia']", 'formaPago inválido.', true);
      }
      if (!isStrLen(payload.notas, 500)) {
        addIssue('notas', 'isStr(notas, 500)', 'notas supera 500 caracteres.', true);
      }
      break;
    }

    case 'precios':
    case 'gastos':
    case 'config':
    case 'guias': {
      if (!isAdmin) {
        blockedByRole = true;
        addIssue('rol', 'isFarmAdmin', `Solo el Administrador puede modificar "${collection}".`, false);
      }
      if (collection === 'config') {
        if (!isNonEmptyStrLen(payload.granjaNombre, 120)) {
          addIssue('granjaNombre', 'isNonEmptyStr(120)', 'granjaNombre inválido.', true);
        }
        if (!['guia', 'promedio_7_dias'].includes(String(payload.metodoProyeccionManana))) {
          addIssue('metodoProyeccionManana', 'enum', 'metodoProyeccionManana inválido.', true);
        }
        if (!['panales', 'huevos', 'docenas'].includes(String(payload.modoVistaBodega))) {
          addIssue('modoVistaBodega', 'enum', 'modoVistaBodega inválido.', true);
        }
      }
      if (collection === 'precios' && !['general', 'cliente_especial', 'parametros_costos'].includes(String(payload.tipoPrecio))) {
        addIssue('tipoPrecio', 'enum', 'tipoPrecio inválido.', false);
      }
      if (
        collection === 'gastos' &&
        ![
          'general', 'recurrente', 'costo_levante', 'costo_produccion',
          'venta_semanal', 'concentrado_valor', 'aves_valor', 'cierre_valor', 'categorias_config',
        ].includes(String(payload.tipoGastoDoc))
      ) {
        addIssue('tipoGastoDoc', 'enum', 'tipoGastoDoc inválido.', false);
      }
      break;
    }

    case 'movimientos_concentrado': {
      if (!['producto', 'movimiento'].includes(String(payload.tipoRegistro))) {
        addIssue('tipoRegistro', "['producto', 'movimiento']", 'tipoRegistro inválido.', false);
      }
      if ('fecha' in payload && (typeof payload.fecha !== 'string' || !DATE_YYYY_MM_DD_RE.test(payload.fecha))) {
        addIssue('fecha', 'isDateStr(fecha)', 'Fecha inválida.', true);
      }
      if ('notas' in payload && !isStrLen(payload.notas, 500)) {
        addIssue('notas', 'isStr(notas, 500)', 'notas supera 500 caracteres.', true);
      }
      if (!isAdmin) {
        if (existingCloudDoc) {
          blockedByRole = true;
          addIssue('rol', 'update solo Admin', 'Un Operario no puede editar concentrados ya subidos.', false);
        } else if (!(payload.tipoRegistro === 'movimiento' && payload.tipo === 'entrada' && payload.precioPendiente === true)) {
          blockedByRole = true;
          addIssue('rol', 'Operario solo entrada con precioPendiente', 'Un Operario solo puede crear entradas de concentrado sin precio.', false);
        }
      }
      break;
    }

    case 'cierres_dia': {
      if (!['bodega', 'recogida_lote'].includes(String(payload.tipoCierre))) {
        addIssue('tipoCierre', "['bodega', 'recogida_lote']", 'tipoCierre inválido.', false);
      }
      if (typeof payload.fecha !== 'string' || !DATE_YYYY_MM_DD_RE.test(payload.fecha)) {
        addIssue('fecha', 'isDateStr(fecha)', 'Fecha inválida.', true);
      }
      if (!isAdmin && payload.tipoCierre !== 'recogida_lote') {
        blockedByRole = true;
        addIssue('rol', 'Operario solo recogida_lote', 'Un Operario no puede guardar cierres de bodega.', false);
      }
      break;
    }

    case 'clientes': {
      if (!isNonEmptyStrLen(payload.nombre, 120)) addIssue('nombre', 'isNonEmptyStr(120)', 'nombre inválido.', true);
      if (!isStrLen(payload.telefono, 40)) addIssue('telefono', 'isStr(40)', 'telefono > 40.', true);
      if (!isStrLen(payload.notas, 400)) addIssue('notas', 'isStr(400)', 'notas > 400.', true);
      if (existingCloudDoc && !isAdmin) {
        blockedByRole = true;
        addIssue('rol', 'update solo Admin', 'Un Operario no puede editar clientes ya existentes.', false);
      }
      break;
    }

    case 'alertas': {
      if (!isNonEmptyStrLen(payload.loteId, 140) || !VALID_ID_RE.test(String(payload.loteId ?? ''))) {
        addIssue('loteId', 'isValidId(loteId)', 'loteId inválido.', false);
      }
      if (typeof payload.fecha !== 'string' || !DATE_YYYY_MM_DD_RE.test(payload.fecha)) {
        addIssue('fecha', 'isDateStr(fecha)', 'Fecha inválida.', true);
      }
      if (!['caida_postura', 'bajo_guia', 'consumo_alimento', 'mortalidad_alta'].includes(String(payload.tipo))) {
        addIssue('tipo', 'enum', 'tipo de alerta inválido.', false);
      }
      if (!['amarillo', 'rojo'].includes(String(payload.nivel))) {
        addIssue('nivel', "['amarillo', 'rojo']", 'nivel inválido.', true);
      }
      if (!['activa', 'atendida'].includes(String(payload.estado))) {
        addIssue('estado', "['activa', 'atendida']", 'estado inválido.', true);
      }
      if (!isFiniteNum(payload.valorActual) || !isFiniteNum(payload.diasBaseUsados)) {
        addIssue('valorActual', 'is number', 'valorActual y diasBaseUsados deben ser numéricos.', true);
      }
      if (!payload.checklist || typeof payload.checklist !== 'object' || Array.isArray(payload.checklist)) {
        addIssue('checklist', 'checklist is map', 'checklist debe ser mapa.', true);
      }
      if (existingCloudDoc && !isAdmin) {
        const opAlertKeys = new Set([
          'checklist', 'actualizadoEn', 'autor', 'autorUid', 'dispositivoId',
          'serverUpdatedAt', 'editadoPor', 'editadoEn',
        ]);
        for (const k of Object.keys(payload)) {
          if (
            JSON.stringify(payload[k]) !== JSON.stringify(existingCloudDoc[k]) &&
            !opAlertKeys.has(k)
          ) {
            blockedByRole = true;
            addIssue(k, 'Operario solo checklist', `Operario no puede cambiar "${k}" en una alerta existente.`, false);
          }
        }
      }
      break;
    }

    case 'resumenes_semana': {
      if (!isNonEmptyStrLen(payload.loteId, 140) || !VALID_ID_RE.test(String(payload.loteId ?? ''))) {
        addIssue('loteId', 'isValidId(loteId)', 'loteId inválido.', false);
      }
      if (!['levante', 'produccion'].includes(String(payload.etapa))) {
        addIssue('etapa', "['levante', 'produccion']", 'etapa inválida.', true);
      }
      if (!isFiniteNum(payload.semana) || payload.semana < 1 || payload.semana > 200) {
        addIssue('semana', '1..200', 'semana inválida.', true);
      }
      break;
    }

    case 'historial_cambios':
    case 'historial_cambios_admin': {
      const allowMoney = collection === 'historial_cambios_admin';
      if (allowMoney && !isAdmin) {
        blockedByRole = true;
        addIssue('rol', 'isFarmAdmin', 'Operario no puede escribir historial_cambios_admin.', false);
      }
      if (payload.eliminadoEn !== null) {
        addIssue('eliminadoEn', 'eliminadoEn == null', 'eliminadoEn debe ser null en historial.', true);
      }
      if (typeof payload.fecha !== 'string' || !DATE_YYYY_MM_DD_RE.test(payload.fecha)) {
        addIssue('fecha', 'isDateStr(fecha)', 'Fecha inválida.', true);
      }
      if (!isNonEmptyStrLen(payload.hora, 10)) addIssue('hora', 'isNonEmptyStr(10)', 'hora inválida.', true);
      if (!isNonEmptyStrLen(payload.fechaHoraISO, 64)) addIssue('fechaHoraISO', 'isNonEmptyStr(64)', 'fechaHoraISO inválido.', true);
      if (!isNonEmptyStrLen(payload.autorNombre, 120)) addIssue('autorNombre', 'isNonEmptyStr(120)', 'autorNombre inválido.', true);
      if (!['Administrador', 'Operario'].includes(String(payload.autorRol))) addIssue('autorRol', 'enum', 'autorRol inválido.', true);
      if (!['creo', 'edito', 'elimino'].includes(String(payload.accion))) addIssue('accion', 'enum', 'accion inválida.', false);
      if (!isNonEmptyStrLen(payload.resumenCorto, 300)) addIssue('resumenCorto', 'isNonEmptyStr(300)', 'resumenCorto inválido.', true);
      if (!isNonEmptyStrLen(payload.detalleCompleto, 800)) addIssue('detalleCompleto', 'isNonEmptyStr(800)', 'detalleCompleto inválido.', true);
      if (!allowMoney && (payload.contieneDinero !== false || ['abono', 'gasto', 'precio'].includes(String(payload.tipoDato)))) {
        addIssue('contieneDinero', 'contieneDinero == false', 'Movimiento con dinero no puede ir a historial_cambios.', false);
      }
      break;
    }

    case 'members': {
      if (!isAdmin) {
        blockedByRole = true;
        addIssue('rol', 'isFarmAdmin', 'Solo el Administrador puede crear o editar miembros.', false);
      }
      break;
    }
  }

  return {
    valid: issues.length === 0,
    collection,
    docId,
    path,
    issues,
    blockedByRole,
    alreadyImmutableInCloud,
  };
}

/**
 * Repara un payload saliente para cumplir firestore.rules SIN alterar cantidades,
 * calidades de huevo ni fechas originales recuperables.
 * Si el payload fue corregido o el registro original tenía fallos, marca `migrado: true`
 * (respetando la restricción de `affectedKeys` cuando un Operario actualiza recogidas/alertas).
 */
export function repairOutgoingPayloadForCloud(params: {
  path: string;
  payload: Record<string, unknown>;
  farmId: string;
  autorUid: string;
  rol: RolUsuario;
  rawIssues?: RuleValidationIssue[];
  existingCloudDoc?: Record<string, unknown> | null;
}): RepairPayloadResult {
  const { path, payload, farmId, autorUid, rol, rawIssues = [], existingCloudDoc } = params;
  const segs = path.split('/');
  const collection = segs[0] || '';
  const out: Record<string, unknown> = { ...payload };
  const repairReasons: string[] = [];
  const nowIso = new Date().toISOString();

  // 1. Inmutabilidad en actualizaciones: preservar granjaId y creadoEn existentes en la nube
  if (existingCloudDoc) {
    if (existingCloudDoc.granjaId && out.granjaId !== existingCloudDoc.granjaId) {
      out.granjaId = existingCloudDoc.granjaId;
      repairReasons.push('Se conservó granjaId original de la nube');
    }
    if (typeof existingCloudDoc.creadoEn === 'string' && existingCloudDoc.creadoEn && out.creadoEn !== existingCloudDoc.creadoEn) {
      out.creadoEn = existingCloudDoc.creadoEn;
      repairReasons.push('Se conservó creadoEn original de la nube');
    }
  }

  // 2. Eliminar claves fantasma no permitidas por hasOnly
  const allowKeys = COLLECTION_ALLOWLIST_KEYS[collection];
  if (allowKeys) {
    for (const key of Object.keys(out)) {
      if (!allowKeys.has(key)) {
        delete out[key];
        repairReasons.push(`Se removió campo no permitido "${key}"`);
      }
    }
  }

  // 3. Campos base obligatorios
  if (out.granjaId !== farmId) {
    out.granjaId = farmId;
    repairReasons.push('Se asignó granjaId activa');
  }
  if (out.autorUid !== autorUid) {
    out.autorUid = autorUid;
    repairReasons.push('Se actualizó autorUid al usuario actual');
  }
  if (!isNonEmptyStrLen(out.dispositivoId, 80)) {
    out.dispositivoId = String(out.dispositivoId || 'tel-migrado').trim().slice(0, 80) || 'tel-migrado';
    repairReasons.push('Se completó dispositivoId');
  }
  if (!isNonEmptyStrLen(out.creadoEn, 64)) {
    out.creadoEn = nowIso;
    repairReasons.push('Se completó creadoEn');
  }
  if (!isNonEmptyStrLen(out.actualizadoEn, 80)) {
    out.actualizadoEn = `${Date.now()}-0000-${String(out.dispositivoId).slice(0, 20)}`.slice(0, 80);
    repairReasons.push('Se completó actualizadoEn');
  }
  if (!isNullableStrLen(out.eliminadoEn, 64)) {
    out.eliminadoEn = typeof out.eliminadoEn === 'string' ? out.eliminadoEn.slice(0, 64) : null;
    repairReasons.push('Se ajustó eliminadoEn');
  }
  if (!isNonEmptyStrLen(out.autor, 120)) {
    out.autor = String(out.autor || 'Administrador').trim().slice(0, 120) || 'Administrador';
    repairReasons.push('Se completó autor');
  }

  // 4. Saneamiento específico por colección (conservando cantidades, calidades y fechas originales)
  if (collection === 'movimientos_huevo') {
    if ('fecha' in out) {
      const fixedDate = normalizeDatePreservingOriginal(out.fecha);
      if (fixedDate !== out.fecha) {
        out.fecha = fixedDate;
        repairReasons.push('Se normalizó fecha a YYYY-MM-DD conservando fecha original');
      }
    }
    if ('observaciones' in out && !isStrLen(out.observaciones, 500)) {
      out.observaciones = typeof out.observaciones === 'string' ? out.observaciones.slice(0, 500) : '';
      repairReasons.push('Se recortó/normalizó observaciones (máx 500)');
    }
    if ('notas' in out && !isStrLen(out.notas, 500)) {
      out.notas = typeof out.notas === 'string' ? out.notas.slice(0, 500) : '';
      repairReasons.push('Se recortó/normalizó notas (máx 500)');
    }
  } else if (collection === 'lotes') {
    if (!out.pesosHuevoConfig || typeof out.pesosHuevoConfig !== 'object' || Array.isArray(out.pesosHuevoConfig)) {
      out.pesosHuevoConfig = { ...DEFAULT_EGG_WEIGHTS };
      repairReasons.push('Se completó pesosHuevoConfig por defecto');
    }
    if (!isNonEmptyStrLen(out.lineaGenetica, 60)) {
      out.lineaGenetica = String(out.lineaGenetica || 'Isa Brown').slice(0, 60) || 'Isa Brown';
      repairReasons.push('Se completó lineaGenetica');
    }
    if (!isNonEmptyStrLen(out.numeroLote, 80)) {
      out.numeroLote = String(out.numeroLote || 'Lote 1').slice(0, 80) || 'Lote 1';
      repairReasons.push('Se completó numeroLote');
    }
    out.fechaNacimiento = normalizeDatePreservingOriginal(out.fechaNacimiento);
  } else if (collection === 'ventas_valores') {
    const fixedPago = normalizeFormaPagoVenta(out.formaPago);
    if (fixedPago !== out.formaPago) {
      out.formaPago = fixedPago;
      repairReasons.push(`Se normalizó formaPago a "${fixedPago}"`);
    }
  } else if (collection === 'abonos') {
    const fixedPago = out.formaPago === 'transferencia' ? 'transferencia' : 'efectivo';
    if (fixedPago !== out.formaPago) {
      out.formaPago = fixedPago;
      repairReasons.push(`Se normalizó formaPago a "${fixedPago}"`);
    }
  } else if (collection === 'recogidas') {
    if ('verificadoNota' in out && !isStrLen(out.verificadoNota, 300)) {
      out.verificadoNota = typeof out.verificadoNota === 'string' ? out.verificadoNota.slice(0, 300) : '';
      repairReasons.push('Se recortó verificadoNota (máx 300)');
    }
    if ('observaciones' in out && !isStrLen(out.observaciones, 400)) {
      out.observaciones = typeof out.observaciones === 'string' ? out.observaciones.slice(0, 400) : '';
      repairReasons.push('Se recortó observaciones (máx 400)');
    }
  } else if (collection === 'historial_cambios' || collection === 'historial_cambios_admin') {
    if (out.eliminadoEn !== null) {
      out.eliminadoEn = null;
      repairReasons.push('Se fijó eliminadoEn = null en historial');
    }
    if (!isNonEmptyStrLen(out.resumenCorto, 300)) {
      out.resumenCorto = String(out.resumenCorto || 'Cambio registrado').slice(0, 300) || 'Cambio registrado';
      repairReasons.push('Se ajustó resumenCorto');
    }
    if (!isNonEmptyStrLen(out.detalleCompleto, 800)) {
      out.detalleCompleto = String(out.detalleCompleto || 'Cambio registrado').slice(0, 800) || 'Cambio registrado';
      repairReasons.push('Se ajustó detalleCompleto');
    }
  }

  for (const r of rawIssues) {
    if (r.autoFixable) {
      const msg = r.message;
      if (!repairReasons.includes(msg)) repairReasons.push(msg);
    }
  }

  const wasRepaired = repairReasons.length > 0;
  const isOperarioRestrictedUpdate =
    rol !== 'Administrador' &&
    Boolean(existingCloudDoc) &&
    (collection === 'recogidas' || collection === 'alertas');

  if (wasRepaired && collection !== 'members' && !isOperarioRestrictedUpdate) {
    out.migrado = true;
    out.migradoEn = nowIso;
  }

  return {
    payload: out,
    wasRepaired,
    repairReasons,
  };
}
