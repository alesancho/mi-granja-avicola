import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ClipboardList,
  Download,
  FileSpreadsheet,
  History,
  KeyRound,
  RefreshCw,
  ShieldAlert,
  Trash2,
} from 'lucide-react';
import { FARM_UI } from '../../theme/farmTheme';
import {
  AjusteBodegaHuevo,
  AlertaProductiva,
  AppSettings,
  BitacoraBorrado,
  CierreDiaBodega,
  CierreRecogidaLote,
  ClasificacionHuevoDiaria,
  ClienteHuevo,
  CloudDeletionCheckpoint,
  CobroAbono,
  CostoLevanteSemana,
  CostoProduccionSemana,
  DeletionPlan,
  FactoryResetOptions,
  GastoGeneral,
  GastoRecurrente,
  Lote,
  ManejoSanitario,
  MovimientoConcentrado,
  MovimientoInventario,
  OtraSalidaHuevo,
  PedidoHuevo,
  RecogidaHuevo,
  RegistroAlimentoDia,
  RegistroDiarioLevante,
  RegistroDiarioProduccion,
  ResumenSemanaDoc,
  SalidaHuevo,
  UserProfile,
  VentaHuevo,
  VentaSemanal,
} from '../../types/farm';
import {
  buildLotReviewSummaries,
  summarizeDeletionForDay,
  summarizeDeletionForLots,
  summarizeDeletionForRange,
  summarizeFactoryReset,
} from '../../utils/calculations';
import { formatDateCO, formatDateTimeCO, formatInteger, todayISO } from '../../utils/formatters';
import { ConfirmModal } from '../ui/ConfirmModal';

interface DatosLimpiezaPanelProps {
  activeUser: UserProfile;
  settings: AppSettings;
  lotes: Lote[];
  recogidasHuevo: RecogidaHuevo[];
  registrosAlimentoDia: RegistroAlimentoDia[];
  registrosLevante: RegistroDiarioLevante[];
  registrosProduccion: RegistroDiarioProduccion[];
  clasificacionesHuevo: ClasificacionHuevoDiaria[];
  cierresRecogida: CierreRecogidaLote[];
  alertasProductivas: AlertaProductiva[];
  manejosSanitarios: ManejoSanitario[];
  movimientosInventario: MovimientoInventario[];
  costosLevante: CostoLevanteSemana[];
  costosProduccion: CostoProduccionSemana[];
  ventasSemanales: VentaSemanal[];
  resumenesSemana: ResumenSemanaDoc[];
  ventasHuevo: VentaHuevo[];
  cobrosAbono: CobroAbono[];
  clientesHuevo: ClienteHuevo[];
  otrasSalidasHuevo: OtraSalidaHuevo[];
  ajustesBodega: AjusteBodegaHuevo[];
  cierresDia: CierreDiaBodega[];
  pedidosHuevo: PedidoHuevo[];
  salidasHuevo: SalidaHuevo[];
  movimientosConcentrado: MovimientoConcentrado[];
  gastosGenerales: GastoGeneral[];
  gastosRecurrentes: GastoRecurrente[];
  bitacoraBorrados: BitacoraBorrado[];
  deletionCheckpoint: CloudDeletionCheckpoint | null;
  cloudDeleteProgress: { done: number; total: number } | null;
  onExecuteDeletionPlan: (plan: DeletionPlan) => Promise<void>;
  onResumeCloudDeletion: () => Promise<void>;
  onExportJsonBackup: () => Promise<void>;
  onOpenExcelModal: () => void;
  onReauthGoogle: () => Promise<void>;
}

const SCOPE_LABELS: Record<BitacoraBorrado['scope'], string> = {
  registro_unico: 'Registro puntual',
  datos_ejemplo: 'Datos de ejemplo',
  dia_lote: 'Día de un lote',
  rango_lote: 'Rango de fechas',
  lote_completo: 'Lote completo',
  lotes_antiguos: 'Lotes marcados',
  reinicio_cero: 'Reiniciar desde cero',
};

