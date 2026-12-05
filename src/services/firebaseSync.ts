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
  recordLastSuccessfulSync,
} from '../firebase/firebaseApp';
import { canRoleQueueOutboxTable } from '../utils/browserCompat';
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
}

const CLOUD_USAGE_META_KEY = 'cloud_usage_stats_v1';
const CLOUD_MIGRATION_META_KEY = 'cloud_migration_state_v1';
const CLOUD_AUTH_SNAPSHOT_KEY = 'cloud_auth_membership_v1';
export const CLOUD_DELETION_CHECKPOINT_KEY = 'cloud_deletion_checkpoint_v1';

let localCleanupInFlight = false;

export function isLocalCleanupInFlight(): boolean {
  return localCleanupInFlight;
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
  const s = typeof val === 'string' ? val.trim() : '';
  return /^\d{4}-\d{2}-\d{2}$/.test(s) ? s : fallback;
}

function nullableDateStr(val: unknown): string | null {
  if (val == null || val === '') return null;
  const s = String(val).trim();
  return /^\d{4}-\d{2}-\d{2}$/.test(s) ? s : null;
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

export async function signOutGoogle(): Promise<void> {
  stopRealtimeCloudSync();
  if (debounceTimer) {
    clearTimeout(debounceTimer);
    debounceTimer = null;
  }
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
    // Continuar con cierre de sesión aunque falle lectura local
  }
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
    if (isOfflineFirestoreError(err) || err instanceof ServerTimeoutError) {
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
      return {
        status: 'no_access',
        user,
        reason: 'Sin conexión a internet para verificar tu cuenta por primera vez.',
      };
    }
    if (isPermissionDeniedError(err)) {
      return {
        status: 'no_access',
        user,
        reason: 'No tienes acceso a esta granja',
      };
    }
    throw err;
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
        pesosHuevoConfig: l.pesosHuevoConfig,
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
          formaPago: v.formaPago || 'efectivo',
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

    const allTargets: { outboxId: string; target: FirestoreWriteTarget }[] = [];
    const guiasRequested = items.some((i) => i.tableName === 'guiasGeneticas');
    const handledOutboxIds: string[] = [];

    for (const item of items) {
      // Un Operario nunca sube datos de otra granja previa ni tablas administrativas
      if (rol !== 'Administrador' && (item.granjaId !== farmId || !canRoleQueueOutboxTable(rol, item.tableName))) {
        handledOutboxIds.push(item.id);
        continue;
      }
      if (item.tableName === 'guiasGeneticas') {
        handledOutboxIds.push(item.id);
        continue;
      }
      if (item.tableName === 'config') {
        const ts = buildFirestoreTargetsForRecord({
          tableName: 'config',
          rawRecord: {},
          settings,
          rol,
          autorUid: user.uid,
          autorNombre,
        });
        for (const t of ts) allTargets.push({ outboxId: item.id, target: t });
        if (ts.length === 0) handledOutboxIds.push(item.id);
        continue;
      }

      const dexieTable = item.tableName === 'members' ? db.farmMembers : db.table(item.tableName);
      const localRec = (await dexieTable.get(item.docId)) as Record<string, unknown> | undefined;
      if (!localRec) {
        handledOutboxIds.push(item.id);
        continue;
      }
      const ts = buildFirestoreTargetsForRecord({
        tableName: item.tableName,
        rawRecord: localRec,
        settings,
        rol,
        autorUid: user.uid,
        autorNombre,
      });
      if (ts.length === 0) {
        handledOutboxIds.push(item.id);
      } else {
        for (const t of ts) allTargets.push({ outboxId: item.id, target: t });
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
        allTargets.push({
          outboxId: 'guiasGeneticas',
          target: {
            path: `guias/${docId}`,
            data: stripUndefined({
              ...buildSyncBase(rows[0] ?? {}, docId, farmId, settings.dispositivoId, autorNombre, user.uid),
              lineaGenetica: nonEmptyStr(linea, 80, 'Isa Brown'),
              levante: lev,
              produccion: prod,
            }),
          },
        });
      }
    }

    if (handledOutboxIds.length > 0) {
      await db.syncOutbox.bulkDelete(handledOutboxIds);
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
          const doneIds = Array.from(new Set(chunk.map((c) => c.outboxId))).filter(
            (id) => id !== 'guiasGeneticas'
          );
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
            // Re-verificar reglas pero no bloquear toda la cola por un doc rechazado por rol
            await db.syncOutbox.bulkDelete(Array.from(new Set(chunk.map((c) => c.outboxId))));
            handleFirestoreError(err, OperationType.WRITE, `farms/${farmId}/${firstPath}`);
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

  const allMembers = await db.farmMembers.toArray();
  const nextActivo = params.activo ?? true;
  const guard = validateFarmMemberChange({
    members: allMembers,
    targetEmail: cleanEmail,
    nextRol: params.rol,
    nextActivo,
    currentUserEmail: user.email ?? null,
  });
  if (!guard.ok) {
    throw new Error(guard.error || 'No se puede actualizar esta persona.');
  }

  let existing = await db.farmMembers.get(cleanEmail);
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

  const member: FarmMember = {
    id: cleanEmail,
    granjaId: params.farmId,
    dispositivoId: '',
    creadoEn: existing?.creadoEn ?? remoteCreadoEn ?? nowIso,
    actualizadoEn: nextHlc(params.dispositivoId),
    eliminadoEn: null,
    autor: params.autor,
    email: cleanEmail,
    nombre: nonEmptyStr(params.nombre, 100, cleanEmail.split('@')[0]),
    rol: params.rol,
    uid: existing?.uid ?? remoteUid ?? null,
    activo: nextActivo,
  };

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
      await batch.commit();
      await trackCloudUsage({ writes: targets.length });
    }
    await db.syncOutbox.delete(`members::${member.id}`).catch(() => undefined);
    await notifySyncStatus(false);
  } catch (err) {
    if (isOfflineFirestoreError(err) || isQuotaExceededError(err)) {
      await queueCloudSyncMutation('members', member.id, params.farmId, 'upsert', false);
      return member;
    }
    if (isPermissionDeniedError(err)) {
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
          callbacks.onRemoteError?.(
            `Sin permisos para leer ${name}. Verifica tu rol en la granja.`,
            false
          );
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
  const userEmail = (firebaseAuth.currentUser?.email ?? '').trim().toLowerCase();
  const membersQ = isAdmin
    ? collection(firestoreDb, 'farms', farmId, 'members')
    : query(collection(firestoreDb, 'farms', farmId, 'members'), where('email', '==', userEmail));
  listenCollection('members', membersQ, async (rows) => {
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
  });

  // 3. Lotes
  listenCollection('lotes', collection(firestoreDb, 'farms', farmId, 'lotes'), async (rows, isFromCache) => {
    const cur = await loadSettings();
    const mapped = rows.map((r) => ({ ...baseFromSnapshotData(r.data, r.id, farmId), ...r.data })) as Lote[];
    const res = await mergeIncomingIntoDexie('lotes', mapped, cur, isFromCache);
    if (res.changed) await callbacks.onDataMerged(null);
  });

  // 4. Recogidas de huevo (ventana de últimos 14 días)
  listenCollection(
    'recogidas',
    query(collection(firestoreDb, 'farms', farmId, 'recogidas'), where('fecha', '>=', windowStart)),
    async (rows, isFromCache) => {
      const cur = await loadSettings();
      const mapped = rows.map((r) => ({
        ...baseFromSnapshotData(r.data, r.id, farmId),
        ...r.data,
      })) as RecogidaHuevo[];
      const res = await mergeIncomingIntoDexie('recogidasHuevo', mapped, cur, isFromCache);
      if (res.changed) {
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
      const [c1, c2, c3, c4, c5] = await Promise.all([
        mergeIncomingIntoDexie('clasificacionesHuevo', clas, cur, isFromCache),
        mergeIncomingIntoDexie('otrasSalidasHuevo', otras, cur, isFromCache),
        mergeIncomingIntoDexie('ajustesBodega', ajus, cur, isFromCache),
        mergeIncomingIntoDexie('pedidosHuevo', ped, cur, isFromCache),
        mergeIncomingIntoDexie('salidasHuevo', leg, cur, isFromCache),
      ]);
      if (c1.changed || c2.changed || c3.changed || c4.changed || c5.changed) {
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

  // 12. Ventas (cantidades - ventana 14 días)
  listenCollection(
    'ventas',
    query(collection(firestoreDb, 'farms', farmId, 'ventas'), where('fecha', '>=', windowStart)),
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
      if (res.changed) {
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

  // 4. Recogidas de huevo
  report('Descargando recogidas de huevo…');
  const recogidasRows = await fetchServerQuery(
    'recogidas',
    fullHistory
      ? collection(firestoreDb, 'farms', farmId, 'recogidas')
      : query(collection(firestoreDb, 'farms', farmId, 'recogidas'), where('fecha', '>=', windowStart))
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

  // 9. Ventas (cantidades)
  report('Descargando despachos y ventas…');
  const ventasRows = await fetchServerQuery(
    'ventas',
    fullHistory
      ? collection(firestoreDb, 'farms', farmId, 'ventas')
      : query(collection(firestoreDb, 'farms', farmId, 'ventas'), where('fecha', '>=', windowStart))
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
  if (replaceLocal) {
    await purgeLocalOperationalTables();
    await Promise.all([
      db.productosConcentrado.clear(),
      db.guiasGeneticas.clear(),
      db.farmMembers.clear(),
      db.historialCambios.clear(),
      ...(isAdmin ? [db.preciosCalidad.clear(), db.bitacoraBorrados.clear()] : []),
    ]);

    if (mappedMembers.length > 0) await db.farmMembers.bulkPut(mappedMembers);
    if (mappedLotes.length > 0) await db.lotes.bulkPut(mappedLotes);
    if (mappedRecogidas.length > 0) await db.recogidasHuevo.bulkPut(mappedRecogidas);
    if (mappedAlimento.length > 0) await db.registrosAlimentoDia.bulkPut(mappedAlimento);
    if (mappedLev.length > 0) await db.registrosLevante.bulkPut(mappedLev);
    if (mappedProd.length > 0) await db.registrosProduccion.bulkPut(mappedProd);
    if (mappedManejos.length > 0) await db.manejosSanitarios.bulkPut(mappedManejos);
    if (mappedInv.length > 0) await db.movimientosInventario.bulkPut(mappedInv);
    if (mappedClasif.length > 0) await db.clasificacionesHuevo.bulkPut(mappedClasif);
    if (mappedOtras.length > 0) await db.otrasSalidasHuevo.bulkPut(mappedOtras);
    if (mappedAjustes.length > 0) await db.ajustesBodega.bulkPut(mappedAjustes);
    if (mappedPedidos.length > 0) await db.pedidosHuevo.bulkPut(mappedPedidos);
    if (mappedLegacy.length > 0) await db.salidasHuevo.bulkPut(mappedLegacy);
    if (mappedProdConc.length > 0) await db.productosConcentrado.bulkPut(mappedProdConc);
    if (mappedMovConc.length > 0) await db.movimientosConcentrado.bulkPut(mappedMovConc);
    if (mappedCierresDia.length > 0) await db.cierresDia.bulkPut(mappedCierresDia);
    if (mappedCierresRec.length > 0) await db.cierresRecogida.bulkPut(mappedCierresRec);
    if (mappedClientes.length > 0) await db.clientesHuevo.bulkPut(mappedClientes);
    if (mappedAlertas.length > 0) await db.alertasProductivas.bulkPut(mappedAlertas);
    if (mappedResumenes.length > 0) await db.resumenesSemana.bulkPut(mappedResumenes);
    if (mappedGuias.length > 0) await db.guiasGeneticas.bulkPut(mappedGuias);
    if (mappedVentas.length > 0) await db.ventasHuevo.bulkPut(mappedVentas);

    if (isAdmin) {
      if (mappedAbonos.length > 0) await db.cobrosAbono.bulkPut(mappedAbonos);
      if (mappedPrecios.length > 0) await db.preciosCalidad.bulkPut(mappedPrecios);
      if (mappedGastosGen.length > 0) await db.gastosGenerales.bulkPut(mappedGastosGen);
      if (mappedGastosRec.length > 0) await db.gastosRecurrentes.bulkPut(mappedGastosRec);
      if (mappedCostosLev.length > 0) await db.costosLevante.bulkPut(mappedCostosLev);
      if (mappedCostosProd.length > 0) await db.costosProduccion.bulkPut(mappedCostosProd);
      if (mappedVentasSem.length > 0) await db.ventasSemanales.bulkPut(mappedVentasSem);
      if (mappedBitacora.length > 0) await db.bitacoraBorrados.bulkPut(mappedBitacora);
    }
    if (mappedHistorial.length > 0) await db.historialCambios.bulkPut(mappedHistorial);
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
