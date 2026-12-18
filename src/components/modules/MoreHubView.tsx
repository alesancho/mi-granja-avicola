import React, { useEffect, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowLeft,
  BookOpen,
  Boxes,
  Building2,
  Calendar,
  CalendarCheck,
  ChevronRight,
  Cloud,
  Download,
  Egg,
  Eye,
  EyeOff,
  FileSpreadsheet,
  FileText,
  HelpCircle,
  History,
  Info,
  Layers,
  Lock,
  LogOut,
  Mail,
  Moon,
  Plus,
  RefreshCw,
  Settings,
  ShieldCheck,
  Sun,
  Tag,
  Trash2,
  Upload,
  UserCheck,
  UserPlus,
  Users,
  Wheat,
} from 'lucide-react';
import {
  AlertasConfig,
  AppSettings,
  CategoriaGastoConfig,
  CloudSyncState,
  CloudUsageStats,
  DEFAULT_ALERTAS_CONFIG,
  DEFAULT_CATEGORIAS_GASTO,
  DEFAULT_FACTURACION_CONFIG,
  FacturacionConfig,
  FarmMember,
  MetodoCosteoHuevo,
  MetodoProyeccionManana,
  RUBROS_PRODUCCION_KEYS,
  RUBROS_PRODUCCION_LABELS,
  RubroProduccionKey,
  SubVistaMas,
  TamanoLetra,
  UserProfile,
  VentaHuevo,
} from '../../types/farm';
import { FARM_UI } from '../../theme/farmTheme';
import {
  canUpdateNumeroInicialFacturacion,
  countActiveAdmins,
  evaluateCloudQuotaStatus,
  formatConsecutiveCode,
  FREE_TIER_DAILY_READS,
  FREE_TIER_DAILY_WRITES,
  validateFarmMemberChange,
} from '../../utils/calculations';
import { formatDateTimeCO, formatInteger } from '../../utils/formatters';
import { ConfirmModal } from '../ui/ConfirmModal';
import { HelpButton } from '../ui/TutorialModal';
import { PWAInstallButton } from '../ui/PWAInstallButton';
import { DatosLimpiezaPanel } from './DatosLimpiezaPanel';
import { renderCategoriaGastoIcon } from './NuevoGastoModal';

interface MoreHubViewProps {
  subVista: SubVistaMas;
  onChangeSubVista: (v: SubVistaMas) => void;
  settings: AppSettings;
  usuarios: UserProfile[];
  activeUser: UserProfile;
  unsyncedCount: number;
  conflictCount: number;
  sanitaryAlertCount: number;
  lowStockCount: number;
  bodegaSaldoLabel?: string;
  concentradoSaldoLabel?: string;
  concentradoAlertCount?: number;
  cierrePendiente?: boolean;
  diasSinCierreCount?: number;
  ventasHuevo?: VentaHuevo[];
  deviceSerieLetra?: string;
  onUpdateSettings: (partial: Partial<AppSettings>) => void;
  onOpenUserSwitch?: () => void;
  onAddUser?: (nombre: string, rol: UserProfile['rol'], pin: string) => void;
  farmMembers?: FarmMember[];
  authEmail?: string | null;
  cloudUsageStats?: CloudUsageStats | null;
  cloudSyncState?: CloudSyncState;
  onSignOutGoogle?: () => Promise<void>;
  onSwitchGoogleAccount?: () => Promise<void>;
  onSaveFarmMember?: (params: {
    email: string;
    nombre: string;
    rol: 'Administrador' | 'Operario';
    activo: boolean;
  }) => Promise<void>;
  onLockPhoneNow?: () => void;
  onOpenExcelModal: () => void;
  onExportBackup: () => void;
  onImportBackup: (file: File) => void;
  onLoadExample?: () => Promise<void> | void;
  onDeleteExampleData?: () => Promise<void>;
  exampleDataCount?: number;
  datosLimpiezaProps?: React.ComponentProps<typeof DatosLimpiezaPanel>;
  onOpenTutorial: () => void;
  children?: React.ReactNode;
}