export const DatosLimpiezaPanel: React.FC<DatosLimpiezaPanelProps> = ({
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
  manejosSanitarios,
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
  onExecuteDeletionPlan,
  onResumeCloudDeletion,
  onExportJsonBackup,
  onOpenExcelModal,
  onReauthGoogle,
}) => {
  const isAdmin = activeUser.rol === 'Administrador';
  if (!isAdmin) return null;

  const dataset = useMemo(
    () => ({
      lotes,
      recogidasHuevo,
      registrosAlimentoDia,
      registrosLevante,
      registrosProduccion,
      clasificacionesHuevo,
      cierresRecogida,
      alertasProductivas,
      manejosSanitarios,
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
    }),
    [
      lotes,
      recogidasHuevo,
      registrosAlimentoDia,
      registrosLevante,
      registrosProduccion,
      clasificacionesHuevo,
      cierresRecogida,
      alertasProductivas,
      manejosSanitarios,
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
    ]
  );

  const [busy, setBusy] = useState(false);

  // 1. Revisar lotes y datos antiguos
  const lotSummaries = useMemo(() => buildLotReviewSummaries(dataset), [dataset]);
  const [selectedLotIdsForReview, setSelectedLotIdsForReview] = useState<string[]>([]);
  const [confirmReviewLotsOpen, setConfirmReviewLotsOpen] = useState(false);

  const reviewLotsPlan = useMemo(() => {
    if (selectedLotIdsForReview.length === 0) return null;
    return summarizeDeletionForLots(dataset, selectedLotIdsForReview, activeUser.rol, 'lotes_antiguos');
  }, [dataset, selectedLotIdsForReview, activeUser.rol]);

  // 2. Borrar los datos de un día
  const [dayLoteId, setDayLoteId] = useState<string>(lotes[0]?.id ?? '');
  const [dayFecha, setDayFecha] = useState<string>(todayISO());
  const [confirmDayOpen, setConfirmDayOpen] = useState(false);

  // 3. Borrar rango de fechas de un lote
  const [rangeLoteId, setRangeLoteId] = useState<string>(lotes[0]?.id ?? '');
  const [rangeDesde, setRangeDesde] = useState<string>(todayISO());
  const [rangeHasta, setRangeHasta] = useState<string>(todayISO());
  const [confirmRangeOpen, setConfirmRangeOpen] = useState(false);

  // 4. Borrar un lote completo
  const [fullLoteId, setFullLoteId] = useState<string>(lotes[0]?.id ?? '');
  const [fullLoteModalOpen, setFullLoteModalOpen] = useState(false);
  const [fullLoteTypedName, setFullLoteTypedName] = useState('');

  // 5. Reiniciar desde cero (5 pasos obligatorios)
  const [resetOpts, setResetOpts] = useState<FactoryResetOptions>({
    lotesYDiarios: true,
    ventasYFacturas: false,
    gastos: false,
    bodegas: false,
    clientes: false,
    reiniciarConsecutivos: false,
  });
  const [wizardOpen, setWizardOpen] = useState(false);
  const [wizardStep, setWizardStep] = useState<1 | 2 | 3 | 4 | 5>(1);
  const [backupDownloadedInWizard, setBackupDownloadedInWizard] = useState(false);
  const [skipBackupConfirmed, setSkipBackupConfirmed] = useState(false);
  const [typedBorrar, setTypedBorrar] = useState('');
  const [pinVerified, setPinVerified] = useState(false);
  const [googleVerified, setGoogleVerified] = useState(false);
  const [pinCheckInput, setPinCheckInput] = useState('');
  const [authStepError, setAuthStepError] = useState<string | null>(null);
  const [authStepLoading, setAuthStepLoading] = useState(false);
  const [countdown, setCountdown] = useState(5);

  useEffect(() => {
    if (lotes.length > 0) {
      if (!lotes.some((l) => l.id === dayLoteId)) setDayLoteId(lotes[0].id);
      if (!lotes.some((l) => l.id === rangeLoteId)) setRangeLoteId(lotes[0].id);
      if (!lotes.some((l) => l.id === fullLoteId)) setFullLoteId(lotes[0].id);
    }
    setSelectedLotIdsForReview((prev) => prev.filter((id) => lotes.some((l) => l.id === id)));
  }, [lotes, dayLoteId, rangeLoteId, fullLoteId]);

  useEffect(() => {
    if (!wizardOpen || wizardStep !== 5) return;
    setCountdown(5);
    const interval = setInterval(() => {
      setCountdown((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => clearInterval(interval);
  }, [wizardOpen, wizardStep]);

  const dayPlan = useMemo(
    () =>
      dayLoteId && dayFecha
        ? summarizeDeletionForDay(dataset, dayLoteId, dayFecha, activeUser.rol)
        : null,
    [dataset, dayLoteId, dayFecha, activeUser.rol]
  );

  const rangePlan = useMemo(
    () =>
      rangeLoteId && rangeDesde && rangeHasta && rangeDesde <= rangeHasta
        ? summarizeDeletionForRange(dataset, rangeLoteId, rangeDesde, rangeHasta, activeUser.rol)
        : null,
    [dataset, rangeLoteId, rangeDesde, rangeHasta, activeUser.rol]
  );

  const fullLoteTarget = useMemo(
    () => lotes.find((l) => l.id === fullLoteId) ?? null,
    [lotes, fullLoteId]
  );
  const fullLotePlan = useMemo(
    () =>
      fullLoteTarget
        ? summarizeDeletionForLots(dataset, [fullLoteTarget.id], activeUser.rol, 'lote_completo')
        : null,
    [dataset, fullLoteTarget, activeUser.rol]
  );

  const resetPlan = useMemo(
    () => summarizeFactoryReset(dataset, resetOpts, activeUser.rol),
    [dataset, resetOpts, activeUser.rol]
  );

  const hasPinConfigured = Boolean(settings.pinLockEnabled && (settings.pinLockCode || '').length === 4);

  const openResetWizard = () => {
    setWizardStep(1);
    setBackupDownloadedInWizard(false);
    setSkipBackupConfirmed(false);
    setTypedBorrar('');
    setPinVerified(false);
    setGoogleVerified(false);
    setPinCheckInput('');
    setAuthStepError(null);
    setCountdown(5);
    setWizardOpen(true);
  };

  const runPlan = async (plan: DeletionPlan | null, onDone?: () => void) => {
    if (!plan || busy) return;
    setBusy(true);
    try {
      await onExecuteDeletionPlan(plan);
      onDone?.();
    } finally {
      setBusy(false);
    }
  };

  const sortedBitacora = useMemo(
    () => [...bitacoraBorrados].sort((a, b) => b.creadoEn.localeCompare(a.creadoEn)),
    [bitacoraBorrados]
  );

  return (
    <div className="space-y-4">
      {/* ========================================================================
          PARTE A.3: REVISAR LOTES Y DATOS ANTIGUOS (SOLO ADMIN)
      ======================================================================== */}
      <div className={`p-4 sm:p-5 ${FARM_UI.card}`}>
        <div className="flex items-start gap-2.5">
          <ClipboardList className="mt-0.5 h-5 w-5 shrink-0 text-[#8A5300] dark:text-[#F5B536]" strokeWidth={2} />
          <div>
            <h2 className={`text-base ${FARM_UI.headingText}`}>
              Revisar lotes y datos antiguos
            </h2>
            <p className={`mt-1 leading-relaxed ${FARM_UI.helperText}`}>
              Revisa cuántos registros tiene cada lote antes de decidir si alguno es de prueba o antiguo.
              Nada se borra automáticamente: tú eliges exactamente qué lotes marcar.
            </p>
          </div>
        </div>

        {lotSummaries.length === 0 ? (
          <p className={`mt-3 rounded-[16px] border border-dashed border-[#E8D9B8] px-4 py-4 text-center ${FARM_UI.helperText} dark:border-[#4A3625]`}>
            No hay lotes registrados en esta granja.
          </p>
        ) : (
          <div className="mt-3 space-y-2.5">
            {lotSummaries.map((item) => {
              const checked = selectedLotIdsForReview.includes(item.loteId);
              return (
                <label
                  key={item.loteId}
                  className={`flex cursor-pointer items-start gap-3 rounded-[16px] border p-3.5 transition-colors ${
                    checked
                      ? 'border-[#B3261E] bg-[#FDECEB]/80 dark:border-[#F27C74] dark:bg-[#4A1D19]/70'
                      : 'border-[#E8D9B8] bg-[#FFF8EC] dark:border-[#4A3625] dark:bg-[#312317]'
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={(e) => {
                      const on = e.target.checked;
                      setSelectedLotIdsForReview((prev) =>
                        on ? [...prev, item.loteId] : prev.filter((id) => id !== item.loteId)
                      );
                    }}
                    className="mt-1 h-5 w-5 shrink-0 accent-[#B3261E]"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-display text-sm font-extrabold text-[#2B1D10] dark:text-[#FFF8EC]">
                        {item.numeroLote}
                      </span>
                      <span className={FARM_UI.helperText}>
                        Galpón {item.numeroGalpon}
                      </span>
                      {item.esEjemplo && (
                        <span className="rounded-full bg-[#FFF1D6] px-2.5 py-0.5 text-[13px] font-extrabold text-[#8A5300] dark:bg-[#3D290D] dark:text-[#FFD27D]">
                          Ejemplo
                        </span>
                      )}
                    </div>
                    <p className={`mt-1 ${FARM_UI.helperText}`}>
                      Nacimiento: <strong className="text-[#2B1D10] dark:text-[#FFF8EC]">{formatDateCO(item.fechaNacimiento)}</strong> ·{' '}
                      Aves: <strong className="tabular-nums text-[#2B1D10] dark:text-[#FFF8EC]">{formatInteger(item.avesVivasAprox)}</strong> / {formatInteger(item.pollitasRecibidas)}
                    </p>
                    <div className="mt-2 flex flex-wrap gap-1.5 text-[13px] font-semibold text-[#5E4630] dark:text-[#DFCEB4]">
                      <span className="rounded-xl border border-[#E8D9B8] bg-[#FFFFFF] px-2.5 py-0.5 dark:border-[#4A3625] dark:bg-[#261B12]">
                        Recogidas: {formatInteger(item.recogidasCount)}
                      </span>
                      <span className="rounded-xl border border-[#E8D9B8] bg-[#FFFFFF] px-2.5 py-0.5 dark:border-[#4A3625] dark:bg-[#261B12]">
                        Alimento: {formatInteger(item.alimentoCount)}
                      </span>
                      <span className="rounded-xl border border-[#E8D9B8] bg-[#FFFFFF] px-2.5 py-0.5 dark:border-[#4A3625] dark:bg-[#261B12]">
                        Aves: {formatInteger(item.avesCount)}
                      </span>
                      <span className="rounded-xl border border-[#E8D9B8] bg-[#FFFFFF] px-2.5 py-0.5 dark:border-[#4A3625] dark:bg-[#261B12]">
                        Ventas: {formatInteger(item.ventasCount)}
                      </span>
                      <span className="rounded-xl border border-[#E8D9B8] bg-[#FFFFFF] px-2.5 py-0.5 dark:border-[#4A3625] dark:bg-[#261B12]">
                        Gastos: {formatInteger(item.gastosCount)}
                      </span>
                      <span className="rounded-xl border border-[#E8D9B8] bg-[#FFFFFF] px-2.5 py-0.5 dark:border-[#4A3625] dark:bg-[#261B12]">
                        Bodega: {formatInteger(item.movimientosBodegaCount)}
                      </span>
                    </div>
                  </div>
                </label>
              );
            })}

            {reviewLotsPlan && (
              <div className={`p-3.5 text-[13px] ${FARM_UI.alertDanger}`}>
                <p className="font-extrabold">
                  Seleccionados {selectedLotIdsForReview.length} lote(s): {reviewLotsPlan.resumenTexto}
                </p>
                <p className="mt-1">
                  {reviewLotsPlan.impactoFinanciero}
                </p>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => setConfirmReviewLotsOpen(true)}
                  className={`${FARM_UI.btnDanger} mt-3 !min-h-[44px] w-full text-[13px] sm:w-auto sm:px-5`}
                >
                  <Trash2 className="h-4 w-4" strokeWidth={2} />
                  Eliminar lotes marcados ({selectedLotIdsForReview.length})
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      {/* ========================================================================
          PARTE B: ZONA DE PELIGRO — DATOS Y LIMPIEZA (SOLO ADMIN)
      ======================================================================== */}
      <div className="rounded-[20px] border-2 border-[#B3261E] bg-[#FFFFFF] p-4 shadow-sm sm:p-5 dark:border-[#F27C74] dark:bg-[#261B12]">
        <div className="flex items-start gap-2.5">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-[#FDECEB] text-[#B3261E] dark:bg-[#4A1D19] dark:text-[#F27C74]">
            <ShieldAlert className="h-5 w-5" strokeWidth={2} />
          </div>
          <div>
            <h2 className="font-display text-base font-extrabold text-[#B3261E] dark:text-[#F27C74]">
              Datos y limpieza (Zona de peligro)
            </h2>
            <p className={`mt-1 leading-relaxed ${FARM_UI.helperText}`}>
              Solo visible para el Administrador. Borra registros erróneos, un día, un rango de fechas, un lote entero o reinicia módulos completos.
              Al confirmar en esta zona el borrado es <strong>definitivo</strong> en la nube y en todos los teléfonos sincronizados (solo la papelera fila por fila tiene Deshacer por 10 segundos).
            </p>
          </div>
        </div>

        {/* Barra de progreso o reanudación en la nube */}
        {(cloudDeleteProgress || deletionCheckpoint) && (
          <div className={`mt-4 p-3.5 text-[13px] ${FARM_UI.alertWarning}`}>
            {cloudDeleteProgress ? (
              <>
                <p className="font-extrabold text-[#2B1D10] dark:text-[#FFF8EC]">
                  Limpiando nube en lotes... {formatInteger(cloudDeleteProgress.done)} /{' '}
                  {formatInteger(cloudDeleteProgress.total)} documentos
                </p>
                <div className="mt-2 h-2.5 w-full overflow-hidden rounded-full bg-[#E8D9B8] dark:bg-[#4A3625]">
                  <div
                    className="h-full bg-[#B3261E] transition-all"
                    style={{
                      width: `${
                        cloudDeleteProgress.total > 0
                          ? Math.min(100, Math.round((cloudDeleteProgress.done / cloudDeleteProgress.total) * 100))
                          : 100
                      }%`,
                    }}
                  />
                </div>
              </>
            ) : deletionCheckpoint ? (
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="font-extrabold">
                    Borrado en la nube pendiente de terminar ({deletionCheckpoint.remainingPaths.length} documentos restantes)
                  </p>
                  {deletionCheckpoint.pausedReason && (
                    <p className={`mt-0.5 ${FARM_UI.helperText}`}>
                      {deletionCheckpoint.pausedReason}
                    </p>
                  )}
                </div>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void onResumeCloudDeletion()}
                  className={`${FARM_UI.btnDanger} !min-h-[44px] px-4 text-[14px]`}
                >
                  <RefreshCw className="h-4 w-4" strokeWidth={2} />
                  Reanudar limpieza
                </button>
              </div>
            ) : null}
          </div>
        )}

        {/* 2. Borrar los datos de un día */}
        <div className={`mt-4 p-4 ${FARM_UI.cardSoft}`}>
          <h3 className={`text-sm ${FARM_UI.headingText}`}>
            1. Borrar los datos de un día
          </h3>
          <p className={`mt-0.5 ${FARM_UI.helperText}`}>
            Elige lote y fecha para eliminar las recogidas, alimento, aves y alertas de ese día puntual.
          </p>
          <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            <select
              aria-label="Lote para borrar un día"
              value={dayLoteId}
              onChange={(e) => setDayLoteId(e.target.value)}
              className={`${FARM_UI.input} !min-h-[44px] !text-sm font-bold`}
            >
              {lotes.length === 0 ? (
                <option value="">Sin lotes</option>
              ) : (
                lotes.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.numeroLote} · Galpón {l.numeroGalpon}
                  </option>
                ))
              )}
            </select>
            <input
              type="date"
              aria-label="Fecha para borrar datos del día"
              value={dayFecha}
              onChange={(e) => setDayFecha(e.target.value)}
              className={`${FARM_UI.input} !min-h-[44px] !text-sm tabular-nums`}
            />
          </div>
          {dayPlan && (
            <div className={`mt-3 p-3 text-[13px] ${FARM_UI.card}`}>
              <p className="font-bold text-[#2B1D10] dark:text-[#FFF8EC]">
                Resumen previo: {dayPlan.resumenTexto}
              </p>
              <p className={`mt-1 ${FARM_UI.mutedText}`}>{dayPlan.impactoFinanciero}</p>
            </div>
          )}
          <button
            type="button"
            disabled={busy || !dayPlan || dayPlan.totalRegistros === 0}
            onClick={() => setConfirmDayOpen(true)}
            className={`${FARM_UI.btnDanger} mt-3 !min-h-[44px] w-full text-[13px] sm:w-auto sm:px-5 disabled:opacity-45`}
          >
            <Trash2 className="h-4 w-4" strokeWidth={2} />
            Borrar datos de ese día
          </button>
        </div>

        {/* 3. Borrar rango de fechas de un lote */}
        <div className={`mt-3 p-4 ${FARM_UI.cardSoft}`}>
          <h3 className={`text-sm ${FARM_UI.headingText}`}>
            2. Borrar rango de fechas de un lote
          </h3>
          <p className={`mt-0.5 ${FARM_UI.helperText}`}>
            Elimina todos los registros diarios y movimientos de ese lote entre las fechas elegidas.
          </p>
          <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-3">
            <select
              aria-label="Lote para borrar rango"
              value={rangeLoteId}
              onChange={(e) => setRangeLoteId(e.target.value)}
              className={`${FARM_UI.input} !min-h-[44px] !text-sm font-bold`}
            >
              {lotes.length === 0 ? (
                <option value="">Sin lotes</option>
              ) : (
                lotes.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.numeroLote}
                  </option>
                ))
              )}
            </select>
            <input
              type="date"
              aria-label="Fecha desde"
              value={rangeDesde}
              onChange={(e) => setRangeDesde(e.target.value)}
              className={`${FARM_UI.input} !min-h-[44px] !text-sm tabular-nums`}
            />
            <input
              type="date"
              aria-label="Fecha hasta"
              value={rangeHasta}
              onChange={(e) => setRangeHasta(e.target.value)}
              className={`${FARM_UI.input} !min-h-[44px] !text-sm tabular-nums`}
            />
          </div>
          {rangeDesde > rangeHasta && (
            <p className="mt-2 text-[13px] font-bold text-[#B3261E] dark:text-[#F27C74]">
              La fecha inicial debe ser menor o igual a la fecha final.
            </p>
          )}
          {rangePlan && (
            <div className={`mt-3 p-3 text-[13px] ${FARM_UI.card}`}>
              <p className="font-bold text-[#2B1D10] dark:text-[#FFF8EC]">
                Resumen previo: {rangePlan.resumenTexto}
              </p>
              <p className={`mt-1 ${FARM_UI.mutedText}`}>{rangePlan.impactoFinanciero}</p>
            </div>
          )}
          <button
            type="button"
            disabled={busy || !rangePlan || rangePlan.totalRegistros === 0}
            onClick={() => setConfirmRangeOpen(true)}
            className={`${FARM_UI.btnDanger} mt-3 !min-h-[44px] w-full text-[13px] sm:w-auto sm:px-5 disabled:opacity-45`}
          >
            <Trash2 className="h-4 w-4" strokeWidth={2} />
            Borrar rango seleccionado
          </button>
        </div>

        {/* 4. Borrar un lote completo */}
        <div className={`mt-3 p-4 ${FARM_UI.cardSoft}`}>
          <h3 className={`text-sm ${FARM_UI.headingText}`}>
            3. Borrar un lote completo con todos sus datos
          </h3>
          <p className={`mt-0.5 ${FARM_UI.helperText}`}>
            Elimina el lote y todo su historial productivo y de costos. Para confirmar deberás escribir el nombre exacto del lote.
          </p>
          <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            <select
              aria-label="Lote completo a borrar"
              value={fullLoteId}
              onChange={(e) => setFullLoteId(e.target.value)}
              className={`${FARM_UI.input} !min-h-[44px] !text-sm font-bold`}
            >
              {lotes.length === 0 ? (
                <option value="">Sin lotes</option>
              ) : (
                lotes.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.numeroLote} · Galpón {l.numeroGalpon}
                  </option>
                ))
              )}
            </select>
            <button
              type="button"
              disabled={busy || !fullLoteTarget || !fullLotePlan}
              onClick={() => {
                setFullLoteTypedName('');
                setFullLoteModalOpen(true);
              }}
              className={`${FARM_UI.btnDanger} !min-h-[44px] w-full text-[13px] disabled:opacity-45`}
            >
              <Trash2 className="h-4 w-4" strokeWidth={2} />
              Borrar lote completo
            </button>
          </div>
          {fullLotePlan && (
            <p className={`mt-2 ${FARM_UI.helperText}`}>
              Incluye: <strong className="text-[#2B1D10] dark:text-[#FFF8EC]">{fullLotePlan.resumenTexto}</strong>
            </p>
          )}
        </div>

        {/* 5. Reiniciar desde cero */}
        <div className="mt-3 rounded-[16px] border-2 border-[#B3261E]/55 bg-[#FDECEB]/75 p-4 dark:border-[#F27C74]/55 dark:bg-[#4A1D19]/65">
          <h3 className="font-display text-sm font-extrabold text-[#B3261E] dark:text-[#FFDAD6]">
            4. Reiniciar desde cero
          </h3>
          <p className="mt-1 text-[13px] text-[#8E1C16] dark:text-[#FFDAD6]">
            Marca qué módulos deseas dejar en blanco. Con las facturas seleccionadas es la única forma de borrar todas las facturas emitidas.
          </p>

          <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
            {(
              [
                ['lotesYDiarios', 'Lotes y registros diarios'],
                ['ventasYFacturas', 'Ventas, facturas y cobros'],
                ['gastos', 'Gastos generales y recurrentes'],
                ['bodegas', 'Bodega de huevo y de concentrado'],
                ['clientes', 'Clientes'],
              ] as [keyof FactoryResetOptions, string][]
            ).map(([key, label]) => (
              <label
                key={key}
                className="flex min-h-[44px] cursor-pointer items-center gap-2.5 rounded-xl border border-[#E8D9B8] bg-[#FFFFFF] px-3 py-2.5 text-[13px] font-bold text-[#2B1D10] dark:border-[#4A3625] dark:bg-[#261B12] dark:text-[#FFF8EC]"
              >
                <input
                  type="checkbox"
                  checked={Boolean(resetOpts[key])}
                  onChange={(e) => {
                    const checked = e.target.checked;
                    setResetOpts((prev) => ({
                      ...prev,
                      [key]: checked,
                      ...(key === 'ventasYFacturas' && !checked
                        ? { reiniciarConsecutivos: false }
                        : {}),
                    }));
                  }}
                  className="h-4 w-4 shrink-0 accent-[#B3261E]"
                />
                <span>{label}</span>
              </label>
            ))}
          </div>

          {resetOpts.ventasYFacturas && (
            <label className="mt-2.5 flex min-h-[44px] cursor-pointer items-center gap-2.5 rounded-xl border border-[#B3261E]/40 bg-[#FFFFFF] px-3 py-2.5 text-[13px] font-extrabold text-[#B3261E] dark:border-[#F27C74]/40 dark:bg-[#261B12] dark:text-[#FFDAD6]">
              <input
                type="checkbox"
                checked={resetOpts.reiniciarConsecutivos}
                onChange={(e) =>
                  setResetOpts((prev) => ({ ...prev, reiniciarConsecutivos: e.target.checked }))
                }
                className="h-4 w-4 shrink-0 accent-[#B3261E]"
              />
              <span>Reiniciar consecutivos de facturas y recibos a 01</span>
            </label>
          )}

          <div className={`mt-3 p-3 text-[13px] ${FARM_UI.alertSuccess}`}>
            <p className="font-extrabold">Se conservan intactos:</p>
            <p className="mt-0.5">
              Personas y roles, precios vigentes, productos de concentrado, guías genéticas, ajustes de la empresa y logo de Ecohuevos.
            </p>
          </div>

          <div className={`mt-3 p-3 text-[13px] ${FARM_UI.card}`}>
            <p className="font-bold text-[#2B1D10] dark:text-[#FFF8EC]">
              Total a eliminar: {resetPlan.resumenTexto}
            </p>
          </div>

          <button
            type="button"
            disabled={busy || resetPlan.totalRegistros === 0}
            onClick={openResetWizard}
            className={`${FARM_UI.btnDanger} mt-3 !min-h-[48px] w-full text-sm disabled:opacity-45`}
          >
            <AlertTriangle className="h-4 w-4" strokeWidth={2} />
            Iniciar asistente de reinicio ({formatInteger(resetPlan.totalRegistros)} registros)
          </button>
        </div>

        {/* Bitácora de borrados */}
        <div className={`mt-4 p-4 ${FARM_UI.cardSoft}`}>
          <div className="flex items-center gap-2">
            <History className="h-4 w-4 text-[#5E4630] dark:text-[#F5B536]" strokeWidth={2} />
            <h3 className={`text-sm ${FARM_UI.headingText}`}>
              Bitácora de borrados ({sortedBitacora.length})
            </h3>
          </div>
          {sortedBitacora.length === 0 ? (
            <p className={`mt-2 ${FARM_UI.helperText}`}>
              Aún no se han ejecutado borrados administrativos.
            </p>
          ) : (
            <div className="mt-2.5 max-h-56 divide-y divide-[#E8D9B8] overflow-y-auto rounded-xl border border-[#E8D9B8] bg-[#FFFFFF] px-3 dark:divide-[#4A3625] dark:border-[#4A3625] dark:bg-[#261B12]">
              {sortedBitacora.slice(0, 25).map((entry) => (
                <div key={entry.id} className="py-2.5 text-[13px]">
                  <div className="flex flex-wrap items-center justify-between gap-1">
                    <span className="font-extrabold text-[#2B1D10] dark:text-[#FFF8EC]">
                      {SCOPE_LABELS[entry.scope] ?? entry.scope}
                    </span>
                    <span className={`tabular-nums ${FARM_UI.helperText}`}>
                      {formatDateTimeCO(entry.creadoEn)}
                    </span>
                  </div>
                  <p className="mt-0.5 text-[#2B1D10] dark:text-[#FFF8EC]">{entry.resumen}</p>
                  <p className={`mt-0.5 ${FARM_UI.helperText}`}>
                    Por {entry.autor} · {formatInteger(entry.cantidadRegistros)} reg.
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Confirmación lotes marcados (Parte A.3) */}
      <ConfirmModal
        open={confirmReviewLotsOpen}
        title="Eliminar lotes marcados"
        description={
          reviewLotsPlan
            ? `Se borrarán permanentemente ${selectedLotIdsForReview.length} lote(s): ${reviewLotsPlan.resumenTexto}. ${reviewLotsPlan.impactoFinanciero} No se puede deshacer.`
            : ''
        }
        confirmLabel="Sí, eliminar lotes marcados"
        tone="danger"
        onConfirm={() =>
          void runPlan(reviewLotsPlan, () => {
            setConfirmReviewLotsOpen(false);
            setSelectedLotIdsForReview([]);
          })
        }
        onCancel={() => setConfirmReviewLotsOpen(false)}
      />

      {/* Confirmación datos de un día */}
      <ConfirmModal
        open={confirmDayOpen}
        title="Borrar datos del día"
        description={
          dayPlan
            ? `Se eliminarán: ${dayPlan.resumenTexto}. ${dayPlan.impactoFinanciero} Esta acción es definitiva en la nube y todos los teléfonos.`
            : ''
        }
        confirmLabel="Sí, borrar este día"
        tone="danger"
        onConfirm={() =>
          void runPlan(dayPlan, () => {
            setConfirmDayOpen(false);
          })
        }
        onCancel={() => setConfirmDayOpen(false)}
      />

      {/* Confirmación rango de fechas */}
      <ConfirmModal
        open={confirmRangeOpen}
        title="Borrar rango de fechas"
        description={
          rangePlan
            ? `Se eliminarán: ${rangePlan.resumenTexto}. ${rangePlan.impactoFinanciero} Esta acción es definitiva en la nube y todos los teléfonos.`
            : ''
        }
        confirmLabel="Sí, borrar rango"
        tone="danger"
        onConfirm={() =>
          void runPlan(rangePlan, () => {
            setConfirmRangeOpen(false);
          })
        }
        onCancel={() => setConfirmRangeOpen(false)}
      />

      {/* Modal 4: Borrar lote completo escribiendo nombre exacto */}
      {fullLoteModalOpen && fullLoteTarget && fullLotePlan && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#1A120B]/70 p-4 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
        >
          <div className={`${FARM_UI.card} w-full max-w-md p-5 shadow-2xl`}>
            <h3 className="font-display text-lg font-extrabold text-[#B3261E] dark:text-[#F27C74]">
              Borrar lote completo
            </h3>
            <p className="mt-2 text-[13px] leading-relaxed text-[#2B1D10] dark:text-[#FFF8EC]">
              Vas a borrar definitivamente el lote <strong>{fullLoteTarget.numeroLote}</strong> con todos sus datos:{' '}
              <strong>{fullLotePlan.resumenTexto}</strong>.
            </p>
            <p className={`mt-2 leading-relaxed ${FARM_UI.helperText}`}>
              {fullLotePlan.impactoFinanciero}
            </p>
            <label className="mt-4 block text-[13px] font-bold text-[#2B1D10] dark:text-[#FFF8EC]">
              Escribe exactamente &ldquo;{fullLoteTarget.numeroLote}&rdquo; para confirmar:
              <input
                type="text"
                value={fullLoteTypedName}
                onChange={(e) => setFullLoteTypedName(e.target.value)}
                placeholder={fullLoteTarget.numeroLote}
                className={`${FARM_UI.input} mt-1.5 !text-sm font-bold`}
              />
            </label>
            <div className="mt-5 flex flex-col gap-2 sm:flex-row-reverse">
              <button
                type="button"
                disabled={busy || fullLoteTypedName.trim() !== fullLoteTarget.numeroLote.trim()}
                onClick={() =>
                  void runPlan(fullLotePlan, () => {
                    setFullLoteModalOpen(false);
                    setFullLoteTypedName('');
                  })
                }
                className={`${FARM_UI.btnDanger} flex-1 disabled:opacity-45`}
              >
                Borrar lote definitivamente
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => setFullLoteModalOpen(false)}
                className={`${FARM_UI.btnSecondary} flex-1`}
              >
                Cancelar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal 5 pasos: Reiniciar desde cero */}
      {wizardOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#1A120B]/75 p-4 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
        >
          <div className={`${FARM_UI.card} max-h-[92vh] w-full max-w-lg overflow-y-auto p-5 shadow-2xl`}>
            <div className="flex items-center justify-between gap-2 border-b border-[#E8D9B8] pb-3 dark:border-[#4A3625]">
              <div>
                <p className="text-[13px] font-extrabold uppercase tracking-wide text-[#B3261E] dark:text-[#F27C74]">
                  Reiniciar desde cero · Paso {wizardStep} de 5
                </p>
                <h3 className="font-display text-lg font-extrabold text-[#2B1D10] dark:text-[#FFF8EC]">
                  {wizardStep === 1 && 'Resumen de lo que se va a borrar'}
                  {wizardStep === 2 && 'Descargar respaldo antes de borrar'}
                  {wizardStep === 3 && 'Confirmación escrita'}
                  {wizardStep === 4 && 'Verificar identidad de Administrador'}
                  {wizardStep === 5 && 'Confirmación final'}
                </h3>
              </div>
            </div>

            {wizardStep === 1 && (
              <div className="mt-4 space-y-3 text-[13px]">
                <div className={`p-3.5 ${FARM_UI.alertDanger}`}>
                  <p className="font-extrabold">
                    Se eliminarán {formatInteger(resetPlan.totalRegistros)} registros:
                  </p>
                  <p className="mt-1">{resetPlan.resumenTexto}</p>
                  <p className="mt-2">{resetPlan.impactoFinanciero}</p>
                </div>
                <p className={FARM_UI.mutedText}>
                  Los datos marcados desaparecerán de la nube y de todos los teléfonos vinculados al instante.
                </p>
                <div className="flex gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setWizardOpen(false)}
                    className={`${FARM_UI.btnSecondary} flex-1`}
                  >
                    Cancelar
                  </button>
                  <button
                    type="button"
                    onClick={() => setWizardStep(2)}
                    className={`${FARM_UI.btnDanger} flex-1`}
                  >
                    Continuar
                  </button>
                </div>
              </div>
            )}

            {wizardStep === 2 && (
              <div className="mt-4 space-y-3 text-[13px]">
                <p className="text-[#2B1D10] dark:text-[#FFF8EC]">
                  Antes de borrar, descarga una copia de seguridad completa en JSON o Excel por si necesitas consultarla después.
                </p>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <button
                    type="button"
                    onClick={async () => {
                      await onExportJsonBackup();
                      setBackupDownloadedInWizard(true);
                    }}
                    className={`${FARM_UI.btnPrimary} !min-h-[44px] text-[13px]`}
                  >
                    <Download className="h-4 w-4" strokeWidth={2} />
                    Descargar respaldo JSON
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onOpenExcelModal();
                      setBackupDownloadedInWizard(true);
                    }}
                    className={`${FARM_UI.btnSecondary} !min-h-[44px] text-[13px]`}
                  >
                    <FileSpreadsheet className="h-4 w-4" strokeWidth={2} />
                    Descargar Excel (.xlsx)
                  </button>
                </div>
                {backupDownloadedInWizard && (
                  <p className="flex items-center gap-1.5 font-bold text-[#2E7D32] dark:text-[#7CD481]">
                    <CheckCircle2 className="h-4 w-4" strokeWidth={2} />
                    Respaldo descargado. Ya puedes continuar.
                  </p>
                )}
                <label className="flex min-h-[44px] cursor-pointer items-start gap-2 rounded-xl border border-[#E8D9B8] bg-[#FFF8EC] p-3 dark:border-[#4A3625] dark:bg-[#312317]">
                  <input
                    type="checkbox"
                    checked={skipBackupConfirmed}
                    onChange={(e) => setSkipBackupConfirmed(e.target.checked)}
                    className="mt-0.5 h-4 w-4 accent-[#B3261E]"
                  />
                  <span>
                    Entiendo el riesgo de borrar sin respaldo y quiero continuar de todas formas.
                  </span>
                </label>
                <div className="flex gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setWizardStep(1)}
                    className={`${FARM_UI.btnSecondary} flex-1`}
                  >
                    Atrás
                  </button>
                  <button
                    type="button"
                    disabled={!backupDownloadedInWizard && !skipBackupConfirmed}
                    onClick={() => setWizardStep(3)}
                    className={`${FARM_UI.btnDanger} flex-1 disabled:opacity-45`}
                  >
                    Continuar
                  </button>
                </div>
              </div>
            )}

            {wizardStep === 3 && (
              <div className="mt-4 space-y-3 text-[13px]">
                <p className="text-[#2B1D10] dark:text-[#FFF8EC]">
                  Para confirmar que estás seguro, escribe exactamente la palabra{' '}
                  <strong className="text-[#B3261E] dark:text-[#F27C74]">BORRAR</strong> en mayúsculas:
                </p>
                <input
                  type="text"
                  value={typedBorrar}
                  onChange={(e) => setTypedBorrar(e.target.value)}
                  placeholder="BORRAR"
                  className={`${FARM_UI.input} text-center font-extrabold tracking-widest`}
                />
                <div className="flex gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setWizardStep(2)}
                    className={`${FARM_UI.btnSecondary} flex-1`}
                  >
                    Atrás
                  </button>
                  <button
                    type="button"
                    disabled={typedBorrar.trim() !== 'BORRAR'}
                    onClick={() => setWizardStep(4)}
                    className={`${FARM_UI.btnDanger} flex-1 disabled:opacity-45`}
                  >
                    Continuar
                  </button>
                </div>
              </div>
            )}

            {wizardStep === 4 && (
              <div className="mt-4 space-y-3 text-[13px]">
                <p className="text-[#2B1D10] dark:text-[#FFF8EC]">
                  Re-autentícate con tu cuenta de Google o verifica tu PIN de Administrador para autorizar el reinicio.
                </p>
                <button
                  type="button"
                  disabled={authStepLoading || googleVerified}
                  onClick={async () => {
                    setAuthStepLoading(true);
                    setAuthStepError(null);
                    try {
                      await onReauthGoogle();
                      setGoogleVerified(true);
                    } catch (err) {
                      setAuthStepError(
                        err instanceof Error
                          ? err.message
                          : 'No se pudo verificar tu cuenta de Google.'
                      );
                    } finally {
                      setAuthStepLoading(false);
                    }
                  }}
                  className={`${FARM_UI.btnPrimary} !min-h-[46px] w-full text-[13px] disabled:opacity-60`}
                >
                  <KeyRound className="h-4 w-4" strokeWidth={2} />
                  {googleVerified
                    ? 'Cuenta de Google verificada'
                    : authStepLoading
                    ? 'Verificando con Google...'
                    : 'Verificar con mi cuenta de Google'}
                </button>

                {hasPinConfigured && (
                  <div className={`p-3 ${FARM_UI.cardSoft}`}>
                    <label className="block font-bold text-[#2B1D10] dark:text-[#FFF8EC]">
                      O ingresa tu PIN local de 4 dígitos:
                    </label>
                    <div className="mt-2 flex gap-2">
                      <input
                        type="password"
                        inputMode="numeric"
                        maxLength={4}
                        value={pinCheckInput}
                        onChange={(e) => {
                          const v = e.target.value.replace(/\D/g, '').slice(0, 4);
                          setPinCheckInput(v);
                          setAuthStepError(null);
                          if (v.length === 4 && v === settings.pinLockCode) {
                            setPinVerified(true);
                          } else {
                            setPinVerified(false);
                          }
                        }}
                        placeholder="••••"
                        className={`${FARM_UI.input} !min-h-[44px] text-center font-extrabold tracking-[0.4em] tabular-nums`}
                      />
                    </div>
                    {pinCheckInput.length === 4 && !pinVerified && (
                      <p className="mt-1 font-bold text-[#B3261E] dark:text-[#F27C74]">
                        PIN incorrecto.
                      </p>
                    )}
                    {pinVerified && (
                      <p className="mt-1 font-bold text-[#2E7D32] dark:text-[#7CD481]">
                        PIN verificado correctamente.
                      </p>
                    )}
                  </div>
                )}

                {authStepError && (
                  <p className={`p-2.5 font-bold ${FARM_UI.alertDanger}`}>
                    {authStepError}
                  </p>
                )}

                <div className="flex gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setWizardStep(3)}
                    className={`${FARM_UI.btnSecondary} flex-1`}
                  >
                    Atrás
                  </button>
                  <button
                    type="button"
                    disabled={!googleVerified && !pinVerified}
                    onClick={() => setWizardStep(5)}
                    className={`${FARM_UI.btnDanger} flex-1 disabled:opacity-45`}
                  >
                    Continuar
                  </button>
                </div>
              </div>
            )}

            {wizardStep === 5 && (
              <div className="mt-4 space-y-3 text-[13px]">
                <div className={`border-2 p-4 text-center ${FARM_UI.alertDanger}`}>
                  <p className="font-display text-base font-extrabold">
                    Última advertencia
                  </p>
                  <p className="mt-1">
                    Se borrarán <strong>{formatInteger(resetPlan.totalRegistros)}</strong> registros de tu granja y de la nube.
                  </p>
                  {countdown > 0 && (
                    <p className="mt-3 font-display text-lg font-extrabold tabular-nums">
                      Espera {countdown} s para habilitar el botón...
                    </p>
                  )}
                </div>

                <div className="flex gap-2 pt-2">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => setWizardOpen(false)}
                    className={`${FARM_UI.btnSecondary} flex-1`}
                  >
                    Cancelar
                  </button>
                  <button
                    type="button"
                    disabled={busy || countdown > 0}
                    onClick={() =>
                      void runPlan(resetPlan, () => {
                        setWizardOpen(false);
                      })
                    }
                    className={`${FARM_UI.btnDanger} flex-1 disabled:opacity-45`}
                  >
                    {busy
                      ? 'Borrando...'
                      : countdown > 0
                      ? `Confirmar (${countdown}s)`
                      : 'Confirmar reinicio definitivo'}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
