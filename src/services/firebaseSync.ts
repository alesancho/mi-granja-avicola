// Servicio de sincronización en tiempo real con Cloud Firestore y Firebase Authentication (Plan Gratuito Spark)
import {
  User,
  onAuthStateChanged,
  reauthenticateWithPopup,
  signInWithPopup,
  signOut,
} from 'firebase/auth';
import {
  DocumentData,
  Timestamp,
  Unsubscribe,
  collection,
  collectionGroup,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  getDocsFromServer,
  onSnapshot,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  clearLocalDeletionIds,
  db,
  loadSettings,
  purgeExpiredHistorialLocal,
  purgeLocalOperationalTables,
  saveSettings,
} from '../db/dexieDb';
import {
  OperationType,
  firebaseAuth,
  firestoreDb,
  getLastSuccessfulSync,
  googleProvider,
  handleFirestoreError,
  isOfflineFirestoreError,
  isPermissionDeniedError,
  isQuotaExceededError,
  recordLastCloudError,
  recordLastFullDownloadAt,
  recordLastSuccessfulSync,
} from '../firebase/firebaseApp';
import { canRoleQueueOutboxTable } from '../utils/browserCompat';
import {
  BodegaVerificationReport,
  compareLocalAndServerBodega,
} from '../utils/bodegaVerification';
import {
  OneByOneUploadFailure,
  OneByOneUploadResult,
  PendingDiagnosticItem,
  PendingUploadDiagnosticReport,
  inspectRawLocalRecordForIssues,
  normalizeDatePreservingOriginal,
  normalizeFormaPagoVenta,
  normalizeNullableDatePreservingOriginal,
  repairOutgoingPayloadForCloud,
  validatePayloadAgainstFirestoreRules,
} from '../utils/cloudRuleValidator';
import {
  ConflictChangeLine,
  buildConflictChangeLines,
  compareHlcValues,
  isModifiedByAnotherPerson,
  parseSyncTimestampMs,
} from '../utils/syncFreshness';
import {
  BACKUP_TABLE_ORDER,
  BackupCollectionsMap,
  BackupRecordComparisonItem,
  BackupRecordRaw,
  BackupSyncTableName,
  BodegaExpectedReferenceReport,
  CarteraReconciliationReport,
  FailedBackupRecordEntry,
  ParsedBackupSource,
  buildRecogidaClassificationPatchPayload,
  compareBodegaBalanceAgainstExpected,
  computeMaxConsecutivesFromBackupAndCloud,
  reconcileBackupCarteraVsCurrent,
  sanitizeRecogidaClasificacion,
} from '../utils/backupRestore';
import {
  AjusteBodegaHuevo,
  AlertaProductiva,
  AppSettings,
  BitacoraBorrado,
  CategoriaGastoConfig,
  CierreDiaBodega,
  CierreRecogidaLote,
  ClasificacionHuevoDiaria,
  ClienteHuevo,
  CloudDeletionCheckpoint,
  CloudMigrationParity,
  CloudMigrationState,
  CloudUsageStats,
  CobroAbono,
  CostoLevanteSemana,
  CostoProduccionSemana,
  DEFAULT_ALERTAS_CONFIG,
  DEFAULT_CATEGORIAS_GASTO,
  DEFAULT_COSTOS_PARAMETROS,
  DEFAULT_EGG_WEIGHTS,
  DEFAULT_FACTURACION_CONFIG,
  DEFAULT_INVENTARIO_CONFIG,
  DeletionScope,
  FarmMember,
  FacturacionConfig,
  GastoGeneral,
  GastoRecurrente,
  GuiaGeneticaCustom,
  HistorialCambio,
  HistorialCambioAccion,
  HistorialCambioTipoDato,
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
  ResumenSemanaDoc,
  RolUsuario,
  SalidaHuevo,
  SyncConflict,
  SyncMeta,
  SyncOutboxItem,
  SyncTableName,
  UserProfile,
  VentaHuevo,
  VentaHuevoDetalle,
  VentaSemanal,
} from '../types/farm';
import {
  MIGRATION_BATCH_SIZE,
  MIGRATION_DAILY_WRITE_CAP,
  PENDIENTE_NUMERO_LABEL,
  SYNC_WINDOW_DAYS,
  assertAdminDeletionPermission,
  buildResumenSemanaDocsForLote,
  checkCleanupVersionSync,
  chunkIntoBatches,
  coalesceOutboxMutations,
  computeLoteAnalytics,
  computeMigrationParitySnapshot,
  formatConsecutiveCode,
  formatRemoteChangeNotice,
  getHistorialRetentionCutoffISO,
  getSyncWindowStartDate,
  isPendienteNumero,
  mergeSyncCollection,
  planMigrationBatches,
  validateFarmMemberChange,
} from '../utils/calculations';
import { addDaysISO, todayISO } from '../utils/formatters';
import { generateFarmCode, generateUUID, nextHlc } from '../utils/hlc';
import { SYNC_TABLES } from './syncService';

export type MembershipResolution =
  | { status: 'signed_out' }
  | { status: 'no_farm_yet'; user: User }
  | { status: 'no_access'; user: User; reason: string }
  | {
      status: 'member';
      user: User;
      farmId: string;
      farmName: string;
      member: FarmMember;
    };

export interface FirestoreSyncCallbacks {
  onDataMerged: (noticeMsg?: string | null) => Promise<void>;
  onSettingsUpdated?: (settings: AppSettings) => Promise<void>;
  onUsageChanged?: (stats: CloudUsageStats) => void;
  onSyncStatusChanged?: (info: {
    pendingCount: number;
    syncing: boolean;
    quotaPausedUntil: string | null;
    lastSyncedAt: string | null;
  }) => void;
  onRemoteError?: (message: string, fatal?: boolean) => void;
  onAccessRevoked?: (reason: string) => void;
  onMemberRoleUpdated?: (member: FarmMember) => Promise<void> | void;
}

const CLOUD_USAGE_META_KEY = 'cloud_usage_stats_v1';
const CLOUD_MIGRATION_META_KEY = 'cloud_migration_state_v1';
const CLOUD_AUTH_SNAPSHOT_KEY = 'cloud_auth_membership_v1';
export const CLOUD_DELETION_CHECKPOINT_KEY = 'cloud_deletion_checkpoint_v1';

let localCleanupInFlight = false;

export function isLocalCleanupInFlight(): boolean {
  return localCleanupInFlight;
}

// --- Registro de IDs confirmados en la nube (protege registros pendientes de borrados fantasma) ---

const confirmedCloudKeysCache = new Map<string, { initialized: boolean; keys: Set<string> }>();

function confirmedKeysMetaKey(farmId: string): string {
  return `cloud_confirmed_keys_v1::${farmId}`;
}

async function loadConfirmedCloudKeysState(
  farmId: string
): Promise<{ initialized: boolean; keys: Set<string> }> {
  const cached = confirmedCloudKeysCache.get(farmId);
  if (cached) return cached;
  try {
    const row = await db.appMeta.get(confirmedKeysMetaKey(farmId));
    const val = row?.value as { initialized?: boolean; keys?: string[] } | undefined;
    if (val && Array.isArray(val.keys)) {
      const state = { initialized: Boolean(val.initialized), keys: new Set(val.keys) };
      confirmedCloudKeysCache.set(farmId, state);
      return state;
    }
  } catch {
    // Usar caché en memoria si falla IndexedDB
  }
  const empty = { initialized: false, keys: new Set<string>() };
  confirmedCloudKeysCache.set(farmId, empty);
  return empty;
}

async function saveConfirmedCloudKeysState(
  farmId: string,
  state: { initialized: boolean; keys: Set<string> }
): Promise<void> {
  confirmedCloudKeysCache.set(farmId, state);
  try {
    await db.appMeta.put({
      key: confirmedKeysMetaKey(farmId),
      value: { initialized: state.initialized, keys: Array.from(state.keys) },
    });
  } catch {
    // No bloquear sincronización si appMeta falla
  }
}

async function recordConfirmedCloudIds(
  farmId: string,
  tableName: SyncTableName | 'config' | 'members',
  ids: string[]
): Promise<void> {
  if (!farmId || ids.length === 0) return;
  const state = await loadConfirmedCloudKeysState(farmId);
  let changed = !state.initialized;
  state.initialized = true;
  for (const id of ids) {
    if (!id) continue;
    const key = `${tableName}::${id}`;
    if (!state.keys.has(key)) {
      state.keys.add(key);
      changed = true;
    }
  }
  if (changed) {
    await saveConfirmedCloudKeysState(farmId, state);
  }
}

async function removeConfirmedCloudIds(
  farmId: string,
  tableName: SyncTableName,
  ids: string[]
): Promise<void> {
  if (!farmId || ids.length === 0) return;
  const state = await loadConfirmedCloudKeysState(farmId);
  let changed = false;
  for (const id of ids) {
    const key = `${tableName}::${id}`;
    if (state.keys.delete(key)) {
      changed = true;
    }
  }
  if (changed) {
    await saveConfirmedCloudKeysState(farmId, state);
  }
}

export function selectConfirmedCloudIdsToPrune<T extends SyncMeta>(params: {
  tableName: SyncTableName;
  farmId: string;
  localRows: T[];
  serverIds: Set<string>;
  pendingOutboxIds: Set<string>;
  confirmedCloudKeys: Set<string>;
  confirmedTrackerInitialized: boolean;
}): string[] {
  const {
    tableName,
    farmId,
    localRows,
    serverIds,
    pendingOutboxIds,
    confirmedCloudKeys,
    confirmedTrackerInitialized,
  } = params;
  return localRows
    .filter((r) => {
      if (r.granjaId && r.granjaId !== farmId) return false;
      if (serverIds.has(r.id)) return false;
      // NUNCA tocar registros pendientes de subir en syncOutbox o marcados como pendienteSubida
      if (pendingOutboxIds.has(r.id)) return false;
      if ((r as unknown as Record<string, unknown>).pendienteSubida === true) return false;
      // Solo eliminar registros que ya habían sido confirmados en la nube anteriormente
      if (confirmedTrackerInitialized) {
        return confirmedCloudKeys.has(`${tableName}::${r.id}`);
      }
      return r.dispositivoId === 'cloud';
    })
    .map((r) => r.id);
}

// --- Helpers de saneamiento estricto para firestore.rules ---

function sanitizeId(raw: string): string {
  const cleaned = String(raw || '')
    .trim()
    .replace(/[^a-zA-Z0-9_-]/g, '_');
  return (cleaned || generateUUID()).slice(0, 140);
}

function slugifyLine(line: string): string {
  return `guia-${String(line || 'isa-brown')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')}`.slice(0, 100);
}

function clampStr(val: unknown, maxLen: number, fallback = ''): string {
  const s = typeof val === 'string' ? val : val == null ? fallback : String(val);
  return s.length > maxLen ? s.slice(0, maxLen) : s;
}

function nonEmptyStr(val: unknown, maxLen: number, fallback: string): string {
  const s = clampStr(val, maxLen).trim();
  return s.length > 0 ? s : fallback;
}

function safeDateStr(val: unknown, fallback = todayISO()): string {
  return normalizeDatePreservingOriginal(val, fallback);
}

function nullableDateStr(val: unknown): string | null {
  return normalizeNullableDatePreservingOriginal(val);
}

function stripUndefined<T extends Record<string, unknown>>(obj: T): T {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v !== undefined) {
      out[k] = v;
    }
  }
  return out as T;
}

function buildSyncBase(
  rec: Partial<SyncMeta>,
  docId: string,
  farmId: string,
  dispositivoId: string,
  autor: string,
  autorUid: string
) {
  const nowIso = new Date().toISOString();
  return {
    id: sanitizeId(docId),
    granjaId: farmId,
    dispositivoId: nonEmptyStr(rec.dispositivoId || dispositivoId, 80, dispositivoId || 'tel-web'),
    creadoEn: nonEmptyStr(rec.creadoEn, 64, nowIso),
    actualizadoEn: nonEmptyStr(rec.actualizadoEn, 80, nextHlc(dispositivoId)),
    eliminadoEn: rec.eliminadoEn ? clampStr(rec.eliminadoEn, 64) : null,
    autor: nonEmptyStr(rec.autor || autor, 120, 'Usuario'),
    ...(rec.creadoPor ? { creadoPor: clampStr(rec.creadoPor, 120) } : {}),
    ...(rec.editadoPor !== undefined
      ? { editadoPor: rec.editadoPor ? clampStr(rec.editadoPor, 120) : null }
      : {}),
    ...(rec.editadoEn !== undefined
      ? { editadoEn: rec.editadoEn ? clampStr(rec.editadoEn, 64) : null }
      : {}),
    autorUid,
    ...(rec.esEjemplo ? { esEjemplo: true } : {}),
    ...(rec.migrado ? { migrado: true } : {}),
    ...(rec.migradoEn ? { migradoEn: clampStr(rec.migradoEn, 64) } : {}),
    serverUpdatedAt: serverTimestamp(),
  };
}

function deserializeTimestampField(val: unknown, fallback = new Date().toISOString()): string {
  if (typeof val === 'string') return val;
  if (val instanceof Timestamp) return val.toDate().toISOString();
  return fallback;
}

// --- Contadores locales de uso de la nube (Plan Gratuito Spark: 50k lecturas / 20k escrituras) ---

export async function getCloudUsageStats(): Promise<CloudUsageStats> {
  const today = todayISO();
  const row = await db.appMeta.get(CLOUD_USAGE_META_KEY);
  const val = row?.value as CloudUsageStats | undefined;
  if (val && val.dateISO === today) {
    return val;
  }
  const fresh: CloudUsageStats = {
    dateISO: today,
    readsToday: 0,
    writesToday: 0,
    deletesToday: 0,
    quotaExceededFlag: false,
    lastUpdatedAt: new Date().toISOString(),
  };
  await db.appMeta.put({ key: CLOUD_USAGE_META_KEY, value: fresh });
  return fresh;
}

let usageChangedListeners = new Set<(stats: CloudUsageStats) => void>();

export function onCloudUsageUpdate(cb: (stats: CloudUsageStats) => void): () => void {
  usageChangedListeners.add(cb);
  return () => {
    usageChangedListeners.delete(cb);
  };
}

async function trackCloudUsage(delta: {
  reads?: number;
  writes?: number;
  deletes?: number;
  quotaExceeded?: boolean;
}): Promise<CloudUsageStats> {
  const current = await getCloudUsageStats();
  const deleteDelta = Math.max(0, Math.round(delta.deletes ?? 0));
  const writeDelta = Math.max(0, Math.round(delta.writes ?? 0)) + deleteDelta;
  const next: CloudUsageStats = {
    dateISO: todayISO(),
    readsToday: current.readsToday + Math.max(0, Math.round(delta.reads ?? 0)),
    writesToday: current.writesToday + writeDelta,
    deletesToday: (current.deletesToday ?? 0) + deleteDelta,
    quotaExceededFlag: delta.quotaExceeded ?? current.quotaExceededFlag,
    lastUpdatedAt: new Date().toISOString(),
  };
  await db.appMeta.put({ key: CLOUD_USAGE_META_KEY, value: next });
  usageChangedListeners.forEach((cb) => cb(next));
  return next;
}

export async function getSavedMigrationState(): Promise<CloudMigrationState> {
  const row = await db.appMeta.get(CLOUD_MIGRATION_META_KEY);
  if (row?.value) return row.value as CloudMigrationState;
  return {
    inProgress: false,
    completedAt: null,
    pausedForQuotaUntilDate: null,
    totalDocs: 0,
    uploadedDocs: 0,
    batchesDone: 0,
    totalBatches: 0,
    uploadedKeys: [],
    lastError: null,
    parity: null,
  };
}

async function saveMigrationState(state: CloudMigrationState): Promise<void> {
  await db.appMeta.put({ key: CLOUD_MIGRATION_META_KEY, value: state });
}

// --- Autenticación Google y Resolución de Granja ---

export async function signInWithGoogle(): Promise<User> {
  const res = await signInWithPopup(firebaseAuth, googleProvider);
  return res.user;
}

export async function switchGoogleAccount(): Promise<User> {
  const res = await signInWithPopup(firebaseAuth, googleProvider);
  await db.appMeta.delete(CLOUD_AUTH_SNAPSHOT_KEY).catch(() => undefined);
  return res.user;
}

export async function clearCachedAuthMembershipSnapshot(): Promise<void> {
  await db.appMeta.delete(CLOUD_AUTH_SNAPSHOT_KEY).catch(() => undefined);
  try {
    const cur = await loadSettings();
    await saveSettings({
      ...cur,
      cachedAuthEmail: null,
      cachedAuthUid: null,
      cachedAuthRole: null,
      cachedAuthName: null,
    });
  } catch {
    // Continuar aunque falle lectura/escritura local
  }
}

export async function signOutGoogle(): Promise<void> {
  stopRealtimeCloudSync();
  if (debounceTimer) {
    clearTimeout(debounceTimer);
    debounceTimer = null;
  }
  await clearCachedAuthMembershipSnapshot();
  await signOut(firebaseAuth);
}

export function subscribeFirebaseAuth(cb: (user: User | null) => void): Unsubscribe {
  return onAuthStateChanged(firebaseAuth, cb);
}

export const SERVER_RESPONSE_TIMEOUT_MS = 15000;

export class ServerTimeoutError extends Error {
  code = 'deadline-exceeded';
  constructor(message = 'Tiempo de espera agotado (15 s) sin respuesta del servidor.') {
    super(message);
    this.name = 'ServerTimeoutError';
  }
}

export async function withServerTimeout<T>(
  promise: Promise<T>,
  timeoutMs = SERVER_RESPONSE_TIMEOUT_MS,
  operationLabel = 'consulta al servidor'
): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | null = null;
  try {
    return await Promise.race([
      promise,
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => {
          reject(
            new ServerTimeoutError(
              `Tiempo de espera agotado (${Math.round(timeoutMs / 1000)} s) sin respuesta del servidor en ${operationLabel}.`
            )
          );
        }, timeoutMs);
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

export async function resolveUserFarmMembership(user: User | null): Promise<MembershipResolution> {
  if (!user) return { status: 'signed_out' };
  const email = (user.email ?? '').trim().toLowerCase();
  if (!email) {
    return { status: 'no_access', user, reason: 'La cuenta de Google no tiene un correo visible.' };
  }

  // Verificar si está sin internet usando caché local de membresía
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    const cached = await db.appMeta.get(CLOUD_AUTH_SNAPSHOT_KEY).catch(() => undefined);
    const snap = cached?.value as
      | { farmId: string; farmName: string; member: FarmMember }
      | undefined;
    if (snap && snap.member.email === email && snap.member.activo && !snap.member.eliminadoEn) {
      return {
        status: 'member',
        user,
        farmId: snap.farmId,
        farmName: snap.farmName,
        member: snap.member,
      };
    }
  }

  try {
    // 1. Buscar membresía activa por correo directamente en el servidor mediante collectionGroup('members')
    const membersQuery = query(
      collectionGroup(firestoreDb, 'members'),
      where('email', '==', email)
    );
    const snap = await withServerTimeout(
      getDocsFromServer(membersQuery),
      SERVER_RESPONSE_TIMEOUT_MS,
      'búsqueda de granja activa'
    );
    await trackCloudUsage({ reads: Math.max(1, snap.size) }).catch(() => undefined);

    const validDocs = snap.docs.filter((d) => {
      const data = d.data();
      return data.eliminadoEn == null && data.activo === true;
    });

    if (validDocs.length > 0) {
      const docSnap = validDocs[0];
      const d = docSnap.data();
      const farmId = String(d.granjaId || docSnap.ref.parent.parent?.id || '');
      let farmName = 'Mi Granja Avícola';
      try {
        const farmRef = doc(firestoreDb, 'farms', farmId);
        const farmSnap = await withServerTimeout(
          getDocFromServer(farmRef),
          SERVER_RESPONSE_TIMEOUT_MS,
          `farms/${farmId}`
        );
        await trackCloudUsage({ reads: 1 }).catch(() => undefined);
        if (farmSnap.exists()) {
          farmName = String(farmSnap.data().nombre || farmName);
        }
      } catch (farmErr) {
        recordLastCloudError(farmErr, OperationType.GET, `farms/${farmId}`);
      }

      const member: FarmMember = {
        id: email,
        granjaId: farmId,
        dispositivoId: '',
        creadoEn: deserializeTimestampField(d.creadoEn),
        actualizadoEn: String(d.actualizadoEn || ''),
        eliminadoEn: d.eliminadoEn ? String(d.eliminadoEn) : null,
        autor: String(d.autor || d.nombre || email),
        email,
        nombre: String(d.nombre || user.displayName || email.split('@')[0]),
        rol: d.rol === 'Administrador' ? 'Administrador' : 'Operario',
        uid: d.uid ? String(d.uid) : null,
        activo: Boolean(d.activo),
      };

      // Vincular UID de Google Auth si el admin lo agregó por correo previamente (no bloqueante si falla)
      if (member.uid !== user.uid) {
        try {
          const memberRef = doc(firestoreDb, 'farms', farmId, 'members', email);
          const cleanNombre = nonEmptyStr(user.displayName || member.nombre, 100, member.nombre);
          await updateDoc(memberRef, {
            uid: user.uid,
            nombre: cleanNombre,
            actualizadoEn: nextHlc('auth'),
            autor: cleanNombre,
            autorUid: user.uid,
            serverUpdatedAt: serverTimestamp(),
          });
          await trackCloudUsage({ writes: 1 }).catch(() => undefined);
          member.uid = user.uid;
          member.nombre = cleanNombre;
        } catch (uidLinkErr) {
          // Registrar error técnico sin impedir el ingreso del Operario activo
          recordLastCloudError(uidLinkErr, OperationType.UPDATE, `farms/${farmId}/members/${email}`);
        }
      }

      // Guardar farmId inmediatamente en ajustes locales
      try {
        const curSettings = await loadSettings();
        await saveSettings({
          ...curSettings,
          granjaId: farmId,
          granjaNombre: farmName || curSettings.granjaNombre,
          cachedAuthEmail: member.email,
          cachedAuthUid: user.uid,
          cachedAuthRole: member.rol,
          cachedAuthName: member.nombre,
        });
      } catch {
        // Ignorar si falla persistencia local
      }

      await db.farmMembers.put(member).catch(() => undefined);
      await db.appMeta
        .put({
          key: CLOUD_AUTH_SNAPSHOT_KEY,
          value: { farmId, farmName, member },
        })
        .catch(() => undefined);

      return { status: 'member', user, farmId, farmName, member };
    }

    // 2. Si no pertenece a ninguna granja aún, verificar si /meta/bootstrap ya existe
    const bootRef = doc(firestoreDb, 'meta', 'bootstrap');
    const bootSnap = await withServerTimeout(
      getDocFromServer(bootRef),
      SERVER_RESPONSE_TIMEOUT_MS,
      'meta/bootstrap'
    );
    await trackCloudUsage({ reads: 1 }).catch(() => undefined);

    if (!bootSnap.exists()) {
      return { status: 'no_farm_yet', user };
    }

    return {
      status: 'no_access',
      user,
      reason: 'No tienes acceso a esta granja',
    };
  } catch (err) {
    recordLastCloudError(err, OperationType.LIST, 'collectionGroup/members');
    if (isOfflineFirestoreError(err) || isPermissionDeniedError(err) || err instanceof ServerTimeoutError) {
      const cached = await db.appMeta.get(CLOUD_AUTH_SNAPSHOT_KEY).catch(() => undefined);
      const snap = cached?.value as
        | { farmId: string; farmName: string; member: FarmMember }
        | undefined;
      if (snap && snap.member.email === email && snap.member.activo && !snap.member.eliminadoEn) {
        return {
          status: 'member',
          user,
          farmId: snap.farmId,
          farmName: snap.farmName,
          member: snap.member,
        };
      }
      if (err instanceof ServerTimeoutError) {
        throw err;
      }
      if (isPermissionDeniedError(err)) {
        throw new Error(
          'Error temporal de permisos o de arranque al verificar tu cuenta. Reintenta en unos segundos.'
        );
      }
      throw new Error(
        'Sin conexión a internet para verificar tu cuenta por primera vez. Conéctate y reintenta.'
      );
    }
    throw err;
  }
}

export type ServerAccessConfirmation =
  | { status: 'active'; member: FarmMember }
  | { status: 'revoked'; reason: string }
  | { status: 'unverified'; reason: string };

/**
 * Consulta directamente al servidor (nunca caché) para confirmar si el miembro sigue activo,
 * cambió de rol o fue desactivado/eliminado. Ante cualquier error de red o temporal devuelve 'unverified'
 * para jamás cerrar sesión ni limpiar datos locales por un fallo pasajero.
 */
export async function confirmFarmMemberAccessFromServer(
  farmId: string,
  email: string
): Promise<ServerAccessConfirmation> {
  const cleanEmail = email.trim().toLowerCase();
  if (!farmId || !cleanEmail) {
    return { status: 'unverified', reason: 'Faltan datos de sesión para verificar acceso.' };
  }
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return { status: 'unverified', reason: 'Sin conexión a internet.' };
  }
  try {
    const membersQuery = query(
      collectionGroup(firestoreDb, 'members'),
      where('email', '==', cleanEmail)
    );
    const snap = await withServerTimeout(
      getDocsFromServer(membersQuery),
      9000,
      'verificación de miembro en servidor'
    );
    await trackCloudUsage({ reads: Math.max(1, snap.size) }).catch(() => undefined);

    const farmDocs = snap.docs.filter((d) => {
      const data = d.data();
      const docFarmId = String(data.granjaId || d.ref.parent.parent?.id || '');
      return docFarmId === farmId;
    });

    if (farmDocs.length === 0) {
      return {
        status: 'revoked',
        reason: 'Tu cuenta ya no pertenece a esta granja.',
      };
    }

    const activeDoc = farmDocs.find((d) => {
      const data = d.data();
      return data.activo === true && data.eliminadoEn == null;
    });

    if (!activeDoc) {
      return {
        status: 'revoked',
        reason: 'El Administrador desactivó tu acceso a esta granja.',
      };
    }

    const d = activeDoc.data();
    const member: FarmMember = {
      id: cleanEmail,
      granjaId: farmId,
      dispositivoId: '',
      creadoEn: deserializeTimestampField(d.creadoEn),
      actualizadoEn: String(d.actualizadoEn || ''),
      eliminadoEn: d.eliminadoEn ? String(d.eliminadoEn) : null,
      autor: String(d.autor || d.nombre || cleanEmail),
      email: cleanEmail,
      nombre: String(d.nombre || cleanEmail.split('@')[0]),
      rol: d.rol === 'Administrador' ? 'Administrador' : 'Operario',
      uid: d.uid ? String(d.uid) : null,
      activo: Boolean(d.activo),
    };
    return { status: 'active', member };
  } catch (err) {
    return {
      status: 'unverified',
      reason: err instanceof Error ? err.message : 'Error temporal verificando acceso.',
    };
  }
}

/**
 * Crea la primera granja en dos lotes atómicos ordenados para satisfacer
 * `getAfter` en /meta/bootstrap, /farms/{farmId} y /farms/{farmId}/members/{email}.
 */
export async function bootstrapFirstFarm(params: {
  user: User;
  farmName: string;
  settings: AppSettings;
}): Promise<{ farmId: string; member: FarmMember; nextSettings: AppSettings }> {
  const { user, farmName, settings } = params;
  const email = (user.email ?? '').trim().toLowerCase();
  if (!email) throw new Error('Tu cuenta de Google debe tener correo electrónico.');

  const farmId = sanitizeId(settings.granjaId || generateFarmCode());
  const cleanFarmName = nonEmptyStr(farmName, 120, 'Mi Granja Avícola');
  const displayName = nonEmptyStr(user.displayName || email.split('@')[0], 100, 'Administrador');
  const nowIso = new Date().toISOString();
  const hlc = nextHlc(settings.dispositivoId);

  // Lote 1: /meta/bootstrap + /farms/{farmId} + /farms/{farmId}/members/{email}
  const batch1 = writeBatch(firestoreDb);
  batch1.set(doc(firestoreDb, 'meta', 'bootstrap'), {
    initialized: true,
    primaryFarmId: farmId,
    ownerUid: user.uid,
    ownerEmail: email,
    createdAt: nowIso,
    serverUpdatedAt: serverTimestamp(),
  });
  batch1.set(doc(firestoreDb, 'farms', farmId), {
    id: farmId,
    nombre: cleanFarmName,
    ownerUid: user.uid,
    ownerEmail: email,
    primaryAdminEmail: email,
    activeAdminCount: 1,
    cleanupVersion: 1,
    creadoEn: nowIso,
    actualizadoEn: hlc,
    serverUpdatedAt: serverTimestamp(),
  });
  batch1.set(doc(firestoreDb, 'farms', farmId, 'members', email), {
    id: email,
    granjaId: farmId,
    email,
    nombre: displayName,
    rol: 'Administrador',
    uid: user.uid,
    activo: true,
    creadoEn: nowIso,
    actualizadoEn: hlc,
    eliminadoEn: null,
    autor: `${displayName} (Administrador)`,
    autorUid: user.uid,
    serverUpdatedAt: serverTimestamp(),
  });

  try {
    await batch1.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `farms/${farmId}`);
  }

  // Lote 2: config/main + contadores/facturas + contadores/recibos
  const nextSettings: AppSettings = {
    ...settings,
    granjaId: farmId,
    granjaNombre: cleanFarmName,
    cachedAuthEmail: email,
    cachedAuthUid: user.uid,
    cachedAuthRole: 'Administrador',
    cachedAuthName: displayName,
    cloudHistoryLoaded: true,
  };
  await saveSettings(nextSettings);

  const batch2 = writeBatch(firestoreDb);
  batch2.set(
    doc(firestoreDb, 'farms', farmId, 'config', 'main'),
    buildConfigFirestorePayload(nextSettings, displayName, user.uid)
  );
  batch2.set(doc(firestoreDb, 'farms', farmId, 'contadores', 'facturas'), {
    ...buildSyncBase({}, 'facturas', farmId, settings.dispositivoId, displayName, user.uid),
    siguienteNumero: Math.max(1, nextSettings.facturacionConfig?.numeroInicial ?? 1),
  });
  batch2.set(doc(firestoreDb, 'farms', farmId, 'contadores', 'recibos'), {
    ...buildSyncBase({}, 'recibos', farmId, settings.dispositivoId, displayName, user.uid),
    siguienteNumero: 1,
  });

  try {
    await batch2.commit();
    await trackCloudUsage({ writes: 6 });
    recordLastFullDownloadAt();
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `farms/${farmId}/config/main`);
  }

  const member: FarmMember = {
    id: email,
    granjaId: farmId,
    dispositivoId: '',
    creadoEn: nowIso,
    actualizadoEn: hlc,
    eliminadoEn: null,
    autor: `${displayName} (Administrador)`,
    email,
    nombre: displayName,
    rol: 'Administrador',
    uid: user.uid,
    activo: true,
  };
  await db.farmMembers.put(member);
  await db.appMeta.put({
    key: CLOUD_AUTH_SNAPSHOT_KEY,
    value: { farmId, farmName: cleanFarmName, member },
  });

  return { farmId, member, nextSettings };
}

// --- Serializadores de payload hacia Firestore (estrictamente validados por firestore.rules) ---

function buildConfigFirestorePayload(
  settings: AppSettings,
  autor: string,
  autorUid: string
): Record<string, unknown> {
  return stripUndefined({
    ...buildSyncBase({}, 'main', settings.granjaId, settings.dispositivoId, autor, autorUid),
    granjaNombre: nonEmptyStr(settings.granjaNombre, 120, 'Mi Granja Avícola'),
    diasAlertaCobro: Math.max(1, Math.min(365, Math.round(settings.diasAlertaCobro || 15))),
    horaRecordatorioCierre: clampStr(settings.horaRecordatorioCierre || '16:00', 10),
    diasAlertaVejezHuevo: Math.max(1, Math.min(90, Math.round(settings.diasAlertaVejezHuevo || 7))),
    metodoProyeccionManana:
      settings.metodoProyeccionManana === 'promedio_7_dias' ? 'promedio_7_dias' : 'guia',
    modoVistaBodega:
      settings.modoVistaBodega === 'huevos' || settings.modoVistaBodega === 'docenas'
        ? settings.modoVistaBodega
        : 'panales',
    inventarioConfig: { ...DEFAULT_INVENTARIO_CONFIG, ...(settings.inventarioConfig ?? {}) },
    alertasConfig: { ...DEFAULT_ALERTAS_CONFIG, ...(settings.alertasConfig ?? {}) },
    facturacionConfig: { ...DEFAULT_FACTURACION_CONFIG, ...(settings.facturacionConfig ?? {}) },
    facturarSinInternet: Boolean(settings.facturarSinInternet),
    migradoConcentradoV1: Boolean(settings.migradoConcentradoV1),
    migradoRecogidasAlimentoV1: Boolean(settings.migradoRecogidasAlimentoV1),
  });
}

interface FirestoreWriteTarget {
  path: string; // subcollection/docId relativa a farms/{farmId}
  data: Record<string, unknown>;
}

