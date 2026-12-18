// Utilidades puras para parseo, comparación contra la nube (solo lectura),
// resolución de conflictos, descarga de fallidos, consecutivos y cuadre de cartera.
import {
  ClienteHuevo,
  CobroAbono,
  EggWeightConfig,
  SyncTableName,
  TipoSalidaHuevo,
  VentaHuevo,
} from '../types/farm';
import {
  BodegaEstadoResult,
  CALIDADES_VENTA_HUEVO,
  TODAS_CATEGORIAS_HUEVO,
  computeCarteraPorCliente,
  computeVentasEstado,
  getCalidadLabel,
  isPendienteNumero,
} from './calculations';
import { formatCOP, todayISO } from './formatters';

export type BackupSyncTableName = Exclude<
  SyncTableName,
  'resumenesSemana' | 'historialCambios'
>;

export const BACKUP_TABLE_ORDER: BackupSyncTableName[] = [
  'lotes',
  'recogidasHuevo',
  'cierresRecogida',
  'registrosAlimentoDia',
  'registrosLevante',
  'registrosProduccion',
  'clasificacionesHuevo',
  'ventasHuevo',
  'cobrosAbono',
  'clientesHuevo',
  'preciosCalidad',
  'otrasSalidasHuevo',
  'ajustesBodega',
  'cierresDia',
  'pedidosHuevo',
  'salidasHuevo',
  'productosConcentrado',
  'movimientosConcentrado',
  'gastosGenerales',
  'gastosRecurrentes',
  'manejosSanitarios',
  'movimientosInventario',
  'costosLevante',
  'costosProduccion',
  'ventasSemanales',
  'alertasProductivas',
  'guiasGeneticas',
];

export const BACKUP_TABLE_LABELS: Record<BackupSyncTableName, string> = {
  lotes: 'Lotes',
  recogidasHuevo: 'Recogidas de huevo',
  cierresRecogida: 'Cierres de recogida',
  registrosAlimentoDia: 'Alimento del día',
  registrosLevante: 'Registros de levante',
  registrosProduccion: 'Registros de producción',
  clasificacionesHuevo: 'Clasificaciones de huevo',
  ventasHuevo: 'Ventas de huevo',
  cobrosAbono: 'Abonos y cobros',
  clientesHuevo: 'Clientes',
  preciosCalidad: 'Precios por calidad',
  otrasSalidasHuevo: 'Otras salidas de huevo',
  ajustesBodega: 'Ajustes de bodega',
  cierresDia: 'Cierres del día',
  pedidosHuevo: 'Pedidos de huevo',
  salidasHuevo: 'Salidas históricas',
  productosConcentrado: 'Productos concentrado',
  movimientosConcentrado: 'Movimientos concentrado',
  gastosGenerales: 'Gastos generales',
  gastosRecurrentes: 'Gastos recurrentes',
  manejosSanitarios: 'Manejos sanitarios',
  movimientosInventario: 'Inventarios (sacos/bandejas)',
  costosLevante: 'Costos semanales levante',
  costosProduccion: 'Costos semanales producción',
  ventasSemanales: 'Balance semanal',
  alertasProductivas: 'Alertas productivas',
  guiasGeneticas: 'Guías genéticas',
};

export type BackupRecordRaw = Record<string, unknown> & { id: string };
export type BackupCollectionsMap = Partial<Record<BackupSyncTableName, BackupRecordRaw[]>>;

export interface ParsedBackupSource {
  sourceType: 'json' | 'excel';
  fileName: string;
  exportedAt: string | null;
  sourceFarmId: string | null;
  collections: BackupCollectionsMap;
  totalRecords: number;
  warnings: string[];
}

export type BackupComparisonStatus =
  | 'equal_in_cloud'
  | 'different_in_cloud'
  | 'missing_in_cloud';

export interface BackupFieldDiff {
  field: string;
  label: string;
  cloudValue: string;
  backupValue: string;
}

export interface BackupRecordComparisonItem {
  key: string; // `${tableName}::${id}`
  tableName: BackupSyncTableName;
  tableLabel: string;
  id: string;
  status: BackupComparisonStatus;
  summaryTitle: string;
  summarySubtitle: string;
  fecha: string | null;
  backupRecord: BackupRecordRaw;
  cloudRecord: BackupRecordRaw | null;
  fieldDiffs: BackupFieldDiff[];
  /** Solo relevante cuando status === 'different_in_cloud': 'keep_cloud' por defecto */
  conflictChoice: 'keep_cloud' | 'use_backup';
  /** Si se importará al presionar "Importar lo que falta" */
  selectedToImport: boolean;
  /** Verdadero cuando es una recogida cuya única diferencia es la clasificación por calidad */
  isClassificationOnlyDiff?: boolean;
  /** Verdadero cuando al subir solo se deben parchar los campos de clasificación conservando el resto de la nube */
  classificationPatchOnly?: boolean;
}

export interface BackupCollectionSummaryRow {
  tableName: BackupSyncTableName;
  label: string;
  totalInBackup: number;
  equalCount: number;
  differentCount: number;
  missingCount: number;
}

export interface BackupComparisonResult {
  sourceType: 'json' | 'excel';
  fileName: string;
  exportedAt: string | null;
  comparedAt: string;
  summaries: BackupCollectionSummaryRow[];
  items: BackupRecordComparisonItem[];
  totals: {
    totalInBackup: number;
    equalCount: number;
    differentCount: number;
    missingCount: number;
    classificationRestorableCount: number;
  };
  warnings: string[];
}

