import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  BarChart3,
  CalendarDays,
  CheckCircle2,
  ChevronDown,
  Clock,
  Cloud,
  CloudDownload,
  CloudOff,
  Coins,
  Download,
  Egg,
  Eye,
  Lock,
  LogOut,
  Menu,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  UserCheck,
  Users,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import { BodegaConcentradoView } from './components/modules/BodegaConcentradoView';
import { BodegaHuevoView } from './components/modules/BodegaHuevoView';
import { CierreDiaView } from './components/modules/CierreDiaView';
import { ComprobanteListoModal } from './components/modules/ComprobanteListoModal';
import { ConcentradoModalMode, ConcentradoMovModal } from './components/modules/ConcentradoMovModal';
import { DashboardView } from './components/modules/DashboardView';
import { DetalleFacturaModal } from './components/modules/DetalleFacturaModal';
import { ExcelExportModal } from './components/modules/ExcelExportModal';
import { BackupRestoreModal } from './components/modules/BackupRestoreModal';
import { GuiasView } from './components/modules/GuiasView';
import { HistorialCambiosView } from './components/modules/HistorialCambiosView';
import { InventariosView } from './components/modules/InventariosView';
import { LotsView } from './components/modules/LotsView';
import { ManejosView } from './components/modules/ManejosView';
import { MoneyView } from './components/modules/MoneyView';
import { MoreHubView } from './components/modules/MoreHubView';
import { NuevaVentaModal } from './components/modules/NuevaVentaModal';
import { NuevoGastoModal } from './components/modules/NuevoGastoModal';
import { OtraSalidaModal } from './components/modules/OtraSalidaModal';
import { RegisterTodayView } from './components/modules/RegisterTodayView';
import { SyncStatusView } from './components/modules/SyncStatusView';
import { SyncView } from './components/modules/SyncView';
import { WeekAndHistoryView } from './components/modules/WeekAndHistoryView';
import {
  EggDropCelebration,
  HeaderFeatherPattern,
  getGreetingByHour,
} from './components/ui/FarmIllustrations';
import { OfflineStatusBanner } from './components/ui/PWAInstallButton';
import { TutorialModal } from './components/ui/TutorialModal';
import { DEFAULT_USERS, createExampleDataset } from './data/exampleData';
import {
  createDefaultSettings,
  db,
  ensureBasePreciosCalidad,
  isDexieMemoryFallback,
  loadSettings,
  migrateLegacySalidasHuevo,
  migrateRegistrosDiariosSeparados,
  purgeExpiredHistorialLocal,
  purgeLocalOperationalTables,
  requestPersistentStorage,
  resetAndDeleteLocalDatabase,
  saveSettings,
  verifyAndMigrateBodegaConcentrado,
  verifyAndMigrateBodegaUnica,
} from './db/dexieDb';
import {
  FirebaseErrorBoundary,
  formatTechnicalErrorText,
  getLastCloudError,
  getLastFullDownloadAt,
  getLastSuccessfulSync,
  isFirestoreUsingMemoryCache,
  recordLastCloudError,
  subscribeLastSuccessfulSync,
  testConnection,
} from './firebase/firebaseApp';
import {
  AppUpdateState,
  applyAppUpdate,
  checkForAppUpdate,
  getAppUpdateState,
  shouldAutoUpdateOnOpen,
  subscribeAppUpdate,
} from './services/appUpdate';
import {
  ExcelExportOptions,
  buildExcelWorkbook,
  workbookToBlob,
} from './services/excelService';
import {
  ServerTimeoutError,
  addOrUpdateFarmMember,
  adoptCloudRecordLocally,
  assignFacturaNumberTransactional,
  assignReciboNumberTransactional,
  bootstrapFirstFarm,
  buildCloudDocPathsFromDeletionPlan,
  checkCloudRecordConflict,
  clearCachedAuthMembershipSnapshot,
  diagnosePendingCloudUploads,
  downloadFarmDataFromServer,
  executeCloudDeletionPlan,
  flushOutboxNow,
  getCloudUsageStats,
  getSavedDeletionCheckpoint,
  loadFullFarmHistoryFromCloud,
  migrateAllLocalDataToCloud,
  onCloudUsageUpdate,
  purgeExpiredHistorialCloudAndLocal,
  queueCloudSyncMutation,
  reauthenticateCurrentGoogleUser,
  resolvePendingConsecutivosOnReconnect,
  resolveUserFarmMembership,
  resumePendingCloudDeletion,
  signInWithGoogle,
  signOutGoogle,
  startRealtimeCloudSync,
  stopRealtimeCloudSync,
  subscribeFirebaseAuth,
  switchGoogleAccount,
  syncResumenesSemanaForLote,
  uploadPendingRecordsOneByOne,
  verifyBodegaSaldoWithServer,
} from './services/firebaseSync';
import {
  RESTRICTED_MONEY_SECTION_MESSAGE,
  detectDirectRouteFromLocation,
  filterConflictsForRole,
  getVisibleNavTabs,
  isAdminRole,
} from './utils/roleAccess';
import {
  ConflictChangeLine,
  LastModifierSummary,
  computeLastModifiersByDataType,
  evaluateSyncFreshness,
  needsTwelveHourFullDownload,
} from './utils/syncFreshness';
import { FARM_UI } from './theme/farmTheme';
import {
  AjusteBodegaHuevo,
  AlertaProductiva,
  AlertasConfig,
  AppSettings,
  BitacoraBorrado,
  CierreDiaBodega,
  CierreRecogidaLote,
  ClasificacionHuevoDiaria,
  ClienteHuevo,
  CloudDeletionCheckpoint,
  CloudSyncState,
  CloudUsageStats,
  CobroAbono,
  CostoLevanteSemana,
  CostoProduccionSemana,
  CostosParametros,
  DEFAULT_ALERTAS_CONFIG,
  DEFAULT_CATEGORIAS_GASTO,
  DeletionPlan,
  EggWeightConfig,
  FarmMember,
  GastoGeneral,
  GastoRecurrente,
  GuiaGeneticaCustom,
  HistorialCambio,
  HistorialCambioAccion,
  InventarioConfig,
  LinkedDevice,
  Lote,
  ManejoSanitario,
  MovimientoConcentrado,
  MovimientoInventario,
  NavTabPrincipal,
  OtraSalidaHuevo,
  PedidoHuevo,
  PrecioCalidadHuevo,
  ProductoConcentrado,
  RecogidaHuevo,
  RegistroAlimentoDia,
  RegistroDiarioLevante,
  RegistroDiarioProduccion,
  ResumenSemanaDoc,
  SalidaHuevo,
  SubVistaMas,
  SyncConflict,
  SyncMeta,
  SyncTableName,
  UserProfile,
  VentaHuevo,
  VentaSemanal,
} from './types/farm';
import {
  CarteraClienteResumen,
  SYNC_WINDOW_DAYS,
  SaldoHuevoCalidad,
  VentaHuevoCalculada,
  buildHistorialCambioDraft,
  cleanNombrePersona,
  computeBodegaEstado,
  computeBodegaParaManana,
  computeCarteraPorCliente,
  computeCierresEstado,
  computeConcentradoEstado,
  computeFarmWeightedAvgCostCOP,
  computeGastosGeneralesEstado,
  computeLoteAnalytics,
  computeVentasEstado,
  evaluateAlertasProductivasForLote,
  getCalidadLabel,
  getDiaVida,
  getNextFacturaNumber,
  getNextFechaRecurrente,
  getNextReciboNumber,
  isDiaRecogidaCerrado,
  isHistorialCambioVigente,
  isPendienteNumero,
  resolveDeviceSeriesLetter,
  summarizeDeletionExampleData,
  validateNuevoAbono,
  validateRecogidaVsAvesVivas,
} from './utils/calculations';
import { checkBrowserCompatibility, probeIndexedDBSupport } from './utils/browserCompat';
import { addDaysISO, formatCOP, formatNumber, formatPanalesYHuevos, todayISO } from './utils/formatters';
import { generateUUID, nextHlc } from './utils/hlc';
import {
  GeneratedReceiptPng,
  buildAbonoReceiptPng,
  buildEstadoCuentaClientePng,
  buildVentaReceiptPng,
} from './utils/receiptCanvas';

interface UndoExtraOp {
  tabla: SyncTableName;
  prevRecord: (SyncMeta & Record<string, unknown>) | null;
  newRecordId: string;
}

interface UndoEntry {
  tabla: SyncTableName;
  prevRecord: (SyncMeta & Record<string, unknown>) | null;
  newRecordId: string;
  label: string;
  extraOps?: UndoExtraOp[];
}

const SHARED_CONFIG_KEYS: ReadonlySet<keyof AppSettings> = new Set([
  'granjaNombre',
  'diasAlertaCobro',
  'horaRecordatorioCierre',
  'diasAlertaVejezHuevo',
  'metodoProyeccionManana',
  'modoVistaBodega',
  'inventarioConfig',
  'costosParametros',
  'facturacionConfig',
  'alertasConfig',
  'facturarSinInternet',
  'categoriasGastoConfig',
  'sugerenciasGastoOtro',
  'metodoCosteoHuevo',
]);

export default function App() {
  return (
    <FirebaseErrorBoundary>
      <AppContent />
    </FirebaseErrorBoundary>
  );
}