function buildFirestoreTargetsForRecord(params: {
  tableName: SyncTableName | 'config' | 'members';
  rawRecord: Record<string, unknown>;
  settings: AppSettings;
  rol: RolUsuario;
  autorUid: string;
  autorNombre: string;
}): FirestoreWriteTarget[] {
  const { tableName, rawRecord, settings, rol, autorUid, autorNombre } = params;
  const farmId = settings.granjaId;
  const dispId = settings.dispositivoId;
  const isAdmin = rol === 'Administrador';
  const rec = rawRecord as unknown as SyncMeta & Record<string, unknown>;
  const targets: FirestoreWriteTarget[] = [];

  if (tableName === 'config') {
    if (!isAdmin) return [];
    targets.push({
      path: 'config/main',
      data: buildConfigFirestorePayload(settings, `${autorNombre} (${rol})`, autorUid),
    });
    targets.push({
      path: 'precios/parametros_costos',
      data: stripUndefined({
        ...buildSyncBase({}, 'parametros_costos', farmId, dispId, `${autorNombre} (${rol})`, autorUid),
        tipoPrecio: 'parametros_costos',
        valorResidualPct: settings.costosParametros?.valorResidualPct ?? DEFAULT_COSTOS_PARAMETROS.valorResidualPct,
        semanasAmortizacion:
          settings.costosParametros?.semanasAmortizacion ?? DEFAULT_COSTOS_PARAMETROS.semanasAmortizacion,
        precioBandejaCostosCOP:
          settings.costosParametros?.precioBandejaCOP ?? DEFAULT_COSTOS_PARAMETROS.precioBandejaCOP,
        precioKgAlimentoDefectoCOP:
          settings.costosParametros?.precioKgAlimentoDefectoCOP ??
          DEFAULT_COSTOS_PARAMETROS.precioKgAlimentoDefectoCOP,
        metodoCosteoHuevo: settings.metodoCosteoHuevo || 'peps_lote',
      }),
    });
    targets.push({
      path: 'gastos/categorias_config',
      data: stripUndefined({
        ...buildSyncBase({}, 'categorias_config', farmId, dispId, `${autorNombre} (${rol})`, autorUid),
        tipoGastoDoc: 'categorias_config',
        categoriasGastoConfig: settings.categoriasGastoConfig ?? DEFAULT_CATEGORIAS_GASTO,
        sugerenciasGastoOtro: settings.sugerenciasGastoOtro ?? [],
      }),
    });
    return targets;
  }

  if (tableName === 'members') {
    if (!isAdmin) return [];
    const m = rawRecord as unknown as FarmMember;
    const email = m.email.trim().toLowerCase();
    targets.push({
      path: `members/${email}`,
      data: stripUndefined({
        id: email,
        granjaId: farmId,
        email,
        nombre: nonEmptyStr(m.nombre, 100, email.split('@')[0]),
        rol: m.rol === 'Administrador' ? 'Administrador' : 'Operario',
        uid: m.uid ? clampStr(m.uid, 128) : null,
        activo: Boolean(m.activo),
        creadoEn: nonEmptyStr(m.creadoEn, 64, new Date().toISOString()),
        actualizadoEn: nonEmptyStr(m.actualizadoEn, 80, nextHlc(dispId)),
        eliminadoEn: m.eliminadoEn ? clampStr(m.eliminadoEn, 64) : null,
        autor: nonEmptyStr(m.autor || `${autorNombre} (${rol})`, 120, autorNombre),
        autorUid,
        serverUpdatedAt: serverTimestamp(),
      }),
    });
    return targets;
  }

  if (tableName === 'lotes') {
    if (!isAdmin) return [];
    const l = rawRecord as unknown as Lote;
    const id = sanitizeId(l.id);
    targets.push({
      path: `lotes/${id}`,
      data: stripUndefined({
        ...buildSyncBase(l, id, farmId, dispId, autorNombre, autorUid),
        razonSocial: clampStr(l.razonSocial, 120),
        lineaGenetica: nonEmptyStr(l.lineaGenetica, 60, 'Isa Brown'),
        numeroLote: nonEmptyStr(l.numeroLote, 80, 'Lote 1'),
        fechaNacimiento: safeDateStr(l.fechaNacimiento),
        pollitasRecibidas: Math.max(0, Number(l.pollitasRecibidas) || 0),
        avesEncasetadasManual: l.avesEncasetadasManual ?? null,
        directorProduccion: clampStr(l.directorProduccion, 120),
        granjaLevante: clampStr(l.granjaLevante, 120),
        granjaProduccion: clampStr(l.granjaProduccion, 120),
        localizacion: clampStr(l.localizacion, 120),
        altitud: l.altitud || '1.001-1.400',
        numeroGalpon: clampStr(l.numeroGalpon, 40),
        tipoAlojamiento: clampStr(l.tipoAlojamiento, 100),
        programaLuz: clampStr(l.programaLuz, 120),
        equipoComederosBebederos: clampStr(l.equipoComederosBebederos, 120),
        marcaAlimento: clampStr(l.marcaAlimento, 120),
        presentacionAlimento: l.presentacionAlimento || 'bulto_40',
        semanaTrasladoProduccion: Number(l.semanaTrasladoProduccion) || 18,
        servicioTecnico: clampStr(l.servicioTecnico, 120),
        pesosHuevoConfig:
          l.pesosHuevoConfig && typeof l.pesosHuevoConfig === 'object' && !Array.isArray(l.pesosHuevoConfig)
            ? l.pesosHuevoConfig
            : { ...DEFAULT_EGG_WEIGHTS },
      }),
    });
    return targets;
  }

  if (tableName === 'recogidasHuevo') {
    const r = rawRecord as unknown as RecogidaHuevo;
    const id = sanitizeId(r.id);
    targets.push({
      path: `recogidas/${id}`,
      data: stripUndefined({
        ...buildSyncBase(r, id, farmId, dispId, autorNombre, autorUid),
        loteId: sanitizeId(r.loteId),
        fecha: safeDateStr(r.fecha),
        hora: clampStr(r.hora || '12:00', 10),
        cantidad: Math.max(0, Math.round(Number(r.cantidad) || 0)),
        clasificacion: r.clasificacion ?? null,
        esMigrada: r.esMigrada ?? false,
        porVerificar: Boolean(r.porVerificar),
        supera100Individual: Boolean(r.supera100Individual),
        verificadoConfirmado: Boolean(r.verificadoConfirmado),
        verificadoNota: clampStr(r.verificadoNota, 300),
        verificadoPor: r.verificadoPor ? clampStr(r.verificadoPor, 120) : undefined,
        verificadoEn: r.verificadoEn ? clampStr(r.verificadoEn, 64) : undefined,
        observaciones: clampStr(r.observaciones, 400),
      }),
    });
    return targets;
  }

  if (tableName === 'registrosAlimentoDia') {
    const a = rawRecord as unknown as RegistroAlimentoDia;
    const loteId = sanitizeId(a.loteId);
    const fecha = safeDateStr(a.fecha);
    const docId = `${loteId}_${fecha}`;
    targets.push({
      path: `alimento_dia/${docId}`,
      data: stripUndefined({
        ...buildSyncBase(a, docId, farmId, dispId, autorNombre, autorUid),
        loteId,
        fecha,
        hora: clampStr(a.hora || '07:00', 10),
        etapa: a.etapa === 'levante' ? 'levante' : 'produccion',
        productoConcentradoId: a.productoConcentradoId ? sanitizeId(a.productoConcentradoId) : undefined,
        consumoModo: a.consumoModo === 'kg' ? 'kg' : 'bultos',
        consumoCantidad: Math.max(0, Number(a.consumoCantidad) || 0),
        litrosAgua: Math.max(0, Number(a.litrosAgua) || 0),
        observaciones: clampStr(a.observaciones, 500),
      }),
    });
    return targets;
  }

  if (tableName === 'registrosLevante') {
    const r = rawRecord as unknown as RegistroDiarioLevante;
    const id = sanitizeId(r.id);
    targets.push({
      path: `aves_dia/${id}`,
      data: stripUndefined({
        ...buildSyncBase(r, id, farmId, dispId, autorNombre, autorUid),
        tipoRegistro: 'levante',
        loteId: sanitizeId(r.loteId),
        fecha: safeDateStr(r.fecha),
        mortalidad: Number(r.mortalidad) || 0,
        seleccion: Number(r.seleccion) || 0,
        avesVendidasTrasladadas: Number(r.avesVendidasTrasladadas) || 0,
        litrosAgua: Number(r.litrosAgua) || 0,
        documentoEntradaAlimento: clampStr(r.documentoEntradaAlimento, 120),
        bultosEntran: Number(r.bultosEntran) || 0,
        consumoModo: r.consumoModo || 'bultos',
        consumoCantidad: Number(r.consumoCantidad) || 0,
        productoConcentradoId: r.productoConcentradoId ? sanitizeId(r.productoConcentradoId) : undefined,
        bultosTrasladados: Number(r.bultosTrasladados) || 0,
        pesoPromedioG: r.pesoPromedioG ?? null,
        uniformidadPct: r.uniformidadPct ?? null,
        observaciones: clampStr(r.observaciones, 500),
      }),
    });
    if (isAdmin && (r.valorPorBulto ?? 0) > 0) {
      const valId = `aves-val-${id}`;
      targets.push({
        path: `gastos/${valId}`,
        data: stripUndefined({
          ...buildSyncBase(r, valId, farmId, dispId, autorNombre, autorUid),
          tipoGastoDoc: 'aves_valor',
          loteId: sanitizeId(r.loteId),
          fecha: safeDateStr(r.fecha),
          valorPorBulto: Number(r.valorPorBulto) || 0,
        }),
      });
    }
    return targets;
  }

  if (tableName === 'registrosProduccion') {
    const r = rawRecord as unknown as RegistroDiarioProduccion;
    const id = sanitizeId(r.id);
    targets.push({
      path: `aves_dia/${id}`,
      data: stripUndefined({
        ...buildSyncBase(r, id, farmId, dispId, autorNombre, autorUid),
        tipoRegistro: 'produccion',
        loteId: sanitizeId(r.loteId),
        fecha: safeDateStr(r.fecha),
        mortalidad: Number(r.mortalidad) || 0,
        seleccion: Number(r.seleccion) || 0,
        avesVendidasTrasladadas: Number(r.avesVendidasTrasladadas) || 0,
        litrosAgua: Number(r.litrosAgua) || 0,
        documentoEntradaAlimento: clampStr(r.documentoEntradaAlimento, 120),
        bultosEntran: Number(r.bultosEntran) || 0,
        consumoModo: r.consumoModo || 'bultos',
        consumoCantidad: Number(r.consumoCantidad) || 0,
        productoConcentradoId: r.productoConcentradoId ? sanitizeId(r.productoConcentradoId) : undefined,
        bultosTrasladados: Number(r.bultosTrasladados) || 0,
        huevosProducidos: Number(r.huevosProducidos) || 0,
        descarteCantidad: Number(r.descarteCantidad) || 0,
        descarteComprador: clampStr(r.descarteComprador, 120),
        pesoPromedioG: r.pesoPromedioG ?? null,
        uniformidadPct: r.uniformidadPct ?? null,
        observaciones: clampStr(r.observaciones, 500),
      }),
    });
    if (isAdmin && ((r.valorPorBulto ?? 0) > 0 || (r.descartePrecioPromedio ?? 0) > 0)) {
      const valId = `aves-val-${id}`;
      targets.push({
        path: `gastos/${valId}`,
        data: stripUndefined({
          ...buildSyncBase(r, valId, farmId, dispId, autorNombre, autorUid),
          tipoGastoDoc: 'aves_valor',
          loteId: sanitizeId(r.loteId),
          fecha: safeDateStr(r.fecha),
          valorPorBulto: Number(r.valorPorBulto) || 0,
          descartePrecioPromedio: Number(r.descartePrecioPromedio) || 0,
        }),
      });
    }
    return targets;
  }

  if (tableName === 'manejosSanitarios') {
    const m = rawRecord as unknown as ManejoSanitario;
    const id = sanitizeId(m.id);
    targets.push({
      path: `aves_dia/${id}`,
      data: stripUndefined({
        ...buildSyncBase(m, id, farmId, dispId, autorNombre, autorUid),
        tipoRegistro: 'manejo',
        loteId: sanitizeId(m.loteId),
        diaVida: Number(m.diaVida) || 1,
        fechaEjecutada: m.fechaEjecutada ? safeDateStr(m.fechaEjecutada) : null,
        descripcion: clampStr(m.descripcion, 240),
        via: m.via || 'agua',
        dosisPedir: clampStr(m.dosisPedir, 120),
        proveedorEjecutante: clampStr(m.proveedorEjecutante, 120),
        identificacionProducto: clampStr(m.identificacionProducto, 120),
        jornales: Number(m.jornales) || 0,
        observaciones: clampStr(m.observaciones, 500),
      }),
    });
    if (isAdmin && (m.costoLote ?? 0) > 0) {
      const valId = `aves-val-${id}`;
      targets.push({
        path: `gastos/${valId}`,
        data: stripUndefined({
          ...buildSyncBase(m, valId, farmId, dispId, autorNombre, autorUid),
          tipoGastoDoc: 'aves_valor',
          loteId: sanitizeId(m.loteId),
          costoLote: Number(m.costoLote) || 0,
        }),
      });
    }
    return targets;
  }

  if (tableName === 'movimientosInventario') {
    const mv = rawRecord as unknown as MovimientoInventario;
    const id = sanitizeId(mv.id);
    targets.push({
      path: `aves_dia/${id}`,
      data: stripUndefined({
        ...buildSyncBase(mv, id, farmId, dispId, autorNombre, autorUid),
        tipoRegistro: 'movimiento_inventario',
        loteId: sanitizeId(mv.loteId),
        fecha: safeDateStr(mv.fecha),
        categoria: mv.categoria,
        tipoMovimiento: mv.tipoMovimiento,
        cantidad: Number(mv.cantidad) || 0,
        numeroDocumento: clampStr(mv.numeroDocumento, 80),
        observaciones: clampStr(mv.observaciones, 500),
      }),
    });
    if (isAdmin && (mv.valorVentaSacosCOP ?? 0) > 0) {
      const valId = `aves-val-${id}`;
      targets.push({
        path: `gastos/${valId}`,
        data: stripUndefined({
          ...buildSyncBase(mv, valId, farmId, dispId, autorNombre, autorUid),
          tipoGastoDoc: 'aves_valor',
          loteId: sanitizeId(mv.loteId),
          fecha: safeDateStr(mv.fecha),
          valorVentaSacosCOP: Number(mv.valorVentaSacosCOP) || 0,
        }),
      });
    }
    return targets;
  }

  if (tableName === 'clasificacionesHuevo') {
    const c = rawRecord as unknown as ClasificacionHuevoDiaria;
    const id = sanitizeId(c.id);
    targets.push({
      path: `movimientos_huevo/${id}`,
      data: stripUndefined({
        ...buildSyncBase(c, id, farmId, dispId, autorNombre, autorUid),
        tipoMovimiento: 'clasificacion',
        loteId: sanitizeId(c.loteId),
        fecha: safeDateStr(c.fecha),
        AAAA: Number(c.AAAA) || 0,
        AAA: Number(c.AAA) || 0,
        AA: Number(c.AA) || 0,
        A: Number(c.A) || 0,
        B: Number(c.B) || 0,
        C: Number(c.C) || 0,
        Congolo: Number(c.Congolo) || 0,
        revolturaGrande: Number(c.revolturaGrande) || 0,
        revolturaMediana: Number(c.revolturaMediana) || 0,
        revolturaPequena: Number(c.revolturaPequena) || 0,
        problemaColor: Number(c.problemaColor) || 0,
        problemaCascara: Number(c.problemaCascara) || 0,
        vencido: Number(c.vencido) || 0,
        roto: Number(c.roto) || 0,
        observaciones: clampStr(c.observaciones, 500),
      }),
    });
    return targets;
  }

  if (tableName === 'otrasSalidasHuevo') {
    const o = rawRecord as unknown as OtraSalidaHuevo;
    const id = sanitizeId(o.id);
    targets.push({
      path: `movimientos_huevo/${id}`,
      data: stripUndefined({
        ...buildSyncBase(o, id, farmId, dispId, autorNombre, autorUid),
        tipoMovimiento: 'otra_salida',
        loteId: o.loteId ? sanitizeId(o.loteId) : undefined,
        fecha: safeDateStr(o.fecha),
        calidad: o.calidad,
        cantidad: Number(o.cantidad) || 0,
        unidad: o.unidad,
        cantidadHuevos: Number(o.cantidadHuevos) || 0,
        motivo: o.motivo,
        notas: clampStr(o.notas, 500),
      }),
    });
    return targets;
  }

  if (tableName === 'ajustesBodega') {
    if (!isAdmin) return [];
    const a = rawRecord as unknown as AjusteBodegaHuevo;
    const id = sanitizeId(a.id);
    targets.push({
      path: `movimientos_huevo/${id}`,
      data: stripUndefined({
        ...buildSyncBase(a, id, farmId, dispId, autorNombre, autorUid),
        tipoMovimiento: 'ajuste',
        fecha: safeDateStr(a.fecha),
        calidad: a.calidad,
        conteoFisicoHuevos: Number(a.conteoFisicoHuevos) || 0,
        saldoSistemaHuevos: Number(a.saldoSistemaHuevos) || 0,
        diferenciaHuevos: Number(a.diferenciaHuevos) || 0,
        motivo: a.motivo,
        notas: clampStr(a.notas, 500),
      }),
    });
    return targets;
  }

  if (tableName === 'pedidosHuevo') {
    if (!isAdmin) return [];
    const p = rawRecord as unknown as PedidoHuevo;
    const id = sanitizeId(p.id);
    targets.push({
      path: `movimientos_huevo/${id}`,
      data: stripUndefined({
        ...buildSyncBase(p, id, farmId, dispId, autorNombre, autorUid),
        tipoMovimiento: 'pedido',
        fecha: safeDateStr(p.fechaEntrega),
        fechaPedido: safeDateStr(p.fechaPedido),
        fechaEntrega: safeDateStr(p.fechaEntrega),
        clienteId: sanitizeId(p.clienteId),
        clienteNombre: clampStr(p.clienteNombre, 120),
        items: p.items ?? [],
        totalHuevos: Number(p.totalHuevos) || 0,
        estado: p.estado,
        notas: clampStr(p.notas, 500),
      }),
    });
    return targets;
  }

  if (tableName === 'salidasHuevo') {
    if (!isAdmin) return [];
    const s = rawRecord as unknown as SalidaHuevo;
    const id = sanitizeId(s.id);
    targets.push({
      path: `movimientos_huevo/${id}`,
      data: stripUndefined({
        ...buildSyncBase(s, id, farmId, dispId, autorNombre, autorUid),
        tipoMovimiento: 'legacy_salida',
        loteId: sanitizeId(s.loteId),
        fecha: safeDateStr(s.fecha),
        cantidad: Number(s.cantidad) || 0,
        tipo: s.tipo,
        numeroDocumento: clampStr(s.numeroDocumento, 80),
        destinoCliente: clampStr(s.destinoCliente, 120),
      }),
    });
    return targets;
  }

  if (tableName === 'productosConcentrado') {
    if (!isAdmin) return [];
    const p = rawRecord as unknown as ProductoConcentrado;
    const id = sanitizeId(p.id);
    targets.push({
      path: `movimientos_concentrado/${id}`,
      data: stripUndefined({
        ...buildSyncBase(p, id, farmId, dispId, autorNombre, autorUid),
        tipoRegistro: 'producto',
        nombre: nonEmptyStr(p.nombre, 120, 'Concentrado'),
        fase: p.fase,
        marca: clampStr(p.marca, 80),
        kgPorBulto: Number(p.kgPorBulto) || 40,
        stockMinimoBultos: Number(p.stockMinimoBultos) || 0,
        activo: Boolean(p.activo),
      }),
    });
    return targets;
  }

  if (tableName === 'movimientosConcentrado') {
    const m = rawRecord as unknown as MovimientoConcentrado;
    if (!isAdmin && !(m.tipo === 'entrada' && m.precioPendiente)) return [];
    const id = sanitizeId(m.id);
    targets.push({
      path: `movimientos_concentrado/${id}`,
      data: stripUndefined({
        ...buildSyncBase(m, id, farmId, dispId, autorNombre, autorUid),
        tipoRegistro: 'movimiento',
        fecha: safeDateStr(m.fecha),
        productoId: sanitizeId(m.productoId),
        tipo: m.tipo,
        cantidadBultos: Number(m.cantidadBultos) || 0,
        cantidadKg: Number(m.cantidadKg) || 0,
        proveedor: clampStr(m.proveedor, 120),
        numeroFactura: clampStr(m.numeroFactura, 60),
        precioPendiente: isAdmin ? Boolean(m.precioPendiente) : true,
        motivo: m.motivo ? clampStr(m.motivo, 80) : undefined,
        conteoFisicoBultos: m.conteoFisicoBultos,
        conteoFisicoKg: m.conteoFisicoKg,
        notas: clampStr(m.notas, 500),
        origenLegacyKey: m.origenLegacyKey ? clampStr(m.origenLegacyKey, 120) : undefined,
      }),
    });
    if (isAdmin && ((m.precioPorBultoCOP ?? 0) > 0 || (m.totalCOP ?? 0) > 0 || (m.valorVentaCOP ?? 0) > 0)) {
      const valId = `conc-val-${id}`;
      targets.push({
        path: `gastos/${valId}`,
        data: stripUndefined({
          ...buildSyncBase(m, valId, farmId, dispId, autorNombre, autorUid),
          tipoGastoDoc: 'concentrado_valor',
          movimientoId: id,
          fecha: safeDateStr(m.fecha),
          formaPago: m.formaPago || 'efectivo',
          precioPorBultoCOP: Number(m.precioPorBultoCOP) || 0,
          totalCOP: Number(m.totalCOP) || 0,
          valorVentaCOP: Number(m.valorVentaCOP) || 0,
        }),
      });
    }
    return targets;
  }

  if (tableName === 'cierresDia') {
    if (!isAdmin) return [];
    const c = rawRecord as unknown as CierreDiaBodega;
    const id = sanitizeId(c.id);
    targets.push({
      path: `cierres_dia/${id}`,
      data: stripUndefined({
        ...buildSyncBase(c, id, farmId, dispId, autorNombre, autorUid),
        tipoCierre: 'bodega',
        fecha: safeDateStr(c.fecha),
        confirmado: Boolean(c.confirmado),
        confirmadoPor: c.confirmadoPor ? clampStr(c.confirmadoPor, 120) : undefined,
        confirmadoEn: c.confirmadoEn ? clampStr(c.confirmadoEn, 64) : undefined,
        sinVentas: Boolean(c.sinVentas),
        saldoInicialHuevos: Number(c.saldoInicialHuevos) || 0,
        entraHoyHuevos: Number(c.entraHoyHuevos) || 0,
        vendidoHoyHuevos: Number(c.vendidoHoyHuevos) || 0,
        otrasSalidasHoyHuevos: Number(c.otrasSalidasHoyHuevos) || 0,
        ajustesHoyHuevos: Number(c.ajustesHoyHuevos) || 0,
        saldoFinalHuevos: Number(c.saldoFinalHuevos) || 0,
        saldoFinalPorCalidad: c.saldoFinalPorCalidad ?? {},
        saldoConcentradoPorProducto: c.saldoConcentradoPorProducto ?? {},
        notas: clampStr(c.notas, 500),
      }),
    });
    const valId = `cierre-val-${id}`;
    targets.push({
      path: `gastos/${valId}`,
      data: stripUndefined({
        ...buildSyncBase(c, valId, farmId, dispId, autorNombre, autorUid),
        tipoGastoDoc: 'cierre_valor',
        fecha: safeDateStr(c.fecha),
        vendidoCOP: Number(c.vendidoCOP) || 0,
        ingresadoCOP: Number(c.ingresadoCOP) || 0,
        porCobrarCOP: Number(c.porCobrarCOP) || 0,
      }),
    });
    return targets;
  }

  if (tableName === 'cierresRecogida') {
    const c = rawRecord as unknown as CierreRecogidaLote;
    const id = sanitizeId(c.id);
    targets.push({
      path: `cierres_dia/${id}`,
      data: stripUndefined({
        ...buildSyncBase(c, id, farmId, dispId, autorNombre, autorUid),
        tipoCierre: 'recogida_lote',
        loteId: sanitizeId(c.loteId),
        fecha: safeDateStr(c.fecha),
        cerrado: Boolean(c.cerrado),
        cerradoHora: clampStr(c.cerradoHora || '17:00', 10),
        cerradoPor: clampStr(c.cerradoPor || autorNombre, 120),
        cerradoEn: clampStr(c.cerradoEn || new Date().toISOString(), 64),
      }),
    });
    return targets;
  }

  if (tableName === 'ventasHuevo') {
    const v = rawRecord as unknown as VentaHuevo;
    const id = sanitizeId(v.id);
    const itemsNoPrice = (v.items ?? []).slice(0, 30).map((it) => ({
      calidad: it.calidad,
      cantidad: Number(it.cantidad) || 0,
      unidad: it.unidad,
      cantidadHuevos: Number(it.cantidadHuevos) || 0,
    }));
    if (itemsNoPrice.length === 0) return [];
    const valorPendiente = isAdmin ? Boolean(v.valorPendiente) : true;
    targets.push({
      path: `ventas/${id}`,
      data: stripUndefined({
        ...buildSyncBase(v, id, farmId, dispId, autorNombre, autorUid),
        loteId: v.loteId ? sanitizeId(v.loteId) : undefined,
        fecha: safeDateStr(v.fecha),
        horaCreacion: v.horaCreacion ? clampStr(v.horaCreacion, 10) : undefined,
        clienteId: nonEmptyStr(v.clienteId, 100, 'cli-general'),
        clienteNombre: nonEmptyStr(v.clienteNombre, 120, 'Cliente general'),
        numeroFactura: nonEmptyStr(v.numeroFactura, 60, PENDIENTE_NUMERO_LABEL),
        serieDispositivo: clampStr(v.serieDispositivo ?? '', 10),
        numeroPendiente: Boolean(v.numeroPendiente || isPendienteNumero(v.numeroFactura)),
        items: itemsNoPrice,
        totalHuevos: Math.max(0, Math.round(Number(v.totalHuevos) || 0)),
        estado: v.estado ?? 'pendiente',
        valorPendiente,
        motivoAnulacion: v.motivoAnulacion ?? null,
        anuladaEn: v.anuladaEn ?? null,
        anuladaPor: v.anuladaPor ?? null,
        reabiertaEn: v.reabiertaEn ?? null,
        reabiertaPor: v.reabiertaPor ?? null,
        motivoReapertura: v.motivoReapertura ?? null,
        notas: clampStr(v.notas, 500),
        asignacionesLote: v.asignacionesLote ?? [],
      }),
    });
    if (isAdmin && !valorPendiente) {
      targets.push({
        path: `ventas_valores/${id}`,
        data: stripUndefined({
          ...buildSyncBase(v, id, farmId, dispId, autorNombre, autorUid),
          itemsPrecios: (v.items ?? []).slice(0, 30).map((it) => ({
            calidad: it.calidad,
            precioPorUnidadCOP: Math.max(0, Number(it.precioPorUnidadCOP) || 0),
            subtotalCOP: Math.max(0, Number(it.subtotalCOP) || 0),
          })),
          subtotalVentaCOP: Math.max(0, Number(v.subtotalVentaCOP) || 0),
          descuentoCOP: Math.max(0, Number(v.descuentoCOP) || 0),
          totalCobrarCOP: Math.max(0, Number(v.totalCobrarCOP) || 0),
          formaPago: normalizeFormaPagoVenta(v.formaPago),
          valorPagadoInicialCOP: Math.max(0, Number(v.valorPagadoInicialCOP) || 0),
          fechaLimitePago: nullableDateStr(v.fechaLimitePago),
          fechaCancelacion: nullableDateStr(v.fechaCancelacion),
          estado: v.estado ?? 'pendiente',
        }),
      });
    }
    return targets;
  }

  if (tableName === 'cobrosAbono') {
    if (!isAdmin) return [];
    const a = rawRecord as unknown as CobroAbono;
    const id = sanitizeId(a.id);
    targets.push({
      path: `abonos/${id}`,
      data: stripUndefined({
        ...buildSyncBase(a, id, farmId, dispId, autorNombre, autorUid),
        ventaId: sanitizeId(a.ventaId),
        clienteId: nonEmptyStr(a.clienteId, 100, 'cli-general'),
        loteId: a.loteId ? sanitizeId(a.loteId) : undefined,
        numeroRecibo: a.numeroRecibo ? clampStr(a.numeroRecibo, 60) : PENDIENTE_NUMERO_LABEL,
        serieDispositivo: clampStr(a.serieDispositivo ?? '', 10),
        numeroPendiente: Boolean(a.numeroPendiente || isPendienteNumero(a.numeroRecibo)),
        fecha: safeDateStr(a.fecha),
        montoCOP: Math.max(0, Number(a.montoCOP) || 0),
        formaPago: a.formaPago === 'transferencia' ? 'transferencia' : 'efectivo',
        notas: clampStr(a.notas, 500),
      }),
    });
    return targets;
  }

  if (tableName === 'preciosCalidad') {
    if (!isAdmin) return [];
    const p = rawRecord as unknown as PrecioCalidadHuevo;
    const id = sanitizeId(p.id);
    targets.push({
      path: `precios/${id}`,
      data: stripUndefined({
        ...buildSyncBase(p, id, farmId, dispId, autorNombre, autorUid),
        tipoPrecio: 'general',
        calidad: p.calidad,
        precioPorHuevoCOP: Number(p.precioPorHuevoCOP) || 0,
        precioBandejaCOP: Number(p.precioBandejaCOP) || Math.round((p.precioPorHuevoCOP || 0) * 30),
        precioDocenaCOP: Number(p.precioDocenaCOP) || Math.round((p.precioPorHuevoCOP || 0) * 12),
        precioAnteriorPorHuevoCOP: p.precioAnteriorPorHuevoCOP ?? null,
        fechaVigencia: safeDateStr(p.fechaVigencia),
        origen: p.origen ?? 'manual',
        notas: clampStr(p.notas, 400),
      }),
    });
    return targets;
  }

  if (tableName === 'clientesHuevo') {
    const c = rawRecord as unknown as ClienteHuevo;
    const id = sanitizeId(c.id);
    targets.push({
      path: `clientes/${id}`,
      data: stripUndefined({
        ...buildSyncBase(c, id, farmId, dispId, autorNombre, autorUid),
        nombre: nonEmptyStr(c.nombre, 120, 'Cliente'),
        telefono: clampStr(c.telefono, 40),
        notas: clampStr(c.notas, 400),
      }),
    });
    if (isAdmin && c.preciosEspeciales && Object.keys(c.preciosEspeciales).length > 0) {
      const espId = `cli-esp-${id}`;
      targets.push({
        path: `precios/${espId}`,
        data: stripUndefined({
          ...buildSyncBase(c, espId, farmId, dispId, autorNombre, autorUid),
          tipoPrecio: 'cliente_especial',
          clienteId: id,
          preciosEspeciales: c.preciosEspeciales,
        }),
      });
    }
    return targets;
  }

  if (tableName === 'gastosGenerales') {
    if (!isAdmin) return [];
    const g = rawRecord as unknown as GastoGeneral;
    const id = sanitizeId(g.id);
    // IMPORTANTE: fotoComprobanteDataUrl nunca se sube a Firestore (solo local en teléfono)
    targets.push({
      path: `gastos/${id}`,
      data: stripUndefined({
        ...buildSyncBase(g, id, farmId, dispId, autorNombre, autorUid),
        tipoGastoDoc: 'general',
        fecha: safeDateStr(g.fecha),
        categoriaId: g.categoriaId,
        nombrePersonalizado: g.nombrePersonalizado,
        descripcion: clampStr(g.descripcion, 300),
        valorCOP: Number(g.valorCOP) || 0,
        proveedor: clampStr(g.proveedor, 120),
        formaPago: g.formaPago || 'efectivo',
        loteIds: g.loteIds ?? ['GRANJA'],
        revisadoPorAdmin: Boolean(g.revisadoPorAdmin),
        recurrenteOrigenId: g.recurrenteOrigenId ?? null,
      }),
    });
    return targets;
  }

  if (tableName === 'gastosRecurrentes') {
    if (!isAdmin) return [];
    const r = rawRecord as unknown as GastoRecurrente;
    const id = sanitizeId(r.id);
    targets.push({
      path: `gastos/${id}`,
      data: stripUndefined({
        ...buildSyncBase(r, id, farmId, dispId, autorNombre, autorUid),
        tipoGastoDoc: 'recurrente',
        categoriaId: r.categoriaId,
        nombrePersonalizado: r.nombrePersonalizado,
        descripcion: clampStr(r.descripcion, 300),
        valorCOP: Number(r.valorCOP) || 0,
        proveedor: clampStr(r.proveedor, 120),
        formaPago: r.formaPago || 'efectivo',
        loteIds: r.loteIds ?? ['GRANJA'],
        frecuencia: r.frecuencia,
        proximoVencimiento: safeDateStr(r.proximoVencimiento),
        ultimaAplicacion: r.ultimaAplicacion ?? null,
        activo: Boolean(r.activo),
      }),
    });
    return targets;
  }

  if (tableName === 'costosLevante') {
    if (!isAdmin) return [];
    const c = rawRecord as unknown as CostoLevanteSemana;
    const id = sanitizeId(c.id);
    targets.push({
      path: `gastos/${id}`,
      data: stripUndefined({
        ...buildSyncBase(c, id, farmId, dispId, autorNombre, autorUid),
        tipoGastoDoc: 'costo_levante',
        loteId: sanitizeId(c.loteId),
        semana: Number(c.semana) || 1,
        alistamiento: Number(c.alistamiento) || 0,
        pollitas: Number(c.pollitas) || 0,
        alimentoManualOverride: c.alimentoManualOverride ?? null,
        tratamientos: Number(c.tratamientos) || 0,
        fumigacionDesinfeccion: Number(c.fumigacionDesinfeccion) || 0,
        laboratorioControlInmune: Number(c.laboratorioControlInmune) || 0,
        vacunasManualOverride: c.vacunasManualOverride ?? null,
        manoObraNomina: Number(c.manoObraNomina) || 0,
        horasExtras: Number(c.horasExtras) || 0,
        manoObraTemporal: Number(c.manoObraTemporal) || 0,
        canonArriendoDepreciacion: Number(c.canonArriendoDepreciacion) || 0,
        gasCalefaccion: Number(c.gasCalefaccion) || 0,
        gastosComunes: Number(c.gastosComunes) || 0,
        agua: Number(c.agua) || 0,
        electricidad: Number(c.electricidad) || 0,
        telefonoInternet: Number(c.telefonoInternet) || 0,
        varios: Number(c.varios) || 0,
        observaciones: clampStr(c.observaciones, 500),
      }),
    });
    return targets;
  }

  if (tableName === 'costosProduccion') {
    if (!isAdmin) return [];
    const c = rawRecord as unknown as CostoProduccionSemana;
    const id = sanitizeId(c.id);
    targets.push({
      path: `gastos/${id}`,
      data: stripUndefined({
        ...buildSyncBase(c, id, farmId, dispId, autorNombre, autorUid),
        tipoGastoDoc: 'costo_produccion',
        loteId: sanitizeId(c.loteId),
        semana: Number(c.semana) || 19,
        esMensual: Boolean(c.esMensual),
        alimentoManualOverride: c.alimentoManualOverride ?? null,
        materiaPrima: Number(c.materiaPrima) || 0,
        gastosPersonal: Number(c.gastosPersonal) || 0,
        honorarios: Number(c.honorarios) || 0,
        impuestos: Number(c.impuestos) || 0,
        arrendamientos: Number(c.arrendamientos) || 0,
        serviciosPublicos: Number(c.serviciosPublicos) || 0,
        gastosLegales: Number(c.gastosLegales) || 0,
        mantenimientoReparaciones: Number(c.mantenimientoReparaciones) || 0,
        adecuacionInstalaciones: Number(c.adecuacionInstalaciones) || 0,
        gastosViaje: Number(c.gastosViaje) || 0,
        depreciaciones: Number(c.depreciaciones) || 0,
        amortizacionManualOverride: c.amortizacionManualOverride ?? null,
        vacunasMedicamentos: Number(c.vacunasMedicamentos) || 0,
        bandejaManualOverride: c.bandejaManualOverride ?? null,
        mortalidadManualOverride: c.mortalidadManualOverride ?? null,
        diversos: Number(c.diversos) || 0,
        observaciones: clampStr(c.observaciones, 500),
      }),
    });
    return targets;
  }

  if (tableName === 'ventasSemanales') {
    if (!isAdmin) return [];
    const v = rawRecord as unknown as VentaSemanal;
    const id = sanitizeId(v.id);
    targets.push({
      path: `gastos/${id}`,
      data: stripUndefined({
        ...buildSyncBase(v, id, farmId, dispId, autorNombre, autorUid),
        tipoGastoDoc: 'venta_semanal',
        loteId: sanitizeId(v.loteId),
        semana: Number(v.semana) || 19,
        preciosPorTipo: v.preciosPorTipo ?? {},
        cantidadesOverride: v.cantidadesOverride,
        avesDescarteCantidad: v.avesDescarteCantidad,
        avesDescartePrecioUnit: v.avesDescartePrecioUnit,
        observaciones: clampStr(v.observaciones, 500),
      }),
    });
    return targets;
  }

  if (tableName === 'alertasProductivas') {
    const a = rawRecord as unknown as AlertaProductiva;
    const id = sanitizeId(a.id);
    targets.push({
      path: `alertas/${id}`,
      data: stripUndefined({
        ...buildSyncBase(a, id, farmId, dispId, autorNombre, autorUid),
        loteId: sanitizeId(a.loteId),
        fecha: safeDateStr(a.fecha),
        tipo: a.tipo,
        nivel: a.nivel,
        valorActual: Number(a.valorActual) || 0,
        valorBase10d: a.valorBase10d ?? null,
        valorEsperado: a.valorEsperado ?? null,
        valorGuia: a.valorGuia ?? null,
        caidaPuntos: a.caidaPuntos ?? null,
        desviacionPct: a.desviacionPct ?? null,
        diasBaseUsados: Number(a.diasBaseUsados) || 0,
        checklist: a.checklist ?? {},
        estado: a.estado === 'atendida' ? 'atendida' : 'activa',
        accionTomada: a.accionTomada ?? '',
        accionFecha: a.accionFecha,
        accionResponsable: a.accionResponsable,
        seguimientoResultado: a.seguimientoResultado ?? null,
        seguimientoDetalle: a.seguimientoDetalle ?? null,
      }),
    });
    return targets;
  }

  if (tableName === 'historialCambios') {
    const h = rawRecord as unknown as HistorialCambio;
    const isMoneyEntry =
      Boolean(h.contieneDinero) ||
      h.tipoDato === 'abono' ||
      h.tipoDato === 'gasto' ||
      h.tipoDato === 'precio';
    if (isMoneyEntry && !isAdmin) return [];
    const id = sanitizeId(h.id);
    const collectionName = isMoneyEntry ? 'historial_cambios_admin' : 'historial_cambios';
    targets.push({
      path: `${collectionName}/${id}`,
      data: stripUndefined({
        ...buildSyncBase(h, id, farmId, dispId, autorNombre, autorUid),
        eliminadoEn: null,
        fecha: safeDateStr(h.fecha),
        hora: nonEmptyStr(h.hora || '12:00', 10, '12:00'),
        fechaHoraISO: nonEmptyStr(h.fechaHoraISO, 64, new Date().toISOString()),
        autorNombre: nonEmptyStr(h.autorNombre || autorNombre, 120, 'Usuario'),
        autorRol: h.autorRol === 'Administrador' ? 'Administrador' : 'Operario',
        accion: h.accion,
        tipoDato: h.tipoDato,
        registroTabla: nonEmptyStr(h.registroTabla, 60, 'recogidasHuevo'),
        registroId: nonEmptyStr(h.registroId, 140, id),
        loteId: h.loteId ? clampStr(h.loteId, 140) : null,
        loteNombre: h.loteNombre ? clampStr(h.loteNombre, 120) : null,
        resumenCorto: nonEmptyStr(h.resumenCorto, 300, 'Cambio registrado'),
        detalleCompleto: nonEmptyStr(h.detalleCompleto, 800, 'Cambio registrado en la granja.'),
        valorAnterior: h.valorAnterior ? clampStr(h.valorAnterior, 240) : null,
        valorNuevo: h.valorNuevo ? clampStr(h.valorNuevo, 240) : null,
        contieneDinero: isMoneyEntry,
      }),
    });
    return targets;
  }

  // `guiasGeneticas` se empaquetan agrupadas por línea genética
  return targets;
}