const TRANSPORT_META_KEYS = new Set([
  'granjaId',
  'dispositivoId',
  'creadoEn',
  'actualizadoEn',
  'autorUid',
  'serverUpdatedAt',
  'creadoPor',
  'editadoPor',
  'editadoEn',
  'migrado',
  'migradoEn',
  'pendienteSubida',
  'autor',
]);

const FIELD_LABELS: Record<string, string> = {
  fecha: 'Fecha',
  hora: 'Hora',
  cantidad: 'Cantidad',
  huevosProducidos: 'Huevos producidos',
  AAAA: 'AAAA',
  AAA: 'AAA',
  AA: 'AA',
  A: 'A',
  B: 'B',
  C: 'C',
  Congolo: 'Congolo',
  revolturaGrande: 'Revoltura grande',
  revolturaMediana: 'Revoltura mediana',
  revolturaPequena: 'Revoltura pequeña',
  problemaColor: 'Problema color',
  problemaCascara: 'Problema cáscara',
  vencido: 'Vencido',
  roto: 'Roto',
  mortalidad: 'Mortalidad',
  seleccion: 'Selección',
  litrosAgua: 'Agua (L)',
  consumoCantidad: 'Consumo alimento',
  consumoModo: 'Modo consumo',
  pesoPromedioG: 'Peso ave (g)',
  uniformidadPct: 'Uniformidad (%)',
  clienteNombre: 'Cliente',
  numeroFactura: 'Factura N°',
  numeroRecibo: 'Recibo N°',
  totalHuevos: 'Total huevos',
  subtotalVentaCOP: 'Subtotal COP',
  descuentoCOP: 'Descuento COP',
  totalCobrarCOP: 'Total cobrar COP',
  valorPagadoInicialCOP: 'Pagado inicial COP',
  formaPago: 'Forma de pago',
  estado: 'Estado',
  montoCOP: 'Monto abono COP',
  calidad: 'Calidad',
  cantidadHuevos: 'Cantidad huevos',
  motivo: 'Motivo',
  conteoFisicoHuevos: 'Conteo físico (huevos)',
  diferenciaHuevos: 'Diferencia (huevos)',
  confirmado: 'Confirmado',
  vendidoCOP: 'Vendido COP',
  ingresadoCOP: 'Ingresado COP',
  porCobrarCOP: 'Por cobrar COP',
  cantidadBultos: 'Bultos',
  cantidadKg: 'Kilos',
  precioPorBultoCOP: 'Precio/bulto COP',
  totalCOP: 'Total COP',
  valorCOP: 'Valor COP',
  descripcion: 'Descripción',
  proveedor: 'Proveedor',
  observaciones: 'Observaciones',
  notas: 'Notas',
  eliminadoEn: 'Estado borrado',
  precioPorHuevoCOP: 'Precio huevo COP',
  precioBandejaCOP: 'Precio panal COP',
  fechaVigencia: 'Fecha vigencia',
  numeroLote: 'Número lote',
  pollitasRecibidas: 'Pollitas recibidas',
  clasificacion: 'Clasificación (calidades y sin clasificar)',
};

const RECOGIDA_OPTIONAL_BOOL_KEYS = new Set([
  'esMigrada',
  'porVerificar',
  'supera100Individual',
  'verificadoConfirmado',
  'esEjemplo',
]);

export function sanitizeRecogidaClasificacion(
  raw: unknown
): Partial<EggWeightConfig> | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const src = raw as Record<string, unknown>;
  const clean: Partial<EggWeightConfig> = {};
  let hasPositive = false;
  for (const cat of TODAS_CATEGORIAS_HUEVO) {
    const qty = Math.max(0, Math.round(Number(src[cat.key]) || 0));
    if (qty > 0) {
      clean[cat.key] = qty;
      hasPositive = true;
    }
  }
  return hasPositive ? clean : null;
}

export function sumRecogidaClasificados(raw: unknown): number {
  const clean = sanitizeRecogidaClasificacion(raw);
  if (!clean) return 0;
  let total = 0;
  for (const cat of TODAS_CATEGORIAS_HUEVO) {
    total += clean[cat.key] ?? 0;
  }
  return total;
}

export function formatRecogidaClasificacionDisplay(
  raw: unknown,
  cantidadTotal?: unknown
): string {
  const total = Math.max(0, Math.round(Number(cantidadTotal) || 0));
  const clean = sanitizeRecogidaClasificacion(raw);
  if (!clean) {
    return total > 0 ? `Sin clasificar (${total} h.)` : 'Sin clasificar';
  }
  const parts: string[] = [];
  let sum = 0;
  for (const cat of TODAS_CATEGORIAS_HUEVO) {
    const qty = clean[cat.key] ?? 0;
    if (qty > 0) {
      sum += qty;
      parts.push(`${cat.label}: ${qty}`);
    }
  }
  if (total > 0) {
    const sinClasif = Math.max(0, total - sum);
    return `${parts.join(', ')} · Sin clasificar: ${sinClasif} (total ${total} h.)`;
  }
  return `${parts.join(', ')} (${sum} clasif.)`;
}