export const MoreHubView: React.FC<MoreHubViewProps> = ({
  subVista,
  onChangeSubVista,
  settings,
  activeUser,
  unsyncedCount,
  conflictCount,
  sanitaryAlertCount,
  lowStockCount,
  bodegaSaldoLabel,
  concentradoSaldoLabel,
  concentradoAlertCount = 0,
  cierrePendiente = false,
  diasSinCierreCount = 0,
  ventasHuevo = [],
  deviceSerieLetra = '',
  onUpdateSettings,
  farmMembers = [],
  authEmail = null,
  cloudUsageStats = null,
  cloudSyncState,
  onSignOutGoogle,
  onSwitchGoogleAccount,
  onSaveFarmMember,
  onLockPhoneNow,
  onOpenExcelModal,
  onExportBackup,
  onImportBackup,
  onLoadExample,
  onDeleteExampleData,
  exampleDataCount = 0,
  datosLimpiezaProps,
  onOpenTutorial,
  children,
}) => {
  const isAdmin = activeUser.rol === 'Administrador';
  const [persisted, setPersisted] = useState<boolean | null>(null);
  const [newEmail, setNewEmail] = useState('');
  const [newName, setNewName] = useState('');
  const [newRol, setNewRol] = useState<UserProfile['rol']>('Operario');
  const [savingMember, setSavingMember] = useState(false);
  const [userError, setUserError] = useState<string | null>(null);
  const [userSuccess, setUserSuccess] = useState<string | null>(null);
  const [pinDraft, setPinDraft] = useState(settings.pinLockCode ?? '1234');
  const [pinSavedMsg, setPinSavedMsg] = useState<string | null>(null);
  const [numInicialError, setNumInicialError] = useState<string | null>(null);
  const [numInicialDraft, setNumInicialDraft] = useState<string>(
    String(settings.facturacionConfig?.numeroInicial ?? 1)
  );

  // Estado para nueva categoría de Gastos generales (solo Admin en Ajustes)
  const [newCatNombre, setNewCatNombre] = useState('');
  const [newCatColor, setNewCatColor] = useState('#2563EB');
  const [newCatIcono, setNewCatIcono] = useState('tag');
  const [newCatRubro, setNewCatRubro] = useState<RubroProduccionKey>('diversos');
  const [newCatOperario, setNewCatOperario] = useState(true);
  const [confirmDeleteExample, setConfirmDeleteExample] = useState(false);
  const [deletingExample, setDeletingExample] = useState(false);

  useEffect(() => {
    setNumInicialDraft(String(settings.facturacionConfig?.numeroInicial ?? 1));
  }, [settings.facturacionConfig?.numeroInicial]);

  useEffect(() => {
    if (navigator.storage && navigator.storage.persisted) {
      navigator.storage.persisted().then(setPersisted).catch(() => setPersisted(null));
    }
  }, []);

  const validChildren = React.Children.toArray(children).filter(Boolean);
  if (subVista !== 'menu' && validChildren.length > 0) {
    return (
      <div className="space-y-4">
        <button
          type="button"
          onClick={() => onChangeSubVista('menu')}
          className={`${FARM_UI.btnSecondary} !min-h-[44px] !px-4 text-sm`}
        >
          <ArrowLeft className="h-4 w-4" strokeWidth={2} />
          Volver a Más
        </button>
        {validChildren}
      </div>
    );
  }

  const backupDaysAgo = settings.ultimoRespaldoAt
    ? Math.floor((Date.now() - new Date(settings.ultimoRespaldoAt).getTime()) / (1000 * 60 * 60 * 24))
    : null;
  const backupDue = backupDaysAgo === null || backupDaysAgo >= 7;

  const operationItems: Array<{
    id: SubVistaMas;
    title: string;
    subtitle: string;
    icon: React.ReactNode;
    badge?: string;
    badgeTone?: 'amber' | 'red' | 'green';
    action?: () => void;
  }> = [
    {
      id: 'bodega',
      title: 'Bodega de huevo',
      subtitle: 'Saldo único en panales de toda la granja y conteo físico',
      icon: <Egg className="h-5 w-5 text-[#F2A81D]" strokeWidth={2} />,
      badge: bodegaSaldoLabel,
      badgeTone: 'green',
    },
    {
      id: 'concentrado',
      title: 'Bodega de concentrado',
      subtitle: 'Saldos por producto, compras, consumos y ajustes',
      icon: <Wheat className="h-5 w-5 text-[#1F4A2A] dark:text-[#7CD481]" strokeWidth={2} />,
      badge:
        concentradoAlertCount > 0
          ? `${concentradoAlertCount} alertas`
          : concentradoSaldoLabel,
      badgeTone: concentradoAlertCount > 0 ? 'red' : 'green',
    },
    {
      id: 'cierre',
      title: 'Cierre del día',
      subtitle: isAdmin
        ? 'Cuadre diario de bodega, auto-cierre y resumen WhatsApp'
        : 'Cuadre diario de bodega y proyección',
      icon: <CalendarCheck className="h-5 w-5 text-[#1F4A2A] dark:text-[#7CD481]" strokeWidth={2} />,
      badge:
        diasSinCierreCount > 0
          ? `${diasSinCierreCount} sin cierre`
          : cierrePendiente
          ? 'Pendiente hoy'
          : undefined,
      badgeTone: diasSinCierreCount > 0 ? 'red' : 'amber',
    },
    {
      id: 'lotes',
      title: 'Lotes y galpones',
      subtitle: 'Crear o editar lotes y ficha técnica',
      icon: <Layers className="h-5 w-5 text-[#5E4630] dark:text-[#F5B536]" strokeWidth={2} />,
    },
    {
      id: 'manejos',
      title: 'Vacunas y manejos',
      subtitle: 'Calendario sanitario y alertas 2 días antes',
      icon: <Calendar className="h-5 w-5 text-[#8A5300] dark:text-[#F5B536]" strokeWidth={2} />,
      badge: sanitaryAlertCount > 0 ? `${sanitaryAlertCount} alertas` : undefined,
      badgeTone: 'amber',
    },
    {
      id: 'inventarios',
      title: 'Inventarios',
      subtitle: 'Bandejas (30 / jumbo) e insumos',
      icon: <Boxes className="h-5 w-5 text-[#1F4A2A] dark:text-[#7CD481]" strokeWidth={2} />,
      badge: lowStockCount > 0 ? `${lowStockCount} bajos` : undefined,
      badgeTone: 'amber',
    },
    {
      id: 'guias',
      title: 'Guías genéticas',
      subtitle: 'Metas semanales Isa Brown o personalizadas',
      icon: <BookOpen className="h-5 w-5 text-[#5E4630] dark:text-[#F2A81D]" strokeWidth={2} />,
    },
    {
      id: 'sincronizar',
      title: 'Sincronización en la nube',
      subtitle: 'Nube en tiempo real (Firebase) y conflictos',
      icon: <RefreshCw className="h-5 w-5 text-[#1F4A2A] dark:text-[#7CD481]" strokeWidth={2} />,
      badge: unsyncedCount > 0 ? `${unsyncedCount} por enviar` : undefined,
      badgeTone: 'green',
    },
    {
      id: 'historial',
      title: 'Historial de cambios',
      subtitle: isAdmin
        ? 'Quién creó, editó o eliminó registros (últimos 90 días)'
        : 'Tus cambios registrados hoy',
      icon: <History className="h-5 w-5 text-[#1E5A78] dark:text-[#7CC2E4]" strokeWidth={2} />,
    },
    ...(conflictCount > 0
      ? [
          {
            id: 'conflictos' as const,
            title: 'Resolver conflictos',
            subtitle: 'Elegir versión cuando dos teléfonos editaron el mismo día',
            icon: <AlertTriangle className="h-5 w-5 text-[#B3261E] dark:text-[#F27C74]" strokeWidth={2} />,
            badge: `${conflictCount}`,
            badgeTone: 'red' as const,
          },
        ]
      : []),
  ];

  const renderCloudUsageSection = () => {
    const safeStats = cloudUsageStats ?? {
      readsToday: 0,
      writesToday: 0,
      quotaExceededFlag: false,
    };
    const quota = evaluateCloudQuotaStatus(safeStats);
    const readsCount = safeStats.readsToday;
    const writesCount = safeStats.writesToday;
    const quotaMessage =
      quota.level === 'exceeded'
        ? 'Se alcanzó el límite diario gratuito de la nube. La app sigue guardando en el teléfono hasta mañana.'
        : quota.level === 'critical_90'
        ? 'Uso superior al 90 % del límite diario gratuito. Evita respaldos masivos hoy.'
        : quota.level === 'warning_70'
        ? 'Uso superior al 70 % del límite diario gratuito.'
        : null;

    return (
      <div className={`p-4 sm:p-5 ${FARM_UI.card}`}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Cloud className="h-5 w-5 text-[#1F4A2A] dark:text-[#7CD481]" strokeWidth={2} />
            <h2 className={`text-base ${FARM_UI.headingText}`}>
              Uso de la nube (Plan gratuito Spark)
            </h2>
          </div>
          <span
            className={`rounded-full px-3 py-1 text-[13px] font-extrabold ${
              quota.level === 'exceeded' || quota.level === 'critical_90'
                ? 'bg-[#FDECEB] text-[#B3261E] dark:bg-[#4A1D19] dark:text-[#FFDAD6]'
                : quota.level === 'warning_70'
                ? 'bg-[#FFF1D6] text-[#8A5300] dark:bg-[#3D290D] dark:text-[#FFD27D]'
                : 'bg-[#EAF5EB] text-[#1F4A2A] dark:bg-[#1B341E] dark:text-[#A8E6AC]'
            }`}
          >
            {quota.level === 'exceeded'
              ? 'Cuota agotada hoy'
              : quota.level === 'critical_90'
              ? 'Alerta >90%'
              : quota.level === 'warning_70'
              ? 'Precaución >70%'
              : 'Dentro del plan gratis'}
          </span>
        </div>

        <p className={`mt-1 text-[13px] ${FARM_UI.mutedText}`}>
          Límite diario gratuito: {formatInteger(FREE_TIER_DAILY_READS)} lecturas y{' '}
          {formatInteger(FREE_TIER_DAILY_WRITES)} escrituras al día. Si se alcanza, la app sigue funcionando sin internet hasta el día siguiente.
        </p>

        {quotaMessage && (
          <div
            className={`mt-3 rounded-2xl px-3.5 py-2.5 text-[13px] font-bold ${
              quota.level === 'exceeded' || quota.level === 'critical_90'
                ? FARM_UI.alertDanger
                : FARM_UI.alertWarning
            }`}
          >
            {quotaMessage}
          </div>
        )}

        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="rounded-2xl border border-[#E8D9B8] bg-[#FFFDF7] p-3 dark:border-[#4A3625] dark:bg-[#1A120B]">
            <div className="flex items-center justify-between text-[13px] font-bold">
              <span>Lecturas hoy</span>
              <span className="tabular-nums">
                {formatInteger(readsCount)} / {formatInteger(FREE_TIER_DAILY_READS)} ({quota.readsPct}%)
              </span>
            </div>
            <div className="mt-2 h-2.5 w-full overflow-hidden rounded-full bg-[#E8D9B8] dark:bg-[#312317]">
              <div
                className={`h-full transition-all ${
                  quota.readsPct >= 90
                    ? 'bg-[#B3261E]'
                    : quota.readsPct >= 70
                    ? 'bg-[#F2A81D]'
                    : 'bg-[#2E7D32]'
                }`}
                style={{ width: `${Math.min(100, quota.readsPct)}%` }}
              />
            </div>
          </div>

          <div className="rounded-2xl border border-[#E8D9B8] bg-[#FFFDF7] p-3 dark:border-[#4A3625] dark:bg-[#1A120B]">
            <div className="flex items-center justify-between text-[13px] font-bold">
              <span>Escrituras hoy</span>
              <span className="tabular-nums">
                {formatInteger(writesCount)} / {formatInteger(FREE_TIER_DAILY_WRITES)} ({quota.writesPct}%)
              </span>
            </div>
            <div className="mt-2 h-2.5 w-full overflow-hidden rounded-full bg-[#E8D9B8] dark:bg-[#312317]">
              <div
                className={`h-full transition-all ${
                  quota.writesPct >= 90
                    ? 'bg-[#B3261E]'
                    : quota.writesPct >= 70
                    ? 'bg-[#F2A81D]'
                    : 'bg-[#2E7D32]'
                }`}
                style={{ width: `${Math.min(100, quota.writesPct)}%` }}
              />
            </div>
          </div>
        </div>

        {cloudSyncState?.lastSyncedAt && (
          <p className={`mt-3 text-[13px] ${FARM_UI.mutedText}`}>
            Última sincronización en la nube:{' '}
            <strong className="text-[#2B1D10] dark:text-[#FFF8EC]">
              {formatDateTimeCO(cloudSyncState.lastSyncedAt)}
            </strong>
          </p>
        )}
      </div>
    );
  };

  const renderBackupSection = () => (
    <div className={`p-4 sm:p-5 ${FARM_UI.card}`}>
      <div className="flex items-center gap-2">
        <ShieldCheck className="h-5 w-5 text-[#1F4A2A] dark:text-[#7CD481]" strokeWidth={2} />
        <h2 className={`text-base ${FARM_UI.headingText}`}>
          {isAdmin ? 'Respaldo e instalación en teléfono' : 'Instalación en teléfono y ayuda'}
        </h2>
      </div>

      <div className={`mt-3 space-y-1.5 text-sm ${FARM_UI.mutedText}`}>
        <p>
          Almacenamiento protegido en el teléfono:{' '}
          <strong className="text-[#2B1D10] dark:text-[#FFF8EC]">
            {persisted === true ? 'Activo' : persisted === false ? 'Estándar del navegador' : 'Local'}
          </strong>
        </p>
        {isAdmin ? (
          <>
            <p>
              Último respaldo descargado:{' '}
              <strong className="text-[#2B1D10] dark:text-[#FFF8EC]">
                {settings.ultimoRespaldoAt
                  ? formatDateTimeCO(settings.ultimoRespaldoAt)
                  : 'Nunca'}
              </strong>
            </p>
            {backupDue && (
              <p className={`${FARM_UI.alertWarning} px-3.5 py-2 text-[13px] font-bold`}>
                Hace 7 días que no descargas un respaldo.
              </p>
            )}
            <p className={`${FARM_UI.alertWarning} px-3.5 py-2 text-[13px] font-bold`}>
              Este archivo contiene dinero, guárdalo en un lugar privado.
            </p>
          </>
        ) : (
          <p className={`text-[13px] ${FARM_UI.mutedText}`}>
            Solo el Administrador puede descargar respaldos o archivos con información de dinero.
          </p>
        )}
      </div>

      {isAdmin && (
        <div className="mt-4 flex flex-wrap gap-2.5">
          <button
            type="button"
            onClick={onExportBackup}
            className={FARM_UI.btnPrimary}
          >
            <Download className="h-4 w-4" strokeWidth={2} />
            Guardar copia JSON
          </button>
          <button
            type="button"
            onClick={onOpenExcelModal}
            className={FARM_UI.btnSecondary}
          >
            <FileSpreadsheet className="h-4 w-4" strokeWidth={2} />
            Descargar Excel (.xlsx)
          </button>
          <label className={`cursor-pointer ${FARM_UI.btnSecondary}`}>
            <Upload className="h-4 w-4" strokeWidth={2} />
            Restaurar JSON
            <input
              type="file"
              accept="application/json,.json"
              className="sr-only"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) onImportBackup(f);
                e.target.value = '';
              }}
            />
          </label>
          <label className={`cursor-pointer ${FARM_UI.btnSecondary}`}>
            <FileSpreadsheet className="h-4 w-4" strokeWidth={2} />
            Restaurar desde Excel
            <input
              type="file"
              accept=".xlsx,.xls"
              className="sr-only"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) onImportBackup(f);
                e.target.value = '';
              }}
            />
          </label>
        </div>
      )}

      <div className="mt-4 flex flex-wrap items-center gap-3 border-t border-[#E8D9B8] pt-4 dark:border-[#4A3625]">
        <PWAInstallButton />
        <button
          type="button"
          onClick={onOpenTutorial}
          className={FARM_UI.btnSecondary}
        >
          <HelpCircle className="h-4 w-4" strokeWidth={2} />
          Ver tutorial de uso
        </button>
      </div>
    </div>
  );

  if (subVista === 'nube') {
    return (
      <div className="space-y-4">
        <button
          type="button"
          onClick={() => onChangeSubVista('menu')}
          className={`${FARM_UI.btnSecondary} !min-h-[48px] !px-4 text-sm`}
        >
          <ArrowLeft className="h-4 w-4" strokeWidth={2} />
          Volver a Más
        </button>
        {renderCloudUsageSection()}
        <div className="flex flex-wrap gap-2.5">
          <button
            type="button"
            onClick={() => onChangeSubVista('estado_sincronizacion')}
            className={`${FARM_UI.btnPrimary} w-full sm:w-auto`}
          >
            <Activity className="h-4 w-4" strokeWidth={2} />
            Estado de sincronización
          </button>
          <button
            type="button"
            onClick={() => onChangeSubVista('sincronizar')}
            className={`${FARM_UI.btnSecondary} w-full sm:w-auto`}
          >
            <RefreshCw className="h-4 w-4" strokeWidth={2} />
            Sincronización en la nube
          </button>
        </div>
      </div>
    );
  }

  if (subVista === 'respaldo') {
    return (
      <div className="space-y-4">
        <button
          type="button"
          onClick={() => onChangeSubVista('menu')}
          className={`${FARM_UI.btnSecondary} !min-h-[48px] !px-4 text-sm`}
        >
          <ArrowLeft className="h-4 w-4" strokeWidth={2} />
          Volver a Más
        </button>
        {renderBackupSection()}
      </div>
    );
  }

  if (subVista === 'usuarios') {
    const activeMembers = farmMembers.filter((m) => !m.eliminadoEn);
    const activeAdminCount = countActiveAdmins(activeMembers);

    return (
      <div className="space-y-4">
        <button
          type="button"
          onClick={() => onChangeSubVista('menu')}
          className={`${FARM_UI.btnSecondary} !min-h-[48px] !px-4 text-sm`}
        >
          <ArrowLeft className="h-4 w-4" strokeWidth={2} />
          Volver a Más
        </button>

        {/* Sesión actual de Google */}
        <div className={`p-4 sm:p-5 ${FARM_UI.card}`}>
          <div>
            <h1 className={`text-lg ${FARM_UI.headingText}`}>
              Personas y cuenta de Google
            </h1>
            <p className={`mt-0.5 text-[13px] ${FARM_UI.mutedText}`}>
              Cada teléfono entra con su cuenta de Google. El Administrador autoriza correos y define roles.
            </p>
          </div>

          <div className="mt-4 flex flex-col gap-3 rounded-2xl border border-[#E8D9B8] bg-[#FFFDF7] p-3.5 text-sm dark:border-[#4A3625] dark:bg-[#1A120B] sm:flex-row sm:items-center sm:justify-between">
            <div className="flex min-w-0 items-center gap-2.5">
              <Mail className="h-5 w-5 shrink-0 text-[#1F4A2A] dark:text-[#7CD481]" strokeWidth={2} />
              <div className="min-w-0 flex-1">
                <p className="truncate font-bold text-[#2B1D10] dark:text-[#FFF8EC]">
                  {activeUser.nombre}
                </p>
                <p className={`break-all text-[13px] ${FARM_UI.mutedText}`}>
                  {authEmail || 'Sesión local en caché'}
                </p>
              </div>
            </div>
            <span
              className={`self-start rounded-full px-3 py-1 text-[13px] font-extrabold sm:self-center ${
                isAdmin
                  ? 'bg-[#EAF5EB] text-[#1F4A2A] dark:bg-[#1B341E] dark:text-[#A8E6AC]'
                  : 'bg-[#FFF1D6] text-[#8A5300] dark:bg-[#3D290D] dark:text-[#FFD27D]'
              }`}
            >
              {activeUser.rol}
            </span>
          </div>

          <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
            {onSwitchGoogleAccount && (
              <button
                type="button"
                onClick={() => void onSwitchGoogleAccount()}
                className={`${FARM_UI.btnSecondary} !min-h-[48px] w-full text-[13px]`}
              >
                <UserCheck className="h-4 w-4 text-[#1F4A2A] dark:text-[#7CD481]" strokeWidth={2} />
                Cambiar de cuenta
              </button>
            )}
            {onSignOutGoogle && (
              <button
                type="button"
                onClick={() => void onSignOutGoogle()}
                className={`${FARM_UI.btnSecondary} !min-h-[48px] w-full text-[13px]`}
              >
                <LogOut className="h-4 w-4 text-[#B3261E] dark:text-[#F27C74]" strokeWidth={2} />
                Cerrar sesión
              </button>
            )}
          </div>
        </div>

        {/* Lista de miembros e invitación (Admin) */}
        <div className={`p-4 sm:p-5 ${FARM_UI.card}`}>
          <h2 className={`text-base ${FARM_UI.headingText}`}>
            Personas en {settings.granjaNombre}
          </h2>
          {!isAdmin && (
            <p className={`mt-1 text-[13px] ${FARM_UI.mutedText}`}>
              Solo el Administrador puede ver la lista completa de personas, cambiar roles o autorizar nuevos correos.
            </p>
          )}

          {isAdmin && (
            <>
              <div className="mt-3 divide-y divide-[#E8D9B8] dark:divide-[#4A3625]">
                {activeMembers.length === 0 ? (
                  <p className={`py-3 text-[13px] ${FARM_UI.mutedText}`}>
                    Aún no hay personas sincronizadas desde la nube.
                  </p>
                ) : (
                  activeMembers.map((m) => {
                    const isSelf =
                      Boolean(authEmail) && m.email.toLowerCase() === authEmail!.toLowerCase();
                    const isSoleActiveAdmin =
                      m.activo && m.rol === 'Administrador' && activeAdminCount <= 1;
                    const selfCannotRemoveAdmin = Boolean(isSelf && isSoleActiveAdmin);

                    return (
                      <div
                        key={m.email}
                        className="flex flex-col gap-3 py-3 text-sm sm:flex-row sm:items-center sm:justify-between"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <p className="font-bold text-[#2B1D10] dark:text-[#FFF8EC]">
                              {m.nombre}
                            </p>
                            {isSelf && (
                              <span className="rounded-full bg-[#EAF5EB] px-2.5 py-0.5 text-[13px] font-bold text-[#1F4A2A] dark:bg-[#1B341E] dark:text-[#A8E6AC]">
                                Tú
                              </span>
                            )}
                            <span
                              className={`rounded-full px-2.5 py-0.5 text-[13px] font-bold ${
                                m.activo
                                  ? 'bg-[#EAF5EB] text-[#1F4A2A] dark:bg-[#1B341E] dark:text-[#A8E6AC]'
                                  : 'bg-[#FDECEB] text-[#B3261E] dark:bg-[#4A1D19] dark:text-[#FFDAD6]'
                              }`}
                            >
                              {m.activo ? 'Activa' : 'Desactivada'}
                            </span>
                          </div>
                          <p className={`mt-0.5 break-all text-[13px] ${FARM_UI.mutedText}`}>
                            {m.email}
                          </p>
                          {selfCannotRemoveAdmin && (
                            <p className="mt-1 text-[13px] font-semibold text-[#5E4630] dark:text-[#DFCEB4]">
                              La granja debe tener al menos un administrador.
                            </p>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          <select
                            aria-label={`Rol de ${m.email}`}
                            disabled={selfCannotRemoveAdmin || savingMember}
                            value={m.rol}
                            onChange={async (e) => {
                              if (!onSaveFarmMember) return;
                              const nextRol = e.target.value as 'Administrador' | 'Operario';
                              const guard = validateFarmMemberChange({
                                members: activeMembers,
                                targetEmail: m.email,
                                nextRol,
                                nextActivo: m.activo,
                                currentUserEmail: authEmail,
                              });
                              if (!guard.ok) {
                                setUserError(guard.error ?? 'No se puede cambiar este rol.');
                                return;
                              }
                              setSavingMember(true);
                              setUserError(null);
                              setUserSuccess(null);
                              try {
                                await onSaveFarmMember({
                                  email: m.email,
                                  nombre: m.nombre,
                                  rol: nextRol,
                                  activo: m.activo,
                                });
                                setUserSuccess(`Rol actualizado para ${m.email} (${nextRol}).`);
                              } catch (err) {
                                setUserError(
                                  err instanceof Error ? err.message : 'No se pudo actualizar el rol.'
                                );
                              } finally {
                                setSavingMember(false);
                              }
                            }}
                            className={`${FARM_UI.input} !min-h-[44px] !w-auto min-w-[140px] flex-1 !px-3 !py-1 text-[13px] sm:flex-none disabled:opacity-60`}
                          >
                            <option value="Operario">Operario</option>
                            <option value="Administrador">Administrador</option>
                          </select>

                          {!selfCannotRemoveAdmin && onSaveFarmMember && (
                            <button
                              type="button"
                              disabled={savingMember}
                              onClick={async () => {
                                const nextActivo = !m.activo;
                                const guard = validateFarmMemberChange({
                                  members: activeMembers,
                                  targetEmail: m.email,
                                  nextRol: m.rol,
                                  nextActivo,
                                  currentUserEmail: authEmail,
                                });
                                if (!guard.ok) {
                                  setUserError(guard.error ?? 'No se puede cambiar el estado.');
                                  return;
                                }
                                setSavingMember(true);
                                setUserError(null);
                                setUserSuccess(null);
                                try {
                                  await onSaveFarmMember({
                                    email: m.email,
                                    nombre: m.nombre,
                                    rol: m.rol,
                                    activo: nextActivo,
                                  });
                                  setUserSuccess(
                                    nextActivo
                                      ? `${m.email} fue reactivada.`
                                      : `${m.email} fue desactivada.`
                                  );
                                } catch (err) {
                                  setUserError(
                                    err instanceof Error
                                      ? err.message
                                      : 'No se pudo cambiar el estado.'
                                  );
                                } finally {
                                  setSavingMember(false);
                                }
                              }}
                              className={`${FARM_UI.btnSecondary} !min-h-[44px] !px-3.5 text-[13px]`}
                            >
                              {m.activo ? 'Desactivar' : 'Reactivar'}
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })
                )}
              </div>

              {onSaveFarmMember && (
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    setUserError(null);
                    setUserSuccess(null);
                    const emailClean = newEmail.trim().toLowerCase();
                    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailClean)) {
                      setUserError('Escribe un correo de Google válido.');
                      return;
                    }
                    const fallbackNombre = newName.trim() || emailClean.split('@')[0];
                    setSavingMember(true);
                    try {
                      await onSaveFarmMember({
                        email: emailClean,
                        nombre: fallbackNombre,
                        rol: newRol,
                        activo: true,
                      });
                      setNewEmail('');
                      setNewName('');
                      setUserSuccess(
                        `Se autorizó a ${emailClean} como ${newRol}. Al iniciar sesión con Google entrará a esta granja.`
                      );
                    } catch (err) {
                      setUserError(
                        err instanceof Error ? err.message : 'No se pudo guardar la persona.'
                      );
                    } finally {
                      setSavingMember(false);
                    }
                  }}
                  className="mt-5 space-y-3 border-t border-[#E8D9B8] pt-4 dark:border-[#4A3625]"
                >
                  <h3 className={`text-sm ${FARM_UI.headingText}`}>
                    Agregar persona
                  </h3>
                  {userError && (
                    <p className={`${FARM_UI.alertDanger} p-3 text-[13px] font-semibold`}>
                      {userError}
                    </p>
                  )}
                  {userSuccess && (
                    <p className={`${FARM_UI.alertSuccess} p-3 text-[13px] font-semibold`}>
                      {userSuccess}
                    </p>
                  )}
                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                    <input
                      type="email"
                      required
                      value={newEmail}
                      onChange={(e) => setNewEmail(e.target.value)}
                      placeholder="correo@gmail.com"
                      className={`${FARM_UI.input} !text-sm`}
                    />
                    <input
                      type="text"
                      value={newName}
                      onChange={(e) => setNewName(e.target.value)}
                      placeholder="Nombre (opcional)"
                      className={`${FARM_UI.input} !text-sm`}
                    />
                    <select
                      aria-label="Rol de nueva persona"
                      value={newRol}
                      onChange={(e) => setNewRol(e.target.value as UserProfile['rol'])}
                      className={`${FARM_UI.input} !text-sm`}
                    >
                      <option value="Operario">Operario</option>
                      <option value="Administrador">Administrador</option>
                    </select>
                  </div>
                  <button
                    type="submit"
                    disabled={savingMember}
                    className={`${FARM_UI.btnPrimary} w-full sm:w-auto`}
                  >
                    <UserPlus className="h-4 w-4" strokeWidth={2} />
                    {savingMember ? 'Guardando...' : 'Agregar persona'}
                  </button>
                </form>
              )}
            </>
          )}
        </div>

        {/* Bloqueo local del teléfono con PIN (privacidad en este dispositivo) */}
        <div className={`p-5 ${FARM_UI.card}`}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Lock className="h-5 w-5 text-[#5E4630] dark:text-[#F2A81D]" strokeWidth={2} />
              <h2 className={`text-base ${FARM_UI.headingText}`}>
                Bloqueo local del teléfono con PIN (4 dígitos)
              </h2>
            </div>
            {settings.pinLockEnabled && onLockPhoneNow && (
              <button
                type="button"
                onClick={onLockPhoneNow}
                className={`${FARM_UI.btnSecondary} !min-h-[44px] !px-3.5 text-[13px]`}
              >
                <Lock className="h-4 w-4" strokeWidth={2} />
                Bloquear pantalla ahora
              </button>
            )}
          </div>
          <p className={`mt-1 text-[13px] ${FARM_UI.mutedText}`}>
            Solo bloquea la pantalla de este teléfono; los permisos dependen de tu cuenta de Google.
          </p>

          <div className="mt-4 flex flex-wrap items-end gap-3">
            <label className="inline-flex min-h-[48px] cursor-pointer items-center gap-2 rounded-2xl border border-[#E8D9B8] bg-[#FFFDF7] px-3.5 text-sm font-bold text-[#2B1D10] dark:border-[#4A3625] dark:bg-[#1A120B] dark:text-[#FFF8EC]">
              <input
                type="checkbox"
                checked={Boolean(settings.pinLockEnabled)}
                onChange={(e) => {
                  const enabled = e.target.checked;
                  const codeValid = /^\d{4}$/.test(pinDraft) ? pinDraft : '1234';
                  onUpdateSettings({ pinLockEnabled: enabled, pinLockCode: codeValid });
                  setPinSavedMsg(enabled ? 'Bloqueo local activado.' : 'Bloqueo local desactivado.');
                }}
                className="h-4 w-4 accent-[#1F4A2A]"
              />
              Pedir PIN al abrir este teléfono
            </label>

            <div>
              <label className={`block text-[13px] font-semibold ${FARM_UI.mutedText}`}>
                PIN local (4 números)
              </label>
              <input
                type="password"
                inputMode="numeric"
                maxLength={4}
                value={pinDraft}
                onChange={(e) => setPinDraft(e.target.value.replace(/\D/g, '').slice(0, 4))}
                placeholder="1234"
                className={`mt-1 w-32 tabular-nums ${FARM_UI.input} !text-sm`}
              />
            </div>

            <button
              type="button"
              onClick={() => {
                if (!/^\d{4}$/.test(pinDraft)) {
                  setPinSavedMsg('El PIN debe tener exactamente 4 números.');
                  return;
                }
                onUpdateSettings({ pinLockCode: pinDraft });
                setPinSavedMsg('PIN local guardado en este teléfono.');
              }}
              className={`${FARM_UI.btnPrimary} !min-h-[48px] !px-4 text-[13px]`}
            >
              Guardar PIN
            </button>
          </div>
          {pinSavedMsg && (
            <p className="mt-2 text-[13px] font-semibold text-[#2E7D32] dark:text-[#7CD481]">
              {pinSavedMsg}
            </p>
          )}
        </div>
      </div>
    );
  }

  if (subVista === 'ajustes') {
    return (
      <div className="space-y-4">
        <button
          type="button"
          onClick={() => onChangeSubVista('menu')}
          className={`${FARM_UI.btnSecondary} !min-h-[48px] !px-4 text-sm`}
        >
          <ArrowLeft className="h-4 w-4" strokeWidth={2} />
          Volver a Más
        </button>

        {/* Datos de la empresa (Ecohuevos) */}
        {(() => {
          const factCfg: FacturacionConfig = {
            ...DEFAULT_FACTURACION_CONFIG,
            ...(settings.facturacionConfig ?? {}),
          };
          const updateEmpresaFact = (patch: Partial<FacturacionConfig>) => {
            onUpdateSettings({
              facturacionConfig: {
                ...factCfg,
                ...patch,
              },
            });
          };
          return (
            <div className={`p-5 ${FARM_UI.card}`}>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-2xl border border-[#E8D9B8] bg-white p-1 dark:border-[#4A3625]">
                    <img
                      src="/logo_ecohuevos.png"
                      alt="Logo Ecohuevos"
                      className="h-full w-full object-contain"
                    />
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <Building2
                        className="h-4 w-4 text-[#1F4A2A] dark:text-[#7CD481]"
                        strokeWidth={2}
                      />
                      <h2 className={`text-base ${FARM_UI.headingText}`}>Datos de la empresa</h2>
                    </div>
                    <p className={`text-[13px] ${FARM_UI.mutedText}`}>
                      {isAdmin
                        ? 'Identidad oficial de Ecohuevos para pantallas, recibos PNG y reportes.'
                        : 'Identidad oficial de la granja.'}
                    </p>
                  </div>
                </div>
              </div>

              <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className={`block text-[13px] font-semibold ${FARM_UI.mutedText}`}>
                    Nombre de la empresa / granja
                  </label>
                  <input
                    type="text"
                    disabled={!isAdmin}
                    value={settings.granjaNombre}
                    onChange={(e) => onUpdateSettings({ granjaNombre: e.target.value })}
                    placeholder="Ecohuevos"
                    className={`mt-1 ${FARM_UI.input} !text-sm disabled:opacity-65`}
                  />
                </div>
                <div>
                  <label className={`block text-[13px] font-semibold ${FARM_UI.mutedText}`}>
                    NIT o Cédula
                  </label>
                  <input
                    type="text"
                    disabled={!isAdmin}
                    value={factCfg.nitCedula}
                    onChange={(e) => updateEmpresaFact({ nitCedula: e.target.value })}
                    placeholder="Ej. NIT 900.123.456-1"
                    className={`mt-1 ${FARM_UI.input} !text-sm disabled:opacity-65`}
                  />
                </div>
                <div>
                  <label className={`block text-[13px] font-semibold ${FARM_UI.mutedText}`}>
                    Teléfono
                  </label>
                  <input
                    type="tel"
                    inputMode="tel"
                    disabled={!isAdmin}
                    value={factCfg.telefonoGranja}
                    onChange={(e) => updateEmpresaFact({ telefonoGranja: e.target.value })}
                    placeholder="Ej. 310 555 0199"
                    className={`mt-1 ${FARM_UI.input} !text-sm disabled:opacity-65`}
                  />
                </div>
                <div>
                  <label className={`block text-[13px] font-semibold ${FARM_UI.mutedText}`}>
                    Dirección de la granja
                  </label>
                  <input
                    type="text"
                    disabled={!isAdmin}
                    value={factCfg.direccionEmpresa ?? ''}
                    onChange={(e) => updateEmpresaFact({ direccionEmpresa: e.target.value })}
                    placeholder="Ej. Vereda La Pradera, Finca El Roble"
                    className={`mt-1 ${FARM_UI.input} !text-sm disabled:opacity-65`}
                  />
                </div>
                {isAdmin && (
                  <div className="sm:col-span-2">
                    <label className={`block text-[13px] font-semibold ${FARM_UI.mutedText}`}>
                      Pie de página en facturas y recibos PNG
                    </label>
                    <input
                      type="text"
                      disabled={!isAdmin}
                      value={factCfg.piePagina}
                      onChange={(e) => updateEmpresaFact({ piePagina: e.target.value })}
                      placeholder="Comprobante interno de venta. No es factura electrónica."
                      className={`mt-1 ${FARM_UI.input} !text-sm disabled:opacity-65`}
                    />
                  </div>
                )}
              </div>
              {!isAdmin && (
                <p className={`mt-2 text-[13px] ${FARM_UI.mutedText}`}>
                  Solo el Administrador puede editar los datos de la empresa.
                </p>
              )}
            </div>
          );
        })()}

        {/* Apariencia y accesibilidad */}
        <div className={`p-5 ${FARM_UI.card}`}>
          <h2 className={`text-base ${FARM_UI.headingText}`}>
            Pantalla y tamaño de letra
          </h2>

          <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
            <span className="text-sm font-semibold text-[#2B1D10] dark:text-[#FFF8EC]">
              Modo de color
            </span>
            <div className="inline-flex rounded-[14px] border border-[#E8D9B8] bg-[#FFFDF7] p-1 dark:border-[#4A3625] dark:bg-[#1A120B]">
              <button
                type="button"
                onClick={() => onUpdateSettings({ theme: 'light' })}
                className={`inline-flex min-h-[48px] items-center gap-1.5 rounded-[10px] px-4 text-sm font-bold transition-colors ${
                  settings.theme === 'light'
                    ? 'bg-[#1F4A2A] text-white'
                    : 'text-[#5E4630] dark:text-[#DFCEB4]'
                }`}
              >
                <Sun className="h-4 w-4" strokeWidth={2} />
                Claro
              </button>
              <button
                type="button"
                onClick={() => onUpdateSettings({ theme: 'dark' })}
                className={`inline-flex min-h-[48px] items-center gap-1.5 rounded-[10px] px-4 text-sm font-bold transition-colors ${
                  settings.theme === 'dark'
                    ? 'bg-[#1F4A2A] text-white'
                    : 'text-[#5E4630] dark:text-[#DFCEB4]'
                }`}
              >
                <Moon className="h-4 w-4" strokeWidth={2} />
                Oscuro
              </button>
            </div>
          </div>

          <div className="mt-4">
            <span className="block text-sm font-semibold text-[#2B1D10] dark:text-[#FFF8EC]">
              Tamaño de letra
            </span>
            <div className="mt-2 grid grid-cols-3 gap-2">
              {([
                { id: 'normal', label: 'Normal (16 px)' },
                { id: 'grande', label: 'Grande (18 px)' },
                { id: 'extragrande', label: 'Extra (20 px)' },
              ] as { id: TamanoLetra; label: string }[]).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onUpdateSettings({ fontSize: opt.id })}
                  className={`min-h-[48px] rounded-[14px] border-2 px-2 text-[13px] font-bold transition-colors ${
                    settings.fontSize === opt.id
                      ? 'border-[#1F4A2A] bg-[#1F4A2A] text-white'
                      : 'border-[#E8D9B8] text-[#2B1D10] dark:border-[#4A3625] dark:text-[#FFF8EC]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div className="mt-4">
            <label className={`block text-[13px] font-semibold ${FARM_UI.mutedText}`}>
              Nombre de este teléfono (para identificar cambios compartidos)
            </label>
            <input
              type="text"
              value={settings.dispositivoNombre}
              onChange={(e) => onUpdateSettings({ dispositivoNombre: e.target.value })}
              className={`mt-1 ${FARM_UI.input} !text-sm`}
            />
          </div>
        </div>

        {/* Configuración de Bodega única, Costeo y Cierre del día */}
        <div className={`p-5 ${FARM_UI.card}`}>
          <h2 className={`text-base ${FARM_UI.headingText}`}>
            {isAdmin ? 'Bodega de huevo, costeo y cierre del día' : 'Bodega de huevo y cierre del día'}
          </h2>
          <p className={`mt-1 text-[13px] ${FARM_UI.mutedText}`}>
            {isAdmin
              ? 'Controla cómo se asigna el costo por huevo vendido, la proyección para mañana y las alertas de bodega.'
              : 'Configura las alertas de bodega, panales y recordatorios del día.'}
          </p>

          <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
            {isAdmin && (
              <div>
                <label className={`block text-[13px] font-semibold ${FARM_UI.mutedText}`}>
                  Método de costeo en ventas desde Bodega
                </label>
                <select
                  disabled={!isAdmin}
                  value={settings.metodoCosteoHuevo}
                  onChange={(e) =>
                    onUpdateSettings({ metodoCosteoHuevo: e.target.value as MetodoCosteoHuevo })
                  }
                  className={`mt-1 ${FARM_UI.input} !text-sm disabled:opacity-60`}
                >
                  <option value="peps_lote">PEPS por lote (más antiguo primero)</option>
                  <option value="promedio_granja">Costo promedio ponderado de la granja</option>
                </select>
              </div>
            )}

            <div>
              <label className={`block text-[13px] font-semibold ${FARM_UI.mutedText}`}>
                Proyección de huevo para mañana
              </label>
              <select
                disabled={!isAdmin}
                value={settings.metodoProyeccionManana}
                onChange={(e) =>
                  onUpdateSettings({
                    metodoProyeccionManana: e.target.value as MetodoProyeccionManana,
                  })
                }
                className={`mt-1 ${FARM_UI.input} !text-sm disabled:opacity-60`}
              >
                <option value="guia">Guía genética + mezcla últimos 7 días</option>
                <option value="promedio_7_dias">Promedio últimos 7 días</option>
              </select>
            </div>

            <div>
              <label className={`block text-[13px] font-semibold ${FARM_UI.mutedText}`}>
                Hora recordatorio de Cierre del día
              </label>
              <input
                type="time"
                disabled={!isAdmin}
                value={settings.horaRecordatorioCierre}
                onChange={(e) =>
                  onUpdateSettings({ horaRecordatorioCierre: e.target.value || '16:00' })
                }
                className={`mt-1 ${FARM_UI.input} !text-sm tabular-nums disabled:opacity-60`}
              />
            </div>

            <div>
              <label className={`block text-[13px] font-semibold ${FARM_UI.mutedText}`}>
                Alerta de huevos envejecidos (días en bodega)
              </label>
              <input
                type="number"
                inputMode="numeric"
                min={1}
                max={60}
                disabled={!isAdmin}
                value={settings.diasAlertaVejezHuevo}
                onChange={(e) =>
                  onUpdateSettings({
                    diasAlertaVejezHuevo: Math.max(1, Math.min(60, Number(e.target.value) || 7)),
                  })
                }
                className={`mt-1 ${FARM_UI.input} !text-sm tabular-nums disabled:opacity-60`}
              />
            </div>

            <div>
              <label className={`block text-[13px] font-semibold ${FARM_UI.mutedText}`}>
                Huevos por panal / bandeja
              </label>
              <input
                type="number"
                inputMode="numeric"
                min={6}
                max={60}
                disabled={!isAdmin}
                value={settings.inventarioConfig.huevosPorBandejaNormal || 30}
                onChange={(e) => {
                  const val = Math.max(6, Math.min(60, Math.round(Number(e.target.value) || 30)));
                  onUpdateSettings({
                    inventarioConfig: {
                      ...settings.inventarioConfig,
                      huevosPorBandejaNormal: val,
                    },
                  });
                }}
                className={`mt-1 ${FARM_UI.input} !text-sm tabular-nums disabled:opacity-60`}
              />
            </div>
          </div>
          {!isAdmin && (
            <p className={`mt-2 ${FARM_UI.helperText}`}>
              Solo el Administrador puede modificar estos parámetros de bodega y costeo.
            </p>
          )}
        </div>

        {/* Alertas productivas, caída brusca de postura y cierre de recogidas (solo Admin edita) */}
        {(() => {
          const alCfg: AlertasConfig = {
            ...DEFAULT_ALERTAS_CONFIG,
            ...(settings.alertasConfig ?? {}),
          };
          const updateAl = (patch: Partial<AlertasConfig>) => {
            onUpdateSettings({
              alertasConfig: {
                ...alCfg,
                ...patch,
              },
            });
          };
          return (
            <div className={`p-5 ${FARM_UI.card}`}>
              <h2 className={`text-base ${FARM_UI.headingText}`}>
                Alertas por caída de postura y cierre de recogidas
              </h2>
              <p className={`mt-1 ${FARM_UI.helperText}`}>
                Configura la hora límite para evaluar la postura del día, los umbrales de caída, el
                teléfono del veterinario y los avisos en el navegador.
              </p>

              <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <div>
                  <label className={`block text-[13px] font-semibold ${FARM_UI.mutedText}`}>
                    Hora cierre de recogidas
                  </label>
                  <input
                    type="time"
                    disabled={!isAdmin}
                    value={alCfg.horaCierreRecogidas}
                    onChange={(e) =>
                      updateAl({ horaCierreRecogidas: e.target.value || '17:00' })
                    }
                    className={`mt-1 ${FARM_UI.input} !text-sm tabular-nums disabled:opacity-60`}
                  />
                </div>

                <div>
                  <label className={`block text-[13px] font-semibold ${FARM_UI.mutedText}`}>
                    Caída amarilla (pts)
                  </label>
                  <input
                    type="number"
                    step="0.5"
                    min={0.5}
                    max={30}
                    disabled={!isAdmin}
                    value={alCfg.caidaAmarilloPts}
                    onChange={(e) =>
                      updateAl({ caidaAmarilloPts: Math.max(0.5, Number(e.target.value) || 2) })
                    }
                    className={`mt-1 ${FARM_UI.input} !text-sm tabular-nums disabled:opacity-60`}
                  />
                </div>

                <div>
                  <label className={`block text-[13px] font-semibold ${FARM_UI.mutedText}`}>
                    Caída roja (pts)
                  </label>
                  <input
                    type="number"
                    step="0.5"
                    min={1}
                    max={50}
                    disabled={!isAdmin}
                    value={alCfg.caidaRojoPts}
                    onChange={(e) =>
                      updateAl({ caidaRojoPts: Math.max(1, Number(e.target.value) || 4) })
                    }
                    className={`mt-1 ${FARM_UI.input} !text-sm tabular-nums disabled:opacity-60`}
                  />
                </div>

                <div>
                  <label className={`block text-[13px] font-semibold ${FARM_UI.mutedText}`}>
                    Bajo guía amarilla (pts)
                  </label>
                  <input
                    type="number"
                    step="0.5"
                    min={1}
                    max={40}
                    disabled={!isAdmin}
                    value={alCfg.bajoGuiaAmarilloPts}
                    onChange={(e) =>
                      updateAl({
                        bajoGuiaAmarilloPts: Math.max(1, Number(e.target.value) || 5),
                      })
                    }
                    className={`mt-1 ${FARM_UI.input} !text-sm tabular-nums disabled:opacity-60`}
                  />
                </div>
              </div>

              <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className={`${FARM_UI.cardSoft} p-3`}>
                  <label className="flex min-h-[44px] cursor-pointer items-center justify-between gap-2 text-[13px] font-bold text-[#2B1D10] dark:text-[#FFF8EC]">
                    <span>Alerta por caída en consumo de alimento</span>
                    <input
                      type="checkbox"
                      disabled={!isAdmin}
                      checked={alCfg.alertaConsumoActiva}
                      onChange={(e) => updateAl({ alertaConsumoActiva: e.target.checked })}
                      className="h-4 w-4 accent-[#1F4A2A]"
                    />
                  </label>
                  <div className="mt-2 flex items-center gap-2 text-[13px]">
                    <span className={FARM_UI.mutedText}>Umbral caída (%):</span>
                    <input
                      type="number"
                      min={3}
                      max={60}
                      disabled={!isAdmin || !alCfg.alertaConsumoActiva}
                      value={alCfg.alertaConsumoCaidaPct}
                      onChange={(e) =>
                        updateAl({
                          alertaConsumoCaidaPct: Math.max(3, Number(e.target.value) || 10),
                        })
                      }
                      className={`${FARM_UI.input} !min-h-[44px] !w-24 !py-1 !text-sm tabular-nums`}
                    />
                  </div>
                </div>

                <div className={`${FARM_UI.cardSoft} p-3`}>
                  <label className="flex min-h-[44px] cursor-pointer items-center justify-between gap-2 text-[13px] font-bold text-[#2B1D10] dark:text-[#FFF8EC]">
                    <span>Alerta por mortalidad diaria alta</span>
                    <input
                      type="checkbox"
                      disabled={!isAdmin}
                      checked={alCfg.alertaMortalidadActiva}
                      onChange={(e) => updateAl({ alertaMortalidadActiva: e.target.checked })}
                      className="h-4 w-4 accent-[#1F4A2A]"
                    />
                  </label>
                  <div className="mt-2 flex items-center gap-2 text-[13px]">
                    <span className={FARM_UI.mutedText}>Veces lo esperado (×):</span>
                    <input
                      type="number"
                      step="0.5"
                      min={1.5}
                      max={10}
                      disabled={!isAdmin || !alCfg.alertaMortalidadActiva}
                      value={alCfg.alertaMortalidadFactor}
                      onChange={(e) =>
                        updateAl({
                          alertaMortalidadFactor: Math.max(1.5, Number(e.target.value) || 2),
                        })
                      }
                      className={`${FARM_UI.input} !min-h-[44px] !w-24 !py-1 !text-sm tabular-nums`}
                    />
                  </div>
                </div>
              </div>

              <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className={`block text-[13px] font-semibold ${FARM_UI.mutedText}`}>
                    Teléfono del veterinario (para botón Llamar en alertas)
                  </label>
                  <input
                    type="tel"
                    disabled={!isAdmin}
                    value={alCfg.telefonoVeterinario}
                    onChange={(e) => updateAl({ telefonoVeterinario: e.target.value })}
                    placeholder="Ej. 310 555 1234"
                    className={`mt-1 ${FARM_UI.input} !text-sm tabular-nums disabled:opacity-60`}
                  />
                </div>

                <div className="flex flex-col justify-end">
                  <div className={`${FARM_UI.cardSoft} flex flex-wrap items-center justify-between gap-2 px-3.5 py-2`}>
                    <label className="flex min-h-[44px] cursor-pointer items-center gap-2 text-[13px] font-bold text-[#2B1D10] dark:text-[#FFF8EC]">
                      <input
                        type="checkbox"
                        checked={alCfg.notificacionesNavegadorActivas}
                        onChange={async (e) => {
                          const on = e.target.checked;
                          updateAl({ notificacionesNavegadorActivas: on });
                          if (on && typeof Notification !== 'undefined' && Notification.permission === 'default') {
                            try {
                              await Notification.requestPermission();
                            } catch {
                              // Ignorar si navegador bloquea
                            }
                          }
                        }}
                        className="h-4 w-4 accent-[#1F4A2A]"
                      />
                      Avisos del navegador cuando la app está abierta
                    </label>
                  </div>
                </div>
              </div>

              <p className={`mt-3 rounded-2xl border border-[#E8D9B8] bg-[#FFFDF7] px-3.5 py-2.5 text-[13px] leading-relaxed ${FARM_UI.mutedText} dark:border-[#4A3625] dark:bg-[#1A120B]`}>
                Nota sin conexión: Ecohuevos guarda los cambios en tu teléfono cuando no hay señal y los sincroniza automáticamente con Firebase al recuperar internet. Recomendamos sincronizar con frecuencia para recibir avisos al día.
              </p>
              {!isAdmin && (
                <p className={`mt-2 text-[13px] ${FARM_UI.mutedText}`}>
                  Solo el Administrador puede cambiar los umbrales y la hora límite de cierre.
                </p>
              )}
            </div>
          );
        })()}

        {/* Facturación y comprobantes PNG (solo Admin) */}
        {isAdmin && (() => {
          const factCfg: FacturacionConfig = {
            ...DEFAULT_FACTURACION_CONFIG,
            ...(settings.facturacionConfig ?? {}),
          };
          const updateFact = (patch: Partial<FacturacionConfig>) => {
            onUpdateSettings({
              facturacionConfig: {
                ...factCfg,
                ...patch,
              },
            });
          };
          const ejemploCodigo = formatConsecutiveCode(
            factCfg.numeroInicial,
            factCfg,
            deviceSerieLetra
          );
          const esSeriePrincipal =
            factCfg.adminDispositivoId === settings.dispositivoId || !deviceSerieLetra;

          return (
            <div className={`p-5 ${FARM_UI.card}`}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <FileText className="h-5 w-5 text-[#1F4A2A] dark:text-[#7CD481]" strokeWidth={2} />
                  <h2 className={`text-base ${FARM_UI.headingText}`}>
                    Facturación consecutiva y comprobantes PNG
                  </h2>
                </div>
                <span className="rounded-full border border-[#E8D9B8] bg-[#FFFDF7] px-3 py-1 text-[13px] font-extrabold text-[#2B1D10] tabular-nums dark:border-[#4A3625] dark:bg-[#1A120B] dark:text-[#F5B536]">
                  Ejemplo: {ejemploCodigo}
                </span>
              </div>
              <p className={`mt-1 text-[13px] ${FARM_UI.mutedText}`}>
                Personaliza el consecutivo, los datos de la granja y el pie de página de los comprobantes compartibles.
              </p>

              <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div>
                  <label className={`block text-[13px] font-semibold ${FARM_UI.mutedText}`}>
                    Prefijo opcional (ej. F-)
                  </label>
                  <input
                    type="text"
                    maxLength={8}
                    value={factCfg.prefijo}
                    onChange={(e) => updateFact({ prefijo: e.target.value })}
                    placeholder="Sin prefijo (ej. F-)"
                    className={`mt-1 ${FARM_UI.input} !text-sm`}
                  />
                </div>

                <div>
                  <label className={`block text-[13px] font-semibold ${FARM_UI.mutedText}`}>
                    Número inicial
                  </label>
                  <input
                    type="number"
                    inputMode="numeric"
                    min={1}
                    value={numInicialDraft}
                    onChange={(e) => {
                      const raw = e.target.value;
                      setNumInicialDraft(raw);
                      const num = Math.round(Number(raw) || 0);
                      const check = canUpdateNumeroInicialFacturacion(
                        num,
                        ventasHuevo,
                        factCfg
                      );
                      if (!check.ok) {
                        setNumInicialError(check.error ?? 'Número inválido');
                      } else {
                        setNumInicialError(null);
                        updateFact({ numeroInicial: num });
                      }
                    }}
                    className={`mt-1 ${FARM_UI.input} !text-sm tabular-nums`}
                  />
                  {numInicialError && (
                    <p className="mt-1 text-[13px] font-bold text-[#B3261E] dark:text-[#F27C74]">
                      {numInicialError}
                    </p>
                  )}
                </div>

                <div>
                  <label className={`block text-[13px] font-semibold ${FARM_UI.mutedText}`}>
                    Dígitos mínimos
                  </label>
                  <select
                    value={factCfg.digitosMinimos}
                    onChange={(e) =>
                      updateFact({ digitosMinimos: Math.max(1, Number(e.target.value) || 2) })
                    }
                    className={`mt-1 ${FARM_UI.input} !text-sm tabular-nums`}
                  >
                    <option value={2}>2 dígitos (01, 02...)</option>
                    <option value={3}>3 dígitos (001, 002...)</option>
                    <option value={4}>4 dígitos (0001, 0002...)</option>
                  </select>
                </div>

                <div>
                  <label className={`block text-[13px] font-semibold ${FARM_UI.mutedText}`}>
                    NIT o Cédula de la granja (opcional)
                  </label>
                  <input
                    type="text"
                    value={factCfg.nitCedula}
                    onChange={(e) => updateFact({ nitCedula: e.target.value })}
                    placeholder="Ej. NIT 900.123.456-1"
                    className={`mt-1 ${FARM_UI.input} !text-sm`}
                  />
                </div>

                <div>
                  <label className={`block text-[13px] font-semibold ${FARM_UI.mutedText}`}>
                    Teléfono en comprobante (opcional)
                  </label>
                  <input
                    type="tel"
                    inputMode="tel"
                    value={factCfg.telefonoGranja}
                    onChange={(e) => updateFact({ telefonoGranja: e.target.value })}
                    placeholder="Ej. 310 555 0199"
                    className={`mt-1 ${FARM_UI.input} !text-sm`}
                  />
                </div>

                <div className="sm:col-span-3">
                  <label className={`block text-[13px] font-semibold ${FARM_UI.mutedText}`}>
                    Pie de página del comprobante
                  </label>
                  <input
                    type="text"
                    value={factCfg.piePagina}
                    onChange={(e) => updateFact({ piePagina: e.target.value })}
                    placeholder="Comprobante interno de venta. No es factura electrónica."
                    className={`mt-1 ${FARM_UI.input} !text-sm`}
                  />
                </div>
              </div>

              <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#E8D9B8] bg-[#FFFDF7] px-3.5 py-2.5 text-[13px] dark:border-[#4A3625] dark:bg-[#1A120B]">
                <div>
                  <p className="font-bold text-[#2B1D10] dark:text-[#FFF8EC]">
                    Serie de este teléfono:{' '}
                    <span className="tabular-nums">
                      {esSeriePrincipal ? 'Principal (sin letra)' : `Serie ${deviceSerieLetra}-`}
                    </span>
                  </p>
                  <p className={FARM_UI.mutedText}>
                    Con internet se asigna consecutivo único en la nube. Si activas facturar sin internet, se usan series A-, B- por teléfono.
                  </p>
                </div>
                {!esSeriePrincipal && (
                  <button
                    type="button"
                    onClick={() => updateFact({ adminDispositivoId: settings.dispositivoId })}
                    className={`${FARM_UI.btnSecondary} !min-h-[44px] !px-3.5 text-[13px]`}
                  >
                    Usar este teléfono como serie principal
                  </button>
                )}
              </div>

              <label className="mt-3 flex cursor-pointer items-start gap-2.5 rounded-2xl border border-[#E8D9B8] bg-[#FFFFFF] p-3 text-[13px] dark:border-[#4A3625] dark:bg-[#261B12]">
                <input
                  type="checkbox"
                  checked={Boolean(settings.facturarSinInternet)}
                  onChange={(e) => onUpdateSettings({ facturarSinInternet: e.target.checked })}
                  className="mt-0.5 h-4 w-4 accent-[#1F4A2A]"
                />
                <div>
                  <span className="font-extrabold text-[#2B1D10] dark:text-[#FFF8EC]">
                    Facturar sin internet (usar series por teléfono)
                  </span>
                  <p className={FARM_UI.mutedText}>
                    Si está desactivado, las ventas sin señal quedan como &quot;Pendiente de número&quot; y reciben consecutivo único al volver la conexión.
                  </p>
                </div>
              </label>
            </div>
          );
        })()}

        {/* Uso de la nube (Plan gratuito Spark) */}
        {renderCloudUsageSection()}

        {/* Categorías de Gastos generales (Admin) */}
        {isAdmin && (
          <div className={`p-5 ${FARM_UI.card}`}>
            <div className="flex items-center gap-2">
              <Tag className="h-5 w-5 text-[#1F4A2A] dark:text-[#7CD481]" strokeWidth={2} />
              <h2 className={`text-base ${FARM_UI.headingText}`}>
                Categorías de Gastos generales
              </h2>
            </div>
            <p className={`mt-1 text-[13px] ${FARM_UI.mutedText}`}>
              Renombra categorías, oculta las que no uses, define cuáles puede registrar el Operario y a qué cuenta contable suman automáticamente.
            </p>

            {(() => {
              const categorias: CategoriaGastoConfig[] =
                settings.categoriasGastoConfig && settings.categoriasGastoConfig.length > 0
                  ? settings.categoriasGastoConfig
                  : DEFAULT_CATEGORIAS_GASTO;
              const updateCat = (id: string, patch: Partial<CategoriaGastoConfig>) => {
                onUpdateSettings({
                  categoriasGastoConfig: categorias.map((c) =>
                    c.id === id ? { ...c, ...patch } : c
                  ),
                });
              };
              const addCategoria = (e: React.FormEvent) => {
                e.preventDefault();
                const nombre = newCatNombre.trim();
                if (!nombre) return;
                const slug = `custom-${Date.now().toString(36)}`;
                onUpdateSettings({
                  categoriasGastoConfig: [
                    ...categorias,
                    {
                      id: slug,
                      nombre,
                      colorHex: newCatColor,
                      icono: newCatIcono,
                      rubroEquivalente: newCatRubro,
                      oculta: false,
                      operarioPermitido: newCatOperario,
                    },
                  ],
                });
                setNewCatNombre('');
              };

              return (
                <div className="mt-4 space-y-3">
                  <div className="divide-y divide-[#E8D9B8] rounded-2xl border border-[#E8D9B8] bg-[#FFFDF7] dark:divide-[#4A3625] dark:border-[#4A3625] dark:bg-[#1A120B]">
                    {categorias.map((cat) => (
                      <div
                        key={cat.id}
                        className={`flex flex-wrap items-center justify-between gap-2.5 p-3 ${
                          cat.oculta ? 'opacity-60' : ''
                        }`}
                      >
                        <div className="flex min-w-0 flex-1 items-center gap-2.5">
                          <span
                            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-white"
                            style={{ backgroundColor: cat.colorHex }}
                          >
                            {renderCategoriaGastoIcon(cat.icono, 'h-4 w-4')}
                          </span>
                          <input
                            type="text"
                            value={cat.nombre}
                            onChange={(e) => updateCat(cat.id, { nombre: e.target.value })}
                            className={`${FARM_UI.input} !min-h-[44px] !py-1 text-[13px] font-bold sm:max-w-[160px]`}
                          />
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          <select
                            value={cat.rubroEquivalente}
                            onChange={(e) =>
                              updateCat(cat.id, {
                                rubroEquivalente: e.target.value as RubroProduccionKey,
                              })
                            }
                            className={`${FARM_UI.input} !min-h-[44px] !w-auto !px-2.5 !py-1 text-[13px]`}
                            title="Rubro en costos de producción"
                          >
                            {RUBROS_PRODUCCION_KEYS.map((rk) => (
                              <option key={rk} value={rk}>
                                {RUBROS_PRODUCCION_LABELS[rk]}
                              </option>
                            ))}
                          </select>

                          <label className="inline-flex min-h-[44px] cursor-pointer items-center gap-1.5 rounded-full border border-[#E8D9B8] bg-[#FFFFFF] px-3 text-[13px] font-bold dark:border-[#4A3625] dark:bg-[#261B12]">
                            <input
                              type="checkbox"
                              checked={cat.operarioPermitido}
                              onChange={(e) =>
                                updateCat(cat.id, { operarioPermitido: e.target.checked })
                              }
                              className="h-4 w-4 accent-[#1F4A2A]"
                            />
                            Operario
                          </label>

                          <button
                            type="button"
                            onClick={() => updateCat(cat.id, { oculta: !cat.oculta })}
                            className="inline-flex min-h-[44px] items-center gap-1 rounded-full border border-[#E8D9B8] bg-[#FFFFFF] px-3 text-[13px] font-bold text-[#5E4630] dark:border-[#4A3625] dark:bg-[#261B12] dark:text-[#DFCEB4]"
                          >
                            {cat.oculta ? (
                              <>
                                <EyeOff className="h-4 w-4" strokeWidth={2} />
                                Oculta
                              </>
                            ) : (
                              <>
                                <Eye className="h-4 w-4 text-[#2E7D32] dark:text-[#7CD481]" strokeWidth={2} />
                                Visible
                              </>
                            )}
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>

                  <form
                    onSubmit={addCategoria}
                    className="rounded-2xl border border-dashed border-[#D4C098] bg-[#FFFDF7] p-3.5 dark:border-[#4A3625] dark:bg-[#1A120B]"
                  >
                    <p className="text-[13px] font-extrabold text-[#2B1D10] dark:text-[#FFF8EC]">
                      Agregar nueva categoría
                    </p>
                    <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
                      <input
                        type="text"
                        value={newCatNombre}
                        onChange={(e) => setNewCatNombre(e.target.value)}
                        placeholder="Ej: Electricidad / Empaque"
                        className={`${FARM_UI.input} !min-h-[44px] text-[13px]`}
                      />
                      <select
                        value={newCatRubro}
                        onChange={(e) => setNewCatRubro(e.target.value as RubroProduccionKey)}
                        className={`${FARM_UI.input} !min-h-[44px] text-[13px]`}
                      >
                        {RUBROS_PRODUCCION_KEYS.map((rk) => (
                          <option key={rk} value={rk}>
                            Cuenta: {RUBROS_PRODUCCION_LABELS[rk]}
                          </option>
                        ))}
                      </select>
                      <div className="flex items-center gap-2">
                        <select
                          value={newCatIcono}
                          onChange={(e) => setNewCatIcono(e.target.value)}
                          className={`${FARM_UI.input} !min-h-[44px] flex-1 text-[13px]`}
                        >
                          <option value="tag">Etiqueta</option>
                          <option value="truck">Camión / Transporte</option>
                          <option value="droplets">Agua / Servicios</option>
                          <option value="pill">Medicina</option>
                          <option value="users">Trabajador</option>
                          <option value="stethoscope">Veterinario</option>
                          <option value="wheat">Alimento / Grano</option>
                        </select>
                        <input
                          type="color"
                          value={newCatColor}
                          onChange={(e) => setNewCatColor(e.target.value)}
                          className="h-[44px] w-12 cursor-pointer rounded-xl border border-[#E8D9B8] bg-white p-1 dark:border-[#4A3625]"
                          title="Color de la categoría"
                        />
                      </div>
                      <div className="flex items-center justify-between gap-2">
                        <label className="inline-flex cursor-pointer items-center gap-1.5 text-[13px] font-bold">
                          <input
                            type="checkbox"
                            checked={newCatOperario}
                            onChange={(e) => setNewCatOperario(e.target.checked)}
                            className="h-4 w-4 accent-[#1F4A2A]"
                          />
                          Operario
                        </label>
                        <button
                          type="submit"
                          disabled={!newCatNombre.trim()}
                          className={`${FARM_UI.btnPrimary} !min-h-[44px] !px-4 text-[13px]`}
                        >
                          <Plus className="h-4 w-4" strokeWidth={2} />
                          Agregar
                        </button>
                      </div>
                    </div>
                  </form>
                </div>
              );
            })()}
          </div>
        )}

        {/* Almacenamiento y respaldo semanal */}
        {renderBackupSection()}

        {/* Herramientas avanzadas (solo Administrador) */}
        {isAdmin && (
          <div className={`p-5 ${FARM_UI.card}`}>
            <h2 className={`text-base ${FARM_UI.headingText}`}>Herramientas avanzadas</h2>
            <div className={`${FARM_UI.alertWarning} mt-2 flex items-start gap-2.5 p-3 text-[13px]`}>
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" strokeWidth={2} />
              <p className="font-bold">
                Los datos de ejemplo se mezclan con los reales. Úsalo solo para probar
              </p>
            </div>
            <div className="mt-4 flex flex-wrap items-center gap-3">
              {onLoadExample && (
                <button
                  type="button"
                  onClick={() => onLoadExample()}
                  className={FARM_UI.btnSecondary}
                >
                  Cargar datos de ejemplo
                </button>
              )}
              {onDeleteExampleData && (
                <button
                  type="button"
                  disabled={exampleDataCount === 0 || deletingExample}
                  onClick={() => setConfirmDeleteExample(true)}
                  className={`${FARM_UI.btnDanger} disabled:cursor-not-allowed disabled:opacity-45`}
                >
                  <Trash2 className="h-4 w-4" strokeWidth={2} />
                  Borrar todos los datos de ejemplo ({formatInteger(exampleDataCount)})
                </button>
              )}
            </div>
          </div>
        )}

        {/* Datos y limpieza + Revisar lotes y datos antiguos (solo Administrador) */}
        {isAdmin && datosLimpiezaProps && <DatosLimpiezaPanel {...datosLimpiezaProps} />}

        <ConfirmModal
          open={confirmDeleteExample}
          title="Borrar todos los datos de ejemplo"
          description={`Se eliminarán definitivamente ${formatInteger(
            exampleDataCount
          )} registros marcados como ejemplo (en este teléfono y en la nube). Tus datos reales quedarán intactos.`}
          confirmLabel={deletingExample ? 'Borrando...' : 'Sí, borrar datos de ejemplo'}
          tone="danger"
          onConfirm={async () => {
            if (!onDeleteExampleData) {
              setConfirmDeleteExample(false);
              return;
            }
            setDeletingExample(true);
            try {
              await onDeleteExampleData();
            } finally {
              setDeletingExample(false);
              setConfirmDeleteExample(false);
            }
          }}
          onCancel={() => {
            if (!deletingExample) setConfirmDeleteExample(false);
          }}
        />
      </div>
    );
  }

  const quotaPreview = evaluateCloudQuotaStatus(
    cloudUsageStats ?? {
      readsToday: 0,
      writesToday: 0,
      quotaExceededFlag: false,
    }
  );

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h1 className={`text-xl sm:text-2xl ${FARM_UI.headingText}`}>Más herramientas</h1>
          <p className={`text-sm ${FARM_UI.mutedText}`}>
            Cuenta, personas, ajustes, respaldos y operación de la granja
          </p>
        </div>
        <HelpButton
          title="Menú Más"
          body={
            isAdmin
              ? 'Aquí administras tu cuenta de Google, las personas autorizadas, los ajustes, el respaldo en JSON o Excel, el uso de la nube y las herramientas de tu granja.'
              : 'Aquí administras tu cuenta de Google, los ajustes de pantalla, el respaldo JSON, el estado de sincronización y las herramientas operativas de la granja.'
          }
        />
      </div>

      {/* Tarjeta permanente de Mi cuenta y acciones de sesión */}
      <div className={`p-4 sm:p-5 ${FARM_UI.card}`}>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex min-w-0 items-center gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-[#E8D9B8] bg-[#FFFDF7] dark:border-[#4A3625] dark:bg-[#1A120B]">
              <Mail className="h-5 w-5 text-[#1F4A2A] dark:text-[#7CD481]" strokeWidth={2} />
            </div>
            <div className="min-w-0 flex-1">
              <p className={`text-[13px] font-bold uppercase tracking-wide ${FARM_UI.mutedText}`}>
                Mi cuenta
              </p>
              <p className="truncate font-display text-base font-extrabold text-[#2B1D10] dark:text-[#FFF8EC]">
                {activeUser.nombre}
              </p>
              <p className={`break-all text-[13px] ${FARM_UI.mutedText}`}>
                {authEmail || 'Sesión local en caché'}
              </p>
            </div>
          </div>
          <span
            className={`self-start rounded-full px-3 py-1 text-[13px] font-extrabold sm:self-center ${
              isAdmin
                ? 'bg-[#EAF5EB] text-[#1F4A2A] dark:bg-[#1B341E] dark:text-[#A8E6AC]'
                : 'bg-[#FFF1D6] text-[#8A5300] dark:bg-[#3D290D] dark:text-[#FFD27D]'
            }`}
          >
            {activeUser.rol}
          </span>
        </div>

        <div className="mt-3.5 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          {onSwitchGoogleAccount && (
            <button
              type="button"
              onClick={() => void onSwitchGoogleAccount()}
              className={`${FARM_UI.btnSecondary} !min-h-[48px] w-full text-sm`}
            >
              <UserCheck className="h-4 w-4 text-[#1F4A2A] dark:text-[#7CD481]" strokeWidth={2} />
              Cambiar de cuenta
            </button>
          )}
          {onSignOutGoogle && (
            <button
              type="button"
              onClick={() => void onSignOutGoogle()}
              className={`${FARM_UI.btnSecondary} !min-h-[48px] w-full text-sm`}
            >
              <LogOut className="h-4 w-4 text-[#B3261E] dark:text-[#F27C74]" strokeWidth={2} />
              Cerrar sesión
            </button>
          )}
        </div>
      </div>

      {/* Accesos rápidos siempre visibles */}
      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
        <button
          type="button"
          onClick={() => onChangeSubVista('usuarios')}
          className={`flex min-h-[64px] w-full items-center justify-between gap-3 px-4 py-3 text-left transition-colors hover:bg-[#FFF8EC] dark:hover:bg-[#312317] ${FARM_UI.card}`}
        >
          <div className="flex min-w-0 items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl border border-[#E8D9B8] bg-[#FFFDF7] dark:border-[#4A3625] dark:bg-[#1A120B]">
              <Users className="h-5 w-5 text-[#5E4630] dark:text-[#F2A81D]" strokeWidth={2} />
            </div>
            <div className="min-w-0">
              <p className="font-display text-base font-bold text-[#2B1D10] dark:text-[#FFF8EC]">
                Personas
              </p>
              <p className={`truncate text-[13px] ${FARM_UI.mutedText}`}>
                {isAdmin ? 'Agregar correos, roles y acceso' : 'Ver sesión y acceso'}
              </p>
            </div>
          </div>
          <ChevronRight className={`h-5 w-5 shrink-0 ${FARM_UI.mutedText}`} strokeWidth={2} />
        </button>

        <button
          type="button"
          onClick={() => onChangeSubVista('ajustes')}
          className={`flex min-h-[64px] w-full items-center justify-between gap-3 px-4 py-3 text-left transition-colors hover:bg-[#FFF8EC] dark:hover:bg-[#312317] ${FARM_UI.card}`}
        >
          <div className="flex min-w-0 items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl border border-[#E8D9B8] bg-[#FFFDF7] dark:border-[#4A3625] dark:bg-[#1A120B]">
              <Settings className="h-5 w-5 text-[#5E4630] dark:text-[#F2A81D]" strokeWidth={2} />
            </div>
            <div className="min-w-0">
              <p className="font-display text-base font-bold text-[#2B1D10] dark:text-[#FFF8EC]">
                Ajustes
              </p>
              <p className={`truncate text-[13px] ${FARM_UI.mutedText}`}>
                {isAdmin ? 'Tema, letra, alertas y facturación' : 'Tema, letra, alertas y bodega'}
              </p>
            </div>
          </div>
          <ChevronRight className={`h-5 w-5 shrink-0 ${FARM_UI.mutedText}`} strokeWidth={2} />
        </button>

        {isAdmin && (
          <button
            type="button"
            onClick={onOpenExcelModal}
            className={`flex min-h-[64px] w-full items-center justify-between gap-3 px-4 py-3 text-left transition-colors hover:bg-[#FFF8EC] dark:hover:bg-[#312317] ${FARM_UI.card}`}
          >
            <div className="flex min-w-0 items-center gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl border border-[#E8D9B8] bg-[#FFFDF7] dark:border-[#4A3625] dark:bg-[#1A120B]">
                <FileSpreadsheet className="h-5 w-5 text-[#1F4A2A] dark:text-[#7CD481]" strokeWidth={2} />
              </div>
              <div className="min-w-0">
                <p className="font-display text-base font-bold text-[#2B1D10] dark:text-[#FFF8EC]">
                  Descargar Excel
                </p>
                <p className={`truncate text-[13px] ${FARM_UI.mutedText}`}>
                  Libro .xlsx con fórmulas y hojas
                </p>
              </div>
            </div>
            <ChevronRight className={`h-5 w-5 shrink-0 ${FARM_UI.mutedText}`} strokeWidth={2} />
          </button>
        )}

        <button
          type="button"
          onClick={() => onChangeSubVista('respaldo')}
          className={`flex min-h-[64px] w-full items-center justify-between gap-3 px-4 py-3 text-left transition-colors hover:bg-[#FFF8EC] dark:hover:bg-[#312317] ${FARM_UI.card}`}
        >
          <div className="flex min-w-0 items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl border border-[#E8D9B8] bg-[#FFFDF7] dark:border-[#4A3625] dark:bg-[#1A120B]">
              {isAdmin ? (
                <Download className="h-5 w-5 text-[#1F4A2A] dark:text-[#7CD481]" strokeWidth={2} />
              ) : (
                <HelpCircle className="h-5 w-5 text-[#1F4A2A] dark:text-[#7CD481]" strokeWidth={2} />
              )}
            </div>
            <div className="min-w-0">
              <p className="font-display text-base font-bold text-[#2B1D10] dark:text-[#FFF8EC]">
                {isAdmin ? 'Respaldo' : 'Instalar app y tutorial'}
              </p>
              <p className={`truncate text-[13px] ${FARM_UI.mutedText}`}>
                {isAdmin
                  ? backupDue
                    ? 'Hace 7 días que no descargas un respaldo'
                    : 'Copia JSON e instalación'
                  : 'Acceso directo y guía rápida'}
              </p>
            </div>
          </div>
          <ChevronRight className={`h-5 w-5 shrink-0 ${FARM_UI.mutedText}`} strokeWidth={2} />
        </button>

        <button
          type="button"
          onClick={() => onChangeSubVista('estado_sincronizacion')}
          className={`flex min-h-[64px] w-full items-center justify-between gap-3 px-4 py-3 text-left transition-colors hover:bg-[#FFF8EC] dark:hover:bg-[#312317] ${FARM_UI.card}`}
        >
          <div className="flex min-w-0 items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl border border-[#E8D9B8] bg-[#FFFDF7] dark:border-[#4A3625] dark:bg-[#1A120B]">
              <Activity className="h-5 w-5 text-[#0B5D73] dark:text-[#66C7E0]" strokeWidth={2} />
            </div>
            <div className="min-w-0">
              <p className="font-display text-base font-bold text-[#2B1D10] dark:text-[#FFF8EC]">
                Estado de sincronización
              </p>
              <p className={`truncate text-[13px] ${FARM_UI.mutedText}`}>
                {cloudSyncState?.status === 'offline_pending'
                  ? 'Sin conexión · Diagnóstico y descarga'
                  : 'Conectado · Lotes, errores y descarga'}
              </p>
            </div>
          </div>
          <ChevronRight className={`h-5 w-5 shrink-0 ${FARM_UI.mutedText}`} strokeWidth={2} />
        </button>

        <button
          type="button"
          onClick={() => onChangeSubVista('nube')}
          className={`flex min-h-[64px] w-full items-center justify-between gap-3 px-4 py-3 text-left transition-colors hover:bg-[#FFF8EC] dark:hover:bg-[#312317] ${FARM_UI.card}`}
        >
          <div className="flex min-w-0 items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl border border-[#E8D9B8] bg-[#FFFDF7] dark:border-[#4A3625] dark:bg-[#1A120B]">
              <Cloud className="h-5 w-5 text-[#1F4A2A] dark:text-[#7CD481]" strokeWidth={2} />
            </div>
            <div className="min-w-0">
              <p className="font-display text-base font-bold text-[#2B1D10] dark:text-[#FFF8EC]">
                Uso de la nube
              </p>
              <p className={`truncate text-[13px] ${FARM_UI.mutedText}`}>
                Plan gratis Spark · Lecturas {quotaPreview.readsPct}% · Escrituras {quotaPreview.writesPct}%
              </p>
            </div>
          </div>
          <ChevronRight className={`h-5 w-5 shrink-0 ${FARM_UI.mutedText}`} strokeWidth={2} />
        </button>
      </div>

      {/* Herramientas de operación de la granja */}
      <div className={`divide-y divide-[#E8D9B8] overflow-hidden dark:divide-[#4A3625] ${FARM_UI.card}`}>
        {operationItems.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => (item.action ? item.action() : onChangeSubVista(item.id))}
            className="flex min-h-[68px] w-full items-center justify-between gap-3 px-4 py-3 text-left transition-colors hover:bg-[#FFF8EC] dark:hover:bg-[#312317]"
          >
            <div className="flex min-w-0 items-center gap-3.5">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-[#E8D9B8] bg-[#FFFDF7] dark:border-[#4A3625] dark:bg-[#1A120B]">
                {item.icon}
              </div>
              <div className="min-w-0">
                <p className="font-display text-base font-bold text-[#2B1D10] dark:text-[#FFF8EC]">
                  {item.title}
                </p>
                <p className={`text-[13px] ${FARM_UI.mutedText}`}>{item.subtitle}</p>
              </div>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              {item.badge && (
                <span
                  className={`rounded-full px-2.5 py-1 text-[13px] font-bold ${
                    item.badgeTone === 'red'
                      ? 'bg-[#FDECEB] text-[#B3261E] dark:bg-[#4A1D19] dark:text-[#FFDAD6]'
                      : item.badgeTone === 'green'
                      ? 'bg-[#EAF5EB] text-[#1F4A2A] dark:bg-[#1B341E] dark:text-[#A8E6AC]'
                      : 'bg-[#FFF1D6] text-[#8A5300] dark:bg-[#3D290D] dark:text-[#FFD27D]'
                  }`}
                >
                  {item.badge}
                </span>
              )}
              <ChevronRight className={`h-5 w-5 ${FARM_UI.mutedText}`} strokeWidth={2} />
            </div>
          </button>
        ))}
      </div>

      {/* Acerca de Ecohuevos */}
      <div className={`flex items-center gap-3.5 p-4 ${FARM_UI.cardSoft}`}>
        <div className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-2xl border border-[#E8D9B8] bg-white p-1 dark:border-[#4A3625]">
          <img
            src="/logo_ecohuevos_sin_fondo.png"
            alt="Ecohuevos"
            className="h-full w-full object-contain"
          />
        </div>
        <div className="min-w-0">
          <div className="flex items-center gap-1.5">
            <Info className="h-4 w-4 text-[#1F4A2A] dark:text-[#7CD481]" strokeWidth={2} />
            <p className="font-display text-sm font-extrabold text-[#2B1D10] dark:text-[#FFF8EC]">
              Acerca de Ecohuevos
            </p>
          </div>
          <p className={`mt-0.5 text-[13px] leading-relaxed ${FARM_UI.mutedText}`}>
            {isAdmin
              ? 'Control productivo, bodega y finanzas avícolas sin conexión, con respaldo local y sincronización en tiempo real en la nube.'
              : 'Control productivo y bodega avícola sin conexión, con respaldo local y sincronización en tiempo real en la nube.'}
          </p>
        </div>
      </div>
    </div>
  );
};