// --- Cola persistente de escritura (syncOutbox) con agrupación de 5 s ---

let debounceTimer: ReturnType<typeof setTimeout> | null = null;
let outboxFlushInFlight = false;
let activeCallbacks: FirestoreSyncCallbacks | null = null;

async function notifySyncStatus(syncing = false): Promise<void> {
  const [count, usage] = await Promise.all([
    db.syncOutbox.count().catch(() => 0),
    getCloudUsageStats().catch(() => ({
      dateISO: todayISO(),
      readsToday: 0,
      writesToday: 0,
      quotaExceededFlag: false,
      lastUpdatedAt: new Date().toISOString(),
    })),
  ]);
  activeCallbacks?.onSyncStatusChanged?.({
    pendingCount: count,
    syncing,
    quotaPausedUntil: usage.quotaExceededFlag ? usage.dateISO : null,
    lastSyncedAt: getLastSuccessfulSync() || usage.lastUpdatedAt,
  });
}

export async function queueCloudSyncMutation(
  tableName: SyncTableName | 'config' | 'members',
  docId: string,
  granjaId: string,
  action: 'upsert' | 'delete' = 'upsert',
  flushImmediately = false
): Promise<void> {
  const user = firebaseAuth.currentUser;
  if (!user || localCleanupInFlight) return;
  const settings = await loadSettings();
  const rol: RolUsuario = settings.cachedAuthRole ?? 'Operario';
  // Un usuario que NO es dueño (Operario) nunca debe encolar tablas administrativas ni config
  if (!canRoleQueueOutboxTable(rol, tableName)) return;
  if (settings.granjaId && granjaId && granjaId !== settings.granjaId) return;

  const item: SyncOutboxItem = {
    id: `${tableName}::${docId}`,
    tableName,
    docId,
    granjaId,
    action,
    queuedAt: new Date().toISOString(),
    attempts: 0,
    lastError: null,
  };
  await db.syncOutbox.put(item);
  await notifySyncStatus(false);

  if (flushImmediately) {
    if (debounceTimer) {
      clearTimeout(debounceTimer);
      debounceTimer = null;
    }
    void flushOutboxNow();
  } else {
    if (debounceTimer) clearTimeout(debounceTimer);
    debounceTimer = setTimeout(() => {
      debounceTimer = null;
      void flushOutboxNow();
    }, 5000);
  }
}

interface OutboxTargetEntry {
  outboxId: string;
  tableName: SyncTableName | 'config' | 'members';
  docId: string;
  target: FirestoreWriteTarget;
  rawRecord?: Record<string, unknown>;
}

const NON_SYNC_META_TABLES = new Set<string>(['config', 'members', 'guiasGeneticas']);

async function markLocalRecordCloudConfirmed(
  tableName: SyncTableName | 'config' | 'members',
  docId: string,
  farmId: string,
  opts?: { wasRepaired?: boolean; migradoEn?: string }
): Promise<void> {
  await recordConfirmedCloudIds(farmId, tableName, [docId]);
  if (NON_SYNC_META_TABLES.has(tableName)) return;
  try {
    const tbl = db.table(tableName);
    const existing = (await tbl.get(docId)) as Record<string, unknown> | undefined;
    if (!existing) return;
    const patch: Record<string, unknown> = {};
    if (existing.pendienteSubida) {
      patch.pendienteSubida = false;
    }
    if (opts?.wasRepaired && existing.migrado !== true) {
      patch.migrado = true;
      patch.migradoEn = opts.migradoEn || new Date().toISOString();
    }
    if (Object.keys(patch).length > 0) {
      await tbl.update(docId, patch);
    }
  } catch {
    // No bloquear si el registro local ya no existe o la tabla no acepta metadatos
  }
}

async function resolveExistingCloudDocForWrite(
  farmId: string,
  path: string
): Promise<{
  exists: boolean;
  data: Record<string, unknown> | null;
  error?: unknown;
}> {
  const segs = path.split('/');
  const docRef = doc(firestoreDb, 'farms', farmId, ...segs);
  try {
    const snap = await withServerTimeout(
      getDocFromServer(docRef),
      7000,
      `farms/${farmId}/${path}`
    );
    await trackCloudUsage({ reads: 1 }).catch(() => undefined);
    if (!snap.exists()) {
      return { exists: false, data: null };
    }
    return {
      exists: true,
      data: snap.data() as Record<string, unknown>,
    };
  } catch (err) {
    return { exists: false, data: null, error: err };
  }
}

async function uploadSingleTargetIndividually(params: {
  entry: OutboxTargetEntry;
  farmId: string;
  autorUid: string;
  rol: RolUsuario;
  repairLegacy: boolean;
  checkExistingOnServer: boolean;
}): Promise<
  | { outcome: 'uploaded'; wasRepaired: boolean; migradoEn: string }
  | { outcome: 'skipped_already_synced' }
  | { outcome: 'failed'; reason: string }
  | { outcome: 'abort_quota'; reason: string }
  | { outcome: 'abort_offline'; reason: string }
> {
  const { entry, farmId, autorUid, rol, repairLegacy, checkExistingOnServer } = params;
  const collectionName = entry.target.path.split('/')[0] || '';
  const segs = entry.target.path.split('/');
  const docRef = doc(firestoreDb, 'farms', farmId, ...segs);

  let existingCloudDoc: Record<string, unknown> | null = null;
  if (checkExistingOnServer) {
    const check = await resolveExistingCloudDocForWrite(farmId, entry.target.path);
    if (check.error) {
      if (isQuotaExceededError(check.error)) {
        await trackCloudUsage({ quotaExceeded: true }).catch(() => undefined);
        return {
          outcome: 'abort_quota',
          reason: 'Cuota diaria gratuita alcanzada al consultar la nube.',
        };
      }
      if (isOfflineFirestoreError(check.error) || check.error instanceof ServerTimeoutError) {
        return {
          outcome: 'abort_offline',
          reason: 'Sin conexión estable con el servidor.',
        };
      }
      // Si es permission-denied al leer historial/admin u otro, continuar al intento de escritura controlada
    }
    existingCloudDoc = check.data;
  }

  // Historiales son inmutables (allow update: if false): si ya existen en Firestore, no duplicar ni sobrescribir
  if (
    existingCloudDoc &&
    (collectionName === 'historial_cambios' || collectionName === 'historial_cambios_admin')
  ) {
    return { outcome: 'skipped_already_synced' };
  }

  const rawInspection = entry.rawRecord
    ? inspectRawLocalRecordForIssues({
        tableName: entry.tableName,
        rawRecord: entry.rawRecord,
        farmId,
      })
    : { hasIssues: false, issues: [] };

  let finalPayload = entry.target.data;
  let wasRepaired = false;

  if (repairLegacy) {
    const repaired = repairOutgoingPayloadForCloud({
      path: entry.target.path,
      payload: entry.target.data,
      farmId,
      autorUid,
      rol,
      rawIssues: rawInspection.issues,
      existingCloudDoc,
    });
    finalPayload = repaired.payload;
    wasRepaired = repaired.wasRepaired;
  }

  // Si ya existe en Firestore con el mismo HLC y estado de borrado y no falta migración, evitar escritura redundante
  if (
    existingCloudDoc &&
    !wasRepaired &&
    String(existingCloudDoc.actualizadoEn || '') === String(finalPayload.actualizadoEn || '') &&
    (existingCloudDoc.eliminadoEn ?? null) === (finalPayload.eliminadoEn ?? null)
  ) {
    return { outcome: 'skipped_already_synced' };
  }

  const precheck = validatePayloadAgainstFirestoreRules({
    path: entry.target.path,
    payload: finalPayload,
    farmId,
    autorUid,
    rol,
    existingCloudDoc,
  });

  if (!precheck.valid) {
    return {
      outcome: 'failed',
      reason: precheck.issues.map((i) => `${i.field} (${i.condition}): ${i.message}`).join(' · '),
    };
  }

  try {
    await setDoc(docRef, finalPayload);
    await trackCloudUsage({ writes: 1 }).catch(() => undefined);
    recordLastSuccessfulSync();
    return {
      outcome: 'uploaded',
      wasRepaired,
      migradoEn: String(finalPayload.migradoEn || new Date().toISOString()),
    };
  } catch (err) {
    recordLastCloudError(err, OperationType.WRITE, `farms/${farmId}/${entry.target.path}`);
    if (isQuotaExceededError(err)) {
      await trackCloudUsage({ quotaExceeded: true }).catch(() => undefined);
      return {
        outcome: 'abort_quota',
        reason: 'Cuota diaria gratuita alcanzada durante la subida.',
      };
    }
    if (isOfflineFirestoreError(err)) {
      return {
        outcome: 'abort_offline',
        reason: 'Se perdió la conexión a internet durante la subida.',
      };
    }
    const rawMsg = err instanceof Error ? err.message : String(err || 'Error escribiendo en la nube');
    // Si falló por isImmutableOnUpdate aunque checkExistingOnServer fuera false (ej. batch fallback), reintentar leyendo existingDoc una vez
    if (isPermissionDeniedError(err) && !checkExistingOnServer && repairLegacy) {
      return uploadSingleTargetIndividually({
        entry,
        farmId,
        autorUid,
        rol,
        repairLegacy: true,
        checkExistingOnServer: true,
      });
    }
    return {
      outcome: 'failed',
      reason: rawMsg,
    };
  }
}

async function prepareOutboxTargetEntries(params: {
  items: SyncOutboxItem[];
  settings: AppSettings;
  rol: RolUsuario;
  autorUid: string;
  autorNombre: string;
}): Promise<{
  entries: OutboxTargetEntry[];
  handledSafeOutboxIds: string[];
}> {
  const { items, settings, rol, autorUid, autorNombre } = params;
  const farmId = settings.granjaId;
  const entries: OutboxTargetEntry[] = [];
  const handledSafeOutboxIds: string[] = [];
  let guiasRequested = false;

  for (const item of items) {
    if (rol !== 'Administrador' && (item.granjaId !== farmId || !canRoleQueueOutboxTable(rol, item.tableName))) {
      continue;
    }
    if (item.tableName === 'guiasGeneticas') {
      guiasRequested = true;
      continue;
    }
    if (item.tableName === 'config') {
      const ts = buildFirestoreTargetsForRecord({
        tableName: 'config',
        rawRecord: {},
        settings,
        rol,
        autorUid,
        autorNombre,
      });
      for (const t of ts) {
        entries.push({
          outboxId: item.id,
          tableName: 'config',
          docId: item.docId,
          target: t,
        });
      }
      if (ts.length === 0) handledSafeOutboxIds.push(item.id);
      continue;
    }

    const dexieTable = item.tableName === 'members' ? db.farmMembers : db.table(item.tableName);
    const localRec = (await dexieTable.get(item.docId)) as Record<string, unknown> | undefined;
    if (!localRec) {
      handledSafeOutboxIds.push(item.id);
      continue;
    }
    const ts = buildFirestoreTargetsForRecord({
      tableName: item.tableName,
      rawRecord: localRec,
      settings,
      rol,
      autorUid,
      autorNombre,
    });
    if (ts.length === 0) {
      continue;
    }
    for (const t of ts) {
      entries.push({
        outboxId: item.id,
        tableName: item.tableName,
        docId: item.docId,
        target: t,
        rawRecord: localRec,
      });
    }
  }

  if (guiasRequested && rol === 'Administrador') {
    const allGuias = await db.guiasGeneticas.toArray();
    const byLinea = new Map<string, GuiaGeneticaCustom[]>();
    for (const g of allGuias) {
      const list = byLinea.get(g.lineaGenetica) ?? [];
      list.push(g);
      byLinea.set(g.lineaGenetica, list);
    }
    for (const [linea, rows] of byLinea.entries()) {
      const docId = slugifyLine(linea);
      const lev = rows.filter((r) => !r.eliminadoEn && r.etapa === 'levante');
      const prod = rows.filter((r) => !r.eliminadoEn && r.etapa === 'produccion');
      entries.push({
        outboxId: 'guiasGeneticas::all',
        tableName: 'guiasGeneticas',
        docId,
        target: {
          path: `guias/${docId}`,
          data: stripUndefined({
            ...buildSyncBase(rows[0] ?? {}, docId, farmId, settings.dispositivoId, autorNombre, autorUid),
            lineaGenetica: nonEmptyStr(linea, 80, 'Isa Brown'),
            levante: lev,
            produccion: prod,
          }),
        },
        rawRecord: (rows[0] as unknown as Record<string, unknown>) ?? {},
      });
    }
  }

  return { entries, handledSafeOutboxIds };
}

export async function flushOutboxNow(): Promise<void> {
  if (outboxFlushInFlight || localCleanupInFlight) return;
  const user = firebaseAuth.currentUser;
  if (!user) return;
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    await notifySyncStatus(false);
    return;
  }

  const usage = await getCloudUsageStats();
  if (usage.quotaExceededFlag) {
    await notifySyncStatus(false);
    return;
  }

  outboxFlushInFlight = true;
  await notifySyncStatus(true);

  try {
    const rawItems = await db.syncOutbox.toArray();
    const items = coalesceOutboxMutations(rawItems);
    if (items.length === 0) {
      await notifySyncStatus(false);
      return;
    }

    const settings = await loadSettings();
    const rol: RolUsuario = settings.cachedAuthRole ?? 'Operario';
    const autorNombre = settings.cachedAuthName || user.displayName || user.email || 'Usuario';
    const farmId = settings.granjaId;

    const { entries: allTargets, handledSafeOutboxIds } = await prepareOutboxTargetEntries({
      items,
      settings,
      rol,
      autorUid: user.uid,
      autorNombre,
    });

    if (handledSafeOutboxIds.length > 0) {
      await db.syncOutbox.bulkDelete(handledSafeOutboxIds);
    }

    if (allTargets.length > 0) {
      const chunks = chunkIntoBatches(allTargets, MIGRATION_BATCH_SIZE);
      for (const chunk of chunks) {
        const batch = writeBatch(firestoreDb);
        for (const entry of chunk) {
          const segs = entry.target.path.split('/');
          batch.set(doc(firestoreDb, 'farms', farmId, ...segs), entry.target.data);
        }
        try {
          await batch.commit();
          await trackCloudUsage({ writes: chunk.length });
          recordLastSuccessfulSync();
          for (const c of chunk) {
            await markLocalRecordCloudConfirmed(c.tableName, c.docId, farmId);
          }
          const doneIds = Array.from(new Set(chunk.map((c) => c.outboxId)));
          if (doneIds.length > 0) {
            await db.syncOutbox.bulkDelete(doneIds);
          }
        } catch (err) {
          const firstPath = chunk[0]?.target.path ?? '';
          recordLastCloudError(err, OperationType.WRITE, `farms/${farmId}/${firstPath}`);
          if (isQuotaExceededError(err)) {
            await trackCloudUsage({ quotaExceeded: true });
            activeCallbacks?.onRemoteError?.(
              'Cuota diaria gratuita alcanzada. Los cambios quedan guardados en este teléfono y se enviarán mañana.',
              false
            );
            break;
          }
          if (isOfflineFirestoreError(err)) {
            break;
          }
          if (isPermissionDeniedError(err)) {
            // NUNCA borrar syncOutbox sin confirmación en la nube: degradar a subida individual 1 a 1 con saneamiento
            const failedOutboxIds = new Set<string>();
            const succeededEntriesByOutbox = new Map<string, OutboxTargetEntry[]>();
            let aborted = false;

            for (const entry of chunk) {
              const res = await uploadSingleTargetIndividually({
                entry,
                farmId,
                autorUid: user.uid,
                rol,
                repairLegacy: true,
                checkExistingOnServer: true,
              });
              if (res.outcome === 'abort_quota' || res.outcome === 'abort_offline') {
                aborted = true;
                break;
              }
              if (res.outcome === 'failed') {
                failedOutboxIds.add(entry.outboxId);
                const prevRow = await db.syncOutbox.get(entry.outboxId);
                if (prevRow) {
                  await db.syncOutbox.put({
                    ...prevRow,
                    attempts: (prevRow.attempts ?? 0) + 1,
                    lastError: `${entry.target.path}: ${res.reason}`,
                  });
                }
              } else {
                const arr = succeededEntriesByOutbox.get(entry.outboxId) ?? [];
                arr.push(entry);
                succeededEntriesByOutbox.set(entry.outboxId, arr);
                await markLocalRecordCloudConfirmed(entry.tableName, entry.docId, farmId, {
                  wasRepaired: res.outcome === 'uploaded' && res.wasRepaired,
                  migradoEn: res.outcome === 'uploaded' ? res.migradoEn : undefined,
                });
              }
            }

            const confirmedOutboxIds = Array.from(succeededEntriesByOutbox.keys()).filter(
              (id) => !failedOutboxIds.has(id)
            );
            if (confirmedOutboxIds.length > 0) {
              await db.syncOutbox.bulkDelete(confirmedOutboxIds);
            }
            if (aborted) break;
            continue;
          }
          throw err;
        }
      }
    }
  } finally {
    outboxFlushInFlight = false;
    await notifySyncStatus(false);
  }
}

export async function diagnosePendingCloudUploads(): Promise<PendingUploadDiagnosticReport> {
  const settings = await loadSettings();
  const user = firebaseAuth.currentUser;
  const rol: RolUsuario = settings.cachedAuthRole ?? 'Operario';
  const autorNombre = settings.cachedAuthName || user?.displayName || user?.email || 'Usuario';
  const autorUid = user?.uid || settings.cachedAuthUid || 'sin-uid';
  const farmId = settings.granjaId;

  const rawItems = await db.syncOutbox.toArray();
  const items = coalesceOutboxMutations(rawItems);
  const { entries } = await prepareOutboxTargetEntries({
    items,
    settings,
    rol,
    autorUid,
    autorNombre,
  });

  const diagItems: PendingDiagnosticItem[] = [];
  const byCollection: PendingUploadDiagnosticReport['byCollection'] = {};

  for (const entry of entries) {
    const collection = entry.target.path.split('/')[0] || 'otra';
    const rawInspection = entry.rawRecord
      ? inspectRawLocalRecordForIssues({
          tableName: entry.tableName,
          rawRecord: entry.rawRecord,
          farmId,
        })
      : { hasIssues: false, issues: [] };

    const rawPrecheck = validatePayloadAgainstFirestoreRules({
      path: entry.target.path,
      payload: entry.target.data,
      farmId,
      autorUid,
      rol,
    });

    const repaired = repairOutgoingPayloadForCloud({
      path: entry.target.path,
      payload: entry.target.data,
      farmId,
      autorUid,
      rol,
      rawIssues: rawInspection.issues,
    });

    const postRepairCheck = validatePayloadAgainstFirestoreRules({
      path: entry.target.path,
      payload: repaired.payload,
      farmId,
      autorUid,
      rol,
    });

    const allRawIssues = [...rawInspection.issues];
    for (const iss of rawPrecheck.issues) {
      if (!allRawIssues.some((x) => x.field === iss.field && x.condition === iss.condition)) {
        allRawIssues.push(iss);
      }
    }

    let status: PendingDiagnosticItem['status'] = 'ready';
    if (postRepairCheck.blockedByRole) {
      status = 'blocked_role';
    } else if (!postRepairCheck.valid) {
      status = 'unfixable_error';
    } else if (allRawIssues.length > 0 || repaired.wasRepaired) {
      status = 'repaired_needed';
    }

    const bucket = byCollection[collection] ?? {
      total: 0,
      ready: 0,
      needsRepair: 0,
      blockedByRole: 0,
      unfixable: 0,
    };
    bucket.total += 1;
    if (status === 'ready') bucket.ready += 1;
    else if (status === 'repaired_needed') bucket.needsRepair += 1;
    else if (status === 'blocked_role') bucket.blockedByRole += 1;
    else bucket.unfixable += 1;
    byCollection[collection] = bucket;

    diagItems.push({
      outboxId: entry.outboxId,
      tableName: entry.tableName,
      docId: entry.docId,
      path: entry.target.path,
      collection,
      status,
      rawIssues: allRawIssues,
      postRepairIssues: postRepairCheck.issues,
      repairReasons: repaired.repairReasons,
    });
  }

  const movItems = diagItems.filter((i) => i.collection === 'movimientos_huevo');

  return {
    generatedAt: new Date().toISOString(),
    farmId,
    rol,
    totalOutboxItems: items.length,
    totalWriteTargets: diagItems.length,
    readyCount: diagItems.filter((i) => i.status === 'ready').length,
    needsRepairCount: diagItems.filter((i) => i.status === 'repaired_needed').length,
    blockedByRoleCount: diagItems.filter((i) => i.status === 'blocked_role').length,
    immutableAlreadyInCloudCount: diagItems.filter((i) => i.status === 'already_immutable_cloud').length,
    unfixableCount: diagItems.filter((i) => i.status === 'unfixable_error').length,
    movimientosHuevoCount: movItems.length,
    movimientosHuevoFailingCount: movItems.filter((i) => i.status !== 'ready').length,
    byCollection,
    items: diagItems,
  };
}

export async function uploadPendingRecordsOneByOne(params?: {
  repairLegacy?: boolean;
  checkExistingOnServer?: boolean;
  onProgress?: (progress: { done: number; total: number; currentPath: string }) => void;
}): Promise<OneByOneUploadResult> {
  const startedAt = new Date().toISOString();
  const user = firebaseAuth.currentUser;
  if (!user) {
    throw new Error('Debes iniciar sesión con Google antes de subir los pendientes.');
  }
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    throw new Error('No hay conexión a internet en este teléfono.');
  }

  const repairLegacy = params?.repairLegacy !== false;
  const checkExistingOnServer = params?.checkExistingOnServer !== false;

  const settings = await loadSettings();
  const rol: RolUsuario = settings.cachedAuthRole ?? 'Operario';
  const autorNombre = settings.cachedAuthName || user.displayName || user.email || 'Usuario';
  const farmId = settings.granjaId;

  const rawItems = await db.syncOutbox.toArray();
  const items = coalesceOutboxMutations(rawItems);
  const { entries, handledSafeOutboxIds } = await prepareOutboxTargetEntries({
    items,
    settings,
    rol,
    autorUid: user.uid,
    autorNombre,
  });

  if (handledSafeOutboxIds.length > 0) {
    await db.syncOutbox.bulkDelete(handledSafeOutboxIds);
  }

  let uploadedCount = 0;
  let skippedAlreadySyncedCount = 0;
  let repairedAndMigratedCount = 0;
  let failedCount = 0;
  let abortedByQuotaOrOffline: string | null = null;
  const failures: OneByOneUploadFailure[] = [];

  // Agrupar por outboxId para que solo se confirme un outboxId cuando TODOS sus documentos en nube se confirmaron
  const entriesByOutbox = new Map<string, OutboxTargetEntry[]>();
  for (const entry of entries) {
    const list = entriesByOutbox.get(entry.outboxId) ?? [];
    list.push(entry);
    entriesByOutbox.set(entry.outboxId, list);
  }

  let done = 0;
  const total = entries.length;

  outboxFlushInFlight = true;
  await notifySyncStatus(true);

  try {
    for (const [outboxId, outboxEntries] of entriesByOutbox.entries()) {
      let outboxHasFailure = false;
      let firstFailReason = '';

      for (const entry of outboxEntries) {
        done += 1;
        params?.onProgress?.({ done, total, currentPath: entry.target.path });

        const res = await uploadSingleTargetIndividually({
          entry,
          farmId,
          autorUid: user.uid,
          rol,
          repairLegacy,
          checkExistingOnServer,
        });

        if (res.outcome === 'abort_quota' || res.outcome === 'abort_offline') {
          abortedByQuotaOrOffline = res.reason;
          outboxHasFailure = true;
          break;
        }

        if (res.outcome === 'failed') {
          outboxHasFailure = true;
          failedCount += 1;
          if (!firstFailReason) firstFailReason = `${entry.target.path}: ${res.reason}`;
          failures.push({
            outboxId,
            tableName: entry.tableName,
            docId: entry.docId,
            path: entry.target.path,
            reason: res.reason,
          });
        } else if (res.outcome === 'skipped_already_synced') {
          skippedAlreadySyncedCount += 1;
          await markLocalRecordCloudConfirmed(entry.tableName, entry.docId, farmId);
        } else if (res.outcome === 'uploaded') {
          uploadedCount += 1;
          if (res.wasRepaired) {
            repairedAndMigratedCount += 1;
          }
          await markLocalRecordCloudConfirmed(entry.tableName, entry.docId, farmId, {
            wasRepaired: res.wasRepaired,
            migradoEn: res.migradoEn,
          });
        }
      }

      if (abortedByQuotaOrOffline) {
        break;
      }

      if (!outboxHasFailure) {
        await db.syncOutbox.delete(outboxId).catch(() => undefined);
      } else {
        const prevRow = await db.syncOutbox.get(outboxId);
        if (prevRow) {
          await db.syncOutbox.put({
            ...prevRow,
            attempts: (prevRow.attempts ?? 0) + 1,
            lastError: firstFailReason || prevRow.lastError || null,
          });
        }
      }
    }
  } finally {
    outboxFlushInFlight = false;
    await notifySyncStatus(false);
  }

  return {
    startedAt,
    finishedAt: new Date().toISOString(),
    totalItemsProcessed: total,
    uploadedCount,
    skippedAlreadySyncedCount,
    repairedAndMigratedCount,
    failedCount,
    abortedByQuotaOrOffline,
    failures,
  };
}

export async function syncResumenesSemanaForLote(
  loteId: string,
  settings: AppSettings,
  autor: string
): Promise<void> {
  const user = firebaseAuth.currentUser;
  if (!user) return;
  const [lote, lev, prod, clas, rec, ali, cie, guias] = await Promise.all([
    db.lotes.get(loteId),
    db.registrosLevante.toArray(),
    db.registrosProduccion.toArray(),
    db.clasificacionesHuevo.toArray(),
    db.recogidasHuevo.toArray(),
    db.registrosAlimentoDia.toArray(),
    db.cierresRecogida.toArray(),
    db.guiasGeneticas.toArray(),
  ]);
  if (!lote || lote.eliminadoEn) return;

  const analytics = computeLoteAnalytics(
    lote,
    lev,
    prod,
    clas,
    [],
    [],
    [],
    [],
    [],
    [],
    guias,
    settings.inventarioConfig,
    settings.costosParametros,
    [],
    [],
    undefined,
    undefined,
    undefined,
    {
      recogidasHuevo: rec,
      cierresRecogida: cie,
      registrosAlimentoDia: ali,
      alertasConfig: settings.alertasConfig ?? DEFAULT_ALERTAS_CONFIG,
      fechaReferencia: todayISO(),
    }
  );
  const docs = buildResumenSemanaDocsForLote({
    lote,
    levanteSemanas: analytics.levanteSemanas,
    produccionSemanas: analytics.produccionSemanas,
    granjaId: settings.granjaId,
    dispositivoId: settings.dispositivoId,
    autor,
  });
  if (docs.length === 0) return;

  await db.resumenesSemana.bulkPut(docs);
  const batch = writeBatch(firestoreDb);
  const recent = docs.slice(-3); // Solo últimas 3 semanas activas para ahorrar escrituras
  for (const r of recent) {
    batch.set(doc(firestoreDb, 'farms', settings.granjaId, 'resumenes_semana', r.id), {
      ...buildSyncBase(r, r.id, settings.granjaId, settings.dispositivoId, autor, user.uid),
      loteId: r.loteId,
      etapa: r.etapa,
      semana: r.semana,
      huevosTotales: r.huevosTotales,
      consumoKg: r.consumoKg,
      mortalidad: r.mortalidad,
      seleccion: r.seleccion,
      avesFinalSemana: r.avesFinalSemana,
      pesoPromedioG: r.pesoPromedioG,
      pctPosturaPromedio: r.pctPosturaPromedio,
      diasRegistrados: r.diasRegistrados,
      fechaInicio: r.fechaInicio,
      fechaFin: r.fechaFin,
    });
  }
  try {
    await batch.commit();
    await trackCloudUsage({ writes: recent.length });
  } catch {
    // Si está sin conexión, se actualizará en el próximo guardado/cierre
  }
}

// --- Numeración transaccional de facturas y recibos (Parte A.6) ---

export async function assignFacturaNumberTransactional(params: {
  settings: AppSettings;
  autor: string;
  deviceSerieLetra: string;
  localVentas: VentaHuevo[];
}): Promise<{ numeroFactura: string; serieDispositivo: string; numeroPendiente: boolean }> {
  const { settings, autor, deviceSerieLetra, localVentas } = params;
  const user = firebaseAuth.currentUser;
  const factCfg: FacturacionConfig = {
    ...DEFAULT_FACTURACION_CONFIG,
    ...(settings.facturacionConfig ?? {}),
  };

  const online = typeof navigator === 'undefined' ? true : navigator.onLine;
  if (!user || !online) {
    if (settings.facturarSinInternet) {
      const seriesLetter = deviceSerieLetra || 'A';
      let maxSeq = 0;
      for (const v of localVentas) {
        if (!v.eliminadoEn && v.serieDispositivo === seriesLetter && !isPendienteNumero(v.numeroFactura)) {
          const m = v.numeroFactura.match(/(\d+)$/);
          if (m) maxSeq = Math.max(maxSeq, Number(m[1]));
        }
      }
      const next = maxSeq + 1;
      return {
        numeroFactura: formatConsecutiveCode(next, factCfg, seriesLetter),
        serieDispositivo: seriesLetter,
        numeroPendiente: false,
      };
    }
    return {
      numeroFactura: PENDIENTE_NUMERO_LABEL,
      serieDispositivo: '',
      numeroPendiente: true,
    };
  }

  const contadorRef = doc(firestoreDb, 'farms', settings.granjaId, 'contadores', 'facturas');
  try {
    const assignedNum = await runTransaction(firestoreDb, async (tx) => {
      const snap = await tx.get(contadorRef);
      const currentNext = snap.exists()
        ? Math.max(1, Number(snap.data().siguienteNumero) || 1)
        : Math.max(1, factCfg.numeroInicial || 1);
      const base = buildSyncBase(
        snap.exists() ? (snap.data() as Partial<SyncMeta>) : {},
        'facturas',
        settings.granjaId,
        settings.dispositivoId,
        autor,
        user.uid
      );
      tx.set(contadorRef, {
        ...base,
        siguienteNumero: currentNext + 1,
      });
      return currentNext;
    });
    await trackCloudUsage({ reads: 1, writes: 1 });
    return {
      numeroFactura: formatConsecutiveCode(assignedNum, factCfg, ''),
      serieDispositivo: '',
      numeroPendiente: false,
    };
  } catch (err) {
    if (isOfflineFirestoreError(err)) {
      if (settings.facturarSinInternet) {
        const seriesLetter = deviceSerieLetra || 'A';
        let maxSeq = 0;
        for (const v of localVentas) {
          if (!v.eliminadoEn && v.serieDispositivo === seriesLetter && !isPendienteNumero(v.numeroFactura)) {
            const m = v.numeroFactura.match(/(\d+)$/);
            if (m) maxSeq = Math.max(maxSeq, Number(m[1]));
          }
        }
        return {
          numeroFactura: formatConsecutiveCode(maxSeq + 1, factCfg, seriesLetter),
          serieDispositivo: seriesLetter,
          numeroPendiente: false,
        };
      }
      return {
        numeroFactura: PENDIENTE_NUMERO_LABEL,
        serieDispositivo: '',
        numeroPendiente: true,
      };
    }
    handleFirestoreError(err, OperationType.WRITE, `farms/${settings.granjaId}/contadores/facturas`);
  }
}