function dedupeRecordsById(rows: unknown[]): BackupRecordRaw[] {
  const byId = new Map<string, BackupRecordRaw>();
  for (const item of rows) {
    if (!item || typeof item !== 'object' || Array.isArray(item)) continue;
    const rec = item as Record<string, unknown>;
    const rawId = rec.id !== undefined && rec.id !== null ? String(rec.id).trim() : '';
    if (!rawId) continue;
    byId.set(rawId, { ...rec, id: rawId });
  }
  return Array.from(byId.values());
}

export function parseJsonBackupPayload(
  text: string,
  fileName = 'respaldo.json'
): ParsedBackupSource {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new Error('El archivo JSON está dañado o no tiene un formato válido.');
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('El archivo JSON no corresponde a un respaldo de Ecohuevos.');
  }
  const obj = parsed as Record<string, unknown>;
  const collections: BackupCollectionsMap = {};
  let foundAnyArray = false;
  let totalRecords = 0;

  for (const tbl of BACKUP_TABLE_ORDER) {
    const raw = obj[tbl];
    if (Array.isArray(raw)) {
      foundAnyArray = true;
      const clean = dedupeRecordsById(raw);
      if (clean.length > 0) {
        collections[tbl] = clean;
        totalRecords += clean.length;
      }
    }
  }

  if (!foundAnyArray) {
    throw new Error(
      'Este JSON no contiene ninguna colección reconocida de lotes, recogidas, ventas o bodega.'
    );
  }

  const settingsObj =
    obj.settings && typeof obj.settings === 'object' && !Array.isArray(obj.settings)
      ? (obj.settings as Record<string, unknown>)
      : null;

  return {
    sourceType: 'json',
    fileName,
    exportedAt: obj.exportedAt ? String(obj.exportedAt) : null,
    sourceFarmId: settingsObj?.granjaId ? String(settingsObj.granjaId) : null,
    collections,
    totalRecords,
    warnings: [],
  };
}

function normalizeValueForCompare(v: unknown): unknown {
  if (v === undefined || v === null || v === '') return null;
  if (typeof v === 'number') {
    return Number.isFinite(v) ? Number(v.toFixed(4)) : null;
  }
  if (typeof v === 'boolean') return v;
  if (typeof v === 'string') return v.trim();
  if (Array.isArray(v)) {
    return v.map((item) => normalizeValueForCompare(item));
  }
  if (typeof v === 'object') {
    const obj = v as Record<string, unknown>;
    const sorted: Record<string, unknown> = {};
    for (const k of Object.keys(obj).sort()) {
      const nv = normalizeValueForCompare(obj[k]);
      if (nv !== null) sorted[k] = nv;
    }
    return sorted;
  }
  return v;
}

function formatValueForDisplay(field: string, val: unknown): string {
  if (val === undefined || val === null || val === '') return '—';
  if (typeof val === 'boolean') return val ? 'Sí' : 'No';
  if (typeof val === 'number') {
    if (field.endsWith('COP')) return formatCOP(val);
    return Number.isInteger(val) ? String(val) : val.toFixed(2);
  }
  if (typeof val === 'string') return val;
  if (Array.isArray(val)) {
    if (field === 'items') {
      return val
        .map((it) => {
          const item = it as Record<string, unknown>;
          return `${item.calidad ?? ''}: ${item.cantidad ?? 0} ${item.unidad === 'bandejas_30' ? 'pan.' : item.unidad === 'docenas' ? 'doc.' : 'h.'}`;
        })
        .join(', ');
    }
    return val.length === 0 ? '—' : `${val.length} elemento(s)`;
  }
  try {
    return JSON.stringify(val);
  } catch {
    return String(val);
  }
}