function AppContent() {
  const [ready, setReady] = useState(false);
  const [settings, setSettings] = useState<AppSettings>(createDefaultSettings);

  const [lotes, setLotes] = useState<Lote[]>([]);
  const [manejos, setManejos] = useState<ManejoSanitario[]>([]);
  const [registrosLevante, setRegistrosLevante] = useState<RegistroDiarioLevante[]>([]);
  const [registrosProduccion, setRegistrosProduccion] = useState<RegistroDiarioProduccion[]>([]);
  const [clasificacionesHuevo, setClasificacionesHuevo] = useState<ClasificacionHuevoDiaria[]>([]);
  const [salidasHuevo, setSalidasHuevo] = useState<SalidaHuevo[]>([]);
  const [movimientosInventario, setMovimientosInventario] = useState<MovimientoInventario[]>([]);
  const [costosLevante, setCostosLevante] = useState<CostoLevanteSemana[]>([]);
  const [costosProduccion, setCostosProduccion] = useState<CostoProduccionSemana[]>([]);
  const [ventasSemanales, setVentasSemanales] = useState<VentaSemanal[]>([]);
  const [guiasCustom, setGuiasCustom] = useState<GuiaGeneticaCustom[]>([]);
  const [clientesHuevo, setClientesHuevo] = useState<ClienteHuevo[]>([]);
  const [preciosCalidad, setPreciosCalidad] = useState<PrecioCalidadHuevo[]>([]);
  const [ventasHuevo, setVentasHuevo] = useState<VentaHuevo[]>([]);
  const [cobrosAbono, setCobrosAbono] = useState<CobroAbono[]>([]);
  const [otrasSalidasHuevo, setOtrasSalidasHuevo] = useState<OtraSalidaHuevo[]>([]);
  const [ajustesBodega, setAjustesBodega] = useState<AjusteBodegaHuevo[]>([]);
  const [cierresDia, setCierresDia] = useState<CierreDiaBodega[]>([]);
  const [pedidosHuevo, setPedidosHuevo] = useState<PedidoHuevo[]>([]);
  const [productosConcentrado, setProductosConcentrado] = useState<ProductoConcentrado[]>([]);
  const [movimientosConcentrado, setMovimientosConcentrado] = useState<MovimientoConcentrado[]>([]);
  const [gastosGenerales, setGastosGenerales] = useState<GastoGeneral[]>([]);
  const [gastosRecurrentes, setGastosRecurrentes] = useState<GastoRecurrente[]>([]);
  const [recogidasHuevo, setRecogidasHuevo] = useState<RecogidaHuevo[]>([]);
  const [cierresRecogida, setCierresRecogida] = useState<CierreRecogidaLote[]>([]);
  const [registrosAlimentoDia, setRegistrosAlimentoDia] = useState<RegistroAlimentoDia[]>([]);
  const [alertasProductivas, setAlertasProductivas] = useState<AlertaProductiva[]>([]);
  const [conflictos, setConflictos] = useState<SyncConflict[]>([]);
  const [linkedDevices, setLinkedDevices] = useState<LinkedDevice[]>([]);
  const [usuarios, setUsuarios] = useState<UserProfile[]>(DEFAULT_USERS);
  const [farmMembers, setFarmMembers] = useState<FarmMember[]>([]);
  const [resumenesSemana, setResumenesSemana] = useState<ResumenSemanaDoc[]>([]);
  const [bitacoraBorrados, setBitacoraBorrados] = useState<BitacoraBorrado[]>([]);
  const [historialCambios, setHistorialCambios] = useState<HistorialCambio[]>([]);
  const [deletionCheckpoint, setDeletionCheckpoint] = useState<CloudDeletionCheckpoint | null>(null);
  const [cloudDeleteProgress, setCloudDeleteProgress] = useState<{
    done: number;
    total: number;
  } | null>(null);
  const [unsyncedCount, setUnsyncedCount] = useState(0);

  // Estado de autenticación Google, granja y sincronización en la nube
  const [authStatus, setAuthStatus] = useState<
    'loading' | 'signed_out' | 'no_farm_yet' | 'no_access' | 'download_error' | 'member'
  >('loading');
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [authMember, setAuthMember] = useState<FarmMember | null>(null);
  const [authReason, setAuthReason] = useState<string | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);
  const [signingIn, setSigningIn] = useState(false);
  const [farmBootstrapName, setFarmBootstrapName] = useState('Mi Granja Avícola');
  const [cloudUsageStats, setCloudUsageStats] = useState<CloudUsageStats | null>(null);
  const [cloudSyncState, setCloudSyncState] = useState<CloudSyncState>({
    status:
      typeof navigator !== 'undefined' && !navigator.onLine ? 'offline_pending' : 'unauthenticated',
    pendingCount: 0,
    quotaPausedUntil: null,
    lastSyncedAt: null,
    activeWindowDays: SYNC_WINDOW_DAYS,
    fullHistoryLoaded: false,
  });
  const [loadingFullHistory, setLoadingFullHistory] = useState(false);
  const [compatWarning, setCompatWarning] = useState<string | null>(null);
  const [initialDownloadState, setInitialDownloadState] = useState<{
    status: 'idle' | 'downloading' | 'ready' | 'error';
    label: string;
    pct: number;
    errorMsg: string | null;
  }>({
    status: 'idle',
    label: 'Descargando datos de la granja…',
    pct: 0,
    errorMsg: null,
  });
  const [showDiagnosticsFromError, setShowDiagnosticsFromError] = useState(false);
  const [lastSessionParams, setLastSessionParams] = useState<{
    farmId: string;
    farmName: string;
    member: FarmMember;
    user: User;
  } | null>(null);
  const lastSessionParamsRef = useRef<{
    farmId: string;
    farmName: string;
    member: FarmMember;
    user: User;
  } | null>(null);

  const [appUpdateState, setAppUpdateState] = useState<AppUpdateState>(getAppUpdateState);
  const [lastSyncedAtState, setLastSyncedAtState] = useState<string | null>(() =>
    getLastSuccessfulSync()
  );
  const [freshnessNowMs, setFreshnessNowMs] = useState<number>(() => Date.now());
  const [isOnlineBrowser, setIsOnlineBrowser] = useState<boolean>(() =>
    typeof navigator === 'undefined' ? true : navigator.onLine
  );
  const [manualRefreshing, setManualRefreshing] = useState(false);
  const [backgroundFullSyncing, setBackgroundFullSyncing] = useState(false);
  const appOpenedAtRef = useRef<number>(Date.now());
  const reconnectInFlightRef = useRef<Promise<void> | null>(null);
  const lastReconnectAtRef = useRef<number>(0);

  // Bloqueo local del teléfono con PIN de 4 dígitos
  const [isPhoneLocked, setIsPhoneLocked] = useState(false);
  const [pinLockInput, setPinLockInput] = useState('');
  const [pinLockError, setPinLockError] = useState<string | null>(null);

  const [initialDirectRoute] = useState(() =>
    typeof window !== 'undefined'
      ? detectDirectRouteFromLocation(window.location)
      : { isMoneyRoute: false, tab: null, moneySubTab: undefined }
  );
  const [activeTab, setActiveTab] = useState<NavTabPrincipal>(
    initialDirectRoute.tab ?? 'inicio'
  );
  const [subVistaMas, setSubVistaMas] = useState<SubVistaMas>('menu');
  const [moneyRouteBlocked, setMoneyRouteBlocked] = useState<boolean>(
    initialDirectRoute.isMoneyRoute
  );
  const [isAccountMenuOpen, setIsAccountMenuOpen] = useState(false);
  const [isCloudMenuOpen, setIsCloudMenuOpen] = useState(false);
  const [moneyInitialTab, setMoneyInitialTab] = useState<
    'ventas' | 'cobros' | 'precios' | 'gastos' | 'costos_prod' | 'costos_lev' | 'parametros' | undefined
  >(initialDirectRoute.moneySubTab);
  const [concentradoModal, setConcentradoModal] = useState<{
    mode: ConcentradoModalMode;
    productoId?: string | null;
    editingMov?: MovimientoConcentrado | null;
  } | null>(null);
  const [gastoModal, setGastoModal] = useState<{
    editing?: GastoGeneral | null;
    fromRecurrente?: GastoRecurrente | null;
  } | null>(null);
  const [showTutorial, setShowTutorial] = useState(false);
  const [showExcelModal, setShowExcelModal] = useState(false);
  const [outboxExitModal, setOutboxExitModal] = useState<{
    open: boolean;
    count: number;
    mode: 'signout' | 'switch_account' | 'revoked';
    reason?: string;
    busy: boolean;
    errorMsg: string | null;
  } | null>(null);
  const [backupRestoreModal, setBackupRestoreModal] = useState<{
    open: boolean;
    file: File | null;
  }>({ open: false, file: null });
  const [showNuevaVenta, setShowNuevaVenta] = useState(false);
  const [editingVentaForPrecio, setEditingVentaForPrecio] = useState<VentaHuevo | null>(null);
  const [showOtraSalida, setShowOtraSalida] = useState(false);
  const [selectedFacturaId, setSelectedFacturaId] = useState<string | null>(null);
  const [selectedFacturaBaselineHlc, setSelectedFacturaBaselineHlc] = useState<string | null>(null);
  const [pendingConflict, setPendingConflict] = useState<{
    tabla: SyncTableName;
    recordId: string;
    recordLabel: string;
    remoteAutor: string;
    remoteUpdatedAtLabel: string;
    remoteDoc: Record<string, unknown>;
    changeLines: ConflictChangeLine[];
    showDiff: boolean;
    resolving: boolean;
    onForceSave: () => Promise<void>;
    onAfterAdopt?: () => void;
  } | null>(null);
  const [activeReceipt, setActiveReceipt] = useState<GeneratedReceiptPng | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [undoEntry, setUndoEntry] = useState<UndoEntry | null>(null);
  const [eggDropState, setEggDropState] = useState<{ visible: boolean; message: string }>({
    visible: false,
    message: '',
  });

  const reloadAllFromDexie = useCallback(async (currentSettings?: AppSettings) => {
    const cfg = currentSettings ?? (await loadSettings());
    await purgeExpiredHistorialLocal(cfg.granjaId).catch(() => undefined);
    const [
      lotesRows,
      manejosRows,
      levRows,
      prodRows,
      clasifRows,
      salidasRows,
      invRows,
      cLevRows,
      cProdRows,
      ventasRows,
      guiasRows,
      clientesRows,
      preciosRows,
      ventasHuevoRows,
      cobrosRows,
      otrasSalidasRows,
      ajustesRows,
      cierresRows,
      pedidosRows,
      prodConcRows,
      movConcRows,
      gastosRows,
      gastosRecRows,
      recogidasRows,
      cierresRecRows,
      alimentoDiaRows,
      alertasRows,
      conflictRows,
      deviceRows,
      userRows,
      memberRows,
      resumenRows,
      bitacoraRows,
      historialRows,
      savedCheckpoint,
      outboxCount,
    ] = await Promise.all([
      db.lotes.toArray(),
      db.manejosSanitarios.toArray(),
      db.registrosLevante.toArray(),
      db.registrosProduccion.toArray(),
      db.clasificacionesHuevo.toArray(),
      db.salidasHuevo.toArray(),
      db.movimientosInventario.toArray(),
      db.costosLevante.toArray(),
      db.costosProduccion.toArray(),
      db.ventasSemanales.toArray(),
      db.guiasGeneticas.toArray(),
      db.clientesHuevo.toArray(),
      db.preciosCalidad.toArray(),
      db.ventasHuevo.toArray(),
      db.cobrosAbono.toArray(),
      db.otrasSalidasHuevo.toArray(),
      db.ajustesBodega.toArray(),
      db.cierresDia.toArray(),
      db.pedidosHuevo.toArray(),
      db.productosConcentrado.toArray(),
      db.movimientosConcentrado.toArray(),
      db.gastosGenerales.toArray(),
      db.gastosRecurrentes.toArray(),
      db.recogidasHuevo.toArray(),
      db.cierresRecogida.toArray(),
      db.registrosAlimentoDia.toArray(),
      db.alertasProductivas.toArray(),
      db.conflictos.toArray(),
      db.dispositivosVinculados.toArray(),
      db.usuarios.toArray(),
      db.farmMembers.toArray(),
      db.resumenesSemana.toArray(),
      db.bitacoraBorrados.toArray(),
      db.historialCambios.toArray(),
      getSavedDeletionCheckpoint(),
      db.syncOutbox.count(),
    ]);

    const activeLotes = lotesRows.filter((l) => !l.eliminadoEn);
    const activeUsers = userRows.length > 0 ? userRows : DEFAULT_USERS;
    if (userRows.length === 0) {
      await db.usuarios.bulkPut(DEFAULT_USERS);
    }

    let nextCfg = cfg;
    if (
      activeLotes.length > 0 &&
      (!nextCfg.activeLoteId || !activeLotes.some((l) => l.id === nextCfg.activeLoteId))
    ) {
      nextCfg = { ...nextCfg, activeLoteId: activeLotes[0].id };
      await saveSettings(nextCfg);
    } else if (activeLotes.length === 0 && nextCfg.activeLoteId) {
      nextCfg = { ...nextCfg, activeLoteId: null };
      await saveSettings(nextCfg);
    }

    setSettings(nextCfg);
    setLotes(activeLotes);
    setManejos(manejosRows);
    setRegistrosLevante(levRows);
    setRegistrosProduccion(prodRows);
    setClasificacionesHuevo(clasifRows);
    setSalidasHuevo(salidasRows);
    setMovimientosInventario(invRows);
    setCostosLevante(cLevRows);
    setCostosProduccion(cProdRows);
    setVentasSemanales(ventasRows);
    setGuiasCustom(guiasRows);
    setClientesHuevo(clientesRows);
    setPreciosCalidad(preciosRows);
    setVentasHuevo(ventasHuevoRows);
    setCobrosAbono(cobrosRows);
    setOtrasSalidasHuevo(otrasSalidasRows);
    setAjustesBodega(ajustesRows);
    setCierresDia(cierresRows);
    setPedidosHuevo(pedidosRows);
    setProductosConcentrado(prodConcRows);
    setMovimientosConcentrado(movConcRows);
    setGastosGenerales(gastosRows);
    setGastosRecurrentes(gastosRecRows);
    setRecogidasHuevo(recogidasRows);
    setCierresRecogida(cierresRecRows);
    setRegistrosAlimentoDia(alimentoDiaRows);
    setAlertasProductivas(alertasRows);
    setConflictos(conflictRows);
    setLinkedDevices(deviceRows);
    setUsuarios(activeUsers);
    setFarmMembers(memberRows.filter((m) => !m.eliminadoEn));
    setResumenesSemana(resumenRows.filter((r) => !r.eliminadoEn));
    setBitacoraBorrados([...bitacoraRows].sort((a, b) => b.creadoEn.localeCompare(a.creadoEn)));
    setHistorialCambios(
      historialRows
        .filter((h) => !h.eliminadoEn && isHistorialCambioVigente(h))
        .sort((a, b) => (b.fechaHoraISO || '').localeCompare(a.fechaHoraISO || ''))
    );
    setDeletionCheckpoint(savedCheckpoint);
    setUnsyncedCount(outboxCount);
    setCloudSyncState((prev) => ({
      ...prev,
      pendingCount: outboxCount,
      fullHistoryLoaded: Boolean(nextCfg.cloudHistoryLoaded),
    }));
  }, []);

  // Arranque inicial desde Dexie + verificación de compatibilidad + precios base + migraciones
  useEffect(() => {
    let mounted = true;
    (async () => {
      const idbProbeOk = await probeIndexedDBSupport().catch(() => false);
      let cfg = createDefaultSettings();
      try {
        cfg = await loadSettings();
        await requestPersistentStorage();
        await migrateLegacySalidasHuevo(cfg).catch(() => undefined);
        await verifyAndMigrateBodegaUnica(cfg).catch(() => undefined);
        await verifyAndMigrateBodegaConcentrado(cfg).catch(() => undefined);
        await migrateRegistrosDiariosSeparados(cfg).catch(() => undefined);
        if (cfg.cachedAuthRole !== 'Operario') {
          await ensureBasePreciosCalidad(cfg).catch(() => undefined);
        }
        if (!mounted) return;
        await reloadAllFromDexie(cfg);
      } catch (initErr) {
        recordLastCloudError(initErr, 'init_local_db', null);
      }
      if (!mounted) return;
      const compat = checkBrowserCompatibility({
        indexedDbFailed: !idbProbeOk || isDexieMemoryFallback() || isFirestoreUsingMemoryCache(),
      });
      setCompatWarning(compat.message);
      if (cfg.pinLockEnabled && (cfg.pinLockCode || '').length === 4) {
        setIsPhoneLocked(true);
      }
      setFarmBootstrapName(cfg.granjaNombre || 'Mi Granja Avícola');
      if (!cfg.tutorialVisto) {
        setShowTutorial(true);
      }
      if (mounted) setReady(true);
    })();
    return () => {
      mounted = false;
    };
  }, [reloadAllFromDexie]);

  // Aplicar tema claro/oscuro, color-scheme, meta theme-color, tamaño de letra y título del navegador
  useEffect(() => {
    document.title = 'Ecohuevos';
    const isDark = settings.theme === 'dark';
    document.documentElement.classList.toggle('dark', isDark);
    document.documentElement.style.colorScheme = isDark ? 'dark' : 'light';
    const themeColorMeta = document.querySelector('meta[name="theme-color"]');
    if (themeColorMeta) {
      themeColorMeta.setAttribute('content', isDark ? '#1A120B' : '#FFF8EC');
    }
    const px =
      settings.fontSize === 'extragrande'
        ? '20px'
        : settings.fontSize === 'grande'
        ? '18px'
        : '16px';
    document.documentElement.style.setProperty('--app-font-size', px);
  }, [settings.theme, settings.fontSize]);

  const showToast = useCallback((msg: string, undo?: UndoEntry) => {
    setToastMsg(msg);
    setUndoEntry(undo ?? null);
  }, []);

  const triggerEggDrop = useCallback((message: string) => {
    setEggDropState({ visible: true, message });
  }, []);

  useEffect(() => {
    if (!eggDropState.visible) return;
    const t = setTimeout(() => {
      setEggDropState({ visible: false, message: '' });
    }, 1800);
    return () => clearTimeout(t);
  }, [eggDropState.visible]);

  useEffect(() => {
    if (!toastMsg) return;
    const t = setTimeout(() => {
      setToastMsg(null);
      setUndoEntry(null);
    }, undoEntry ? 10000 : 6500);
    return () => clearTimeout(t);
  }, [toastMsg, undoEntry]);

  const handleUpdateSettings = useCallback(
    async (partial: Partial<AppSettings>) => {
      const next = { ...settings, ...partial };
      setSettings(next);
      await saveSettings(next);
      const touchesSharedConfig = (Object.keys(partial) as (keyof AppSettings)[]).some((k) =>
        SHARED_CONFIG_KEYS.has(k)
      );
      if (touchesSharedConfig) {
        void queueCloudSyncMutation('config', 'main', next.granjaId, 'upsert');
      }
    },
    [settings]
  );

  const executeConfirmedAccessRevocationCleanup = useCallback(async (reason: string) => {
    stopRealtimeCloudSync();
    const curCfg = await loadSettings().catch(() => null);
    if (curCfg?.granjaId) {
      await purgeLocalOperationalTables(curCfg.granjaId, {
        preservePendingOutbox: false,
      }).catch(() => undefined);
    }
    await Promise.all([
      db.syncOutbox.clear().catch(() => undefined),
      db.preciosCalidad.clear().catch(() => undefined),
      db.productosConcentrado.clear().catch(() => undefined),
      db.guiasGeneticas.clear().catch(() => undefined),
      db.historialCambios.clear().catch(() => undefined),
      clearCachedAuthMembershipSnapshot(),
    ]);
    lastSessionParamsRef.current = null;
    setLastSessionParams(null);
    setAuthMember(null);
    setAuthReason(reason || 'No tienes acceso a esta granja.');
    setAuthStatus('no_access');
  }, []);

  const attachRealtimeListeners = useCallback(
    (farmId: string, rol: FarmMember['rol'], effectiveSettings: AppSettings) => {
      startRealtimeCloudSync({
        farmId,
        rol,
        settings: effectiveSettings,
        callbacks: {
          onDataMerged: async (noticeMsg) => {
            await reloadAllFromDexie();
            if (noticeMsg) {
              setToastMsg(noticeMsg);
              setUndoEntry(null);
            }
          },
          onSettingsUpdated: async (nextCfg) => {
            setSettings(nextCfg);
            await reloadAllFromDexie(nextCfg);
          },
          onUsageChanged: (stats) => {
            setCloudUsageStats(stats);
          },
          onSyncStatusChanged: ({ pendingCount, syncing, quotaPausedUntil, lastSyncedAt }) => {
            const isOnline = typeof navigator === 'undefined' ? true : navigator.onLine;
            setCloudSyncState((prev) => ({
              ...prev,
              status: quotaPausedUntil
                ? 'quota_exceeded'
                : syncing
                ? 'syncing'
                : !isOnline || pendingCount > 0
                ? 'offline_pending'
                : 'connected',
              pendingCount,
              quotaPausedUntil,
              lastSyncedAt,
            }));
            if (lastSyncedAt) {
              setLastSyncedAtState(lastSyncedAt);
            }
          },
          onRemoteError: (msg) => {
            if (msg) {
              setToastMsg(msg);
              setUndoEntry(null);
            }
          },
          onMemberRoleUpdated: async (updatedMember) => {
            const curCfg = await loadSettings();
            const prevRol = curCfg.cachedAuthRole;
            const nextCfg: AppSettings = {
              ...curCfg,
              cachedAuthRole: updatedMember.rol,
              cachedAuthName: updatedMember.nombre,
            };
            await saveSettings(nextCfg);
            setSettings(nextCfg);
            setAuthMember(updatedMember);
            if (updatedMember.rol !== 'Administrador') {
              setActiveTab((tab) => (tab === 'dinero' ? 'inicio' : tab));
            }
            await reloadAllFromDexie(nextCfg);
            if (prevRol && prevRol !== updatedMember.rol) {
              attachRealtimeListeners(farmId, updatedMember.rol, nextCfg);
              setToastMsg(`Tu rol cambió a ${updatedMember.rol}.`);
              setUndoEntry(null);
            }
          },
          onAccessRevoked: (reason) => {
            void (async () => {
              const pending = await db.syncOutbox.count().catch(() => 0);
              if (pending > 0) {
                setOutboxExitModal({
                  open: true,
                  count: pending,
                  mode: 'revoked',
                  reason,
                  busy: false,
                  errorMsg: null,
                });
              } else {
                await executeConfirmedAccessRevocationCleanup(reason);
              }
            })();
          },
        },
      });
    },
    [executeConfirmedAccessRevocationCleanup, reloadAllFromDexie]
  );

  const reconnectAndCatchUpFromCloud = useCallback(
    async (
      reason: 'foreground' | 'online' | 'manual' | 'pre_save',
      opts?: { force?: boolean }
    ): Promise<void> => {
      const online = typeof navigator === 'undefined' ? true : navigator.onLine;
      setIsOnlineBrowser(online);
      if (!online) return;

      const sess = lastSessionParamsRef.current;
      if (!sess) return;

      if (!opts?.force && reason === 'foreground' && Date.now() - lastReconnectAtRef.current < 5000) {
        return;
      }

      if (reconnectInFlightRef.current) {
        await reconnectInFlightRef.current;
        return;
      }

      const task = (async () => {
        lastReconnectAtRef.current = Date.now();
        const curCfg = await loadSettings();
        if (!curCfg.granjaId || curCfg.granjaId !== sess.farmId) return;

        void checkForAppUpdate().then(async (st) => {
          const pending = await db.syncOutbox.count().catch(() => 0);
          if (
            Date.now() - appOpenedAtRef.current < 15000 &&
            shouldAutoUpdateOnOpen({
              updateAvailable: st.updateAvailable,
              pendingUploadCount: pending,
              remoteVersion: st.remoteVersion,
            })
          ) {
            void applyAppUpdate(true);
          }
        });

        attachRealtimeListeners(sess.farmId, sess.member.rol, curCfg);
        await flushOutboxNow().catch(() => undefined);

        const needsFull = needsTwelveHourFullDownload(getLastFullDownloadAt());
        if (needsFull && reason !== 'pre_save') {
          setBackgroundFullSyncing(true);
        }

        try {
          const dl = await downloadFarmDataFromServer({
            farmId: sess.farmId,
            rol: sess.member.rol,
            settings: curCfg,
            replaceLocal: false,
            fullHistory: needsFull,
            timeoutMs: reason === 'pre_save' ? 9000 : 12000,
          });
          setSettings(dl.nextSettings);
          await reloadAllFromDexie(dl.nextSettings);
          void purgeExpiredHistorialCloudAndLocal(sess.farmId, sess.member.rol);
          if (sess.member.rol === 'Administrador') {
            const resolved = await resolvePendingConsecutivosOnReconnect(
              dl.nextSettings,
              `${sess.member.nombre} (${sess.member.rol})`
            ).catch(() => 0);
            if (resolved > 0) {
              await reloadAllFromDexie(dl.nextSettings);
              setToastMsg(`${resolved} factura(s) o recibo(s) recibieron número oficial al reconectar.`);
              setUndoEntry(null);
            }
          }
          setFreshnessNowMs(Date.now());
        } finally {
          setBackgroundFullSyncing(false);
        }
      })();

      reconnectInFlightRef.current = task.finally(() => {
        reconnectInFlightRef.current = null;
      });
      await reconnectInFlightRef.current;
    },
    [attachRealtimeListeners, reloadAllFromDexie]
  );

  // Autenticación Google + descarga inicial garantizada desde servidor + escucha en tiempo real
  const activateFarmRealtimeSession = useCallback(
    async (params: {
      farmId: string;
      farmName: string;
      member: FarmMember;
      user: User;
      skipInitialServerDownload?: boolean;
    }) => {
      const cur = await loadSettings();
      const switchedFarm = Boolean(cur.granjaId && cur.granjaId !== params.farmId);
      const isNonOwner = params.member.rol !== 'Administrador';

      // Un usuario que NO es dueño nunca sube datos locales vacíos/huérfanos ni pisa los de la nube
      if (isNonOwner && switchedFarm) {
        await purgeLocalOperationalTables(cur.granjaId, { preservePendingOutbox: false }).catch(() => undefined);
        await Promise.all([
          db.preciosCalidad.clear().catch(() => undefined),
          db.productosConcentrado.clear().catch(() => undefined),
          db.guiasGeneticas.clear().catch(() => undefined),
          db.historialCambios.clear().catch(() => undefined),
          db.syncOutbox.clear().catch(() => undefined),
        ]);
      } else if (isNonOwner) {
        // Limpiar cualquier elemento de outbox de granjas previas o colecciones restringidas
        const outboxRows = await db.syncOutbox.toArray().catch(() => []);
        const staleIds = outboxRows
          .filter((item) => item.granjaId !== params.farmId)
          .map((item) => item.id);
        if (staleIds.length > 0) {
          await db.syncOutbox.bulkDelete(staleIds).catch(() => undefined);
        }
      }

      const updatedCfg: AppSettings = {
        ...cur,
        granjaId: params.farmId,
        granjaNombre: params.farmName || cur.granjaNombre,
        cachedAuthEmail: params.member.email,
        cachedAuthUid: params.user.uid,
        cachedAuthRole: params.member.rol,
        cachedAuthName: params.member.nombre,
        ...(params.skipInitialServerDownload ? { cloudHistoryLoaded: true } : {}),
        ...(isNonOwner && switchedFarm ? { activeLoteId: null, cloudHistoryLoaded: false } : {}),
      };
      await saveSettings(updatedCfg);
      setSettings(updatedCfg);
      setAuthMember(params.member);
      setAuthReason(null);
      setAuthError(null);
      const sessObj = {
        farmId: params.farmId,
        farmName: params.farmName,
        member: params.member,
        user: params.user,
      };
      lastSessionParamsRef.current = sessObj;
      setLastSessionParams(sessObj);
      setShowDiagnosticsFromError(false);
      setAuthStatus('member');

      const online = typeof navigator === 'undefined' ? true : navigator.onLine;
      setIsOnlineBrowser(online);
      const localLotesCount = await db.lotes
        .filter((l) => !l.eliminadoEn && l.granjaId === params.farmId)
        .count()
        .catch(() => 0);

      // Si el dueño ya tiene datos locales en su teléfono, sigue sincronizando igual sin bloquearlo;
      // si es operario nuevo / sin datos descargados aún, esperar la descarga inicial del servidor.
      const needsServerDownload =
        !params.skipInitialServerDownload &&
        ((isNonOwner && (switchedFarm || !updatedCfg.cloudHistoryLoaded || localLotesCount === 0)) ||
          (!isNonOwner && localLotesCount === 0 && !updatedCfg.cloudHistoryLoaded));

      const needs12hFullRefresh =
        !params.skipInitialServerDownload &&
        !needsServerDownload &&
        online &&
        needsTwelveHourFullDownload(getLastFullDownloadAt());

      let effectiveSettings = updatedCfg;

      if (needsServerDownload) {
        if (!online) {
          setInitialDownloadState({
            status: 'error',
            label: 'Sin conexión a internet',
            pct: 0,
            errorMsg:
              'Este teléfono aún no ha descargado los datos de la granja y está sin conexión a internet.',
          });
          setCloudSyncState((prev) => ({
            ...prev,
            status: 'offline_pending',
            fullHistoryLoaded: Boolean(updatedCfg.cloudHistoryLoaded),
          }));
          return;
        }

        setInitialDownloadState({
          status: 'downloading',
          label: 'Descargando datos de la granja…',
          pct: 8,
          errorMsg: null,
        });

        const prevErrTs = getLastCloudError()?.timestamp ?? null;
        try {
          const dl = await downloadFarmDataFromServer({
            farmId: params.farmId,
            rol: params.member.rol,
            settings: updatedCfg,
            replaceLocal: isNonOwner && (switchedFarm || localLotesCount === 0),
            fullHistory: true,
            timeoutMs: 15000,
            onProgress: (p) => {
              setInitialDownloadState({
                status: 'downloading',
                label: p.label,
                pct: p.pct,
                errorMsg: null,
              });
            },
          });
          effectiveSettings = dl.nextSettings;
          setSettings(effectiveSettings);
          await reloadAllFromDexie(effectiveSettings);
          setInitialDownloadState({
            status: 'ready',
            label: 'Descarga completada',
            pct: 100,
            errorMsg: null,
          });
        } catch (err) {
          const latestErr = getLastCloudError();
          const recorded =
            latestErr && latestErr.timestamp !== prevErrTs
              ? latestErr
              : recordLastCloudError(err, 'initial_download', `farms/${params.farmId}`);
          const techMsg = formatTechnicalErrorText(recorded);
          setInitialDownloadState({
            status: 'error',
            label: 'Error descargando datos de la granja',
            pct: 0,
            errorMsg: techMsg,
          });
          setCloudSyncState((prev) => ({
            ...prev,
            status: 'offline_pending',
            fullHistoryLoaded: Boolean(updatedCfg.cloudHistoryLoaded),
          }));
          return;
        }
      } else if (needs12hFullRefresh) {
        setInitialDownloadState({
          status: 'downloading',
          label: 'Actualizando datos de la granja…',
          pct: 12,
          errorMsg: null,
        });
        try {
          await flushOutboxNow().catch(() => undefined);
          const dl = await downloadFarmDataFromServer({
            farmId: params.farmId,
            rol: params.member.rol,
            settings: updatedCfg,
            replaceLocal: false,
            fullHistory: true,
            timeoutMs: 15000,
            onProgress: (p) => {
              setInitialDownloadState({
                status: 'downloading',
                label: 'Actualizando datos de la granja…',
                pct: Math.max(12, p.pct),
                errorMsg: null,
              });
            },
          });
          effectiveSettings = dl.nextSettings;
          setSettings(effectiveSettings);
          await reloadAllFromDexie(effectiveSettings);
          setInitialDownloadState({
            status: 'ready',
            label: 'Datos actualizados',
            pct: 100,
            errorMsg: null,
          });
        } catch {
          await reloadAllFromDexie(effectiveSettings);
          setInitialDownloadState({
            status: 'ready',
            label: 'Datos locales listos',
            pct: 100,
            errorMsg: null,
          });
          setToastMsg('No se pudo completar la descarga en la nube; trabajando con copia local.');
          setUndoEntry(null);
        }
      } else {
        await reloadAllFromDexie(effectiveSettings);
        setInitialDownloadState({
          status: 'ready',
          label: 'Datos listos',
          pct: 100,
          errorMsg: null,
        });
      }

      setCloudSyncState((prev) => ({
        ...prev,
        status: !online ? 'offline_pending' : prev.pendingCount > 0 ? 'syncing' : 'connected',
        fullHistoryLoaded: Boolean(effectiveSettings.cloudHistoryLoaded),
      }));

      attachRealtimeListeners(params.farmId, params.member.rol, effectiveSettings);
      lastReconnectAtRef.current = Date.now();

      const needsInitialBackgroundFullSync =
        !params.skipInitialServerDownload &&
        !needsServerDownload &&
        !needs12hFullRefresh &&
        online &&
        !effectiveSettings.cloudHistoryLoaded;

      if (online) {
        void flushOutboxNow();
        if (needsInitialBackgroundFullSync) {
          setBackgroundFullSyncing(true);
          void flushOutboxNow()
            .catch(() => undefined)
            .then(() =>
              downloadFarmDataFromServer({
                farmId: params.farmId,
                rol: params.member.rol,
                settings: effectiveSettings,
                replaceLocal: false,
                fullHistory: true,
                timeoutMs: 15000,
              })
            )
            .then(async (dl) => {
              setSettings(dl.nextSettings);
              await reloadAllFromDexie(dl.nextSettings);
              setFreshnessNowMs(Date.now());
            })
            .catch(() => undefined)
            .finally(() => {
              setBackgroundFullSyncing(false);
            });
        } else if (!needsServerDownload && !needs12hFullRefresh && !params.skipInitialServerDownload) {
          void downloadFarmDataFromServer({
            farmId: params.farmId,
            rol: params.member.rol,
            settings: effectiveSettings,
            replaceLocal: false,
            fullHistory: false,
            timeoutMs: 12000,
          })
            .then(async (dl) => {
              setSettings(dl.nextSettings);
              await reloadAllFromDexie(dl.nextSettings);
              setFreshnessNowMs(Date.now());
            })
            .catch(() => undefined);
        }
        void purgeExpiredHistorialCloudAndLocal(params.farmId, params.member.rol);
        if (params.member.rol === 'Administrador') {
          void resolvePendingConsecutivosOnReconnect(
            effectiveSettings,
            `${params.member.nombre} (${params.member.rol})`
          ).then((resolved) => {
            if (resolved > 0) {
              void reloadAllFromDexie(effectiveSettings);
              setToastMsg(`${resolved} consecutivo(s) pendiente(s) asignado(s) al reconectar.`);
              setUndoEntry(null);
            }
          });
        }
      }
    },
    [attachRealtimeListeners, reloadAllFromDexie]
  );

  useEffect(() => {
    if (!ready) return;
    let active = true;
    void getCloudUsageStats().then((st) => {
      if (active) setCloudUsageStats(st);
    });
    const unsubUsage = onCloudUsageUpdate((st) => {
      if (active) setCloudUsageStats(st);
    });

    const unsubAuth = subscribeFirebaseAuth(async (user) => {
      if (!active) return;
      setFirebaseUser(user);
      setAuthError(null);
      if (!user) {
        stopRealtimeCloudSync();
        lastSessionParamsRef.current = null;
        setAuthMember(null);
        setAuthReason(null);
        setInitialDownloadState({
          status: 'idle',
          label: 'Descargando datos de la granja…',
          pct: 0,
          errorMsg: null,
        });
        setAuthStatus('signed_out');
        setCloudSyncState((prev) => ({ ...prev, status: 'unauthenticated' }));
        return;
      }

      if (typeof navigator !== 'undefined' && navigator.onLine) {
        void testConnection();
      }
      try {
        const res = await resolveUserFarmMembership(user);
        if (!active) return;
        if (res.status === 'signed_out') {
          setAuthStatus('signed_out');
        } else if (res.status === 'no_farm_yet') {
          stopRealtimeCloudSync();
          setAuthMember(null);
          setAuthStatus('no_farm_yet');
        } else if (res.status === 'no_access') {
          stopRealtimeCloudSync();
          setAuthMember(null);
          setAuthReason(res.reason);
          setAuthStatus('no_access');
        } else {
          await activateFarmRealtimeSession({
            farmId: res.farmId,
            farmName: res.farmName,
            member: res.member,
            user: res.user,
          });
        }
      } catch (err) {
        if (!active) return;
        const msg =
          err instanceof Error
            ? err.message
            : 'No se pudo verificar tu acceso ni descargar los datos de la granja.';
        setAuthError(msg);
        // Un error temporal de permisos, red o arranque nunca debe borrar datos ni expulsar como sin acceso
        setAuthStatus('download_error');
      }
    });

    const handleOnline = async () => {
      setIsOnlineBrowser(true);
      setFreshnessNowMs(Date.now());
      const pending = await db.syncOutbox.count();
      setCloudSyncState((prev) => ({
        ...prev,
        pendingCount: pending,
        status: prev.quotaPausedUntil
          ? 'quota_exceeded'
          : pending > 0
          ? 'syncing'
          : 'connected',
      }));
      await reconnectAndCatchUpFromCloud('online', { force: true }).catch(() => undefined);
    };

    const handleOffline = async () => {
      setIsOnlineBrowser(false);
      setFreshnessNowMs(Date.now());
      const pending = await db.syncOutbox.count();
      setCloudSyncState((prev) => ({
        ...prev,
        pendingCount: pending,
        status: 'offline_pending',
      }));
    };

    const handleVisibilityOrFocus = () => {
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
      setFreshnessNowMs(Date.now());
      const onlineNow = typeof navigator === 'undefined' ? true : navigator.onLine;
      setIsOnlineBrowser(onlineNow);
      if (onlineNow) {
        void reconnectAndCatchUpFromCloud('foreground');
      }
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    document.addEventListener('visibilitychange', handleVisibilityOrFocus);
    window.addEventListener('focus', handleVisibilityOrFocus);

    return () => {
      active = false;
      unsubUsage();
      unsubAuth();
      stopRealtimeCloudSync();
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      document.removeEventListener('visibilitychange', handleVisibilityOrFocus);
      window.removeEventListener('focus', handleVisibilityOrFocus);
    };
  }, [ready, activateFarmRealtimeSession, reconnectAndCatchUpFromCloud]);

  // Suscripción a versión de la app, última sincronización y reloj de vigencia de datos
  useEffect(() => {
    const unsubUpdate = subscribeAppUpdate((st) => {
      setAppUpdateState(st);
    });
    const unsubLastSync = subscribeLastSuccessfulSync((iso) => {
      setLastSyncedAtState(iso);
      setFreshnessNowMs(Date.now());
    });
    const timer = setInterval(() => {
      setFreshnessNowMs(Date.now());
    }, 30_000);
    return () => {
      unsubUpdate();
      unsubLastSync();
      clearInterval(timer);
    };
  }, []);

  // Al abrir la app, revisar versión nueva y actualizar sola si no hay cambios sin subir
  useEffect(() => {
    if (!ready) return;
    if (typeof navigator !== 'undefined' && !navigator.onLine) return;
    let cancelled = false;
    void checkForAppUpdate().then(async (st) => {
      if (cancelled) return;
      const pending = await db.syncOutbox.count().catch(() => 0);
      if (
        shouldAutoUpdateOnOpen({
          updateAvailable: st.updateAvailable,
          pendingUploadCount: pending,
          remoteVersion: st.remoteVersion,
        })
      ) {
        void applyAppUpdate(true);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [ready]);

  useEffect(() => {
    if (!ready || !appUpdateState.updateAvailable) return;
    if (Date.now() - appOpenedAtRef.current > 15_000) return;
    if (typeof navigator !== 'undefined' && !navigator.onLine) return;
    void db.syncOutbox
      .count()
      .then((pending) => {
        if (
          shouldAutoUpdateOnOpen({
            updateAvailable: appUpdateState.updateAvailable,
            pendingUploadCount: pending,
            remoteVersion: appUpdateState.remoteVersion,
          })
        ) {
          void applyAppUpdate(true);
        }
      })
      .catch(() => undefined);
  }, [ready, appUpdateState.updateAvailable, appUpdateState.remoteVersion]);

  const activeUser = useMemo<UserProfile>(() => {
    if (authMember) {
      return {
        id: authMember.uid || authMember.email,
        nombre: authMember.nombre,
        rol: authMember.rol,
        pin: settings.pinLockCode || '1234',
      };
    }
    if (settings.cachedAuthRole && settings.cachedAuthName) {
      return {
        id: settings.cachedAuthUid || settings.cachedAuthEmail || 'cached-user',
        nombre: settings.cachedAuthName,
        rol: settings.cachedAuthRole,
        pin: settings.pinLockCode || '1234',
      };
    }
    return usuarios.find((u) => u.id === settings.activeUserId) ?? usuarios[0] ?? DEFAULT_USERS[0];
  }, [
    authMember,
    settings.activeUserId,
    settings.cachedAuthEmail,
    settings.cachedAuthName,
    settings.cachedAuthRole,
    settings.cachedAuthUid,
    settings.pinLockCode,
    usuarios,
  ]);

  const activeLote = useMemo(
    () => lotes.find((l) => l.id === settings.activeLoteId) ?? lotes[0] ?? null,
    [lotes, settings.activeLoteId]
  );

  const huevosPorPanal = settings.inventarioConfig.huevosPorBandejaNormal || 30;

  const alertasConfig = useMemo<AlertasConfig>(
    () => ({
      ...DEFAULT_ALERTAS_CONFIG,
      ...(settings.alertasConfig ?? {}),
    }),
    [settings.alertasConfig]
  );

  const dailySplitDataMemo = useMemo(
    () => ({
      recogidasHuevo,
      cierresRecogida,
      registrosAlimentoDia,
      alertasConfig,
      fechaReferencia: todayISO(),
    }),
    [recogidasHuevo, cierresRecogida, registrosAlimentoDia, alertasConfig]
  );

  // Estado único de Bodega de huevo de toda la granja (con PEPS por lote y alertas de vejez)
  const bodegaEstado = useMemo(
    () =>
      computeBodegaEstado(
        lotes,
        clasificacionesHuevo,
        ventasHuevo,
        otrasSalidasHuevo,
        ajustesBodega,
        salidasHuevo,
        todayISO(),
        settings.diasAlertaVejezHuevo,
        cobrosAbono,
        recogidasHuevo
      ),
    [
      lotes,
      clasificacionesHuevo,
      ventasHuevo,
      otrasSalidasHuevo,
      ajustesBodega,
      salidasHuevo,
      settings.diasAlertaVejezHuevo,
      cobrosAbono,
      recogidasHuevo,
    ]
  );

  const cierreEstadoHoy = useMemo(
    () =>
      computeCierresEstado(
        todayISO(),
        bodegaEstado,
        lotes,
        registrosProduccion,
        clasificacionesHuevo,
        ventasHuevo,
        cobrosAbono,
        cierresDia,
        todayISO(),
        recogidasHuevo
      ),
    [
      bodegaEstado,
      lotes,
      registrosProduccion,
      clasificacionesHuevo,
      ventasHuevo,
      cobrosAbono,
      cierresDia,
      recogidasHuevo,
    ]
  );

  const bodegaManana = useMemo(
    () =>
      computeBodegaParaManana(
        todayISO(),
        bodegaEstado,
        lotes,
        registrosLevante,
        registrosProduccion,
        clasificacionesHuevo,
        pedidosHuevo,
        guiasCustom,
        settings.metodoProyeccionManana,
        huevosPorPanal
      ),
    [
      bodegaEstado,
      lotes,
      registrosLevante,
      registrosProduccion,
      clasificacionesHuevo,
      pedidosHuevo,
      guiasCustom,
      settings.metodoProyeccionManana,
      huevosPorPanal,
    ]
  );

  const categoriasGastoConfig = useMemo(
    () =>
      settings.categoriasGastoConfig && settings.categoriasGastoConfig.length > 0
        ? settings.categoriasGastoConfig
        : DEFAULT_CATEGORIAS_GASTO,
    [settings.categoriasGastoConfig]
  );

  // Estado único de Bodega de concentrado de toda la granja (completamente separada de Bodega de huevo)
  const concentradoEstado = useMemo(
    () =>
      computeConcentradoEstado(
        productosConcentrado,
        movimientosConcentrado,
        registrosLevante,
        registrosProduccion,
        lotes,
        todayISO(),
        registrosAlimentoDia
      ),
    [
      productosConcentrado,
      movimientosConcentrado,
      registrosLevante,
      registrosProduccion,
      lotes,
      registrosAlimentoDia,
    ]
  );

  // Estado resumen de Gastos Generales y recordatorios recurrentes
  const gastosEstado = useMemo(
    () =>
      computeGastosGeneralesEstado({
        gastos: gastosGenerales,
        gastosRecurrentes,
        categoriasConfig: categoriasGastoConfig,
        ventasHuevo,
        hoy: todayISO(),
      }),
    [gastosGenerales, gastosRecurrentes, categoriasGastoConfig, ventasHuevo]
  );

  const concentradoDataMemo = useMemo(
    () => ({
      productos: productosConcentrado,
      movimientos: movimientosConcentrado,
    }),
    [productosConcentrado, movimientosConcentrado]
  );

  const gastosDataMemo = useMemo(
    () => ({
      gastosGenerales,
      categoriasConfig: categoriasGastoConfig,
      lotes,
      allLevanteRecords: registrosLevante,
      allProduccionRecords: registrosProduccion,
    }),
    [gastosGenerales, categoriasGastoConfig, lotes, registrosLevante, registrosProduccion]
  );

  const farmWeightedAvgCostCOP = useMemo(
    () =>
      computeFarmWeightedAvgCostCOP(
        lotes,
        registrosLevante,
        registrosProduccion,
        clasificacionesHuevo,
        salidasHuevo,
        manejos,
        movimientosInventario,
        costosLevante,
        costosProduccion,
        guiasCustom,
        settings.inventarioConfig,
        settings.costosParametros,
        concentradoDataMemo,
        gastosDataMemo,
        dailySplitDataMemo
      ),
    [
      lotes,
      registrosLevante,
      registrosProduccion,
      clasificacionesHuevo,
      salidasHuevo,
      manejos,
      movimientosInventario,
      costosLevante,
      costosProduccion,
      guiasCustom,
      settings.inventarioConfig,
      settings.costosParametros,
      concentradoDataMemo,
      gastosDataMemo,
      dailySplitDataMemo,
    ]
  );

  // Analítica del lote activo (recalculada desde registros primarios + ventas PEPS + concentrado + gastos generales + recogidas)
  const activeAnalytics = useMemo(() => {
    if (!activeLote) return null;
    return computeLoteAnalytics(
      activeLote,
      registrosLevante,
      registrosProduccion,
      clasificacionesHuevo,
      salidasHuevo,
      manejos,
      movimientosInventario,
      costosLevante,
      costosProduccion,
      ventasSemanales,
      guiasCustom,
      settings.inventarioConfig,
      settings.costosParametros,
      ventasHuevo,
      otrasSalidasHuevo,
      bodegaEstado.pepsSalesByLote[activeLote.id] ?? [],
      concentradoDataMemo,
      gastosDataMemo,
      dailySplitDataMemo
    );
  }, [
    activeLote,
    registrosLevante,
    registrosProduccion,
    clasificacionesHuevo,
    salidasHuevo,
    manejos,
    movimientosInventario,
    costosLevante,
    costosProduccion,
    ventasSemanales,
    guiasCustom,
    settings.inventarioConfig,
    settings.costosParametros,
    ventasHuevo,
    otrasSalidasHuevo,
    bodegaEstado.pepsSalesByLote,
    concentradoDataMemo,
    gastosDataMemo,
    dailySplitDataMemo,
  ]);

  const dashboardSalesKpis = useMemo(() => {
    const hoy = todayISO();
    const ventasCalcAll = computeVentasEstado(
      ventasHuevo,
      cobrosAbono,
      hoy,
      settings.diasAlertaCobro
    );
    const cartera = computeCarteraPorCliente(ventasCalcAll, clientesHuevo);
    const porCobrarTotalCOP = cartera.reduce((acc, c) => acc + c.saldoPorCobrarCOP, 0);
    const clientesEnMoraCount = cartera.filter((c) => c.alertaMora).length;

    const activeVentas = ventasHuevo.filter((v) => !v.eliminadoEn && v.estado !== 'anulada');
    const desde7d = addDaysISO(hoy, -6);
    let targetSales = activeVentas.filter((v) => v.fecha >= desde7d && v.fecha <= hoy);
    if (targetSales.length === 0 && activeVentas.length > 0) {
      const latestDate = activeVentas.reduce(
        (max, v) => (v.fecha > max ? v.fecha : max),
        activeVentas[0].fecha
      );
      const desdeLatest = addDaysISO(latestDate, -6);
      targetSales = activeVentas.filter((v) => v.fecha >= desdeLatest && v.fecha <= latestDate);
    }

    return {
      vendidoEstaSemanaCOP: targetSales.reduce((acc, v) => acc + v.totalCobrarCOP, 0),
      huevosVendidosSemana: targetSales.reduce((acc, v) => acc + v.totalHuevos, 0),
      porCobrarTotalCOP,
      clientesEnMoraCount,
    };
  }, [ventasHuevo, cobrosAbono, clientesHuevo, settings.diasAlertaCobro]);

  const deviceSerieLetra = useMemo(
    () =>
      resolveDeviceSeriesLetter({
        dispositivoId: settings.dispositivoId,
        config: settings.facturacionConfig,
        isAdminUser: activeUser.rol === 'Administrador',
        linkedDevices,
        ventas: ventasHuevo,
      }),
    [settings.dispositivoId, settings.facturacionConfig, activeUser.rol, linkedDevices, ventasHuevo]
  );

  const nextFacturaPreview = useMemo(
    () => getNextFacturaNumber(ventasHuevo, settings.facturacionConfig, deviceSerieLetra),
    [ventasHuevo, settings.facturacionConfig, deviceSerieLetra]
  );

  const nextReciboPreview = useMemo(
    () => getNextReciboNumber(cobrosAbono, settings.facturacionConfig, deviceSerieLetra),
    [cobrosAbono, settings.facturacionConfig, deviceSerieLetra]
  );

  const ventasCalculadasAll = useMemo(
    () =>
      computeVentasEstado(
        ventasHuevo,
        cobrosAbono,
        todayISO(),
        settings.diasAlertaCobro,
        { includeAnuladas: true }
      ),
    [ventasHuevo, cobrosAbono, settings.diasAlertaCobro]
  );

  const selectedFacturaCalc = useMemo(
    () =>
      selectedFacturaId
        ? ventasCalculadasAll.find((v) => v.raw.id === selectedFacturaId) ?? null
        : null,
    [selectedFacturaId, ventasCalculadasAll]
  );

  const openFacturaModal = useCallback(
    (ventaId: string | null) => {
      if (!ventaId) {
        setSelectedFacturaId(null);
        setSelectedFacturaBaselineHlc(null);
        return;
      }
      const target = ventasHuevo.find((v) => v.id === ventaId);
      setSelectedFacturaBaselineHlc(target?.actualizadoEn ?? null);
      setSelectedFacturaId(ventaId);
    },
    [ventasHuevo]
  );

  const effectiveLastSyncAt = cloudSyncState.lastSyncedAt || lastSyncedAtState;
  const syncFreshness = useMemo(
    () =>
      evaluateSyncFreshness({
        lastSyncedAt: effectiveLastSyncAt,
        isOnline: isOnlineBrowser,
        nowMs: freshnessNowMs,
      }),
    [effectiveLastSyncAt, isOnlineBrowser, freshnessNowMs]
  );

  const lastModifiersSummary = useMemo<LastModifierSummary[]>(
    () =>
      computeLastModifiersByDataType({
        isAdmin: isAdminRole(activeUser.rol),
        lotes,
        recogidasHuevo,
        clasificacionesHuevo,
        registrosAlimentoDia,
        registrosLevante,
        registrosProduccion,
        otrasSalidasHuevo,
        ajustesBodega,
        cierresDia,
        productosConcentrado,
        movimientosConcentrado,
        clientesHuevo,
        ventasHuevo,
        cobrosAbono,
        preciosCalidad,
        gastosGenerales,
      }),
    [
      activeUser.rol,
      lotes,
      recogidasHuevo,
      clasificacionesHuevo,
      registrosAlimentoDia,
      registrosLevante,
      registrosProduccion,
      otrasSalidasHuevo,
      ajustesBodega,
      cierresDia,
      productosConcentrado,
      movimientosConcentrado,
      clientesHuevo,
      ventasHuevo,
      cobrosAbono,
      preciosCalidad,
      gastosGenerales,
    ]
  );

  const isBodegaSyncReady =
    Boolean(settings.cloudHistoryLoaded) &&
    !backgroundFullSyncing &&
    initialDownloadState.status !== 'downloading' &&
    initialDownloadState.status !== 'error';

  const handleSyncBeforeEggInventorySave = useCallback(async (): Promise<SaldoHuevoCalidad[] | null> => {
    if (typeof navigator !== 'undefined' && !navigator.onLine) return null;
    await reconnectAndCatchUpFromCloud('pre_save', { force: true });
    const [lRows, cRows, vRows, oRows, aRows, sRows, cobRows, recRows, cfg] = await Promise.all([
      db.lotes.toArray(),
      db.clasificacionesHuevo.toArray(),
      db.ventasHuevo.toArray(),
      db.otrasSalidasHuevo.toArray(),
      db.ajustesBodega.toArray(),
      db.salidasHuevo.toArray(),
      db.cobrosAbono.toArray(),
      db.recogidasHuevo.toArray(),
      loadSettings(),
    ]);
    const freshEstado = computeBodegaEstado(
      lRows.filter((l) => !l.eliminadoEn),
      cRows,
      vRows,
      oRows,
      aRows,
      sRows,
      todayISO(),
      cfg.diasAlertaVejezHuevo,
      cobRows,
      recRows
    );
    return freshEstado.saldoActualPorCalidad;
  }, [reconnectAndCatchUpFromCloud]);

  const handleSyncBeforeCierreSave = useCallback(async (): Promise<boolean> => {
    if (typeof navigator !== 'undefined' && !navigator.onLine) return false;
    const maxHlc = <T extends SyncMeta>(rows: T[]) =>
      rows.reduce((m, r) => (r.actualizadoEn > m ? r.actualizadoEn : m), '');
    const sigBefore = `${clasificacionesHuevo.length}-${ventasHuevo.length}-${otrasSalidasHuevo.length}-${ajustesBodega.length}-${recogidasHuevo.length}-${cierresDia.length}-${maxHlc(clasificacionesHuevo)}-${maxHlc(ventasHuevo)}`;
    await reconnectAndCatchUpFromCloud('pre_save', { force: true });
    const [cRows, vRows, oRows, aRows, recRows, cieRows] = await Promise.all([
      db.clasificacionesHuevo.toArray(),
      db.ventasHuevo.toArray(),
      db.otrasSalidasHuevo.toArray(),
      db.ajustesBodega.toArray(),
      db.recogidasHuevo.toArray(),
      db.cierresDia.toArray(),
    ]);
    const sigAfter = `${cRows.length}-${vRows.length}-${oRows.length}-${aRows.length}-${recRows.length}-${cieRows.length}-${maxHlc(cRows)}-${maxHlc(vRows)}`;
    return sigBefore !== sigAfter;
  }, [
    ajustesBodega.length,
    cierresDia.length,
    clasificacionesHuevo,
    otrasSalidasHuevo.length,
    recogidasHuevo.length,
    reconnectAndCatchUpFromCloud,
    ventasHuevo,
  ]);

  const runWithCloudConflictGuard = useCallback(
    async (params: {
      tabla: SyncTableName;
      recordId: string;
      recordLabel: string;
      localRecord: Record<string, unknown>;
      baselineActualizadoEn?: string | null;
      onCommit: () => Promise<void>;
      onAfterAdopt?: () => void;
    }): Promise<boolean> => {
      const conflict = await checkCloudRecordConflict({
        farmId: settings.granjaId,
        tableName: params.tabla,
        recordId: params.recordId,
        localRecord: params.localRecord,
        baselineActualizadoEn: params.baselineActualizadoEn,
        currentUid: firebaseUser?.uid ?? settings.cachedAuthUid ?? null,
        currentAuthorName: activeUser.nombre,
        isAdmin: isAdminRole(activeUser.rol),
      });

      if (conflict.hasConflict && conflict.remoteDoc) {
        setPendingConflict({
          tabla: params.tabla,
          recordId: params.recordId,
          recordLabel: params.recordLabel,
          remoteAutor: conflict.remoteAutor || 'Otra persona',
          remoteUpdatedAtLabel: conflict.remoteUpdatedAtLabel || 'Reciente',
          remoteDoc: conflict.remoteDoc,
          changeLines: conflict.changeLines ?? [],
          showDiff: false,
          resolving: false,
          onForceSave: params.onCommit,
          onAfterAdopt: params.onAfterAdopt,
        });
        return false;
      }

      await params.onCommit();
      return true;
    },
    [
      activeUser.nombre,
      activeUser.rol,
      firebaseUser?.uid,
      settings.cachedAuthUid,
      settings.granjaId,
    ]
  );

  const avesEncasetadasByLote = useMemo(() => {
    const map: Record<string, number> = {};
    for (const l of lotes) {
      const an = computeLoteAnalytics(l, registrosLevante, [], [], []);
      map[l.id] = an.avesEncasetadas;
    }
    return map;
  }, [lotes, registrosLevante]);

  const historialPorRegistro = useMemo(() => {
    const isAdmin = activeUser.rol === 'Administrador';
    const map: Record<string, HistorialCambio[]> = {};
    for (const h of historialCambios) {
      if (h.eliminadoEn) continue;
      if (!isAdmin && h.contieneDinero) continue;
      const key = h.registroId;
      if (!key) continue;
      if (!map[key]) map[key] = [];
      map[key].push(h);
    }
    return map;
  }, [historialCambios, activeUser.rol]);

  const stampSyncMeta = useCallback(
    <T extends SyncMeta>(
      rec: T,
      prev?: (SyncMeta & Record<string, unknown>) | null
    ): T => {
      const actorClean = cleanNombrePersona(activeUser.nombre) || activeUser.nombre;
      if (prev && !prev.eliminadoEn) {
        return {
          ...rec,
          creadoPor: prev.creadoPor || rec.creadoPor || cleanNombrePersona(prev.autor) || actorClean,
          editadoPor: actorClean,
          editadoEn: new Date().toISOString(),
        };
      }
      return {
        ...rec,
        creadoPor: rec.creadoPor || actorClean,
        editadoPor: rec.editadoPor ?? null,
        editadoEn: rec.editadoEn ?? null,
      };
    },
    [activeUser.nombre]
  );

  const recordHistorialCambio = useCallback(
    async (
      tabla: SyncTableName,
      accion: HistorialCambioAccion,
      record: Record<string, unknown>,
      prevRecord?: Record<string, unknown> | null
    ) => {
      const draft = buildHistorialCambioDraft({
        tabla,
        accion,
        record,
        prevRecord,
        context: {
          lotes,
          productosConcentrado,
          clientes: clientesHuevo,
          ventas: ventasHuevo,
          categoriasGasto: categoriasGastoConfig,
        },
      });
      if (!draft) return;

      const nowISO = new Date().toISOString();
      const nowLocal = new Date();
      const horaHHmm = `${String(nowLocal.getHours()).padStart(2, '0')}:${String(
        nowLocal.getMinutes()
      ).padStart(2, '0')}`;
      const actorClean = cleanNombrePersona(activeUser.nombre) || activeUser.nombre;
      const entry: HistorialCambio = {
        id: generateUUID(),
        granjaId: settings.granjaId,
        dispositivoId: settings.dispositivoId,
        creadoEn: nowISO,
        actualizadoEn: nextHlc(settings.dispositivoId),
        eliminadoEn: null,
        autor: `${actorClean} (${activeUser.rol})`,
        creadoPor: actorClean,
        editadoPor: null,
        editadoEn: null,
        fecha: todayISO(),
        hora: horaHHmm,
        fechaHoraISO: nowISO,
        autorNombre: actorClean,
        autorRol: activeUser.rol,
        autorUid: firebaseUser?.uid || settings.cachedAuthUid || activeUser.id,
        accion,
        tipoDato: draft.tipoDato,
        registroTabla: tabla,
        registroId: String(record.id ?? prevRecord?.id ?? ''),
        loteId: draft.loteId,
        loteNombre: draft.loteNombre,
        resumenCorto: draft.resumenCorto,
        detalleCompleto: draft.detalleCompleto,
        valorAnterior: draft.valorAnterior,
        valorNuevo: draft.valorNuevo,
        contieneDinero: draft.contieneDinero,
      };
      await db.historialCambios.put(entry);
      void queueCloudSyncMutation('historialCambios', entry.id, settings.granjaId, 'upsert');
    },
    [
      activeUser.id,
      activeUser.nombre,
      activeUser.rol,
      categoriasGastoConfig,
      clientesHuevo,
      firebaseUser?.uid,
      lotes,
      productosConcentrado,
      settings.cachedAuthUid,
      settings.dispositivoId,
      settings.granjaId,
      ventasHuevo,
    ]
  );

  // Helpers genéricos de guardado con Undo, borrado lógico y cola de sincronización nube
  const putSyncRecord = useCallback(
    async <T extends SyncMeta>(
      tabla: SyncTableName,
      rec: T,
      undoLabel?: string,
      silent = false
    ) => {
      const prev = (await db.table(tabla).get(rec.id)) as (SyncMeta & Record<string, unknown>) | undefined;
      const stampedRec = stampSyncMeta(rec, prev);
      await db.table(tabla).put(stampedRec);
      void queueCloudSyncMutation(tabla, stampedRec.id, stampedRec.granjaId || settings.granjaId, 'upsert');
      await recordHistorialCambio(
        tabla,
        prev && !prev.eliminadoEn ? 'edito' : 'creo',
        stampedRec as unknown as Record<string, unknown>,
        prev ?? null
      );
      if (
        (tabla === 'registrosLevante' ||
          tabla === 'registrosProduccion' ||
          tabla === 'clasificacionesHuevo') &&
        'loteId' in stampedRec &&
        typeof (stampedRec as unknown as { loteId?: unknown }).loteId === 'string'
      ) {
        void syncResumenesSemanaForLote(
          (stampedRec as unknown as { loteId: string }).loteId,
          settings,
          `${activeUser.nombre} (${activeUser.rol})`
        );
      }
      await reloadAllFromDexie(settings);
      if (!silent && undoLabel) {
        showToast(undoLabel, {
          tabla,
          prevRecord: prev ?? null,
          newRecordId: stampedRec.id,
          label: undoLabel,
        });
      }
    },
    [
      activeUser.nombre,
      activeUser.rol,
      recordHistorialCambio,
      reloadAllFromDexie,
      settings,
      showToast,
      stampSyncMeta,
    ]
  );

  const softDeleteSyncRecord = useCallback(
    async (tabla: SyncTableName, id: string, label: string) => {
      const prev = (await db.table(tabla).get(id)) as (SyncMeta & Record<string, unknown>) | undefined;
      if (!prev) return;
      const now = new Date().toISOString();
      const deleted = {
        ...prev,
        eliminadoEn: now,
        actualizadoEn: nextHlc(settings.dispositivoId),
        dispositivoId: settings.dispositivoId,
        autor: `${activeUser.nombre} (${activeUser.rol})`,
      };
      await db.table(tabla).put(deleted);
      void queueCloudSyncMutation(tabla, id, prev.granjaId || settings.granjaId, 'delete');
      await recordHistorialCambio(tabla, 'elimino', deleted, prev);
      const loteId = typeof prev.loteId === 'string' ? prev.loteId : null;
      if (
        loteId &&
        (tabla === 'registrosAlimentoDia' ||
          tabla === 'registrosLevante' ||
          tabla === 'registrosProduccion' ||
          tabla === 'clasificacionesHuevo' ||
          tabla === 'recogidasHuevo' ||
          tabla === 'cierresRecogida')
      ) {
        void syncResumenesSemanaForLote(
          loteId,
          settings,
          `${activeUser.nombre} (${activeUser.rol})`
        );
      }
      await reloadAllFromDexie(settings);
      showToast(label, {
        tabla,
        prevRecord: prev,
        newRecordId: id,
        label,
      });
    },
    [activeUser, recordHistorialCambio, reloadAllFromDexie, settings, showToast]
  );

  // Evalúa alertas productivas (caída de postura, bajo guía, consumo y mortalidad) y dispara notificación del navegador si está activa
  const syncAlertasProductivasForDates = useCallback(
    async (targetLoteId: string, datesToCheck: string[], cfgOverride?: AppSettings) => {
      const uniqueDates = Array.from(new Set(datesToCheck.filter(Boolean)));
      if (uniqueDates.length === 0) return;

      const curCfg = cfgOverride ?? settings;
      const alCfg: AlertasConfig = {
        ...DEFAULT_ALERTAS_CONFIG,
        ...(curCfg.alertasConfig ?? {}),
      };
      const [
        loteRow,
        levAll,
        prodAll,
        clasAll,
        recAll,
        cieAll,
        aliAll,
        guiasAll,
        alertasAll,
      ] = await Promise.all([
        db.lotes.get(targetLoteId),
        db.registrosLevante.toArray(),
        db.registrosProduccion.toArray(),
        db.clasificacionesHuevo.toArray(),
        db.recogidasHuevo.toArray(),
        db.cierresRecogida.toArray(),
        db.registrosAlimentoDia.toArray(),
        db.guiasGeneticas.toArray(),
        db.alertasProductivas.toArray(),
      ]);
      if (!loteRow || loteRow.eliminadoEn) return;

      const hoy = todayISO();
      const analytics = computeLoteAnalytics(
        loteRow,
        levAll,
        prodAll,
        clasAll,
        [],
        [],
        [],
        [],
        [],
        [],
        guiasAll,
        curCfg.inventarioConfig,
        curCfg.costosParametros,
        [],
        [],
        undefined,
        undefined,
        undefined,
        {
          recogidasHuevo: recAll,
          cierresRecogida: cieAll,
          registrosAlimentoDia: aliAll,
          alertasConfig: alCfg,
          fechaReferencia: hoy,
        }
      );

      const nowISO = new Date().toISOString();
      const toPut: AlertaProductiva[] = [];
      const newlyTriggered: AlertaProductiva[] = [];

      for (const fechaTarget of uniqueDates) {
        const candidatos = evaluateAlertasProductivasForLote({
          lote: loteRow,
          fecha: fechaTarget,
          produccionDias: analytics.produccionDias,
          levanteDias: analytics.levanteDias,
          cierresRecogida: cieAll,
          guiasCustom: guiasAll,
          alertasConfig: alCfg,
          fechaHoy: hoy,
        });

        const candByTipo = new Map(candidatos.map((c) => [c.tipo, c]));

        for (const cand of candidatos) {
          const alertId = `alerta-${targetLoteId}-${fechaTarget}-${cand.tipo}`;
          const existing = alertasAll.find((a) => a.id === alertId);
          if (existing && !existing.eliminadoEn) {
            if (existing.estado === 'atendida') continue;
            const changed =
              existing.nivel !== cand.nivel ||
              Math.abs(existing.valorActual - cand.valorActual) > 0.05 ||
              existing.caidaPuntos !== cand.caidaPuntos;
            if (changed) {
              toPut.push({
                ...existing,
                nivel: cand.nivel,
                valorActual: cand.valorActual,
                valorBase10d: cand.valorBase10d,
                valorEsperado: cand.valorEsperado,
                valorGuia: cand.valorGuia,
                caidaPuntos: cand.caidaPuntos,
                desviacionPct: cand.desviacionPct,
                diasBaseUsados: cand.diasBaseUsados,
                actualizadoEn: nextHlc(curCfg.dispositivoId),
              });
            }
          } else {
            const nueva: AlertaProductiva = {
              id: alertId,
              granjaId: curCfg.granjaId,
              dispositivoId: curCfg.dispositivoId,
              creadoEn: nowISO,
              actualizadoEn: nextHlc(curCfg.dispositivoId),
              eliminadoEn: null,
              autor: 'Sistema Ecohuevos',
              loteId: targetLoteId,
              fecha: fechaTarget,
              tipo: cand.tipo,
              nivel: cand.nivel,
              estado: 'activa',
              valorActual: cand.valorActual,
              valorBase10d: cand.valorBase10d,
              valorEsperado: cand.valorEsperado,
              valorGuia: cand.valorGuia,
              caidaPuntos: cand.caidaPuntos,
              desviacionPct: cand.desviacionPct,
              diasBaseUsados: cand.diasBaseUsados,
              checklist: {},
              accionTomada: '',
              accionFecha: undefined,
              accionResponsable: '',
              seguimientoResultado: 'en_monitoreo',
            };
            toPut.push(nueva);
            newlyTriggered.push(nueva);
          }
        }

        // Si un día tenía alerta activa sin revisión ni marcas y el conteo fue corregido, limpiar
        const existingDateAlerts = alertasAll.filter(
          (a) =>
            !a.eliminadoEn &&
            a.loteId === targetLoteId &&
            a.fecha === fechaTarget &&
            a.estado === 'activa'
        );
        for (const oldA of existingDateAlerts) {
          if (candByTipo.has(oldA.tipo)) continue;
          const hasChecks = Object.values(oldA.checklist ?? {}).some(Boolean);
          if (!hasChecks && !oldA.accionTomada) {
            toPut.push({
              ...oldA,
              eliminadoEn: nowISO,
              actualizadoEn: nextHlc(curCfg.dispositivoId),
            });
          }
        }
      }

      if (toPut.length > 0) {
        await db.alertasProductivas.bulkPut(toPut);
        for (const al of toPut) {
          void queueCloudSyncMutation(
            'alertasProductivas',
            al.id,
            curCfg.granjaId,
            al.eliminadoEn ? 'delete' : 'upsert'
          );
        }
        await reloadAllFromDexie(curCfg);
      }

      if (
        newlyTriggered.length > 0 &&
        alCfg.notificacionesNavegadorActivas &&
        typeof Notification !== 'undefined' &&
        Notification.permission === 'granted'
      ) {
        try {
          const primera = newlyTriggered[0];
          const titulo =
            primera.nivel === 'rojo'
              ? `Alerta roja en ${loteRow.numeroLote}`
              : `Alerta amarilla en ${loteRow.numeroLote}`;
          const cuerpo =
            primera.tipo === 'caida_postura'
              ? `Caída de ${formatNumber(primera.caidaPuntos ?? 0, 1)} pts en postura (hoy ${formatNumber(
                  primera.valorActual,
                  1
                )} %).`
              : primera.tipo === 'bajo_guia'
              ? `Postura bajo guía: ${formatNumber(primera.valorActual, 1)} % hoy.`
              : primera.tipo === 'consumo_alimento'
              ? `Caída en consumo de alimento (${formatNumber(primera.desviacionPct ?? 0, 1)} %).`
              : `Mortalidad diaria alta en Galpón ${loteRow.numeroGalpon}.`;
          new Notification(titulo, { body: cuerpo, icon: '/pwa-192x192.png' });
        } catch {
          // Ignorar errores de Notification en contextos restringidos
        }
      }
    },
    [reloadAllFromDexie, settings]
  );

  // Revisa cierre automático por hora límite al iniciar y cada minuto mientras la app está abierta
  useEffect(() => {
    if (!ready || lotes.length === 0) return;
    const checkAll = () => {
      const hoy = todayISO();
      const ayer = addDaysISO(hoy, -1);
      for (const l of lotes) {
        void syncAlertasProductivasForDates(l.id, [hoy, ayer]);
      }
    };
    checkAll();
    const timer = setInterval(checkAll, 60000);
    return () => clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, lotes.length, alertasConfig.horaCierreRecogidas]);

  const computeAvesVivasParaFecha = useCallback(
    async (loteId: string, fecha: string): Promise<number> => {
      const [loteRow, levAll, prodAll] = await Promise.all([
        db.lotes.get(loteId),
        db.registrosLevante.toArray(),
        db.registrosProduccion.toArray(),
      ]);
      if (!loteRow) return 0;
      const pDays = prodAll
        .filter((p) => !p.eliminadoEn && p.loteId === loteId && p.fecha <= fecha)
        .sort((a, b) => a.fecha.localeCompare(b.fecha));
      const lDays = levAll
        .filter((l) => !l.eliminadoEn && l.loteId === loteId && l.fecha <= fecha)
        .sort((a, b) => a.fecha.localeCompare(b.fecha));
      let aves =
        loteRow.avesEncasetadasManual && loteRow.avesEncasetadasManual > 0
          ? loteRow.avesEncasetadasManual
          : loteRow.pollitasRecibidas;
      for (const r of lDays) {
        aves = Math.max(0, aves - r.mortalidad - r.seleccion - r.avesVendidasTrasladadas);
      }
      if (loteRow.avesEncasetadasManual && loteRow.avesEncasetadasManual > 0) {
        aves = loteRow.avesEncasetadasManual;
      }
      for (const r of pDays) {
        aves = Math.max(
          0,
          aves - r.mortalidad - r.seleccion - r.avesVendidasTrasladadas - r.descarteCantidad
        );
      }
      return aves;
    },
    []
  );

  const handleSaveRecogida = useCallback(
    async (
      rec: RecogidaHuevo
    ): Promise<{ alertaRojaMsg: string | null; alertaAmarillaMsg: string | null }> => {
      const prev = (await db.recogidasHuevo.get(rec.id)) as
        | (SyncMeta & Record<string, unknown>)
        | undefined;
      const allDay = await db.recogidasHuevo
        .filter(
          (r) =>
            !r.eliminadoEn && r.loteId === rec.loteId && r.fecha === rec.fecha && r.id !== rec.id
        )
        .toArray();
      const prevSum = allDay.reduce((acc, r) => acc + Math.max(0, Math.round(r.cantidad || 0)), 0);
      const totalDia = prevSum + Math.max(0, Math.round(rec.cantidad || 0));
      const avesVivas = await computeAvesVivasParaFecha(rec.loteId, rec.fecha);
      const val = validateRecogidaVsAvesVivas({
        cantidadNueva: rec.cantidad,
        totalDiaConNueva: totalDia,
        avesVivas,
      });

      const recFinal = stampSyncMeta<RecogidaHuevo>(
        {
          ...rec,
          porVerificar: val.supera100Dia,
          verificadoConfirmado: val.supera100Dia ? false : rec.verificadoConfirmado,
          verificadoNota: val.supera100Dia ? '' : rec.verificadoNota ?? '',
        },
        prev
      );

      const extraOps: UndoExtraOp[] = [];
      const siblingUpdates: RecogidaHuevo[] = [];
      for (const sib of allDay) {
        if (Boolean(sib.porVerificar) !== val.supera100Dia) {
          extraOps.push({
            tabla: 'recogidasHuevo',
            prevRecord: sib as unknown as SyncMeta & Record<string, unknown>,
            newRecordId: sib.id,
          });
          siblingUpdates.push({
            ...sib,
            porVerificar: val.supera100Dia,
            actualizadoEn: nextHlc(settings.dispositivoId),
          });
        }
      }

      await db.recogidasHuevo.bulkPut([recFinal, ...siblingUpdates]);
      void queueCloudSyncMutation('recogidasHuevo', recFinal.id, settings.granjaId, 'upsert');
      await recordHistorialCambio(
        'recogidasHuevo',
        prev && !prev.eliminadoEn ? 'edito' : 'creo',
        recFinal as unknown as Record<string, unknown>,
        prev ?? null
      );
      for (const sib of siblingUpdates) {
        void queueCloudSyncMutation('recogidasHuevo', sib.id, settings.granjaId, 'upsert');
      }
      void syncResumenesSemanaForLote(
        recFinal.loteId,
        settings,
        `${activeUser.nombre} (${activeUser.rol})`
      );
      await reloadAllFromDexie(settings);
      showToast(
        prev ? 'Recogida actualizada.' : `Recogida guardada (${recFinal.cantidad} huevos).`,
        {
          tabla: 'recogidasHuevo',
          prevRecord: prev ?? null,
          newRecordId: recFinal.id,
          label: prev ? 'Recogida actualizada.' : 'Recogida guardada.',
          extraOps,
        }
      );
      if (!prev) {
        triggerEggDrop(`+${recFinal.cantidad} huevos recogidos`);
      }

      if (
        isDiaRecogidaCerrado({
          loteId: recFinal.loteId,
          fecha: recFinal.fecha,
          cierresRecogida,
          alertasConfig,
        })
      ) {
        await syncAlertasProductivasForDates(recFinal.loteId, [recFinal.fecha]);
      }

      return {
        alertaRojaMsg: val.alertaRojaMsg,
        alertaAmarillaMsg: val.alertaAmarillaMsg,
      };
    },
    [
      activeUser.nombre,
      activeUser.rol,
      alertasConfig,
      cierresRecogida,
      computeAvesVivasParaFecha,
      recordHistorialCambio,
      reloadAllFromDexie,
      settings,
      showToast,
      stampSyncMeta,
      syncAlertasProductivasForDates,
      triggerEggDrop,
    ]
  );

  const handleDeleteRecogida = useCallback(
    async (id: string) => {
      const prev = await db.recogidasHuevo.get(id);
      if (!prev) return;
      const nowISO = new Date().toISOString();
      const deleted: RecogidaHuevo = {
        ...prev,
        eliminadoEn: nowISO,
        actualizadoEn: nextHlc(settings.dispositivoId),
        dispositivoId: settings.dispositivoId,
        autor: `${activeUser.nombre} (${activeUser.rol})`,
      };

      const remaining = await db.recogidasHuevo
        .filter(
          (r) => !r.eliminadoEn && r.loteId === prev.loteId && r.fecha === prev.fecha && r.id !== id
        )
        .toArray();
      const remainingSum = remaining.reduce(
        (acc, r) => acc + Math.max(0, Math.round(r.cantidad || 0)),
        0
      );
      const avesVivas = await computeAvesVivasParaFecha(prev.loteId, prev.fecha);
      const stillExceeds = avesVivas > 0 && remainingSum > avesVivas;

      const extraOps: UndoExtraOp[] = [];
      const siblingUpdates: RecogidaHuevo[] = [];
      for (const sib of remaining) {
        if (Boolean(sib.porVerificar) !== stillExceeds) {
          extraOps.push({
            tabla: 'recogidasHuevo',
            prevRecord: sib as unknown as SyncMeta & Record<string, unknown>,
            newRecordId: sib.id,
          });
          siblingUpdates.push({
            ...sib,
            porVerificar: stillExceeds,
            actualizadoEn: nextHlc(settings.dispositivoId),
          });
        }
      }

      await db.recogidasHuevo.bulkPut([deleted, ...siblingUpdates]);
      void queueCloudSyncMutation('recogidasHuevo', deleted.id, settings.granjaId, 'delete');
      await recordHistorialCambio(
        'recogidasHuevo',
        'elimino',
        deleted as unknown as Record<string, unknown>,
        prev as unknown as Record<string, unknown>
      );
      for (const sib of siblingUpdates) {
        void queueCloudSyncMutation('recogidasHuevo', sib.id, settings.granjaId, 'upsert');
      }
      void syncResumenesSemanaForLote(
        prev.loteId,
        settings,
        `${activeUser.nombre} (${activeUser.rol})`
      );
      await reloadAllFromDexie(settings);
      showToast('Recogida eliminada.', {
        tabla: 'recogidasHuevo',
        prevRecord: prev as unknown as SyncMeta & Record<string, unknown>,
        newRecordId: id,
        label: 'Recogida eliminada.',
        extraOps,
      });

      if (
        isDiaRecogidaCerrado({
          loteId: prev.loteId,
          fecha: prev.fecha,
          cierresRecogida,
          alertasConfig,
        })
      ) {
        await syncAlertasProductivasForDates(prev.loteId, [prev.fecha]);
      }
    },
    [
      activeUser.nombre,
      activeUser.rol,
      alertasConfig,
      cierresRecogida,
      computeAvesVivasParaFecha,
      recordHistorialCambio,
      reloadAllFromDexie,
      settings,
      showToast,
      syncAlertasProductivasForDates,
    ]
  );

  const handleConfirmarPorVerificar = useCallback(
    async (loteId: string, fecha: string, nota: string) => {
      const cleanNota = nota.trim();
      if (!cleanNota) return;
      const rows = await db.recogidasHuevo
        .filter((r) => !r.eliminadoEn && r.loteId === loteId && r.fecha === fecha)
        .toArray();
      if (rows.length === 0) return;

      const nowISO = new Date().toISOString();
      const updated = rows.map((r) =>
        stampSyncMeta<RecogidaHuevo>(
          {
            ...r,
            porVerificar: false,
            verificadoConfirmado: true,
            verificadoNota: cleanNota,
            verificadoPor: `${activeUser.nombre} (${activeUser.rol})`,
            verificadoEn: nowISO,
            actualizadoEn: nextHlc(settings.dispositivoId),
          },
          r as unknown as SyncMeta & Record<string, unknown>
        )
      );
      await db.recogidasHuevo.bulkPut(updated);
      for (let i = 0; i < updated.length; i++) {
        const u = updated[i];
        const prevRow = rows[i];
        void queueCloudSyncMutation('recogidasHuevo', u.id, settings.granjaId, 'upsert');
        if (!prevRow.verificadoConfirmado) {
          await recordHistorialCambio(
            'recogidasHuevo',
            'edito',
            u as unknown as Record<string, unknown>,
            prevRow as unknown as Record<string, unknown>
          );
        }
      }
      await reloadAllFromDexie(settings);
      showToast('Conteo confirmado con nota. Ya cuenta para promedios y alertas.');
      await syncAlertasProductivasForDates(loteId, [fecha]);
    },
    [
      activeUser.nombre,
      activeUser.rol,
      recordHistorialCambio,
      reloadAllFromDexie,
      settings,
      showToast,
      stampSyncMeta,
      syncAlertasProductivasForDates,
    ]
  );

  const handleCerrarRecogidasDia = useCallback(
    async (loteId: string, fecha: string) => {
      const id = `cierre-${loteId}-${fecha}`;
      const existing = await db.cierresRecogida.get(id);
      const nowISO = new Date().toISOString();
      const hora = new Date().toTimeString().slice(0, 5);
      const cierre = stampSyncMeta<CierreRecogidaLote>(
        {
          id,
          granjaId: settings.granjaId,
          dispositivoId: settings.dispositivoId,
          creadoEn: existing?.creadoEn ?? nowISO,
          actualizadoEn: nextHlc(settings.dispositivoId),
          eliminadoEn: null,
          autor: `${activeUser.nombre} (${activeUser.rol})`,
          loteId,
          fecha,
          cerrado: true,
          cerradoHora: hora,
          cerradoPor: `${activeUser.nombre} (${activeUser.rol})`,
          cerradoEn: nowISO,
        },
        existing as unknown as (SyncMeta & Record<string, unknown>) | undefined
      );
      await db.cierresRecogida.put(cierre);
      void queueCloudSyncMutation('cierresRecogida', cierre.id, settings.granjaId, 'upsert');
      await recordHistorialCambio(
        'cierresRecogida',
        existing && !existing.eliminadoEn ? 'edito' : 'creo',
        cierre as unknown as Record<string, unknown>,
        (existing as unknown as Record<string, unknown>) ?? null
      );
      void syncResumenesSemanaForLote(
        loteId,
        settings,
        `${activeUser.nombre} (${activeUser.rol})`
      );
      await reloadAllFromDexie(settings);
      await syncAlertasProductivasForDates(loteId, [fecha]);
      showToast('Recogidas del día terminadas. Postura definitiva evaluada.');
    },
    [
      activeUser.nombre,
      activeUser.rol,
      recordHistorialCambio,
      reloadAllFromDexie,
      settings,
      showToast,
      stampSyncMeta,
      syncAlertasProductivasForDates,
    ]
  );

  const handleSaveAlimentoDia = useCallback(
    async (
      rec: RegistroAlimentoDia,
      baselineActualizadoEn?: string | null
    ): Promise<boolean> => {
      const normalized: RegistroAlimentoDia = {
        ...rec,
        id: `${rec.loteId}_${rec.fecha}`,
      };
      const commit = async () => {
        await putSyncRecord(
          'registrosAlimentoDia',
          normalized,
          'Alimento y agua del día guardados.'
        );
        void syncResumenesSemanaForLote(
          normalized.loteId,
          settings,
          `${activeUser.nombre} (${activeUser.rol})`
        );
        await syncAlertasProductivasForDates(normalized.loteId, [normalized.fecha]);
      };

      return runWithCloudConflictGuard({
        tabla: 'registrosAlimentoDia',
        recordId: normalized.id,
        recordLabel: `Alimento y agua (${normalized.fecha})`,
        localRecord: normalized as unknown as Record<string, unknown>,
        baselineActualizadoEn,
        onCommit: commit,
      });
    },
    [
      activeUser.nombre,
      activeUser.rol,
      putSyncRecord,
      runWithCloudConflictGuard,
      settings,
      syncAlertasProductivasForDates,
    ]
  );

  const handleDeleteAlimentoDia = useCallback(
    async (id: string) => {
      if (activeUser.rol !== 'Administrador') {
        showToast('Solo el Administrador puede borrar registros.');
        return;
      }
      const prev = await db.registrosAlimentoDia.get(id);
      await softDeleteSyncRecord(
        'registrosAlimentoDia',
        id,
        'Eliminado: alimento y agua del día.'
      );
      if (prev) {
        await syncAlertasProductivasForDates(prev.loteId, [prev.fecha]);
      }
    },
    [activeUser.rol, showToast, softDeleteSyncRecord, syncAlertasProductivasForDates]
  );

  const handleDeleteAvesDia = useCallback(
    async (tipo: 'levante' | 'produccion', id: string) => {
      if (activeUser.rol !== 'Administrador') {
        showToast('Solo el Administrador puede borrar registros.');
        return;
      }
      const tabla = tipo === 'produccion' ? 'registrosProduccion' : 'registrosLevante';
      const prev = await db.table(tabla).get(id);
      await softDeleteSyncRecord(tabla, id, 'Eliminado: registro de aves del día.');
      if (prev && typeof prev.loteId === 'string' && typeof prev.fecha === 'string') {
        await syncAlertasProductivasForDates(prev.loteId, [prev.fecha]);
      }
    },
    [activeUser.rol, showToast, softDeleteSyncRecord, syncAlertasProductivasForDates]
  );

  const handleToggleAlertaChecklist = useCallback(
    async (alertaId: string, itemKey: string) => {
      const existing = await db.alertasProductivas.get(alertaId);
      if (!existing || existing.eliminadoEn) return;
      const nextMap = {
        ...(existing.checklist ?? {}),
        [itemKey]: !(existing.checklist?.[itemKey] ?? false),
      };
      await db.alertasProductivas.put({
        ...existing,
        checklist: nextMap,
        actualizadoEn: nextHlc(settings.dispositivoId),
        dispositivoId: settings.dispositivoId,
      });
      void queueCloudSyncMutation('alertasProductivas', alertaId, settings.granjaId, 'upsert');
      await reloadAllFromDexie(settings);
    },
    [reloadAllFromDexie, settings]
  );

  const handleAtenderAlerta = useCallback(
    async (
      alertaId: string,
      payload: { accionTomada: string; accionFecha: string; accionResponsable: string }
    ) => {
      if (activeUser.rol !== 'Administrador') {
        showToast('Solo el Administrador puede registrar la acción y marcar la alerta como atendida.');
        return;
      }
      const existing = await db.alertasProductivas.get(alertaId);
      if (!existing || existing.eliminadoEn) return;
      await db.alertasProductivas.put({
        ...existing,
        estado: 'atendida',
        accionTomada: payload.accionTomada.trim(),
        accionFecha: payload.accionFecha || todayISO(),
        accionResponsable: payload.accionResponsable.trim() || activeUser.nombre,
        actualizadoEn: nextHlc(settings.dispositivoId),
        dispositivoId: settings.dispositivoId,
      });
      void queueCloudSyncMutation('alertasProductivas', alertaId, settings.granjaId, 'upsert');
      await reloadAllFromDexie(settings);
      showToast('Alerta marcada como atendida. Seguimiento automático de 3 días activo.');
    },
    [activeUser.nombre, activeUser.rol, reloadAllFromDexie, settings, showToast]
  );

  const openFacturaPng = useCallback(
    async (vc: VentaHuevoCalculada) => {
      const clienteTelefono =
        clientesHuevo.find((c) => c.id === vc.raw.clienteId)?.telefono ?? '';
      const receipt = await buildVentaReceiptPng({
        ventaCalc: vc,
        granjaNombre: settings.granjaNombre,
        facturacion: settings.facturacionConfig,
        clienteTelefono,
        huevosPorPanal,
      });
      setActiveReceipt(receipt);
    },
    [clientesHuevo, huevosPorPanal, settings.facturacionConfig, settings.granjaNombre]
  );

  const openAbonoPng = useCallback(
    async (vc: VentaHuevoCalculada, abono: CobroAbono) => {
      const clienteTelefono =
        clientesHuevo.find((c) => c.id === vc.raw.clienteId)?.telefono ?? '';
      const receipt = await buildAbonoReceiptPng({
        ventaCalc: vc,
        abonoActual: abono,
        granjaNombre: settings.granjaNombre,
        facturacion: settings.facturacionConfig,
        clienteTelefono,
      });
      setActiveReceipt(receipt);
    },
    [clientesHuevo, settings.facturacionConfig, settings.granjaNombre]
  );

  const openEstadoCuentaPng = useCallback(
    async (cli: CarteraClienteResumen) => {
      const receipt = await buildEstadoCuentaClientePng({
        clienteResumen: cli,
        granjaNombre: settings.granjaNombre,
        facturacion: settings.facturacionConfig,
        fechaCorte: todayISO(),
      });
      setActiveReceipt(receipt);
    },
    [settings.facturacionConfig, settings.granjaNombre]
  );

  const handleSaveAbono = useCallback(
    async (abono: CobroAbono) => {
      const commitAbono = async () => {
        const [latestAbonos, latestVenta] = await Promise.all([
          db.cobrosAbono.toArray(),
          db.ventasHuevo.get(abono.ventaId),
        ]);
        if (!latestVenta || latestVenta.eliminadoEn) {
          showToast('No se encontró la factura seleccionada.');
          return;
        }
        const latestCalc = computeVentasEstado(
          [latestVenta],
          latestAbonos,
          todayISO(),
          settings.diasAlertaCobro,
          { includeAnuladas: true }
        )[0];
        if (!latestCalc) return;
        if (latestCalc.anulada) {
          showToast('No puedes registrar abonos sobre una factura anulada.');
          return;
        }
        if (latestCalc.bloqueadaEdicion) {
          showToast('Esta factura ya está pagada y cerrada. Reábrela si necesitas ajustar.');
          return;
        }
        const val = validateNuevoAbono(latestCalc.saldoPorCobrarCOP, abono.montoCOP);
        if (!val.ok) {
          showToast(val.error || 'No se pudo registrar el abono.');
          return;
        }

        const freshRecibo = await assignReciboNumberTransactional({
          settings,
          autor: `${activeUser.nombre} (${activeUser.rol})`,
          deviceSerieLetra,
          localAbonos: latestAbonos,
        });
        const abonoConRecibo = stampSyncMeta<CobroAbono>({
          ...abono,
          numeroRecibo: freshRecibo.numeroRecibo,
          serieDispositivo: freshRecibo.serieDispositivo,
          numeroPendiente: freshRecibo.numeroPendiente,
        });
        await db.cobrosAbono.put(abonoConRecibo);
        void queueCloudSyncMutation('cobrosAbono', abonoConRecibo.id, settings.granjaId, 'upsert', true);
        await recordHistorialCambio(
          'cobrosAbono',
          'creo',
          abonoConRecibo as unknown as Record<string, unknown>,
          null
        );

        const nuevoSaldo = Math.max(0, latestCalc.saldoPorCobrarCOP - abonoConRecibo.montoCOP);
        let closedVentaMsg = '';
        if (nuevoSaldo === 0) {
          const closedVenta = stampSyncMeta<VentaHuevo>(
            {
              ...latestVenta,
              estado: 'pagada_cerrada',
              fechaCancelacion: abonoConRecibo.fecha,
              reabiertaEn: null,
              actualizadoEn: nextHlc(settings.dispositivoId),
              dispositivoId: settings.dispositivoId,
              autor: `${activeUser.nombre} (${activeUser.rol})`,
            },
            latestVenta as unknown as SyncMeta & Record<string, unknown>
          );
          await db.ventasHuevo.put(closedVenta);
          void queueCloudSyncMutation('ventasHuevo', latestVenta.id, settings.granjaId, 'upsert', true);
          await recordHistorialCambio(
            'ventasHuevo',
            'edito',
            closedVenta as unknown as Record<string, unknown>,
            latestVenta as unknown as Record<string, unknown>
          );
          closedVentaMsg = ' Factura pagada y cerrada automáticamente.';
        }

        await reloadAllFromDexie(settings);
        showToast(
          abonoConRecibo.numeroPendiente
            ? `Abono guardado (${abonoConRecibo.numeroRecibo}). Se numerará al volver la conexión.${closedVentaMsg}`
            : `Abono N° ${abonoConRecibo.numeroRecibo} guardado.${closedVentaMsg}`
        );

        if (
          activeUser.rol === 'Administrador' &&
          !abonoConRecibo.numeroPendiente &&
          !isPendienteNumero(abonoConRecibo.numeroRecibo)
        ) {
          const updatedAllAbonos = [...latestAbonos, abonoConRecibo];
          const updatedVenta: VentaHuevo =
            nuevoSaldo === 0
              ? { ...latestVenta, estado: 'pagada_cerrada', fechaCancelacion: abonoConRecibo.fecha }
              : latestVenta;
          const updatedCalc = computeVentasEstado(
            [updatedVenta],
            updatedAllAbonos,
            todayISO(),
            settings.diasAlertaCobro,
            { includeAnuladas: true }
          )[0];
          if (updatedCalc) {
            await openAbonoPng(updatedCalc, abonoConRecibo);
          }
        }
      };

      const prevVenta = await db.ventasHuevo.get(abono.ventaId);
      if (prevVenta && !prevVenta.eliminadoEn) {
        await runWithCloudConflictGuard({
          tabla: 'ventasHuevo',
          recordId: prevVenta.id,
          recordLabel: `Factura ${prevVenta.numeroFactura || prevVenta.clienteNombre}`,
          localRecord: {
            ...(prevVenta as unknown as Record<string, unknown>),
            estado: prevVenta.estado || 'pendiente',
          },
          baselineActualizadoEn: selectedFacturaBaselineHlc ?? prevVenta.actualizadoEn,
          onCommit: async () => {
            await runWithCloudConflictGuard({
              tabla: 'cobrosAbono',
              recordId: abono.id,
              recordLabel: `Abono ${abono.fecha}`,
              localRecord: abono as unknown as Record<string, unknown>,
              baselineActualizadoEn: abono.actualizadoEn,
              onCommit: commitAbono,
            });
          },
        });
        return;
      }

      await runWithCloudConflictGuard({
        tabla: 'cobrosAbono',
        recordId: abono.id,
        recordLabel: `Abono ${abono.fecha}`,
        localRecord: abono as unknown as Record<string, unknown>,
        baselineActualizadoEn: abono.actualizadoEn,
        onCommit: commitAbono,
      });
    },
    [
      activeUser.nombre,
      activeUser.rol,
      deviceSerieLetra,
      openAbonoPng,
      recordHistorialCambio,
      reloadAllFromDexie,
      runWithCloudConflictGuard,
      selectedFacturaBaselineHlc,
      settings,
      showToast,
      stampSyncMeta,
    ]
  );

  const handleDeleteAbono = useCallback(
    async (abonoId: string) => {
      const prevAbono = await db.cobrosAbono.get(abonoId);
      if (!prevAbono) return;
      const now = new Date().toISOString();
      const deletedAbono: CobroAbono = {
        ...prevAbono,
        eliminadoEn: now,
        actualizadoEn: nextHlc(settings.dispositivoId),
        dispositivoId: settings.dispositivoId,
        autor: `${activeUser.nombre} (${activeUser.rol})`,
      };

      await runWithCloudConflictGuard({
        tabla: 'cobrosAbono',
        recordId: abonoId,
        recordLabel: `Abono ${prevAbono.numeroRecibo || prevAbono.fecha}`,
        localRecord: deletedAbono as unknown as Record<string, unknown>,
        baselineActualizadoEn: prevAbono.actualizadoEn,
        onCommit: async () => {
          await db.cobrosAbono.put(deletedAbono);
          void queueCloudSyncMutation('cobrosAbono', abonoId, settings.granjaId, 'delete');
          await recordHistorialCambio(
            'cobrosAbono',
            'elimino',
            deletedAbono as unknown as Record<string, unknown>,
            prevAbono as unknown as Record<string, unknown>
          );

          const parentVenta = await db.ventasHuevo.get(prevAbono.ventaId);
          if (parentVenta && !parentVenta.eliminadoEn && parentVenta.estado === 'pagada_cerrada') {
            const remainingAbonos = await db.cobrosAbono
              .filter((a) => !a.eliminadoEn && a.ventaId === parentVenta.id)
              .toArray();
            const recalc = computeVentasEstado(
              [parentVenta],
              remainingAbonos,
              todayISO(),
              settings.diasAlertaCobro,
              { includeAnuladas: true }
            )[0];
            if (recalc && recalc.saldoPorCobrarCOP > 0) {
              const reopenedVenta = stampSyncMeta<VentaHuevo>(
                {
                  ...parentVenta,
                  estado: 'pendiente',
                  fechaCancelacion: null,
                  actualizadoEn: nextHlc(settings.dispositivoId),
                  dispositivoId: settings.dispositivoId,
                  autor: `${activeUser.nombre} (${activeUser.rol})`,
                },
                parentVenta as unknown as SyncMeta & Record<string, unknown>
              );
              await db.ventasHuevo.put(reopenedVenta);
              void queueCloudSyncMutation('ventasHuevo', parentVenta.id, settings.granjaId, 'upsert');
              await recordHistorialCambio(
                'ventasHuevo',
                'edito',
                reopenedVenta as unknown as Record<string, unknown>,
                parentVenta as unknown as Record<string, unknown>
              );
            }
          }

          await reloadAllFromDexie(settings);
          showToast('Abono eliminado.', {
            tabla: 'cobrosAbono',
            prevRecord: prevAbono as unknown as SyncMeta & Record<string, unknown>,
            newRecordId: abonoId,
            label: 'Abono eliminado.',
          });
        },
      });
    },
    [
      activeUser.nombre,
      activeUser.rol,
      recordHistorialCambio,
      reloadAllFromDexie,
      runWithCloudConflictGuard,
      settings,
      showToast,
      stampSyncMeta,
    ]
  );

  const handleAnularFactura = useCallback(
    async (ventaId: string, motivo: string) => {
      if (activeUser.rol !== 'Administrador') {
        showToast('Solo el Administrador puede anular facturas.');
        return;
      }
      const prev = await db.ventasHuevo.get(ventaId);
      if (!prev || prev.eliminadoEn) return;
      const updated = stampSyncMeta<VentaHuevo>(
        {
          ...prev,
          estado: 'anulada',
          motivoAnulacion: motivo.trim(),
          anuladaEn: new Date().toISOString(),
          anuladaPor: `${activeUser.nombre} (${activeUser.rol})`,
          actualizadoEn: nextHlc(settings.dispositivoId),
          dispositivoId: settings.dispositivoId,
          autor: `${activeUser.nombre} (${activeUser.rol})`,
        },
        prev as unknown as SyncMeta & Record<string, unknown>
      );

      await runWithCloudConflictGuard({
        tabla: 'ventasHuevo',
        recordId: ventaId,
        recordLabel: `Factura ${prev.numeroFactura || prev.clienteNombre}`,
        localRecord: updated as unknown as Record<string, unknown>,
        baselineActualizadoEn: selectedFacturaBaselineHlc ?? prev.actualizadoEn,
        onCommit: async () => {
          await db.ventasHuevo.put(updated);
          void queueCloudSyncMutation('ventasHuevo', ventaId, settings.granjaId, 'upsert', true);
          await recordHistorialCambio(
            'ventasHuevo',
            'edito',
            updated as unknown as Record<string, unknown>,
            prev as unknown as Record<string, unknown>
          );
          await reloadAllFromDexie(settings);
          showToast(
            `Factura N° ${prev.numeroFactura || 'S/N'} anulada. Huevos devueltos a Bodega.`
          );
        },
      });
    },
    [
      activeUser.nombre,
      activeUser.rol,
      recordHistorialCambio,
      reloadAllFromDexie,
      runWithCloudConflictGuard,
      selectedFacturaBaselineHlc,
      settings,
      showToast,
      stampSyncMeta,
    ]
  );

  const handleReabrirFactura = useCallback(
    async (ventaId: string, motivo: string) => {
      if (activeUser.rol !== 'Administrador') {
        showToast('Solo el Administrador puede reabrir facturas.');
        return;
      }
      const prev = await db.ventasHuevo.get(ventaId);
      if (!prev || prev.eliminadoEn) return;
      const updated = stampSyncMeta<VentaHuevo>(
        {
          ...prev,
          estado: 'pendiente',
          reabiertaEn: new Date().toISOString(),
          reabiertaPor: `${activeUser.nombre} (${activeUser.rol})`,
          motivoReapertura: motivo.trim(),
          fechaCancelacion: null,
          actualizadoEn: nextHlc(settings.dispositivoId),
          dispositivoId: settings.dispositivoId,
          autor: `${activeUser.nombre} (${activeUser.rol})`,
        },
        prev as unknown as SyncMeta & Record<string, unknown>
      );

      await runWithCloudConflictGuard({
        tabla: 'ventasHuevo',
        recordId: ventaId,
        recordLabel: `Factura ${prev.numeroFactura || prev.clienteNombre}`,
        localRecord: updated as unknown as Record<string, unknown>,
        baselineActualizadoEn: selectedFacturaBaselineHlc ?? prev.actualizadoEn,
        onCommit: async () => {
          await db.ventasHuevo.put(updated);
          void queueCloudSyncMutation('ventasHuevo', ventaId, settings.granjaId, 'upsert', true);
          await recordHistorialCambio(
            'ventasHuevo',
            'edito',
            updated as unknown as Record<string, unknown>,
            prev as unknown as Record<string, unknown>
          );
          await reloadAllFromDexie(settings);
          showToast(`Factura N° ${prev.numeroFactura || 'S/N'} reabierta.`);
        },
      });
    },
    [
      activeUser.nombre,
      activeUser.rol,
      recordHistorialCambio,
      reloadAllFromDexie,
      runWithCloudConflictGuard,
      selectedFacturaBaselineHlc,
      settings,
      showToast,
      stampSyncMeta,
    ]
  );

  const handleUndo = async () => {
    if (!undoEntry) return;
    const ops: UndoExtraOp[] = [
      {
        tabla: undoEntry.tabla,
        prevRecord: undoEntry.prevRecord,
        newRecordId: undoEntry.newRecordId,
      },
      ...(undoEntry.extraOps ?? []),
    ];
    for (const op of ops) {
      const currentBeforeUndo = (await db.table(op.tabla).get(op.newRecordId)) as
        | (SyncMeta & Record<string, unknown>)
        | undefined;
      if (op.prevRecord) {
        const restored = {
          ...op.prevRecord,
          actualizadoEn: nextHlc(settings.dispositivoId),
        };
        await db.table(op.tabla).put(restored);
        void queueCloudSyncMutation(op.tabla, op.newRecordId, settings.granjaId, 'upsert');
        if (currentBeforeUndo) {
          await recordHistorialCambio(op.tabla, 'edito', restored, currentBeforeUndo);
        }
        const loteId = typeof op.prevRecord.loteId === 'string' ? op.prevRecord.loteId : null;
        if (
          loteId &&
          (op.tabla === 'registrosAlimentoDia' ||
            op.tabla === 'registrosLevante' ||
            op.tabla === 'registrosProduccion' ||
            op.tabla === 'clasificacionesHuevo' ||
            op.tabla === 'recogidasHuevo' ||
            op.tabla === 'cierresRecogida')
        ) {
          void syncResumenesSemanaForLote(
            loteId,
            settings,
            `${activeUser.nombre} (${activeUser.rol})`
          );
        }
      } else {
        await db.table(op.tabla).delete(op.newRecordId);
        void queueCloudSyncMutation(op.tabla, op.newRecordId, settings.granjaId, 'delete');
        if (currentBeforeUndo) {
          await recordHistorialCambio(op.tabla, 'elimino', currentBeforeUndo, currentBeforeUndo);
        }
      }
    }
    setUndoEntry(null);
    setToastMsg('Cambio deshecho.');
    await reloadAllFromDexie(settings);
  };

  const exampleDataCount = useMemo(
    () =>
      summarizeDeletionExampleData(
        {
          lotes,
          manejosSanitarios: manejos,
          registrosLevante,
          registrosProduccion,
          clasificacionesHuevo,
          salidasHuevo,
          movimientosInventario,
          costosLevante,
          costosProduccion,
          ventasSemanales,
          clientesHuevo,
          ventasHuevo,
          cobrosAbono,
          otrasSalidasHuevo,
          ajustesBodega,
          cierresDia,
          pedidosHuevo,
          movimientosConcentrado,
          gastosGenerales,
          gastosRecurrentes,
          recogidasHuevo,
          cierresRecogida,
          registrosAlimentoDia,
          alertasProductivas,
        },
        'Administrador'
      ).totalRegistros,
    [
      lotes,
      manejos,
      registrosLevante,
      registrosProduccion,
      clasificacionesHuevo,
      salidasHuevo,
      movimientosInventario,
      costosLevante,
      costosProduccion,
      ventasSemanales,
      clientesHuevo,
      ventasHuevo,
      cobrosAbono,
      otrasSalidasHuevo,
      ajustesBodega,
      cierresDia,
      pedidosHuevo,
      movimientosConcentrado,
      gastosGenerales,
      gastosRecurrentes,
      recogidasHuevo,
      cierresRecogida,
      registrosAlimentoDia,
      alertasProductivas,
    ]
  );

  // Cargar datos de ejemplo (solo Administrador, marcados con esEjemplo = true)
  const handleLoadExample = async () => {
    if (activeUser.rol !== 'Administrador') {
      showToast('Solo el Administrador puede cargar datos de ejemplo.');
      return;
    }
    const bundle = createExampleDataset(settings.granjaId, settings.dispositivoId);
    await db.transaction(
      'rw',
      [
        db.lotes,
        db.manejosSanitarios,
        db.registrosLevante,
        db.registrosProduccion,
        db.clasificacionesHuevo,
        db.salidasHuevo,
        db.movimientosInventario,
        db.costosLevante,
        db.costosProduccion,
        db.ventasSemanales,
        db.clientesHuevo,
        db.preciosCalidad,
        db.ventasHuevo,
        db.cobrosAbono,
        db.otrasSalidasHuevo,
        db.productosConcentrado,
        db.movimientosConcentrado,
        db.gastosGenerales,
        db.gastosRecurrentes,
        db.recogidasHuevo,
        db.cierresRecogida,
        db.registrosAlimentoDia,
        db.alertasProductivas,
      ],
      async () => {
        await db.lotes.bulkPut(bundle.lotes);
        await db.manejosSanitarios.bulkPut(bundle.manejosSanitarios);
        await db.registrosLevante.bulkPut(bundle.registrosLevante);
        await db.registrosProduccion.bulkPut(bundle.registrosProduccion);
        await db.clasificacionesHuevo.bulkPut(bundle.clasificacionesHuevo);
        await db.salidasHuevo.bulkPut(bundle.salidasHuevo);
        await db.movimientosInventario.bulkPut(bundle.movimientosInventario);
        await db.costosLevante.bulkPut(bundle.costosLevante);
        await db.costosProduccion.bulkPut(bundle.costosProduccion);
        await db.ventasSemanales.bulkPut(bundle.ventasSemanales);
        await db.clientesHuevo.bulkPut(bundle.clientesHuevo);
        await db.preciosCalidad.bulkPut(bundle.preciosCalidad);
        await db.ventasHuevo.bulkPut(bundle.ventasHuevo);
        await db.cobrosAbono.bulkPut(bundle.cobrosAbono);
        await db.otrasSalidasHuevo.bulkPut(bundle.otrasSalidasHuevo);
        await db.productosConcentrado.bulkPut(bundle.productosConcentrado);
        await db.movimientosConcentrado.bulkPut(bundle.movimientosConcentrado);
        await db.gastosGenerales.bulkPut(bundle.gastosGenerales);
        await db.gastosRecurrentes.bulkPut(bundle.gastosRecurrentes);
        await db.recogidasHuevo.bulkPut(bundle.recogidasHuevo);
        await db.cierresRecogida.bulkPut(bundle.cierresRecogida);
        await db.registrosAlimentoDia.bulkPut(bundle.registrosAlimentoDia);
        await db.alertasProductivas.bulkPut(bundle.alertasProductivas);
      }
    );
    const queueTable = <T extends { id: string }>(table: SyncTableName, rows: T[]) => {
      for (const r of rows) {
        void queueCloudSyncMutation(table, r.id, settings.granjaId, 'upsert');
      }
    };
    queueTable('lotes', bundle.lotes);
    queueTable('manejosSanitarios', bundle.manejosSanitarios);
    queueTable('registrosLevante', bundle.registrosLevante);
    queueTable('registrosProduccion', bundle.registrosProduccion);
    queueTable('clasificacionesHuevo', bundle.clasificacionesHuevo);
    queueTable('salidasHuevo', bundle.salidasHuevo);
    queueTable('movimientosInventario', bundle.movimientosInventario);
    queueTable('costosLevante', bundle.costosLevante);
    queueTable('costosProduccion', bundle.costosProduccion);
    queueTable('ventasSemanales', bundle.ventasSemanales);
    queueTable('clientesHuevo', bundle.clientesHuevo);
    queueTable('preciosCalidad', bundle.preciosCalidad);
    queueTable('ventasHuevo', bundle.ventasHuevo);
    queueTable('cobrosAbono', bundle.cobrosAbono);
    queueTable('otrasSalidasHuevo', bundle.otrasSalidasHuevo);
    queueTable('productosConcentrado', bundle.productosConcentrado);
    queueTable('movimientosConcentrado', bundle.movimientosConcentrado);
    queueTable('gastosGenerales', bundle.gastosGenerales);
    queueTable('gastosRecurrentes', bundle.gastosRecurrentes);
    queueTable('recogidasHuevo', bundle.recogidasHuevo);
    queueTable('cierresRecogida', bundle.cierresRecogida);
    queueTable('registrosAlimentoDia', bundle.registrosAlimentoDia);
    queueTable('alertasProductivas', bundle.alertasProductivas);

    await db.appMeta.put({
      key: 'bodega_concentrado_migrated_v1',
      value: { verifiedAt: new Date().toISOString(), granjaId: settings.granjaId, exampleSeed: true },
    });
    await db.appMeta.put({
      key: 'recogidas_alimento_migrated_v1',
      value: { migratedAt: new Date().toISOString(), granjaId: settings.granjaId, exampleSeed: true },
    });
    const next = {
      ...settings,
      activeLoteId: settings.activeLoteId || bundle.lotes[0].id,
    };
    await saveSettings(next);
    await reloadAllFromDexie(next);
    showToast('Datos de ejemplo cargados (Lote de prueba).');
  };

  // Ejecutar plan de borrado en lote / día / rango / ejemplo / reinicio (solo Administrador)
  const handleExecuteDeletionPlan = useCallback(
    async (plan: DeletionPlan) => {
      if (activeUser.rol !== 'Administrador') {
        showToast('Solo el Administrador puede borrar datos.');
        return;
      }
      if (plan.totalRegistros === 0 && !plan.resetConsecutivos) {
        showToast('No hay registros seleccionados para borrar.');
        return;
      }

      const [allAlimento, allResumenes] = await Promise.all([
        db.registrosAlimentoDia.toArray(),
        db.resumenesSemana.toArray(),
      ]);

      const augmentedIdsByTable: Partial<Record<SyncTableName, string[]>> = {
        ...plan.idsByTable,
      };

      const deletedLoteIds = new Set(augmentedIdsByTable.lotes ?? []);
      if (deletedLoteIds.size > 0) {
        const resIds = allResumenes
          .filter((r) => deletedLoteIds.has(r.loteId))
          .map((r) => r.id);
        if (resIds.length > 0) {
          augmentedIdsByTable.resumenesSemana = Array.from(
            new Set([...(augmentedIdsByTable.resumenesSemana ?? []), ...resIds])
          );
        }
      }

      // Capturar lotes activos afectados (para recalcular resúmenes semanales y alertas luego del borrado)
      const affectedLotesDates = new Map<string, Set<string>>();
      const markAffected = (loteId?: string, fecha?: string) => {
        if (!loteId || deletedLoteIds.has(loteId)) return;
        const set = affectedLotesDates.get(loteId) ?? new Set<string>();
        if (fecha) set.add(fecha);
        affectedLotesDates.set(loteId, set);
      };
      const delSet = (t: SyncTableName) => new Set(augmentedIdsByTable[t] ?? []);
      recogidasHuevo
        .filter((r) => delSet('recogidasHuevo').has(r.id))
        .forEach((r) => markAffected(r.loteId, r.fecha));
      allAlimento
        .filter((r) => delSet('registrosAlimentoDia').has(r.id))
        .forEach((r) => markAffected(r.loteId, r.fecha));
      registrosLevante
        .filter((r) => delSet('registrosLevante').has(r.id))
        .forEach((r) => markAffected(r.loteId, r.fecha));
      registrosProduccion
        .filter((r) => delSet('registrosProduccion').has(r.id))
        .forEach((r) => markAffected(r.loteId, r.fecha));
      clasificacionesHuevo
        .filter((r) => delSet('clasificacionesHuevo').has(r.id))
        .forEach((r) => markAffected(r.loteId, r.fecha));
      cierresRecogida
        .filter((r) => delSet('cierresRecogida').has(r.id))
        .forEach((r) => markAffected(r.loteId, r.fecha));

      const targetPaths = buildCloudDocPathsFromDeletionPlan(augmentedIdsByTable, {
        registrosAlimentoDia: allAlimento,
      });

      const autor = `${activeUser.nombre} (${activeUser.rol})`;
      setCloudDeleteProgress({ done: 0, total: targetPaths.length });
      try {
        const res = await executeCloudDeletionPlan({
          farmId: settings.granjaId,
          rol: activeUser.rol,
          scope: plan.scope,
          descripcion: plan.resumenTexto,
          resumenConteo: plan.countsByTable,
          idsByTable: augmentedIdsByTable,
          targetPaths,
          resetConsecutivos: Boolean(plan.resetConsecutivos),
          settings,
          autor,
          onProgress: (done, total) => setCloudDeleteProgress({ done, total }),
        });

        for (const [loteId, datesSet] of affectedLotesDates.entries()) {
          await syncResumenesSemanaForLote(loteId, res.nextSettings, autor);
          if (datesSet.size > 0) {
            await syncAlertasProductivasForDates(
              loteId,
              Array.from(datesSet),
              res.nextSettings
            );
          }
        }

        await reloadAllFromDexie(res.nextSettings);
        showToast(
          res.completed
            ? 'Datos eliminados y saldos recalculados.'
            : res.pausedReason || 'Limpieza local lista; reanuda en la nube cuando tengas señal.'
        );
      } finally {
        setCloudDeleteProgress(null);
      }
    },
    [
      activeUser.nombre,
      activeUser.rol,
      clasificacionesHuevo,
      cierresRecogida,
      recogidasHuevo,
      registrosLevante,
      registrosProduccion,
      reloadAllFromDexie,
      settings,
      showToast,
      syncAlertasProductivasForDates,
    ]
  );

  const handleResumeCloudDeletion = useCallback(async () => {
    if (activeUser.rol !== 'Administrador') return;
    const autor = `${activeUser.nombre} (${activeUser.rol})`;
    setCloudDeleteProgress({ done: 0, total: deletionCheckpoint?.remainingPaths.length ?? 0 });
    try {
      const res = await resumePendingCloudDeletion({
        rol: activeUser.rol,
        settings,
        autor,
        onProgress: (done, total) => setCloudDeleteProgress({ done, total }),
      });
      if (!res) {
        await reloadAllFromDexie(settings);
        showToast('No hay borrados pendientes en la nube.');
        return;
      }
      await reloadAllFromDexie(res.nextSettings);
      showToast(
        res.completed
          ? 'Borrado pendiente en la nube completado.'
          : res.pausedReason || 'Aún quedan documentos pendientes por borrar en la nube.'
      );
    } finally {
      setCloudDeleteProgress(null);
    }
  }, [
    activeUser.nombre,
    activeUser.rol,
    deletionCheckpoint?.remainingPaths.length,
    reloadAllFromDexie,
    settings,
    showToast,
  ]);

  const handleDeleteExampleData = useCallback(async () => {
    const plan = summarizeDeletionExampleData(
      {
        lotes,
        manejosSanitarios: manejos,
        registrosLevante,
        registrosProduccion,
        clasificacionesHuevo,
        salidasHuevo,
        movimientosInventario,
        costosLevante,
        costosProduccion,
        ventasSemanales,
        clientesHuevo,
        ventasHuevo,
        cobrosAbono,
        otrasSalidasHuevo,
        ajustesBodega,
        cierresDia,
        pedidosHuevo,
        movimientosConcentrado,
        gastosGenerales,
        gastosRecurrentes,
        recogidasHuevo,
        cierresRecogida,
        registrosAlimentoDia,
        alertasProductivas,
      },
      activeUser.rol
    );
    await handleExecuteDeletionPlan(plan);
  }, [
    activeUser.rol,
    ajustesBodega,
    alertasProductivas,
    cierresDia,
    cierresRecogida,
    clasificacionesHuevo,
    clientesHuevo,
    cobrosAbono,
    costosLevante,
    costosProduccion,
    gastosGenerales,
    gastosRecurrentes,
    handleExecuteDeletionPlan,
    lotes,
    manejos,
    movimientosConcentrado,
    movimientosInventario,
    otrasSalidasHuevo,
    pedidosHuevo,
    recogidasHuevo,
    registrosAlimentoDia,
    registrosLevante,
    registrosProduccion,
    salidasHuevo,
    ventasHuevo,
    ventasSemanales,
  ]);

  // Exportar JSON completo (solo Administrador; contiene datos financieros)
  const handleExportJSON = async () => {
    if (!isAdminRole(activeUser.rol)) {
      showToast('Solo el Administrador puede descargar respaldos.');
      return;
    }
    const adminExport = true;
    const rawLev = await db.registrosLevante.toArray();
    const rawProd = await db.registrosProduccion.toArray();
    const rawMovConc = await db.movimientosConcentrado.toArray();
    const payload = {
      app: 'Ecohuevos',
      version: 5,
      exportedAt: new Date().toISOString(),
      settings,
      usuarios: adminExport ? usuarios : [activeUser],
      lotes: await db.lotes.toArray(),
      manejosSanitarios: await db.manejosSanitarios.toArray(),
      registrosLevante: rawLev,
      registrosProduccion: rawProd,
      clasificacionesHuevo: await db.clasificacionesHuevo.toArray(),
      salidasHuevo: await db.salidasHuevo.toArray(),
      movimientosInventario: await db.movimientosInventario.toArray(),
      costosLevante: await db.costosLevante.toArray(),
      costosProduccion: await db.costosProduccion.toArray(),
      ventasSemanales: await db.ventasSemanales.toArray(),
      guiasGeneticas: await db.guiasGeneticas.toArray(),
      clientesHuevo: await db.clientesHuevo.toArray(),
      preciosCalidad: await db.preciosCalidad.toArray(),
      ventasHuevo: await db.ventasHuevo.toArray(),
      cobrosAbono: await db.cobrosAbono.toArray(),
      otrasSalidasHuevo: await db.otrasSalidasHuevo.toArray(),
      ajustesBodega: await db.ajustesBodega.toArray(),
      cierresDia: await db.cierresDia.toArray(),
      pedidosHuevo: await db.pedidosHuevo.toArray(),
      productosConcentrado: await db.productosConcentrado.toArray(),
      movimientosConcentrado: rawMovConc,
      gastosGenerales: await db.gastosGenerales.toArray(),
      gastosRecurrentes: await db.gastosRecurrentes.toArray(),
      recogidasHuevo: await db.recogidasHuevo.toArray(),
      cierresRecogida: await db.cierresRecogida.toArray(),
      registrosAlimentoDia: await db.registrosAlimentoDia.toArray(),
      alertasProductivas: await db.alertasProductivas.toArray(),
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `ecohuevos-respaldo-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    await handleUpdateSettings({ ultimoRespaldoAt: new Date().toISOString() });
    showToast('Respaldo JSON guardado. Este archivo contiene dinero, guárdalo en un lugar privado.');
  };

  // Abrir comparador de respaldo JSON / Excel contra la nube (solo Administrador, sin pisar datos)
  const handleImportJSON = async (file: File) => {
    if (!isAdminRole(activeUser.rol)) {
      showToast('Solo el Administrador puede importar respaldos.');
      return;
    }
    setBackupRestoreModal({ open: true, file });
  };

  // Exportar Excel (.xlsx)
  const handleExportExcel = async (opts: ExcelExportOptions, tryShare: boolean) => {
    if (!isAdminRole(activeUser.rol)) return;
    const wb = buildExcelWorkbook(
      {
        lotes,
        manejosSanitarios: manejos,
        registrosLevante,
        registrosProduccion,
        clasificacionesHuevo,
        salidasHuevo,
        movimientosInventario,
        costosLevante,
        costosProduccion,
        ventasSemanales,
        guiasGeneticas: guiasCustom,
        inventarioConfig: settings.inventarioConfig,
        costosParametros: settings.costosParametros,
        clientesHuevo,
        preciosCalidad,
        ventasHuevo,
        cobrosAbono,
        otrasSalidasHuevo,
        ajustesBodega,
        cierresDia,
        pedidosHuevo,
        productosConcentrado,
        movimientosConcentrado,
        gastosGenerales,
        categoriasGastoConfig,
        recogidasHuevo,
        cierresRecogida,
        registrosAlimentoDia,
        alertasProductivas,
        alertasConfig,
      },
      opts
    );
    const blob = workbookToBlob(wb);
    const filename = `Ecohuevos-${settings.granjaId}-${new Date().toISOString().slice(0, 10)}.xlsx`;

    if (tryShare) {
      const file = new File([blob], filename, {
        type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      });
      const navShare = navigator as Navigator & { canShare?: (d: ShareData) => boolean };
      if (navShare.share && (!navShare.canShare || navShare.canShare({ files: [file] }))) {
        try {
          await navShare.share({ title: 'Ecohuevos Excel', files: [file] });
          await handleUpdateSettings({ ultimoRespaldoAt: new Date().toISOString() });
          showToast('Excel guardado. Este archivo contiene dinero, guárdalo en un lugar privado.');
          return;
        } catch {
          // Fallback a descarga
        }
      }
    }

    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
    await handleUpdateSettings({ ultimoRespaldoAt: new Date().toISOString() });
    showToast('Excel guardado. Este archivo contiene dinero, guárdalo en un lugar privado.');
  };

  // Importar Excel (.xlsx) abriendo el comparador seguro contra la nube (sin sobrescribir nada)
  const handleImportExcel = async (file: File): Promise<string> => {
    if (!isAdminRole(activeUser.rol)) {
      return 'Solo el Administrador puede importar respaldos.';
    }
    setShowExcelModal(false);
    setBackupRestoreModal({ open: true, file });
    return 'Abriendo comparación del respaldo Excel contra la nube…';
  };

  const handleLoadFullHistory = useCallback(async (): Promise<number> => {
    if (!settings.granjaId) return 0;
    setLoadingFullHistory(true);
    try {
      const loaded = await loadFullFarmHistoryFromCloud(
        settings.granjaId,
        activeUser.rol,
        settings
      );
      const next = { ...settings, cloudHistoryLoaded: true };
      setSettings(next);
      await reloadAllFromDexie(next);
      showToast(`Historial completo cargado (${loaded} registros históricos disponibles).`);
      return loaded;
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'No se pudo cargar el historial completo.');
      return 0;
    } finally {
      setLoadingFullHistory(false);
    }
  }, [activeUser.rol, reloadAllFromDexie, settings, showToast]);

  const handleDownloadAllFromCloud = useCallback(async (): Promise<void> => {
    if (!settings.granjaId) {
      showToast('No hay una granja configurada.');
      return;
    }
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      showToast('Sin conexión a internet. Conéctate para descargar de la nube.');
      return;
    }
    try {
      const dl = await downloadFarmDataFromServer({
        farmId: settings.granjaId,
        rol: activeUser.rol,
        settings,
        replaceLocal: true,
        fullHistory: true,
        timeoutMs: 15000,
      });
      setSettings(dl.nextSettings);
      await reloadAllFromDexie(dl.nextSettings);
      setInitialDownloadState({
        status: 'ready',
        label: 'Descarga completada',
        pct: 100,
        errorMsg: null,
      });
      showToast(
        `Descarga completa: ${dl.lotesCount} lote(s) y ${dl.totalDocs} documentos actualizados.`
      );
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'No se pudieron descargar los datos de la nube.'
      );
    }
  }, [activeUser.rol, reloadAllFromDexie, settings, showToast]);

  const handleClearLocalAndReload = useCallback(async (): Promise<void> => {
    stopRealtimeCloudSync();
    await resetAndDeleteLocalDatabase();
    window.location.reload();
  }, []);

  const handleUnlockPinScreen = (e: React.FormEvent) => {
    e.preventDefault();
    const expected = settings.pinLockCode || '1234';
    if (pinLockInput !== expected) {
      setPinLockError('PIN incorrecto. Verifica los 4 números de bloqueo del teléfono.');
      return;
    }
    setIsPhoneLocked(false);
    setPinLockInput('');
    setPinLockError(null);
  };

  const activeConflictsCount = filterConflictsForRole(
    conflictos.filter((c) => !c.resueltoEn),
    activeUser.rol
  ).length;
  const concentradoAlertCount =
    concentradoEstado.alertaStockMinimoCount + (concentradoEstado.alertaFarmPocosDias ? 1 : 0);
  const sanitaryAlertCount = activeAnalytics
    ? activeAnalytics.manejosCalculados.filter(
        (m) => m.estado === 'vencida' || m.estado === 'alerta_2dias'
      ).length
    : 0;
  const lowStockCount = activeAnalytics ? activeAnalytics.inventarioResumen.alertas.length : 0;

  const alertasActiveLote = useMemo(() => {
    if (!activeLote) return [];
    return alertasProductivas
      .filter((a) => !a.eliminadoEn && a.loteId === activeLote.id)
      .sort((a, b) => b.fecha.localeCompare(a.fecha));
  }, [alertasProductivas, activeLote]);

  const activeAlertasFarmCount = useMemo(
    () => alertasProductivas.filter((a) => !a.eliminadoEn && a.estado === 'activa').length,
    [alertasProductivas]
  );

  const porVerificarLoteCount = useMemo(() => {
    if (!activeLote) return 0;
    return recogidasHuevo.filter(
      (r) => !r.eliminadoEn && r.loteId === activeLote.id && r.porVerificar
    ).length;
  }, [recogidasHuevo, activeLote]);

  const porVerificarFarmCount = useMemo(
    () => recogidasHuevo.filter((r) => !r.eliminadoEn && r.porVerificar).length,
    [recogidasHuevo]
  );

  const inicioAlertBadgeCount = activeAlertasFarmCount + porVerificarFarmCount;

  const faltaAlimentoHoy = useMemo(() => {
    if (!activeLote) return false;
    const hoy = todayISO();
    const hasNewFeed = registrosAlimentoDia.some(
      (a) => !a.eliminadoEn && a.loteId === activeLote.id && a.fecha === hoy && a.consumoCantidad > 0
    );
    if (hasNewFeed) return false;
    const hasLegacyLev = registrosLevante.some(
      (r) => !r.eliminadoEn && r.loteId === activeLote.id && r.fecha === hoy && r.consumoCantidad > 0
    );
    const hasLegacyProd = registrosProduccion.some(
      (r) => !r.eliminadoEn && r.loteId === activeLote.id && r.fecha === hoy && r.consumoCantidad > 0
    );
    return !hasLegacyLev && !hasLegacyProd;
  }, [activeLote, registrosAlimentoDia, registrosLevante, registrosProduccion]);

  const recogidasHoyParcial = useMemo(() => {
    if (!activeLote) return false;
    const hoy = todayISO();
    if (getDiaVida(activeLote.fechaNacimiento, hoy) < 127) return false;
    const hasRecToday = recogidasHuevo.some(
      (r) => !r.eliminadoEn && r.loteId === activeLote.id && r.fecha === hoy && r.cantidad > 0
    );
    if (!hasRecToday) return false;
    return !isDiaRecogidaCerrado({
      loteId: activeLote.id,
      fecha: hoy,
      cierresRecogida,
      alertasConfig,
      fechaHoy: hoy,
    });
  }, [activeLote, recogidasHuevo, cierresRecogida, alertasConfig]);

  const backupDue = !settings.ultimoRespaldoAt
    ? true
    : (Date.now() - new Date(settings.ultimoRespaldoAt).getTime()) / (1000 * 60 * 60 * 24) >= 7;

  useEffect(() => {
    const syncFromLocation = () => {
      const detected = detectDirectRouteFromLocation(window.location);
      if (detected.isMoneyRoute) {
        setMoneyInitialTab(detected.moneySubTab);
        setActiveTab('dinero');
        setMoneyRouteBlocked(true);
      } else if (detected.tab) {
        setMoneyRouteBlocked(false);
        setActiveTab(detected.tab);
      }
    };
    window.addEventListener('hashchange', syncFromLocation);
    window.addEventListener('popstate', syncFromLocation);
    return () => {
      window.removeEventListener('hashchange', syncFromLocation);
      window.removeEventListener('popstate', syncFromLocation);
    };
  }, []);

  const goToTab = useCallback(
    (tab: NavTabPrincipal, subMas?: SubVistaMas) => {
      setIsAccountMenuOpen(false);
      setIsCloudMenuOpen(false);
      if (tab === 'dinero' && !isAdminRole(activeUser.rol)) {
        setMoneyRouteBlocked(true);
        setActiveTab('dinero');
        return;
      }
      setMoneyRouteBlocked(false);
      setActiveTab(tab);
      if (tab !== 'dinero') {
        setMoneyInitialTab(undefined);
      }
      if (tab === 'mas') {
        setSubVistaMas(subMas ?? 'menu');
      }
    },
    [activeUser.rol]
  );

  const handleReturnHomeFromRestricted = useCallback(() => {
    setMoneyRouteBlocked(false);
    setMoneyInitialTab(undefined);
    if (typeof window !== 'undefined') {
      const detected = detectDirectRouteFromLocation(window.location);
      if (detected.isMoneyRoute) {
        try {
          const url = new URL(window.location.href);
          url.hash = '';
          for (const k of ['tab', 'vista', 'seccion', 'section', 'module']) {
            url.searchParams.delete(k);
          }
          if (detectDirectRouteFromLocation({ pathname: url.pathname }).isMoneyRoute) {
            url.pathname = '/';
          }
          window.history.replaceState(null, '', `${url.pathname}${url.search}${url.hash}`);
        } catch {
          window.location.hash = '';
        }
      }
    }
    goToTab('inicio');
  }, [goToTab]);

  const performSignOutGoogle = useCallback(
    async (opts?: { wipeOutbox?: boolean }) => {
      setIsAccountMenuOpen(false);
      setAuthError(null);
      setShowDiagnosticsFromError(false);
      setInitialDownloadState({
        status: 'idle',
        label: 'Descargando datos de la granja…',
        pct: 0,
        errorMsg: null,
      });
      try {
        if (opts?.wipeOutbox) {
          const curCfg = await loadSettings().catch(() => null);
          if (curCfg?.granjaId) {
            await purgeLocalOperationalTables(curCfg.granjaId, {
              preservePendingOutbox: false,
            }).catch(() => undefined);
          }
          await db.syncOutbox.clear().catch(() => undefined);
        }
        await signOutGoogle();
        const freshCfg = await loadSettings();
        setSettings(freshCfg);
        setActiveTab('inicio');
        setSubVistaMas('menu');
        setAuthMember(null);
        setAuthReason(null);
        setAuthStatus('signed_out');
      } catch (err) {
        showToast(
          err instanceof Error ? err.message : 'No se pudo cerrar la sesión de Google.'
        );
      }
    },
    [showToast]
  );

  const performSwitchGoogleAccount = useCallback(
    async (opts?: { wipeOutbox?: boolean }) => {
      setIsAccountMenuOpen(false);
      setAuthError(null);
      try {
        if (opts?.wipeOutbox) {
          await db.syncOutbox.clear().catch(() => undefined);
        }
        const nextUser = await switchGoogleAccount();
        setFirebaseUser(nextUser);
        setAuthStatus('loading');
        const res = await resolveUserFarmMembership(nextUser);
        if (res.status === 'signed_out') {
          setAuthStatus('signed_out');
        } else if (res.status === 'no_farm_yet') {
          stopRealtimeCloudSync();
          setAuthMember(null);
          setAuthStatus('no_farm_yet');
        } else if (res.status === 'no_access') {
          stopRealtimeCloudSync();
          setAuthMember(null);
          setAuthReason(res.reason);
          setAuthStatus('no_access');
        } else {
          await activateFarmRealtimeSession({
            farmId: res.farmId,
            farmName: res.farmName,
            member: res.member,
            user: res.user,
          });
          setActiveTab('inicio');
          setSubVistaMas('menu');
          showToast(`Sesión iniciada con ${res.member.email}`);
        }
      } catch (err) {
        const code =
          err && typeof err === 'object' && 'code' in err
            ? String((err as { code?: unknown }).code ?? '')
            : '';
        if (
          code.includes('popup-closed-by-user') ||
          code.includes('cancelled-popup-request')
        ) {
          return;
        }
        const msg =
          err instanceof Error ? err.message : 'No se pudo cambiar la cuenta de Google.';
        if (err instanceof ServerTimeoutError) {
          setAuthError(msg);
          setAuthStatus('download_error');
          return;
        }
        showToast(msg);
      }
    },
    [activateFarmRealtimeSession, showToast]
  );

  const handleSignOutGoogle = useCallback(async () => {
    setIsAccountMenuOpen(false);
    const pending = await db.syncOutbox.count().catch(() => 0);
    if (pending > 0) {
      setOutboxExitModal({
        open: true,
        count: pending,
        mode: 'signout',
        busy: false,
        errorMsg: null,
      });
      return;
    }
    await performSignOutGoogle();
  }, [performSignOutGoogle]);

  const handleSwitchGoogleAccount = useCallback(async () => {
    setIsAccountMenuOpen(false);
    const pending = await db.syncOutbox.count().catch(() => 0);
    if (pending > 0) {
      setOutboxExitModal({
        open: true,
        count: pending,
        mode: 'switch_account',
        busy: false,
        errorMsg: null,
      });
      return;
    }
    await performSwitchGoogleAccount();
  }, [performSwitchGoogleAccount]);

  const openNuevaEntradaConcentrado = (productoId?: string | null) => {
    setConcentradoModal({
      mode: 'entrada',
      productoId: productoId ?? null,
      editingMov: null,
    });
  };

  const openGastosEnDinero = () => {
    if (activeUser.rol !== 'Administrador') {
      showToast('Solo el Administrador puede consultar gastos de la granja.');
      return;
    }
    setMoneyInitialTab('gastos');
    setActiveTab('dinero');
  };

  const handleCompletarValorVenta = (venta: VentaHuevo) => {
    if (activeUser.rol !== 'Administrador') {
      showToast('Solo el Administrador puede asignar precios y cobro.');
      return;
    }
    openFacturaModal(null);
    setEditingVentaForPrecio(venta);
    setShowNuevaVenta(true);
  };

  const compatBannerNode = compatWarning ? (
    <div
      role="alert"
      className="mx-auto mb-3 w-full max-w-xl rounded-[16px] border-2 border-[#B3261E] bg-[#FDECEB] p-4 text-left text-sm font-bold text-[#B3261E] shadow-sm dark:border-[#F27C74] dark:bg-[#4A1D19] dark:text-[#FFDAD6]"
    >
      <div className="flex items-start gap-2.5">
        <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" strokeWidth={2} />
        <span>{compatWarning}</span>
      </div>
    </div>
  ) : null;

  const outboxExitModalNode = outboxExitModal?.open ? (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="outbox-exit-title"
    >
      <div className="w-full max-w-md rounded-[20px] border border-[#E8D9B8] bg-[#FFFFFF] p-5 shadow-2xl dark:border-[#4A3625] dark:bg-[#261B12] sm:p-6">
        <div className="flex items-start gap-3">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#FFF1D6] text-[#8A5300] dark:bg-[#3D290D] dark:text-[#FFD27D]">
            <AlertTriangle className="h-6 w-6" strokeWidth={2} />
          </div>
          <div className="min-w-0 flex-1">
            <h2
              id="outbox-exit-title"
              className="font-display text-lg font-extrabold leading-snug text-[#2B1D10] dark:text-[#FFF8EC]"
            >
              Tienes {outboxExitModal.count} registros sin subir. Si cierras sesión se perderán.
            </h2>
            {outboxExitModal.reason && (
              <p className="mt-1.5 text-[13px] font-semibold text-[#B3261E] dark:text-[#FFDAD6]">
                {outboxExitModal.reason}
              </p>
            )}
            <p className="mt-1.5 text-[13px] text-[#5E4630] dark:text-[#DFCEB4]">
              Sube tus registros pendientes antes de salir para no perder tu trabajo.
            </p>
          </div>
        </div>

        {outboxExitModal.errorMsg && (
          <p className={`${FARM_UI.alertDanger} mt-3 p-3 text-[13px] font-bold`}>
            {outboxExitModal.errorMsg}
          </p>
        )}

        <div className="mt-5 flex flex-col gap-2.5">
          <button
            type="button"
            disabled={outboxExitModal.busy}
            onClick={async () => {
              const currentModal = outboxExitModal;
              setOutboxExitModal((prev) =>
                prev ? { ...prev, busy: true, errorMsg: null } : prev
              );
              try {
                await flushOutboxNow().catch(() => undefined);
                let remaining = await db.syncOutbox.count().catch(() => 0);
                if (remaining > 0) {
                  await uploadPendingRecordsOneByOne({
                    repairLegacy: true,
                    checkExistingOnServer: true,
                  }).catch(() => undefined);
                  remaining = await db.syncOutbox.count().catch(() => 0);
                }
                await reloadAllFromDexie(settings);
                if (remaining === 0) {
                  setOutboxExitModal(null);
                  if (currentModal.mode === 'revoked') {
                    await executeConfirmedAccessRevocationCleanup(
                      currentModal.reason || 'No tienes acceso a esta granja.'
                    );
                  } else if (currentModal.mode === 'switch_account') {
                    await performSwitchGoogleAccount();
                  } else {
                    await performSignOutGoogle();
                  }
                } else {
                  setOutboxExitModal((prev) =>
                    prev
                      ? {
                          ...prev,
                          busy: false,
                          count: remaining,
                          errorMsg: `Todavía quedan ${remaining} registros sin subir. Verifica tu internet o el acceso antes de cerrar.`,
                        }
                      : prev
                  );
                }
              } catch (err) {
                const remaining = await db.syncOutbox.count().catch(() => currentModal.count);
                setOutboxExitModal((prev) =>
                  prev
                    ? {
                        ...prev,
                        busy: false,
                        count: remaining,
                        errorMsg:
                          err instanceof Error
                            ? err.message
                            : 'No se pudieron subir los registros pendientes.',
                      }
                    : prev
                );
              }
            }}
            className={`${FARM_UI.btnPrimary} w-full`}
          >
            <RefreshCw
              className={`h-4 w-4 ${outboxExitModal.busy ? 'animate-spin' : ''}`}
              strokeWidth={2}
            />
            {outboxExitModal.busy ? 'Subiendo registros…' : 'Intentar subir ahora'}
          </button>

          <button
            type="button"
            disabled={outboxExitModal.busy}
            onClick={async () => {
              const currentModal = outboxExitModal;
              setOutboxExitModal(null);
              if (currentModal.mode === 'revoked') {
                await executeConfirmedAccessRevocationCleanup(
                  currentModal.reason || 'No tienes acceso a esta granja.'
                );
              } else if (currentModal.mode === 'switch_account') {
                await performSwitchGoogleAccount({ wipeOutbox: true });
              } else {
                await performSignOutGoogle({ wipeOutbox: true });
              }
            }}
            className={`${FARM_UI.btnSecondary} w-full border-[#B3261E]/40 text-[#B3261E] hover:bg-[#FDECEB] dark:border-[#F27C74]/40 dark:text-[#FFDAD6] dark:hover:bg-[#4A1D19]`}
          >
            <LogOut className="h-4 w-4" strokeWidth={2} />
            Cerrar de todos modos
          </button>

          {outboxExitModal.mode !== 'revoked' && (
            <button
              type="button"
              disabled={outboxExitModal.busy}
              onClick={() => setOutboxExitModal(null)}
              className={`${FARM_UI.btnSecondary} w-full text-sm`}
            >
              Cancelar y volver
            </button>
          )}
        </div>
      </div>
    </div>
  ) : null;

  if (!ready || authStatus === 'loading') {
    return (
      <div className="flex min-h-[100dvh] flex-col items-center justify-center gap-3 bg-[#FFF8EC] p-4 text-base font-bold text-[#5E4630] dark:bg-[#1A120B] dark:text-[#DFCEB4]">
        {compatBannerNode}
        <img
          src="/logo_ecohuevos_sin_fondo.png"
          alt="Ecohuevos"
          className="h-28 w-28 object-contain"
        />
        <span>
          {!ready ? 'Abriendo Ecohuevos...' : 'Verificando tu sesión con Google...'}
        </span>
      </div>
    );
  }

  if (authStatus === 'signed_out') {
    return (
      <div className="flex min-h-[100dvh] flex-col items-center justify-center bg-[#FFF8EC] p-4 text-[#2B1D10] dark:bg-[#1A120B] dark:text-[#FFF8EC]">
        {compatBannerNode}
        <div className={`${FARM_UI.card} w-full max-w-md p-6 text-center shadow-xl sm:p-8`}>
          <div className="mx-auto flex h-28 w-28 items-center justify-center rounded-2xl border border-[#E8D9B8] bg-[#FFFFFF] p-2 shadow-sm dark:border-[#4A3625] dark:bg-[#1A120B]">
            <img
              src="/logo_ecohuevos_sin_fondo.png"
              alt="Logo Ecohuevos"
              className="h-24 w-24 object-contain"
            />
          </div>
          <h1 className="mt-4 font-display text-2xl font-extrabold text-[#2B1D10] dark:text-[#FFF8EC]">
            Ecohuevos
          </h1>
          <p className="mt-2 text-sm text-[#5E4630] dark:text-[#DFCEB4]">
            Inicia sesión con tu cuenta de Google para sincronizar en tiempo real todos los teléfonos de tu granja.
          </p>
          {typeof navigator !== 'undefined' && !navigator.onLine && (
            <div className={`${FARM_UI.alertWarning} mt-4 p-3 text-[13px] font-semibold`}>
              Sin conexión a internet en este momento. Necesitas conexión la primera vez para iniciar sesión con Google.
            </div>
          )}
          {authError && (
            <p className={`${FARM_UI.alertDanger} mt-3 p-3 text-[13px] font-bold`}>
              {authError}
            </p>
          )}
          <button
            type="button"
            disabled={signingIn}
            onClick={async () => {
              setSigningIn(true);
              setAuthError(null);
              try {
                await signInWithGoogle();
              } catch (err) {
                setAuthError(
                  err instanceof Error ? err.message : 'No se pudo completar el inicio de sesión con Google.'
                );
              } finally {
                setSigningIn(false);
              }
            }}
            className={`${FARM_UI.btnPrimary} mt-5 min-h-[56px] w-full`}
          >
            <UserCheck className="h-5 w-5" strokeWidth={2} />
            {signingIn ? 'Abriendo Google...' : 'Continuar con Google'}
          </button>
          <p className="mt-4 text-[13px] text-[#5E4630] dark:text-[#DFCEB4]">
            Tu sesión queda guardada en este teléfono para trabajar incluso sin señal.
          </p>
        </div>
      </div>
    );
  }

  if (authStatus === 'no_farm_yet' && firebaseUser) {
    return (
      <div className="flex min-h-[100dvh] flex-col items-center justify-center bg-[#FFF8EC] p-4 text-[#2B1D10] dark:bg-[#1A120B] dark:text-[#FFF8EC]">
        {compatBannerNode}
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            setSigningIn(true);
            setAuthError(null);
            try {
              const boot = await bootstrapFirstFarm({
                user: firebaseUser,
                farmName: farmBootstrapName.trim() || 'Mi Granja Avícola',
                settings,
              });
              await activateFarmRealtimeSession({
                farmId: boot.farmId,
                farmName: boot.nextSettings.granjaNombre,
                member: boot.member,
                user: firebaseUser,
                skipInitialServerDownload: true,
              });
              showToast('¡Granja creada y lista para sincronizar en la nube!');
            } catch (err) {
              setAuthError(err instanceof Error ? err.message : 'No se pudo crear la granja.');
            } finally {
              setSigningIn(false);
            }
          }}
          className={`${FARM_UI.card} w-full max-w-md p-6 shadow-xl sm:p-8`}
        >
          <div className="flex items-center gap-3">
            <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl border border-[#E8D9B8] bg-[#FFFFFF] p-1 dark:border-[#4A3625] dark:bg-[#1A120B]">
              <img
                src="/logo_ecohuevos_sin_fondo.png"
                alt="Ecohuevos"
                className="h-12 w-12 object-contain"
              />
            </div>
            <div>
              <h1 className="font-display text-xl font-extrabold text-[#2B1D10] dark:text-[#FFF8EC]">
                Crear primera granja
              </h1>
              <p className="text-[13px] text-[#5E4630] dark:text-[#DFCEB4]">
                {firebaseUser.email} · Quedarás como Administrador
              </p>
            </div>
          </div>

          <label className="mt-5 block text-[16px] font-semibold text-[#2B1D10] dark:text-[#FFF8EC]">
            Nombre de tu granja
            <input
              type="text"
              required
              value={farmBootstrapName}
              onChange={(e) => setFarmBootstrapName(e.target.value)}
              placeholder="Ej: Granja San José"
              className={`${FARM_UI.input} mt-1.5`}
            />
          </label>

          {authError && (
            <p className={`${FARM_UI.alertDanger} mt-3 p-3 text-[13px] font-bold`}>
              {authError}
            </p>
          )}

          <button type="submit" disabled={signingIn} className={`${FARM_UI.btnPrimary} mt-5 min-h-[56px] w-full`}>
            <ShieldCheck className="h-5 w-5" strokeWidth={2} />
            {signingIn ? 'Creando granja...' : 'Crear granja como Administrador'}
          </button>

          <button
            type="button"
            onClick={() => void handleSignOutGoogle()}
            className={`${FARM_UI.btnSecondary} mt-3 w-full`}
          >
            <LogOut className="h-4 w-4" strokeWidth={2} />
            Usar otra cuenta de Google
          </button>
        </form>
        {outboxExitModalNode}
      </div>
    );
  }

  if (authStatus === 'download_error') {
    return (
      <div className="flex min-h-[100dvh] flex-col items-center justify-center bg-[#FFF8EC] p-4 text-[#2B1D10] dark:bg-[#1A120B] dark:text-[#FFF8EC]">
        {compatBannerNode}
        <div className="w-full max-w-md rounded-[16px] border-2 border-[#E5A9A4] bg-[#FDECEB] p-6 text-center text-[#B3261E] shadow-xl dark:border-[#F27C74] dark:bg-[#4A1D19] dark:text-[#FFDAD6] sm:p-8">
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-white/80 text-[#B3261E] dark:bg-[#261B12] dark:text-[#F27C74]">
            <CloudOff className="h-8 w-8" strokeWidth={2} />
          </div>
          <h1 className="mt-4 font-display text-xl font-extrabold">
            No pudimos descargar los datos de la granja
          </h1>
          <p className="mt-2 text-sm font-medium text-[#5E4630] dark:text-[#FFDAD6]/90">
            Sesión: <strong>{firebaseUser?.email}</strong>
          </p>
          <pre className="mt-3 max-h-40 overflow-y-auto whitespace-pre-wrap break-words rounded-2xl border border-[#E5A9A4] bg-white/90 p-3 text-left font-mono text-xs text-[#2B1D10] select-all dark:border-[#F27C74]/40 dark:bg-[#1A120B] dark:text-[#FFF8EC]">
            {authError || formatTechnicalErrorText(getLastCloudError())}
          </pre>
          <div className="mt-5 flex flex-col gap-2.5">
            <button
              type="button"
              onClick={async () => {
                if (!firebaseUser) return;
                setAuthStatus('loading');
                setAuthError(null);
                try {
                  const res = await resolveUserFarmMembership(firebaseUser);
                  if (res.status === 'member') {
                    await activateFarmRealtimeSession({
                      farmId: res.farmId,
                      farmName: res.farmName,
                      member: res.member,
                      user: res.user,
                    });
                  } else if (res.status === 'no_farm_yet') {
                    setAuthStatus('no_farm_yet');
                  } else if (res.status === 'signed_out') {
                    setAuthStatus('signed_out');
                  } else {
                    setAuthReason(res.reason);
                    setAuthStatus('no_access');
                  }
                } catch (err) {
                  setAuthError(
                    err instanceof Error
                      ? err.message
                      : 'No pudimos descargar los datos de la granja.'
                  );
                  setAuthStatus('download_error');
                }
              }}
              className={`${FARM_UI.btnPrimary} min-h-[52px] w-full`}
            >
              <RefreshCw className="h-5 w-5" strokeWidth={2} />
              Reintentar
            </button>
            <button
              type="button"
              onClick={() => void handleSignOutGoogle()}
              className={`${FARM_UI.btnSecondary} w-full`}
            >
              <LogOut className="h-4 w-4" strokeWidth={2} />
              Cerrar sesión
            </button>
          </div>
        </div>
        {outboxExitModalNode}
      </div>
    );
  }

  if (authStatus === 'no_access') {
    return (
      <div className="flex min-h-[100dvh] flex-col items-center justify-center bg-[#FFF8EC] p-4 text-[#2B1D10] dark:bg-[#1A120B] dark:text-[#FFF8EC]">
        {compatBannerNode}
        <div className={`${FARM_UI.card} w-full max-w-md p-6 text-center shadow-xl sm:p-8`}>
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-[#FDECEB] text-[#B3261E] dark:bg-[#4A1D19] dark:text-[#F27C74]">
            <Lock className="h-8 w-8" strokeWidth={2} />
          </div>
          <h1 className="mt-4 font-display text-xl font-extrabold text-[#B3261E] dark:text-[#FFDAD6]">
            {authReason || 'No tienes acceso a esta granja'}
          </h1>
          <p className="mt-2 text-sm text-[#5E4630] dark:text-[#DFCEB4]">
            Sesión actual: <strong className="text-[#2B1D10] dark:text-[#FFF8EC]">{firebaseUser?.email}</strong>
          </p>
          <p className="mt-2 text-[13px] text-[#5E4630] dark:text-[#DFCEB4]">
            Pídele al Administrador de la granja que agregue este correo de Google en{' '}
            <strong>Más &gt; Personas</strong> con tu rol correspondiente.
          </p>
          {authError && (
            <p className={`${FARM_UI.alertDanger} mt-3 p-3 text-[13px] font-bold`}>
              {authError}
            </p>
          )}
          <div className="mt-5 flex flex-col gap-2.5">
            <button
              type="button"
              onClick={async () => {
                if (!firebaseUser) return;
                setAuthStatus('loading');
                setAuthError(null);
                try {
                  const res = await resolveUserFarmMembership(firebaseUser);
                  if (res.status === 'member') {
                    await activateFarmRealtimeSession({
                      farmId: res.farmId,
                      farmName: res.farmName,
                      member: res.member,
                      user: res.user,
                    });
                  } else if (res.status === 'no_farm_yet') {
                    setAuthStatus('no_farm_yet');
                  } else {
                    setAuthReason(res.status === 'no_access' ? res.reason : 'No tienes acceso a esta granja');
                    setAuthStatus(res.status === 'signed_out' ? 'signed_out' : 'no_access');
                  }
                } catch (err) {
                  setAuthError(
                    err instanceof Error
                      ? err.message
                      : 'No se pudo verificar tu acceso a la granja.'
                  );
                  setAuthStatus('download_error');
                }
              }}
              className={`${FARM_UI.btnPrimary} w-full`}
            >
              Volver a verificar acceso
            </button>
            <button
              type="button"
              onClick={() => void handleSignOutGoogle()}
              className={`${FARM_UI.btnSecondary} w-full`}
            >
              <LogOut className="h-4 w-4" strokeWidth={2} />
              Cerrar sesión
            </button>
          </div>
        </div>
        {outboxExitModalNode}
      </div>
    );
  }

  if (authStatus === 'member' && initialDownloadState.status === 'downloading') {
    return (
      <div className="flex min-h-[100dvh] flex-col items-center justify-center bg-[#FFF8EC] p-4 text-[#2B1D10] dark:bg-[#1A120B] dark:text-[#FFF8EC]">
        {compatBannerNode}
        <div className={`${FARM_UI.card} w-full max-w-md p-6 text-center shadow-xl sm:p-8`}>
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-[#EAF5EB] text-[#1F4A2A] dark:bg-[#1B341E] dark:text-[#7CD481]">
            <CloudDownload className="h-8 w-8 animate-bounce" strokeWidth={2} />
          </div>
          <h1 className="mt-4 font-display text-xl font-extrabold text-[#2B1D10] dark:text-[#FFF8EC]">
            {initialDownloadState.label.startsWith('Actualizando datos')
              ? 'Actualizando datos de la granja…'
              : 'Descargando datos de la granja…'}
          </h1>
          <p className="mt-2 text-sm font-semibold text-[#5E4630] dark:text-[#DFCEB4]">
            {initialDownloadState.label}
          </p>
          <div
            role="progressbar"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={initialDownloadState.pct}
            className="mt-4 h-3 w-full overflow-hidden rounded-full bg-[#E8D9B8] dark:bg-[#312317]"
          >
            <div
              className="h-full bg-[#1F4A2A] transition-all duration-300 dark:bg-[#7CD481]"
              style={{ width: `${Math.max(8, initialDownloadState.pct)}%` }}
            />
          </div>
          <p className="mt-2 text-xs font-bold tabular-nums text-[#5E4630] dark:text-[#DFCEB4]">
            {initialDownloadState.pct} % · {settings.granjaNombre}
          </p>
        </div>
      </div>
    );
  }

  if (authStatus === 'member' && initialDownloadState.status === 'error') {
    if (showDiagnosticsFromError) {
      return (
        <div className="min-h-[100dvh] bg-[#FFF8EC] p-4 text-[#2B1D10] dark:bg-[#1A120B] dark:text-[#FFF8EC]">
          <div className="mx-auto max-w-2xl space-y-4">
            {compatBannerNode}
            <button
              type="button"
              onClick={() => setShowDiagnosticsFromError(false)}
              className={`${FARM_UI.btnSecondary} !min-h-[48px]`}
            >
              Volver al aviso de descarga
            </button>
            <SyncStatusView
              settings={settings}
              activeUser={activeUser}
              authEmail={firebaseUser?.email ?? settings.cachedAuthEmail ?? null}
              cloudSyncState={cloudSyncState}
              unsyncedCount={unsyncedCount}
              localLotesCount={lotes.length}
              compatWarning={compatWarning}
              lastModifiers={lastModifiersSummary}
              huevosPorPanal={huevosPorPanal}
              onVerifyBodegaSaldo={() =>
                verifyBodegaSaldoWithServer(settings.granjaId, {
                  diasAlertaVejezHuevo: settings.diasAlertaVejezHuevo,
                })
              }
              onDiagnosePendingUploads={() => diagnosePendingCloudUploads()}
              onUploadPendingOneByOne={async (onProgress) => {
                const res = await uploadPendingRecordsOneByOne({
                  repairLegacy: true,
                  checkExistingOnServer: true,
                  onProgress,
                });
                await reloadAllFromDexie(settings);
                return res;
              }}
              onDownloadAllFromCloud={handleDownloadAllFromCloud}
              onClearLocalAndReload={handleClearLocalAndReload}
              onToast={(m) => showToast(m)}
            />
          </div>
        </div>
      );
    }

    return (
      <div className="flex min-h-[100dvh] flex-col items-center justify-center bg-[#FFF8EC] p-4 text-[#2B1D10] dark:bg-[#1A120B] dark:text-[#FFF8EC]">
        {compatBannerNode}
        <div className="w-full max-w-md rounded-[16px] border-2 border-[#E5A9A4] bg-[#FDECEB] p-6 text-center text-[#B3261E] shadow-xl dark:border-[#F27C74] dark:bg-[#4A1D19] dark:text-[#FFDAD6] sm:p-8">
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-white/80 text-[#B3261E] dark:bg-[#261B12] dark:text-[#F27C74]">
            <CloudOff className="h-8 w-8" strokeWidth={2} />
          </div>
          <h1 className="mt-4 font-display text-xl font-extrabold">
            No pudimos descargar los datos de la granja
          </h1>
          <p className="mt-2 text-sm font-medium text-[#5E4630] dark:text-[#FFDAD6]/90">
            {settings.granjaNombre} ({settings.granjaId}) · {activeUser.rol}
          </p>
          <pre className="mt-3 max-h-40 overflow-y-auto whitespace-pre-wrap break-words rounded-2xl border border-[#E5A9A4] bg-white/90 p-3 text-left font-mono text-xs text-[#2B1D10] select-all dark:border-[#F27C74]/40 dark:bg-[#1A120B] dark:text-[#FFF8EC]">
            {initialDownloadState.errorMsg || formatTechnicalErrorText(getLastCloudError())}
          </pre>
          <div className="mt-5 flex flex-col gap-2.5">
            <button
              type="button"
              onClick={() => {
                if (lastSessionParams) {
                  void activateFarmRealtimeSession(lastSessionParams);
                } else if (firebaseUser) {
                  void resolveUserFarmMembership(firebaseUser).then((res) => {
                    if (res.status === 'member') {
                      void activateFarmRealtimeSession({
                        farmId: res.farmId,
                        farmName: res.farmName,
                        member: res.member,
                        user: res.user,
                      });
                    }
                  });
                }
              }}
              className={`${FARM_UI.btnPrimary} min-h-[52px] w-full`}
            >
              <RefreshCw className="h-5 w-5" strokeWidth={2} />
              Reintentar
            </button>
            <button
              type="button"
              onClick={() => setShowDiagnosticsFromError(true)}
              className={`${FARM_UI.btnSecondary} w-full`}
            >
              <Activity className="h-4 w-4 text-[#0B5D73] dark:text-[#66C7E0]" strokeWidth={2} />
              Estado de sincronización
            </button>
            <button
              type="button"
              onClick={() => void handleSignOutGoogle()}
              className={`${FARM_UI.btnSecondary} w-full`}
            >
              <LogOut className="h-4 w-4" strokeWidth={2} />
              Cerrar sesión
            </button>
          </div>
        </div>
        {outboxExitModalNode}
      </div>
    );
  }

  if (isPhoneLocked) {
    return (
      <div className="flex min-h-[100dvh] items-center justify-center bg-[#FFF8EC] p-4 text-[#2B1D10] dark:bg-[#1A120B] dark:text-[#FFF8EC]">
        <form
          onSubmit={handleUnlockPinScreen}
          className={`${FARM_UI.card} w-full max-w-sm p-6 text-center shadow-xl`}
        >
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-[#F2A81D] text-[#2B1D10]">
            <Lock className="h-8 w-8" strokeWidth={2} />
          </div>
          <h1 className="mt-4 font-display text-xl font-extrabold text-[#2B1D10] dark:text-[#FFF8EC]">
            Teléfono bloqueado
          </h1>
          <p className="mt-1 text-[13px] text-[#5E4630] dark:text-[#DFCEB4]">
            {activeUser.nombre} ({activeUser.rol}) · Escribe tu PIN local de 4 números.
          </p>
          <input
            type="password"
            inputMode="numeric"
            maxLength={4}
            value={pinLockInput}
            onChange={(e) => {
              setPinLockInput(e.target.value.replace(/\D/g, '').slice(0, 4));
              setPinLockError(null);
            }}
            placeholder="••••"
            autoFocus
            className={`${FARM_UI.input} mt-4 min-h-[56px] text-center text-2xl font-extrabold tracking-[0.5em] tabular-nums`}
          />
          {pinLockError && (
            <p className="mt-2 text-[13px] font-bold text-[#B3261E] dark:text-[#FFDAD6]">{pinLockError}</p>
          )}
          <button type="submit" className={`${FARM_UI.btnPrimary} mt-5 w-full`}>
            Desbloquear
          </button>
          <button
            type="button"
            onClick={() => {
              setIsPhoneLocked(false);
              void handleSignOutGoogle();
            }}
            className="mt-3 min-h-[44px] text-[13px] font-semibold text-[#5E4630] underline dark:text-[#DFCEB4]"
          >
            Cerrar sesión
          </button>
        </form>
      </div>
    );
  }

  const allNavItems: { id: NavTabPrincipal; label: string; icon: React.ReactNode }[] = [
    { id: 'inicio', label: 'Inicio', icon: <BarChart3 className="h-6 w-6" strokeWidth={2} /> },
    { id: 'semana', label: 'Semana', icon: <CalendarDays className="h-6 w-6" strokeWidth={2} /> },
    { id: 'registrar', label: 'Registrar', icon: <Egg className="h-6 w-6" strokeWidth={2} /> },
    { id: 'dinero', label: 'Dinero', icon: <Coins className="h-6 w-6" strokeWidth={2} /> },
    { id: 'mas', label: 'Más', icon: <Menu className="h-6 w-6" strokeWidth={2} /> },
  ];
  const visibleNavTabs = new Set(getVisibleNavTabs(activeUser.rol));
  const navItems = allNavItems.filter((item) => visibleNavTabs.has(item.id));

  const renderMoreSubVista = (): React.ReactNode => {
    if (
      subVistaMas === 'menu' ||
      subVistaMas === 'usuarios' ||
      subVistaMas === 'ajustes' ||
      subVistaMas === 'exportar' ||
      subVistaMas === 'respaldo' ||
      subVistaMas === 'nube'
    ) {
      return null;
    }

    if (subVistaMas === 'bodega') {
      return (
        <BodegaHuevoView
          granjaId={settings.granjaId}
          dispositivoId={settings.dispositivoId}
          activeUser={activeUser}
          lotes={lotes}
          clasificaciones={clasificacionesHuevo}
          recogidasHuevo={recogidasHuevo}
          ventasHuevo={ventasHuevo}
          otrasSalidas={otrasSalidasHuevo}
          ajustesBodega={ajustesBodega}
          legacySalidas={salidasHuevo}
          cobrosAbono={cobrosAbono}
          huevosPorPanal={huevosPorPanal}
          diasAlertaVejezHuevo={settings.diasAlertaVejezHuevo}
          modoVista={settings.modoVistaBodega}
          isBodegaSyncReady={isBodegaSyncReady}
          historialPorRegistro={historialPorRegistro}
          onChangeModoVista={(modo) => handleUpdateSettings({ modoVistaBodega: modo })}
          onSaveAjuste={async (ajuste) => {
            await runWithCloudConflictGuard({
              tabla: 'ajustesBodega',
              recordId: ajuste.id,
              recordLabel: `Ajuste de bodega (${ajuste.calidad} · ${ajuste.fecha})`,
              localRecord: ajuste as unknown as Record<string, unknown>,
              baselineActualizadoEn: ajuste.actualizadoEn,
              onCommit: () =>
                putSyncRecord('ajustesBodega', ajuste, 'Ajuste de inventario en bodega guardado.'),
            });
          }}
          onDeleteAjuste={(id) =>
            softDeleteSyncRecord('ajustesBodega', id, 'Ajuste de bodega eliminado.')
          }
          onOpenNuevaVenta={() => {
            if (isAdminRole(activeUser.rol)) setShowNuevaVenta(true);
          }}
          onOpenOtraSalida={() => {
            if (isAdminRole(activeUser.rol)) setShowOtraSalida(true);
          }}
          onOpenCierreDia={() => setSubVistaMas('cierre')}
        />
      );
    }

    if (subVistaMas === 'cierre') {
      return (
        <CierreDiaView
          granjaId={settings.granjaId}
          granjaNombre={settings.granjaNombre}
          dispositivoId={settings.dispositivoId}
          activeUser={activeUser}
          lotes={lotes}
          registrosLevante={registrosLevante}
          registrosProduccion={registrosProduccion}
          clasificaciones={clasificacionesHuevo}
          recogidasHuevo={recogidasHuevo}
          ventasHuevo={ventasHuevo}
          otrasSalidas={otrasSalidasHuevo}
          ajustesBodega={ajustesBodega}
          legacySalidas={salidasHuevo}
          cobrosAbono={cobrosAbono}
          cierresDia={cierresDia}
          pedidosHuevo={pedidosHuevo}
          guiasCustom={guiasCustom}
          productosConcentrado={productosConcentrado}
          movimientosConcentrado={movimientosConcentrado}
          registrosAlimentoDia={registrosAlimentoDia}
          huevosPorPanal={huevosPorPanal}
          diasAlertaVejezHuevo={settings.diasAlertaVejezHuevo}
          metodoProyeccionManana={settings.metodoProyeccionManana}
          isOnline={isOnlineBrowser}
          isStaleOnline={syncFreshness.isStaleOnline}
          onSyncBeforeSave={handleSyncBeforeCierreSave}
          onSaveCierre={async (cierre, baselineActualizadoEn) => {
            return runWithCloudConflictGuard({
              tabla: 'cierresDia',
              recordId: cierre.id,
              recordLabel: `Cierre del día (${cierre.fecha})`,
              localRecord: cierre as unknown as Record<string, unknown>,
              baselineActualizadoEn,
              onCommit: async () => {
                await putSyncRecord(
                  'cierresDia',
                  cierre,
                  `Cierre del día ${cierre.fecha} confirmado.`
                );
                triggerEggDrop('¡Cierre del día confirmado!');
              },
            });
          }}
          onDeleteCierre={(cierreId) =>
            softDeleteSyncRecord('cierresDia', cierreId, 'Cierre del día eliminado.')
          }
          onGoToRegister={() => goToTab('registrar')}
          onGoToBodega={() => setSubVistaMas('bodega')}
        />
      );
    }

    if (subVistaMas === 'lotes') {
      return (
        <LotsView
          lotes={lotes}
          activeLoteId={activeLote?.id ?? null}
          granjaId={settings.granjaId}
          dispositivoId={settings.dispositivoId}
          activeUser={activeUser}
          avesEncasetadasByLote={avesEncasetadasByLote}
          historialPorRegistro={historialPorRegistro}
          onSelectLote={async (id) => {
            await handleUpdateSettings({ activeLoteId: id });
          }}
          onSaveLote={async (lote, isNew) => {
            await putSyncRecord(
              'lotes',
              lote,
              isNew ? `Lote ${lote.numeroLote} creado.` : `Lote ${lote.numeroLote} actualizado.`
            );
            if (isNew) await handleUpdateSettings({ activeLoteId: lote.id });
          }}
          onDeleteLote={async (id) => {
            await softDeleteSyncRecord('lotes', id, 'Lote eliminado.');
          }}
        />
      );
    }

    if (subVistaMas === 'concentrado') {
      return (
        <BodegaConcentradoView
          granjaId={settings.granjaId}
          dispositivoId={settings.dispositivoId}
          activeUser={activeUser}
          lotes={lotes}
          productos={productosConcentrado}
          movimientos={movimientosConcentrado}
          registrosLevante={registrosLevante}
          registrosProduccion={registrosProduccion}
          registrosAlimentoDia={registrosAlimentoDia}
          historialPorRegistro={historialPorRegistro}
          onSaveProducto={async (prod) => {
            await runWithCloudConflictGuard({
              tabla: 'productosConcentrado',
              recordId: prod.id,
              recordLabel: `Concentrado ${prod.nombre}`,
              localRecord: prod as unknown as Record<string, unknown>,
              baselineActualizadoEn: prod.actualizadoEn,
              onCommit: () =>
                putSyncRecord(
                  'productosConcentrado',
                  prod,
                  `Producto de concentrado "${prod.nombre}" guardado.`
                ),
            });
          }}
          onDeleteMovimiento={(id) =>
            softDeleteSyncRecord(
              'movimientosConcentrado',
              id,
              'Movimiento de concentrado eliminado.'
            )
          }
          onOpenMovModal={(mode, prodId, editingMov) =>
            setConcentradoModal({
              mode,
              productoId: prodId ?? null,
              editingMov: editingMov ?? null,
            })
          }
        />
      );
    }

    if (subVistaMas === 'historial') {
      return (
        <HistorialCambiosView
          entries={historialCambios}
          activeUser={activeUser}
          actorUid={firebaseUser?.uid || settings.cachedAuthUid || activeUser.id}
          farmMembers={farmMembers}
        />
      );
    }

    if (subVistaMas === 'estado_sincronizacion') {
      return (
        <SyncStatusView
          settings={settings}
          activeUser={activeUser}
          authEmail={firebaseUser?.email ?? settings.cachedAuthEmail ?? null}
          cloudSyncState={cloudSyncState}
          unsyncedCount={unsyncedCount}
          localLotesCount={lotes.length}
          compatWarning={compatWarning}
          lastModifiers={lastModifiersSummary}
          huevosPorPanal={huevosPorPanal}
          onVerifyBodegaSaldo={() =>
            verifyBodegaSaldoWithServer(settings.granjaId, {
              diasAlertaVejezHuevo: settings.diasAlertaVejezHuevo,
            })
          }
          onDiagnosePendingUploads={() => diagnosePendingCloudUploads()}
          onUploadPendingOneByOne={async (onProgress) => {
            const res = await uploadPendingRecordsOneByOne({
              repairLegacy: true,
              checkExistingOnServer: true,
              onProgress,
            });
            await reloadAllFromDexie(settings);
            return res;
          }}
          onDownloadAllFromCloud={handleDownloadAllFromCloud}
          onClearLocalAndReload={handleClearLocalAndReload}
          onToast={(msg) => showToast(msg)}
        />
      );
    }

    if (subVistaMas === 'sincronizar' || subVistaMas === 'conflictos') {
      return (
        <SyncView
          initialSection={subVistaMas === 'conflictos' ? 'conflictos' : 'sincronizar'}
          settings={settings}
          activeUser={activeUser}
          unsyncedCount={unsyncedCount}
          conflictos={conflictos}
          onDataChanged={async () => {
            await migrateRegistrosDiariosSeparados(settings, true);
            await reloadAllFromDexie(settings);
          }}
          onOpenBodega={() => setSubVistaMas('bodega')}
          onOpenConcentrado={() => setSubVistaMas('concentrado')}
          onOpenDinero={
            isAdminRole(activeUser.rol)
              ? () => {
                  setMoneyInitialTab('ventas');
                  setActiveTab('dinero');
                }
              : undefined
          }
          cloudSyncState={cloudSyncState}
          cloudUsageStats={cloudUsageStats}
          cloudHistoryLoaded={Boolean(settings.cloudHistoryLoaded)}
          onFlushCloudNow={async () => {
            await flushOutboxNow();
            await reloadAllFromDexie(settings);
            showToast('Sincronización en la nube ejecutada.');
          }}
          onLoadFullHistory={handleLoadFullHistory}
          onRunCloudMigration={() =>
            migrateAllLocalDataToCloud({
              settings,
              rol: activeUser.rol,
            })
          }
        />
      );
    }

    if (!activeLote || !activeAnalytics) {
      return (
        <div className={`p-5 text-center ${FARM_UI.card}`}>
          <p className={`text-base ${FARM_UI.headingText}`}>Primero crea o selecciona un lote</p>
          <p className={`mt-1 text-[13px] ${FARM_UI.mutedText}`}>
            Esta herramienta usa los datos de un lote activo para calcular indicadores o guías.
          </p>
          <button
            type="button"
            onClick={() => setSubVistaMas('lotes')}
            className={`${FARM_UI.btnPrimary} mt-4`}
          >
            Ir a Lotes y galpones
          </button>
        </div>
      );
    }

    if (subVistaMas === 'manejos') {
      return (
        <ManejosView
          lote={activeLote}
          granjaId={settings.granjaId}
          dispositivoId={settings.dispositivoId}
          activeUser={activeUser}
          manejosCalculados={activeAnalytics.manejosCalculados}
          onSaveManejo={(rec) => putSyncRecord('manejosSanitarios', rec, `Manejo guardado.`)}
          onDeleteManejo={(id) =>
            softDeleteSyncRecord('manejosSanitarios', id, 'Manejo eliminado.')
          }
        />
      );
    }

    if (subVistaMas === 'inventarios') {
      return (
        <InventariosView
          lote={activeLote}
          lotes={lotes}
          granjaId={settings.granjaId}
          dispositivoId={settings.dispositivoId}
          activeUser={activeUser}
          inventarioResumen={activeAnalytics.inventarioResumen}
          movimientos={movimientosInventario}
          config={settings.inventarioConfig}
          productosConcentrado={productosConcentrado}
          movimientosConcentrado={movimientosConcentrado}
          registrosLevante={registrosLevante}
          registrosProduccion={registrosProduccion}
          onSaveMovimiento={(rec) =>
            putSyncRecord('movimientosInventario', rec, 'Movimiento de inventario guardado.')
          }
          onDeleteMovimiento={(id) =>
            softDeleteSyncRecord('movimientosInventario', id, 'Movimiento eliminado.')
          }
          onUpdateConfig={(next: InventarioConfig) =>
            handleUpdateSettings({ inventarioConfig: next })
          }
          onSaveProductoConcentrado={(prod) =>
            putSyncRecord(
              'productosConcentrado',
              prod,
              `Producto de concentrado "${prod.nombre}" guardado.`
            )
          }
          onDeleteMovimientoConcentrado={(id) =>
            softDeleteSyncRecord(
              'movimientosConcentrado',
              id,
              'Movimiento de concentrado eliminado.'
            )
          }
          onOpenConcentradoModal={(mode, prodId, editingMov) =>
            setConcentradoModal({
              mode,
              productoId: prodId ?? null,
              editingMov: editingMov ?? null,
            })
          }
          onOpenBodega={() => setSubVistaMas('bodega')}
        />
      );
    }

    if (subVistaMas === 'guias') {
      return (
        <GuiasView
          lote={activeLote}
          granjaId={settings.granjaId}
          dispositivoId={settings.dispositivoId}
          activeUser={activeUser}
          guiasCustom={guiasCustom}
          onSaveGuiasBulk={async (rows) => {
            await db.guiasGeneticas.bulkPut(rows);
            void queueCloudSyncMutation('guiasGeneticas', 'all', settings.granjaId, 'upsert');
            await reloadAllFromDexie(settings);
            showToast('Guía genética actualizada.');
          }}
        />
      );
    }

    return null;
  };

  const renderMainContent = () => {
    if (!isAdminRole(activeUser.rol) && (activeTab === 'dinero' || moneyRouteBlocked)) {
      return (
        <div
          role="alert"
          className={`mx-auto my-6 max-w-md space-y-4 p-6 text-center ${FARM_UI.card}`}
        >
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[#FFF1D6] text-[#8A5300] dark:bg-[#3D290D] dark:text-[#FFD27D]">
            <Lock className="h-7 w-7" strokeWidth={2} />
          </div>
          <h2 className={`text-lg ${FARM_UI.headingText}`}>
            {RESTRICTED_MONEY_SECTION_MESSAGE}
          </h2>
          <p className={`text-sm ${FARM_UI.mutedText}`}>
            Tu cuenta tiene rol Operario. Puedes registrar recogidas, alimento, aves y consultar las bodegas e historial semanal.
          </p>
          <button
            type="button"
            onClick={handleReturnHomeFromRestricted}
            className={`${FARM_UI.btnPrimary} w-full sm:w-auto`}
          >
            Volver a Inicio
          </button>
        </div>
      );
    }

    if (activeTab === 'mas') {
      return (
        <MoreHubView
          subVista={subVistaMas}
          onChangeSubVista={setSubVistaMas}
          settings={settings}
          usuarios={usuarios}
          activeUser={activeUser}
          unsyncedCount={unsyncedCount}
          conflictCount={activeConflictsCount}
          sanitaryAlertCount={sanitaryAlertCount}
          lowStockCount={lowStockCount}
          bodegaSaldoLabel={formatPanalesYHuevos(
            bodegaEstado.totalSaldoActualHuevos,
            huevosPorPanal,
            settings.modoVistaBodega,
            false
          )}
          concentradoSaldoLabel={`${formatNumber(concentradoEstado.totalSaldoBultos, 1)} bultos`}
          concentradoAlertCount={concentradoAlertCount}
          cierrePendiente={!cierreEstadoHoy.cierreGuardado?.confirmado}
          diasSinCierreCount={cierreEstadoHoy.diasSinCierreConfirmado.length}
          ventasHuevo={ventasHuevo}
          deviceSerieLetra={deviceSerieLetra}
          onUpdateSettings={handleUpdateSettings}
          farmMembers={farmMembers}
          authEmail={firebaseUser?.email ?? settings.cachedAuthEmail ?? null}
          cloudUsageStats={cloudUsageStats}
          cloudSyncState={cloudSyncState}
          onSignOutGoogle={handleSignOutGoogle}
          onSwitchGoogleAccount={handleSwitchGoogleAccount}
          onSaveFarmMember={async ({ email, nombre, rol, activo }) => {
            await addOrUpdateFarmMember({
              farmId: settings.granjaId,
              email,
              nombre,
              rol,
              activo,
              dispositivoId: settings.dispositivoId,
              autor: `${activeUser.nombre} (${activeUser.rol})`,
            });
            await reloadAllFromDexie(settings);
            showToast(`Acceso actualizado para ${email} (${rol}).`);
          }}
          onLockPhoneNow={() => {
            setPinLockInput('');
            setPinLockError(null);
            setIsPhoneLocked(true);
          }}
          onOpenExcelModal={() => {
            if (isAdminRole(activeUser.rol)) setShowExcelModal(true);
          }}
          onExportBackup={handleExportJSON}
          onImportBackup={handleImportJSON}
          onLoadExample={handleLoadExample}
          onDeleteExampleData={handleDeleteExampleData}
          exampleDataCount={exampleDataCount}
          datosLimpiezaProps={{
            activeUser,
            settings,
            lotes,
            recogidasHuevo,
            registrosAlimentoDia,
            registrosLevante,
            registrosProduccion,
            clasificacionesHuevo,
            cierresRecogida,
            alertasProductivas,
            manejosSanitarios: manejos,
            movimientosInventario,
            costosLevante,
            costosProduccion,
            ventasSemanales,
            resumenesSemana,
            ventasHuevo,
            cobrosAbono,
            clientesHuevo,
            otrasSalidasHuevo,
            ajustesBodega,
            cierresDia,
            pedidosHuevo,
            salidasHuevo,
            movimientosConcentrado,
            gastosGenerales,
            gastosRecurrentes,
            bitacoraBorrados,
            deletionCheckpoint,
            cloudDeleteProgress,
            onExecuteDeletionPlan: handleExecuteDeletionPlan,
            onResumeCloudDeletion: handleResumeCloudDeletion,
            onExportJsonBackup: handleExportJSON,
            onOpenExcelModal: () => {
              if (isAdminRole(activeUser.rol)) setShowExcelModal(true);
            },
            onReauthGoogle: reauthenticateCurrentGoogleUser,
          }}
          onOpenTutorial={() => setShowTutorial(true)}
        >
          {renderMoreSubVista()}
        </MoreHubView>
      );
    }

    if (!activeLote || !activeAnalytics) {
      return (
        <LotsView
          lotes={lotes}
          activeLoteId={null}
          granjaId={settings.granjaId}
          dispositivoId={settings.dispositivoId}
          activeUser={activeUser}
          avesEncasetadasByLote={{}}
          historialPorRegistro={historialPorRegistro}
          onSelectLote={async (id) => handleUpdateSettings({ activeLoteId: id })}
          onSaveLote={async (lote) => {
            await putSyncRecord('lotes', lote, `Lote ${lote.numeroLote} creado.`);
            await handleUpdateSettings({ activeLoteId: lote.id });
          }}
          onDeleteLote={async (id) => softDeleteSyncRecord('lotes', id, 'Lote eliminado.')}
        />
      );
    }

    if (activeTab === 'inicio') {
      return (
        <DashboardView
          lote={activeLote}
          granjaId={settings.granjaId}
          dispositivoId={settings.dispositivoId}
          activeUser={activeUser}
          edadDiasHoy={activeAnalytics.edadDiasHoy}
          edadSemanasHoy={activeAnalytics.edadSemanasHoy}
          avesEncasetadas={activeAnalytics.avesEncasetadas}
          saldoAvesActual={activeAnalytics.saldoAvesActual}
          saldoAlimentoActualKg={activeAnalytics.saldoAlimentoActualKg}
          saldoAlimentoActualBultos={activeAnalytics.saldoAlimentoActualBultos}
          huevosPorPanal={huevosPorPanal}
          bodegaSaldoTotalHuevos={bodegaEstado.totalSaldoActualHuevos}
          huevosEnvejecidos={bodegaEstado.huevosEnvejecidos}
          diasAlertaVejezHuevo={settings.diasAlertaVejezHuevo}
          cierreEstadoHoy={cierreEstadoHoy}
          horaRecordatorioCierre={settings.horaRecordatorioCierre}
          bodegaManana={bodegaManana}
          clientesHuevo={clientesHuevo}
          onSavePedido={(p) =>
            putSyncRecord('pedidosHuevo', p, 'Pedido para mañana guardado.')
          }
          onDeletePedido={(id) =>
            softDeleteSyncRecord('pedidosHuevo', id, 'Pedido eliminado.')
          }
          levanteDias={activeAnalytics.levanteDias}
          produccionDias={activeAnalytics.produccionDias}
          levanteSemanas={activeAnalytics.levanteSemanas}
          produccionSemanas={activeAnalytics.produccionSemanas}
          guiasCustom={guiasCustom}
          alertasLote={alertasActiveLote}
          alertasConfig={alertasConfig}
          porVerificarCount={porVerificarLoteCount}
          faltaAlimentoHoy={faltaAlimentoHoy}
          recogidasHoyParcial={recogidasHoyParcial}
          onToggleAlertaChecklist={handleToggleAlertaChecklist}
          onAtenderAlerta={handleAtenderAlerta}
          costosProduccionCalculados={activeAnalytics.costosProduccionCalculados}
          ventasYBalance={activeAnalytics.ventasYBalance}
          vendidoEstaSemanaCOP={dashboardSalesKpis.vendidoEstaSemanaCOP}
          huevosVendidosSemana={dashboardSalesKpis.huevosVendidosSemana}
          porCobrarTotalCOP={dashboardSalesKpis.porCobrarTotalCOP}
          clientesEnMoraCount={dashboardSalesKpis.clientesEnMoraCount}
          manejosCalculados={activeAnalytics.manejosCalculados}
          stockAlertas={activeAnalytics.inventarioResumen.alertas}
          missingLevanteDates={activeAnalytics.missingLevanteDates}
          missingProduccionDates={activeAnalytics.missingProduccionDates}
          clasificacionesConAlertaNegativa={activeAnalytics.clasificacionesConAlertaNegativa}
          conflictCount={activeConflictsCount}
          backupDue={backupDue}
          concentradoEstado={concentradoEstado}
          gastosSemanaCOP={gastosEstado.totalSemanaActualCOP}
          pendientesRevisionGastosCount={gastosEstado.pendientesRevisionCount}
          gastosRecurrentesVencidos={gastosEstado.recurrentesVencidos}
          categoriasGastoConfig={categoriasGastoConfig}
          onOpenNuevaEntradaConcentrado={openNuevaEntradaConcentrado}
          onRegistrarGastoRecurrente={(rec) => {
            if (isAdminRole(activeUser.rol)) setGastoModal({ editing: null, fromRecurrente: rec });
          }}
          onOpenGastos={openGastosEnDinero}
          onGoToTab={goToTab}
          onDownloadExcel={() => {
            if (isAdminRole(activeUser.rol)) setShowExcelModal(true);
          }}
          cloudHistoryLoaded={Boolean(settings.cloudHistoryLoaded)}
          isBodegaSyncReady={isBodegaSyncReady}
          loadingFullHistory={loadingFullHistory}
          onLoadFullHistory={handleLoadFullHistory}
        />
      );
    }

    if (activeTab === 'registrar') {
      return (
        <RegisterTodayView
          lote={activeLote}
          lotes={lotes}
          granjaId={settings.granjaId}
          dispositivoId={settings.dispositivoId}
          activeUser={activeUser}
          avesEncasetadas={activeAnalytics.avesEncasetadas}
          levanteDias={activeAnalytics.levanteDias}
          produccionDias={activeAnalytics.produccionDias}
          allLevanteRaw={registrosLevante}
          allProduccionRaw={registrosProduccion}
          recogidasHuevo={recogidasHuevo}
          cierresRecogida={cierresRecogida}
          registrosAlimentoDia={registrosAlimentoDia}
          clasificacionRecords={clasificacionesHuevo}
          ventasHuevo={ventasHuevo}
          otrasSalidasHuevo={otrasSalidasHuevo}
          guiasCustom={guiasCustom}
          productosConcentrado={productosConcentrado}
          movimientosConcentrado={movimientosConcentrado}
          alertasConfig={alertasConfig}
          huevosPorPanal={huevosPorPanal}
          huevosEnBodegaTotalHuevos={bodegaEstado.totalSaldoActualHuevos}
          historialPorRegistro={historialPorRegistro}
          onOpenBodegaHuevo={() => goToTab('mas', 'bodega')}
          onOpenBodegaConcentrado={() => goToTab('mas', 'concentrado')}
          offlineBanner={<OfflineStatusBanner />}
          onSelectLote={async (id) => handleUpdateSettings({ activeLoteId: id })}
          onSaveRecogida={handleSaveRecogida}
          onDeleteRecogida={handleDeleteRecogida}
          onConfirmarPorVerificar={handleConfirmarPorVerificar}
          onCerrarRecogidasDia={handleCerrarRecogidasDia}
          onSaveAlimentoDia={handleSaveAlimentoDia}
          onDeleteAlimentoDia={handleDeleteAlimentoDia}
          onSaveLevante={async (rec, silent) => {
            await putSyncRecord(
              'registrosLevante',
              rec,
              silent ? undefined : 'Registro de aves en levante guardado.',
              silent
            );
            await syncAlertasProductivasForDates(rec.loteId, [rec.fecha]);
            if (!silent) triggerEggDrop('¡Registro del galpón guardado!');
          }}
          onSaveProduccion={async (rec, silent) => {
            await putSyncRecord(
              'registrosProduccion',
              rec,
              silent ? undefined : 'Registro de aves y bajas guardado.',
              silent
            );
            await syncAlertasProductivasForDates(rec.loteId, [rec.fecha]);
            if (!silent) triggerEggDrop('¡Registro de aves actualizado!');
          }}
          onDeleteAvesDia={handleDeleteAvesDia}
          onSaveClasificacion={async (rec, silent, baselineActualizadoEn) => {
            const commitClasif = async () => {
              await putSyncRecord(
                'clasificacionesHuevo',
                rec,
                silent ? undefined : 'Clasificación guardada.',
                silent
              );
              if (!silent) triggerEggDrop('¡Bandejas clasificadas guardadas!');
            };
            if (silent) {
              await commitClasif();
              return true;
            }
            return runWithCloudConflictGuard({
              tabla: 'clasificacionesHuevo',
              recordId: rec.id,
              recordLabel: `Clasificación de huevo (${rec.fecha})`,
              localRecord: rec as unknown as Record<string, unknown>,
              baselineActualizadoEn,
              onCommit: commitClasif,
            });
          }}
          onOpenNuevaVenta={() => {
            if (isAdminRole(activeUser.rol)) setShowNuevaVenta(true);
          }}
          onOpenOtraSalida={() => {
            if (isAdminRole(activeUser.rol)) setShowOtraSalida(true);
          }}
          onDeleteOtraSalida={(id) =>
            softDeleteSyncRecord('otrasSalidasHuevo', id, 'Salida de huevo eliminada.')
          }
          onOpenNuevaEntradaConcentrado={openNuevaEntradaConcentrado}
        />
      );
    }

    if (activeTab === 'semana') {
      return (
        <WeekAndHistoryView
          lote={activeLote}
          activeUser={activeUser}
          levanteDias={activeAnalytics.levanteDias}
          levanteSemanas={activeAnalytics.levanteSemanas}
          produccionDias={activeAnalytics.produccionDias}
          produccionSemanas={activeAnalytics.produccionSemanas}
          clasificacionDias={activeAnalytics.clasificacionDias}
          salidasLote={activeAnalytics.salidasLote}
          ventasHuevo={ventasHuevo}
          otrasSalidasHuevo={otrasSalidasHuevo}
          saldoHuevoGranja={bodegaEstado.totalSaldoActualHuevos}
          huevosPorPanal={huevosPorPanal}
          asignacionesPorVentaId={bodegaEstado.asignacionesPorVentaId}
          resumenesSemana={resumenesSemana}
          cloudHistoryLoaded={Boolean(settings.cloudHistoryLoaded)}
          loadingFullHistory={loadingFullHistory}
          onLoadFullHistory={handleLoadFullHistory}
          onDownloadExcel={() => {
            if (isAdminRole(activeUser.rol)) setShowExcelModal(true);
          }}
          onDeleteLevante={(id) =>
            softDeleteSyncRecord('registrosLevante', id, 'Registro de levante eliminado.')
          }
          onDeleteProduccion={(id) =>
            softDeleteSyncRecord('registrosProduccion', id, 'Registro de producción eliminado.')
          }
          onDeleteSalida={(id) =>
            softDeleteSyncRecord('salidasHuevo', id, 'Salida de huevo eliminada.')
          }
          onOpenFactura={(ventaId) => {
            if (isAdminRole(activeUser.rol)) openFacturaModal(ventaId);
          }}
          onDeleteOtraSalida={(id) =>
            softDeleteSyncRecord('otrasSalidasHuevo', id, 'Salida de huevo eliminada.')
          }
          onUpdateEggWeights={(weights: EggWeightConfig) =>
            putSyncRecord(
              'lotes',
              {
                ...activeLote,
                pesosHuevoConfig: weights,
                actualizadoEn: nextHlc(settings.dispositivoId),
                dispositivoId: settings.dispositivoId,
              },
              'Pesos de huevo actualizados.'
            )
          }
          onGoToRegister={() => setActiveTab('registrar')}
          onOpenNuevaVenta={() => {
            if (isAdminRole(activeUser.rol)) setShowNuevaVenta(true);
          }}
          onOpenOtraSalida={() => {
            if (isAdminRole(activeUser.rol)) setShowOtraSalida(true);
          }}
        />
      );
    }

    return (
      <MoneyView
        lote={activeLote}
        lotes={lotes}
        granjaId={settings.granjaId}
        dispositivoId={settings.dispositivoId}
        activeUser={activeUser}
        costosLevanteCalculados={activeAnalytics.costosLevanteCalculados}
        costosLevanteManual={costosLevante}
        valorPollonaCOP={activeAnalytics.valorPollonaCOP}
        costosProduccionCalculados={activeAnalytics.costosProduccionCalculados}
        costosProduccionManual={costosProduccion}
        ventasYBalance={activeAnalytics.ventasYBalance}
        produccionDias={activeAnalytics.produccionDias}
        allLevanteRaw={registrosLevante}
        allProduccionRaw={registrosProduccion}
        costosParametros={settings.costosParametros}
        ventasHuevo={ventasHuevo}
        cobrosAbono={cobrosAbono}
        clientesHuevo={clientesHuevo}
        preciosCalidad={preciosCalidad}
        otrasSalidasHuevo={otrasSalidasHuevo}
        diasAlertaCobro={settings.diasAlertaCobro}
        huevosPorPanal={huevosPorPanal}
        metodoCosteoHuevo={settings.metodoCosteoHuevo}
        farmWeightedAvgCostCOP={farmWeightedAvgCostCOP}
        asignacionesPorVentaId={bodegaEstado.asignacionesPorVentaId}
        nextReciboPreview={nextReciboPreview.numeroRecibo}
        serieDispositivo={deviceSerieLetra}
        gastosGenerales={gastosGenerales}
        historialPorRegistro={historialPorRegistro}
        gastosRecurrentes={gastosRecurrentes}
        categoriasGastoConfig={categoriasGastoConfig}
        initialTab={moneyInitialTab}
        onSaveCostoLevante={(rec) =>
          putSyncRecord('costosLevante', rec, `Costos semana ${rec.semana} guardados.`)
        }
        onSaveCostoProduccion={(rec) =>
          putSyncRecord('costosProduccion', rec, `Costos semana ${rec.semana} guardados.`)
        }
        onSaveVentaSemanal={(rec) =>
          putSyncRecord('ventasSemanales', rec, `Venta semana ${rec.semana} guardada.`)
        }
        onUpdateCostosParametros={(next: CostosParametros) =>
          handleUpdateSettings({ costosParametros: next })
        }
        onUpdateDiasAlertaCobro={(dias: number) =>
          handleUpdateSettings({ diasAlertaCobro: dias })
        }
        onSavePrecioCalidad={(rec) =>
          putSyncRecord('preciosCalidad', rec, `Precio de ${getCalidadLabel(rec.calidad)} actualizado a ${formatCOP(rec.precioPorHuevoCOP)}.`)
        }
        onSavePreciosBulk={async (recs) => {
          if (recs.length === 0) return;
          const stampedList: PrecioCalidadHuevo[] = [];
          const prevList: Array<(SyncMeta & Record<string, unknown>) | undefined> = [];
          for (const r of recs) {
            const prevP = (await db.preciosCalidad.get(r.id)) as
              | (SyncMeta & Record<string, unknown>)
              | undefined;
            prevList.push(prevP);
            stampedList.push(stampSyncMeta(r, prevP));
          }
          await db.preciosCalidad.bulkPut(stampedList);
          for (let i = 0; i < stampedList.length; i++) {
            const stamped = stampedList[i];
            const prevP = prevList[i];
            void queueCloudSyncMutation('preciosCalidad', stamped.id, settings.granjaId, 'upsert');
            await recordHistorialCambio(
              'preciosCalidad',
              prevP && !prevP.eliminadoEn ? 'edito' : 'creo',
              stamped as unknown as Record<string, unknown>,
              prevP ?? null
            );
          }
          await reloadAllFromDexie(settings);
          showToast(
            recs.length === 1
              ? `Precio de ${getCalidadLabel(recs[0].calidad)} actualizado a ${formatCOP(recs[0].precioPorHuevoCOP)}`
              : `Se actualizaron ${recs.length} precios vigentes.`
          );
        }}
        onSaveCliente={(cli) =>
          putSyncRecord('clientesHuevo', cli, `Precios especiales de ${cli.nombre} guardados.`)
        }
        onDeletePrecioCalidad={(id) =>
          softDeleteSyncRecord('preciosCalidad', id, 'Precio eliminado.')
        }
        onSaveAbono={handleSaveAbono}
        onDeleteAbono={handleDeleteAbono}
        onOpenFactura={(ventaId) => openFacturaModal(ventaId)}
        onShareFacturaPng={openFacturaPng}
        onShareAbonoPng={openAbonoPng}
        onShareEstadoCuenta={openEstadoCuentaPng}
        onReabrirFactura={handleReabrirFactura}
        onOpenNuevoGasto={(editing, fromRecurrente) =>
          setGastoModal({ editing: editing ?? null, fromRecurrente: fromRecurrente ?? null })
        }
        onDeleteGasto={(id) =>
          softDeleteSyncRecord('gastosGenerales', id, 'Gasto eliminado.')
        }
        onAprobarGasto={(gasto) =>
          putSyncRecord(
            'gastosGenerales',
            {
              ...gasto,
              revisadoPorAdmin: true,
              actualizadoEn: nextHlc(settings.dispositivoId),
              dispositivoId: settings.dispositivoId,
              autor: `${activeUser.nombre} (${activeUser.rol})`,
            },
            'Gasto aprobado por Administrador.'
          )
        }
        onToggleRecurrente={(rec) =>
          putSyncRecord(
            'gastosRecurrentes',
            {
              ...rec,
              activo: !rec.activo,
              actualizadoEn: nextHlc(settings.dispositivoId),
              dispositivoId: settings.dispositivoId,
              autor: `${activeUser.nombre} (${activeUser.rol})`,
            },
            !rec.activo ? 'Recordatorio activado.' : 'Recordatorio pausado.'
          )
        }
        onDeleteRecurrente={(id) =>
          softDeleteSyncRecord('gastosRecurrentes', id, 'Gasto recurrente eliminado.')
        }
        onOpenNuevaVenta={() => setShowNuevaVenta(true)}
        onOpenOtraSalida={() => setShowOtraSalida(true)}
        onDownloadExcel={() => setShowExcelModal(true)}
        onCompletarValorVenta={handleCompletarValorVenta}
        onDeleteOtraSalida={(id) =>
          softDeleteSyncRecord('otrasSalidasHuevo', id, 'Salida de huevo eliminada.')
        }
      />
    );
  };

  const userInitial = (activeUser.nombre || 'U').trim().charAt(0).toUpperCase();

  const renderScrollableLoteSelector = () => {
    if (lotes.length === 0) return null;
    return (
      <div className="relative w-full">
        <select
          aria-label="Lote activo"
          value={activeLote?.id ?? ''}
          onChange={(e) => handleUpdateSettings({ activeLoteId: e.target.value })}
          className="min-h-[48px] w-full appearance-none truncate rounded-[14px] border border-[#E8D9B8] bg-[#FFFFFF] py-2 pl-3.5 pr-10 text-sm font-bold text-[#2B1D10] shadow-[0_2px_10px_rgba(43,29,16,0.04)] focus:border-[#1F4A2A] dark:border-[#4A3625] dark:bg-[#261B12] dark:text-[#FFF8EC]"
        >
          {lotes.map((l) => {
            const sem = Math.max(
              1,
              Math.ceil(getDiaVida(l.fechaNacimiento, todayISO()) / 7)
            );
            return (
              <option key={l.id} value={l.id}>
                {l.numeroLote} · Galpón {l.numeroGalpon} · Sem. {sem}
              </option>
            );
          })}
        </select>
        <ChevronDown
          className="pointer-events-none absolute right-3 top-1/2 h-5 w-5 -translate-y-1/2 text-[#5E4630] dark:text-[#DFCEB4]"
          strokeWidth={2}
          aria-hidden="true"
        />
      </div>
    );
  };

  return (
    <div className="min-h-[100dvh] bg-[#FFF8EC] text-[#2B1D10] dark:bg-[#1A120B] dark:text-[#FFF8EC] lg:flex">
      <EggDropCelebration visible={eggDropState.visible} message={eggDropState.message} />

      {/* Barra lateral en tablet/computador */}
      <aside className="hidden lg:flex lg:w-64 lg:shrink-0 lg:flex-col lg:border-r lg:border-[#E8D9B8] lg:bg-[#FFFDF7] dark:lg:border-[#4A3625] dark:lg:bg-[#261B12]">
        <div className="relative flex items-center gap-3 overflow-hidden border-b border-[#E8D9B8] px-5 py-4 text-[#5E4630] dark:border-[#4A3625] dark:text-[#DFCEB4]">
          <HeaderFeatherPattern />
          <div className="relative flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-[#E8D9B8] bg-[#FFFFFF] p-1 shadow-sm dark:border-[#4A3625] dark:bg-[#1A120B]">
            <img
              src="/logo_ecohuevos_sin_fondo.png"
              alt="Ecohuevos"
              className="h-9 w-9 object-contain"
            />
          </div>
          <div className="relative min-w-0">
            <p className="font-display text-base font-extrabold leading-tight text-[#2B1D10] dark:text-[#FFF8EC]">
              Ecohuevos
            </p>
            <p className="text-[13px] font-medium text-[#5E4630] dark:text-[#DFCEB4]">
              Control en tiempo real
            </p>
          </div>
        </div>

        <nav className="flex-1 space-y-1.5 p-3" aria-label="Menú principal">
          {navItems.map((item) => {
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => goToTab(item.id)}
                className={`flex min-h-[48px] w-full items-center justify-between gap-3 rounded-[16px] px-4 text-sm font-bold transition-colors ${
                  active
                    ? item.id === 'registrar'
                      ? 'bg-[#F2A81D] text-[#2B1D10]'
                      : 'bg-[#E4F2E6] text-[#1F4A2A] dark:bg-[#1B341E] dark:text-[#7CD481]'
                    : 'text-[#2B1D10] hover:bg-[#FFF8EC] dark:text-[#FFF8EC] dark:hover:bg-[#312317]'
                }`}
              >
                <span className="flex items-center gap-3">
                  {item.icon}
                  <span>{item.label}</span>
                </span>
                {item.id === 'inicio' && inicioAlertBadgeCount > 0 && (
                  <span className="rounded-full bg-[#B3261E] px-2 py-0.5 text-[12px] font-extrabold text-white">
                    {inicioAlertBadgeCount}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="border-t border-[#E8D9B8] p-4 text-[13px] dark:border-[#4A3625]">
          <button
            type="button"
            onClick={() => goToTab('mas', 'usuarios')}
            className="flex min-h-[48px] w-full items-center justify-between rounded-[16px] border border-[#E8D9B8] bg-[#FFFFFF] px-3.5 py-2 text-left dark:border-[#4A3625] dark:bg-[#1A120B]"
          >
            <div className="min-w-0">
              <p className="truncate font-bold text-[#2B1D10] dark:text-[#FFF8EC]">{activeUser.nombre}</p>
              <p className="truncate text-[#5E4630] dark:text-[#DFCEB4]">{activeUser.rol}</p>
            </div>
            {settings.pinLockEnabled ? (
              <Lock className="h-4 w-4 shrink-0 text-[#8A5300] dark:text-[#F5B536]" strokeWidth={2} />
            ) : (
              <UserCheck className="h-4 w-4 shrink-0 text-[#1F4A2A] dark:text-[#7CD481]" strokeWidth={2} />
            )}
          </button>
        </div>
      </aside>

      {/* Columna principal */}
      <div className="flex min-w-0 flex-1 flex-col bg-[#FFF8EC] dark:bg-[#1A120B]">
        {/* Encabezado compacto (1 sola fila fija de 56 px en #FFFDF7 con línea fina #E8D9B8) */}
        <header className="sticky top-0 z-30 h-14 border-b border-[#E8D9B8] bg-[#FFFDF7] px-3 text-[#5E4630] dark:border-[#4A3625] dark:bg-[#261B12] dark:text-[#DFCEB4] sm:px-6">
          <div className="mx-auto flex h-full max-w-6xl items-center justify-between gap-2">
            {/* Fila 1: Emblema 40 px izquierda + Ecohuevos; nube de conexión + avatar circular derecha */}
            <div className="flex min-w-0 items-center gap-2.5">
              <img
                src="/assets/aistudio/emblema_ecohuevos_6634f126.png"
                alt="Ecohuevos"
                className="h-10 w-10 shrink-0 object-contain"
              />
              <span className="truncate font-display text-lg font-extrabold text-[#2B1D10] dark:text-[#FFF8EC]">
                Ecohuevos
              </span>
              <span className="hidden truncate text-[13px] font-medium text-[#5E4630] dark:text-[#DFCEB4] md:inline">
                · {getGreetingByHour(settings.granjaNombre)}
              </span>
            </div>

            <div className="relative flex shrink-0 items-center gap-1.5">
              {/* Indicador de conexión: ícono de nube con punto de estado (texto al tocar) */}
              <button
                type="button"
                aria-expanded={isCloudMenuOpen}
                aria-haspopup="dialog"
                aria-label={
                  cloudSyncState.status === 'quota_exceeded'
                    ? 'Límite diario de nube alcanzado'
                    : cloudSyncState.status === 'syncing'
                    ? 'Enviando cambios a la nube'
                    : cloudSyncState.status === 'offline_pending'
                    ? `Sin conexión: ${cloudSyncState.pendingCount} cambios por enviar`
                    : 'Conectado a la nube'
                }
                onClick={() => {
                  setIsAccountMenuOpen(false);
                  setIsCloudMenuOpen((prev) => !prev);
                }}
                className="relative flex h-11 w-11 min-h-[44px] min-w-[44px] items-center justify-center rounded-full border border-[#E8D9B8] bg-[#FFFFFF] text-[#2B1D10] transition-colors hover:bg-[#FFF8EC] dark:border-[#4A3625] dark:bg-[#1A120B] dark:text-[#FFF8EC] dark:hover:bg-[#312317]"
              >
                {cloudSyncState.status === 'offline_pending' ? (
                  <CloudOff className="h-5 w-5 text-[#8A5300] dark:text-[#FFD27D]" strokeWidth={2} />
                ) : (
                  <Cloud className="h-5 w-5 text-[#1F4A2A] dark:text-[#7CD481]" strokeWidth={2} />
                )}
                <span
                  className={`absolute right-1.5 top-1.5 flex h-2.5 w-2.5 items-center justify-center rounded-full border-2 border-[#FFFFFF] dark:border-[#1A120B] ${
                    cloudSyncState.status === 'quota_exceeded'
                      ? 'bg-[#B3261E]'
                      : cloudSyncState.status === 'offline_pending'
                      ? 'bg-[#F2A81D]'
                      : cloudSyncState.status === 'syncing'
                      ? 'animate-pulse bg-[#2563EB]'
                      : 'bg-[#2E7D32]'
                  }`}
                />
                {cloudSyncState.status === 'offline_pending' && cloudSyncState.pendingCount > 0 && (
                  <span className="absolute -bottom-0.5 -right-0.5 flex h-5 min-w-[20px] items-center justify-center rounded-full bg-[#F2A81D] px-1 text-[11px] font-extrabold text-[#2B1D10] tabular-nums">
                    {cloudSyncState.pendingCount > 99 ? '99+' : cloudSyncState.pendingCount}
                  </span>
                )}
              </button>

              {/* Avatar circular con inicial del usuario */}
              <button
                type="button"
                aria-expanded={isAccountMenuOpen}
                aria-haspopup="menu"
                aria-label={`Cuenta de ${activeUser.nombre} (${activeUser.rol})`}
                onClick={() => {
                  setIsCloudMenuOpen(false);
                  setIsAccountMenuOpen((prev) => !prev);
                }}
                className="flex h-11 w-11 min-h-[44px] min-w-[44px] items-center justify-center rounded-full p-0.5 transition-transform active:scale-95"
              >
                <span className="flex h-9 w-9 items-center justify-center rounded-full bg-[#1F4A2A] font-display text-sm font-extrabold text-white shadow-sm dark:bg-[#2B6A3B]">
                  {userInitial}
                </span>
              </button>

                {/* Popover de estado de conexión */}
                {isCloudMenuOpen && (
                  <>
                    <div
                      className="fixed inset-0 z-30"
                      onClick={() => setIsCloudMenuOpen(false)}
                      aria-hidden="true"
                    />
                    <div
                      role="dialog"
                      aria-label="Estado de conexión"
                      className="absolute right-0 top-[calc(100%+8px)] z-40 w-72 max-w-[calc(100vw-1.5rem)] rounded-[16px] border border-[#E8D9B8] bg-[#FFFFFF] p-4 shadow-2xl dark:border-[#4A3625] dark:bg-[#261B12]"
                    >
                      <div className="flex items-center gap-2.5">
                        <span
                          className={`h-3 w-3 shrink-0 rounded-full ${
                            cloudSyncState.status === 'quota_exceeded'
                              ? 'bg-[#B3261E]'
                              : cloudSyncState.status === 'offline_pending'
                              ? 'bg-[#F2A81D]'
                              : cloudSyncState.status === 'syncing'
                              ? 'bg-[#2563EB]'
                              : 'bg-[#2E7D32]'
                          }`}
                        />
                        <p className="font-display text-sm font-extrabold text-[#2B1D10] dark:text-[#FFF8EC]">
                          {cloudSyncState.status === 'quota_exceeded'
                            ? 'Límite diario alcanzado · Guardado local'
                            : cloudSyncState.status === 'syncing'
                            ? 'Enviando cambios...'
                            : cloudSyncState.status === 'offline_pending'
                            ? cloudSyncState.pendingCount > 0
                              ? `Sin conexión: ${cloudSyncState.pendingCount} cambios por enviar`
                              : 'Sin conexión a internet'
                            : 'Conectado'}
                        </p>
                      </div>
                      <p className="mt-1.5 text-[13px] text-[#5E4630] dark:text-[#DFCEB4]">
                        {cloudSyncState.status === 'connected'
                          ? 'Todos los cambios están guardados y sincronizados en tiempo real.'
                          : 'Los cambios quedan seguros en este teléfono y se enviarán al recuperar señal.'}
                      </p>
                      <div className="mt-3 flex flex-col gap-2">
                        <button
                          type="button"
                          onClick={() => goToTab('mas', 'estado_sincronizacion')}
                          className={`${FARM_UI.btnSecondary} w-full text-sm`}
                        >
                          <Activity className="h-4 w-4 text-[#0B5D73] dark:text-[#66C7E0]" strokeWidth={2} />
                          Estado de sincronización
                        </button>
                        <button
                          type="button"
                          onClick={() => goToTab('mas', 'sincronizar')}
                          className={`${FARM_UI.btnSecondary} w-full text-sm`}
                        >
                          <Cloud className="h-4 w-4 text-[#1F4A2A] dark:text-[#7CD481]" strokeWidth={2} />
                          Sincronización en la nube
                        </button>
                      </div>
                    </div>
                  </>
                )}

                {/* Menú de cuenta */}
                {isAccountMenuOpen && (
                  <>
                    <div
                      className="fixed inset-0 z-30"
                      onClick={() => setIsAccountMenuOpen(false)}
                      aria-hidden="true"
                    />
                    <div
                      role="menu"
                      className="absolute right-0 top-[calc(100%+8px)] z-40 w-72 max-w-[calc(100vw-1.5rem)] rounded-[16px] border border-[#E8D9B8] bg-[#FFFFFF] p-4 shadow-2xl dark:border-[#4A3625] dark:bg-[#261B12]"
                    >
                      <div className="border-b border-[#E8D9B8] pb-3 dark:border-[#4A3625]">
                        <p className="truncate font-display text-base font-extrabold text-[#2B1D10] dark:text-[#FFF8EC]">
                          {activeUser.nombre}
                        </p>
                        <p className="mt-0.5 break-all text-[13px] text-[#5E4630] dark:text-[#DFCEB4]">
                          {firebaseUser?.email ?? settings.cachedAuthEmail ?? 'Sesión local en caché'}
                        </p>
                        <span
                          className={`mt-2 inline-block rounded-[10px] px-2.5 py-1 text-[13px] font-extrabold ${
                            activeUser.rol === 'Administrador'
                              ? 'bg-[#EAF5EB] text-[#1F4A2A] dark:bg-[#1B341E] dark:text-[#A8E6AC]'
                              : 'bg-[#FFF1D6] text-[#8A5300] dark:bg-[#3D290D] dark:text-[#FFD27D]'
                          }`}
                        >
                          {activeUser.rol}
                        </span>
                      </div>

                      <div className="mt-3 flex flex-col gap-2">
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => goToTab('mas', 'usuarios')}
                          className={`${FARM_UI.btnSecondary} w-full justify-start px-3.5 text-sm`}
                        >
                          <Users className="h-4 w-4 text-[#5E4630] dark:text-[#F5B536]" strokeWidth={2} />
                          Personas
                        </button>
                        {settings.pinLockEnabled && (
                          <button
                            type="button"
                            role="menuitem"
                            onClick={() => {
                              setIsAccountMenuOpen(false);
                              setPinLockInput('');
                              setPinLockError(null);
                              setIsPhoneLocked(true);
                            }}
                            className={`${FARM_UI.btnSecondary} w-full justify-start px-3.5 text-sm`}
                          >
                            <Lock className="h-4 w-4 text-[#8A5300] dark:text-[#F5B536]" strokeWidth={2} />
                            Bloquear pantalla (PIN)
                          </button>
                        )}
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => void handleSwitchGoogleAccount()}
                          className={`${FARM_UI.btnSecondary} w-full justify-start px-3.5 text-sm`}
                        >
                          <UserCheck className="h-4 w-4 text-[#1F4A2A] dark:text-[#7CD481]" strokeWidth={2} />
                          Cambiar de cuenta
                        </button>
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => void handleSignOutGoogle()}
                          className={`${FARM_UI.btnSecondary} w-full justify-start border-[#B3261E]/40 px-3.5 text-sm text-[#B3261E] hover:bg-[#FDECEB] dark:border-[#F27C74]/40 dark:text-[#FFDAD6] dark:hover:bg-[#4A1D19]`}
                        >
                          <LogOut className="h-4 w-4 text-[#B3261E] dark:text-[#F27C74]" strokeWidth={2} />
                          Cerrar sesión
                        </button>
                      </div>
                    </div>
                  </>
                )}
              </div>
            </div>
        </header>

        <main className="mx-auto w-full max-w-6xl flex-1 px-3 pb-[calc(88px+env(safe-area-inset-bottom,0px))] pt-0 sm:px-6 lg:pb-8">
          {compatWarning && (
            <div className="pt-3">{compatBannerNode}</div>
          )}

          {appUpdateState.updateAvailable && (
            <div
              role="status"
              className="mt-3 flex flex-wrap items-center justify-between gap-2.5 rounded-[16px] border border-[#0B5D73]/30 bg-[#E6F4F7] px-3.5 py-2.5 text-sm font-bold text-[#0B5D73] shadow-sm dark:border-[#66C7E0]/40 dark:bg-[#0D2E38] dark:text-[#A9E5F4]"
            >
              <div className="flex items-center gap-2">
                <Download className="h-4 w-4 shrink-0" strokeWidth={2.2} />
                <span>Hay una versión nueva</span>
              </div>
              <button
                type="button"
                disabled={appUpdateState.updating}
                onClick={() => void applyAppUpdate(false)}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-[12px] bg-[#0B5D73] px-3.5 py-1.5 text-[13px] font-extrabold text-white transition-colors hover:bg-[#08495B] disabled:opacity-60 dark:bg-[#66C7E0] dark:text-[#08222A]"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${appUpdateState.updating ? 'animate-spin' : ''}`} />
                {appUpdateState.updating ? 'Actualizando…' : 'Actualizar ahora'}
              </button>
            </div>
          )}

          {backgroundFullSyncing && (
            <div
              role="status"
              className="mt-2.5 flex items-center gap-2 rounded-[14px] border border-[#1F4A2A]/25 bg-[#EAF5EB] px-3.5 py-2 text-[13px] font-bold text-[#1F4A2A] dark:border-[#7CD481]/30 dark:bg-[#1B341E] dark:text-[#A8E6AC]"
            >
              <RefreshCw className="h-4 w-4 shrink-0 animate-spin" />
              <span>Actualizando datos de la granja…</span>
            </div>
          )}

          <div className="mt-2.5 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2 px-1 text-[12px] font-semibold text-[#5E4630] dark:text-[#DFCEB4]">
              <span className="inline-flex items-center gap-1.5">
                <Clock className="h-3.5 w-3.5 shrink-0 opacity-80" strokeWidth={2} />
                <span>{syncFreshness.labelText}</span>
              </span>
              {manualRefreshing && (
                <span className="inline-flex items-center gap-1 text-[#0B5D73] dark:text-[#66C7E0]">
                  <RefreshCw className="h-3 w-3 animate-spin" />
                  Sincronizando…
                </span>
              )}
            </div>
            {syncFreshness.isStale && (
              <div
                role="alert"
                className="flex flex-wrap items-center justify-between gap-2.5 rounded-[16px] border border-[#F2A81D] bg-[#FFF4DB] px-3.5 py-2.5 text-sm font-bold text-[#6E4200] shadow-sm dark:border-[#D99B26] dark:bg-[#3A280A] dark:text-[#FFE099]"
              >
                <div className="flex items-center gap-2">
                  <AlertTriangle
                    className="h-4 w-4 shrink-0 text-[#B87200] dark:text-[#FFD27D]"
                    strokeWidth={2.2}
                  />
                  <span>Tus datos pueden estar desactualizados</span>
                </div>
                <button
                  type="button"
                  disabled={manualRefreshing || !isOnlineBrowser}
                  onClick={async () => {
                    setManualRefreshing(true);
                    try {
                      await reconnectAndCatchUpFromCloud('manual', { force: true });
                      showToast('Datos actualizados desde la nube.');
                    } catch (err) {
                      showToast(
                        err instanceof Error
                          ? err.message
                          : 'No se pudo actualizar en este momento.'
                      );
                    } finally {
                      setManualRefreshing(false);
                    }
                  }}
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-[12px] bg-[#F2A81D] px-3.5 py-1.5 text-[13px] font-extrabold text-[#2B1D10] hover:bg-[#DF9710] disabled:opacity-50"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${manualRefreshing ? 'animate-spin' : ''}`} />
                  {manualRefreshing ? 'Actualizando…' : 'Actualizar'}
                </button>
              </div>
            )}
          </div>

          {!(activeTab === 'registrar' && activeLote && activeAnalytics) && (
            <div className="space-y-3 pt-2.5">
              <OfflineStatusBanner />
              {activeTab !== 'mas' && renderScrollableLoteSelector()}
            </div>
          )}
          <div className={activeTab === 'registrar' && activeLote && activeAnalytics ? 'mt-2' : 'mt-3'}>
            <FirebaseErrorBoundary
              key={`${activeTab}-${subVistaMas}`}
              onGoHome={() => goToTab('inicio')}
            >
              {renderMainContent()}
            </FirebaseErrorBoundary>
          </div>
        </main>
      </div>

      {/* Navegación inferior fija para móvil (64 px + safe-area en #FFFDF7, sin franja oscura inferior) */}
      <nav
        aria-label="Navegación inferior"
        className="fixed inset-x-0 bottom-0 left-0 right-0 z-30 w-full border-t border-[#E8D9B8] bg-[#FFFDF7] px-1 pb-safe dark:border-[#4A3625] dark:bg-[#261B12] lg:hidden"
      >
        <div
          className={`mx-auto grid h-16 max-w-md items-center ${
            isAdminRole(activeUser.rol) ? 'grid-cols-5' : 'grid-cols-4'
          }`}
        >
          {navItems.map((item) => {
            const active = activeTab === item.id;
            const isCenter = item.id === 'registrar';

            if (isCenter) {
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => goToTab('registrar')}
                  className="relative flex h-full flex-col items-center justify-end pb-1"
                >
                  <span
                    className={`-mt-2 flex h-14 w-14 items-center justify-center rounded-full border-2 transition-transform active:scale-95 ${
                      active
                        ? 'border-[#1F4A2A] bg-[#F2A81D] text-[#2B1D10] shadow-md ring-2 ring-[#E4F2E6] dark:border-[#7CD481] dark:ring-[#1B341E]'
                        : 'border-[#DF9710] bg-[#F2A81D] text-[#2B1D10] shadow-sm'
                    }`}
                  >
                    {item.icon}
                  </span>
                  <span
                    className={`mt-0.5 text-[12px] font-bold leading-none ${
                      active
                        ? 'text-[#1F4A2A] dark:text-[#7CD481]'
                        : 'text-[#2B1D10] dark:text-[#FFF8EC]'
                    }`}
                  >
                    {item.label}
                  </span>
                </button>
              );
            }

            return (
              <button
                key={item.id}
                type="button"
                onClick={() => goToTab(item.id)}
                className="relative flex h-full min-h-[48px] flex-col items-center justify-center gap-0.5 px-1"
              >
                <span
                  className={`flex items-center justify-center rounded-full px-3 py-1 transition-colors ${
                    active
                      ? 'bg-[#E4F2E6] text-[#1F4A2A] dark:bg-[#1B341E] dark:text-[#7CD481]'
                      : 'text-[#5E4630] dark:text-[#DFCEB4]'
                  }`}
                >
                  {item.icon}
                </span>
                <span
                  className={`text-[12px] leading-none ${
                    active
                      ? 'font-bold text-[#1F4A2A] dark:text-[#7CD481]'
                      : 'font-semibold text-[#5E4630] dark:text-[#DFCEB4]'
                  }`}
                >
                  {item.label}
                </span>
                {item.id === 'inicio' && inicioAlertBadgeCount > 0 && (
                  <span className="absolute right-2.5 top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full border border-[#FFFFFF] bg-[#B3261E] px-1 text-[10px] font-extrabold text-white dark:border-[#261B12]">
                    {inicioAlertBadgeCount > 9 ? '9+' : inicioAlertBadgeCount}
                  </span>
                )}
                {item.id === 'mas' &&
                  (activeConflictsCount > 0 || sanitaryAlertCount > 0 || concentradoAlertCount > 0) && (
                    <span className="absolute right-3 top-1.5 h-2.5 w-2.5 rounded-full border border-[#FFFFFF] bg-[#B3261E] dark:border-[#261B12]" />
                  )}
              </button>
            );
          })}
        </div>
      </nav>

      {/* Toast en la parte superior (nunca sobre la barra inferior) */}
      {toastMsg && (
        <div
          role="status"
          aria-live="polite"
          className="fixed left-3 right-3 top-3 z-50 mx-auto flex max-w-md items-center justify-between gap-3 rounded-[16px] border border-[#4A3625] bg-[#2B1D10] px-4 py-3 text-sm text-[#FFFFFF] shadow-xl dark:border-[#8A7358]"
        >
          <div className="flex min-w-0 items-center gap-2">
            <CheckCircle2 className="h-5 w-5 shrink-0 text-[#F2A81D]" strokeWidth={2} />
            <span className="font-medium leading-snug">{toastMsg}</span>
          </div>
          {undoEntry && (
            <button
              type="button"
              onClick={handleUndo}
              className="inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-[12px] bg-[#F2A81D] px-3.5 text-[13px] font-extrabold text-[#2B1D10] hover:bg-[#DF9710]"
            >
              <RotateCcw className="h-4 w-4" strokeWidth={2} />
              Deshacer
            </button>
          )}
        </div>
      )}



      <TutorialModal
        open={showTutorial}
        onClose={() => {
          setShowTutorial(false);
          if (!settings.tutorialVisto) {
            handleUpdateSettings({ tutorialVisto: true });
          }
        }}
      />

      {isAdminRole(activeUser.rol) && (
        <ExcelExportModal
          open={showExcelModal}
          lotes={lotes}
          activeLoteId={activeLote?.id ?? null}
          onClose={() => setShowExcelModal(false)}
          onExportExcel={handleExportExcel}
          onImportExcel={handleImportExcel}
        />
      )}

      {isAdminRole(activeUser.rol) && (
        <BackupRestoreModal
          open={backupRestoreModal.open}
          initialFile={backupRestoreModal.file}
          farmId={settings.granjaId}
          rol={activeUser.rol}
          autor={`${activeUser.nombre} (${activeUser.rol})`}
          settings={settings}
          onClose={() => setBackupRestoreModal({ open: false, file: null })}
          onCompleted={async () => {
            await reloadAllFromDexie(settings);
          }}
        />
      )}

      {isAdminRole(activeUser.rol) && showNuevaVenta && (
        <NuevaVentaModal
          open={showNuevaVenta}
          lote={activeLote}
          granjaId={settings.granjaId}
          dispositivoId={settings.dispositivoId}
          activeUser={activeUser}
          clientes={clientesHuevo}
          preciosCalidad={preciosCalidad}
          saldoPorCalidad={bodegaEstado.saldoActualPorCalidad}
          huevosPorPanal={huevosPorPanal}
          nextNumeroFacturaPreview={nextFacturaPreview.numeroFactura}
          serieDispositivo={deviceSerieLetra}
          facturarSinInternet={Boolean(settings.facturarSinInternet)}
          editingVenta={editingVentaForPrecio}
          isOnline={isOnlineBrowser}
          isStaleOnline={syncFreshness.isStaleOnline}
          onSyncBeforeSave={handleSyncBeforeEggInventorySave}
          onClose={() => {
            setShowNuevaVenta(false);
            setEditingVentaForPrecio(null);
          }}
          onSaveCliente={(cli) =>
            putSyncRecord('clientesHuevo', cli, `Cliente ${cli.nombre} guardado.`)
          }
          onSaveVenta={async (
            venta,
            preciosNuevos = [],
            clienteActualizado = null,
            baselineActualizadoEn
          ) => {
            const isEditingExisting = Boolean(
              editingVentaForPrecio && venta.id === editingVentaForPrecio.id
            );

            const commitVenta = async () => {
              let ventaConFolio: VentaHuevo = venta;
              if (!isEditingExisting) {
                const latestVentas = await db.ventasHuevo.toArray();
                const freshNum = await assignFacturaNumberTransactional({
                  settings,
                  autor: `${activeUser.nombre} (${activeUser.rol})`,
                  deviceSerieLetra,
                  localVentas: latestVentas,
                });
                ventaConFolio = {
                  ...venta,
                  numeroFactura: freshNum.numeroFactura,
                  serieDispositivo: freshNum.serieDispositivo,
                  numeroPendiente: freshNum.numeroPendiente,
                };
              }
              const prevVenta = (await db.ventasHuevo.get(ventaConFolio.id)) as
                | (SyncMeta & Record<string, unknown>)
                | undefined;
              const stampedVenta = stampSyncMeta(ventaConFolio, prevVenta);
              const extraOps: UndoExtraOp[] = [];
              await db.ventasHuevo.put(stampedVenta);
              void queueCloudSyncMutation(
                'ventasHuevo',
                stampedVenta.id,
                settings.granjaId,
                'upsert',
                true
              );
              await recordHistorialCambio(
                'ventasHuevo',
                prevVenta && !prevVenta.eliminadoEn ? 'edito' : 'creo',
                stampedVenta as unknown as Record<string, unknown>,
                prevVenta ?? null
              );
              if (preciosNuevos.length > 0) {
                const stampedPrecios: PrecioCalidadHuevo[] = [];
                for (const p of preciosNuevos) {
                  const prevP = (await db.preciosCalidad.get(p.id)) as
                    | (SyncMeta & Record<string, unknown>)
                    | undefined;
                  const sp = stampSyncMeta(p, prevP);
                  stampedPrecios.push(sp);
                  extraOps.push({
                    tabla: 'preciosCalidad',
                    prevRecord: prevP ?? null,
                    newRecordId: sp.id,
                  });
                  void queueCloudSyncMutation('preciosCalidad', sp.id, settings.granjaId, 'upsert');
                  await recordHistorialCambio(
                    'preciosCalidad',
                    prevP && !prevP.eliminadoEn ? 'edito' : 'creo',
                    sp as unknown as Record<string, unknown>,
                    prevP ?? null
                  );
                }
                await db.preciosCalidad.bulkPut(stampedPrecios);
              }
              if (clienteActualizado) {
                const prevCli = (await db.clientesHuevo.get(clienteActualizado.id)) as
                  | (SyncMeta & Record<string, unknown>)
                  | undefined;
                const stampedCli = stampSyncMeta(clienteActualizado, prevCli);
                extraOps.push({
                  tabla: 'clientesHuevo',
                  prevRecord: prevCli ?? null,
                  newRecordId: stampedCli.id,
                });
                await db.clientesHuevo.put(stampedCli);
                void queueCloudSyncMutation(
                  'clientesHuevo',
                  stampedCli.id,
                  settings.granjaId,
                  'upsert'
                );
                await recordHistorialCambio(
                  'clientesHuevo',
                  prevCli && !prevCli.eliminadoEn ? 'edito' : 'creo',
                  stampedCli as unknown as Record<string, unknown>,
                  prevCli ?? null
                );
              }
              setEditingVentaForPrecio(null);
              await reloadAllFromDexie(settings);
              let toastMessage = isEditingExisting
                ? `Valores completados en despacho N° ${ventaConFolio.numeroFactura}.`
                : ventaConFolio.numeroPendiente
                ? `Despacho guardado (${ventaConFolio.numeroFactura}). Se numerará al reconectar.`
                : `Venta N° ${ventaConFolio.numeroFactura} registrada.`;
              if (preciosNuevos.length === 1) {
                const p = preciosNuevos[0];
                toastMessage = `${toastMessage} · Precio de ${getCalidadLabel(
                  p.calidad
                )} actualizado a ${formatCOP(p.precioPorHuevoCOP)}`;
              } else if (preciosNuevos.length > 1) {
                toastMessage = `${toastMessage} · Precios actualizados.`;
              }
              showToast(toastMessage, {
                tabla: 'ventasHuevo',
                prevRecord: prevVenta ?? null,
                newRecordId: ventaConFolio.id,
                label: toastMessage,
                extraOps,
              });
              triggerEggDrop(
                ventaConFolio.valorPendiente
                  ? '¡Despacho de bodega registrado!'
                  : `¡Venta N° ${ventaConFolio.numeroFactura} registrada!`
              );

              if (
                activeUser.rol === 'Administrador' &&
                !ventaConFolio.valorPendiente &&
                !ventaConFolio.numeroPendiente &&
                !isPendienteNumero(ventaConFolio.numeroFactura)
              ) {
                const savedCalc = computeVentasEstado(
                  [ventaConFolio],
                  [],
                  todayISO(),
                  settings.diasAlertaCobro,
                  { includeAnuladas: true }
                )[0];
                if (savedCalc) {
                  const cliTel =
                    clienteActualizado?.telefono ??
                    clientesHuevo.find((c) => c.id === ventaConFolio.clienteId)?.telefono ??
                    '';
                  const png = await buildVentaReceiptPng({
                    ventaCalc: savedCalc,
                    granjaNombre: settings.granjaNombre,
                    facturacion: settings.facturacionConfig,
                    clienteTelefono: cliTel,
                    huevosPorPanal,
                  });
                  setActiveReceipt(png);
                }
              }
            };

            if (isEditingExisting) {
              return runWithCloudConflictGuard({
                tabla: 'ventasHuevo',
                recordId: venta.id,
                recordLabel: `Venta ${venta.numeroFactura || venta.clienteNombre}`,
                localRecord: venta as unknown as Record<string, unknown>,
                baselineActualizadoEn: baselineActualizadoEn ?? editingVentaForPrecio?.actualizadoEn,
                onCommit: commitVenta,
                onAfterAdopt: () => {
                  setShowNuevaVenta(false);
                  setEditingVentaForPrecio(null);
                },
              });
            }

            await commitVenta();
            return true;
          }}
        />
      )}

      {isAdminRole(activeUser.rol) && showOtraSalida && (
        <OtraSalidaModal
          open={showOtraSalida}
          lote={activeLote}
          granjaId={settings.granjaId}
          dispositivoId={settings.dispositivoId}
          activeUser={activeUser}
          saldoPorCalidad={bodegaEstado.saldoActualPorCalidad}
          huevosPorPanal={huevosPorPanal}
          isOnline={isOnlineBrowser}
          isStaleOnline={syncFreshness.isStaleOnline}
          onSyncBeforeSave={handleSyncBeforeEggInventorySave}
          onClose={() => setShowOtraSalida(false)}
          onSaveOtraSalida={(rec) =>
            runWithCloudConflictGuard({
              tabla: 'otrasSalidasHuevo',
              recordId: rec.id,
              recordLabel: `Salida de bodega (${rec.fecha})`,
              localRecord: rec as unknown as Record<string, unknown>,
              baselineActualizadoEn: rec.actualizadoEn,
              onCommit: () =>
                putSyncRecord('otrasSalidasHuevo', rec, 'Salida de bodega registrada.'),
              onAfterAdopt: () => setShowOtraSalida(false),
            })
          }
        />
      )}

      {concentradoModal && (
        <ConcentradoMovModal
          open={Boolean(concentradoModal)}
          mode={concentradoModal.mode}
          initialProductoId={concentradoModal.productoId}
          editingMovimiento={concentradoModal.editingMov}
          granjaId={settings.granjaId}
          dispositivoId={settings.dispositivoId}
          activeUser={activeUser}
          productos={productosConcentrado}
          movimientos={movimientosConcentrado}
          registrosLevante={registrosLevante}
          registrosProduccion={registrosProduccion}
          registrosAlimentoDia={registrosAlimentoDia}
          lotes={lotes}
          onClose={() => setConcentradoModal(null)}
          onSaveProducto={async (prod) => {
            await runWithCloudConflictGuard({
              tabla: 'productosConcentrado',
              recordId: prod.id,
              recordLabel: `Concentrado ${prod.nombre}`,
              localRecord: prod as unknown as Record<string, unknown>,
              baselineActualizadoEn: prod.actualizadoEn,
              onCommit: () =>
                putSyncRecord('productosConcentrado', prod, `Producto "${prod.nombre}" guardado.`),
            });
          }}
          onSaveMovimiento={async (mov, baselineActualizadoEn) => {
            const label =
              mov.tipo === 'entrada'
                ? mov.precioPendiente
                  ? 'Concentrado recibido guardado (Precio pendiente).'
                  : 'Concentrado recibido guardado.'
                : mov.tipo === 'otra_salida'
                ? 'Salida de concentrado registrada.'
                : 'Ajuste físico de concentrado guardado.';
            return runWithCloudConflictGuard({
              tabla: 'movimientosConcentrado',
              recordId: mov.id,
              recordLabel: `Movimiento de concentrado (${mov.fecha})`,
              localRecord: mov as unknown as Record<string, unknown>,
              baselineActualizadoEn:
                baselineActualizadoEn ?? concentradoModal.editingMov?.actualizadoEn,
              onCommit: () => putSyncRecord('movimientosConcentrado', mov, label),
              onAfterAdopt: () => setConcentradoModal(null),
            });
          }}
        />
      )}

      {isAdminRole(activeUser.rol) && gastoModal && (
        <NuevoGastoModal
          open={Boolean(gastoModal)}
          editingGasto={gastoModal.editing ?? null}
          prefillFromRecurrente={gastoModal.fromRecurrente ?? null}
          granjaId={settings.granjaId}
          dispositivoId={settings.dispositivoId}
          activeUser={activeUser}
          lotes={lotes}
          registrosLevante={registrosLevante}
          registrosProduccion={registrosProduccion}
          categoriasConfig={categoriasGastoConfig}
          sugerenciasOtro={settings.sugerenciasGastoOtro ?? []}
          onClose={() => setGastoModal(null)}
          onOpenEntradaConcentrado={() => {
            setGastoModal(null);
            openNuevaEntradaConcentrado();
          }}
          onSaveGasto={async (gasto, recurrente, nuevaSugerenciaOtro) => {
            const prevGasto = (await db.gastosGenerales.get(gasto.id)) as
              | (SyncMeta & Record<string, unknown>)
              | undefined;
            const stampedGasto = stampSyncMeta(gasto, prevGasto);
            const extraOps: UndoExtraOp[] = [];
            await db.gastosGenerales.put(stampedGasto);
            void queueCloudSyncMutation('gastosGenerales', stampedGasto.id, settings.granjaId, 'upsert');
            await recordHistorialCambio(
              'gastosGenerales',
              prevGasto && !prevGasto.eliminadoEn ? 'edito' : 'creo',
              stampedGasto as unknown as Record<string, unknown>,
              prevGasto ?? null
            );

            if (recurrente) {
              const prevRec = (await db.gastosRecurrentes.get(recurrente.id)) as
                | (SyncMeta & Record<string, unknown>)
                | undefined;
              const stampedRec = stampSyncMeta(recurrente, prevRec);
              extraOps.push({
                tabla: 'gastosRecurrentes',
                prevRecord: prevRec ?? null,
                newRecordId: stampedRec.id,
              });
              await db.gastosRecurrentes.put(stampedRec);
              void queueCloudSyncMutation(
                'gastosRecurrentes',
                stampedRec.id,
                settings.granjaId,
                'upsert'
              );
              await recordHistorialCambio(
                'gastosRecurrentes',
                prevRec && !prevRec.eliminadoEn ? 'edito' : 'creo',
                stampedRec as unknown as Record<string, unknown>,
                prevRec ?? null
              );
            } else if (stampedGasto.recurrenteOrigenId) {
              const origRec = await db.gastosRecurrentes.get(stampedGasto.recurrenteOrigenId);
              if (origRec) {
                extraOps.push({
                  tabla: 'gastosRecurrentes',
                  prevRecord: origRec as unknown as SyncMeta & Record<string, unknown>,
                  newRecordId: origRec.id,
                });
                const baseFecha =
                  stampedGasto.fecha > origRec.proximoVencimiento
                    ? stampedGasto.fecha
                    : origRec.proximoVencimiento;
                const updatedOrigRec = stampSyncMeta<GastoRecurrente>(
                  {
                    ...origRec,
                    ultimaAplicacion: stampedGasto.fecha,
                    proximoVencimiento: getNextFechaRecurrente(baseFecha, origRec.frecuencia),
                    actualizadoEn: nextHlc(settings.dispositivoId),
                    dispositivoId: settings.dispositivoId,
                    autor: `${activeUser.nombre} (${activeUser.rol})`,
                  },
                  origRec as unknown as SyncMeta & Record<string, unknown>
                );
                await db.gastosRecurrentes.put(updatedOrigRec);
                void queueCloudSyncMutation(
                  'gastosRecurrentes',
                  origRec.id,
                  settings.granjaId,
                  'upsert'
                );
              }
            }

            if (nuevaSugerenciaOtro && nuevaSugerenciaOtro.trim()) {
              const clean = nuevaSugerenciaOtro.trim();
              const prevSug = settings.sugerenciasGastoOtro ?? [];
              if (!prevSug.some((s) => s.toLowerCase() === clean.toLowerCase())) {
                await handleUpdateSettings({
                  sugerenciasGastoOtro: [clean, ...prevSug].slice(0, 15),
                });
              }
            }

            await reloadAllFromDexie(settings);
            const msg = stampedGasto.revisadoPorAdmin
              ? 'Gasto general guardado.'
              : 'Gasto registrado (Pendiente de revisión por Admin).';
            showToast(msg, {
              tabla: 'gastosGenerales',
              prevRecord: prevGasto ?? null,
              newRecordId: stampedGasto.id,
              label: msg,
              extraOps,
            });
          }}
        />
      )}

      {isAdminRole(activeUser.rol) && selectedFacturaCalc && (
        <DetalleFacturaModal
          ventaCalc={selectedFacturaCalc}
          activeUser={activeUser}
          granjaId={settings.granjaId}
          dispositivoId={settings.dispositivoId}
          huevosPorPanal={huevosPorPanal}
          nextReciboPreview={nextReciboPreview.numeroRecibo}
          historialPorRegistro={historialPorRegistro}
          onClose={() => openFacturaModal(null)}
          onSaveAbono={handleSaveAbono}
          onDeleteAbono={handleDeleteAbono}
          onShareFacturaPng={openFacturaPng}
          onShareAbonoPng={openAbonoPng}
          onAnularFactura={handleAnularFactura}
          onReabrirFactura={handleReabrirFactura}
          onCompletarValorVenta={handleCompletarValorVenta}
        />
      )}

      {isAdminRole(activeUser.rol) && activeReceipt && (
        <ComprobanteListoModal
          receipt={activeReceipt}
          onClose={() => setActiveReceipt(null)}
          onNewSale={() => {
            setActiveReceipt(null);
            setShowNuevaVenta(true);
          }}
          onViewFactura={(ventaId) => {
            setActiveReceipt(null);
            openFacturaModal(ventaId);
          }}
        />
      )}

      {pendingConflict && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-labelledby="cloud-conflict-title"
        >
          <div className="w-full max-w-lg rounded-[20px] border border-[#E8D9B8] bg-[#FFFFFF] p-5 shadow-2xl dark:border-[#4A3625] dark:bg-[#261B12] sm:p-6">
            <div className="flex items-start gap-3">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#FFF1D6] text-[#8A5300] dark:bg-[#3D290D] dark:text-[#FFD27D]">
                <AlertTriangle className="h-6 w-6" strokeWidth={2} />
              </div>
              <div className="min-w-0 flex-1">
                <h2
                  id="cloud-conflict-title"
                  className="font-display text-lg font-extrabold leading-snug text-[#2B1D10] dark:text-[#FFF8EC]"
                >
                  Otra persona modificó este registro. Revisa antes de guardar
                </h2>
                <p className="mt-1 text-[13px] font-medium text-[#5E4630] dark:text-[#DFCEB4]">
                  {pendingConflict.recordLabel} · Última edición de{' '}
                  <strong className="text-[#2B1D10] dark:text-[#FFF8EC]">
                    {pendingConflict.remoteAutor}
                  </strong>{' '}
                  ({pendingConflict.remoteUpdatedAtLabel}).
                </p>
              </div>
            </div>

            {pendingConflict.showDiff && (
              <div className="mt-4 max-h-60 overflow-y-auto rounded-[14px] border border-[#E8D9B8] bg-[#FFFDF7] dark:border-[#4A3625] dark:bg-[#1A120B]">
                <table className="w-full text-left text-[13px]">
                  <thead>
                    <tr className="border-b border-[#E8D9B8] text-[12px] font-extrabold text-[#5E4630] dark:border-[#4A3625] dark:text-[#DFCEB4]">
                      <th className="px-3 py-2">Campo</th>
                      <th className="px-3 py-2">Tu cambio</th>
                      <th className="px-3 py-2">En la nube</th>
                    </tr>
                  </thead>
                  <tbody>
                    {pendingConflict.changeLines.map((line) => (
                      <tr
                        key={line.campo}
                        className="border-b border-[#E8D9B8]/60 last:border-b-0 dark:border-[#4A3625]/60"
                      >
                        <td className="px-3 py-2 font-bold text-[#2B1D10] dark:text-[#FFF8EC]">
                          {line.campo}
                        </td>
                        <td className="px-3 py-2 text-[#8A5300] dark:text-[#FFD27D]">
                          {line.tuCambio}
                        </td>
                        <td className="px-3 py-2 font-bold text-[#1F4A2A] dark:text-[#7CD481]">
                          {line.enLaNube}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            <div className="mt-5 flex flex-col gap-2.5 sm:flex-row sm:flex-wrap">
              <button
                type="button"
                disabled={pendingConflict.resolving}
                onClick={() =>
                  setPendingConflict((prev) =>
                    prev ? { ...prev, showDiff: !prev.showDiff } : prev
                  )
                }
                className={`${FARM_UI.btnSecondary} flex-1 text-sm`}
              >
                <Eye className="h-4 w-4" strokeWidth={2} />
                {pendingConflict.showDiff ? 'Ocultar cambios' : 'Ver cambios'}
              </button>

              <button
                type="button"
                disabled={pendingConflict.resolving}
                onClick={async () => {
                  const current = pendingConflict;
                  setPendingConflict((prev) => (prev ? { ...prev, resolving: true } : prev));
                  try {
                    await current.onForceSave();
                    setPendingConflict(null);
                  } catch (err) {
                    setPendingConflict((prev) => (prev ? { ...prev, resolving: false } : prev));
                    showToast(
                      err instanceof Error ? err.message : 'No se pudo guardar el registro.'
                    );
                  }
                }}
                className={`${FARM_UI.btnPrimary} flex-1 text-sm`}
              >
                {pendingConflict.resolving ? 'Guardando…' : 'Guardar de todos modos'}
              </button>
            </div>

            <div className="mt-2.5 flex flex-col gap-2 sm:flex-row">
              <button
                type="button"
                disabled={pendingConflict.resolving}
                onClick={async () => {
                  const current = pendingConflict;
                  setPendingConflict((prev) => (prev ? { ...prev, resolving: true } : prev));
                  try {
                    await adoptCloudRecordLocally(current.tabla, current.remoteDoc);
                    await reloadAllFromDexie(settings);
                    current.onAfterAdopt?.();
                    setPendingConflict(null);
                    showToast('Se actualizó con la versión más reciente de la nube.');
                  } catch {
                    setPendingConflict(null);
                  }
                }}
                className={`${FARM_UI.btnSecondary} flex-1 text-sm`}
              >
                <CloudDownload className="h-4 w-4 text-[#1F4A2A] dark:text-[#7CD481]" />
                Usar versión de la nube
              </button>
              <button
                type="button"
                disabled={pendingConflict.resolving}
                onClick={() => setPendingConflict(null)}
                className={`${FARM_UI.btnSecondary} text-sm`}
              >
                Cancelar
              </button>
            </div>
          </div>
        </div>
      )}
      {outboxExitModalNode}
    </div>
  );
}