export async function assignReciboNumberTransactional(params: {
  settings: AppSettings;
  autor: string;
  deviceSerieLetra: string;
  localAbonos: CobroAbono[];
}): Promise<{ numeroRecibo: string; serieDispositivo: string; numeroPendiente: boolean }> {
  const { settings, autor, deviceSerieLetra, localAbonos } = params;
  const user = firebaseAuth.currentUser;
  const factCfg: FacturacionConfig = {
    ...DEFAULT_FACTURACION_CONFIG,
    ...(settings.facturacionConfig ?? {}),
  };

  const online = typeof navigator === 'undefined' ? true : navigator.onLine;
  if (!user || !online) {
    if (settings.facturarSinInternet) {
      const seriesLetter = deviceSerieLetra || 'A';
      let maxSeq = 0;
      for (const a of localAbonos) {
        if (!a.eliminadoEn && a.serieDispositivo === seriesLetter && !isPendienteNumero(a.numeroRecibo)) {
          const m = (a.numeroRecibo ?? '').match(/(\d+)$/);
          if (m) maxSeq = Math.max(maxSeq, Number(m[1]));
        }
      }
      return {
        numeroRecibo: formatConsecutiveCode(maxSeq + 1, { ...factCfg, prefijo: '' }, seriesLetter),
        serieDispositivo: seriesLetter,
        numeroPendiente: false,
      };
    }
    return {
      numeroRecibo: PENDIENTE_NUMERO_LABEL,
      serieDispositivo: '',
      numeroPendiente: true,
    };
  }

  const contadorRef = doc(firestoreDb, 'farms', settings.granjaId, 'contadores', 'recibos');
  try {
    const assignedNum = await runTransaction(firestoreDb, async (tx) => {
      const snap = await tx.get(contadorRef);
      const currentNext = snap.exists()
        ? Math.max(1, Number(snap.data().siguienteNumero) || 1)
        : 1;
      const base = buildSyncBase(
        snap.exists() ? (snap.data() as Partial<SyncMeta>) : {},
        'recibos',
        settings.granjaId,
        settings.dispositivoId,
        autor,
        user.uid
      );
      tx.set(contadorRef, {
        ...base,
        siguienteNumero: currentNext + 1,
      });
      return currentNext;
    });
    await trackCloudUsage({ reads: 1, writes: 1 });
    return {
      numeroRecibo: formatConsecutiveCode(assignedNum, { ...factCfg, prefijo: '' }, ''),
      serieDispositivo: '',
      numeroPendiente: false,
    };
  } catch (err) {
    if (isOfflineFirestoreError(err)) {
      return {
        numeroRecibo: PENDIENTE_NUMERO_LABEL,
        serieDispositivo: '',
        numeroPendiente: true,
      };
    }
    handleFirestoreError(err, OperationType.WRITE, `farms/${settings.granjaId}/contadores/recibos`);
  }
}

export async function resolvePendingConsecutivosOnReconnect(
  settings: AppSettings,
  autor: string
): Promise<number> {
  if (settings.cachedAuthRole !== 'Administrador') return 0;
  if (!firebaseAuth.currentUser || (typeof navigator !== 'undefined' && !navigator.onLine)) return 0;
  let resolvedCount = 0;

  const [ventasAll, abonosAll] = await Promise.all([
    db.ventasHuevo.toArray(),
    db.cobrosAbono.toArray(),
  ]);

  const pendingVentas = ventasAll
    .filter((v) => !v.eliminadoEn && (v.numeroPendiente || isPendienteNumero(v.numeroFactura)))
    .sort((a, b) => a.creadoEn.localeCompare(b.creadoEn));

  for (const pv of pendingVentas) {
    const num = await assignFacturaNumberTransactional({
      settings,
      autor,
      deviceSerieLetra: '',
      localVentas: ventasAll,
    });
    if (!num.numeroPendiente) {
      const updated: VentaHuevo = {
        ...pv,
        numeroFactura: num.numeroFactura,
        serieDispositivo: num.serieDispositivo,
        numeroPendiente: false,
        actualizadoEn: nextHlc(settings.dispositivoId),
        dispositivoId: settings.dispositivoId,
      };
      await db.ventasHuevo.put(updated);
      await queueCloudSyncMutation('ventasHuevo', updated.id, settings.granjaId, 'upsert', true);
      resolvedCount += 1;
    }
  }

  const pendingAbonos = abonosAll
    .filter((a) => !a.eliminadoEn && (a.numeroPendiente || isPendienteNumero(a.numeroRecibo)))
    .sort((a, b) => a.creadoEn.localeCompare(b.creadoEn));

  for (const pa of pendingAbonos) {
    const num = await assignReciboNumberTransactional({
      settings,
      autor,
      deviceSerieLetra: '',
      localAbonos: abonosAll,
    });
    if (!num.numeroPendiente) {
      const updated: CobroAbono = {
        ...pa,
        numeroRecibo: num.numeroRecibo,
        serieDispositivo: num.serieDispositivo,
        numeroPendiente: false,
        actualizadoEn: nextHlc(settings.dispositivoId),
        dispositivoId: settings.dispositivoId,
      };
      await db.cobrosAbono.put(updated);
      await queueCloudSyncMutation('cobrosAbono', updated.id, settings.granjaId, 'upsert', true);
      resolvedCount += 1;
    }
  }

  return resolvedCount;
}

// --- Gestión de miembros (Ajustes > Personas) ---

export async function addOrUpdateFarmMember(params: {
  farmId: string;
  email: string;
  nombre: string;
  rol: RolUsuario;
  activo?: boolean;
  dispositivoId: string;
  autor: string;
}): Promise<FarmMember> {
  const user = firebaseAuth.currentUser;
  if (!user) throw new Error('Debes iniciar sesión con Google.');
  const cleanEmail = params.email.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
    throw new Error('Escribe un correo de Google válido.');
  }

  const localMembers = await db.farmMembers.toArray();
  const nextActivo = params.activo ?? true;
  const serverMembersMap = new Map<string, FarmMember>(
    localMembers.map((m) => [m.email.trim().toLowerCase(), m])
  );

  if (typeof navigator === 'undefined' || navigator.onLine) {
    try {
      const membersSnap = await withServerTimeout(
        getDocsFromServer(collection(firestoreDb, 'farms', params.farmId, 'members')),
        8000,
        `farms/${params.farmId}/members`
      );
      for (const docSnap of membersSnap.docs) {
        const d = docSnap.data();
        const em = String(d.email || docSnap.id).trim().toLowerCase();
        serverMembersMap.set(em, {
          ...baseFromSnapshotData(d, docSnap.id, params.farmId),
          email: em,
          nombre: String(d.nombre || em),
          rol: d.rol === 'Administrador' ? 'Administrador' : 'Operario',
          uid: d.uid ? String(d.uid) : null,
          activo: Boolean(d.activo),
          eliminadoEn: d.eliminadoEn ? String(d.eliminadoEn) : null,
        });
      }
      await trackCloudUsage({ reads: Math.max(1, membersSnap.size) }).catch(() => undefined);
    } catch {
      // Si falla consulta al servidor, se valida contra caché local + reglas Firestore en la nube
    }
  }

  const allMembers = Array.from(serverMembersMap.values());
  const guard = validateFarmMemberChange({
    members: allMembers,
    targetEmail: cleanEmail,
    nextRol: params.rol,
    nextActivo,
    currentUserEmail: user.email ?? null,
  });
  if (!guard.ok) {
    throw new Error(guard.error || 'La granja debe tener al menos un administrador.');
  }

  const existing = serverMembersMap.get(cleanEmail) ?? (await db.farmMembers.get(cleanEmail));
  const nowIso = new Date().toISOString();
  let remoteCreadoEn: string | null = null;
  let remoteUid: string | null = null;

  if (!existing && (typeof navigator === 'undefined' || navigator.onLine)) {
    try {
      const snap = await getDoc(doc(firestoreDb, 'farms', params.farmId, 'members', cleanEmail));
      if (snap.exists()) {
        const d = snap.data();
        remoteCreadoEn = deserializeTimestampField(d.creadoEn);
        remoteUid = d.uid ? String(d.uid) : null;
      }
    } catch {
      // Continuar usando caché local si no se pudo consultar
    }
  }

  const memberHlc = nextHlc(params.dispositivoId);
  const member: FarmMember = {
    id: cleanEmail,
    granjaId: params.farmId,
    dispositivoId: '',
    creadoEn: existing?.creadoEn ?? remoteCreadoEn ?? nowIso,
    actualizadoEn: memberHlc,
    eliminadoEn: null,
    autor: params.autor,
    email: cleanEmail,
    nombre: nonEmptyStr(params.nombre, 100, cleanEmail.split('@')[0]),
    rol: params.rol,
    uid: existing?.uid ?? remoteUid ?? null,
    activo: nextActivo,
  };

  const mergedPostMembers = [
    ...allMembers.filter((m) => m.email.trim().toLowerCase() !== cleanEmail),
    member,
  ];
  const remainingActiveAdmins = mergedPostMembers.filter(
    (m) => !m.eliminadoEn && m.activo && m.rol === 'Administrador'
  );
  if (remainingActiveAdmins.length === 0) {
    throw new Error('La granja debe tener al menos un administrador.');
  }
  const primaryAdminEmail =
    remainingActiveAdmins.find((m) => m.email.trim().toLowerCase() !== cleanEmail)?.email ??
    remainingActiveAdmins[0].email;

  await db.farmMembers.put(member);

  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    await queueCloudSyncMutation('members', member.id, params.farmId, 'upsert', false);
    return member;
  }

  try {
    const settings = await loadSettings();
    const rol: RolUsuario = settings.cachedAuthRole ?? 'Administrador';
    const autorNombre = settings.cachedAuthName || user.displayName || user.email || 'Administrador';
    const targets = buildFirestoreTargetsForRecord({
      tableName: 'members',
      rawRecord: member as unknown as Record<string, unknown>,
      settings: { ...settings, granjaId: params.farmId },
      rol,
      autorUid: user.uid,
      autorNombre,
    });
    if (targets.length > 0) {
      const batch = writeBatch(firestoreDb);
      for (const t of targets) {
        const segs = t.path.split('/');
        batch.set(doc(firestoreDb, 'farms', params.farmId, ...segs), t.data);
      }
      batch.update(doc(firestoreDb, 'farms', params.farmId), {
        primaryAdminEmail: primaryAdminEmail.trim().toLowerCase(),
        activeAdminCount: remainingActiveAdmins.length,
        actualizadoEn: memberHlc,
        serverUpdatedAt: serverTimestamp(),
      });
      await batch.commit();
      await trackCloudUsage({ writes: targets.length + 1 });
    }
    await db.syncOutbox.delete(`members::${member.id}`).catch(() => undefined);
    await notifySyncStatus(false);
  } catch (err) {
    if (isOfflineFirestoreError(err) || isQuotaExceededError(err)) {
      await queueCloudSyncMutation('members', member.id, params.farmId, 'upsert', false);
      return member;
    }
    if (isPermissionDeniedError(err)) {
      const wasActiveAdmin = Boolean(existing && existing.activo && existing.rol === 'Administrador');
      const staysActiveAdmin = params.rol === 'Administrador' && nextActivo;
      if (wasActiveAdmin && !staysActiveAdmin) {
        throw new Error('La granja debe tener al menos un administrador.');
      }
      throw new Error(
        'No tienes permisos en la nube para guardar personas. Verifica que tu cuenta esté activa como Administrador.'
      );
    }
    throw err;
  }

  return member;
}

// --- Escuchas en tiempo real (onSnapshot con ventana de 14 días para Spark Free Tier) ---

let activeUnsubs: Unsubscribe[] = [];

export function stopRealtimeCloudSync(): void {
  for (const unsub of activeUnsubs) {
    try {
      unsub();
    } catch {
      // Ignorar
    }
  }
  activeUnsubs = [];
}

function baseFromSnapshotData(d: DocumentData, docId: string, farmId: string): SyncMeta {
  return {
    id: String(d.id || docId),
    granjaId: String(d.granjaId || farmId),
    dispositivoId: String(d.dispositivoId || 'cloud'),
    creadoEn: deserializeTimestampField(d.creadoEn),
    actualizadoEn: String(d.actualizadoEn || ''),
    eliminadoEn: d.eliminadoEn ? String(d.eliminadoEn) : null,
    autor: String(d.autor || 'Nube'),
    ...(d.creadoPor ? { creadoPor: String(d.creadoPor) } : {}),
    ...(d.editadoPor !== undefined
      ? { editadoPor: d.editadoPor ? String(d.editadoPor) : null }
      : {}),
    ...(d.editadoEn !== undefined
      ? { editadoEn: d.editadoEn ? String(d.editadoEn) : null }
      : {}),
    ...(d.esEjemplo ? { esEjemplo: true } : {}),
  };
}

async function mergeIncomingIntoDexie<T extends SyncMeta>(
  tableName: SyncTableName,
  incoming: T[],
  settings: AppSettings,
  isFromCache: boolean
): Promise<{ changed: boolean; remoteSample: (T & Record<string, unknown>) | null }> {
  if (incoming.length === 0) return { changed: false, remoteSample: null };
  const local = (await db.table(tableName).toArray()) as T[];
  const result = mergeSyncCollection(tableName, local, incoming, settings.lastExportedSyncHlc || '');
  if (result.nuevos > 0 || result.actualizados > 0) {
    await db.table(tableName).bulkPut(result.merged);
  }
  if (result.conflictos.length > 0) {
    await db.conflictos.bulkPut(result.conflictos as SyncConflict[]);
  }

  let remoteSample: (T & Record<string, unknown>) | null = null;
  if (!isFromCache && (result.nuevos > 0 || result.actualizados > 0)) {
    const foreign = incoming.find((r) => r.dispositivoId !== settings.dispositivoId && !r.eliminadoEn);
    if (foreign) {
      remoteSample = foreign as T & Record<string, unknown>;
    }
  }
  return {
    changed: result.nuevos > 0 || result.actualizados > 0 || result.conflictos.length > 0,
    remoteSample,
  };
}

/**
 * Reconcilia registros locales que ya estaban confirmados en la nube y fueron eliminados allí.
 * Nunca elimina ni modifica registros pendientes de subir en syncOutbox ni registros locales aún no confirmados.
 */
async function reconcileFullWarehouseDeletesInDexie<T extends SyncMeta>(
  tableName: SyncTableName,
  farmId: string,
  serverRows: T[],
  isFromCache: boolean
): Promise<boolean> {
  if (isFromCache || localCleanupInFlight) return false;
  const serverIds = new Set(serverRows.map((r) => r.id));
  const [localRows, outboxRows, confirmedState] = await Promise.all([
    db.table(tableName).toArray() as Promise<T[]>,
    db.syncOutbox.toArray(),
    loadConfirmedCloudKeysState(farmId),
  ]);
  const pendingOutboxIds = new Set(
    outboxRows.filter((item) => item.tableName === tableName).map((item) => item.docId)
  );

  const toDeleteIds = selectConfirmedCloudIdsToPrune({
    tableName,
    farmId,
    localRows,
    serverIds,
    pendingOutboxIds,
    confirmedCloudKeys: confirmedState.keys,
    confirmedTrackerInitialized: confirmedState.initialized,
  });

  if (serverIds.size > 0) {
    await recordConfirmedCloudIds(farmId, tableName, Array.from(serverIds));
  }

  if (toDeleteIds.length === 0) return false;
  await db.table(tableName).bulkDelete(toDeleteIds);
  await removeConfirmedCloudIds(farmId, tableName, toDeleteIds);
  return true;
}

export function startRealtimeCloudSync(params: {
  farmId: string;
  rol: RolUsuario;
  settings: AppSettings;
  callbacks: FirestoreSyncCallbacks;
}): () => void {
  stopRealtimeCloudSync();
  activeCallbacks = params.callbacks;
  const { farmId, rol, settings, callbacks } = params;
  const isAdmin = rol === 'Administrador';
  const windowStart = getSyncWindowStartDate(todayISO(), SYNC_WINDOW_DAYS);
  const subPath = (name: string) => `farms/${farmId}/${name}`;
  const userEmail = (firebaseAuth.currentUser?.email ?? settings.cachedAuthEmail ?? '').trim().toLowerCase();
  let revocationCheckInFlight = false;
  let revocationTriggered = false;

  const verifyServerAccessChange = async () => {
    if (!userEmail || revocationCheckInFlight || revocationTriggered) return;
    if (typeof navigator !== 'undefined' && !navigator.onLine) return;
    revocationCheckInFlight = true;
    try {
      const verdict = await confirmFarmMemberAccessFromServer(farmId, userEmail);
      if (verdict.status === 'revoked') {
        revocationTriggered = true;
        callbacks.onAccessRevoked?.(verdict.reason);
      } else if (verdict.status === 'active') {
        await db.farmMembers.put(verdict.member).catch(() => undefined);
        const curMeta = await db.appMeta.get(CLOUD_AUTH_SNAPSHOT_KEY).catch(() => undefined);
        const prevFarmName =
          (curMeta?.value as { farmName?: string } | undefined)?.farmName ?? settings.granjaNombre;
        await db.appMeta
          .put({
            key: CLOUD_AUTH_SNAPSHOT_KEY,
            value: { farmId, farmName: prevFarmName, member: verdict.member },
          })
          .catch(() => undefined);
        if (verdict.member.rol !== rol) {
          await callbacks.onMemberRoleUpdated?.(verdict.member);
        }
      }
    } finally {
      revocationCheckInFlight = false;
    }
  };

  const listenCollection = (
    name: string,
    qRef: ReturnType<typeof collection> | ReturnType<typeof query>,
    handler: (docs: { id: string; data: DocumentData }[], isFromCache: boolean) => Promise<void>
  ) => {
    const unsub = onSnapshot(
      qRef,
      { includeMetadataChanges: true },
      (snapshot) => {
        const isFromCache = snapshot.metadata.fromCache;
        const rows = snapshot.docs.map((d) => ({ id: d.id, data: d.data() as DocumentData }));
        if (!isFromCache) {
          recordLastSuccessfulSync();
          void notifySyncStatus(false);
          if (snapshot.docChanges().length > 0) {
            void trackCloudUsage({ reads: snapshot.docChanges().length });
          }
        }
        void handler(rows, isFromCache);
      },
      (error) => {
        recordLastCloudError(error, OperationType.LIST, subPath(name));
        if (isQuotaExceededError(error)) {
          void trackCloudUsage({ quotaExceeded: true });
          callbacks.onRemoteError?.('Límite diario gratuito de la nube alcanzado.', false);
          return;
        }
        if (isOfflineFirestoreError(error)) return;
        if (isPermissionDeniedError(error)) {
          void verifyServerAccessChange();
          return;
        }
        callbacks.onRemoteError?.(
          error instanceof Error ? error.message : `Error sincronizando ${name}.`,
          false
        );
      }
    );
    activeUnsubs.push(unsub);
  };

  // 0. Vigilancia de versión anti-zombi en farms/{farmId}
  const farmDocUnsub = onSnapshot(
    doc(firestoreDb, 'farms', farmId),
    { includeMetadataChanges: true },
    (snap) => {
      if (!snap.exists()) return;
      const d = snap.data() as DocumentData;
      const remoteVersion = Math.max(1, Number(d.cleanupVersion ?? 1));
      const lastCleanupAt = d.lastCleanupAt ? String(d.lastCleanupAt) : null;
      void (async () => {
        const cur = await loadSettings();
        const check = checkCleanupVersionSync({
          localVersion: Math.max(1, cur.cleanupVersion ?? 1),
          remoteVersion,
          isLocalCleanupInFlight: localCleanupInFlight,
        });
        if (!check.shouldPurgeLocal) return;
        localCleanupInFlight = true;
        try {
          await purgeLocalOperationalTables(farmId);
          const refreshed = await loadSettings();
          const updated: AppSettings = {
            ...refreshed,
            cleanupVersion: remoteVersion,
            lastCleanupAt: lastCleanupAt ?? new Date().toISOString(),
          };
          await saveSettings(updated);
          await callbacks.onSettingsUpdated?.(updated);
          await callbacks.onDataMerged('Se limpiaron datos en esta granja; se actualizó tu teléfono');
        } finally {
          localCleanupInFlight = false;
        }
      })();
    },
    (error) => {
      recordLastCloudError(error, OperationType.GET, `farms/${farmId}`);
      if (isOfflineFirestoreError(error) || isQuotaExceededError(error)) return;
    }
  );
  activeUnsubs.push(farmDocUnsub);

  // 1. Configuración compartida
  listenCollection('config', collection(firestoreDb, 'farms', farmId, 'config'), async (rows) => {
    const main = rows.find((r) => r.id === 'main');
    if (!main) return;
    const d = main.data;
    const cur = await loadSettings();
    const updated: AppSettings = {
      ...cur,
      granjaNombre: String(d.granjaNombre || cur.granjaNombre),
      diasAlertaCobro: Number(d.diasAlertaCobro || cur.diasAlertaCobro),
      horaRecordatorioCierre: String(d.horaRecordatorioCierre || cur.horaRecordatorioCierre),
      diasAlertaVejezHuevo: Number(d.diasAlertaVejezHuevo || cur.diasAlertaVejezHuevo),
      metodoProyeccionManana:
        d.metodoProyeccionManana === 'promedio_7_dias' ? 'promedio_7_dias' : 'guia',
      modoVistaBodega:
        d.modoVistaBodega === 'huevos' || d.modoVistaBodega === 'docenas'
          ? d.modoVistaBodega
          : 'panales',
      inventarioConfig: { ...DEFAULT_INVENTARIO_CONFIG, ...(d.inventarioConfig ?? {}) },
      alertasConfig: { ...DEFAULT_ALERTAS_CONFIG, ...(d.alertasConfig ?? {}) },
      facturacionConfig: { ...DEFAULT_FACTURACION_CONFIG, ...(d.facturacionConfig ?? {}) },
      facturarSinInternet: Boolean(d.facturarSinInternet),
    };
    await saveSettings(updated);
    await callbacks.onSettingsUpdated?.(updated);
  });

  // 2. Personas / Miembros (Admin lista todos; Operario lee solo su email para cumplir firestore.rules line 553)
  const membersQ = isAdmin
    ? collection(firestoreDb, 'farms', farmId, 'members')
    : query(collection(firestoreDb, 'farms', farmId, 'members'), where('email', '==', userEmail));
  listenCollection('members', membersQ, async (rows, isFromCache) => {
    const members: FarmMember[] = rows.map((r) => ({
      ...baseFromSnapshotData(r.data, r.id, farmId),
      email: String(r.data.email || r.id).toLowerCase(),
      nombre: String(r.data.nombre || r.id),
      rol: r.data.rol === 'Administrador' ? 'Administrador' : 'Operario',
      uid: r.data.uid ? String(r.data.uid) : null,
      activo: Boolean(r.data.activo),
    }));
    if (members.length > 0) {
      await db.farmMembers.bulkPut(members);
      await callbacks.onDataMerged(null);
    }
    if (!isFromCache && userEmail) {
      const selfMember = members.find((m) => m.email === userEmail);
      if (
        (!isAdmin && members.length === 0) ||
        (selfMember && (!selfMember.activo || Boolean(selfMember.eliminadoEn) || selfMember.rol !== rol))
      ) {
        void verifyServerAccessChange();
      }
    }
  });

  // 3. Lotes
  listenCollection('lotes', collection(firestoreDb, 'farms', farmId, 'lotes'), async (rows, isFromCache) => {
    const cur = await loadSettings();
    const mapped = rows.map((r) => ({ ...baseFromSnapshotData(r.data, r.id, farmId), ...r.data })) as Lote[];
    const res = await mergeIncomingIntoDexie('lotes', mapped, cur, isFromCache);
    const pruned = await reconcileFullWarehouseDeletesInDexie('lotes', farmId, mapped, isFromCache);
    if (res.changed || pruned) await callbacks.onDataMerged(null);
  });

  // 4. Recogidas de huevo (historial completo para coincidir 100% con clasificaciones y saldo de bodega)
  listenCollection(
    'recogidas',
    collection(firestoreDb, 'farms', farmId, 'recogidas'),
    async (rows, isFromCache) => {
      const cur = await loadSettings();
      const mapped = rows.map((r) => ({
        ...baseFromSnapshotData(r.data, r.id, farmId),
        ...r.data,
      })) as RecogidaHuevo[];
      const res = await mergeIncomingIntoDexie('recogidasHuevo', mapped, cur, isFromCache);
      const pruned = await reconcileFullWarehouseDeletesInDexie(
        'recogidasHuevo',
        farmId,
        mapped,
        isFromCache
      );
      if (res.changed || pruned) {
        let msg: string | null = null;
        if (res.remoteSample) {
          const allLots = await db.lotes.toArray();
          const sameDayCount = await db.recogidasHuevo
            .filter(
              (x) =>
                !x.eliminadoEn &&
                x.loteId === res.remoteSample!.loteId &&
                x.fecha === res.remoteSample!.fecha
            )
            .count();
          msg = formatRemoteChangeNotice('recogidasHuevo', res.remoteSample, allLots, sameDayCount);
        }
        await callbacks.onDataMerged(msg);
      }
    }
  );

  // 5. Alimento del día (ventana 14 días)
  listenCollection(
    'alimento_dia',
    query(collection(firestoreDb, 'farms', farmId, 'alimento_dia'), where('fecha', '>=', windowStart)),
    async (rows, isFromCache) => {
      const cur = await loadSettings();
      const mapped = rows.map((r) => ({
        ...baseFromSnapshotData(r.data, r.id, farmId),
        ...r.data,
      })) as RegistroAlimentoDia[];
      const res = await mergeIncomingIntoDexie('registrosAlimentoDia', mapped, cur, isFromCache);
      if (res.changed) {
        const allLots = await db.lotes.toArray();
        const msg = res.remoteSample
          ? formatRemoteChangeNotice('registrosAlimentoDia', res.remoteSample, allLots)
          : null;
        await callbacks.onDataMerged(msg);
      }
    }
  );

  // 6. Aves, manejos e inventarios
  listenCollection('aves_dia', collection(firestoreDb, 'farms', farmId, 'aves_dia'), async (rows, isFromCache) => {
    const cur = await loadSettings();
    const lev: RegistroDiarioLevante[] = [];
    const prod: RegistroDiarioProduccion[] = [];
    const man: ManejoSanitario[] = [];
    const inv: MovimientoInventario[] = [];
    for (const r of rows) {
      const base = baseFromSnapshotData(r.data, r.id, farmId);
      const tipo = r.data.tipoRegistro;
      if (tipo === 'levante') lev.push({ valorPorBulto: 0, ...r.data, ...base } as RegistroDiarioLevante);
      else if (tipo === 'produccion')
        prod.push({ valorPorBulto: 0, descartePrecioPromedio: 0, ...r.data, ...base } as RegistroDiarioProduccion);
      else if (tipo === 'manejo') man.push({ costoLote: 0, ...r.data, ...base } as ManejoSanitario);
      else if (tipo === 'movimiento_inventario')
        inv.push({ valorVentaSacosCOP: 0, ...r.data, ...base } as MovimientoInventario);
    }
    const [r1, r2, r3, r4] = await Promise.all([
      mergeIncomingIntoDexie('registrosLevante', lev, cur, isFromCache),
      mergeIncomingIntoDexie('registrosProduccion', prod, cur, isFromCache),
      mergeIncomingIntoDexie('manejosSanitarios', man, cur, isFromCache),
      mergeIncomingIntoDexie('movimientosInventario', inv, cur, isFromCache),
    ]);
    if (r1.changed || r2.changed || r3.changed || r4.changed) {
      await callbacks.onDataMerged(null);
    }
  });

  // 7. Movimientos de huevo (clasificaciones, otras salidas, ajustes, pedidos)
  listenCollection(
    'movimientos_huevo',
    collection(firestoreDb, 'farms', farmId, 'movimientos_huevo'),
    async (rows, isFromCache) => {
      const cur = await loadSettings();
      const clas: ClasificacionHuevoDiaria[] = [];
      const otras: OtraSalidaHuevo[] = [];
      const ajus: AjusteBodegaHuevo[] = [];
      const ped: PedidoHuevo[] = [];
      const leg: SalidaHuevo[] = [];
      for (const r of rows) {
        const base = baseFromSnapshotData(r.data, r.id, farmId);
        const tm = r.data.tipoMovimiento;
        if (tm === 'clasificacion') clas.push({ ...r.data, ...base } as ClasificacionHuevoDiaria);
        else if (tm === 'otra_salida') otras.push({ ...r.data, ...base } as OtraSalidaHuevo);
        else if (tm === 'ajuste') ajus.push({ ...r.data, ...base } as AjusteBodegaHuevo);
        else if (tm === 'pedido') ped.push({ ...r.data, ...base } as PedidoHuevo);
        else if (tm === 'legacy_salida') leg.push({ precioTotal: 0, ...r.data, ...base } as SalidaHuevo);
      }
      const [c1, c2, c3, c4, c5, p1, p2, p3, p4] = await Promise.all([
        mergeIncomingIntoDexie('clasificacionesHuevo', clas, cur, isFromCache),
        mergeIncomingIntoDexie('otrasSalidasHuevo', otras, cur, isFromCache),
        mergeIncomingIntoDexie('ajustesBodega', ajus, cur, isFromCache),
        mergeIncomingIntoDexie('pedidosHuevo', ped, cur, isFromCache),
        mergeIncomingIntoDexie('salidasHuevo', leg, cur, isFromCache),
        reconcileFullWarehouseDeletesInDexie('clasificacionesHuevo', farmId, clas, isFromCache),
        reconcileFullWarehouseDeletesInDexie('otrasSalidasHuevo', farmId, otras, isFromCache),
        reconcileFullWarehouseDeletesInDexie('ajustesBodega', farmId, ajus, isFromCache),
        reconcileFullWarehouseDeletesInDexie('salidasHuevo', farmId, leg, isFromCache),
      ]);
      if (c1.changed || c2.changed || c3.changed || c4.changed || c5.changed || p1 || p2 || p3 || p4) {
        await callbacks.onDataMerged(null);
      }
    }
  );

  // 8. Concentrado físico
  listenCollection(
    'movimientos_concentrado',
    collection(firestoreDb, 'farms', farmId, 'movimientos_concentrado'),
    async (rows, isFromCache) => {
      const cur = await loadSettings();
      const prods: ProductoConcentrado[] = [];
      const movs: MovimientoConcentrado[] = [];
      for (const r of rows) {
        const base = baseFromSnapshotData(r.data, r.id, farmId);
        if (r.data.tipoRegistro === 'producto') {
          prods.push({ ...r.data, ...base } as ProductoConcentrado);
        } else {
          movs.push({
            precioPorBultoCOP: 0,
            totalCOP: 0,
            formaPago: 'efectivo',
            ...r.data,
            ...base,
          } as MovimientoConcentrado);
        }
      }
      const [p1, p2] = await Promise.all([
        mergeIncomingIntoDexie('productosConcentrado', prods, cur, isFromCache),
        mergeIncomingIntoDexie('movimientosConcentrado', movs, cur, isFromCache),
      ]);
      if (p1.changed || p2.changed) {
        const msg = p2.remoteSample
          ? formatRemoteChangeNotice('movimientosConcentrado', p2.remoteSample)
          : null;
        await callbacks.onDataMerged(msg);
      }
    }
  );

  // 9. Cierres del día + cierres de recogidas (ventana 14 días)
  listenCollection(
    'cierres_dia',
    query(collection(firestoreDb, 'farms', farmId, 'cierres_dia'), where('fecha', '>=', windowStart)),
    async (rows, isFromCache) => {
      const cur = await loadSettings();
      const bodegaCierres: CierreDiaBodega[] = [];
      const recogidaCierres: CierreRecogidaLote[] = [];
      for (const r of rows) {
        const base = baseFromSnapshotData(r.data, r.id, farmId);
        if (r.data.tipoCierre === 'recogida_lote') {
          recogidaCierres.push({ ...r.data, ...base } as CierreRecogidaLote);
        } else {
          bodegaCierres.push({
            vendidoCOP: 0,
            ingresadoCOP: 0,
            porCobrarCOP: 0,
            ...r.data,
            ...base,
          } as CierreDiaBodega);
        }
      }
      const [b1, b2] = await Promise.all([
        mergeIncomingIntoDexie('cierresDia', bodegaCierres, cur, isFromCache),
        mergeIncomingIntoDexie('cierresRecogida', recogidaCierres, cur, isFromCache),
      ]);
      if (b1.changed || b2.changed) await callbacks.onDataMerged(null);
    }
  );

  // 10. Clientes (básicos) y Alertas
  listenCollection('clientes', collection(firestoreDb, 'farms', farmId, 'clientes'), async (rows, isFromCache) => {
    const cur = await loadSettings();
    const existingAll = await db.clientesHuevo.toArray();
    const existingMap = new Map(existingAll.map((c) => [c.id, c]));
    const mapped = rows.map((r) => ({
      ...baseFromSnapshotData(r.data, r.id, farmId),
      ...r.data,
      preciosEspeciales: existingMap.get(r.id)?.preciosEspeciales,
    })) as ClienteHuevo[];
    const res = await mergeIncomingIntoDexie('clientesHuevo', mapped, cur, isFromCache);
    if (res.changed) await callbacks.onDataMerged(null);
  });

  listenCollection(
    'alertas',
    query(collection(firestoreDb, 'farms', farmId, 'alertas'), where('fecha', '>=', windowStart)),
    async (rows, isFromCache) => {
      const cur = await loadSettings();
      const mapped = rows.map((r) => ({
        ...baseFromSnapshotData(r.data, r.id, farmId),
        ...r.data,
      })) as AlertaProductiva[];
      const res = await mergeIncomingIntoDexie('alertasProductivas', mapped, cur, isFromCache);
      if (res.changed) await callbacks.onDataMerged(null);
    }
  );

  // 11. Resúmenes semanales y guías genéticas
  listenCollection(
    'resumenes_semana',
    collection(firestoreDb, 'farms', farmId, 'resumenes_semana'),
    async (rows) => {
      const mapped = rows.map((r) => ({
        ...baseFromSnapshotData(r.data, r.id, farmId),
        ...r.data,
      })) as ResumenSemanaDoc[];
      if (mapped.length > 0) {
        await db.resumenesSemana.bulkPut(mapped);
        await callbacks.onDataMerged(null);
      }
    }
  );

  listenCollection('guias', collection(firestoreDb, 'farms', farmId, 'guias'), async (rows, isFromCache) => {
    const cur = await loadSettings();
    const flat: GuiaGeneticaCustom[] = [];
    for (const r of rows) {
      if (Array.isArray(r.data.levante)) flat.push(...(r.data.levante as GuiaGeneticaCustom[]));
      if (Array.isArray(r.data.produccion)) flat.push(...(r.data.produccion as GuiaGeneticaCustom[]));
    }
    const res = await mergeIncomingIntoDexie('guiasGeneticas', flat, cur, isFromCache);
    if (res.changed) await callbacks.onDataMerged(null);
  });

  // 12. Ventas (cantidades - historial completo para coincidir 100% en saldo de bodega)
  listenCollection(
    'ventas',
    collection(firestoreDb, 'farms', farmId, 'ventas'),
    async (rows, isFromCache) => {
      const cur = await loadSettings();
      const existingAll = await db.ventasHuevo.toArray();
      const existingMap = new Map(existingAll.map((v) => [v.id, v]));
      const mapped: VentaHuevo[] = rows.map((r) => {
        const d = r.data;
        const prev = existingMap.get(r.id);
        const rawItems = (Array.isArray(d.items) ? d.items : []) as Partial<VentaHuevoDetalle>[];
        const items: VentaHuevoDetalle[] = rawItems.map((it, idx) => ({
          calidad: it.calidad!,
          cantidad: Number(it.cantidad) || 0,
          unidad: it.unidad || 'bandejas_30',
          cantidadHuevos: Number(it.cantidadHuevos) || 0,
          precioPorUnidadCOP: prev?.items[idx]?.precioPorUnidadCOP ?? 0,
          subtotalCOP: prev?.items[idx]?.subtotalCOP ?? 0,
        }));
        return {
          ...baseFromSnapshotData(d, r.id, farmId),
          loteId: d.loteId ? String(d.loteId) : undefined,
          fecha: String(d.fecha),
          horaCreacion: d.horaCreacion ? String(d.horaCreacion) : undefined,
          clienteId: String(d.clienteId),
          clienteNombre: String(d.clienteNombre),
          numeroFactura: String(d.numeroFactura),
          serieDispositivo: String(d.serieDispositivo ?? ''),
          numeroPendiente: Boolean(d.numeroPendiente),
          items,
          totalHuevos: Number(d.totalHuevos) || 0,
          subtotalVentaCOP: prev?.subtotalVentaCOP ?? 0,
          descuentoCOP: prev?.descuentoCOP ?? 0,
          totalCobrarCOP: prev?.totalCobrarCOP ?? 0,
          formaPago: prev?.formaPago ?? 'efectivo',
          valorPagadoInicialCOP: prev?.valorPagadoInicialCOP ?? 0,
          fechaLimitePago: prev?.fechaLimitePago ?? null,
          fechaCancelacion: prev?.fechaCancelacion ?? null,
          estado: d.estado,
          valorPendiente: Boolean(d.valorPendiente),
          motivoAnulacion: d.motivoAnulacion ?? null,
          anuladaEn: d.anuladaEn ?? null,
          anuladaPor: d.anuladaPor ?? null,
          reabiertaEn: d.reabiertaEn ?? null,
          reabiertaPor: d.reabiertaPor ?? null,
          motivoReapertura: d.motivoReapertura ?? null,
          notas: String(d.notas ?? ''),
          asignacionesLote: d.asignacionesLote ?? [],
        };
      });
      const res = await mergeIncomingIntoDexie('ventasHuevo', mapped, cur, isFromCache);
      const pruned = await reconcileFullWarehouseDeletesInDexie(
        'ventasHuevo',
        farmId,
        mapped,
        isFromCache
      );
      if (res.changed || pruned) {
        const msg = res.remoteSample
          ? formatRemoteChangeNotice('ventasHuevo', res.remoteSample)
          : null;
        await callbacks.onDataMerged(msg);
      }
    }
  );

  // 13. COLECCIONES FINANCIERAS ESTRICTAMENTE EXCLUSIVAS PARA ADMINISTRADOR
  if (isAdmin) {
    listenCollection(
      'ventas_valores',
      collection(firestoreDb, 'farms', farmId, 'ventas_valores'),
      async (rows) => {
        if (rows.length === 0) return;
        const allVentas = await db.ventasHuevo.toArray();
        const byId = new Map(allVentas.map((v) => [v.id, v]));
        const toPut: VentaHuevo[] = [];
        for (const r of rows) {
          const v = byId.get(r.id);
          if (!v) continue;
          const d = r.data;
          const preciosArr = Array.isArray(d.itemsPrecios)
            ? (d.itemsPrecios as { precioPorUnidadCOP?: number; subtotalCOP?: number }[])
            : [];
          const nextItems = v.items.map((it, idx) => ({
            ...it,
            precioPorUnidadCOP: Number(preciosArr[idx]?.precioPorUnidadCOP ?? it.precioPorUnidadCOP) || 0,
            subtotalCOP: Number(preciosArr[idx]?.subtotalCOP ?? it.subtotalCOP) || 0,
          }));
          toPut.push({
            ...v,
            items: nextItems,
            subtotalVentaCOP: Number(d.subtotalVentaCOP) || 0,
            descuentoCOP: Number(d.descuentoCOP) || 0,
            totalCobrarCOP: Number(d.totalCobrarCOP) || 0,
            formaPago: d.formaPago || v.formaPago,
            valorPagadoInicialCOP: Number(d.valorPagadoInicialCOP) || 0,
            fechaLimitePago: d.fechaLimitePago ?? null,
            fechaCancelacion: d.fechaCancelacion ?? null,
            estado: d.estado ?? v.estado,
            valorPendiente: false,
          });
        }
        if (toPut.length > 0) {
          await db.ventasHuevo.bulkPut(toPut);
          await callbacks.onDataMerged(null);
        }
      }
    );

    listenCollection('abonos', collection(firestoreDb, 'farms', farmId, 'abonos'), async (rows, isFromCache) => {
      const cur = await loadSettings();
      const mapped = rows.map((r) => ({
        ...baseFromSnapshotData(r.data, r.id, farmId),
        ...r.data,
      })) as CobroAbono[];
      const res = await mergeIncomingIntoDexie('cobrosAbono', mapped, cur, isFromCache);
      if (res.changed) await callbacks.onDataMerged(null);
    });

    listenCollection('precios', collection(firestoreDb, 'farms', farmId, 'precios'), async (rows, isFromCache) => {
      const cur = await loadSettings();
      const preciosGen: PrecioCalidadHuevo[] = [];
      let changedSettings = false;
      const nextSettings = { ...cur };

      for (const r of rows) {
        const tp = r.data.tipoPrecio;
        if (tp === 'general') {
          preciosGen.push({ ...baseFromSnapshotData(r.data, r.id, farmId), ...r.data } as PrecioCalidadHuevo);
        } else if (tp === 'cliente_especial' && r.data.clienteId) {
          const cli = await db.clientesHuevo.get(String(r.data.clienteId));
          if (cli) {
            await db.clientesHuevo.put({ ...cli, preciosEspeciales: r.data.preciosEspeciales });
          }
        } else if (tp === 'parametros_costos') {
          nextSettings.costosParametros = {
            valorResidualPct: Number(r.data.valorResidualPct ?? DEFAULT_COSTOS_PARAMETROS.valorResidualPct),
            semanasAmortizacion: Number(
              r.data.semanasAmortizacion ?? DEFAULT_COSTOS_PARAMETROS.semanasAmortizacion
            ),
            precioBandejaCOP: Number(r.data.precioBandejaCostosCOP ?? DEFAULT_COSTOS_PARAMETROS.precioBandejaCOP),
            precioKgAlimentoDefectoCOP: Number(
              r.data.precioKgAlimentoDefectoCOP ?? DEFAULT_COSTOS_PARAMETROS.precioKgAlimentoDefectoCOP
            ),
          };
          if (r.data.metodoCosteoHuevo) {
            nextSettings.metodoCosteoHuevo = r.data.metodoCosteoHuevo;
          }
          changedSettings = true;
        }
      }
      if (changedSettings) {
        await saveSettings(nextSettings);
        await callbacks.onSettingsUpdated?.(nextSettings);
      }
      const res = await mergeIncomingIntoDexie('preciosCalidad', preciosGen, cur, isFromCache);
      if (res.changed || changedSettings) await callbacks.onDataMerged(null);
    });

    listenCollection('gastos', collection(firestoreDb, 'farms', farmId, 'gastos'), async (rows, isFromCache) => {
      const cur = await loadSettings();
      const generales: GastoGeneral[] = [];
      const recurrentes: GastoRecurrente[] = [];
      const cLev: CostoLevanteSemana[] = [];
      const cProd: CostoProduccionSemana[] = [];
      const vSem: VentaSemanal[] = [];
      const existingGastos = await db.gastosGenerales.toArray();
      const fotoById = new Map(existingGastos.map((g) => [g.id, g.fotoComprobanteDataUrl]));

      for (const r of rows) {
        const base = baseFromSnapshotData(r.data, r.id, farmId);
        const t = r.data.tipoGastoDoc;
        if (t === 'general') {
          generales.push({
            ...r.data,
            ...base,
            fotoComprobanteDataUrl: fotoById.get(r.id) ?? null,
          } as GastoGeneral);
        } else if (t === 'recurrente') {
          recurrentes.push({ ...r.data, ...base } as GastoRecurrente);
        } else if (t === 'costo_levante') {
          cLev.push({ ...r.data, ...base } as CostoLevanteSemana);
        } else if (t === 'costo_produccion') {
          cProd.push({ ...r.data, ...base } as CostoProduccionSemana);
        } else if (t === 'venta_semanal') {
          vSem.push({ ...r.data, ...base } as VentaSemanal);
        } else if (t === 'concentrado_valor' && r.data.movimientoId) {
          const mv = await db.movimientosConcentrado.get(String(r.data.movimientoId));
          if (mv) {
            await db.movimientosConcentrado.put({
              ...mv,
              precioPorBultoCOP: Number(r.data.precioPorBultoCOP) || mv.precioPorBultoCOP,
              totalCOP: Number(r.data.totalCOP) || mv.totalCOP,
              valorVentaCOP: Number(r.data.valorVentaCOP) || mv.valorVentaCOP,
              formaPago: r.data.formaPago || mv.formaPago,
            });
          }
        } else if (t === 'categorias_config') {
          const nextSettings = {
            ...cur,
            categoriasGastoConfig: r.data.categoriasGastoConfig ?? cur.categoriasGastoConfig,
            sugerenciasGastoOtro: r.data.sugerenciasGastoOtro ?? cur.sugerenciasGastoOtro,
          };
          await saveSettings(nextSettings);
          await callbacks.onSettingsUpdated?.(nextSettings);
        }
      }

      const [g1, g2, g3, g4, g5] = await Promise.all([
        mergeIncomingIntoDexie('gastosGenerales', generales, cur, isFromCache),
        mergeIncomingIntoDexie('gastosRecurrentes', recurrentes, cur, isFromCache),
        mergeIncomingIntoDexie('costosLevante', cLev, cur, isFromCache),
        mergeIncomingIntoDexie('costosProduccion', cProd, cur, isFromCache),
        mergeIncomingIntoDexie('ventasSemanales', vSem, cur, isFromCache),
      ]);
      if (g1.changed || g2.changed || g3.changed || g4.changed || g5.changed) {
        await callbacks.onDataMerged(null);
      }
    });

    listenCollection(
      'bitacora_borrados',
      collection(firestoreDb, 'farms', farmId, 'bitacora_borrados'),
      async (rows) => {
        if (rows.length === 0) return;
        const entries: BitacoraBorrado[] = rows.map((r) => ({
          id: String(r.data.id || r.id),
          granjaId: String(r.data.granjaId || farmId),
          creadoEn: deserializeTimestampField(r.data.creadoEn),
          autor: String(r.data.autor || 'Administrador'),
          autorEmail: String(r.data.autorEmail || ''),
          scope: (r.data.scope || 'registro_unico') as DeletionScope,
          resumen: String(r.data.resumen || r.data.descripcion || ''),
          cantidadRegistros: Number(r.data.cantidadRegistros ?? r.data.totalRegistros ?? 0),
        }));
        await db.bitacoraBorrados.bulkPut(entries);
        await callbacks.onDataMerged(null);
      }
    );
  }

  // 14. Historial de cambios (90 días, inmutable y separado por rol)
  const cutoff90 = getHistorialRetentionCutoffISO(todayISO());
  const currentUid = firebaseAuth.currentUser?.uid || settings.cachedAuthUid || '';
  const mapHistorialRows = (
    rows: { id: string; data: DocumentData }[],
    forcedMoneyFlag?: boolean
  ): HistorialCambio[] =>
    rows.map((r) => {
      const d = r.data;
      return {
        ...baseFromSnapshotData(d, r.id, farmId),
        eliminadoEn: null,
        fecha: String(d.fecha || ''),
        hora: String(d.hora || '12:00'),
        fechaHoraISO: String(d.fechaHoraISO || d.creadoEn || ''),
        autorNombre: String(d.autorNombre || d.autor || 'Usuario'),
        autorRol: d.autorRol === 'Administrador' ? 'Administrador' : 'Operario',
        autorUid: String(d.autorUid || ''),
        accion: (d.accion || 'creo') as HistorialCambioAccion,
        tipoDato: (d.tipoDato || 'recogida') as HistorialCambioTipoDato,
        registroTabla: String(d.registroTabla || 'recogidasHuevo') as SyncTableName,
        registroId: String(d.registroId || r.id),
        loteId: d.loteId ? String(d.loteId) : null,
        loteNombre: d.loteNombre ? String(d.loteNombre) : null,
        resumenCorto: String(d.resumenCorto || ''),
        detalleCompleto: String(d.detalleCompleto || ''),
        valorAnterior: d.valorAnterior ? String(d.valorAnterior) : null,
        valorNuevo: d.valorNuevo ? String(d.valorNuevo) : null,
        contieneDinero:
          typeof forcedMoneyFlag === 'boolean' ? forcedMoneyFlag : Boolean(d.contieneDinero),
      };
    });

  const handleHistorialIncoming = async (incoming: HistorialCambio[]) => {
    const valid = incoming.filter((e) => e.fecha >= cutoff90);
    if (valid.length === 0) return;
    const existingIds = new Set(await db.historialCambios.toCollection().primaryKeys());
    const fresh = valid.filter((e) => !existingIds.has(e.id));
    if (fresh.length === 0) return;
    await db.historialCambios.bulkPut(fresh);
    await purgeExpiredHistorialLocal(farmId);
    await callbacks.onDataMerged(null);
  };

  if (isAdmin) {
    listenCollection(
      'historial_cambios',
      query(
        collection(firestoreDb, 'farms', farmId, 'historial_cambios'),
        where('fecha', '>=', cutoff90)
      ),
      async (rows) => {
        await handleHistorialIncoming(mapHistorialRows(rows, false));
      }
    );
    listenCollection(
      'historial_cambios_admin',
      query(
        collection(firestoreDb, 'farms', farmId, 'historial_cambios_admin'),
        where('fecha', '>=', cutoff90)
      ),
      async (rows) => {
        await handleHistorialIncoming(mapHistorialRows(rows, true));
      }
    );
  } else if (currentUid) {
    listenCollection(
      'historial_cambios',
      query(
        collection(firestoreDb, 'farms', farmId, 'historial_cambios'),
        where('autorUid', '==', currentUid),
        where('contieneDinero', '==', false)
      ),
      async (rows) => {
        await handleHistorialIncoming(mapHistorialRows(rows, false));
      }
    );
  }

  return stopRealtimeCloudSync;
}