export function computeRecordFieldDiffs(
  tableName: BackupSyncTableName,
  cloudRec: BackupRecordRaw,
  backupRec: BackupRecordRaw
): BackupFieldDiff[] {
  const allKeys = new Set<string>([
    ...Object.keys(cloudRec),
    ...Object.keys(backupRec),
  ]);
  const diffs: BackupFieldDiff[] = [];

  for (const key of Array.from(allKeys).sort()) {
    if (key === 'id' || TRANSPORT_META_KEYS.has(key)) continue;
    // Ignorar fotoComprobanteDataUrl local (nunca vive en Firestore)
    if (tableName === 'gastosGenerales' && key === 'fotoComprobanteDataUrl') continue;
    // Ignorar tipoMovimiento/tipoRegistro/tipoCierre/tipoGastoDoc internos de Firestore si no vienen en Dexie
    if (
      key === 'tipoMovimiento' &&
      (tableName === 'clasificacionesHuevo' ||
        tableName === 'otrasSalidasHuevo' ||
        tableName === 'ajustesBodega' ||
        tableName === 'pedidosHuevo' ||
        tableName === 'salidasHuevo')
    ) {
      continue;
    }
    if (
      key === 'tipoRegistro' &&
      (tableName === 'registrosLevante' ||
        tableName === 'registrosProduccion' ||
        tableName === 'manejosSanitarios' ||
        tableName === 'movimientosInventario' ||
        tableName === 'productosConcentrado' ||
        tableName === 'movimientosConcentrado')
    ) {
      continue;
    }
    if (
      (key === 'tipoCierre' && (tableName === 'cierresDia' || tableName === 'cierresRecogida')) ||
      (key === 'tipoGastoDoc' &&
        (tableName === 'gastosGenerales' ||
          tableName === 'gastosRecurrentes' ||
          tableName === 'costosLevante' ||
          tableName === 'costosProduccion' ||
          tableName === 'ventasSemanales')) ||
      (key === 'tipoPrecio' && tableName === 'preciosCalidad')
    ) {
      continue;
    }
    // En ventasHuevo, si backup trae items con precios y nube también, normalizar items sin ruido
    if (tableName === 'ventasHuevo' && (key === 'asignacionesLote' || key === 'horaCreacion')) {
      const nc = normalizeValueForCompare(cloudRec[key]);
      const nb = normalizeValueForCompare(backupRec[key]);
      if ((nc === null || (Array.isArray(nc) && nc.length === 0)) && (nb === null || (Array.isArray(nb) && nb.length === 0))) {
        continue;
      }
    }

    // En recogidasHuevo, normalizar banderas booleanas opcionales (false == undefined) y clasificación vacía == null
    if (tableName === 'recogidasHuevo') {
      if (RECOGIDA_OPTIONAL_BOOL_KEYS.has(key)) {
        if (Boolean(cloudRec[key]) === Boolean(backupRec[key])) {
          continue;
        }
      }
      if (key === 'clasificacion') {
        const cleanCloud = sanitizeRecogidaClasificacion(cloudRec[key]);
        const cleanBackup = sanitizeRecogidaClasificacion(backupRec[key]);
        if (JSON.stringify(cleanCloud) !== JSON.stringify(cleanBackup)) {
          diffs.push({
            field: key,
            label: FIELD_LABELS[key] || key,
            cloudValue: formatRecogidaClasificacionDisplay(cloudRec[key], cloudRec.cantidad),
            backupValue: formatRecogidaClasificacionDisplay(backupRec[key], backupRec.cantidad),
          });
        }
        continue;
      }
    }

    const normCloud = normalizeValueForCompare(cloudRec[key]);
    const normBackup = normalizeValueForCompare(backupRec[key]);
    if (JSON.stringify(normCloud) !== JSON.stringify(normBackup)) {
      diffs.push({
        field: key,
        label: FIELD_LABELS[key] || key,
        cloudValue: formatValueForDisplay(key, cloudRec[key]),
        backupValue: formatValueForDisplay(key, backupRec[key]),
      });
    }
  }

  return diffs;
}

function describeBackupRecord(
  tableName: BackupSyncTableName,
  rec: BackupRecordRaw,
  lotesMap: Map<string, string>,
  clientesMap: Map<string, string>
): { title: string; subtitle: string; fecha: string | null } {
  const fecha = rec.fecha ? String(rec.fecha).slice(0, 10) : null;
  const loteId = rec.loteId ? String(rec.loteId) : '';
  const loteNom = loteId ? lotesMap.get(loteId) || loteId : '';

  if (tableName === 'lotes') {
    return {
      title: `Lote ${String(rec.numeroLote || rec.id)}`,
      subtitle: `${String(rec.lineaGenetica || '')} · ${Number(rec.pollitasRecibidas || 0)} aves`,
      fecha: rec.fechaNacimiento ? String(rec.fechaNacimiento) : null,
    };
  }
  if (tableName === 'ventasHuevo') {
    const cli = String(rec.clienteNombre || clientesMap.get(String(rec.clienteId || '')) || 'Cliente');
    const fac = rec.numeroFactura ? `Fac. ${String(rec.numeroFactura)}` : 'Sin factura';
    return {
      title: `${fac} · ${cli}`,
      subtitle: `${fecha || ''} · ${Number(rec.totalHuevos || 0)} huevos · ${formatCOP(Number(rec.totalCobrarCOP || 0))}`,
      fecha,
    };
  }
  if (tableName === 'cobrosAbono') {
    const cli = clientesMap.get(String(rec.clienteId || '')) || String(rec.clienteId || 'Cliente');
    const rc = rec.numeroRecibo ? `Rec. ${String(rec.numeroRecibo)}` : 'Abono';
    return {
      title: `${rc} · ${cli}`,
      subtitle: `${fecha || ''} · ${formatCOP(Number(rec.montoCOP || 0))}`,
      fecha,
    };
  }
  if (tableName === 'clasificacionesHuevo') {
    const total =
      Number(rec.AAAA || 0) +
      Number(rec.AAA || 0) +
      Number(rec.AA || 0) +
      Number(rec.A || 0) +
      Number(rec.B || 0) +
      Number(rec.C || 0) +
      Number(rec.Congolo || 0) +
      Number(rec.revolturaGrande || 0) +
      Number(rec.revolturaMediana || 0) +
      Number(rec.revolturaPequena || 0) +
      Number(rec.problemaColor || 0) +
      Number(rec.problemaCascara || 0) +
      Number(rec.vencido || 0) +
      Number(rec.roto || 0);
    return {
      title: `Clasificación ${fecha || ''}${loteNom ? ` · ${loteNom}` : ''}`,
      subtitle: `${total} huevos clasificados`,
      fecha,
    };
  }
  if (tableName === 'recogidasHuevo') {
    return {
      title: `Recogida ${fecha || ''} ${String(rec.hora || '')}`,
      subtitle: `${loteNom ? `${loteNom} · ` : ''}${Number(rec.cantidad || 0)} huevos`,
      fecha,
    };
  }
  if (tableName === 'otrasSalidasHuevo') {
    return {
      title: `Otra salida (${String(rec.calidad || '')})`,
      subtitle: `${fecha || ''} · ${Number(rec.cantidadHuevos || 0)} huevos · ${String(rec.motivo || '')}`,
      fecha,
    };
  }
  if (tableName === 'ajustesBodega') {
    return {
      title: `Ajuste bodega (${String(rec.calidad || '')})`,
      subtitle: `${fecha || ''} · Dif: ${Number(rec.diferenciaHuevos || 0)} huevos`,
      fecha,
    };
  }
  if (tableName === 'clientesHuevo') {
    return {
      title: String(rec.nombre || rec.id),
      subtitle: String(rec.telefono || 'Sin teléfono'),
      fecha: null,
    };
  }
  if (tableName === 'gastosGenerales') {
    return {
      title: String(rec.descripcion || rec.categoriaId || 'Gasto'),
      subtitle: `${fecha || ''} · ${formatCOP(Number(rec.valorCOP || 0))}`,
      fecha,
    };
  }
  if (tableName === 'movimientosConcentrado') {
    return {
      title: `${String(rec.tipo || 'movimiento')} concentrado`,
      subtitle: `${fecha || ''} · ${Number(rec.cantidadBultos || 0)} bultos`,
      fecha,
    };
  }
  return {
    title: `${BACKUP_TABLE_LABELS[tableName]}${loteNom ? ` · ${loteNom}` : ''}`,
    subtitle: fecha ? `Fecha ${fecha} · ID ${rec.id.slice(0, 8)}` : `ID ${rec.id.slice(0, 12)}`,
    fecha,
  };
}

