import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  BarChart3,
  CalendarDays,
  CheckCircle2,
  ChevronDown,
  Cloud,
  CloudOff,
  Coins,
  Egg,
  Lock,
  LogOut,
  Menu,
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
import { GuiasView } from './components/modules/GuiasView';
import { InventariosView } from './components/modules/InventariosView';
import { LotsView } from './components/modules/LotsView';
import { ManejosView } from './components/modules/ManejosView';
import { MoneyView } from './components/modules/MoneyView';
import { MoreHubView } from './components/modules/MoreHubView';
import { NuevaVentaModal } from './components/modules/NuevaVentaModal';
import { NuevoGastoModal } from './components/modules/NuevoGastoModal';
import { OtraSalidaModal } from './components/modules/OtraSalidaModal';
import { RegisterTodayView } from './components/modules/RegisterTodayView';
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
  loadSettings,
  migrateLegacySalidasHuevo,
  migrateRegistrosDiariosSeparados,
  requestPersistentStorage,
  saveSettings,
  verifyAndMigrateBodegaConcentrado,
  verifyAndMigrateBodegaUnica,
} from './db/dexieDb';
import { FirebaseErrorBoundary, testConnection } from './firebase/firebaseApp';
import {
  ExcelExportOptions,
  buildExcelWorkbook,
  parseExcelImport,
  workbookToBlob,
} from './services/excelService';
import {
  addOrUpdateFarmMember,
  assignFacturaNumberTransactional,
  assignReciboNumberTransactional,
  bootstrapFirstFarm,
  buildCloudDocPathsFromDeletionPlan,
  executeCloudDeletionPlan,
  flushOutboxNow,
  getCloudUsageStats,
  getSavedDeletionCheckpoint,
  loadFullFarmHistoryFromCloud,
  migrateAllLocalDataToCloud,
  onCloudUsageUpdate,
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
} from './services/firebaseSync';
import { countUnsyncedChanges } from './services/syncService';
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
  VentaHuevoCalculada,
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
  isPendienteNumero,
  resolveDeviceSeriesLetter,
  summarizeDeletionExampleData,
  validateNuevoAbono,
  validateRecogidaVsAvesVivas,
} from './utils/calculations';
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
  const [deletionCheckpoint, setDeletionCheckpoint] = useState<CloudDeletionCheckpoint | null>(null);
  const [cloudDeleteProgress, setCloudDeleteProgress] = useState<{
    done: number;
    total: number;
  } | null>(null);
  const [unsyncedCount, setUnsyncedCount] = useState(0);

  // Estado de autenticación Google, granja y sincronización en la nube
  const [authStatus, setAuthStatus] = useState<
    'loading' | 'signed_out' | 'no_farm_yet' | 'no_access' | 'member'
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

  // Bloqueo local del teléfono con PIN de 4 dígitos
  const [isPhoneLocked, setIsPhoneLocked] = useState(false);
  const [pinLockInput, setPinLockInput] = useState('');
  const [pinLockError, setPinLockError] = useState<string | null>(null);

  const [activeTab, setActiveTab] = useState<NavTabPrincipal>('inicio');
  const [subVistaMas, setSubVistaMas] = useState<SubVistaMas>('menu');
  const [isAccountMenuOpen, setIsAccountMenuOpen] = useState(false);
  const [moneyInitialTab, setMoneyInitialTab] = useState<
    'ventas' | 'cobros' | 'precios' | 'gastos' | 'costos_prod' | 'costos_lev' | 'parametros' | undefined
  >(undefined);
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
  const [showNuevaVenta, setShowNuevaVenta] = useState(false);
  const [editingVentaForPrecio, setEditingVentaForPrecio] = useState<VentaHuevo | null>(null);
  const [showOtraSalida, setShowOtraSalida] = useState(false);
  const [selectedFacturaId, setSelectedFacturaId] = useState<string | null>(null);
  const [activeReceipt, setActiveReceipt] = useState<GeneratedReceiptPng | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [undoEntry, setUndoEntry] = useState<UndoEntry | null>(null);
  const [eggDropState, setEggDropState] = useState<{ visible: boolean; message: string }>({
    visible: false,
    message: '',
  });

  const reloadAllFromDexie = useCallback(async (currentSettings?: AppSettings) => {
    const cfg = currentSettings ?? (await loadSettings());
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
    setDeletionCheckpoint(savedCheckpoint);
    const localUnsynced = await countUnsyncedChanges(nextCfg);
    setUnsyncedCount(Math.max(outboxCount, localUnsynced));
    setCloudSyncState((prev) => ({
      ...prev,
      pendingCount: outboxCount,
      fullHistoryLoaded: Boolean(nextCfg.cloudHistoryLoaded),
    }));
  }, []);

  // Arranque inicial desde Dexie + almacenamiento persistente + precios base + migraciones Bodega Única, Concentrado y Registros separados
  useEffect(() => {
    let mounted = true;
    (async () => {
      const cfg = await loadSettings();
      await requestPersistentStorage();
      await migrateLegacySalidasHuevo(cfg);
      await verifyAndMigrateBodegaUnica(cfg);
      await verifyAndMigrateBodegaConcentrado(cfg);
      await migrateRegistrosDiariosSeparados(cfg);
      await ensureBasePreciosCalidad(cfg);
      if (!mounted) return;
      await reloadAllFromDexie(cfg);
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

  // Aplicar tema claro/oscuro y tamaño de letra
  useEffect(() => {
    document.documentElement.classList.toggle('dark', settings.theme === 'dark');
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

  // Autenticación Google + escucha en tiempo real de Cloud Firestore + cola offline
  const activateFarmRealtimeSession = useCallback(
    async (params: { farmId: string; farmName: string; member: FarmMember; user: User }) => {
      const cur = await loadSettings();
      const updatedCfg: AppSettings = {
        ...cur,
        granjaId: params.farmId,
        granjaNombre: params.farmName || cur.granjaNombre,
        cachedAuthEmail: params.member.email,
        cachedAuthUid: params.user.uid,
        cachedAuthRole: params.member.rol,
        cachedAuthName: params.member.nombre,
      };
      await saveSettings(updatedCfg);
      setSettings(updatedCfg);
      setAuthMember(params.member);
      setAuthReason(null);
      setAuthStatus('member');
      const online = typeof navigator === 'undefined' ? true : navigator.onLine;
      setCloudSyncState((prev) => ({
        ...prev,
        status: !online ? 'offline_pending' : prev.pendingCount > 0 ? 'syncing' : 'connected',
        fullHistoryLoaded: Boolean(updatedCfg.cloudHistoryLoaded),
      }));

      startRealtimeCloudSync({
        farmId: params.farmId,
        rol: params.member.rol,
        settings: updatedCfg,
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
          },
          onRemoteError: (msg) => {
            if (msg) {
              setToastMsg(msg);
              setUndoEntry(null);
            }
          },
        },
      });

      if (online) {
        void flushOutboxNow();
        void resolvePendingConsecutivosOnReconnect(
          updatedCfg,
          `${params.member.nombre} (${params.member.rol})`
        ).then((resolved) => {
          if (resolved > 0) {
            void reloadAllFromDexie(updatedCfg);
            setToastMsg(`${resolved} consecutivo(s) pendiente(s) asignado(s) al reconectar.`);
            setUndoEntry(null);
          }
        });
      }
    },
    [reloadAllFromDexie]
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
        setAuthMember(null);
        setAuthReason(null);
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
        setAuthError(
          err instanceof Error
            ? err.message
            : 'No se pudo verificar tu acceso a la granja. Intenta de nuevo.'
        );
        setAuthStatus('no_access');
      }
    });

    const handleOnline = async () => {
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
      await flushOutboxNow();
      const curCfg = await loadSettings();
      if (curCfg.cachedAuthRole && curCfg.cachedAuthName) {
        const resolved = await resolvePendingConsecutivosOnReconnect(
          curCfg,
          `${curCfg.cachedAuthName} (${curCfg.cachedAuthRole})`
        );
        if (resolved > 0) {
          await reloadAllFromDexie(curCfg);
          setToastMsg(`${resolved} factura(s) o recibo(s) recibieron número oficial al reconectar.`);
          setUndoEntry(null);
        }
      }
    };

    const handleOffline = async () => {
      const pending = await db.syncOutbox.count();
      setCloudSyncState((prev) => ({
        ...prev,
        pendingCount: pending,
        status: 'offline_pending',
      }));
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    return () => {
      active = false;
      unsubUsage();
      unsubAuth();
      stopRealtimeCloudSync();
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, [ready, activateFarmRealtimeSession, reloadAllFromDexie]);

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

  const avesEncasetadasByLote = useMemo(() => {
    const map: Record<string, number> = {};
    for (const l of lotes) {
      const an = computeLoteAnalytics(l, registrosLevante, [], [], []);
      map[l.id] = an.avesEncasetadas;
    }
    return map;
  }, [lotes, registrosLevante]);

  // Helpers genéricos de guardado con Undo, borrado lógico y cola de sincronización nube
  const putSyncRecord = useCallback(
    async <T extends SyncMeta>(
      tabla: SyncTableName,
      rec: T,
      undoLabel?: string,
      silent = false
    ) => {
      const prev = (await db.table(tabla).get(rec.id)) as (SyncMeta & Record<string, unknown>) | undefined;
      await db.table(tabla).put(rec);
      void queueCloudSyncMutation(tabla, rec.id, rec.granjaId || settings.granjaId, 'upsert');
      if (
        (tabla === 'registrosLevante' ||
          tabla === 'registrosProduccion' ||
          tabla === 'clasificacionesHuevo') &&
        'loteId' in rec &&
        typeof (rec as unknown as { loteId?: unknown }).loteId === 'string'
      ) {
        void syncResumenesSemanaForLote(
          (rec as unknown as { loteId: string }).loteId,
          settings,
          `${activeUser.nombre} (${activeUser.rol})`
        );
      }
      await reloadAllFromDexie(settings);
      if (!silent && undoLabel) {
        showToast(undoLabel, {
          tabla,
          prevRecord: prev ?? null,
          newRecordId: rec.id,
          label: undoLabel,
        });
      }
    },
    [activeUser.nombre, activeUser.rol, reloadAllFromDexie, settings, showToast]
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
    [activeUser, reloadAllFromDexie, settings, showToast]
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

      const recFinal: RecogidaHuevo = {
        ...rec,
        porVerificar: val.supera100Dia,
        verificadoConfirmado: val.supera100Dia ? false : rec.verificadoConfirmado,
        verificadoNota: val.supera100Dia ? '' : rec.verificadoNota ?? '',
      };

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
      reloadAllFromDexie,
      settings,
      showToast,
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
      const updated = rows.map((r) => ({
        ...r,
        porVerificar: false,
        verificadoConfirmado: true,
        verificadoNota: cleanNota,
        verificadoPor: `${activeUser.nombre} (${activeUser.rol})`,
        verificadoEn: nowISO,
        actualizadoEn: nextHlc(settings.dispositivoId),
      }));
      await db.recogidasHuevo.bulkPut(updated);
      for (const u of updated) {
        void queueCloudSyncMutation('recogidasHuevo', u.id, settings.granjaId, 'upsert');
      }
      await reloadAllFromDexie(settings);
      showToast('Conteo confirmado con nota. Ya cuenta para promedios y alertas.');
      await syncAlertasProductivasForDates(loteId, [fecha]);
    },
    [activeUser.nombre, activeUser.rol, reloadAllFromDexie, settings, showToast, syncAlertasProductivasForDates]
  );

  const handleCerrarRecogidasDia = useCallback(
    async (loteId: string, fecha: string) => {
      const id = `cierre-${loteId}-${fecha}`;
      const existing = await db.cierresRecogida.get(id);
      const nowISO = new Date().toISOString();
      const hora = new Date().toTimeString().slice(0, 5);
      const cierre: CierreRecogidaLote = {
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
      };
      await db.cierresRecogida.put(cierre);
      void queueCloudSyncMutation('cierresRecogida', cierre.id, settings.granjaId, 'upsert');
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
      reloadAllFromDexie,
      settings,
      showToast,
      syncAlertasProductivasForDates,
    ]
  );

  const handleSaveAlimentoDia = useCallback(
    async (rec: RegistroAlimentoDia) => {
      const normalized: RegistroAlimentoDia = {
        ...rec,
        id: `${rec.loteId}_${rec.fecha}`,
      };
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
    },
    [activeUser.nombre, activeUser.rol, putSyncRecord, settings, syncAlertasProductivasForDates]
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
      const abonoConRecibo: CobroAbono = {
        ...abono,
        numeroRecibo: freshRecibo.numeroRecibo,
        serieDispositivo: freshRecibo.serieDispositivo,
        numeroPendiente: freshRecibo.numeroPendiente,
      };
      await db.cobrosAbono.put(abonoConRecibo);
      void queueCloudSyncMutation('cobrosAbono', abonoConRecibo.id, settings.granjaId, 'upsert', true);

      const nuevoSaldo = Math.max(0, latestCalc.saldoPorCobrarCOP - abonoConRecibo.montoCOP);
      let closedVentaMsg = '';
      if (nuevoSaldo === 0) {
        await db.ventasHuevo.put({
          ...latestVenta,
          estado: 'pagada_cerrada',
          fechaCancelacion: abonoConRecibo.fecha,
          reabiertaEn: null,
          actualizadoEn: nextHlc(settings.dispositivoId),
          dispositivoId: settings.dispositivoId,
          autor: `${activeUser.nombre} (${activeUser.rol})`,
        });
        void queueCloudSyncMutation('ventasHuevo', latestVenta.id, settings.granjaId, 'upsert', true);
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
    },
    [
      activeUser.nombre,
      activeUser.rol,
      deviceSerieLetra,
      openAbonoPng,
      reloadAllFromDexie,
      settings,
      showToast,
    ]
  );

  const handleDeleteAbono = useCallback(
    async (abonoId: string) => {
      const prevAbono = await db.cobrosAbono.get(abonoId);
      if (!prevAbono) return;
      const now = new Date().toISOString();
      await db.cobrosAbono.put({
        ...prevAbono,
        eliminadoEn: now,
        actualizadoEn: nextHlc(settings.dispositivoId),
        dispositivoId: settings.dispositivoId,
        autor: `${activeUser.nombre} (${activeUser.rol})`,
      });
      void queueCloudSyncMutation('cobrosAbono', abonoId, settings.granjaId, 'delete');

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
          await db.ventasHuevo.put({
            ...parentVenta,
            estado: 'pendiente',
            fechaCancelacion: null,
            actualizadoEn: nextHlc(settings.dispositivoId),
            dispositivoId: settings.dispositivoId,
            autor: `${activeUser.nombre} (${activeUser.rol})`,
          });
          void queueCloudSyncMutation('ventasHuevo', parentVenta.id, settings.granjaId, 'upsert');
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
    [activeUser.nombre, activeUser.rol, reloadAllFromDexie, settings, showToast]
  );

  const handleAnularFactura = useCallback(
    async (ventaId: string, motivo: string) => {
      if (activeUser.rol !== 'Administrador') {
        showToast('Solo el Administrador puede anular facturas.');
        return;
      }
      const prev = await db.ventasHuevo.get(ventaId);
      if (!prev || prev.eliminadoEn) return;
      await db.ventasHuevo.put({
        ...prev,
        estado: 'anulada',
        motivoAnulacion: motivo.trim(),
        anuladaEn: new Date().toISOString(),
        anuladaPor: `${activeUser.nombre} (${activeUser.rol})`,
        actualizadoEn: nextHlc(settings.dispositivoId),
        dispositivoId: settings.dispositivoId,
        autor: `${activeUser.nombre} (${activeUser.rol})`,
      });
      void queueCloudSyncMutation('ventasHuevo', ventaId, settings.granjaId, 'upsert', true);
      await reloadAllFromDexie(settings);
      showToast(
        `Factura N° ${prev.numeroFactura || 'S/N'} anulada. Huevos devueltos a Bodega.`
      );
    },
    [activeUser.nombre, activeUser.rol, reloadAllFromDexie, settings, showToast]
  );

  const handleReabrirFactura = useCallback(
    async (ventaId: string, motivo: string) => {
      if (activeUser.rol !== 'Administrador') {
        showToast('Solo el Administrador puede reabrir facturas.');
        return;
      }
      const prev = await db.ventasHuevo.get(ventaId);
      if (!prev || prev.eliminadoEn) return;
      await db.ventasHuevo.put({
        ...prev,
        estado: 'pendiente',
        reabiertaEn: new Date().toISOString(),
        reabiertaPor: `${activeUser.nombre} (${activeUser.rol})`,
        motivoReapertura: motivo.trim(),
        fechaCancelacion: null,
        actualizadoEn: nextHlc(settings.dispositivoId),
        dispositivoId: settings.dispositivoId,
        autor: `${activeUser.nombre} (${activeUser.rol})`,
      });
      void queueCloudSyncMutation('ventasHuevo', ventaId, settings.granjaId, 'upsert', true);
      await reloadAllFromDexie(settings);
      showToast(`Factura N° ${prev.numeroFactura || 'S/N'} reabierta.`);
    },
    [activeUser.nombre, activeUser.rol, reloadAllFromDexie, settings, showToast]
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
      if (op.prevRecord) {
        await db.table(op.tabla).put({
          ...op.prevRecord,
          actualizadoEn: nextHlc(settings.dispositivoId),
        });
        void queueCloudSyncMutation(op.tabla, op.newRecordId, settings.granjaId, 'upsert');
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

  // Exportar JSON completo
  const handleExportJSON = async () => {
    const payload = {
      app: 'Ecohuevos',
      version: 5,
      exportedAt: new Date().toISOString(),
      settings,
      usuarios,
      lotes: await db.lotes.toArray(),
      manejosSanitarios: await db.manejosSanitarios.toArray(),
      registrosLevante: await db.registrosLevante.toArray(),
      registrosProduccion: await db.registrosProduccion.toArray(),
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
      movimientosConcentrado: await db.movimientosConcentrado.toArray(),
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
    showToast('Respaldo JSON guardado correctamente.');
  };

  // Importar JSON completo
  const handleImportJSON = async (file: File) => {
    try {
      const text = await file.text();
      const data = JSON.parse(text) as Record<string, unknown>;
      if (!Array.isArray(data.lotes)) {
        showToast('El archivo JSON no corresponde a un respaldo válido.');
        return;
      }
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
          db.guiasGeneticas,
          db.clientesHuevo,
          db.preciosCalidad,
          db.ventasHuevo,
          db.cobrosAbono,
          db.otrasSalidasHuevo,
          db.ajustesBodega,
          db.cierresDia,
          db.pedidosHuevo,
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
          if (Array.isArray(data.lotes)) await db.lotes.bulkPut(data.lotes as Lote[]);
          if (Array.isArray(data.manejosSanitarios))
            await db.manejosSanitarios.bulkPut(data.manejosSanitarios as ManejoSanitario[]);
          if (Array.isArray(data.registrosLevante))
            await db.registrosLevante.bulkPut(data.registrosLevante as RegistroDiarioLevante[]);
          if (Array.isArray(data.registrosProduccion))
            await db.registrosProduccion.bulkPut(data.registrosProduccion as RegistroDiarioProduccion[]);
          if (Array.isArray(data.clasificacionesHuevo))
            await db.clasificacionesHuevo.bulkPut(data.clasificacionesHuevo as ClasificacionHuevoDiaria[]);
          if (Array.isArray(data.salidasHuevo))
            await db.salidasHuevo.bulkPut(data.salidasHuevo as SalidaHuevo[]);
          if (Array.isArray(data.movimientosInventario))
            await db.movimientosInventario.bulkPut(data.movimientosInventario as MovimientoInventario[]);
          if (Array.isArray(data.costosLevante))
            await db.costosLevante.bulkPut(data.costosLevante as CostoLevanteSemana[]);
          if (Array.isArray(data.costosProduccion))
            await db.costosProduccion.bulkPut(data.costosProduccion as CostoProduccionSemana[]);
          if (Array.isArray(data.ventasSemanales))
            await db.ventasSemanales.bulkPut(data.ventasSemanales as VentaSemanal[]);
          if (Array.isArray(data.guiasGeneticas))
            await db.guiasGeneticas.bulkPut(data.guiasGeneticas as GuiaGeneticaCustom[]);
          if (Array.isArray(data.clientesHuevo))
            await db.clientesHuevo.bulkPut(data.clientesHuevo as ClienteHuevo[]);
          if (Array.isArray(data.preciosCalidad))
            await db.preciosCalidad.bulkPut(data.preciosCalidad as PrecioCalidadHuevo[]);
          if (Array.isArray(data.ventasHuevo))
            await db.ventasHuevo.bulkPut(data.ventasHuevo as VentaHuevo[]);
          if (Array.isArray(data.cobrosAbono))
            await db.cobrosAbono.bulkPut(data.cobrosAbono as CobroAbono[]);
          if (Array.isArray(data.otrasSalidasHuevo))
            await db.otrasSalidasHuevo.bulkPut(data.otrasSalidasHuevo as OtraSalidaHuevo[]);
          if (Array.isArray(data.ajustesBodega))
            await db.ajustesBodega.bulkPut(data.ajustesBodega as AjusteBodegaHuevo[]);
          if (Array.isArray(data.cierresDia))
            await db.cierresDia.bulkPut(data.cierresDia as CierreDiaBodega[]);
          if (Array.isArray(data.pedidosHuevo))
            await db.pedidosHuevo.bulkPut(data.pedidosHuevo as PedidoHuevo[]);
          if (Array.isArray(data.productosConcentrado))
            await db.productosConcentrado.bulkPut(data.productosConcentrado as ProductoConcentrado[]);
          if (Array.isArray(data.movimientosConcentrado))
            await db.movimientosConcentrado.bulkPut(data.movimientosConcentrado as MovimientoConcentrado[]);
          if (Array.isArray(data.gastosGenerales))
            await db.gastosGenerales.bulkPut(data.gastosGenerales as GastoGeneral[]);
          if (Array.isArray(data.gastosRecurrentes))
            await db.gastosRecurrentes.bulkPut(data.gastosRecurrentes as GastoRecurrente[]);
          if (Array.isArray(data.recogidasHuevo))
            await db.recogidasHuevo.bulkPut(data.recogidasHuevo as RecogidaHuevo[]);
          if (Array.isArray(data.cierresRecogida))
            await db.cierresRecogida.bulkPut(data.cierresRecogida as CierreRecogidaLote[]);
          if (Array.isArray(data.registrosAlimentoDia))
            await db.registrosAlimentoDia.bulkPut(data.registrosAlimentoDia as RegistroAlimentoDia[]);
          if (Array.isArray(data.alertasProductivas))
            await db.alertasProductivas.bulkPut(data.alertasProductivas as AlertaProductiva[]);
        }
      );
      if (!Array.isArray(data.movimientosConcentrado)) {
        await db.appMeta.delete('bodega_concentrado_migrated_v1');
        await verifyAndMigrateBodegaConcentrado(settings);
      }
      await migrateRegistrosDiariosSeparados(settings, true);
      await reloadAllFromDexie(settings);
      showToast('Respaldo JSON restaurado en este teléfono.');
    } catch {
      showToast('No se pudo leer el archivo JSON. Verifica que no esté dañado.');
    }
  };

  // Exportar Excel (.xlsx)
  const handleExportExcel = async (opts: ExcelExportOptions, tryShare: boolean) => {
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
  };

  // Importar Excel (.xlsx) al lote activo
  const handleImportExcel = async (file: File): Promise<string> => {
    if (!activeLote) return 'Primero crea o selecciona un lote.';
    const { levanteRows, prodRows } = await parseExcelImport(file);
    const now = new Date().toISOString();

    const levToPut: RegistroDiarioLevante[] = levanteRows.map((r) => ({
      id: generateUUID(),
      granjaId: settings.granjaId,
      dispositivoId: settings.dispositivoId,
      creadoEn: now,
      actualizadoEn: nextHlc(settings.dispositivoId),
      eliminadoEn: null,
      autor: `${activeUser.nombre} (${activeUser.rol})`,
      loteId: activeLote.id,
      fecha: r.fecha,
      mortalidad: r.mortalidad,
      seleccion: r.seleccion,
      avesVendidasTrasladadas: 0,
      litrosAgua: r.litrosAgua,
      documentoEntradaAlimento: '',
      valorPorBulto: 0,
      bultosEntran: 0,
      consumoModo: 'kg',
      consumoCantidad: r.consumoKg,
      bultosTrasladados: 0,
      pesoPromedioG: r.pesoPromedioG,
      uniformidadPct: null,
      observaciones: 'Importado desde Excel',
    }));

    const prodToPut: RegistroDiarioProduccion[] = prodRows.map((r) => ({
      id: generateUUID(),
      granjaId: settings.granjaId,
      dispositivoId: settings.dispositivoId,
      creadoEn: now,
      actualizadoEn: nextHlc(settings.dispositivoId),
      eliminadoEn: null,
      autor: `${activeUser.nombre} (${activeUser.rol})`,
      loteId: activeLote.id,
      fecha: r.fecha,
      mortalidad: r.mortalidad,
      seleccion: r.seleccion,
      avesVendidasTrasladadas: 0,
      litrosAgua: r.litrosAgua,
      documentoEntradaAlimento: '',
      valorPorBulto: 0,
      bultosEntran: 0,
      consumoModo: 'kg',
      consumoCantidad: r.consumoKg,
      bultosTrasladados: 0,
      huevosProducidos: r.huevosProducidos,
      descarteCantidad: 0,
      descartePrecioPromedio: 0,
      descarteComprador: '',
      observaciones: 'Importado desde Excel',
    }));

    if (levToPut.length > 0) {
      await db.registrosLevante.bulkPut(levToPut);
      for (const r of levToPut) {
        void queueCloudSyncMutation('registrosLevante', r.id, settings.granjaId, 'upsert');
      }
    }
    if (prodToPut.length > 0) {
      await db.registrosProduccion.bulkPut(prodToPut);
      for (const r of prodToPut) {
        void queueCloudSyncMutation('registrosProduccion', r.id, settings.granjaId, 'upsert');
      }
    }
    void syncResumenesSemanaForLote(
      activeLote.id,
      settings,
      `${activeUser.nombre} (${activeUser.rol})`
    );
    await reloadAllFromDexie(settings);
    return `Importados ${levToPut.length} días de levante y ${prodToPut.length} días de producción.`;
  };

  // Unirse a otro código de granja (respaldo manual / emparejamiento)
  const handleJoinFarmCode = async (newCode: string) => {
    const clean = newCode.trim().toUpperCase();
    const next: AppSettings = { ...settings, granjaId: clean, lastExportedSyncHlc: '' };
    setSettings(next);
    await saveSettings(next);
    await reloadAllFromDexie(next);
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

  const activeConflictsCount = conflictos.filter((c) => !c.resueltoEn).length;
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

  const goToTab = useCallback((tab: NavTabPrincipal, subMas?: SubVistaMas) => {
    setIsAccountMenuOpen(false);
    setActiveTab(tab);
    if (tab !== 'dinero') {
      setMoneyInitialTab(undefined);
    }
    if (tab === 'mas') {
      setSubVistaMas(subMas ?? 'menu');
    }
  }, []);

  const handleSignOutGoogle = useCallback(async () => {
    setIsAccountMenuOpen(false);
    setAuthError(null);
    try {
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
  }, [showToast]);

  const handleSwitchGoogleAccount = useCallback(async () => {
    setIsAccountMenuOpen(false);
    setAuthError(null);
    try {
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
      showToast(
        err instanceof Error ? err.message : 'No se pudo cambiar la cuenta de Google.'
      );
    }
  }, [activateFarmRealtimeSession, showToast]);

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
    setSelectedFacturaId(null);
    setEditingVentaForPrecio(venta);
    setShowNuevaVenta(true);
  };

  if (!ready || authStatus === 'loading') {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-3 bg-[#FFF8EC] text-base font-bold text-[#6B4A2E] dark:bg-[#241710] dark:text-[#DFC5A6]">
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
      <div className="flex min-h-screen items-center justify-center bg-[#FFF8EC] p-4 text-[#3B2314] dark:bg-[#241710] dark:text-[#FFF4E2]">
        <div className={`${FARM_UI.card} w-full max-w-md p-6 text-center shadow-xl sm:p-8`}>
          <div className="mx-auto flex h-28 w-28 items-center justify-center rounded-3xl border border-[#DCC3A1] bg-[#FFF8EC] p-2 shadow-sm dark:border-[#5C402D] dark:bg-[#241710]">
            <img
              src="/logo_ecohuevos_sin_fondo.png"
              alt="Logo Ecohuevos"
              className="h-24 w-24 object-contain"
            />
          </div>
          <h1 className="mt-4 font-display text-2xl font-extrabold text-[#3B2314] dark:text-[#FFF4E2]">
            Ecohuevos
          </h1>
          <p className="mt-2 text-sm text-[#6B4A2E] dark:text-[#DFC5A6]">
            Inicia sesión con tu cuenta de Google para sincronizar en tiempo real todos los teléfonos de tu granja.
          </p>
          {typeof navigator !== 'undefined' && !navigator.onLine && (
            <div className="mt-4 rounded-2xl border border-[#F2A81D] bg-[#FFF8E4] p-3 text-xs font-semibold text-[#6B4A2E] dark:bg-[#3A2B18] dark:text-[#F7BC46]">
              Sin conexión a internet en este momento. Necesitas conexión la primera vez para iniciar sesión con Google.
            </div>
          )}
          {authError && (
            <p className="mt-3 rounded-2xl border border-[#C8372D] bg-[#FDECEB] p-3 text-xs font-bold text-[#C8372D] dark:bg-[#42201D] dark:text-[#FF8A80]">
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
            className={`${FARM_UI.btnPrimary} mt-5 w-full`}
          >
            <UserCheck className="h-5 w-5" strokeWidth={2.25} />
            {signingIn ? 'Abriendo Google...' : 'Continuar con Google'}
          </button>
          <p className="mt-4 text-[11px] text-[#6B4A2E] dark:text-[#DFC5A6]">
            Tu sesión queda guardada en este teléfono para trabajar incluso sin señal.
          </p>
        </div>
      </div>
    );
  }

  if (authStatus === 'no_farm_yet' && firebaseUser) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#FFF8EC] p-4 text-[#3B2314] dark:bg-[#241710] dark:text-[#FFF4E2]">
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
            <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl border border-[#DCC3A1] bg-[#FFF8EC] p-1 dark:border-[#5C402D] dark:bg-[#241710]">
              <img
                src="/logo_ecohuevos_sin_fondo.png"
                alt="Ecohuevos"
                className="h-12 w-12 object-contain"
              />
            </div>
            <div>
              <h1 className="font-display text-xl font-extrabold text-[#3B2314] dark:text-[#FFF4E2]">
                Crear primera granja
              </h1>
              <p className="text-xs text-[#6B4A2E] dark:text-[#DFC5A6]">
                {firebaseUser.email} · Quedarás como Administrador
              </p>
            </div>
          </div>

          <label className="mt-5 block text-sm font-bold text-[#3B2314] dark:text-[#FFF4E2]">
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
            <p className="mt-3 rounded-2xl border border-[#C8372D] bg-[#FDECEB] p-3 text-xs font-bold text-[#C8372D] dark:bg-[#42201D] dark:text-[#FF8A80]">
              {authError}
            </p>
          )}

          <button type="submit" disabled={signingIn} className={`${FARM_UI.btnPrimary} mt-5 w-full`}>
            <ShieldCheck className="h-5 w-5" strokeWidth={2.25} />
            {signingIn ? 'Creando granja...' : 'Crear granja como Administrador'}
          </button>

          <button
            type="button"
            onClick={() => void handleSignOutGoogle()}
            className={`${FARM_UI.btnSecondary} mt-3 w-full`}
          >
            <LogOut className="h-4 w-4" strokeWidth={2.25} />
            Usar otra cuenta de Google
          </button>
        </form>
      </div>
    );
  }

  if (authStatus === 'no_access') {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#FFF8EC] p-4 text-[#3B2314] dark:bg-[#241710] dark:text-[#FFF4E2]">
        <div className={`${FARM_UI.card} w-full max-w-md p-6 text-center shadow-xl sm:p-8`}>
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-[#FDECEB] text-[#C8372D] dark:bg-[#42201D] dark:text-[#FF8A80]">
            <Lock className="h-8 w-8" strokeWidth={2.25} />
          </div>
          <h1 className="mt-4 font-display text-xl font-extrabold text-[#C8372D] dark:text-[#FF8A80]">
            {authReason || 'No tienes acceso a esta granja'}
          </h1>
          <p className="mt-2 text-sm text-[#6B4A2E] dark:text-[#DFC5A6]">
            Sesión actual: <strong className="text-[#3B2314] dark:text-[#FFF4E2]">{firebaseUser?.email}</strong>
          </p>
          <p className="mt-2 text-xs text-[#6B4A2E] dark:text-[#DFC5A6]">
            Pídele al Administrador de la granja que agregue este correo de Google en{' '}
            <strong>Más &gt; Personas</strong> con tu rol correspondiente.
          </p>
          {authError && (
            <p className="mt-3 rounded-2xl border border-[#C8372D] bg-[#FDECEB] p-3 text-xs font-bold text-[#C8372D]">
              {authError}
            </p>
          )}
          <div className="mt-5 flex flex-col gap-2.5">
            <button
              type="button"
              onClick={async () => {
                if (!firebaseUser) return;
                setAuthStatus('loading');
                const res = await resolveUserFarmMembership(firebaseUser);
                if (res.status === 'member') {
                  await activateFarmRealtimeSession({
                    farmId: res.farmId,
                    farmName: res.farmName,
                    member: res.member,
                    user: res.user,
                  });
                } else {
                  setAuthReason(res.status === 'no_access' ? res.reason : 'No tienes acceso a esta granja');
                  setAuthStatus(res.status === 'signed_out' ? 'signed_out' : 'no_access');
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
              <LogOut className="h-4 w-4" strokeWidth={2.25} />
              Cerrar sesión
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (isPhoneLocked) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#FFF8EC] p-4 text-[#3B2314] dark:bg-[#241710] dark:text-[#FFF4E2]">
        <form
          onSubmit={handleUnlockPinScreen}
          className={`${FARM_UI.card} w-full max-w-sm p-6 text-center shadow-xl`}
        >
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-[#F2A81D] text-[#3B2314]">
            <Lock className="h-8 w-8" strokeWidth={2.25} />
          </div>
          <h1 className="mt-4 font-display text-xl font-extrabold text-[#3B2314] dark:text-[#FFF4E2]">
            Teléfono bloqueado
          </h1>
          <p className="mt-1 text-xs text-[#6B4A2E] dark:text-[#DFC5A6]">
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
            className={`${FARM_UI.input} mt-4 min-h-[54px] text-center text-2xl font-extrabold tracking-[0.5em] tabular-nums-mono`}
          />
          {pinLockError && (
            <p className="mt-2 text-xs font-bold text-[#C8372D] dark:text-[#E66358]">{pinLockError}</p>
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
            className="mt-3 text-xs font-semibold text-[#6B4A2E] underline dark:text-[#DFC5A6]"
          >
            Cerrar sesión
          </button>
        </form>
      </div>
    );
  }

  const navItems: { id: NavTabPrincipal; label: string; icon: React.ReactNode }[] = [
    { id: 'inicio', label: 'Inicio', icon: <BarChart3 className="h-5 w-5" strokeWidth={2.25} /> },
    { id: 'semana', label: 'Semana', icon: <CalendarDays className="h-5 w-5" strokeWidth={2.25} /> },
    { id: 'registrar', label: 'Registrar', icon: <Egg className="h-6 w-6" strokeWidth={2.25} /> },
    { id: 'dinero', label: 'Dinero', icon: <Coins className="h-5 w-5" strokeWidth={2.25} /> },
    { id: 'mas', label: 'Más', icon: <Menu className="h-5 w-5" strokeWidth={2.25} /> },
  ];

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
          onChangeModoVista={(modo) => handleUpdateSettings({ modoVistaBodega: modo })}
          onSaveAjuste={(ajuste) =>
            putSyncRecord('ajustesBodega', ajuste, 'Ajuste de inventario en bodega guardado.')
          }
          onDeleteAjuste={(id) =>
            softDeleteSyncRecord('ajustesBodega', id, 'Ajuste de bodega eliminado.')
          }
          onOpenNuevaVenta={() => setShowNuevaVenta(true)}
          onOpenOtraSalida={() => setShowOtraSalida(true)}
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
          onSaveCierre={async (cierre) => {
            await putSyncRecord(
              'cierresDia',
              cierre,
              `Cierre del día ${cierre.fecha} confirmado.`
            );
            triggerEggDrop('¡Cierre del día confirmado!');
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
          onSaveProducto={(prod) =>
            putSyncRecord(
              'productosConcentrado',
              prod,
              `Producto de concentrado "${prod.nombre}" guardado.`
            )
          }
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

    if (subVistaMas === 'sincronizar' || subVistaMas === 'conflictos') {
      return (
        <SyncView
          initialSection={subVistaMas === 'conflictos' ? 'conflictos' : 'sincronizar'}
          settings={settings}
          activeUser={activeUser}
          unsyncedCount={unsyncedCount}
          conflictos={conflictos}
          linkedDevices={linkedDevices}
          onJoinFarmCode={handleJoinFarmCode}
          onSyncExported={async (maxHlc) => {
            await handleUpdateSettings({ lastExportedSyncHlc: maxHlc });
            setUnsyncedCount(await countUnsyncedChanges({ ...settings, lastExportedSyncHlc: maxHlc }));
          }}
          onDataChanged={async () => {
            await migrateRegistrosDiariosSeparados(settings, true);
            await reloadAllFromDexie(settings);
          }}
          onOpenBodega={() => setSubVistaMas('bodega')}
          onOpenConcentrado={() => setSubVistaMas('concentrado')}
          onOpenDinero={() => {
            setMoneyInitialTab('ventas');
            setActiveTab('dinero');
          }}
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
          <p className={`mt-1 text-xs ${FARM_UI.mutedText}`}>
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
          onOpenExcelModal={() => setShowExcelModal(true)}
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
            onOpenExcelModal: () => setShowExcelModal(true),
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
          onRegistrarGastoRecurrente={(rec) =>
            setGastoModal({ editing: null, fromRecurrente: rec })
          }
          onOpenGastos={openGastosEnDinero}
          onGoToTab={goToTab}
          onDownloadExcel={() => setShowExcelModal(true)}
          cloudHistoryLoaded={Boolean(settings.cloudHistoryLoaded)}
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
          onSaveClasificacion={async (rec, silent) => {
            await putSyncRecord(
              'clasificacionesHuevo',
              rec,
              silent ? undefined : 'Clasificación guardada.',
              silent
            );
            if (!silent) triggerEggDrop('¡Bandejas clasificadas guardadas!');
          }}
          onOpenNuevaVenta={() => setShowNuevaVenta(true)}
          onOpenOtraSalida={() => setShowOtraSalida(true)}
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
          onDownloadExcel={() => setShowExcelModal(true)}
          onDeleteLevante={(id) =>
            softDeleteSyncRecord('registrosLevante', id, 'Registro de levante eliminado.')
          }
          onDeleteProduccion={(id) =>
            softDeleteSyncRecord('registrosProduccion', id, 'Registro de producción eliminado.')
          }
          onDeleteSalida={(id) =>
            softDeleteSyncRecord('salidasHuevo', id, 'Salida de huevo eliminada.')
          }
          onOpenFactura={(ventaId) => setSelectedFacturaId(ventaId)}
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
          onOpenNuevaVenta={() => setShowNuevaVenta(true)}
          onOpenOtraSalida={() => setShowOtraSalida(true)}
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
          await db.preciosCalidad.bulkPut(recs);
          for (const r of recs) {
            void queueCloudSyncMutation('preciosCalidad', r.id, settings.granjaId, 'upsert');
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
        onOpenFactura={(ventaId) => setSelectedFacturaId(ventaId)}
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

  return (
    <div className="min-h-screen bg-[#FFF8EC] text-[#3B2314] dark:bg-[#241710] dark:text-[#FFF4E2] lg:flex">
      <EggDropCelebration visible={eggDropState.visible} message={eggDropState.message} />

      {/* Barra lateral en tablet/computador */}
      <aside className="hidden lg:flex lg:w-64 lg:shrink-0 lg:flex-col lg:border-r lg:border-[#DCC3A1] lg:bg-[#FFFDF7] dark:lg:border-[#5C402D] dark:lg:bg-[#33231A]">
        <div className="relative flex items-center gap-3 overflow-hidden border-b border-[#DCC3A1] px-5 py-4 text-[#6B4A2E] dark:border-[#5C402D] dark:text-[#DFC5A6]">
          <HeaderFeatherPattern />
          <div className="relative flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border border-[#DCC3A1] bg-[#FFF8EC] p-1 shadow-sm dark:border-[#5C402D] dark:bg-[#241710]">
            <img
              src="/logo_ecohuevos_sin_fondo.png"
              alt="Ecohuevos"
              className="h-10 w-10 object-contain"
            />
          </div>
          <div className="relative min-w-0">
            <p className="font-display text-base font-extrabold leading-tight text-[#3B2314] dark:text-[#FFF4E2]">
              Ecohuevos
            </p>
            <p className="text-xs font-medium text-[#6B4A2E] dark:text-[#DFC5A6]">
              100 % sin conexión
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
                className={`flex min-h-[48px] w-full items-center justify-between gap-3 rounded-full px-4 text-sm font-bold transition-all ${
                  active
                    ? item.id === 'registrar'
                      ? 'bg-[#F2A81D] text-[#3B2314] shadow-[0_3px_0_#C0810F]'
                      : 'bg-[#C8372D] text-white shadow-[0_3px_0_#8E211A]'
                    : 'text-[#3B2314] hover:bg-[#F7EBD5]/75 dark:text-[#FFF4E2] dark:hover:bg-[#3F2B20]'
                }`}
              >
                <span className="flex items-center gap-3">
                  {item.icon}
                  <span>{item.label}</span>
                </span>
                {item.id === 'inicio' && inicioAlertBadgeCount > 0 && (
                  <span className="rounded-full bg-[#C8372D] px-2 py-0.5 text-[11px] font-extrabold text-white">
                    {inicioAlertBadgeCount}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="border-t border-[#DCC3A1] p-4 text-xs dark:border-[#5C402D]">
          <button
            type="button"
            onClick={() => goToTab('mas', 'usuarios')}
            className="flex min-h-[48px] w-full items-center justify-between rounded-2xl border border-[#DCC3A1] bg-[#FFF8EC] px-3.5 py-2 text-left dark:border-[#5C402D] dark:bg-[#241710]"
          >
            <div className="min-w-0">
              <p className="truncate font-bold text-[#3B2314] dark:text-[#FFF4E2]">{activeUser.nombre}</p>
              <p className="truncate text-[#6B4A2E] dark:text-[#DFC5A6]">{activeUser.rol} · Google</p>
            </div>
            {settings.pinLockEnabled ? (
              <Lock className="h-4 w-4 shrink-0 text-[#C8372D] dark:text-[#F7BC46]" strokeWidth={2.25} />
            ) : (
              <UserCheck className="h-4 w-4 shrink-0 text-[#3F6B23] dark:text-[#82B95C]" strokeWidth={2.25} />
            )}
          </button>
        </div>
      </aside>

      {/* Columna principal */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Encabezado compacto superior (móvil + escritorio) */}
        <header className="sticky top-0 z-30 border-b border-[#DCC3A1] bg-[#FFFDF7]/95 px-4 py-2.5 text-[#6B4A2E] backdrop-blur dark:border-[#5C402D] dark:bg-[#33231A]/95 dark:text-[#DFC5A6]">
          <div className="pointer-events-none absolute inset-0 overflow-hidden">
            <HeaderFeatherPattern />
          </div>
          <div className="relative mx-auto flex max-w-6xl items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-2.5">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-[#DCC3A1] bg-[#FFF8EC] p-1 shadow-sm dark:border-[#5C402D] dark:bg-[#241710] lg:hidden">
                <img
                  src="/logo_ecohuevos_sin_fondo.png"
                  alt="Ecohuevos"
                  className="h-7 w-7 object-contain"
                />
              </div>
              {lotes.length > 0 ? (
                <select
                  aria-label="Lote activo"
                  value={activeLote?.id ?? ''}
                  onChange={(e) => handleUpdateSettings({ activeLoteId: e.target.value })}
                  className="min-h-[42px] max-w-[160px] truncate rounded-full border border-[#DCC3A1] bg-[#FFF8EC] px-3 text-xs font-extrabold text-[#3B2314] dark:border-[#5C402D] dark:bg-[#241710] dark:text-[#FFF4E2] sm:max-w-[230px]"
                >
                  {lotes.map((l) => (
                    <option key={l.id} value={l.id}>
                      {l.numeroLote} · Sem {Math.max(1, Math.ceil(getDiaVida(l.fechaNacimiento, new Date().toISOString().slice(0, 10)) / 7))}
                    </option>
                  ))}
                </select>
              ) : (
                <span className="font-display text-sm font-extrabold text-[#3B2314] dark:text-[#FFF4E2]">
                  Ecohuevos
                </span>
              )}
              <span className="hidden text-xs font-semibold text-[#6B4A2E] dark:text-[#DFC5A6] md:inline">
                {getGreetingByHour(settings.granjaNombre)}
              </span>
            </div>

            <div className="relative flex items-center gap-2">
              <button
                type="button"
                onClick={() => goToTab('mas', 'sincronizar')}
                className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-full border px-2.5 text-[11px] font-bold sm:px-3 ${
                  cloudSyncState.status === 'quota_exceeded'
                    ? 'border-[#C8372D] bg-[#FDECEB] text-[#C8372D] dark:bg-[#42201D] dark:text-[#FF8A80]'
                    : cloudSyncState.status === 'offline_pending'
                    ? 'border-[#F2A81D] bg-[#FFF8E4] text-[#7A5100] dark:bg-[#3A2B18] dark:text-[#F7BC46]'
                    : cloudSyncState.status === 'syncing'
                    ? 'border-[#3B82F6] bg-[#EFF6FF] text-[#1D4ED8] dark:bg-[#1E293B] dark:text-[#93C5FD]'
                    : 'border-[#DCC3A1] bg-[#E8F3E1] text-[#2F5219] dark:border-[#496A36] dark:bg-[#24371A] dark:text-[#A8D688]'
                }`}
                title="Estado de sincronización en tiempo real"
              >
                {cloudSyncState.status === 'offline_pending' ? (
                  <CloudOff className="h-3.5 w-3.5 shrink-0" strokeWidth={2.25} />
                ) : (
                  <Cloud className="h-3.5 w-3.5 shrink-0" strokeWidth={2.25} />
                )}
                <span className="max-w-[110px] truncate sm:max-w-none">
                  {cloudSyncState.status === 'quota_exceeded'
                    ? 'Límite hoy · Local'
                    : cloudSyncState.status === 'syncing'
                    ? 'Enviando...'
                    : cloudSyncState.status === 'offline_pending'
                    ? cloudSyncState.pendingCount > 0
                      ? `Sin conexión: ${cloudSyncState.pendingCount}`
                      : 'Sin conexión'
                    : 'Conectado'}
                </span>
              </button>

              <button
                type="button"
                aria-expanded={isAccountMenuOpen}
                aria-haspopup="menu"
                onClick={() => setIsAccountMenuOpen((prev) => !prev)}
                className="inline-flex min-h-[38px] items-center gap-1 rounded-full border border-[#DCC3A1] bg-[#FFFDF7] px-2.5 text-xs font-bold text-[#3B2314] dark:border-[#5C402D] dark:bg-[#241710] dark:text-[#FFF4E2] sm:px-3"
                title="Menú de cuenta"
              >
                <UserCheck className="h-3.5 w-3.5 shrink-0 text-[#3F6B23] dark:text-[#82B95C]" strokeWidth={2.25} />
                <span className="max-w-[74px] truncate">
                  {activeUser.rol === 'Administrador' ? 'Admin' : 'Operario'}
                </span>
                <ChevronDown className="h-3.5 w-3.5 shrink-0 opacity-70" strokeWidth={2.25} />
              </button>

              {isAccountMenuOpen && (
                <>
                  <div
                    className="fixed inset-0 z-30"
                    onClick={() => setIsAccountMenuOpen(false)}
                    aria-hidden="true"
                  />
                  <div
                    role="menu"
                    className="absolute right-0 top-[calc(100%+8px)] z-40 w-72 max-w-[calc(100vw-1.5rem)] rounded-3xl border-2 border-[#DCC3A1] bg-[#FFFDF7] p-4 shadow-2xl dark:border-[#5C402D] dark:bg-[#33231A]"
                  >
                    <div className="border-b border-[#E5D1B3] pb-3 dark:border-[#5C402D]">
                      <p className="truncate font-display text-sm font-extrabold text-[#3B2314] dark:text-[#FFF4E2]">
                        {activeUser.nombre}
                      </p>
                      <p className="mt-0.5 break-all text-xs text-[#6B4A2E] dark:text-[#DFC5A6]">
                        {firebaseUser?.email ?? settings.cachedAuthEmail ?? 'Sesión local en caché'}
                      </p>
                      <span
                        className={`mt-2 inline-block rounded-full px-2.5 py-0.5 text-[11px] font-extrabold ${
                          activeUser.rol === 'Administrador'
                            ? 'bg-[#EDF5E6] text-[#3F6B23] dark:bg-[#233818] dark:text-[#B9E29A]'
                            : 'bg-[#FFF3D6] text-[#6B4200] dark:bg-[#4A3211] dark:text-[#FCE09A]'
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
                        className={`${FARM_UI.btnSecondary} !min-h-[42px] w-full justify-start !px-3.5 text-xs`}
                      >
                        <Users className="h-4 w-4 text-[#6B4A2E] dark:text-[#F2A81D]" strokeWidth={2.25} />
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
                          className={`${FARM_UI.btnSecondary} !min-h-[42px] w-full justify-start !px-3.5 text-xs`}
                        >
                          <Lock className="h-4 w-4 text-[#C8372D] dark:text-[#F7BC46]" strokeWidth={2.25} />
                          Bloquear pantalla (PIN)
                        </button>
                      )}
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => void handleSwitchGoogleAccount()}
                        className={`${FARM_UI.btnSecondary} !min-h-[42px] w-full justify-start !px-3.5 text-xs`}
                      >
                        <UserCheck className="h-4 w-4 text-[#3F6B23] dark:text-[#82B95C]" strokeWidth={2.25} />
                        Cambiar de cuenta
                      </button>
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => void handleSignOutGoogle()}
                        className={`${FARM_UI.btnSecondary} !min-h-[42px] w-full justify-start !px-3.5 text-xs text-[#C8372D] dark:text-[#FF8A80]`}
                      >
                        <LogOut className="h-4 w-4 text-[#C8372D] dark:text-[#E66358]" strokeWidth={2.25} />
                        Cerrar sesión
                      </button>
                    </div>
                  </div>
                </>
              )}
            </div>
          </div>
        </header>

        <main className="mx-auto w-full max-w-6xl flex-1 px-3 py-4 pb-28 sm:px-6 lg:pb-8">
          <div className="mb-3">
            <OfflineStatusBanner />
          </div>
          <FirebaseErrorBoundary
            key={`${activeTab}-${subVistaMas}`}
            onGoHome={() => goToTab('inicio')}
          >
            {renderMainContent()}
          </FirebaseErrorBoundary>
        </main>
      </div>

      {/* Navegación inferior fija para móvil (5 opciones claras, botón central con forma de huevo en amarillo yema) */}
      <nav
        aria-label="Navegación inferior"
        className="fixed inset-x-0 bottom-0 z-30 border-t border-[#DCC3A1] bg-[#FFFDF7]/95 px-1 pb-safe backdrop-blur dark:border-[#5C402D] dark:bg-[#33231A]/95 lg:hidden"
      >
        <div className="mx-auto grid max-w-md grid-cols-5 items-end">
          {navItems.map((item) => {
            const active = activeTab === item.id;
            const isCenter = item.id === 'registrar';

            if (isCenter) {
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => goToTab('registrar')}
                  className="flex flex-col items-center justify-center pb-1.5"
                >
                  <span
                    className={`-mt-6 flex h-16 w-[54px] items-center justify-center rounded-[50%_50%_46%_46%_/_60%_60%_40%_40%] border-2 text-[#3B2314] transition-transform active:translate-y-[2px] ${
                      active
                        ? 'border-[#C8372D] bg-[#F2A81D] shadow-[0_4px_0_#A66B08] ring-4 ring-[#F7EBD5] dark:ring-[#5C402D]'
                        : 'border-[#B87B0C] bg-[#F2A81D] shadow-[0_4px_0_#B87B0C]'
                    }`}
                  >
                    {item.icon}
                  </span>
                  <span className="mt-0.5 text-[11px] font-extrabold text-[#3B2314] dark:text-[#F7BC46]">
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
                className={`relative flex min-h-[56px] flex-col items-center justify-center gap-0.5 px-1 text-[11px] font-bold ${
                  active
                    ? 'text-[#C8372D] dark:text-[#F7BC46]'
                    : 'text-[#6B4A2E] dark:text-[#DFC5A6]'
                }`}
              >
                {item.icon}
                <span>{item.label}</span>
                {item.id === 'inicio' && inicioAlertBadgeCount > 0 && (
                  <span className="absolute right-2.5 top-1.5 flex h-4 min-w-[16px] items-center justify-center rounded-full border border-[#FFFDF7] bg-[#C8372D] px-1 text-[10px] font-extrabold text-white">
                    {inicioAlertBadgeCount > 9 ? '9+' : inicioAlertBadgeCount}
                  </span>
                )}
                {item.id === 'mas' &&
                  (activeConflictsCount > 0 || sanitaryAlertCount > 0 || concentradoAlertCount > 0) && (
                    <span className="absolute right-3 top-2 h-2.5 w-2.5 rounded-full border border-[#FFFDF7] bg-[#C8372D]" />
                  )}
              </button>
            );
          })}
        </div>
      </nav>

      {/* Toast con Deshacer */}
      {toastMsg && (
        <div className="fixed bottom-24 left-3 right-3 z-40 mx-auto flex max-w-md items-center justify-between gap-3 rounded-full border border-[#6B4A2E] bg-[#3B2314] px-4 py-3 text-sm text-[#FFFDF7] shadow-xl dark:border-[#C9A682] lg:bottom-6">
          <div className="flex min-w-0 items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-[#F2A81D]" strokeWidth={2.25} />
            <span className="truncate font-medium">{toastMsg}</span>
          </div>
          {undoEntry && (
            <button
              type="button"
              onClick={handleUndo}
              className="inline-flex min-h-[38px] shrink-0 items-center gap-1 rounded-full bg-[#F2A81D] px-3.5 text-xs font-extrabold text-[#3B2314] hover:bg-[#E49B12]"
            >
              <RotateCcw className="h-3.5 w-3.5" strokeWidth={2.25} />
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

      <ExcelExportModal
        open={showExcelModal}
        lotes={lotes}
        activeLoteId={activeLote?.id ?? null}
        onClose={() => setShowExcelModal(false)}
        onExportExcel={handleExportExcel}
        onImportExcel={handleImportExcel}
      />

      {showNuevaVenta && (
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
          onClose={() => {
            setShowNuevaVenta(false);
            setEditingVentaForPrecio(null);
          }}
          onSaveCliente={(cli) =>
            putSyncRecord('clientesHuevo', cli, `Cliente ${cli.nombre} guardado.`)
          }
          onSaveVenta={async (venta, preciosNuevos = [], clienteActualizado = null) => {
            const isEditingExisting = Boolean(
              editingVentaForPrecio && venta.id === editingVentaForPrecio.id
            );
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
            const extraOps: UndoExtraOp[] = [];
            await db.ventasHuevo.put(ventaConFolio);
            void queueCloudSyncMutation(
              'ventasHuevo',
              ventaConFolio.id,
              settings.granjaId,
              'upsert',
              true
            );
            if (preciosNuevos.length > 0) {
              for (const p of preciosNuevos) {
                const prevP = (await db.preciosCalidad.get(p.id)) as
                  | (SyncMeta & Record<string, unknown>)
                  | undefined;
                extraOps.push({
                  tabla: 'preciosCalidad',
                  prevRecord: prevP ?? null,
                  newRecordId: p.id,
                });
                void queueCloudSyncMutation('preciosCalidad', p.id, settings.granjaId, 'upsert');
              }
              await db.preciosCalidad.bulkPut(preciosNuevos);
            }
            if (clienteActualizado) {
              const prevCli = (await db.clientesHuevo.get(clienteActualizado.id)) as
                | (SyncMeta & Record<string, unknown>)
                | undefined;
              extraOps.push({
                tabla: 'clientesHuevo',
                prevRecord: prevCli ?? null,
                newRecordId: clienteActualizado.id,
              });
              await db.clientesHuevo.put(clienteActualizado);
              void queueCloudSyncMutation(
                'clientesHuevo',
                clienteActualizado.id,
                settings.granjaId,
                'upsert'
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
          }}
        />
      )}

      {showOtraSalida && (
        <OtraSalidaModal
          open={showOtraSalida}
          lote={activeLote}
          granjaId={settings.granjaId}
          dispositivoId={settings.dispositivoId}
          activeUser={activeUser}
          saldoPorCalidad={bodegaEstado.saldoActualPorCalidad}
          huevosPorPanal={huevosPorPanal}
          onClose={() => setShowOtraSalida(false)}
          onSaveOtraSalida={(rec) =>
            putSyncRecord('otrasSalidasHuevo', rec, 'Salida de bodega registrada.')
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
          onSaveProducto={(prod) =>
            putSyncRecord(
              'productosConcentrado',
              prod,
              `Producto "${prod.nombre}" guardado.`
            )
          }
          onSaveMovimiento={async (mov) => {
            const label =
              mov.tipo === 'entrada'
                ? mov.precioPendiente
                  ? 'Entrada de concentrado guardada (Precio pendiente).'
                  : 'Compra de concentrado registrada.'
                : mov.tipo === 'otra_salida'
                ? 'Salida de concentrado registrada.'
                : 'Ajuste físico de concentrado guardado.';
            await putSyncRecord('movimientosConcentrado', mov, label);
          }}
        />
      )}

      {gastoModal && (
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
            const extraOps: UndoExtraOp[] = [];
            await db.gastosGenerales.put(gasto);
            void queueCloudSyncMutation('gastosGenerales', gasto.id, settings.granjaId, 'upsert');

            if (recurrente) {
              const prevRec = (await db.gastosRecurrentes.get(recurrente.id)) as
                | (SyncMeta & Record<string, unknown>)
                | undefined;
              extraOps.push({
                tabla: 'gastosRecurrentes',
                prevRecord: prevRec ?? null,
                newRecordId: recurrente.id,
              });
              await db.gastosRecurrentes.put(recurrente);
              void queueCloudSyncMutation(
                'gastosRecurrentes',
                recurrente.id,
                settings.granjaId,
                'upsert'
              );
            } else if (gasto.recurrenteOrigenId) {
              const origRec = await db.gastosRecurrentes.get(gasto.recurrenteOrigenId);
              if (origRec) {
                extraOps.push({
                  tabla: 'gastosRecurrentes',
                  prevRecord: origRec as unknown as SyncMeta & Record<string, unknown>,
                  newRecordId: origRec.id,
                });
                const baseFecha =
                  gasto.fecha > origRec.proximoVencimiento
                    ? gasto.fecha
                    : origRec.proximoVencimiento;
                await db.gastosRecurrentes.put({
                  ...origRec,
                  ultimaAplicacion: gasto.fecha,
                  proximoVencimiento: getNextFechaRecurrente(baseFecha, origRec.frecuencia),
                  actualizadoEn: nextHlc(settings.dispositivoId),
                  dispositivoId: settings.dispositivoId,
                  autor: `${activeUser.nombre} (${activeUser.rol})`,
                });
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
            const msg = gasto.revisadoPorAdmin
              ? 'Gasto general guardado.'
              : 'Gasto registrado (Pendiente de revisión por Admin).';
            showToast(msg, {
              tabla: 'gastosGenerales',
              prevRecord: prevGasto ?? null,
              newRecordId: gasto.id,
              label: msg,
              extraOps,
            });
          }}
        />
      )}

      {selectedFacturaCalc && (
        <DetalleFacturaModal
          ventaCalc={selectedFacturaCalc}
          activeUser={activeUser}
          granjaId={settings.granjaId}
          dispositivoId={settings.dispositivoId}
          huevosPorPanal={huevosPorPanal}
          nextReciboPreview={nextReciboPreview.numeroRecibo}
          onClose={() => setSelectedFacturaId(null)}
          onSaveAbono={handleSaveAbono}
          onDeleteAbono={handleDeleteAbono}
          onShareFacturaPng={openFacturaPng}
          onShareAbonoPng={openAbonoPng}
          onAnularFactura={handleAnularFactura}
          onReabrirFactura={handleReabrirFactura}
          onCompletarValorVenta={handleCompletarValorVenta}
        />
      )}

      {activeReceipt && (
        <ComprobanteListoModal
          receipt={activeReceipt}
          onClose={() => setActiveReceipt(null)}
          onNewSale={() => {
            setActiveReceipt(null);
            setShowNuevaVenta(true);
          }}
          onViewFactura={(ventaId) => {
            setActiveReceipt(null);
            setSelectedFacturaId(ventaId);
          }}
        />
      )}
    </div>
  );
}