const HISTORIAL_PURGE_LAST_DATE_KEY = 'historial_purge_last_date_v1';

export async function purgeExpiredHistorialCloudAndLocal(
  farmId: string,
  rol: RolUsuario
): Promise<number> {
  const today = todayISO();
  const expiredLocal = await purgeExpiredHistorialLocal(farmId, today);
  let deletedTotal = expiredLocal.length;

  if (
    rol !== 'Administrador' ||
    !farmId ||
    !firebaseAuth.currentUser ||
    (typeof navigator !== 'undefined' && !navigator.onLine)
  ) {
    return deletedTotal;
  }

  try {
    const lastRunRow = await db.appMeta.get(HISTORIAL_PURGE_LAST_DATE_KEY);
    if (lastRunRow?.value === `${farmId}::${today}`) {
      return deletedTotal;
    }
    const usage = await getCloudUsageStats();
    if (usage.quotaExceededFlag) return deletedTotal;

    // 91+ días para asegurar margen horario frente a serverUpdatedAt < request.time - 90d
    const cloudCutoff = addDaysISO(getHistorialRetentionCutoffISO(today), -1);
    const subcols = ['historial_cambios', 'historial_cambios_admin'] as const;
    for (const sub of subcols) {
      const qRef = query(
        collection(firestoreDb, 'farms', farmId, sub),
        where('fecha', '<', cloudCutoff)
      );
      const snap = await getDocs(qRef);
      await trackCloudUsage({ reads: snap.size }).catch(() => undefined);
      if (snap.empty) continue;
      const chunks = chunkIntoBatches(snap.docs, 200);
      for (const chunk of chunks) {
        const batch = writeBatch(firestoreDb);
        for (const d of chunk) {
          batch.delete(d.ref);
        }
        await batch.commit();
        await trackCloudUsage({ deletes: chunk.length }).catch(() => undefined);
        deletedTotal += chunk.length;
      }
    }
    await db.appMeta.put({
      key: HISTORIAL_PURGE_LAST_DATE_KEY,
      value: `${farmId}::${today}`,
    });
  } catch {
    // Limpieza automática best-effort sin interrumpir flujo normal
  }

  return deletedTotal;
}

export interface DownloadFarmProgress {
  stepIndex: number;
  totalSteps: number;
  label: string;
  pct: number;
}

export async function fetchCloudLotesCountFromServer(farmId: string): Promise<number> {
  if (!farmId) return 0;
  try {
    const snap = await withServerTimeout(
      getDocsFromServer(collection(firestoreDb, 'farms', farmId, 'lotes')),
      SERVER_RESPONSE_TIMEOUT_MS,
      `farms/${farmId}/lotes`
    );
    await trackCloudUsage({ reads: Math.max(1, snap.size) }).catch(() => undefined);
    return snap.docs.filter((d) => d.data().eliminadoEn == null).length;
  } catch (err) {
    recordLastCloudError(err, OperationType.LIST, `farms/${farmId}/lotes`);
    throw err;
  }
}