export function compareBackupWithCloudSnapshot(params: {
  parsedBackup: ParsedBackupSource;
  cloudCollections: BackupCollectionsMap;
}): BackupComparisonResult {
  const { parsedBackup, cloudCollections } = params;
  const lotesMap = new Map<string, string>();
  for (const l of [...(cloudCollections.lotes ?? []), ...(parsedBackup.collections.lotes ?? [])]) {
    if (l.numeroLote) lotesMap.set(l.id, String(l.numeroLote));
  }
  const clientesMap = new Map<string, string>();
  for (const c of [
    ...(cloudCollections.clientesHuevo ?? []),
    ...(parsedBackup.collections.clientesHuevo ?? []),
  ]) {
    if (c.nombre) clientesMap.set(c.id, String(c.nombre));
  }

  const summaries: BackupCollectionSummaryRow[] = [];
  const items: BackupRecordComparisonItem[] = [];
  let totalEqual = 0;
  let totalDifferent = 0;
  let totalMissing = 0;
  let classificationRestorableCount = 0;

  for (const tableName of BACKUP_TABLE_ORDER) {
    const backupRows = parsedBackup.collections[tableName] ?? [];
    if (backupRows.length === 0) continue;

    const cloudRows = cloudCollections[tableName] ?? [];
    const cloudById = new Map<string, BackupRecordRaw>(cloudRows.map((r) => [r.id, r]));

    let equalCount = 0;
    let differentCount = 0;
    let missingCount = 0;

    for (const backupRec of backupRows) {
      const cloudRec = cloudById.get(backupRec.id) ?? null;
      const desc = describeBackupRecord(tableName, backupRec, lotesMap, clientesMap);

      if (!cloudRec) {
        missingCount += 1;
        totalMissing += 1;
        items.push({
          key: `${tableName}::${backupRec.id}`,
          tableName,
          tableLabel: BACKUP_TABLE_LABELS[tableName],
          id: backupRec.id,
          status: 'missing_in_cloud',
          summaryTitle: desc.title,
          summarySubtitle: desc.subtitle,
          fecha: desc.fecha,
          backupRecord: backupRec,
          cloudRecord: null,
          fieldDiffs: [],
          conflictChoice: 'use_backup',
          selectedToImport: true, // Los que faltan en la nube se marcan por defecto
          isClassificationOnlyDiff: false,
          classificationPatchOnly: false,
        });
        continue;
      }

      const fieldDiffs = computeRecordFieldDiffs(tableName, cloudRec, backupRec);
      if (fieldDiffs.length === 0) {
        equalCount += 1;
        totalEqual += 1;
        items.push({
          key: `${tableName}::${backupRec.id}`,
          tableName,
          tableLabel: BACKUP_TABLE_LABELS[tableName],
          id: backupRec.id,
          status: 'equal_in_cloud',
          summaryTitle: desc.title,
          summarySubtitle: desc.subtitle,
          fecha: desc.fecha,
          backupRecord: backupRec,
          cloudRecord: cloudRec,
          fieldDiffs: [],
          conflictChoice: 'keep_cloud',
          selectedToImport: false, // Ya están igual -> se omiten
          isClassificationOnlyDiff: false,
          classificationPatchOnly: false,
        });
      } else {
        differentCount += 1;
        totalDifferent += 1;
        const isClassificationOnlyDiff =
          tableName === 'recogidasHuevo' &&
          fieldDiffs.length === 1 &&
          fieldDiffs[0].field === 'clasificacion' &&
          sumRecogidaClasificados(backupRec.clasificacion) > 0;
        if (isClassificationOnlyDiff) {
          classificationRestorableCount += 1;
        }
        items.push({
          key: `${tableName}::${backupRec.id}`,
          tableName,
          tableLabel: BACKUP_TABLE_LABELS[tableName],
          id: backupRec.id,
          status: 'different_in_cloud',
          summaryTitle: desc.title,
          summarySubtitle: desc.subtitle,
          fecha: desc.fecha,
          backupRecord: backupRec,
          cloudRecord: cloudRec,
          fieldDiffs,
          // Si la única diferencia de la recogida es su clasificación y el respaldo sí trae huevos clasificados, se selecciona automáticamente
          conflictChoice: isClassificationOnlyDiff ? 'use_backup' : 'keep_cloud',
          selectedToImport: isClassificationOnlyDiff,
          isClassificationOnlyDiff,
          classificationPatchOnly: isClassificationOnlyDiff,
        });
      }
    }

    summaries.push({
      tableName,
      label: BACKUP_TABLE_LABELS[tableName],
      totalInBackup: backupRows.length,
      equalCount,
      differentCount,
      missingCount,
    });
  }

  return {
    sourceType: parsedBackup.sourceType,
    fileName: parsedBackup.fileName,
    exportedAt: parsedBackup.exportedAt,
    comparedAt: new Date().toISOString(),
    summaries,
    items,
    totals: {
      totalInBackup: totalEqual + totalDifferent + totalMissing,
      equalCount: totalEqual,
      differentCount: totalDifferent,
      missingCount: totalMissing,
      classificationRestorableCount,
    },
    warnings: parsedBackup.warnings,
  };
}

