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
          <ClipboardList className="mt-0.5 h-5 w-5 shrink-0 text-[#B87B0C] dark:text-[#F7BC46]" strokeWidth={2.25} />
          <div>
            <h2 className={`text-base ${FARM_UI.headingText}`}>
              Revisar lotes y datos antiguos
            </h2>
            <p className={`mt-1 text-xs leading-relaxed ${FARM_UI.mutedText}`}>
              Revisa cuántos registros tiene cada lote antes de decidir si alguno es de prueba o antiguo.
              Nada se borra automáticamente: tú eliges exactamente qué lotes marcar.
            </p>
          </div>
        </div>

        {lotSummaries.length === 0 ? (
          <p className={`mt-3 rounded-2xl border border-dashed border-[#DCC3A1] px-4 py-4 text-center text-xs ${FARM_UI.mutedText} dark:border-[#5C402D]`}>
            No hay lotes registrados en esta granja.
          </p>
        ) : (
          <div className="mt-3 space-y-2.5">
            {lotSummaries.map((item) => {
              const checked = selectedLotIdsForReview.includes(item.loteId);
              return (
                <label
                  key={item.loteId}
                  className={`flex cursor-pointer items-start gap-3 rounded-2xl border p-3.5 transition-colors ${
                    checked
                      ? 'border-[#C8372D] bg-[#FDECEA]/70 dark:border-[#E66358] dark:bg-[#42201D]/60'
                      : 'border-[#E5D1B3] bg-[#FFF8EC]/70 dark:border-[#5C402D] dark:bg-[#241710]'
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
                    className="mt-1 h-5 w-5 shrink-0 accent-[#C8372D]"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-display text-sm font-extrabold text-[#3B2314] dark:text-[#FFF4E2]">
                        {item.numeroLote}
                      </span>
                      <span className={`text-xs ${FARM_UI.mutedText}`}>
                        Galpón {item.numeroGalpon}
                      </span>
                      {item.esEjemplo && (
                        <span className="rounded-full bg-[#FEF4DA] px-2 py-0.5 text-[10px] font-extrabold text-[#6B4200] dark:bg-[#473317] dark:text-[#FCE09A]">
                          Ejemplo
                        </span>
                      )}
                    </div>
                    <p className={`mt-1 text-xs ${FARM_UI.mutedText}`}>
                      Nacimiento: <strong className="text-[#3B2314] dark:text-[#FFF4E2]">{formatDateCO(item.fechaNacimiento)}</strong> ·{' '}
                      Aves: <strong className="tabular-nums-mono text-[#3B2314] dark:text-[#FFF4E2]">{formatInteger(item.avesVivasAprox)}</strong> / {formatInteger(item.pollitasRecibidas)}
                    </p>
                    <div className="mt-2 flex flex-wrap gap-1.5 text-[11px] font-semibold text-[#6B4A2E] dark:text-[#DFC5A6]">
                      <span className="rounded-xl bg-[#FFFDF7] px-2 py-0.5 border border-[#E5D1B3] dark:bg-[#33231A] dark:border-[#5C402D]">
                        Recogidas: {formatInteger(item.recogidasCount)}
                      </span>
                      <span className="rounded-xl bg-[#FFFDF7] px-2 py-0.5 border border-[#E5D1B3] dark:bg-[#33231A] dark:border-[#5C402D]">
                        Alimento: {formatInteger(item.alimentoCount)}
                      </span>
                      <span className="rounded-xl bg-[#FFFDF7] px-2 py-0.5 border border-[#E5D1B3] dark:bg-[#33231A] dark:border-[#5C402D]">
                        Aves: {formatInteger(item.avesCount)}
                      </span>
                      <span className="rounded-xl bg-[#FFFDF7] px-2 py-0.5 border border-[#E5D1B3] dark:bg-[#33231A] dark:border-[#5C402D]">
                        Ventas: {formatInteger(item.ventasCount)}
                      </span>
                      <span className="rounded-xl bg-[#FFFDF7] px-2 py-0.5 border border-[#E5D1B3] dark:bg-[#33231A] dark:border-[#5C402D]">
                        Gastos: {formatInteger(item.gastosCount)}
                      </span>
                      <span className="rounded-xl bg-[#FFFDF7] px-2 py-0.5 border border-[#E5D1B3] dark:bg-[#33231A] dark:border-[#5C402D]">
                        Bodega: {formatInteger(item.movimientosBodegaCount)}
                      </span>
                    </div>
                  </div>
                </label>
              );
            })}

            {reviewLotsPlan && (
              <div className="rounded-2xl border border-[#C8372D] bg-[#FDECEA] p-3.5 text-xs dark:border-[#E66358] dark:bg-[#42201D]">
                <p className="font-extrabold text-[#8E211A] dark:text-[#FFDAD6]">
                  Seleccionados {selectedLotIdsForReview.length} lote(s): {reviewLotsPlan.resumenTexto}
                </p>
                <p className="mt-1 text-[#6A1B16] dark:text-[#F5C6C2]">
                  {reviewLotsPlan.impactoFinanciero}
                </p>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => setConfirmReviewLotsOpen(true)}
                  className={`${FARM_UI.btnDanger} mt-3 !min-h-[44px] w-full text-xs sm:w-auto sm:px-5`}
                >
                  <Trash2 className="h-4 w-4" />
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
      <div className="rounded-[24px] border-2 border-[#C8372D] bg-[#FFFDF7] p-4 shadow-sm sm:p-5 dark:border-[#E66358] dark:bg-[#33231A]">
        <div className="flex items-start gap-2.5">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-[#FCE8E6] text-[#C8372D] dark:bg-[#4A221F] dark:text-[#FF8A80]">
            <ShieldAlert className="h-5 w-5" strokeWidth={2.25} />
          </div>
          <div>
            <h2 className="font-display text-base font-extrabold text-[#C8372D] dark:text-[#FF8A80]">
              Datos y limpieza (Zona de peligro)
            </h2>
            <p className={`mt-1 text-xs leading-relaxed ${FARM_UI.mutedText}`}>
              Solo visible para el Administrador. Borra registros erróneos, un día, un rango de fechas, un lote entero o reinicia módulos completos.
              Al confirmar en esta zona el borrado es <strong>definitivo</strong> en la nube y en todos los teléfonos sincronizados (solo la papelera fila por fila tiene Deshacer por 10 segundos).
            </p>
          </div>
        </div>

        {/* Barra de progreso o reanudación en la nube */}
        {(cloudDeleteProgress || deletionCheckpoint) && (
          <div className="mt-4 rounded-2xl border border-[#F2A81D] bg-[#FFF8E4] p-3.5 text-xs dark:border-[#F7BC46] dark:bg-[#3A2B18]">
            {cloudDeleteProgress ? (
              <>
                <p className="font-extrabold text-[#3B2314] dark:text-[#FFF4E2]">
                  Limpiando nube en lotes... {formatInteger(cloudDeleteProgress.done)} /{' '}
                  {formatInteger(cloudDeleteProgress.total)} documentos
                </p>
                <div className="mt-2 h-2.5 w-full overflow-hidden rounded-full bg-[#E5D1B3] dark:bg-[#5C402D]">
                  <div
                    className="h-full bg-[#C8372D] transition-all"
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
                  <p className="font-extrabold text-[#7A5100] dark:text-[#FCE09A]">
                    Borrado en la nube pendiente de terminar ({deletionCheckpoint.remainingPaths.length} documentos restantes)
                  </p>
                  {deletionCheckpoint.pausedReason && (
                    <p className="mt-0.5 text-[11px] text-[#6B4A2E] dark:text-[#DFC5A6]">
                      {deletionCheckpoint.pausedReason}
                    </p>
                  )}
                </div>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void onResumeCloudDeletion()}
                  className={`${FARM_UI.btnYolk} !min-h-[40px] px-4 text-xs`}
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  Reanudar limpieza
                </button>
              </div>
            ) : null}
          </div>
        )}

        {/* 2. Borrar los datos de un día */}
        <div className="mt-4 rounded-2xl border border-[#E5D1B3] bg-[#FFF8EC]/60 p-4 dark:border-[#5C402D] dark:bg-[#241710]">
          <h3 className={`text-sm ${FARM_UI.headingText}`}>
            1. Borrar los datos de un día
          </h3>
          <p className={`mt-0.5 text-xs ${FARM_UI.mutedText}`}>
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
              className={`${FARM_UI.input} !min-h-[44px] !text-sm tabular-nums-mono`}
            />
          </div>
          {dayPlan && (
            <div className="mt-3 rounded-xl border border-[#DCC3A1] bg-[#FFFDF7] p-3 text-xs dark:border-[#5C402D] dark:bg-[#33231A]">
              <p className="font-bold text-[#3B2314] dark:text-[#FFF4E2]">
                Resumen previo: {dayPlan.resumenTexto}
              </p>
              <p className={`mt-1 ${FARM_UI.mutedText}`}>{dayPlan.impactoFinanciero}</p>
            </div>
          )}
          <button
            type="button"
            disabled={busy || !dayPlan || dayPlan.totalRegistros === 0}
            onClick={() => setConfirmDayOpen(true)}
            className={`${FARM_UI.btnDanger} mt-3 !min-h-[44px] w-full text-xs sm:w-auto sm:px-5 disabled:opacity-45`}
          >
            <Trash2 className="h-4 w-4" />
            Borrar datos de ese día
          </button>
        </div>

        {/* 3. Borrar rango de fechas de un lote */}
        <div className="mt-3 rounded-2xl border border-[#E5D1B3] bg-[#FFF8EC]/60 p-4 dark:border-[#5C402D] dark:bg-[#241710]">
          <h3 className={`text-sm ${FARM_UI.headingText}`}>
            2. Borrar rango de fechas de un lote
          </h3>
          <p className={`mt-0.5 text-xs ${FARM_UI.mutedText}`}>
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
              className={`${FARM_UI.input} !min-h-[44px] !text-sm tabular-nums-mono`}
            />
            <input
              type="date"
              aria-label="Fecha hasta"
              value={rangeHasta}
              onChange={(e) => setRangeHasta(e.target.value)}
              className={`${FARM_UI.input} !min-h-[44px] !text-sm tabular-nums-mono`}
            />
          </div>
          {rangeDesde > rangeHasta && (
            <p className="mt-2 text-xs font-bold text-[#C8372D] dark:text-[#FF8A80]">
              La fecha inicial debe ser menor o igual a la fecha final.
            </p>
          )}
          {rangePlan && (
            <div className="mt-3 rounded-xl border border-[#DCC3A1] bg-[#FFFDF7] p-3 text-xs dark:border-[#5C402D] dark:bg-[#33231A]">
              <p className="font-bold text-[#3B2314] dark:text-[#FFF4E2]">
                Resumen previo: {rangePlan.resumenTexto}
              </p>
              <p className={`mt-1 ${FARM_UI.mutedText}`}>{rangePlan.impactoFinanciero}</p>
            </div>
          )}
          <button
            type="button"
            disabled={busy || !rangePlan || rangePlan.totalRegistros === 0}
            onClick={() => setConfirmRangeOpen(true)}
            className={`${FARM_UI.btnDanger} mt-3 !min-h-[44px] w-full text-xs sm:w-auto sm:px-5 disabled:opacity-45`}
          >
            <Trash2 className="h-4 w-4" />
            Borrar rango seleccionado
          </button>
        </div>

        {/* 4. Borrar un lote completo */}
        <div className="mt-3 rounded-2xl border border-[#E5D1B3] bg-[#FFF8EC]/60 p-4 dark:border-[#5C402D] dark:bg-[#241710]">
          <h3 className={`text-sm ${FARM_UI.headingText}`}>
            3. Borrar un lote completo con todos sus datos
          </h3>
          <p className={`mt-0.5 text-xs ${FARM_UI.mutedText}`}>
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
              className={`${FARM_UI.btnDanger} !min-h-[44px] w-full text-xs disabled:opacity-45`}
            >
              <Trash2 className="h-4 w-4" />
              Borrar lote completo
            </button>
          </div>
          {fullLotePlan && (
            <p className={`mt-2 text-xs ${FARM_UI.mutedText}`}>
              Incluye: <strong className="text-[#3B2314] dark:text-[#FFF4E2]">{fullLotePlan.resumenTexto}</strong>
            </p>
          )}
        </div>

        {/* 5. Reiniciar desde cero */}
        <div className="mt-3 rounded-2xl border-2 border-[#C8372D]/50 bg-[#FDECEA]/60 p-4 dark:border-[#E66358]/50 dark:bg-[#42201D]/60">
          <h3 className="font-display text-sm font-extrabold text-[#8E211A] dark:text-[#FFDAD6]">
            4. Reiniciar desde cero
          </h3>
          <p className="mt-1 text-xs text-[#6A1B16] dark:text-[#F5C6C2]">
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
                className="flex cursor-pointer items-center gap-2.5 rounded-xl border border-[#E5D1B3] bg-[#FFFDF7] px-3 py-2.5 text-xs font-bold text-[#3B2314] dark:border-[#5C402D] dark:bg-[#33231A] dark:text-[#FFF4E2]"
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
                  className="h-4 w-4 shrink-0 accent-[#C8372D]"
                />
                <span>{label}</span>
              </label>
            ))}
          </div>

          {resetOpts.ventasYFacturas && (
            <label className="mt-2.5 flex cursor-pointer items-center gap-2.5 rounded-xl border border-[#C8372D]/40 bg-[#FFFDF7] px-3 py-2.5 text-xs font-extrabold text-[#8E211A] dark:border-[#E66358]/40 dark:bg-[#33231A] dark:text-[#FFDAD6]">
              <input
                type="checkbox"
                checked={resetOpts.reiniciarConsecutivos}
                onChange={(e) =>
                  setResetOpts((prev) => ({ ...prev, reiniciarConsecutivos: e.target.checked }))
                }
                className="h-4 w-4 shrink-0 accent-[#C8372D]"
              />
              <span>Reiniciar consecutivos de facturas y recibos a 01</span>
            </label>
          )}

          <div className="mt-3 rounded-xl border border-[#5B8C3A]/40 bg-[#EDF5E6] p-3 text-xs text-[#2A4B16] dark:border-[#82B95C]/40 dark:bg-[#233818] dark:text-[#D5F0BE]">
            <p className="font-extrabold">Se conservan intactos:</p>
            <p className="mt-0.5">
              Personas y roles, precios vigentes, productos de concentrado, guías genéticas, ajustes de la empresa y logo de Ecohuevos.
            </p>
          </div>

          <div className="mt-3 rounded-xl border border-[#DCC3A1] bg-[#FFFDF7] p-3 text-xs dark:border-[#5C402D] dark:bg-[#33231A]">
            <p className="font-bold text-[#3B2314] dark:text-[#FFF4E2]">
              Total a eliminar: {resetPlan.resumenTexto}
            </p>
          </div>

          <button
            type="button"
            disabled={busy || resetPlan.totalRegistros === 0}
            onClick={openResetWizard}
            className={`${FARM_UI.btnDanger} mt-3 !min-h-[48px] w-full text-sm disabled:opacity-45`}
          >
            <AlertTriangle className="h-4 w-4" />
            Iniciar asistente de reinicio ({formatInteger(resetPlan.totalRegistros)} registros)
          </button>
        </div>

        {/* Bitácora de borrados */}
        <div className="mt-4 rounded-2xl border border-[#E5D1B3] bg-[#FFF8EC]/60 p-4 dark:border-[#5C402D] dark:bg-[#241710]">
          <div className="flex items-center gap-2">
            <History className="h-4 w-4 text-[#6B4A2E] dark:text-[#F7BC46]" />
            <h3 className={`text-sm ${FARM_UI.headingText}`}>
              Bitácora de borrados ({sortedBitacora.length})
            </h3>
          </div>
          {sortedBitacora.length === 0 ? (
            <p className={`mt-2 text-xs ${FARM_UI.mutedText}`}>
              Aún no se han ejecutado borrados administrativos.
            </p>
          ) : (
            <div className="mt-2.5 max-h-56 divide-y divide-[#E5D1B3] overflow-y-auto rounded-xl border border-[#E5D1B3] bg-[#FFFDF7] px-3 dark:divide-[#5C402D] dark:border-[#5C402D] dark:bg-[#33231A]">
              {sortedBitacora.slice(0, 25).map((entry) => (
                <div key={entry.id} className="py-2.5 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-1">
                    <span className="font-extrabold text-[#3B2314] dark:text-[#FFF4E2]">
                      {SCOPE_LABELS[entry.scope] ?? entry.scope}
                    </span>
                    <span className={`text-[11px] tabular-nums-mono ${FARM_UI.mutedText}`}>
                      {formatDateTimeCO(entry.creadoEn)}
                    </span>
                  </div>
                  <p className="mt-0.5 text-[#3B2314] dark:text-[#FFF4E2]">{entry.resumen}</p>
                  <p className={`mt-0.5 text-[11px] ${FARM_UI.mutedText}`}>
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
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#241710]/70 p-4 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
        >
          <div className={`${FARM_UI.card} w-full max-w-md p-5 shadow-2xl`}>
            <h3 className="font-display text-lg font-extrabold text-[#C8372D] dark:text-[#FF8A80]">
              Borrar lote completo
            </h3>
            <p className="mt-2 text-xs leading-relaxed text-[#3B2314] dark:text-[#FFF4E2]">
              Vas a borrar definitivamente el lote <strong>{fullLoteTarget.numeroLote}</strong> con todos sus datos:{' '}
              <strong>{fullLotePlan.resumenTexto}</strong>.
            </p>
            <p className={`mt-2 text-xs leading-relaxed ${FARM_UI.mutedText}`}>
              {fullLotePlan.impactoFinanciero}
            </p>
            <label className="mt-4 block text-xs font-bold text-[#3B2314] dark:text-[#FFF4E2]">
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
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#241710]/75 p-4 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
        >
          <div className={`${FARM_UI.card} max-h-[92vh] w-full max-w-lg overflow-y-auto p-5 shadow-2xl`}>
            <div className="flex items-center justify-between gap-2 border-b border-[#E5D1B3] pb-3 dark:border-[#5C402D]">
              <div>
                <p className="text-[11px] font-extrabold uppercase tracking-wide text-[#C8372D] dark:text-[#FF8A80]">
                  Reiniciar desde cero · Paso {wizardStep} de 5
                </p>
                <h3 className="font-display text-lg font-extrabold text-[#3B2314] dark:text-[#FFF4E2]">
                  {wizardStep === 1 && 'Resumen de lo que se va a borrar'}
                  {wizardStep === 2 && 'Descargar respaldo antes de borrar'}
                  {wizardStep === 3 && 'Confirmación escrita'}
                  {wizardStep === 4 && 'Verificar identidad de Administrador'}
                  {wizardStep === 5 && 'Confirmación final'}
                </h3>
              </div>
            </div>

            {wizardStep === 1 && (
              <div className="mt-4 space-y-3 text-xs">
                <div className="rounded-2xl border border-[#C8372D] bg-[#FDECEA] p-3.5 text-[#6A1B16] dark:border-[#E66358] dark:bg-[#42201D] dark:text-[#FFDAD6]">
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
              <div className="mt-4 space-y-3 text-xs">
                <p className="text-[#3B2314] dark:text-[#FFF4E2]">
                  Antes de borrar, descarga una copia de seguridad completa en JSON o Excel por si necesitas consultarla después.
                </p>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <button
                    type="button"
                    onClick={async () => {
                      await onExportJsonBackup();
                      setBackupDownloadedInWizard(true);
                    }}
                    className={`${FARM_UI.btnPrimary} !min-h-[44px] text-xs`}
                  >
                    <Download className="h-4 w-4" />
                    Descargar respaldo JSON
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onOpenExcelModal();
                      setBackupDownloadedInWizard(true);
                    }}
                    className={`${FARM_UI.btnSecondary} !min-h-[44px] text-xs`}
                  >
                    <FileSpreadsheet className="h-4 w-4" />
                    Descargar Excel (.xlsx)
                  </button>
                </div>
                {backupDownloadedInWizard && (
                  <p className="flex items-center gap-1.5 font-bold text-[#3F6B23] dark:text-[#82B95C]">
                    <CheckCircle2 className="h-4 w-4" />
                    Respaldo descargado. Ya puedes continuar.
                  </p>
                )}
                <label className="flex cursor-pointer items-start gap-2 rounded-xl border border-[#DCC3A1] bg-[#FFF8EC] p-3 dark:border-[#5C402D] dark:bg-[#241710]">
                  <input
                    type="checkbox"
                    checked={skipBackupConfirmed}
                    onChange={(e) => setSkipBackupConfirmed(e.target.checked)}
                    className="mt-0.5 h-4 w-4 accent-[#C8372D]"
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
              <div className="mt-4 space-y-3 text-xs">
                <p className="text-[#3B2314] dark:text-[#FFF4E2]">
                  Para confirmar que estás seguro, escribe exactamente la palabra{' '}
                  <strong className="text-[#C8372D] dark:text-[#FF8A80]">BORRAR</strong> en mayúsculas:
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
              <div className="mt-4 space-y-3 text-xs">
                <p className="text-[#3B2314] dark:text-[#FFF4E2]">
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
                  className={`${FARM_UI.btnPrimary} !min-h-[46px] w-full text-xs disabled:opacity-60`}
                >
                  <KeyRound className="h-4 w-4" />
                  {googleVerified
                    ? 'Cuenta de Google verificada'
                    : authStepLoading
                    ? 'Verificando con Google...'
                    : 'Verificar con mi cuenta de Google'}
                </button>

                {hasPinConfigured && (
                  <div className="rounded-2xl border border-[#DCC3A1] bg-[#FFF8EC] p-3 dark:border-[#5C402D] dark:bg-[#241710]">
                    <label className="block font-bold text-[#3B2314] dark:text-[#FFF4E2]">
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
                        className={`${FARM_UI.input} !min-h-[42px] text-center font-extrabold tracking-[0.4em] tabular-nums-mono`}
                      />
                    </div>
                    {pinCheckInput.length === 4 && !pinVerified && (
                      <p className="mt-1 font-bold text-[#C8372D] dark:text-[#FF8A80]">
                        PIN incorrecto.
                      </p>
                    )}
                    {pinVerified && (
                      <p className="mt-1 font-bold text-[#3F6B23] dark:text-[#82B95C]">
                        PIN verificado correctamente.
                      </p>
                    )}
                  </div>
                )}

                {authStepError && (
                  <p className="rounded-xl bg-[#FCE8E6] p-2.5 font-bold text-[#8E211A]">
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
              <div className="mt-4 space-y-3 text-xs">
                <div className="rounded-2xl border-2 border-[#C8372D] bg-[#FDECEA] p-4 text-center dark:border-[#E66358] dark:bg-[#42201D]">
                  <p className="font-display text-base font-extrabold text-[#C8372D] dark:text-[#FF8A80]">
                    Última advertencia
                  </p>
                  <p className="mt-1 text-[#6A1B16] dark:text-[#F5C6C2]">
                    Se borrarán <strong>{formatInteger(resetPlan.totalRegistros)}</strong> registros de tu granja y de la nube.
                  </p>
                  {countdown > 0 && (
                    <p className="mt-3 font-display text-lg font-extrabold text-[#C8372D] tabular-nums-mono dark:text-[#FF8A80]">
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