export async function downloadFarmDataFromServer(params: {
  farmId: string;
  rol: RolUsuario;
  settings: AppSettings;
  replaceLocal?: boolean;
  fullHistory?: boolean;
  timeoutMs?: number;
  onProgress?: (progress: DownloadFarmProgress) => void;
}): Promise<{ totalDocs: number; lotesCount: number; nextSettings: AppSettings }> {
  const {
    farmId,
    rol,
    settings,
    replaceLocal = false,
    fullHistory = true,
    timeoutMs = SERVER_RESPONSE_TIMEOUT_MS,
    onProgress,
  } = params;
  const isAdmin = rol === 'Administrador';
  const userEmail = (firebaseAuth.currentUser?.email ?? settings.cachedAuthEmail ?? '')
    .trim()
    .toLowerCase();
  const windowStart = getSyncWindowStartDate(todayISO(), SYNC_WINDOW_DAYS);
  const cutoff90 = getHistorialRetentionCutoffISO(todayISO());
  const currentUid = firebaseAuth.currentUser?.uid || settings.cachedAuthUid || '';
  const totalSteps = isAdmin ? 16 : 11;
  let stepIndex = 0;

  const report = (label: string) => {
    stepIndex += 1;
    onProgress?.({
      stepIndex,
      totalSteps,
      label,
      pct: Math.min(95, Math.round((stepIndex / totalSteps) * 95)),
    });
  };

  let nextSettings: AppSettings = {
    ...settings,
    granjaId: farmId,
  };
  let totalDocs = 0;

  const fetchServerQuery = async (
    subName: string,
    qRef: ReturnType<typeof collection> | ReturnType<typeof query>
  ) => {
    try {
      const snap = await withServerTimeout(
        getDocsFromServer(qRef),
        timeoutMs,
        `farms/${farmId}/${subName}`
      );
      await trackCloudUsage({ reads: Math.max(1, snap.size) }).catch(() => undefined);
      totalDocs += snap.size;
      return snap.docs.map((d) => ({ id: d.id, data: d.data() as DocumentData }));
    } catch (err) {
      recordLastCloudError(err, OperationType.LIST, `farms/${farmId}/${subName}`);
      throw err;
    }
  };

  // 1. Documento raíz de la granja y configuración
  report('Descargando configuración de la granja…');
  try {
    const farmSnap = await withServerTimeout(
      getDocFromServer(doc(firestoreDb, 'farms', farmId)),
      timeoutMs,
      `farms/${farmId}`
    );
    await trackCloudUsage({ reads: 1 }).catch(() => undefined);
    if (farmSnap.exists()) {
      const fd = farmSnap.data() as DocumentData;
      nextSettings = {
        ...nextSettings,
        granjaNombre: String(fd.nombre || nextSettings.granjaNombre),
        cleanupVersion: Math.max(1, Number(fd.cleanupVersion ?? nextSettings.cleanupVersion ?? 1)),
        lastCleanupAt: fd.lastCleanupAt ? String(fd.lastCleanupAt) : nextSettings.lastCleanupAt,
      };
    }
  } catch (err) {
    recordLastCloudError(err, OperationType.GET, `farms/${farmId}`);
    throw err;
  }

  const configRows = await fetchServerQuery(
    'config',
    collection(firestoreDb, 'farms', farmId, 'config')
  );
  const mainCfg = configRows.find((r) => r.id === 'main');
  if (mainCfg) {
    const d = mainCfg.data;
    nextSettings = {
      ...nextSettings,
      granjaNombre: String(d.granjaNombre || nextSettings.granjaNombre),
      diasAlertaCobro: Number(d.diasAlertaCobro || nextSettings.diasAlertaCobro),
      horaRecordatorioCierre: String(d.horaRecordatorioCierre || nextSettings.horaRecordatorioCierre),
      diasAlertaVejezHuevo: Number(d.diasAlertaVejezHuevo || nextSettings.diasAlertaVejezHuevo),
      metodoProyeccionManana:
        d.metodoProyeccionManana === 'promedio_7_dias' ? 'promedio_7_dias' : 'guia',
      modoVistaBodega:
        d.modoVistaBodega === 'huevos' || d.modoVistaBodega === 'docenas'
          ? d.modoVistaBodega
          : 'panales',
      inventarioConfig: { ...DEFAULT_INVENTARIO_CONFIG, ...(d.inventarioConfig ?? {}) },
      alertasConfig: { ...DEFAULT_ALERTAS_CONFIG, ...(d.alertasConfig ?? {}) },
      facturacionConfig: { ...DEFAULT_FACTURACION_CONFIG, ...(d.facturacionConfig ?? {}) },
      facturarSinInternet: Boolean(d.facturarSinInternet),
    };
  }

  // 2. Personas / Miembros
  report('Verificando permisos de la granja…');
  const membersQ = isAdmin
    ? collection(firestoreDb, 'farms', farmId, 'members')
    : query(collection(firestoreDb, 'farms', farmId, 'members'), where('email', '==', userEmail));
  const membersRows = await fetchServerQuery('members', membersQ);
  const mappedMembers: FarmMember[] = membersRows.map((r) => ({
    ...baseFromSnapshotData(r.data, r.id, farmId),
    email: String(r.data.email || r.id).toLowerCase(),
    nombre: String(r.data.nombre || r.id),
    rol: r.data.rol === 'Administrador' ? 'Administrador' : 'Operario',
    uid: r.data.uid ? String(r.data.uid) : null,
    activo: Boolean(r.data.activo),
  }));

  // 3. Lotes
  report('Descargando lotes y galpones…');
  const lotesRows = await fetchServerQuery('lotes', collection(firestoreDb, 'farms', farmId, 'lotes'));
  const mappedLotes = lotesRows.map((r) => ({
    ...baseFromSnapshotData(r.data, r.id, farmId),
    ...r.data,
  })) as Lote[];

  // 4. Recogidas de huevo (siempre completas para coincidir 100% con bodega y clasificaciones)
  report('Descargando recogidas de huevo…');
  const recogidasRows = await fetchServerQuery(
    'recogidas',
    collection(firestoreDb, 'farms', farmId, 'recogidas')
  );
  const mappedRecogidas = recogidasRows.map((r) => ({
    ...baseFromSnapshotData(r.data, r.id, farmId),
    ...r.data,
  })) as RecogidaHuevo[];

  // 5. Alimento del día
  report('Descargando consumo de alimento…');
  const alimentoRows = await fetchServerQuery(
    'alimento_dia',
    fullHistory
      ? collection(firestoreDb, 'farms', farmId, 'alimento_dia')
      : query(collection(firestoreDb, 'farms', farmId, 'alimento_dia'), where('fecha', '>=', windowStart))
  );
  const mappedAlimento = alimentoRows.map((r) => ({
    ...baseFromSnapshotData(r.data, r.id, farmId),
    ...r.data,
  })) as RegistroAlimentoDia[];

  // 6. Aves del día, manejos e inventarios
  report('Descargando registros de aves y manejos…');
  const avesRows = await fetchServerQuery(
    'aves_dia',
    collection(firestoreDb, 'farms', farmId, 'aves_dia')
  );
  const mappedLev: RegistroDiarioLevante[] = [];
  const mappedProd: RegistroDiarioProduccion[] = [];
  const mappedManejos: ManejoSanitario[] = [];
  const mappedInv: MovimientoInventario[] = [];
  for (const r of avesRows) {
    const base = baseFromSnapshotData(r.data, r.id, farmId);
    const tipo = r.data.tipoRegistro;
    if (tipo === 'levante') mappedLev.push({ valorPorBulto: 0, ...r.data, ...base } as RegistroDiarioLevante);
    else if (tipo === 'produccion')
      mappedProd.push({ valorPorBulto: 0, descartePrecioPromedio: 0, ...r.data, ...base } as RegistroDiarioProduccion);
    else if (tipo === 'manejo') mappedManejos.push({ costoLote: 0, ...r.data, ...base } as ManejoSanitario);
    else if (tipo === 'movimiento_inventario')
      mappedInv.push({ valorVentaSacosCOP: 0, ...r.data, ...base } as MovimientoInventario);
  }

  // 7. Movimientos de huevo y concentrado
  report('Descargando bodegas de huevo y concentrado…');
  const movHuevoRows = await fetchServerQuery(
    'movimientos_huevo',
    collection(firestoreDb, 'farms', farmId, 'movimientos_huevo')
  );
  const mappedClasif: ClasificacionHuevoDiaria[] = [];
  const mappedOtras: OtraSalidaHuevo[] = [];
  const mappedAjustes: AjusteBodegaHuevo[] = [];
  const mappedPedidos: PedidoHuevo[] = [];
  const mappedLegacy: SalidaHuevo[] = [];
  for (const r of movHuevoRows) {
    const base = baseFromSnapshotData(r.data, r.id, farmId);
    const tm = r.data.tipoMovimiento;
    if (tm === 'clasificacion') mappedClasif.push({ ...r.data, ...base } as ClasificacionHuevoDiaria);
    else if (tm === 'otra_salida') mappedOtras.push({ ...r.data, ...base } as OtraSalidaHuevo);
    else if (tm === 'ajuste') mappedAjustes.push({ ...r.data, ...base } as AjusteBodegaHuevo);
    else if (tm === 'pedido') mappedPedidos.push({ ...r.data, ...base } as PedidoHuevo);
    else if (tm === 'legacy_salida') mappedLegacy.push({ precioTotal: 0, ...r.data, ...base } as SalidaHuevo);
  }

  const movConcRows = await fetchServerQuery(
    'movimientos_concentrado',
    collection(firestoreDb, 'farms', farmId, 'movimientos_concentrado')
  );
  const mappedProdConc: ProductoConcentrado[] = [];
  const mappedMovConc: MovimientoConcentrado[] = [];
  for (const r of movConcRows) {
    const base = baseFromSnapshotData(r.data, r.id, farmId);
    if (r.data.tipoRegistro === 'producto') {
      mappedProdConc.push({ ...r.data, ...base } as ProductoConcentrado);
    } else {
      mappedMovConc.push({
        precioPorBultoCOP: 0,
        totalCOP: 0,
        formaPago: 'efectivo',
        ...r.data,
        ...base,
      } as MovimientoConcentrado);
    }
  }

  // 8. Cierres, clientes, alertas, resúmenes y guías
  report('Descargando cierres, clientes y guías…');
  const cierresRows = await fetchServerQuery(
    'cierres_dia',
    fullHistory
      ? collection(firestoreDb, 'farms', farmId, 'cierres_dia')
      : query(collection(firestoreDb, 'farms', farmId, 'cierres_dia'), where('fecha', '>=', windowStart))
  );
  const mappedCierresDia: CierreDiaBodega[] = [];
  const mappedCierresRec: CierreRecogidaLote[] = [];
  for (const r of cierresRows) {
    const base = baseFromSnapshotData(r.data, r.id, farmId);
    if (r.data.tipoCierre === 'recogida_lote') {
      mappedCierresRec.push({ ...r.data, ...base } as CierreRecogidaLote);
    } else {
      mappedCierresDia.push({
        vendidoCOP: 0,
        ingresadoCOP: 0,
        porCobrarCOP: 0,
        ...r.data,
        ...base,
      } as CierreDiaBodega);
    }
  }

  const clientesRows = await fetchServerQuery(
    'clientes',
    collection(firestoreDb, 'farms', farmId, 'clientes')
  );
  const existingClientes = replaceLocal ? [] : await db.clientesHuevo.toArray();
  const existingCliMap = new Map(existingClientes.map((c) => [c.id, c]));
  const mappedClientes: ClienteHuevo[] = clientesRows.map((r) => ({
    ...baseFromSnapshotData(r.data, r.id, farmId),
    ...r.data,
    preciosEspeciales: existingCliMap.get(r.id)?.preciosEspeciales,
  })) as ClienteHuevo[];

  const alertasRows = await fetchServerQuery(
    'alertas',
    fullHistory
      ? collection(firestoreDb, 'farms', farmId, 'alertas')
      : query(collection(firestoreDb, 'farms', farmId, 'alertas'), where('fecha', '>=', windowStart))
  );
  const mappedAlertas = alertasRows.map((r) => ({
    ...baseFromSnapshotData(r.data, r.id, farmId),
    ...r.data,
  })) as AlertaProductiva[];

  const resumenesRows = await fetchServerQuery(
    'resumenes_semana',
    collection(firestoreDb, 'farms', farmId, 'resumenes_semana')
  );
  const mappedResumenes = resumenesRows.map((r) => ({
    ...baseFromSnapshotData(r.data, r.id, farmId),
    ...r.data,
  })) as ResumenSemanaDoc[];

  const guiasRows = await fetchServerQuery(
    'guias',
    collection(firestoreDb, 'farms', farmId, 'guias')
  );
  const mappedGuias: GuiaGeneticaCustom[] = [];
  for (const r of guiasRows) {
    if (Array.isArray(r.data.levante)) mappedGuias.push(...(r.data.levante as GuiaGeneticaCustom[]));
    if (Array.isArray(r.data.produccion)) mappedGuias.push(...(r.data.produccion as GuiaGeneticaCustom[]));
  }

  // 9. Ventas (cantidades — siempre completas para coincidir 100% en el saldo de bodega)
  report('Descargando despachos y ventas…');
  const ventasRows = await fetchServerQuery(
    'ventas',
    collection(firestoreDb, 'farms', farmId, 'ventas')
  );
  const existingVentas = replaceLocal ? [] : await db.ventasHuevo.toArray();
  const existingVentasMap = new Map(existingVentas.map((v) => [v.id, v]));
  const mappedVentas: VentaHuevo[] = ventasRows.map((r) => {
    const d = r.data;
    const prev = existingVentasMap.get(r.id);
    const rawItems = (Array.isArray(d.items) ? d.items : []) as Partial<VentaHuevoDetalle>[];
    const items: VentaHuevoDetalle[] = rawItems.map((it, idx) => ({
      calidad: it.calidad!,
      cantidad: Number(it.cantidad) || 0,
      unidad: it.unidad || 'bandejas_30',
      cantidadHuevos: Number(it.cantidadHuevos) || 0,
      precioPorUnidadCOP: prev?.items[idx]?.precioPorUnidadCOP ?? 0,
      subtotalCOP: prev?.items[idx]?.subtotalCOP ?? 0,
    }));
    return {
      ...baseFromSnapshotData(d, r.id, farmId),
      loteId: d.loteId ? String(d.loteId) : undefined,
      fecha: String(d.fecha),
      horaCreacion: d.horaCreacion ? String(d.horaCreacion) : undefined,
      clienteId: String(d.clienteId),
      clienteNombre: String(d.clienteNombre),
      numeroFactura: String(d.numeroFactura),
      serieDispositivo: String(d.serieDispositivo ?? ''),
      numeroPendiente: Boolean(d.numeroPendiente),
      items,
      totalHuevos: Number(d.totalHuevos) || 0,
      subtotalVentaCOP: prev?.subtotalVentaCOP ?? 0,
      descuentoCOP: prev?.descuentoCOP ?? 0,
      totalCobrarCOP: prev?.totalCobrarCOP ?? 0,
      formaPago: prev?.formaPago ?? 'efectivo',
      valorPagadoInicialCOP: prev?.valorPagadoInicialCOP ?? 0,
      fechaLimitePago: prev?.fechaLimitePago ?? null,
      fechaCancelacion: prev?.fechaCancelacion ?? null,
      estado: d.estado,
      valorPendiente: Boolean(d.valorPendiente),
      motivoAnulacion: d.motivoAnulacion ?? null,
      anuladaEn: d.anuladaEn ?? null,
      anuladaPor: d.anuladaPor ?? null,
      reabiertaEn: d.reabiertaEn ?? null,
      reabiertaPor: d.reabiertaPor ?? null,
      motivoReapertura: d.motivoReapertura ?? null,
      notas: String(d.notas ?? ''),
      asignacionesLote: d.asignacionesLote ?? [],
    };
  });

  // 10. Colecciones financieras exclusivas para Administrador
  let mappedAbonos: CobroAbono[] = [];
  let mappedPrecios: PrecioCalidadHuevo[] = [];
  let mappedGastosGen: GastoGeneral[] = [];
  let mappedGastosRec: GastoRecurrente[] = [];
  let mappedCostosLev: CostoLevanteSemana[] = [];
  let mappedCostosProd: CostoProduccionSemana[] = [];
  let mappedVentasSem: VentaSemanal[] = [];
  let mappedBitacora: BitacoraBorrado[] = [];

  if (isAdmin) {
    report('Descargando valores de ventas y cartera…');
    const vvRows = await fetchServerQuery(
      'ventas_valores',
      collection(firestoreDb, 'farms', farmId, 'ventas_valores')
    );
    const vvById = new Map(vvRows.map((r) => [r.id, r.data]));
    for (let i = 0; i < mappedVentas.length; i++) {
      const v = mappedVentas[i];
      const d = vvById.get(v.id);
      if (!d) continue;
      const preciosArr = Array.isArray(d.itemsPrecios)
        ? (d.itemsPrecios as { precioPorUnidadCOP?: number; subtotalCOP?: number }[])
        : [];
      mappedVentas[i] = {
        ...v,
        items: v.items.map((it, idx) => ({
          ...it,
          precioPorUnidadCOP: Number(preciosArr[idx]?.precioPorUnidadCOP ?? it.precioPorUnidadCOP) || 0,
          subtotalCOP: Number(preciosArr[idx]?.subtotalCOP ?? it.subtotalCOP) || 0,
        })),
        subtotalVentaCOP: Number(d.subtotalVentaCOP) || 0,
        descuentoCOP: Number(d.descuentoCOP) || 0,
        totalCobrarCOP: Number(d.totalCobrarCOP) || 0,
        formaPago: d.formaPago || v.formaPago,
        valorPagadoInicialCOP: Number(d.valorPagadoInicialCOP) || 0,
        fechaLimitePago: d.fechaLimitePago ?? null,
        fechaCancelacion: d.fechaCancelacion ?? null,
        estado: d.estado ?? v.estado,
        valorPendiente: false,
      };
    }

    report('Descargando abonos y precios…');
    const abonosRows = await fetchServerQuery(
      'abonos',
      collection(firestoreDb, 'farms', farmId, 'abonos')
    );
    mappedAbonos = abonosRows.map((r) => ({
      ...baseFromSnapshotData(r.data, r.id, farmId),
      ...r.data,
    })) as CobroAbono[];

    const preciosRows = await fetchServerQuery(
      'precios',
      collection(firestoreDb, 'farms', farmId, 'precios')
    );
    const cliMap = new Map(mappedClientes.map((c) => [c.id, c]));
    for (const r of preciosRows) {
      const tp = r.data.tipoPrecio;
      if (tp === 'general') {
        mappedPrecios.push({
          ...baseFromSnapshotData(r.data, r.id, farmId),
          ...r.data,
        } as PrecioCalidadHuevo);
      } else if (tp === 'cliente_especial' && r.data.clienteId) {
        const cli = cliMap.get(String(r.data.clienteId));
        if (cli) {
          cli.preciosEspeciales = r.data.preciosEspeciales;
        }
      } else if (tp === 'parametros_costos') {
        nextSettings.costosParametros = {
          valorResidualPct: Number(
            r.data.valorResidualPct ?? DEFAULT_COSTOS_PARAMETROS.valorResidualPct
          ),
          semanasAmortizacion: Number(
            r.data.semanasAmortizacion ?? DEFAULT_COSTOS_PARAMETROS.semanasAmortizacion
          ),
          precioBandejaCOP: Number(
            r.data.precioBandejaCostosCOP ?? DEFAULT_COSTOS_PARAMETROS.precioBandejaCOP
          ),
          precioKgAlimentoDefectoCOP: Number(
            r.data.precioKgAlimentoDefectoCOP ?? DEFAULT_COSTOS_PARAMETROS.precioKgAlimentoDefectoCOP
          ),
        };
        if (r.data.metodoCosteoHuevo) {
          nextSettings.metodoCosteoHuevo = r.data.metodoCosteoHuevo;
        }
      }
    }

    report('Descargando gastos y costos…');
    const gastosRows = await fetchServerQuery(
      'gastos',
      collection(firestoreDb, 'farms', farmId, 'gastos')
    );
    const existingGastos = await db.gastosGenerales.toArray();
    const fotoById = new Map(existingGastos.map((g) => [g.id, g.fotoComprobanteDataUrl]));
    const movConcMap = new Map(mappedMovConc.map((m) => [m.id, m]));
    for (const r of gastosRows) {
      const base = baseFromSnapshotData(r.data, r.id, farmId);
      const t = r.data.tipoGastoDoc;
      if (t === 'general') {
        mappedGastosGen.push({
          ...r.data,
          ...base,
          fotoComprobanteDataUrl: fotoById.get(r.id) ?? null,
        } as GastoGeneral);
      } else if (t === 'recurrente') {
        mappedGastosRec.push({ ...r.data, ...base } as GastoRecurrente);
      } else if (t === 'costo_levante') {
        mappedCostosLev.push({ ...r.data, ...base } as CostoLevanteSemana);
      } else if (t === 'costo_produccion') {
        mappedCostosProd.push({ ...r.data, ...base } as CostoProduccionSemana);
      } else if (t === 'venta_semanal') {
        mappedVentasSem.push({ ...r.data, ...base } as VentaSemanal);
      } else if (t === 'concentrado_valor' && r.data.movimientoId) {
        const mv = movConcMap.get(String(r.data.movimientoId));
        if (mv) {
          movConcMap.set(mv.id, {
            ...mv,
            precioPorBultoCOP: Number(r.data.precioPorBultoCOP) || mv.precioPorBultoCOP,
            totalCOP: Number(r.data.totalCOP) || mv.totalCOP,
            valorVentaCOP: Number(r.data.valorVentaCOP) || mv.valorVentaCOP,
            formaPago: r.data.formaPago || mv.formaPago,
          });
        }
      } else if (t === 'categorias_config') {
        nextSettings = {
          ...nextSettings,
          categoriasGastoConfig: r.data.categoriasGastoConfig ?? nextSettings.categoriasGastoConfig,
          sugerenciasGastoOtro: r.data.sugerenciasGastoOtro ?? nextSettings.sugerenciasGastoOtro,
        };
      }
    }
    for (let i = 0; i < mappedMovConc.length; i++) {
      const updated = movConcMap.get(mappedMovConc[i].id);
      if (updated) mappedMovConc[i] = updated;
    }

    report('Descargando bitácora de auditoría…');
    const bitRows = await fetchServerQuery(
      'bitacora_borrados',
      collection(firestoreDb, 'farms', farmId, 'bitacora_borrados')
    );
    mappedBitacora = bitRows.map((r) => ({
      id: String(r.data.id || r.id),
      granjaId: String(r.data.granjaId || farmId),
      creadoEn: deserializeTimestampField(r.data.creadoEn),
      autor: String(r.data.autor || 'Administrador'),
      autorEmail: String(r.data.autorEmail || ''),
      scope: (r.data.scope || 'registro_unico') as DeletionScope,
      resumen: String(r.data.resumen || r.data.descripcion || ''),
      cantidadRegistros: Number(r.data.cantidadRegistros ?? r.data.totalRegistros ?? 0),
    }));
  }

  // 10b. Historial de cambios (últimos 90 días)
  report('Descargando historial de cambios…');
  const mapDownloadedHistorial = (
    rows: { id: string; data: DocumentData }[],
    forcedMoneyFlag: boolean
  ): HistorialCambio[] =>
    rows
      .map((r) => {
        const d = r.data;
        return {
          ...baseFromSnapshotData(d, r.id, farmId),
          eliminadoEn: null,
          fecha: String(d.fecha || ''),
          hora: String(d.hora || '12:00'),
          fechaHoraISO: String(d.fechaHoraISO || d.creadoEn || ''),
          autorNombre: String(d.autorNombre || d.autor || 'Usuario'),
          autorRol: (d.autorRol === 'Administrador' ? 'Administrador' : 'Operario') as RolUsuario,
          autorUid: String(d.autorUid || ''),
          accion: (d.accion || 'creo') as HistorialCambioAccion,
          tipoDato: (d.tipoDato || 'recogida') as HistorialCambioTipoDato,
          registroTabla: String(d.registroTabla || 'recogidasHuevo') as SyncTableName,
          registroId: String(d.registroId || r.id),
          loteId: d.loteId ? String(d.loteId) : null,
          loteNombre: d.loteNombre ? String(d.loteNombre) : null,
          resumenCorto: String(d.resumenCorto || ''),
          detalleCompleto: String(d.detalleCompleto || ''),
          valorAnterior: d.valorAnterior ? String(d.valorAnterior) : null,
          valorNuevo: d.valorNuevo ? String(d.valorNuevo) : null,
          contieneDinero: forcedMoneyFlag,
        };
      })
      .filter((e) => e.fecha >= cutoff90);

  let mappedHistorial: HistorialCambio[] = [];
  if (isAdmin) {
    const [histPubRows, histAdmRows] = await Promise.all([
      fetchServerQuery(
        'historial_cambios',
        query(collection(firestoreDb, 'farms', farmId, 'historial_cambios'), where('fecha', '>=', cutoff90))
      ),
      fetchServerQuery(
        'historial_cambios_admin',
        query(collection(firestoreDb, 'farms', farmId, 'historial_cambios_admin'), where('fecha', '>=', cutoff90))
      ),
    ]);
    mappedHistorial = [
      ...mapDownloadedHistorial(histPubRows, false),
      ...mapDownloadedHistorial(histAdmRows, true),
    ];
  } else if (currentUid) {
    const histOpRows = await fetchServerQuery(
      'historial_cambios',
      query(
        collection(firestoreDb, 'farms', farmId, 'historial_cambios'),
        where('autorUid', '==', currentUid),
        where('contieneDinero', '==', false)
      )
    );
    mappedHistorial = mapDownloadedHistorial(histOpRows, false);
  }

  // Guardar en Dexie SOLO después de completar las descargas del servidor
  report('Guardando datos en el teléfono…');

  // Registrar todos los IDs confirmados actualmente en la nube para que la limpieza posterior solo borre lo confirmado
  await Promise.all([
    recordConfirmedCloudIds(farmId, 'lotes', mappedLotes.map((x) => x.id)),
    recordConfirmedCloudIds(farmId, 'recogidasHuevo', mappedRecogidas.map((x) => x.id)),
    recordConfirmedCloudIds(farmId, 'clasificacionesHuevo', mappedClasif.map((x) => x.id)),
    recordConfirmedCloudIds(farmId, 'otrasSalidasHuevo', mappedOtras.map((x) => x.id)),
    recordConfirmedCloudIds(farmId, 'ajustesBodega', mappedAjustes.map((x) => x.id)),
    recordConfirmedCloudIds(farmId, 'salidasHuevo', mappedLegacy.map((x) => x.id)),
    recordConfirmedCloudIds(farmId, 'ventasHuevo', mappedVentas.map((x) => x.id)),
  ]);

  if (replaceLocal) {
    // NUNCA perder ni sobrescribir registros que están pendientes en syncOutbox por subir
    const pendingOutbox = await db.syncOutbox.toArray();
    const pendingByTable = new Map<string, Set<string>>();
    const pendingGuiasAll = pendingOutbox.some((o) => o.tableName === 'guiasGeneticas');
    for (const o of pendingOutbox) {
      if (o.granjaId && o.granjaId !== farmId) continue;
      const set = pendingByTable.get(o.tableName) ?? new Set<string>();
      set.add(o.docId);
      pendingByTable.set(o.tableName, set);
    }

    const filterUnpending = <T extends { id: string }>(tableName: string, arr: T[]): T[] => {
      const pending = pendingByTable.get(tableName);
      if (!pending || pending.size === 0) return arr;
      return arr.filter((r) => !pending.has(r.id));
    };

    const deleteNonPendingIds = async (tbl: { toArray: () => Promise<Array<{ id: string }>>; bulkDelete: (ids: string[]) => Promise<void>; clear: () => Promise<void> }, tableName: string) => {
      const pending = pendingByTable.get(tableName);
      if (!pending || pending.size === 0) {
        await tbl.clear();
        return;
      }
      const rows = await tbl.toArray();
      const delIds = rows.filter((r) => !pending.has(r.id)).map((r) => r.id);
      if (delIds.length > 0) await tbl.bulkDelete(delIds);
    };

    await purgeLocalOperationalTables(farmId, { preservePendingOutbox: true });
    await Promise.all([
      deleteNonPendingIds(db.productosConcentrado, 'productosConcentrado'),
      ...(pendingGuiasAll ? [] : [db.guiasGeneticas.clear()]),
      db.farmMembers.clear(),
      deleteNonPendingIds(db.historialCambios, 'historialCambios'),
      ...(isAdmin
        ? [
            deleteNonPendingIds(db.preciosCalidad, 'preciosCalidad'),
            db.bitacoraBorrados.clear(),
          ]
        : []),
    ]);

    if (mappedMembers.length > 0) await db.farmMembers.bulkPut(mappedMembers);
    const putSafe = async <T extends { id: string }>(
      tableName: SyncTableName,
      tbl: { bulkPut: (items: T[]) => Promise<unknown> },
      items: T[]
    ) => {
      const safe = filterUnpending(tableName, items);
      if (safe.length > 0) await tbl.bulkPut(safe);
    };

    await putSafe('lotes', db.lotes, mappedLotes);
    await putSafe('recogidasHuevo', db.recogidasHuevo, mappedRecogidas);
    await putSafe('registrosAlimentoDia', db.registrosAlimentoDia, mappedAlimento);
    await putSafe('registrosLevante', db.registrosLevante, mappedLev);
    await putSafe('registrosProduccion', db.registrosProduccion, mappedProd);
    await putSafe('manejosSanitarios', db.manejosSanitarios, mappedManejos);
    await putSafe('movimientosInventario', db.movimientosInventario, mappedInv);
    await putSafe('clasificacionesHuevo', db.clasificacionesHuevo, mappedClasif);
    await putSafe('otrasSalidasHuevo', db.otrasSalidasHuevo, mappedOtras);
    await putSafe('ajustesBodega', db.ajustesBodega, mappedAjustes);
    await putSafe('pedidosHuevo', db.pedidosHuevo, mappedPedidos);
    await putSafe('salidasHuevo', db.salidasHuevo, mappedLegacy);
    await putSafe('productosConcentrado', db.productosConcentrado, mappedProdConc);
    await putSafe('movimientosConcentrado', db.movimientosConcentrado, mappedMovConc);
    await putSafe('cierresDia', db.cierresDia, mappedCierresDia);
    await putSafe('cierresRecogida', db.cierresRecogida, mappedCierresRec);
    await putSafe('clientesHuevo', db.clientesHuevo, mappedClientes);
    await putSafe('alertasProductivas', db.alertasProductivas, mappedAlertas);
    await putSafe('resumenesSemana', db.resumenesSemana, mappedResumenes);
    if (!pendingGuiasAll && mappedGuias.length > 0) {
      await db.guiasGeneticas.bulkPut(mappedGuias);
    }
    await putSafe('ventasHuevo', db.ventasHuevo, mappedVentas);

    if (isAdmin) {
      await putSafe('cobrosAbono', db.cobrosAbono, mappedAbonos);
      await putSafe('preciosCalidad', db.preciosCalidad, mappedPrecios);
      await putSafe('gastosGenerales', db.gastosGenerales, mappedGastosGen);
      await putSafe('gastosRecurrentes', db.gastosRecurrentes, mappedGastosRec);
      await putSafe('costosLevante', db.costosLevante, mappedCostosLev);
      await putSafe('costosProduccion', db.costosProduccion, mappedCostosProd);
      await putSafe('ventasSemanales', db.ventasSemanales, mappedVentasSem);
      if (mappedBitacora.length > 0) await db.bitacoraBorrados.bulkPut(mappedBitacora);
    }
    await putSafe('historialCambios', db.historialCambios, mappedHistorial);
  } else {
    if (mappedMembers.length > 0) await db.farmMembers.bulkPut(mappedMembers);
    await Promise.all([
      mergeIncomingIntoDexie('lotes', mappedLotes, nextSettings, false),
      mergeIncomingIntoDexie('recogidasHuevo', mappedRecogidas, nextSettings, false),
      mergeIncomingIntoDexie('registrosAlimentoDia', mappedAlimento, nextSettings, false),
      mergeIncomingIntoDexie('registrosLevante', mappedLev, nextSettings, false),
      mergeIncomingIntoDexie('registrosProduccion', mappedProd, nextSettings, false),
      mergeIncomingIntoDexie('manejosSanitarios', mappedManejos, nextSettings, false),
      mergeIncomingIntoDexie('movimientosInventario', mappedInv, nextSettings, false),
      mergeIncomingIntoDexie('clasificacionesHuevo', mappedClasif, nextSettings, false),
      mergeIncomingIntoDexie('otrasSalidasHuevo', mappedOtras, nextSettings, false),
      mergeIncomingIntoDexie('ajustesBodega', mappedAjustes, nextSettings, false),
      mergeIncomingIntoDexie('pedidosHuevo', mappedPedidos, nextSettings, false),
      mergeIncomingIntoDexie('salidasHuevo', mappedLegacy, nextSettings, false),
      mergeIncomingIntoDexie('productosConcentrado', mappedProdConc, nextSettings, false),
      mergeIncomingIntoDexie('movimientosConcentrado', mappedMovConc, nextSettings, false),
      mergeIncomingIntoDexie('cierresDia', mappedCierresDia, nextSettings, false),
      mergeIncomingIntoDexie('cierresRecogida', mappedCierresRec, nextSettings, false),
      mergeIncomingIntoDexie('clientesHuevo', mappedClientes, nextSettings, false),
      mergeIncomingIntoDexie('alertasProductivas', mappedAlertas, nextSettings, false),
      mergeIncomingIntoDexie('guiasGeneticas', mappedGuias, nextSettings, false),
      mergeIncomingIntoDexie('ventasHuevo', mappedVentas, nextSettings, false),
    ]);
    await Promise.all([
      reconcileFullWarehouseDeletesInDexie('lotes', farmId, mappedLotes, false),
      reconcileFullWarehouseDeletesInDexie('recogidasHuevo', farmId, mappedRecogidas, false),
      reconcileFullWarehouseDeletesInDexie('clasificacionesHuevo', farmId, mappedClasif, false),
      reconcileFullWarehouseDeletesInDexie('otrasSalidasHuevo', farmId, mappedOtras, false),
      reconcileFullWarehouseDeletesInDexie('ajustesBodega', farmId, mappedAjustes, false),
      reconcileFullWarehouseDeletesInDexie('salidasHuevo', farmId, mappedLegacy, false),
      reconcileFullWarehouseDeletesInDexie('ventasHuevo', farmId, mappedVentas, false),
    ]);
    if (mappedResumenes.length > 0) {
      await db.resumenesSemana.bulkPut(mappedResumenes);
    }
    if (mappedHistorial.length > 0) {
      await db.historialCambios.bulkPut(mappedHistorial);
    }
    if (isAdmin) {
      await Promise.all([
        mergeIncomingIntoDexie('cobrosAbono', mappedAbonos, nextSettings, false),
        mergeIncomingIntoDexie('preciosCalidad', mappedPrecios, nextSettings, false),
        mergeIncomingIntoDexie('gastosGenerales', mappedGastosGen, nextSettings, false),
        mergeIncomingIntoDexie('gastosRecurrentes', mappedGastosRec, nextSettings, false),
        mergeIncomingIntoDexie('costosLevante', mappedCostosLev, nextSettings, false),
        mergeIncomingIntoDexie('costosProduccion', mappedCostosProd, nextSettings, false),
        mergeIncomingIntoDexie('ventasSemanales', mappedVentasSem, nextSettings, false),
      ]);
      if (mappedBitacora.length > 0) {
        await db.bitacoraBorrados.bulkPut(mappedBitacora);
      }
    }
  }

  const activeLotes = mappedLotes.filter((l) => !l.eliminadoEn);
  if (
    activeLotes.length > 0 &&
    (!nextSettings.activeLoteId || !activeLotes.some((l) => l.id === nextSettings.activeLoteId))
  ) {
    nextSettings = { ...nextSettings, activeLoteId: activeLotes[0].id };
  }
  if (fullHistory) {
    nextSettings = { ...nextSettings, cloudHistoryLoaded: true };
  }
  await saveSettings(nextSettings);
  recordLastSuccessfulSync();
  if (fullHistory) {
    recordLastFullDownloadAt();
  }
  await notifySyncStatus(false);

  onProgress?.({
    stepIndex: totalSteps,
    totalSteps,
    label: 'Descarga completada',
    pct: 100,
  });

  return {
    totalDocs,
    lotesCount: activeLotes.length,
    nextSettings,
  };
}

// --- Carga bajo demanda del historial completo ("Ver historial completo") ---

export async function loadFullFarmHistoryFromCloud(
  farmId: string,
  rol: RolUsuario,
  settings: AppSettings
): Promise<number> {
  const res = await downloadFarmDataFromServer({
    farmId,
    rol,
    settings,
    replaceLocal: false,
    fullHistory: true,
  });
  return res.totalDocs;
}

/**
 * Lee directamente del servidor (solo lectura, sin sobrescribir la nube ni la copia local)
 * las colecciones que componen el saldo de bodega de huevo y compara calidad por calidad
 * contra la copia local del teléfono.
 */
export async function verifyBodegaSaldoWithServer(
  farmId: string,
  opts?: { diasAlertaVejezHuevo?: number; timeoutMs?: number }
): Promise<BodegaVerificationReport> {
  if (!farmId) {
    throw new Error('No hay una granja conectada para verificar el saldo.');
  }
  if (!firebaseAuth.currentUser) {
    throw new Error('Inicia sesión para consultar el servidor.');
  }
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    throw new Error('Sin conexión a internet. Conéctate para verificar el saldo contra el servidor.');
  }

  const timeoutMs = opts?.timeoutMs ?? SERVER_RESPONSE_TIMEOUT_MS;

  const fetchFull = async (subName: string) => {
    try {
      const snap = await withServerTimeout(
        getDocsFromServer(collection(firestoreDb, 'farms', farmId, subName)),
        timeoutMs,
        `farms/${farmId}/${subName}`
      );
      await trackCloudUsage({ reads: Math.max(1, snap.size) }).catch(() => undefined);
      return snap.docs.map((d) => ({ id: d.id, data: d.data() as DocumentData }));
    } catch (err) {
      recordLastCloudError(err, OperationType.LIST, `farms/${farmId}/${subName}`);
      throw err;
    }
  };

  const [
    lotesRows,
    recogidasRows,
    movHuevoRows,
    ventasRows,
    localLotesAll,
    localRecogidasAll,
    localClasifAll,
    localOtrasAll,
    localAjustesAll,
    localLegacyAll,
    localVentasAll,
    pendingUploadCount,
  ] = await Promise.all([
    fetchFull('lotes'),
    fetchFull('recogidas'),
    fetchFull('movimientos_huevo'),
    fetchFull('ventas'),
    db.lotes.toArray(),
    db.recogidasHuevo.toArray(),
    db.clasificacionesHuevo.toArray(),
    db.otrasSalidasHuevo.toArray(),
    db.ajustesBodega.toArray(),
    db.salidasHuevo.toArray(),
    db.ventasHuevo.toArray(),
    db.syncOutbox.count(),
  ]);

  const serverLotes = lotesRows.map((r) => ({
    ...baseFromSnapshotData(r.data, r.id, farmId),
    ...r.data,
  })) as Lote[];

  const serverRecogidas = recogidasRows.map((r) => ({
    ...baseFromSnapshotData(r.data, r.id, farmId),
    ...r.data,
  })) as RecogidaHuevo[];

  const serverClasif: ClasificacionHuevoDiaria[] = [];
  const serverOtras: OtraSalidaHuevo[] = [];
  const serverAjustes: AjusteBodegaHuevo[] = [];
  const serverLegacy: SalidaHuevo[] = [];
  for (const r of movHuevoRows) {
    const base = baseFromSnapshotData(r.data, r.id, farmId);
    const tm = r.data.tipoMovimiento;
    if (tm === 'clasificacion') serverClasif.push({ ...r.data, ...base } as ClasificacionHuevoDiaria);
    else if (tm === 'otra_salida') serverOtras.push({ ...r.data, ...base } as OtraSalidaHuevo);
    else if (tm === 'ajuste') serverAjustes.push({ ...r.data, ...base } as AjusteBodegaHuevo);
    else if (tm === 'legacy_salida')
      serverLegacy.push({ precioTotal: 0, ...r.data, ...base } as SalidaHuevo);
  }

  const serverVentas: VentaHuevo[] = ventasRows.map((r) => {
    const d = r.data;
    const rawItems = (Array.isArray(d.items) ? d.items : []) as Partial<VentaHuevoDetalle>[];
    const items: VentaHuevoDetalle[] = rawItems.map((it) => ({
      calidad: it.calidad!,
      cantidad: Number(it.cantidad) || 0,
      unidad: it.unidad || 'bandejas_30',
      cantidadHuevos: Number(it.cantidadHuevos) || 0,
      precioPorUnidadCOP: 0,
      subtotalCOP: 0,
    }));
    return {
      ...baseFromSnapshotData(d, r.id, farmId),
      loteId: d.loteId ? String(d.loteId) : undefined,
      fecha: String(d.fecha),
      clienteId: String(d.clienteId || ''),
      clienteNombre: String(d.clienteNombre || ''),
      numeroFactura: String(d.numeroFactura || ''),
      serieDispositivo: String(d.serieDispositivo ?? ''),
      numeroPendiente: Boolean(d.numeroPendiente),
      items,
      totalHuevos: Number(d.totalHuevos) || 0,
      subtotalVentaCOP: 0,
      descuentoCOP: 0,
      totalCobrarCOP: 0,
      formaPago: 'efectivo',
      valorPagadoInicialCOP: 0,
      estado: d.estado,
      valorPendiente: Boolean(d.valorPendiente),
      notas: String(d.notas ?? ''),
      asignacionesLote: d.asignacionesLote ?? [],
    };
  });

  const matchFarm = <T extends { granjaId?: string }>(arr: T[]) =>
    arr.filter((item) => !item.granjaId || item.granjaId === farmId);

  return compareLocalAndServerBodega({
    local: {
      lotes: matchFarm(localLotesAll),
      recogidas: matchFarm(localRecogidasAll),
      clasificaciones: matchFarm(localClasifAll),
      otrasSalidas: matchFarm(localOtrasAll),
      ajustes: matchFarm(localAjustesAll),
      legacySalidas: matchFarm(localLegacyAll),
      ventas: matchFarm(localVentasAll),
    },
    server: {
      lotes: serverLotes,
      recogidas: serverRecogidas,
      clasificaciones: serverClasif,
      otrasSalidas: serverOtras,
      ajustes: serverAjustes,
      legacySalidas: serverLegacy,
      ventas: serverVentas,
    },
    pendingUploadCount,
    fechaReferencia: todayISO(),
    diasAlertaVejezHuevo: opts?.diasAlertaVejezHuevo ?? 7,
  });
}

// --- Migración asistida de datos locales hacia la nube (Parte D.1) ---

export async function migrateAllLocalDataToCloud(params: {
  settings: AppSettings;
  rol: RolUsuario;
  onProgress?: (state: CloudMigrationState) => void;
}): Promise<CloudMigrationState> {
  const { settings, rol, onProgress } = params;
  const user = firebaseAuth.currentUser;
  if (!user) throw new Error('Inicia sesión con Google antes de subir los datos.');
  if (rol !== 'Administrador') {
    throw new Error('Solo el Administrador puede subir todos los datos de la granja a la nube.');
  }

  const autorNombre = settings.cachedAuthName || user.displayName || 'Administrador';
  const prevState = await getSavedMigrationState();
  const alreadyUploaded = new Set<string>(prevState.uploadedKeys ?? []);

  // Recolectar paridad previa
  const [lotes, recogidas, prod, lev, movConc, ventas] = await Promise.all([
    db.lotes.toArray(),
    db.recogidasHuevo.toArray(),
    db.registrosProduccion.toArray(),
    db.registrosLevante.toArray(),
    db.movimientosConcentrado.toArray(),
    db.ventasHuevo.toArray(),
  ]);
  const parity: CloudMigrationParity = computeMigrationParitySnapshot({
    lotes,
    recogidas,
    registrosProduccion: prod,
    registrosLevante: lev,
    movimientosConcentrado: movConc,
    ventas,
  });

  // Construir todos los documentos objetivo
  const targets: { key: string; target: FirestoreWriteTarget }[] = [];

  for (const t of buildFirestoreTargetsForRecord({
    tableName: 'config',
    rawRecord: {},
    settings,
    rol,
    autorUid: user.uid,
    autorNombre,
  })) {
    targets.push({ key: t.path, target: t });
  }

  for (const tableName of SYNC_TABLES) {
    if (tableName === 'guiasGeneticas') continue;
    const rows = (await db.table(tableName).toArray()) as (SyncMeta & Record<string, unknown>)[];
    for (const row of rows) {
      const built = buildFirestoreTargetsForRecord({
        tableName,
        rawRecord: row,
        settings,
        rol,
        autorUid: user.uid,
        autorNombre,
      });
      for (const b of built) {
        if (!alreadyUploaded.has(b.path)) {
          targets.push({ key: b.path, target: b });
        }
      }
    }
  }

  // Guías agrupadas por línea genética
  const allGuias = await db.guiasGeneticas.toArray();
  const guiasByLinea = new Map<string, GuiaGeneticaCustom[]>();
  for (const g of allGuias) {
    const list = guiasByLinea.get(g.lineaGenetica) ?? [];
    list.push(g);
    guiasByLinea.set(g.lineaGenetica, list);
  }
  for (const [linea, rows] of guiasByLinea.entries()) {
    const docId = slugifyLine(linea);
    const path = `guias/${docId}`;
    if (!alreadyUploaded.has(path)) {
      targets.push({
        key: path,
        target: {
          path,
          data: stripUndefined({
            ...buildSyncBase(rows[0] ?? {}, docId, settings.granjaId, settings.dispositivoId, autorNombre, user.uid),
            lineaGenetica: nonEmptyStr(linea, 80, 'Isa Brown'),
            levante: rows.filter((r) => !r.eliminadoEn && r.etapa === 'levante'),
            produccion: rows.filter((r) => !r.eliminadoEn && r.etapa === 'produccion'),
          }),
        },
      });
    }
  }

  const usage = await getCloudUsageStats();
  const plan = planMigrationBatches(
    targets.length,
    usage.writesToday,
    MIGRATION_DAILY_WRITE_CAP,
    MIGRATION_BATCH_SIZE
  );
  const todayTargets = targets.slice(0, plan.allowedTodayDocs);
  const batches = chunkIntoBatches(todayTargets, MIGRATION_BATCH_SIZE);
  const totalDocsAll = alreadyUploaded.size + targets.length;

  const state: CloudMigrationState = {
    inProgress: true,
    completedAt: null,
    pausedForQuotaUntilDate: null,
    totalDocs: totalDocsAll,
    uploadedDocs: alreadyUploaded.size,
    batchesDone: 0,
    totalBatches: Math.ceil(targets.length / MIGRATION_BATCH_SIZE),
    uploadedKeys: Array.from(alreadyUploaded),
    lastError: null,
    parity,
  };
  await saveMigrationState(state);
  onProgress?.(state);

  for (let i = 0; i < batches.length; i++) {
    const chunk = batches[i];
    const batch = writeBatch(firestoreDb);
    for (const entry of chunk) {
      const segs = entry.target.path.split('/');
      batch.set(doc(firestoreDb, 'farms', settings.granjaId, ...segs), entry.target.data);
    }
    try {
      await batch.commit();
      await trackCloudUsage({ writes: chunk.length });
      for (const c of chunk) alreadyUploaded.add(c.key);
      state.uploadedDocs = alreadyUploaded.size;
      state.batchesDone = i + 1;
      state.uploadedKeys = Array.from(alreadyUploaded);
      await saveMigrationState(state);
      onProgress?.({ ...state });
    } catch (err) {
      if (isQuotaExceededError(err)) {
        await trackCloudUsage({ quotaExceeded: true });
        state.inProgress = false;
        state.pausedForQuotaUntilDate = todayISO();
        state.lastError =
          'Se alcanzó el límite diario gratuito. Mañana puedes continuar exactamente donde quedó.';
        await saveMigrationState(state);
        onProgress?.({ ...state });
        return state;
      }
      if (isPermissionDeniedError(err)) {
        const failedDetails: string[] = [];
        let quotaAborted = false;
        for (const entry of chunk) {
          const singleRes = await uploadSingleTargetIndividually({
            entry: {
              outboxId: entry.key,
              tableName: 'config',
              docId: entry.target.path.split('/')[1] || entry.key,
              target: entry.target,
            },
            farmId: settings.granjaId,
            autorUid: user.uid,
            rol,
            repairLegacy: true,
            checkExistingOnServer: true,
          });
          if (singleRes.outcome === 'abort_quota') {
            quotaAborted = true;
            break;
          }
          if (singleRes.outcome === 'abort_offline') {
            state.inProgress = false;
            state.lastError = singleRes.reason;
            await saveMigrationState(state);
            onProgress?.({ ...state });
            return state;
          }
          if (singleRes.outcome === 'uploaded' || singleRes.outcome === 'skipped_already_synced') {
            alreadyUploaded.add(entry.key);
          } else {
            failedDetails.push(`${entry.target.path}: ${singleRes.reason}`);
          }
        }
        state.uploadedDocs = alreadyUploaded.size;
        state.batchesDone = i + 1;
        state.uploadedKeys = Array.from(alreadyUploaded);
        if (quotaAborted) {
          state.inProgress = false;
          state.pausedForQuotaUntilDate = todayISO();
          state.lastError =
            'Se alcanzó el límite diario gratuito. Mañana puedes continuar exactamente donde quedó.';
          await saveMigrationState(state);
          onProgress?.({ ...state });
          return state;
        }
        if (failedDetails.length > 0) {
          state.lastError = `Rechazados (${failedDetails.length}): ${failedDetails.slice(0, 3).join(' | ')}`;
        }
        await saveMigrationState(state);
        onProgress?.({ ...state });
        continue;
      }
      state.inProgress = false;
      state.lastError = err instanceof Error ? err.message : 'Error subiendo datos a la nube.';
      await saveMigrationState(state);
      onProgress?.({ ...state });
      return state;
    }
  }

  state.inProgress = false;
  if (plan.pausedByDailyCap) {
    state.pausedForQuotaUntilDate = todayISO();
    state.lastError = `Subidos ${state.uploadedDocs} de ${state.totalDocs}. Restan ${plan.remainingForTomorrowDocs} para continuar mañana sin superar el plan gratuito.`;
  } else {
    state.completedAt = new Date().toISOString();
    state.pausedForQuotaUntilDate = null;
    state.lastError = null;
  }
  await saveMigrationState(state);
  onProgress?.({ ...state });
  return state;
}