export function extractConsecutiveNumber(rawCode: unknown): number {
  if (!rawCode) return 0;
  const str = String(rawCode).trim();
  if (!str || isPendienteNumero(str)) return 0;
  const m = str.match(/(\d+)$/);
  if (!m) return 0;
  const n = Number(m[1]);
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : 0;
}

export interface ConsecutivesMaxResult {
  maxFacturaSeen: number;
  maxReciboSeen: number;
  recommendedNextFactura: number;
  recommendedNextRecibo: number;
}

export function computeMaxConsecutivesFromBackupAndCloud(params: {
  backupVentas?: Array<Record<string, unknown>>;
  cloudVentas?: Array<Record<string, unknown>>;
  backupAbonos?: Array<Record<string, unknown>>;
  cloudAbonos?: Array<Record<string, unknown>>;
  currentCloudFacturaNext?: number;
  currentCloudReciboNext?: number;
}): ConsecutivesMaxResult {
  let maxFacturaSeen = 0;
  for (const v of [...(params.backupVentas ?? []), ...(params.cloudVentas ?? [])]) {
    const seq = extractConsecutiveNumber(v.numeroFactura);
    if (seq > maxFacturaSeen) maxFacturaSeen = seq;
  }

  let maxReciboSeen = 0;
  for (const a of [...(params.backupAbonos ?? []), ...(params.cloudAbonos ?? [])]) {
    const seq = extractConsecutiveNumber(a.numeroRecibo);
    if (seq > maxReciboSeen) maxReciboSeen = seq;
  }

  const curFac = Math.max(1, Number(params.currentCloudFacturaNext ?? 1) || 1);
  const curRec = Math.max(1, Number(params.currentCloudReciboNext ?? 1) || 1);

  return {
    maxFacturaSeen,
    maxReciboSeen,
    recommendedNextFactura: Math.max(curFac, maxFacturaSeen + 1),
    recommendedNextRecibo: Math.max(curRec, maxReciboSeen + 1),
  };
}

export interface CarteraClientReconciliationRow {
  clienteKey: string;
  clienteNombre: string;
  backupAdeudadoCOP: number;
  currentAdeudadoCOP: number;
  diffCOP: number;
  matches: boolean;
}

export interface CarteraReconciliationReport {
  hasSalesInBackup: boolean;
  backupTotalAdeudadoCOP: number;
  currentTotalAdeudadoCOP: number;
  totalDiffCOP: number;
  allClientsMatch: boolean;
  clients: CarteraClientReconciliationRow[];
}