// --- Herramientas de borrado en nube, re-autenticación, bitácora y anti-zombi (Parte B) ---

export async function reauthenticateCurrentGoogleUser(): Promise<void> {
  const user = firebaseAuth.currentUser;
  if (!user) {
    throw new Error('Debes iniciar sesión con Google antes de confirmar esta acción.');
  }
  await reauthenticateWithPopup(user, googleProvider);
}

export async function getSavedDeletionCheckpoint(): Promise<CloudDeletionCheckpoint | null> {
  const row = await db.appMeta.get(CLOUD_DELETION_CHECKPOINT_KEY);
  return (row?.value as CloudDeletionCheckpoint | undefined) ?? null;
}

export async function clearSavedDeletionCheckpoint(): Promise<void> {
  await db.appMeta.delete(CLOUD_DELETION_CHECKPOINT_KEY);
}

export function buildCloudDocPathsFromDeletionPlan(
  idsByTable: Partial<Record<SyncTableName, string[]>>,
  rowsSnapshot?: {
    registrosAlimentoDia?: { id: string; loteId: string; fecha: string }[];
  }
): string[] {
  const paths = new Set<string>();
  const alimById = new Map(
    (rowsSnapshot?.registrosAlimentoDia ?? []).map((r) => [r.id, r])
  );

  for (const [tableRaw, ids] of Object.entries(idsByTable)) {
    if (!ids || ids.length === 0) continue;
    const table = tableRaw as SyncTableName;
    for (const rawId of ids) {
      const id = sanitizeId(rawId);
      if (table === 'lotes') {
        paths.add(`lotes/${id}`);
      } else if (table === 'recogidasHuevo') {
        paths.add(`recogidas/${id}`);
      } else if (table === 'registrosAlimentoDia') {
        const rec = alimById.get(rawId);
        const docId = rec
          ? `${sanitizeId(rec.loteId)}_${safeDateStr(rec.fecha)}`
          : id;
        paths.add(`alimento_dia/${docId}`);
      } else if (
        table === 'registrosLevante' ||
        table === 'registrosProduccion' ||
        table === 'manejosSanitarios' ||
        table === 'movimientosInventario'
      ) {
        paths.add(`aves_dia/${id}`);
        paths.add(`gastos/aves-val-${id}`);
      } else if (
        table === 'clasificacionesHuevo' ||
        table === 'otrasSalidasHuevo' ||
        table === 'ajustesBodega' ||
        table === 'pedidosHuevo' ||
        table === 'salidasHuevo'
      ) {
        paths.add(`movimientos_huevo/${id}`);
      } else if (table === 'productosConcentrado') {
        paths.add(`movimientos_concentrado/${id}`);
      } else if (table === 'movimientosConcentrado') {
        paths.add(`movimientos_concentrado/${id}`);
        paths.add(`gastos/conc-val-${id}`);
      } else if (table === 'cierresDia') {
        paths.add(`cierres_dia/${id}`);
        paths.add(`gastos/cierre-val-${id}`);
      } else if (table === 'cierresRecogida') {
        paths.add(`cierres_dia/${id}`);
      } else if (table === 'ventasHuevo') {
        paths.add(`ventas/${id}`);
        paths.add(`ventas_valores/${id}`);
      } else if (table === 'cobrosAbono') {
        paths.add(`abonos/${id}`);
      } else if (table === 'clientesHuevo') {
        paths.add(`clientes/${id}`);
      } else if (
        table === 'gastosGenerales' ||
        table === 'gastosRecurrentes' ||
        table === 'costosLevante' ||
        table === 'costosProduccion' ||
        table === 'ventasSemanales'
      ) {
        paths.add(`gastos/${id}`);
      } else if (table === 'alertasProductivas') {
        paths.add(`alertas/${id}`);
      } else if (table === 'resumenesSemana') {
        paths.add(`resumenes_semana/${id}`);
      }
    }
  }

  return Array.from(paths);
}

export interface CloudDeletionExecutionResult {
  completed: boolean;
  deletedCount: number;
  totalCount: number;
  pausedReason: string | null;
  checkpoint: CloudDeletionCheckpoint | null;
  nextSettings: AppSettings;
  bitacoraEntry: BitacoraBorrado | null;
}

const CLOUD_DELETE_BATCH_SIZE = 400;

export async function executeCloudDeletionPlan(params: {
  farmId: string;
  rol: RolUsuario;
  scope: DeletionScope;
  descripcion: string;
  resumenConteo: Record<string, number>;
  idsByTable: Partial<Record<SyncTableName, string[]>>;
  targetPaths: string[];
  resetConsecutivos?: boolean;
  settings: AppSettings;
  autor: string;
  onProgress?: (done: number, total: number) => void;
}): Promise<CloudDeletionExecutionResult> {
  const {
    farmId,
    rol,
    scope,
    descripcion,
    resumenConteo,
    idsByTable,
    targetPaths,
    resetConsecutivos = false,
    settings,
    autor,
    onProgress,
  } = params;

  assertAdminDeletionPermission(rol);

  const uniquePaths = Array.from(new Set(targetPaths));
  const totalCount = uniquePaths.length;
  const user = firebaseAuth.currentUser;
  const nowIso = new Date().toISOString();

  localCleanupInFlight = true;
  if (debounceTimer) {
    clearTimeout(debounceTimer);
    debounceTimer = null;
  }

  try {
    // 1. Limpiar cola de sincronización local para estos documentos y borrar localmente primero
    const outboxIdsToClear: string[] = [];
    for (const [table, ids] of Object.entries(idsByTable)) {
      for (const id of ids ?? []) {
        outboxIdsToClear.push(`${table}::${id}`);
      }
    }
    if (outboxIdsToClear.length > 0) {
      await db.syncOutbox.bulkDelete(outboxIdsToClear);
    }
    await clearLocalDeletionIds(idsByTable, farmId);

    // 2. Guardar checkpoint resumible antes de borrar en Firestore
    let remaining = [...uniquePaths];
    let deletedCount = 0;
    const checkpoint: CloudDeletionCheckpoint = {
      id: generateUUID(),
      granjaId: farmId,
      scope,
      resumen: descripcion,
      resumenConteo,
      startedAt: nowIso,
      updatedAt: nowIso,
      totalDocs: totalCount,
      deletedDocs: 0,
      remainingPaths: remaining,
      resetConsecutivos,
      pausedForDailyQuota: false,
      pausedUntilDate: null,
      pausedReason: null,
    };
    await db.appMeta.put({ key: CLOUD_DELETION_CHECKPOINT_KEY, value: checkpoint });
    onProgress?.(0, totalCount);

    const isOnline = typeof navigator === 'undefined' ? true : navigator.onLine;
    if (!user || !isOnline) {
      const reason = !user
        ? 'Inicia sesión con Google para completar el borrado en la nube.'
        : 'Sin conexión a internet. Se guardó el avance para continuar al reconectar.';
      const pausedCk: CloudDeletionCheckpoint = {
        ...checkpoint,
        pausedReason: reason,
        updatedAt: new Date().toISOString(),
      };
      await db.appMeta.put({ key: CLOUD_DELETION_CHECKPOINT_KEY, value: pausedCk });
      return {
        completed: false,
        deletedCount: 0,
        totalCount,
        pausedReason: reason,
        checkpoint: pausedCk,
        nextSettings: settings,
        bitacoraEntry: null,
      };
    }

    // 3. Borrar físicamente en lotes de máximo 400 documentos respetando tope diario Spark (20,000)
    const usage = await getCloudUsageStats();
    const remainingDailyQuota = Math.max(0, MIGRATION_DAILY_WRITE_CAP - usage.writesToday);
    if (remainingDailyQuota === 0 && remaining.length > 0) {
      const reason =
        'Límite diario gratuito de la nube alcanzado (20.000 operaciones). Reanuda mañana desde donde quedó.';
      const pausedCk: CloudDeletionCheckpoint = {
        ...checkpoint,
        pausedForDailyQuota: true,
        pausedUntilDate: todayISO(),
        pausedReason: reason,
        updatedAt: new Date().toISOString(),
      };
      await db.appMeta.put({ key: CLOUD_DELETION_CHECKPOINT_KEY, value: pausedCk });
      return {
        completed: false,
        deletedCount: 0,
        totalCount,
        pausedReason: reason,
        checkpoint: pausedCk,
        nextSettings: settings,
        bitacoraEntry: null,
      };
    }

    const allowedToday = Math.min(remaining.length, remainingDailyQuota);
    const pathsToday = remaining.slice(0, allowedToday);
    const chunks = chunkIntoBatches(pathsToday, CLOUD_DELETE_BATCH_SIZE);

    for (const chunk of chunks) {
      const batch = writeBatch(firestoreDb);
      for (const relPath of chunk) {
        const segs = relPath.split('/');
        batch.delete(doc(firestoreDb, 'farms', farmId, ...segs));
      }
      try {
        await batch.commit();
        await trackCloudUsage({ deletes: chunk.length });
        deletedCount += chunk.length;
        remaining = remaining.slice(chunk.length);
        const progressCk: CloudDeletionCheckpoint = {
          ...checkpoint,
          remainingPaths: remaining,
          deletedDocs: deletedCount,
          updatedAt: new Date().toISOString(),
          pausedForDailyQuota: false,
          pausedUntilDate: null,
          pausedReason: null,
        };
        await db.appMeta.put({ key: CLOUD_DELETION_CHECKPOINT_KEY, value: progressCk });
        onProgress?.(deletedCount, totalCount);
      } catch (err) {
        const quotaErr = isQuotaExceededError(err);
        const reason = quotaErr
          ? 'Límite diario gratuito alcanzado. Mañana puedes reanudar exactamente desde donde quedó.'
          : isOfflineFirestoreError(err)
          ? 'Se perdió la conexión durante el borrado. Reanuda cuando vuelva el internet.'
          : err instanceof Error
          ? err.message
          : 'Error borrando registros en la nube.';
        if (quotaErr) {
          await trackCloudUsage({ quotaExceeded: true });
        }
        const pausedCk: CloudDeletionCheckpoint = {
          ...checkpoint,
          remainingPaths: remaining,
          deletedDocs: deletedCount,
          updatedAt: new Date().toISOString(),
          pausedForDailyQuota: quotaErr,
          pausedUntilDate: quotaErr ? todayISO() : null,
          pausedReason: reason,
        };
        await db.appMeta.put({ key: CLOUD_DELETION_CHECKPOINT_KEY, value: pausedCk });
        return {
          completed: false,
          deletedCount,
          totalCount,
          pausedReason: reason,
          checkpoint: pausedCk,
          nextSettings: settings,
          bitacoraEntry: null,
        };
      }
    }

    if (remaining.length > 0) {
      const reason = `Borrados ${deletedCount} de ${totalCount} documentos en la nube. Restan ${remaining.length} para mañana sin superar el plan gratuito.`;
      const pausedCk: CloudDeletionCheckpoint = {
        ...checkpoint,
        remainingPaths: remaining,
        deletedDocs: deletedCount,
        updatedAt: new Date().toISOString(),
        pausedForDailyQuota: true,
        pausedUntilDate: todayISO(),
        pausedReason: reason,
      };
      await db.appMeta.put({ key: CLOUD_DELETION_CHECKPOINT_KEY, value: pausedCk });
      return {
        completed: false,
        deletedCount,
        totalCount,
        pausedReason: reason,
        checkpoint: pausedCk,
        nextSettings: settings,
        bitacoraEntry: null,
      };
    }

    // 4. Finalizar: reiniciar contadores si aplica, incrementar cleanupVersion y registrar en bitacora_borrados
    const nextVersion = Math.max(1, settings.cleanupVersion ?? 1) + 1;
    const finishedIso = new Date().toISOString();
    const hlc = nextHlc(settings.dispositivoId);
    const nextFactConfig = resetConsecutivos
      ? {
          ...DEFAULT_FACTURACION_CONFIG,
          ...(settings.facturacionConfig ?? {}),
          numeroInicial: 1,
        }
      : settings.facturacionConfig;

    const nextSettings: AppSettings = {
      ...settings,
      cleanupVersion: nextVersion,
      lastCleanupAt: finishedIso,
      facturacionConfig: nextFactConfig,
    };

    const totalRegistros = Object.values(resumenConteo).reduce((a, b) => a + b, 0);
    const bitacoraEntry: BitacoraBorrado = {
      id: generateUUID(),
      granjaId: farmId,
      creadoEn: finishedIso,
      autor: nonEmptyStr(autor, 120, 'Administrador'),
      autorEmail: nonEmptyStr(user.email?.trim().toLowerCase() || settings.cachedAuthEmail || 'admin@ecohuevos.local', 160, 'admin@ecohuevos.local'),
      scope,
      resumen: nonEmptyStr(descripcion, 600, 'Limpieza administrativa'),
      cantidadRegistros: totalRegistros,
    };

    const finishBatch = writeBatch(firestoreDb);
    finishBatch.set(
      doc(firestoreDb, 'farms', farmId),
      {
        cleanupVersion: nextVersion,
        lastCleanupAt: finishedIso,
        lastCleanupScope: scope,
        lastCleanupBy: autor,
        actualizadoEn: hlc,
        serverUpdatedAt: serverTimestamp(),
      },
      { merge: true }
    );
    finishBatch.set(doc(firestoreDb, 'farms', farmId, 'bitacora_borrados', bitacoraEntry.id), {
      ...bitacoraEntry,
      autorUid: user.uid,
      serverUpdatedAt: serverTimestamp(),
    });

    let extraWrites = 2;
    if (resetConsecutivos) {
      finishBatch.set(doc(firestoreDb, 'farms', farmId, 'contadores', 'facturas'), {
        ...buildSyncBase({}, 'facturas', farmId, settings.dispositivoId, autor, user.uid),
        siguienteNumero: 1,
      });
      finishBatch.set(doc(firestoreDb, 'farms', farmId, 'contadores', 'recibos'), {
        ...buildSyncBase({}, 'recibos', farmId, settings.dispositivoId, autor, user.uid),
        siguienteNumero: 1,
      });
      finishBatch.set(
        doc(firestoreDb, 'farms', farmId, 'config', 'main'),
        buildConfigFirestorePayload(nextSettings, autor, user.uid)
      );
      extraWrites += 3;
    }

    await finishBatch.commit();
    await trackCloudUsage({ writes: extraWrites });
    await db.bitacoraBorrados.put(bitacoraEntry);
    await saveSettings(nextSettings);
    await clearSavedDeletionCheckpoint();

    return {
      completed: true,
      deletedCount,
      totalCount,
      pausedReason: null,
      checkpoint: null,
      nextSettings,
      bitacoraEntry,
    };
  } finally {
    localCleanupInFlight = false;
    await notifySyncStatus(false);
  }
}

export async function resumePendingCloudDeletion(params: {
  rol: RolUsuario;
  settings: AppSettings;
  autor: string;
  onProgress?: (done: number, total: number) => void;
}): Promise<CloudDeletionExecutionResult | null> {
  const ck = await getSavedDeletionCheckpoint();
  if (!ck || ck.remainingPaths.length === 0) return null;
  return executeCloudDeletionPlan({
    farmId: ck.granjaId,
    rol: params.rol,
    scope: ck.scope,
    descripcion: ck.resumen,
    resumenConteo: ck.resumenConteo,
    idsByTable: {},
    targetPaths: ck.remainingPaths,
    resetConsecutivos: ck.resetConsecutivos,
    settings: params.settings,
    autor: params.autor,
    onProgress: params.onProgress,
  });
}

// --- Detección de conflictos antes de sobrescribir registros existentes ---

export interface CloudConflictCheckResult {
  hasConflict: boolean;
  remoteDoc?: Record<string, unknown>;
  remoteAutor?: string;
  remoteActualizadoEn?: string;
  remoteUpdatedAtLabel?: string;
  changeLines?: ConflictChangeLine[];
}

function getPrimaryFirestoreDocSegment(
  tableName: SyncTableName,
  recordId: string,
  localRecord: Record<string, unknown>
): [string, string] | null {
  switch (tableName) {
    case 'ventasHuevo':
      return ['ventas', recordId];
    case 'clasificacionesHuevo':
    case 'otrasSalidasHuevo':
    case 'ajustesBodega':
      return ['movimientos_huevo', recordId];
    case 'registrosAlimentoDia': {
      const loteId = String(localRecord.loteId || '');
      const fecha = String(localRecord.fecha || '');
      return ['alimento_dia', loteId && fecha ? `${loteId}_${fecha}` : recordId];
    }
    case 'cobrosAbono':
      return ['abonos', recordId];
    case 'cierresDia':
      return ['cierres_dia', recordId];
    case 'movimientosConcentrado':
    case 'productosConcentrado':
      return ['movimientos_concentrado', recordId];
    case 'recogidasHuevo':
      return ['recogidas', recordId];
    default:
      return null;
  }
}

export async function checkCloudRecordConflict(params: {
  farmId: string;
  tableName: SyncTableName;
  recordId: string;
  localRecord: Record<string, unknown>;
  baselineActualizadoEn?: string | null;
  currentUid?: string | null;
  currentAuthorName?: string | null;
  isAdmin: boolean;
}): Promise<CloudConflictCheckResult> {
  const {
    farmId,
    tableName,
    recordId,
    localRecord,
    baselineActualizadoEn,
    currentUid,
    currentAuthorName,
    isAdmin,
  } = params;

  if (!farmId) return { hasConflict: false };

  let candidate: Record<string, unknown> | null = null;

  // 1. Revisar copia local actual (por si el listener en tiempo real actualizó Dexie mientras el formulario estaba abierto)
  try {
    const localRow = (await db.table(tableName).get(recordId)) as
      | Record<string, unknown>
      | undefined;
    if (localRow) {
      candidate = { ...localRow };
    }
  } catch {
    // Continuar con consulta en servidor
  }

  // 2. Consultar directamente al servidor si hay internet
  const isOnline = typeof navigator === 'undefined' ? true : navigator.onLine;
  const seg = getPrimaryFirestoreDocSegment(tableName, recordId, localRecord);

  if (isOnline && seg) {
    try {
      const snap = await withServerTimeout(
        getDocFromServer(doc(firestoreDb, 'farms', farmId, seg[0], seg[1])),
        4500,
        `farms/${farmId}/${seg[0]}/${seg[1]}`
      );
      await trackCloudUsage({ reads: 1 }).catch(() => undefined);
      if (snap.exists()) {
        const d = snap.data() as DocumentData;
        const remoteNormalized: Record<string, unknown> = {
          ...baseFromSnapshotData(d, snap.id, farmId),
          ...d,
        };
        if (
          !candidate ||
          compareHlcValues(
            String(remoteNormalized.actualizadoEn || ''),
            String(candidate.actualizadoEn || '')
          ) >= 0
        ) {
          candidate = remoteNormalized;
        }
      } else if (
        tableName === 'clasificacionesHuevo' &&
        localRecord.loteId &&
        localRecord.fecha
      ) {
        const q = query(
          collection(firestoreDb, 'farms', farmId, 'movimientos_huevo'),
          where('tipoMovimiento', '==', 'clasificacion'),
          where('loteId', '==', String(localRecord.loteId)),
          where('fecha', '==', String(localRecord.fecha))
        );
        const qSnap = await withServerTimeout(
          getDocsFromServer(q),
          4500,
          `farms/${farmId}/movimientos_huevo`
        );
        await trackCloudUsage({ reads: Math.max(1, qSnap.size) }).catch(() => undefined);
        const activeRemote = qSnap.docs
          .map((d) => ({
            ...baseFromSnapshotData(d.data(), d.id, farmId),
            ...d.data(),
          }))
          .find((r) => !r.eliminadoEn);
        if (activeRemote) {
          candidate = activeRemote as Record<string, unknown>;
        }
      } else if (tableName === 'cierresDia' && localRecord.fecha) {
        const q = query(
          collection(firestoreDb, 'farms', farmId, 'cierres_dia'),
          where('fecha', '==', String(localRecord.fecha))
        );
        const qSnap = await withServerTimeout(
          getDocsFromServer(q),
          4500,
          `farms/${farmId}/cierres_dia`
        );
        await trackCloudUsage({ reads: Math.max(1, qSnap.size) }).catch(() => undefined);
        const activeRemote = qSnap.docs
          .map((d) => ({
            ...baseFromSnapshotData(d.data(), d.id, farmId),
            ...d.data(),
          }))
          .find(
            (r) =>
              !r.eliminadoEn &&
              (r as Record<string, unknown>).tipoCierre !== 'recogida_lote'
          );
        if (activeRemote) {
          candidate = activeRemote as Record<string, unknown>;
        }
      }
    } catch {
      // Si falla por red lenta/offline, continuar con la verificación local disponible
    }
  }

  if (!candidate) {
    return { hasConflict: false };
  }

  const candidateHlc = String(candidate.actualizadoEn || '');
  const candidateAutor = String(candidate.editadoPor || candidate.autor || candidate.creadoPor || 'Otra persona');
  const candidateUid = candidate.autorUid ? String(candidate.autorUid) : null;

  const isOtherPerson = isModifiedByAnotherPerson({
    remoteAutor: candidateAutor,
    remoteAutorUid: candidateUid,
    currentAuthorName,
    currentUid,
  });

  if (!isOtherPerson) {
    return { hasConflict: false };
  }

  const hasNewerVersion = baselineActualizadoEn
    ? compareHlcValues(candidateHlc, baselineActualizadoEn) > 0
    : !candidate.eliminadoEn;

  if (!hasNewerVersion) {
    return { hasConflict: false };
  }

  const epoch = parseSyncTimestampMs(candidateHlc || String(candidate.creadoEn || ''));
  const remoteUpdatedAtLabel =
    epoch > 0
      ? new Date(epoch).toLocaleString('es-CO', {
          day: '2-digit',
          month: 'short',
          hour: '2-digit',
          minute: '2-digit',
        })
      : 'Reciente';

  const changeLines = buildConflictChangeLines({
    tableName,
    localRecord,
    remoteRecord: candidate,
    isAdmin,
  });

  return {
    hasConflict: true,
    remoteDoc: candidate,
    remoteAutor: candidateAutor,
    remoteActualizadoEn: candidateHlc,
    remoteUpdatedAtLabel,
    changeLines,
  };
}

export async function adoptCloudRecordLocally(
  tableName: SyncTableName,
  remoteDoc: Record<string, unknown>
): Promise<void> {
  const settings = await loadSettings();
  await mergeIncomingIntoDexie(
    tableName,
    [remoteDoc as unknown as SyncMeta],
    settings,
    false
  );
  const recId = String(remoteDoc.id || '');
  if (recId) {
    await db.syncOutbox.delete(`${tableName}::${recId}`).catch(() => undefined);
    await notifySyncStatus(false);
  }
}

// --- Restauración segura de respaldos JSON / Excel con comparación contra la nube (PROMPT 29) ---

export interface CloudBackupComparisonSnapshot {
  farmId: string;
  fetchedAt: string;
  collections: BackupCollectionsMap;
  currentCloudFacturaNext: number;
  currentCloudReciboNext: number;
  totalCloudDocsRead: number;
}

export interface SyncConsecutivesResult {
  facturasBefore: number;
  facturasAfter: number;
  recibosBefore: number;
  recibosAfter: number;
  updated: boolean;
  error: string | null;
}

export interface RecogidaClassificationRestoreStats {
  totalTargeted: number;
  updatedCount: number;
  alreadyEqualCount: number;
  failedCount: number;
}

export interface BackupRestoreExecutionReport {
  startedAt: string;
  finishedAt: string;
  totalSelected: number;
  uploadedCount: number;
  alreadySyncedCount: number;
  repairedAndMigratedCount: number;
  failedCount: number;
  remainingPendingCount: number;
  abortedByQuotaOrOffline: string | null;
  failures: FailedBackupRecordEntry[];
  consecutivesResult: SyncConsecutivesResult | null;
  bodegaVerification: BodegaVerificationReport | null;
  bodegaExpectedComparison: BodegaExpectedReferenceReport | null;
  bodegaError: string | null;
  carteraReconciliation: CarteraReconciliationReport | null;
  recogidaClassificationStats: RecogidaClassificationRestoreStats | null;
}

/**
 * Descarga en modo SOLO LECTURA todas las colecciones operativas y financieras de la granja
 * desde el servidor para comparar respaldo vs nube sin escribir ni borrar nada.
 */
export async function fetchAllCloudDocsForBackupComparison(params: {
  farmId: string;
  rol: RolUsuario;
  timeoutMs?: number;
  onProgress?: (label: string, pct: number) => void;
}): Promise<CloudBackupComparisonSnapshot> {
  const { farmId, rol, timeoutMs = SERVER_RESPONSE_TIMEOUT_MS, onProgress } = params;
  if (rol !== 'Administrador') {
    throw new Error('Solo el Administrador puede comparar o restaurar respaldos en la nube.');
  }
  if (!farmId) {
    throw new Error('No hay una granja conectada para comparar con la nube.');
  }
  if (!firebaseAuth.currentUser) {
    throw new Error('Inicia sesión con Google antes de comparar el respaldo con la nube.');
  }
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    throw new Error('Sin conexión a internet. Conéctate para comparar con la nube.');
  }

  let totalCloudDocsRead = 0;
  const fetchFull = async (subName: string, label: string, pct: number) => {
    onProgress?.(label, pct);
    try {
      const snap = await withServerTimeout(
        getDocsFromServer(collection(firestoreDb, 'farms', farmId, subName)),
        timeoutMs,
        `farms/${farmId}/${subName}`
      );
      await trackCloudUsage({ reads: Math.max(1, snap.size) }).catch(() => undefined);
      totalCloudDocsRead += snap.size;
      return snap.docs.map((d) => ({ id: d.id, data: d.data() as DocumentData }));
    } catch (err) {
      recordLastCloudError(err, OperationType.LIST, `farms/${farmId}/${subName}`);
      throw err;
    }
  };

  const lotesRows = await fetchFull('lotes', 'Leyendo lotes en la nube…', 8);
  const recogidasRows = await fetchFull('recogidas', 'Leyendo recogidas de huevo…', 15);
  const alimentoRows = await fetchFull('alimento_dia', 'Leyendo registros de alimento…', 22);
  const avesRows = await fetchFull('aves_dia', 'Leyendo registros de aves y manejos…', 30);
  const movHuevoRows = await fetchFull('movimientos_huevo', 'Leyendo movimientos y clasificaciones de huevo…', 40);
  const movConcRows = await fetchFull('movimientos_concentrado', 'Leyendo bodega de concentrado…', 48);
  const cierresRows = await fetchFull('cierres_dia', 'Leyendo cierres diarios…', 55);
  const clientesRows = await fetchFull('clientes', 'Leyendo clientes…', 62);
  const ventasRows = await fetchFull('ventas', 'Leyendo cantidades de ventas…', 70);
  const vvRows = await fetchFull('ventas_valores', 'Leyendo valores de ventas…', 76);
  const abonosRows = await fetchFull('abonos', 'Leyendo abonos y cobros…', 82);
  const preciosRows = await fetchFull('precios', 'Leyendo precios por calidad…', 87);
  const gastosRows = await fetchFull('gastos', 'Leyendo gastos y costos…', 92);
  const alertasRows = await fetchFull('alertas', 'Leyendo alertas productivas…', 95);
  const guiasRows = await fetchFull('guias', 'Leyendo guías genéticas…', 97);

  onProgress?.('Leyendo consecutivos actuales…', 99);
  let currentCloudFacturaNext = 1;
  let currentCloudReciboNext = 1;
  try {
    const [facSnap, recSnap] = await Promise.all([
      withServerTimeout(
        getDocFromServer(doc(firestoreDb, 'farms', farmId, 'contadores', 'facturas')),
        timeoutMs,
        `farms/${farmId}/contadores/facturas`
      ),
      withServerTimeout(
        getDocFromServer(doc(firestoreDb, 'farms', farmId, 'contadores', 'recibos')),
        timeoutMs,
        `farms/${farmId}/contadores/recibos`
      ),
    ]);
    await trackCloudUsage({ reads: 2 }).catch(() => undefined);
    totalCloudDocsRead += 2;
    if (facSnap.exists()) {
      currentCloudFacturaNext = Math.max(1, Number(facSnap.data()?.siguienteNumero) || 1);
    }
    if (recSnap.exists()) {
      currentCloudReciboNext = Math.max(1, Number(recSnap.data()?.siguienteNumero) || 1);
    }
  } catch {
    // Continuar con valores base si no existían contadores aún
  }

  const lotes = lotesRows.map((r) => ({
    ...baseFromSnapshotData(r.data, r.id, farmId),
    ...r.data,
  })) as BackupRecordRaw[];

  const recogidasHuevo = recogidasRows.map((r) => ({
    ...baseFromSnapshotData(r.data, r.id, farmId),
    ...r.data,
  })) as BackupRecordRaw[];

  const registrosAlimentoDia = alimentoRows.map((r) => ({
    ...baseFromSnapshotData(r.data, r.id, farmId),
    ...r.data,
  })) as BackupRecordRaw[];

  const registrosLevante: BackupRecordRaw[] = [];
  const registrosProduccion: BackupRecordRaw[] = [];
  const manejosSanitarios: BackupRecordRaw[] = [];
  const movimientosInventario: BackupRecordRaw[] = [];
  const levById = new Map<string, BackupRecordRaw>();
  const prodById = new Map<string, BackupRecordRaw>();
  const manById = new Map<string, BackupRecordRaw>();
  const invById = new Map<string, BackupRecordRaw>();

  for (const r of avesRows) {
    const base = baseFromSnapshotData(r.data, r.id, farmId);
    const tipo = r.data.tipoRegistro;
    if (tipo === 'levante') {
      const rec = { valorPorBulto: 0, ...r.data, ...base } as BackupRecordRaw;
      registrosLevante.push(rec);
      levById.set(rec.id, rec);
    } else if (tipo === 'produccion') {
      const rec = { valorPorBulto: 0, descartePrecioPromedio: 0, ...r.data, ...base } as BackupRecordRaw;
      registrosProduccion.push(rec);
      prodById.set(rec.id, rec);
    } else if (tipo === 'manejo') {
      const rec = { costoLote: 0, ...r.data, ...base } as BackupRecordRaw;
      manejosSanitarios.push(rec);
      manById.set(rec.id, rec);
    } else if (tipo === 'movimiento_inventario') {
      const rec = { valorVentaSacosCOP: 0, ...r.data, ...base } as BackupRecordRaw;
      movimientosInventario.push(rec);
      invById.set(rec.id, rec);
    }
  }

  const clasificacionesHuevo: BackupRecordRaw[] = [];
  const otrasSalidasHuevo: BackupRecordRaw[] = [];
  const ajustesBodega: BackupRecordRaw[] = [];
  const pedidosHuevo: BackupRecordRaw[] = [];
  const salidasHuevo: BackupRecordRaw[] = [];
  for (const r of movHuevoRows) {
    const base = baseFromSnapshotData(r.data, r.id, farmId);
    const tm = r.data.tipoMovimiento;
    if (tm === 'clasificacion') clasificacionesHuevo.push({ ...r.data, ...base } as BackupRecordRaw);
    else if (tm === 'otra_salida') otrasSalidasHuevo.push({ ...r.data, ...base } as BackupRecordRaw);
    else if (tm === 'ajuste') ajustesBodega.push({ ...r.data, ...base } as BackupRecordRaw);
    else if (tm === 'pedido') pedidosHuevo.push({ ...r.data, ...base } as BackupRecordRaw);
    else if (tm === 'legacy_salida') salidasHuevo.push({ precioTotal: 0, ...r.data, ...base } as BackupRecordRaw);
  }

  const productosConcentrado: BackupRecordRaw[] = [];
  const movimientosConcentrado: BackupRecordRaw[] = [];
  const movConcById = new Map<string, BackupRecordRaw>();
  for (const r of movConcRows) {
    const base = baseFromSnapshotData(r.data, r.id, farmId);
    if (r.data.tipoRegistro === 'producto') {
      productosConcentrado.push({ ...r.data, ...base } as BackupRecordRaw);
    } else {
      const rec = {
        precioPorBultoCOP: 0,
        totalCOP: 0,
        formaPago: 'efectivo',
        ...r.data,
        ...base,
      } as BackupRecordRaw;
      movimientosConcentrado.push(rec);
      movConcById.set(rec.id, rec);
    }
  }

  const cierresDia: BackupRecordRaw[] = [];
  const cierresRecogida: BackupRecordRaw[] = [];
  const cierreById = new Map<string, BackupRecordRaw>();
  for (const r of cierresRows) {
    const base = baseFromSnapshotData(r.data, r.id, farmId);
    if (r.data.tipoCierre === 'recogida_lote') {
      cierresRecogida.push({ ...r.data, ...base } as BackupRecordRaw);
    } else {
      const rec = {
        vendidoCOP: 0,
        ingresadoCOP: 0,
        porCobrarCOP: 0,
        ...r.data,
        ...base,
      } as BackupRecordRaw;
      cierresDia.push(rec);
      cierreById.set(rec.id, rec);
    }
  }

  const clientesHuevo = clientesRows.map((r) => ({
    ...baseFromSnapshotData(r.data, r.id, farmId),
    ...r.data,
  })) as BackupRecordRaw[];
  const cliById = new Map(clientesHuevo.map((c) => [c.id, c]));

  const preciosCalidad: BackupRecordRaw[] = [];
  for (const r of preciosRows) {
    if (r.data.tipoPrecio === 'general') {
      preciosCalidad.push({
        ...baseFromSnapshotData(r.data, r.id, farmId),
        ...r.data,
      } as BackupRecordRaw);
    } else if (r.data.tipoPrecio === 'cliente_especial' && r.data.clienteId) {
      const cli = cliById.get(String(r.data.clienteId));
      if (cli) {
        cli.preciosEspeciales = r.data.preciosEspeciales;
      }
    }
  }

  const vvById = new Map(vvRows.map((r) => [r.id, r.data]));
  const ventasHuevo = ventasRows.map((r) => {
    const d = r.data;
    const vv = vvById.get(r.id);
    const rawItems = (Array.isArray(d.items) ? d.items : []) as Partial<VentaHuevoDetalle>[];
    const preciosArr = Array.isArray(vv?.itemsPrecios)
      ? (vv.itemsPrecios as { precioPorUnidadCOP?: number; subtotalCOP?: number }[])
      : [];
    const items = rawItems.map((it, idx) => ({
      calidad: it.calidad!,
      cantidad: Number(it.cantidad) || 0,
      unidad: it.unidad || 'bandejas_30',
      cantidadHuevos: Number(it.cantidadHuevos) || 0,
      precioPorUnidadCOP: Number(preciosArr[idx]?.precioPorUnidadCOP) || 0,
      subtotalCOP: Number(preciosArr[idx]?.subtotalCOP) || 0,
    }));
    return {
      ...baseFromSnapshotData(d, r.id, farmId),
      loteId: d.loteId ? String(d.loteId) : undefined,
      fecha: String(d.fecha),
      horaCreacion: d.horaCreacion ? String(d.horaCreacion) : undefined,
      clienteId: String(d.clienteId),
      clienteNombre: String(d.clienteNombre),
      numeroFactura: String(d.numeroFactura),
      serieDispositivo: String(d.serieDispositivo ?? ''),
      numeroPendiente: Boolean(d.numeroPendiente),
      items,
      totalHuevos: Number(d.totalHuevos) || 0,
      subtotalVentaCOP: Number(vv?.subtotalVentaCOP) || 0,
      descuentoCOP: Number(vv?.descuentoCOP) || 0,
      totalCobrarCOP: Number(vv?.totalCobrarCOP) || 0,
      formaPago: vv?.formaPago ?? 'efectivo',
      valorPagadoInicialCOP: Number(vv?.valorPagadoInicialCOP) || 0,
      fechaLimitePago: vv?.fechaLimitePago ?? null,
      fechaCancelacion: vv?.fechaCancelacion ?? null,
      estado: vv?.estado ?? d.estado,
      valorPendiente: vv ? false : Boolean(d.valorPendiente),
      motivoAnulacion: d.motivoAnulacion ?? null,
      anuladaEn: d.anuladaEn ?? null,
      anuladaPor: d.anuladaPor ?? null,
      reabiertaEn: d.reabiertaEn ?? null,
      reabiertaPor: d.reabiertaPor ?? null,
      motivoReapertura: d.motivoReapertura ?? null,
      notas: String(d.notas ?? ''),
      asignacionesLote: d.asignacionesLote ?? [],
    } as BackupRecordRaw;
  });

  const cobrosAbono = abonosRows.map((r) => ({
    ...baseFromSnapshotData(r.data, r.id, farmId),
    ...r.data,
  })) as BackupRecordRaw[];

  const gastosGenerales: BackupRecordRaw[] = [];
  const gastosRecurrentes: BackupRecordRaw[] = [];
  const costosLevante: BackupRecordRaw[] = [];
  const costosProduccion: BackupRecordRaw[] = [];
  const ventasSemanales: BackupRecordRaw[] = [];

  for (const r of gastosRows) {
    const base = baseFromSnapshotData(r.data, r.id, farmId);
    const t = r.data.tipoGastoDoc;
    if (t === 'general') {
      gastosGenerales.push({ ...r.data, ...base } as BackupRecordRaw);
    } else if (t === 'recurrente') {
      gastosRecurrentes.push({ ...r.data, ...base } as BackupRecordRaw);
    } else if (t === 'costo_levante') {
      costosLevante.push({ ...r.data, ...base } as BackupRecordRaw);
    } else if (t === 'costo_produccion') {
      costosProduccion.push({ ...r.data, ...base } as BackupRecordRaw);
    } else if (t === 'venta_semanal') {
      ventasSemanales.push({ ...r.data, ...base } as BackupRecordRaw);
    } else if (t === 'concentrado_valor' && r.data.movimientoId) {
      const mv = movConcById.get(String(r.data.movimientoId));
      if (mv) {
        mv.precioPorBultoCOP = Number(r.data.precioPorBultoCOP) || Number(mv.precioPorBultoCOP || 0);
        mv.totalCOP = Number(r.data.totalCOP) || Number(mv.totalCOP || 0);
        if (r.data.valorVentaCOP !== undefined) mv.valorVentaCOP = Number(r.data.valorVentaCOP) || 0;
        if (r.data.formaPago) mv.formaPago = r.data.formaPago;
      }
    } else if (t === 'aves_valor' && r.id.startsWith('aves-val-')) {
      const origId = r.id.slice('aves-val-'.length);
      const lev = levById.get(origId);
      if (lev && r.data.valorPorBulto !== undefined) lev.valorPorBulto = Number(r.data.valorPorBulto) || 0;
      const prod = prodById.get(origId);
      if (prod) {
        if (r.data.valorPorBulto !== undefined) prod.valorPorBulto = Number(r.data.valorPorBulto) || 0;
        if (r.data.descartePrecioPromedio !== undefined) {
          prod.descartePrecioPromedio = Number(r.data.descartePrecioPromedio) || 0;
        }
      }
      const man = manById.get(origId);
      if (man && r.data.costoLote !== undefined) man.costoLote = Number(r.data.costoLote) || 0;
      const inv = invById.get(origId);
      if (inv && r.data.valorVentaSacosCOP !== undefined) {
        inv.valorVentaSacosCOP = Number(r.data.valorVentaSacosCOP) || 0;
      }
    } else if (t === 'cierre_valor' && r.id.startsWith('cierre-val-')) {
      const origId = r.id.slice('cierre-val-'.length);
      const cie = cierreById.get(origId);
      if (cie) {
        cie.vendidoCOP = Number(r.data.vendidoCOP) || 0;
        cie.ingresadoCOP = Number(r.data.ingresadoCOP) || 0;
        cie.porCobrarCOP = Number(r.data.porCobrarCOP) || 0;
      }
    }
  }

  const alertasProductivas = alertasRows.map((r) => ({
    ...baseFromSnapshotData(r.data, r.id, farmId),
    ...r.data,
  })) as BackupRecordRaw[];

  const guiasGeneticas: BackupRecordRaw[] = [];
  for (const r of guiasRows) {
    if (Array.isArray(r.data.levante)) {
      for (const g of r.data.levante as Record<string, unknown>[]) {
        if (g && typeof g === 'object' && g.id) {
          guiasGeneticas.push({ ...g, id: String(g.id) });
        }
      }
    }
    if (Array.isArray(r.data.produccion)) {
      for (const g of r.data.produccion as Record<string, unknown>[]) {
        if (g && typeof g === 'object' && g.id) {
          guiasGeneticas.push({ ...g, id: String(g.id) });
        }
      }
    }
  }

  return {
    farmId,
    fetchedAt: new Date().toISOString(),
    collections: {
      lotes,
      recogidasHuevo,
      cierresRecogida,
      registrosAlimentoDia,
      registrosLevante,
      registrosProduccion,
      clasificacionesHuevo,
      ventasHuevo,
      cobrosAbono,
      clientesHuevo,
      preciosCalidad,
      otrasSalidasHuevo,
      ajustesBodega,
      cierresDia,
      pedidosHuevo,
      salidasHuevo,
      productosConcentrado,
      movimientosConcentrado,
      gastosGenerales,
      gastosRecurrentes,
      manejosSanitarios,
      movimientosInventario,
      costosLevante,
      costosProduccion,
      ventasSemanales,
      alertasProductivas,
      guiasGeneticas,
    },
    currentCloudFacturaNext,
    currentCloudReciboNext,
    totalCloudDocsRead,
  };
}

/**
 * Actualiza los contadores de facturas y recibos en la nube al máximo entre lo restaurado
 * y lo existente en la nube (+1), sin disminuirlos nunca.
 */
export async function syncConsecutiveCountersAfterRestore(params: {
  farmId: string;
  settings: AppSettings;
  autor: string;
  backupVentas?: Array<Record<string, unknown>>;
  cloudVentas?: Array<Record<string, unknown>>;
  backupAbonos?: Array<Record<string, unknown>>;
  cloudAbonos?: Array<Record<string, unknown>>;
}): Promise<SyncConsecutivesResult> {
  const user = firebaseAuth.currentUser;
  if (!user) {
    return {
      facturasBefore: 1,
      facturasAfter: 1,
      recibosBefore: 1,
      recibosAfter: 1,
      updated: false,
      error: 'Sin sesión activa para actualizar consecutivos.',
    };
  }
  const facRef = doc(firestoreDb, 'farms', params.farmId, 'contadores', 'facturas');
  const recRef = doc(firestoreDb, 'farms', params.farmId, 'contadores', 'recibos');

  try {
    const [facSnap, recSnap, localVentas, localAbonos] = await Promise.all([
      withServerTimeout(getDocFromServer(facRef), 7000, `farms/${params.farmId}/contadores/facturas`),
      withServerTimeout(getDocFromServer(recRef), 7000, `farms/${params.farmId}/contadores/recibos`),
      db.ventasHuevo.toArray(),
      db.cobrosAbono.toArray(),
    ]);
    await trackCloudUsage({ reads: 2 }).catch(() => undefined);

    const facBefore = facSnap.exists()
      ? Math.max(1, Number(facSnap.data()?.siguienteNumero) || 1)
      : 1;
    const recBefore = recSnap.exists()
      ? Math.max(1, Number(recSnap.data()?.siguienteNumero) || 1)
      : 1;

    const calc = computeMaxConsecutivesFromBackupAndCloud({
      backupVentas: [
        ...(params.backupVentas ?? []),
        ...(localVentas as unknown as Array<Record<string, unknown>>),
      ],
      cloudVentas: params.cloudVentas ?? [],
      backupAbonos: [
        ...(params.backupAbonos ?? []),
        ...(localAbonos as unknown as Array<Record<string, unknown>>),
      ],
      cloudAbonos: params.cloudAbonos ?? [],
      currentCloudFacturaNext: facBefore,
      currentCloudReciboNext: recBefore,
    });

    let updated = false;
    const writes: Promise<void>[] = [];
    let writeCount = 0;

    if (!facSnap.exists() || calc.recommendedNextFactura > facBefore) {
      const existingData = facSnap.exists() ? (facSnap.data() as Partial<SyncMeta>) : {};
      writes.push(
        setDoc(facRef, {
          ...buildSyncBase(
            existingData,
            'facturas',
            params.farmId,
            params.settings.dispositivoId,
            params.autor,
            user.uid
          ),
          siguienteNumero: calc.recommendedNextFactura,
        })
      );
      updated = true;
      writeCount += 1;
    }

    if (!recSnap.exists() || calc.recommendedNextRecibo > recBefore) {
      const existingData = recSnap.exists() ? (recSnap.data() as Partial<SyncMeta>) : {};
      writes.push(
        setDoc(recRef, {
          ...buildSyncBase(
            existingData,
            'recibos',
            params.farmId,
            params.settings.dispositivoId,
            params.autor,
            user.uid
          ),
          siguienteNumero: calc.recommendedNextRecibo,
        })
      );
      updated = true;
      writeCount += 1;
    }

    if (writes.length > 0) {
      await Promise.all(writes);
      await trackCloudUsage({ writes: writeCount }).catch(() => undefined);
    }

    return {
      facturasBefore: facBefore,
      facturasAfter: calc.recommendedNextFactura,
      recibosBefore: recBefore,
      recibosAfter: calc.recommendedNextRecibo,
      updated,
      error: null,
    };
  } catch (err) {
    return {
      facturasBefore: 1,
      facturasAfter: 1,
      recibosBefore: 1,
      recibosAfter: 1,
      updated: false,
      error: err instanceof Error ? err.message : 'No se pudieron actualizar los consecutivos en la nube.',
    };
  }
}

const RESTORE_PRIORITY_ORDER: BackupSyncTableName[] = [
  'lotes',
  'clientesHuevo',
  'productosConcentrado',
  'preciosCalidad',
  'guiasGeneticas',
  ...BACKUP_TABLE_ORDER.filter(
    (t) =>
      t !== 'lotes' &&
      t !== 'clientesHuevo' &&
      t !== 'productosConcentrado' &&
      t !== 'preciosCalidad' &&
      t !== 'guiasGeneticas'
  ),
];

async function uploadRecogidaClassificationPatchOnly(params: {
  farmId: string;
  docId: string;
  backupRec: BackupRecordRaw;
  wirePatchFields: ReturnType<typeof buildRecogidaClassificationPatchPayload>['wirePatchFields'];
  autorUid: string;
  rol: RolUsuario;
}): Promise<
  | { outcome: 'uploaded'; migradoEn: string; confirmedRec: Record<string, unknown> }
  | { outcome: 'skipped_already_synced'; confirmedRec: Record<string, unknown> }
  | { outcome: 'missing_on_server' }
  | { outcome: 'failed'; reason: string }
  | { outcome: 'abort_quota'; reason: string }
  | { outcome: 'abort_offline'; reason: string }
> {
  const { farmId, docId, backupRec, wirePatchFields, autorUid, rol } = params;
  const relPath = `recogidas/${sanitizeId(docId)}`;
  const docRef = doc(firestoreDb, 'farms', farmId, 'recogidas', sanitizeId(docId));

  const check = await resolveExistingCloudDocForWrite(farmId, relPath);
  if (check.error) {
    if (isQuotaExceededError(check.error)) {
      await trackCloudUsage({ quotaExceeded: true }).catch(() => undefined);
      return {
        outcome: 'abort_quota',
        reason: 'Cuota diaria gratuita alcanzada al consultar la recogida en la nube.',
      };
    }
    if (isOfflineFirestoreError(check.error) || check.error instanceof ServerTimeoutError) {
      return {
        outcome: 'abort_offline',
        reason: 'Sin conexión estable con el servidor.',
      };
    }
  }

  if (!check.exists || !check.data) {
    return { outcome: 'missing_on_server' };
  }

  const cloudData = check.data;
  const existingClasif = sanitizeRecogidaClasificacion(cloudData.clasificacion);
  const targetClasif = sanitizeRecogidaClasificacion(backupRec.clasificacion);
  if (JSON.stringify(existingClasif) === JSON.stringify(targetClasif)) {
    return {
      outcome: 'skipped_already_synced',
      confirmedRec: {
        ...cloudData,
        id: String(cloudData.id || docId),
        granjaId: String(cloudData.granjaId || farmId),
      },
    };
  }

  // Combinar estrictamente conservando todos los campos de la nube (cantidad, hora, autor, creadoEn, granjaId, etc.)
  const mergedForValidation: Record<string, unknown> = {
    ...cloudData,
    clasificacion: wirePatchFields.clasificacion,
    migrado: true,
    migradoEn: wirePatchFields.migradoEn,
    actualizadoEn: wirePatchFields.actualizadoEn,
    autorUid,
    serverUpdatedAt: serverTimestamp(),
  };

  const precheck = validatePayloadAgainstFirestoreRules({
    path: relPath,
    payload: mergedForValidation,
    farmId,
    autorUid,
    rol,
    existingCloudDoc: cloudData,
  });

  try {
    if (precheck.valid) {
      // Enviar únicamente los campos de clasificación + migrado + HLC (preserva intacto el resto en Firestore)
      await updateDoc(docRef, {
        clasificacion: wirePatchFields.clasificacion,
        migrado: true,
        migradoEn: wirePatchFields.migradoEn,
        actualizadoEn: wirePatchFields.actualizadoEn,
        autorUid,
        serverUpdatedAt: serverTimestamp(),
      });
      await trackCloudUsage({ writes: 1 }).catch(() => undefined);
      recordLastSuccessfulSync();
      return {
        outcome: 'uploaded',
        migradoEn: wirePatchFields.migradoEn,
        confirmedRec: {
          ...cloudData,
          id: String(cloudData.id || docId),
          granjaId: String(cloudData.granjaId || farmId),
          clasificacion: wirePatchFields.clasificacion,
          migrado: true,
          migradoEn: wirePatchFields.migradoEn,
          actualizadoEn: wirePatchFields.actualizadoEn,
        },
      };
    }

    // Si al documento antiguo en la nube le faltaba algún campo base obligatorio (ej. dispositivoId o eliminadoEn), reparar conservando cantidad/hora/autor/creadoEn/granjaId
    const repaired = repairOutgoingPayloadForCloud({
      path: relPath,
      payload: mergedForValidation,
      farmId,
      autorUid,
      rol,
      existingCloudDoc: cloudData,
    });
    const repairedPayload: Record<string, unknown> = {
      ...repaired.payload,
      migrado: true,
      migradoEn: wirePatchFields.migradoEn,
    };
    const postCheck = validatePayloadAgainstFirestoreRules({
      path: relPath,
      payload: repairedPayload,
      farmId,
      autorUid,
      rol,
      existingCloudDoc: cloudData,
    });
    if (!postCheck.valid) {
      return {
        outcome: 'failed',
        reason: postCheck.issues.map((i) => `${i.field} (${i.condition}): ${i.message}`).join(' · '),
      };
    }

    await setDoc(docRef, repairedPayload);
    await trackCloudUsage({ writes: 1 }).catch(() => undefined);
    recordLastSuccessfulSync();
    return {
      outcome: 'uploaded',
      migradoEn: wirePatchFields.migradoEn,
      confirmedRec: {
        ...repairedPayload,
        id: String(repairedPayload.id || docId),
        granjaId: String(repairedPayload.granjaId || farmId),
      },
    };
  } catch (err) {
    recordLastCloudError(err, OperationType.WRITE, `farms/${farmId}/${relPath}`);
    if (isQuotaExceededError(err)) {
      await trackCloudUsage({ quotaExceeded: true }).catch(() => undefined);
      return {
        outcome: 'abort_quota',
        reason: 'Cuota diaria gratuita alcanzada durante la subida.',
      };
    }
    if (isOfflineFirestoreError(err)) {
      return {
        outcome: 'abort_offline',
        reason: 'Se perdió la conexión a internet durante la subida.',
      };
    }
    return {
      outcome: 'failed',
      reason: err instanceof Error ? err.message : String(err || 'Error escribiendo clasificación en la nube'),
    };
  }
}

/**
 * Encola únicamente los registros marcados por el Administrador como "pendiente de subir"
 * (protegidos contra descargas y limpiezas), los sube 1 por 1 con su ID original,
 * actualiza consecutivos, ejecuta verificación de saldo de bodega y cuadre de cartera.
 */
export async function queueAndUploadBackupSelection(params: {
  farmId: string;
  rol: RolUsuario;
  settings: AppSettings;
  autor: string;
  selectedItems: BackupRecordComparisonItem[];
  parsedBackup: ParsedBackupSource;
  cloudSnapshot: CloudBackupComparisonSnapshot;
  onProgress?: (info: { phase: string; done: number; total: number; currentPath: string }) => void;
}): Promise<BackupRestoreExecutionReport> {
  const {
    farmId,
    rol,
    settings,
    autor,
    selectedItems,
    parsedBackup,
    cloudSnapshot,
    onProgress,
  } = params;
  const startedAt = new Date().toISOString();

  if (rol !== 'Administrador') {
    throw new Error('Solo el Administrador puede importar respaldos a la nube.');
  }
  const user = firebaseAuth.currentUser;
  if (!user) {
    throw new Error('Debes iniciar sesión con Google antes de importar registros.');
  }

  const recogidasEqualAtCompareCount = selectedItems.filter(
    (it) => it.tableName === 'recogidasHuevo' && it.status === 'equal_in_cloud'
  ).length;

  const chosen = selectedItems.filter(
    (it) =>
      it.selectedToImport &&
      (it.status === 'missing_in_cloud' ||
        (it.status === 'different_in_cloud' && it.conflictChoice === 'use_backup'))
  );

  const tableRank = new Map<BackupSyncTableName, number>(
    RESTORE_PRIORITY_ORDER.map((t, idx) => [t, idx])
  );
  const orderedChosen = [...chosen].sort(
    (a, b) => (tableRank.get(a.tableName) ?? 999) - (tableRank.get(b.tableName) ?? 999)
  );

  onProgress?.({
    phase: 'Guardando registros seleccionados en la cola segura…',
    done: 0,
    total: orderedChosen.length,
    currentPath: '',
  });

  const nowIso = new Date().toISOString();
  const originalBackupByOutboxKey = new Map<string, BackupRecordComparisonItem>();
  const classificationPatchByOutboxKey = new Map<
    string,
    {
      item: BackupRecordComparisonItem;
      wirePatchFields: ReturnType<typeof buildRecogidaClassificationPatchPayload>['wirePatchFields'];
    }
  >();
  const queuedOutboxIds: string[] = [];
  const queuedItems: SyncOutboxItem[] = [];

  for (const item of orderedChosen) {
    const outboxId = `${item.tableName}::${item.id}`;
    const isClassificationPatch =
      item.tableName === 'recogidasHuevo' &&
      Boolean(item.classificationPatchOnly) &&
      item.cloudRecord !== null;

    let localRec: Record<string, unknown>;
    if (isClassificationPatch && item.cloudRecord) {
      const patch = buildRecogidaClassificationPatchPayload({
        cloudRec: item.cloudRecord,
        backupRec: item.backupRecord,
        farmId,
        autorUid: user.uid,
        nextHlcValue: nextHlc(settings.dispositivoId),
        nowIso,
      });
      localRec = patch.mergedLocalRec;
      classificationPatchByOutboxKey.set(outboxId, {
        item,
        wirePatchFields: patch.wirePatchFields,
      });
    } else {
      const raw = { ...item.backupRecord } as Record<string, unknown>;
      const isConflictOverride =
        item.status === 'different_in_cloud' && item.conflictChoice === 'use_backup';
      localRec = {
        ...raw,
        id: item.id,
        granjaId: farmId,
        dispositivoId: nonEmptyStr(
          raw.dispositivoId || settings.dispositivoId,
          80,
          settings.dispositivoId || 'tel-web'
        ),
        creadoEn: nonEmptyStr(raw.creadoEn, 64, nowIso),
        actualizadoEn: isConflictOverride
          ? nextHlc(settings.dispositivoId)
          : nonEmptyStr(raw.actualizadoEn, 80, nextHlc(settings.dispositivoId)),
        eliminadoEn: raw.eliminadoEn ?? null,
        autor: nonEmptyStr(raw.autor || autor, 120, autor || 'Administrador'),
        pendienteSubida: true,
      };
    }

    const dexieTbl = db.table(item.tableName);
    await dexieTbl.put(localRec);

    const outboxRow: SyncOutboxItem = {
      id: outboxId,
      tableName: item.tableName,
      docId: item.id,
      granjaId: farmId,
      action: localRec.eliminadoEn ? 'delete' : 'upsert',
      queuedAt: nowIso,
      attempts: 0,
      lastError: null,
    };
    await db.syncOutbox.put(outboxRow);

    queuedOutboxIds.push(outboxId);
    queuedItems.push(outboxRow);
    originalBackupByOutboxKey.set(outboxId, item);
  }

  await notifySyncStatus(false);

  const online = typeof navigator === 'undefined' ? true : navigator.onLine;
  let uploadedCount = 0;
  let alreadySyncedCount = 0;
  let repairedAndMigratedCount = 0;
  let failedCount = 0;
  let recogidaUpdatedCount = 0;
  let recogidaAlreadyEqualOnServerCount = 0;
  let recogidaFailedCount = 0;
  let abortedByQuotaOrOffline: string | null = !online
    ? 'Sin conexión a internet. Los registros quedaron seguros en la cola pendiente y no se perderán.'
    : null;
  const failures: FailedBackupRecordEntry[] = [];

  if (online && queuedItems.length > 0) {
    const itemsToPrepare = coalesceOutboxMutations(queuedItems);
    const { entries, handledSafeOutboxIds } = await prepareOutboxTargetEntries({
      items: itemsToPrepare,
      settings,
      rol,
      autorUid: user.uid,
      autorNombre: autor,
    });

    if (handledSafeOutboxIds.length > 0) {
      await db.syncOutbox.bulkDelete(handledSafeOutboxIds);
    }

    const entriesByOutbox = new Map<string, OutboxTargetEntry[]>();
    for (const entry of entries) {
      const arr = entriesByOutbox.get(entry.outboxId) ?? [];
      arr.push(entry);
      entriesByOutbox.set(entry.outboxId, arr);
    }

    const totalTargets = entries.length;
    let doneTargets = 0;
    outboxFlushInFlight = true;
    await notifySyncStatus(true);

    try {
      for (const [outboxId, outboxEntries] of entriesByOutbox.entries()) {
        const origItem = originalBackupByOutboxKey.get(outboxId);
        const tblName = origItem?.tableName ?? outboxEntries[0]?.tableName ?? '';
        const recId = origItem?.id ?? outboxEntries[0]?.docId ?? outboxId;
        const patchSpec = classificationPatchByOutboxKey.get(outboxId);

        if (patchSpec && tblName === 'recogidasHuevo') {
          doneTargets += outboxEntries.length;
          onProgress?.({
            phase: 'Restaurando clasificación de recogidas (solo campos de clasificación)…',
            done: doneTargets,
            total: totalTargets,
            currentPath: `recogidas/${recId}`,
          });

          const patchRes = await uploadRecogidaClassificationPatchOnly({
            farmId,
            docId: recId,
            backupRec: patchSpec.item.backupRecord,
            wirePatchFields: patchSpec.wirePatchFields,
            autorUid: user.uid,
            rol,
          });

          if (patchRes.outcome === 'abort_quota' || patchRes.outcome === 'abort_offline') {
            abortedByQuotaOrOffline = patchRes.reason;
            break;
          }

          if (patchRes.outcome !== 'missing_on_server') {
            if (patchRes.outcome === 'failed') {
              failedCount += 1;
              recogidaFailedCount += 1;
              failures.push({
                tableName: 'recogidasHuevo',
                docId: recId,
                path: `recogidas/${recId}`,
                reason: patchRes.reason,
                record: patchSpec.item.backupRecord,
              });
              const prevRow = await db.syncOutbox.get(outboxId);
              if (prevRow) {
                await db.syncOutbox.put({
                  ...prevRow,
                  attempts: (prevRow.attempts ?? 0) + 1,
                  lastError: `recogidas/${recId}: ${patchRes.reason}`,
                });
              }
            } else {
              if (patchRes.outcome === 'uploaded') {
                uploadedCount += 1;
                repairedAndMigratedCount += 1;
                recogidaUpdatedCount += 1;
              } else {
                alreadySyncedCount += 1;
                recogidaAlreadyEqualOnServerCount += 1;
              }
              await db.recogidasHuevo.put({
                ...(patchRes.confirmedRec as unknown as RecogidaHuevo),
                pendienteSubida: false,
              } as unknown as RecogidaHuevo);
              await recordConfirmedCloudIds(farmId, 'recogidasHuevo', [recId]);
              await db.syncOutbox.delete(outboxId).catch(() => undefined);
            }
            continue;
          }
          // Si no existía en servidor, continuar por la ruta normal de creación
        }

        let outboxHasFailure = false;
        let anyUploaded = false;
        let anyRepaired = false;
        let lastMigradoEn: string | undefined;
        const failReasons: string[] = [];
        let firstFailPath = outboxEntries[0]?.target.path || outboxId;

        for (const entry of outboxEntries) {
          doneTargets += 1;
          onProgress?.({
            phase: 'Subiendo registros a la nube uno por uno…',
            done: doneTargets,
            total: totalTargets,
            currentPath: entry.target.path,
          });

          const res = await uploadSingleTargetIndividually({
            entry,
            farmId,
            autorUid: user.uid,
            rol,
            repairLegacy: true,
            checkExistingOnServer: true,
          });

          if (res.outcome === 'abort_quota' || res.outcome === 'abort_offline') {
            abortedByQuotaOrOffline = res.reason;
            outboxHasFailure = true;
            break;
          }

          if (res.outcome === 'failed') {
            outboxHasFailure = true;
            firstFailPath = entry.target.path;
            failReasons.push(`${entry.target.path}: ${res.reason}`);
          } else if (res.outcome === 'uploaded') {
            anyUploaded = true;
            if (res.wasRepaired) {
              anyRepaired = true;
              lastMigradoEn = res.migradoEn;
            }
          }
        }

        if (abortedByQuotaOrOffline) {
          break;
        }

        if (outboxHasFailure) {
          failedCount += 1;
          if (tblName === 'recogidasHuevo') recogidaFailedCount += 1;
          const combinedReason = failReasons.join(' | ') || 'Error desconocido al subir el registro.';
          failures.push({
            tableName: String(tblName),
            docId: String(recId),
            path: firstFailPath,
            reason: combinedReason,
            record: origItem?.backupRecord ?? null,
          });
          const prevRow = await db.syncOutbox.get(outboxId);
          if (prevRow) {
            await db.syncOutbox.put({
              ...prevRow,
              attempts: (prevRow.attempts ?? 0) + 1,
              lastError: combinedReason,
            });
          }
        } else {
          if (anyUploaded) {
            uploadedCount += 1;
            if (tblName === 'recogidasHuevo') recogidaUpdatedCount += 1;
            if (anyRepaired) repairedAndMigratedCount += 1;
          } else {
            alreadySyncedCount += 1;
            if (tblName === 'recogidasHuevo') recogidaAlreadyEqualOnServerCount += 1;
          }
          if (tblName === 'guiasGeneticas') {
            const guiaRows = await db.guiasGeneticas.toArray();
            await recordConfirmedCloudIds(
              farmId,
              'guiasGeneticas',
              guiaRows.map((g) => g.id)
            );
            for (const g of guiaRows) {
              if ((g as unknown as Record<string, unknown>).pendienteSubida) {
                await db.guiasGeneticas.update(g.id, { pendienteSubida: false } as Partial<GuiaGeneticaCustom>).catch(() => undefined);
              }
            }
          } else if (tblName) {
            await markLocalRecordCloudConfirmed(tblName as SyncTableName, recId, farmId, {
              wasRepaired: anyRepaired,
              migradoEn: lastMigradoEn,
            });
          }
          await db.syncOutbox.delete(outboxId).catch(() => undefined);
        }
      }
    } finally {
      outboxFlushInFlight = false;
      await notifySyncStatus(false);
    }
  }

  let consecutivesResult: SyncConsecutivesResult | null = null;
  let bodegaVerification: BodegaVerificationReport | null = null;
  let bodegaExpectedComparison: BodegaExpectedReferenceReport | null = null;
  let bodegaError: string | null = null;

  if (online && !abortedByQuotaOrOffline) {
    onProgress?.({
      phase: 'Actualizando consecutivos de facturas y recibos…',
      done: orderedChosen.length,
      total: orderedChosen.length,
      currentPath: 'contadores',
    });
    consecutivesResult = await syncConsecutiveCountersAfterRestore({
      farmId,
      settings,
      autor,
      backupVentas: parsedBackup.collections.ventasHuevo ?? [],
      cloudVentas: cloudSnapshot.collections.ventasHuevo ?? [],
      backupAbonos: parsedBackup.collections.cobrosAbono ?? [],
      cloudAbonos: cloudSnapshot.collections.cobrosAbono ?? [],
    });

    onProgress?.({
      phase: 'Recalculando bodega con todo el historial en la nube…',
      done: orderedChosen.length,
      total: orderedChosen.length,
      currentPath: 'bodega',
    });
    try {
      bodegaVerification = await verifyBodegaSaldoWithServer(farmId, {
        diasAlertaVejezHuevo: settings.diasAlertaVejezHuevo,
      });
      if (bodegaVerification.serverEstado) {
        bodegaExpectedComparison = compareBodegaBalanceAgainstExpected(
          bodegaVerification.serverEstado
        );
      }
    } catch (err) {
      bodegaError =
        err instanceof Error
          ? err.message
          : 'No se pudo completar la verificación automática de bodega.';
    }
  }

  const [currentVentas, currentAbonos, currentClientes, remainingPendingCount] = await Promise.all([
    db.ventasHuevo.toArray(),
    db.cobrosAbono.toArray(),
    db.clientesHuevo.toArray(),
    db.syncOutbox.count(),
  ]);

  const carteraReconciliation = reconcileBackupCarteraVsCurrent({
    backupVentas: (parsedBackup.collections.ventasHuevo ?? []) as unknown as VentaHuevo[],
    backupAbonos: (parsedBackup.collections.cobrosAbono ?? []) as unknown as CobroAbono[],
    backupClientes: (parsedBackup.collections.clientesHuevo ?? []) as unknown as ClienteHuevo[],
    currentVentas,
    currentAbonos,
    currentClientes,
  });

  if (uploadedCount > 0) {
    recordLastSuccessfulSync();
  }
  await notifySyncStatus(false);

  const totalTargetedRecogidas = orderedChosen.filter(
    (it) => it.tableName === 'recogidasHuevo'
  ).length;
  const hasRecogidasActivity =
    totalTargetedRecogidas > 0 ||
    classificationPatchByOutboxKey.size > 0 ||
    recogidasEqualAtCompareCount > 0;

  return {
    startedAt,
    finishedAt: new Date().toISOString(),
    totalSelected: orderedChosen.length,
    uploadedCount,
    alreadySyncedCount,
    repairedAndMigratedCount,
    failedCount,
    remainingPendingCount,
    abortedByQuotaOrOffline,
    failures,
    consecutivesResult,
    bodegaVerification,
    bodegaExpectedComparison,
    bodegaError,
    carteraReconciliation,
    recogidaClassificationStats: hasRecogidasActivity
      ? {
          totalTargeted: totalTargetedRecogidas,
          updatedCount: recogidaUpdatedCount,
          alreadyEqualCount: recogidasEqualAtCompareCount + recogidaAlreadyEqualOnServerCount,
          failedCount: recogidaFailedCount,
        }
      : null,
  };
}