export function reconcileBackupCarteraVsCurrent(params: {
  backupVentas: VentaHuevo[];
  backupAbonos: CobroAbono[];
  backupClientes: ClienteHuevo[];
  currentVentas: VentaHuevo[];
  currentAbonos: CobroAbono[];
  currentClientes: ClienteHuevo[];
  fechaReferencia?: string;
}): CarteraReconciliationReport {
  const fechaRef = params.fechaReferencia || todayISO();
  const activeBackupVentas = params.backupVentas.filter((v) => !v.eliminadoEn);

  if (activeBackupVentas.length === 0) {
    return {
      hasSalesInBackup: false,
      backupTotalAdeudadoCOP: 0,
      currentTotalAdeudadoCOP: 0,
      totalDiffCOP: 0,
      allClientsMatch: true,
      clients: [],
    };
  }

  const backupCalc = computeVentasEstado(
    activeBackupVentas,
    params.backupAbonos.filter((a) => !a.eliminadoEn),
    fechaRef
  );
  const backupCartera = computeCarteraPorCliente(backupCalc, params.backupClientes);

  const currentCalc = computeVentasEstado(
    params.currentVentas.filter((v) => !v.eliminadoEn),
    params.currentAbonos.filter((a) => !a.eliminadoEn),
    fechaRef
  );
  const currentCartera = computeCarteraPorCliente(currentCalc, params.currentClientes);

  const backupMap = new Map<string, { nombre: string; saldo: number }>();
  for (const c of backupCartera) {
    const key = c.clienteId || c.clienteNombre.trim().toLowerCase();
    backupMap.set(key, { nombre: c.clienteNombre, saldo: Math.round(c.saldoPorCobrarCOP) });
  }

  const currentMap = new Map<string, { nombre: string; saldo: number }>();
  for (const c of currentCartera) {
    const key = c.clienteId || c.clienteNombre.trim().toLowerCase();
    currentMap.set(key, { nombre: c.clienteNombre, saldo: Math.round(c.saldoPorCobrarCOP) });
  }

  const allKeys = new Set([...backupMap.keys(), ...currentMap.keys()]);
  const rows: CarteraClientReconciliationRow[] = [];
  let backupTotal = 0;
  let currentTotal = 0;

  for (const key of allKeys) {
    const b = backupMap.get(key);
    const c = currentMap.get(key);
    const bSaldo = b?.saldo ?? 0;
    const cSaldo = c?.saldo ?? 0;
    if (bSaldo === 0 && cSaldo === 0) continue;
    backupTotal += bSaldo;
    currentTotal += cSaldo;
    rows.push({
      clienteKey: key,
      clienteNombre: c?.nombre || b?.nombre || key,
      backupAdeudadoCOP: bSaldo,
      currentAdeudadoCOP: cSaldo,
      diffCOP: cSaldo - bSaldo,
      matches: Math.abs(cSaldo - bSaldo) <= 1,
    });
  }

  rows.sort((a, b) => Number(a.matches) - Number(b.matches) || b.backupAdeudadoCOP - a.backupAdeudadoCOP);

  return {
    hasSalesInBackup: true,
    backupTotalAdeudadoCOP: backupTotal,
    currentTotalAdeudadoCOP: currentTotal,
    totalDiffCOP: currentTotal - backupTotal,
    allClientsMatch: rows.every((r) => r.matches),
    clients: rows,
  };
}

export interface FailedBackupRecordEntry {
  tableName: string;
  docId: string;
  path: string;
  reason: string;
  record: Record<string, unknown> | null;
}

export function buildFailedRecordsDownloadPayload(params: {
  farmId: string;
  fileName: string;
  failures: FailedBackupRecordEntry[];
}): { downloadFileName: string; jsonText: string } {
  const dateStr = todayISO();
  const payload = {
    app: 'Ecohuevos',
    tipo: 'registros_fallidos_restauracion',
    generadoEn: new Date().toISOString(),
    granjaId: params.farmId,
    archivoOrigen: params.fileName,
    totalFallidos: params.failures.length,
    fallidos: params.failures.map((f) => ({
      coleccion: f.tableName,
      id: f.docId,
      rutaNube: f.path,
      motivoError: f.reason,
      registroOriginal: f.record,
    })),
  };
  return {
    downloadFileName: `ecohuevos-registros-fallidos-${dateStr}.json`,
    jsonText: JSON.stringify(payload, null, 2),
  };
}

/**
 * Construye la actualización exclusiva de clasificación para una recogida existente en la nube,
 * conservando intactos todos los demás datos del servidor (cantidad, hora, autor, creadoEn, granjaId, etc.)
 * y marcándola explícitamente como migrado: true.
 */
export function buildRecogidaClassificationPatchPayload(params: {
  cloudRec: BackupRecordRaw;
  backupRec: BackupRecordRaw;
  farmId: string;
  autorUid: string;
  nextHlcValue: string;
  nowIso?: string;
}): {
  mergedLocalRec: Record<string, unknown>;
  wirePatchFields: {
    clasificacion: Partial<EggWeightConfig>;
    migrado: true;
    migradoEn: string;
    actualizadoEn: string;
    autorUid: string;
  };
} {
  const { cloudRec, backupRec, farmId, autorUid, nextHlcValue } = params;
  const nowIso = params.nowIso || new Date().toISOString();
  const sanitizedClasif = sanitizeRecogidaClasificacion(backupRec.clasificacion);
  if (!sanitizedClasif) {
    throw new Error(
      `La recogida ${backupRec.id} no contiene huevos clasificados válidos en el respaldo.`
    );
  }

  const wirePatchFields = {
    clasificacion: sanitizedClasif,
    migrado: true as const,
    migradoEn: nowIso,
    actualizadoEn: nextHlcValue,
    autorUid,
  };

  // Conservar estrictamente los datos de la nube (cantidad, hora, autor, creadoEn, granjaId, etc.)
  const mergedLocalRec: Record<string, unknown> = {
    ...cloudRec,
    id: String(cloudRec.id || backupRec.id),
    granjaId: String(cloudRec.granjaId || farmId),
    creadoEn: String(cloudRec.creadoEn || nowIso),
    eliminadoEn: cloudRec.eliminadoEn ?? null,
    autor: String(cloudRec.autor || 'Administrador'),
    clasificacion: sanitizedClasif,
    migrado: true,
    migradoEn: nowIso,
    actualizadoEn: nextHlcValue,
    autorUid,
    pendienteSubida: true,
  };

  return { mergedLocalRec, wirePatchFields };
}

export const EXPECTED_RESTORE_BODEGA_TARGETS: Partial<Record<TipoSalidaHuevo, number>> = {
  AAAA: 41,
  AAA: 22,
  AA: 480,
  A: 897,
  B: 72,
  roto: 66,
  'Sin clasificar': 0,
};

export const EXPECTED_RESTORE_BODEGA_TOTAL = 1578;

export interface BodegaExpectedQualityRow {
  calidad: TipoSalidaHuevo;
  label: string;
  actualHuevos: number;
  expectedHuevos: number;
  diferenciaHuevos: number;
  matches: boolean;
  clasificado: number;
  vendido: number;
  otrasSalidas: number;
  explanation: string | null;
}

export interface BodegaExpectedReferenceReport {
  totalActualHuevos: number;
  totalExpectedHuevos: number;
  totalDiffHuevos: number;
  allMatchExpected: boolean;
  rows: BodegaExpectedQualityRow[];
  summaryReasons: string[];
}

export function compareBodegaBalanceAgainstExpected(
  bodegaEstado: BodegaEstadoResult
): BodegaExpectedReferenceReport {
  const byCalidad = new Map(
    bodegaEstado.saldoActualPorCalidad.map((s) => [s.calidad, s])
  );

  const expectedOrder: TipoSalidaHuevo[] = [
    'AAAA',
    'AAA',
    'AA',
    'A',
    'B',
    'roto',
    'Sin clasificar',
  ];

  const displayKeys = new Set<TipoSalidaHuevo>(expectedOrder);
  for (const cat of CALIDADES_VENTA_HUEVO) {
    const s = byCalidad.get(cat.key);
    if (
      s &&
      (s.saldo !== 0 || s.clasificado !== 0 || s.vendido !== 0 || s.otrasSalidas !== 0)
    ) {
      displayKeys.add(cat.key);
    }
  }

  const orderedKeys = CALIDADES_VENTA_HUEVO.map((c) => c.key).filter((k) =>
    displayKeys.has(k)
  );
  // Ordenar primero las 7 de referencia en el orden del reporte, luego cualquier otra con movimiento
  const sortedKeys = [
    ...expectedOrder,
    ...orderedKeys.filter((k) => !expectedOrder.includes(k)),
  ];

  const segColor = byCalidad.get('problemaColor')?.saldo ?? 0;
  const segCascara = byCalidad.get('problemaCascara')?.saldo ?? 0;
  const segVencido = byCalidad.get('vencido')?.saldo ?? 0;
  const rotoSaldo = byCalidad.get('roto')?.saldo ?? 0;
  const segundaTotal = segColor + segCascara + segVencido + rotoSaldo;

  const rows: BodegaExpectedQualityRow[] = [];
  const summaryReasons: string[] = [];

  for (const calidad of sortedKeys) {
    const s = byCalidad.get(calidad);
    const actualHuevos = s?.saldo ?? 0;
    const expectedHuevos = EXPECTED_RESTORE_BODEGA_TARGETS[calidad] ?? 0;
    const diferenciaHuevos = actualHuevos - expectedHuevos;
    const matches = diferenciaHuevos === 0;
    const clasificado = s?.clasificado ?? 0;
    const vendido = s?.vendido ?? 0;
    const otrasSalidas = s?.otrasSalidas ?? 0;

    let explanation: string | null = null;
    if (!matches) {
      const sign = diferenciaHuevos > 0 ? '+' : '';
      const baseExplain = `${sign}${diferenciaHuevos} huevos (${actualHuevos} actual vs ${expectedHuevos} esperado · entradas ${clasificado}, ventas ${vendido}, otras salidas ${otrasSalidas}).`;
      if (calidad === 'Sin clasificar' && actualHuevos > 0) {
        explanation = `${baseExplain} Aún quedan recogidas sin clasificación o con diferencia entre el total recogido y los huevos clasificados.`;
      } else if (
        calidad === 'roto' &&
        segundaTotal !== rotoSaldo &&
        segundaTotal === expectedHuevos
      ) {
        explanation = `${baseExplain} Nota: al sumar Segunda (Color ${segColor}, Cáscara ${segCascara}, Vencido ${segVencido}) + Roto (${rotoSaldo}) da exactamente ${segundaTotal}.`;
      } else {
        explanation = baseExplain;
      }
      summaryReasons.push(`${getCalidadLabel(calidad)}: ${explanation}`);
    }

    rows.push({
      calidad,
      label: getCalidadLabel(calidad),
      actualHuevos,
      expectedHuevos,
      diferenciaHuevos,
      matches,
      clasificado,
      vendido,
      otrasSalidas,
      explanation,
    });
  }

  const totalActualHuevos = bodegaEstado.totalSaldoActualHuevos;
  const totalDiffHuevos = totalActualHuevos - EXPECTED_RESTORE_BODEGA_TOTAL;
  if (totalDiffHuevos !== 0) {
    const sign = totalDiffHuevos > 0 ? '+' : '';
    summaryReasons.unshift(
      `Diferencia total en bodega: ${sign}${totalDiffHuevos} huevos (${totalActualHuevos} actual vs ${EXPECTED_RESTORE_BODEGA_TOTAL} esperados).`
    );
  }

  return {
    totalActualHuevos,
    totalExpectedHuevos: EXPECTED_RESTORE_BODEGA_TOTAL,
    totalDiffHuevos,
    allMatchExpected: totalDiffHuevos === 0 && rows.every((r) => r.matches),
    rows,
    summaryReasons,
  };
}
