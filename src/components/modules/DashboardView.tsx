import React, { useMemo, useState } from 'react';
import { AlertTriangle, ArrowRight, CalendarCheck, CheckCircle2, Clock, Egg, FileSpreadsheet } from 'lucide-react';
import { FARM_CHART_COLORS, FARM_UI } from '../../theme/farmTheme';
import {
  ClienteHuevo,
  Lote,
  NavTabPrincipal,
  PedidoHuevo,
  SubVistaMas,
  UserProfile,
} from '../../types/farm';
import {
  BodegaMananaResumen,
  CierreEstadoResult,
  ClasificacionDiaCalculada,
  CostoProduccionCalculado,
  HuevoEnvejecidoAlerta,
  LevanteSemanaResumen,
  ManejoSanitarioCalculado,
  ProduccionSemanaResumen,
  StockCategoriaResumen,
  VentaSemanaResumen,
} from '../../utils/calculations';
import {
  evaluateTrafficLight,
  formatCOP,
  formatDateCO,
  formatInteger,
  formatNumber,
  formatPanalesYHuevos,
  formatPercent,
  getClimaFromAltitud,
} from '../../utils/formatters';
import {
  HeaderFeatherPattern,
  HenNestIllustration,
  getGreetingByHour,
} from '../ui/FarmIllustrations';
import { MetricCard } from '../ui/MetricCard';
import { ChartPoint, SimpleLineChart } from '../ui/SimpleLineChart';
import { HelpButton } from '../ui/TutorialModal';
import { BodegaMananaCard } from './BodegaMananaCard';

interface DashboardViewProps {
  lote: Lote;
  granjaId: string;
  dispositivoId: string;
  activeUser: UserProfile;
  edadDiasHoy: number;
  edadSemanasHoy: number;
  avesEncasetadas: number;
  saldoAvesActual: number;
  saldoAlimentoActualKg: number;
  saldoAlimentoActualBultos: number;
  huevosPorPanal?: number;
  bodegaSaldoTotalHuevos: number;
  huevosEnvejecidos: HuevoEnvejecidoAlerta[];
  diasAlertaVejezHuevo: number;
  cierreEstadoHoy: CierreEstadoResult;
  horaRecordatorioCierre: string;
  bodegaManana: BodegaMananaResumen;
  clientesHuevo: ClienteHuevo[];
  onSavePedido: (p: PedidoHuevo) => Promise<void>;
  onDeletePedido: (id: string) => Promise<void>;
  levanteSemanas: LevanteSemanaResumen[];
  produccionSemanas: ProduccionSemanaResumen[];
  costosProduccionCalculados: CostoProduccionCalculado[];
  ventasYBalance: VentaSemanaResumen[];
  vendidoEstaSemanaCOP: number;
  huevosVendidosSemana: number;
  porCobrarTotalCOP: number;
  clientesEnMoraCount: number;
  manejosCalculados: ManejoSanitarioCalculado[];
  stockAlertas: StockCategoriaResumen[];
  missingLevanteDates: string[];
  missingProduccionDates: string[];
  clasificacionesConAlertaNegativa: ClasificacionDiaCalculada[];
  conflictCount: number;
  backupDue: boolean;
  onGoToTab: (tab: NavTabPrincipal, subMas?: SubVistaMas) => void;
  onDownloadExcel: () => void;
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  lote,
  granjaId,
  dispositivoId,
  activeUser,
  edadDiasHoy,
  edadSemanasHoy,
  avesEncasetadas,
  saldoAvesActual,
  saldoAlimentoActualKg,
  saldoAlimentoActualBultos,
  huevosPorPanal = 30,
  bodegaSaldoTotalHuevos,
  huevosEnvejecidos,
  diasAlertaVejezHuevo,
  cierreEstadoHoy,
  horaRecordatorioCierre,
  bodegaManana,
  clientesHuevo,
  onSavePedido,
  onDeletePedido,
  levanteSemanas,
  produccionSemanas,
  costosProduccionCalculados,
  ventasYBalance,
  vendidoEstaSemanaCOP,
  huevosVendidosSemana,
  porCobrarTotalCOP,
  clientesEnMoraCount,
  manejosCalculados,
  stockAlertas,
  missingLevanteDates,
  missingProduccionDates,
  clasificacionesConAlertaNegativa,
  conflictCount,
  backupDue,
  onGoToTab,
  onDownloadExcel,
}) => {
  const isAdmin = activeUser.rol === 'Administrador';
  const nowHHMM = new Date().toTimeString().slice(0, 5);
  const cierreConfirmadoHoy = Boolean(cierreEstadoHoy.cierreGuardado?.confirmado);
  const recordarCierreAhora = !cierreConfirmadoHoy && nowHHMM >= horaRecordatorioCierre;
  const availableWeeks = useMemo(() => {
    const list: { semana: number; etapa: 'Levante' | 'Producción' }[] = [];
    for (const s of levanteSemanas) list.push({ semana: s.semana, etapa: 'Levante' });
    for (const s of produccionSemanas) list.push({ semana: s.semana, etapa: 'Producción' });
    return list;
  }, [levanteSemanas, produccionSemanas]);

  const defaultSelectedWeek =
    availableWeeks.length > 0 ? availableWeeks[availableWeeks.length - 1].semana : 1;

  const [selectedWeek, setSelectedWeek] = useState<number>(defaultSelectedWeek);
  const [chartScope, setChartScope] = useState<'produccion' | 'levante' | 'todo'>(
    produccionSemanas.length > 0 ? 'produccion' : 'levante'
  );

  const activeWeek = availableWeeks.some((w) => w.semana === selectedWeek)
    ? selectedWeek
    : defaultSelectedWeek;

  const prodWeek = produccionSemanas.find((s) => s.semana === activeWeek) ?? null;
  const levWeek = levanteSemanas.find((s) => s.semana === activeWeek) ?? null;
  const isProdStage = prodWeek !== null;
  const costoProdWeek = costosProduccionCalculados.find((c) => c.semana === activeWeek) ?? null;
  const ventaBalanceWeek = ventasYBalance.find((v) => v.semana === activeWeek) ?? null;

  const sanitariasUrgentes = manejosCalculados.filter(
    (m) => m.estado === 'vencida' || m.estado === 'alerta_2dias'
  );

  const prodChartData: ChartPoint[] = produccionSemanas.map((s) => ({
    semana: s.semana,
    real: s.pctProduccionPonderado,
    guia: s.guiaPctProduccion,
  }));

  const mortChartData: ChartPoint[] = useMemo(() => {
    if (chartScope === 'levante') {
      return levanteSemanas.map((s) => ({
        semana: s.semana,
        real: s.pctMortSelAcumulado,
        guia: s.guiaMortAcumPct,
      }));
    }
    if (chartScope === 'produccion') {
      return produccionSemanas.map((s) => ({
        semana: s.semana,
        real: s.pctMortSelAcumulado,
        guia: s.guiaMortAcumPct,
      }));
    }
    return [
      ...levanteSemanas.map((s) => ({
        semana: s.semana,
        real: s.pctMortSelAcumulado,
        guia: s.guiaMortAcumPct,
      })),
      ...produccionSemanas.map((s) => ({
        semana: s.semana,
        real: s.pctMortSelAcumulado,
        guia: s.guiaMortAcumPct,
      })),
    ];
  }, [chartScope, levanteSemanas, produccionSemanas]);

  const consumoChartData: ChartPoint[] = useMemo(() => {
    if (chartScope === 'levante') {
      return levanteSemanas.map((s) => ({
        semana: s.semana,
        real: s.consumoGAveDiaPonderado,
        guia: s.guiaConsumoGAveDia,
      }));
    }
    if (chartScope === 'produccion') {
      return produccionSemanas.map((s) => ({
        semana: s.semana,
        real: s.consumoGAveDiaPonderado,
        guia: s.guiaConsumoGAveDia,
      }));
    }
    return [
      ...levanteSemanas.map((s) => ({
        semana: s.semana,
        real: s.consumoGAveDiaPonderado,
        guia: s.guiaConsumoGAveDia,
      })),
      ...produccionSemanas.map((s) => ({
        semana: s.semana,
        real: s.consumoGAveDiaPonderado,
        guia: s.guiaConsumoGAveDia,
      })),
    ];
  }, [chartScope, levanteSemanas, produccionSemanas]);

  const pesoHuevoChartData: ChartPoint[] = produccionSemanas.map((s) => ({
    semana: s.semana,
    real: s.pesoPromedioHuevoG,
    guia: s.guiaPesoHuevoG,
  }));

  const costoHuevoChartData: ChartPoint[] = costosProduccionCalculados.map((c) => ({
    semana: c.semana,
    real: c.costoPorHuevoCOP,
    guia: null,
  }));

  const mortActualPct = isProdStage
    ? prodWeek.pctMortSelAcumulado
    : levWeek?.pctMortSelAcumulado ?? null;
  const mortGuiaPct = isProdStage ? prodWeek.guiaMortAcumPct : levWeek?.guiaMortAcumPct ?? null;
  const mortSemaforo = isProdStage
    ? prodWeek.semaforoMortalidad
    : levWeek?.semaforoMortalidad ?? evaluateTrafficLight(null, null, true);

  const consumoActual = isProdStage
    ? prodWeek.consumoGAveDiaPonderado
    : levWeek?.consumoGAveDiaPonderado ?? null;
  const consumoGuia = isProdStage
    ? prodWeek.guiaConsumoGAveDia
    : levWeek?.guiaConsumoGAveDia ?? null;
  const consumoSemaforo = isProdStage
    ? prodWeek.semaforoConsumo
    : levWeek?.semaforoConsumo ?? evaluateTrafficLight(null, null, false);

  return (
    <div className="space-y-5">
      {/* Encabezado cálido de bienvenida */}
      <div className={`${FARM_UI.card} relative overflow-hidden p-4 sm:p-5`}>
        <HeaderFeatherPattern />
        <div className="relative flex flex-wrap items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            <HenNestIllustration className="hidden h-16 w-20 shrink-0 sm:block" />
            <div className="min-w-0">
              <p className="text-xs font-extrabold uppercase tracking-wide text-[#C8372D] dark:text-[#F7BC46]">
                {getGreetingByHour(lote.razonSocial)}
              </p>
              <h1 className="font-display mt-0.5 text-xl font-extrabold text-[#3B2314] dark:text-[#FFF4E2]">
                Inicio — {lote.numeroLote}
              </h1>
              <p className="text-xs font-medium text-[#6B4A2E] dark:text-[#DFC5A6]">
                {lote.lineaGenetica} · Galpón {lote.numeroGalpon} ·{' '}
                {getClimaFromAltitud(lote.altitud)}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <HelpButton
              title="Inicio del lote"
              body="Aquí ves cómo va tu granja hoy y semana por semana frente a la guía genética. Verde pasto significa dentro de la meta, amarillo yema alerta leve y rojo cresta atención urgente. Toca 'Registrar hoy' para anotar los datos del galpón."
            />
            <button
              type="button"
              onClick={() => onGoToTab('mas', 'bodega')}
              className={`${FARM_UI.btnSecondary} min-h-[44px] px-4 text-xs`}
            >
              <Egg className="h-4 w-4 text-[#F2A81D]" strokeWidth={2.25} />
              Bodega
            </button>
            {isAdmin && (
              <button
                type="button"
                onClick={onDownloadExcel}
                className={`${FARM_UI.btnSecondary} min-h-[44px] px-4 text-xs`}
              >
                <FileSpreadsheet className="h-4 w-4 text-[#3F6B23] dark:text-[#82B95C]" strokeWidth={2.25} />
                Excel
              </button>
            )}
            <button
              type="button"
              onClick={() => onGoToTab('registrar')}
              className={`${FARM_UI.btnPrimary} min-h-[44px] px-5 text-xs`}
            >
              Registrar hoy
              <ArrowRight className="h-4 w-4" strokeWidth={2.25} />
            </button>
          </div>
        </div>
      </div>

      {/* Tarjeta destacada: Cierre del día */}
      <div
        className={`flex flex-wrap items-center justify-between gap-3 rounded-[20px] border-2 px-4 py-3.5 ${
          cierreConfirmadoHoy
            ? 'border-[#82B95C] bg-[#EDF5E6]/85 text-[#234312] dark:border-[#5B8C3A] dark:bg-[#233818] dark:text-[#D5F0BE]'
            : recordarCierreAhora || cierreEstadoHoy.diasSinCierreConfirmado.length > 0
            ? 'border-[#F2A81D] bg-[#FFF4D4] text-[#3B2314] shadow-sm dark:border-[#DDA014] dark:bg-[#423015] dark:text-[#FFF4E2]'
            : 'border-[#DCC3A1] bg-[#FFFDF7] text-[#3B2314] dark:border-[#5C402D] dark:bg-[#33231A] dark:text-[#FFF4E2]'
        }`}
      >
        <div className="flex items-start gap-2.5">
          {cierreConfirmadoHoy ? (
            <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-[#3F6B23] dark:text-[#82B95C]" strokeWidth={2.25} />
          ) : (
            <Clock className="mt-0.5 h-5 w-5 shrink-0 text-[#C8372D] dark:text-[#F7BC46]" strokeWidth={2.25} />
          )}
          <div>
            <p className="font-display text-sm font-extrabold">
              {cierreConfirmadoHoy
                ? `Cierre del día confirmado (${formatDateCO(cierreEstadoHoy.fecha)})`
                : recordarCierreAhora
                ? `Hora del Cierre del día (desde ${horaRecordatorioCierre})`
                : 'Cierre del día y cuadre de bodega'}
            </p>
            <p className="text-xs opacity-90">
              En bodega hoy: <strong>{formatPanalesYHuevos(bodegaSaldoTotalHuevos, huevosPorPanal)}</strong>
              {cierreEstadoHoy.diasSinCierreConfirmado.length > 0
                ? ` · ${cierreEstadoHoy.diasSinCierreConfirmado.length} día(s) anterior(es) sin confirmar`
                : ''}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => onGoToTab('mas', 'cierre')}
          className={cierreConfirmadoHoy ? `${FARM_UI.btnSecondary} min-h-[42px] px-4 text-xs` : `${FARM_UI.btnYolk} min-h-[42px] px-4 text-xs`}
        >
          <CalendarCheck className="h-4 w-4" strokeWidth={2.25} />
          {cierreConfirmadoHoy ? 'Ver cierre y WhatsApp' : 'Hacer Cierre del día'}
        </button>
      </div>

      {/* Selector de semana si hay datos */}
      {availableWeeks.length > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          <label
            htmlFor="week-selector"
            className="text-xs font-bold text-[#6B4A2E] dark:text-[#DFC5A6]"
          >
            Semana mostrada:
          </label>
          <select
            id="week-selector"
            value={activeWeek}
            onChange={(e) => setSelectedWeek(Number(e.target.value))}
            className={`${FARM_UI.input} w-auto px-3.5 text-sm font-bold tabular-nums-mono`}
          >
            {[...availableWeeks].reverse().map((w) => (
              <option key={w.semana} value={w.semana}>
                Semana {w.semana} ({w.etapa})
              </option>
            ))}
          </select>
        </div>
      )}

      {/* Alertas accionables */}
      {(conflictCount > 0 ||
        cierreEstadoHoy.diasSinCierreConfirmado.length > 0 ||
        huevosEnvejecidos.length > 0 ||
        sanitariasUrgentes.length > 0 ||
        stockAlertas.length > 0 ||
        clasificacionesConAlertaNegativa.length > 0 ||
        missingLevanteDates.length > 0 ||
        missingProduccionDates.length > 0 ||
        backupDue) && (
        <div className="space-y-2">
          {cierreEstadoHoy.diasSinCierreConfirmado.length > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#F2A81D] bg-[#FEF4DA] px-4 py-3 text-xs text-[#3B2314] dark:border-[#F7BC46] dark:bg-[#473317] dark:text-[#FFF4E2]">
              <div className="flex items-center gap-2 font-bold">
                <AlertTriangle className="h-4 w-4 shrink-0 text-[#B87B0C] dark:text-[#F7BC46]" strokeWidth={2.25} />
                Día sin cierre confirmado: {cierreEstadoHoy.diasSinCierreConfirmado.length} día(s) anterior(es) con saldo trasladado automáticamente.
              </div>
              <button
                type="button"
                onClick={() => onGoToTab('mas', 'cierre')}
                className="min-h-[36px] font-extrabold underline"
              >
                Confirmar cierre
              </button>
            </div>
          )}

          {huevosEnvejecidos.length > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#F2A81D] bg-[#FEF4DA] px-4 py-3 text-xs text-[#3B2314] dark:border-[#F7BC46] dark:bg-[#473317] dark:text-[#FFF4E2]">
              <div className="flex items-center gap-2 font-bold">
                <AlertTriangle className="h-4 w-4 shrink-0 text-[#B87B0C] dark:text-[#F7BC46]" strokeWidth={2.25} />
                Huevos con más de {diasAlertaVejezHuevo} días en bodega:{' '}
                {huevosEnvejecidos
                  .slice(0, 3)
                  .map(
                    (h) =>
                      `${h.label} (${formatPanalesYHuevos(h.cantidadHuevos, huevosPorPanal, 'panales', false)}, ${h.diasEnBodega} d.)`
                  )
                  .join(' · ')}
              </div>
              <button
                type="button"
                onClick={() => onGoToTab('mas', 'bodega')}
                className="min-h-[36px] font-extrabold underline"
              >
                Ver Bodega
              </button>
            </div>
          )}
          {conflictCount > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#C8372D] bg-[#FDECEA] px-4 py-3 text-xs text-[#6A1B16] dark:border-[#E66358] dark:bg-[#49201C] dark:text-[#FFDAD6]">
              <div className="flex items-center gap-2 font-bold">
                <AlertTriangle className="h-4 w-4 shrink-0" strokeWidth={2.25} />
                Hay {conflictCount} conflicto(s) de sincronización por revisar.
              </div>
              <button
                type="button"
                onClick={() => onGoToTab('mas', 'conflictos')}
                className="min-h-[36px] font-extrabold underline"
              >
                Resolver
              </button>
            </div>
          )}

          {sanitariasUrgentes.length > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#F2A81D] bg-[#FEF4DA] px-4 py-3 text-xs text-[#3B2314] dark:border-[#F7BC46] dark:bg-[#473317] dark:text-[#FFF4E2]">
              <div className="flex items-center gap-2 font-bold">
                <AlertTriangle className="h-4 w-4 shrink-0 text-[#B87B0C] dark:text-[#F7BC46]" strokeWidth={2.25} />
                Vacuna / manejo próximo o vencido: {sanitariasUrgentes[0].raw.descripcion} (
                {formatDateCO(sanitariasUrgentes[0].fechaProgramada)})
              </div>
              <button
                type="button"
                onClick={() => onGoToTab('mas', 'manejos')}
                className="min-h-[36px] font-extrabold underline"
              >
                Ver calendario
              </button>
            </div>
          )}

          {stockAlertas.length > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#F2A81D] bg-[#FEF4DA] px-4 py-3 text-xs text-[#3B2314] dark:border-[#F7BC46] dark:bg-[#473317] dark:text-[#FFF4E2]">
              <div className="flex items-center gap-2 font-bold">
                <AlertTriangle className="h-4 w-4 shrink-0 text-[#B87B0C] dark:text-[#F7BC46]" strokeWidth={2.25} />
                Stock bajo: {stockAlertas.map((a) => `${a.nombre} (${a.saldo})`).join(', ')}
              </div>
              <button
                type="button"
                onClick={() => onGoToTab('mas', 'inventarios')}
                className="min-h-[36px] font-extrabold underline"
              >
                Inventarios
              </button>
            </div>
          )}

          {clasificacionesConAlertaNegativa.length > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#C8372D] bg-[#FDECEA] px-4 py-3 text-xs text-[#6A1B16] dark:border-[#E66358] dark:bg-[#49201C] dark:text-[#FFDAD6]">
              <div className="flex items-center gap-2 font-bold">
                <AlertTriangle className="h-4 w-4 shrink-0" strokeWidth={2.25} />
                {clasificacionesConAlertaNegativa.length} día(s) con huevo sin clasificar negativo.
              </div>
              <button
                type="button"
                onClick={() => onGoToTab('registrar')}
                className="min-h-[36px] font-extrabold underline"
              >
                Revisar
              </button>
            </div>
          )}

          {(missingLevanteDates.length > 0 || missingProduccionDates.length > 0) && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#F2A81D] bg-[#FEF4DA] px-4 py-3 text-xs text-[#3B2314] dark:border-[#F7BC46] dark:bg-[#473317] dark:text-[#FFF4E2]">
              <div className="flex items-center gap-2 font-bold">
                <AlertTriangle className="h-4 w-4 shrink-0 text-[#B87B0C] dark:text-[#F7BC46]" strokeWidth={2.25} />
                Días sin registrar: {missingLevanteDates.length + missingProduccionDates.length}
              </div>
              <button
                type="button"
                onClick={() => onGoToTab('registrar')}
                className="min-h-[36px] font-extrabold underline"
              >
                Completar
              </button>
            </div>
          )}

          {backupDue && (
            <div className={`${FARM_UI.card} flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-xs text-[#6B4A2E] dark:text-[#DFC5A6]`}>
              <span className="font-semibold">Recordatorio semanal: guarda un respaldo de tu granja.</span>
              <button
                type="button"
                onClick={() => onGoToTab('mas', 'ajustes')}
                className="min-h-[36px] font-extrabold text-[#C8372D] underline dark:text-[#F7BC46]"
              >
                Ir a Respaldos
              </button>
            </div>
          )}
        </div>
      )}

      {/* Tarjeta Bodega para mañana + Pedidos */}
      <BodegaMananaCard
        granjaId={granjaId}
        dispositivoId={dispositivoId}
        activeUser={activeUser}
        bodegaManana={bodegaManana}
        clientes={clientesHuevo}
        huevosPorPanal={huevosPorPanal}
        onSavePedido={onSavePedido}
        onDeletePedido={onDeletePedido}
        onOpenBodega={() => onGoToTab('mas', 'bodega')}
      />

      {availableWeeks.length === 0 ? (
        <div className={`${FARM_UI.card} flex flex-col items-center p-8 text-center`}>
          <HenNestIllustration className="h-32 w-40" />
          <h2 className="font-display mt-3 text-lg font-extrabold text-[#3B2314] dark:text-[#FFF4E2]">
            Nido listo para empezar
          </h2>
          <p className="mx-auto mt-2 max-w-md text-sm text-[#6B4A2E] dark:text-[#DFC5A6]">
            Aún no hay días registrados en {lote.numeroLote}. Toca el botón amarillo con forma de
            huevo abajo o el botón rojo aquí para anotar el primer día.
          </p>
          <button
            type="button"
            onClick={() => onGoToTab('registrar')}
            className={`${FARM_UI.btnPrimary} mt-5`}
          >
            Registrar hoy
          </button>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
            <MetricCard
              title="Edad del lote"
              value={`Sem. ${activeWeek}`}
              subtitle={`${isProdStage ? 'Producción' : 'Levante'} · Hoy: Sem. ${edadSemanasHoy} (${formatInteger(edadDiasHoy)} d)`}
              guideLine={`Nac: ${formatDateCO(lote.fechaNacimiento)}`}
            />

            <MetricCard
              title="Aves vivas"
              value={formatInteger(
                isProdStage ? prodWeek.saldoAvesFin : levWeek?.saldoAvesFin ?? saldoAvesActual
              )}
              subtitle={`Actual lote: ${formatInteger(saldoAvesActual)}`}
              guideLine={`Encasetadas S19: ${formatInteger(avesEncasetadas)}`}
            />

            <MetricCard
              title="% Mort. acumulada"
              value={formatPercent(mortActualPct, 2)}
              subtitle={isProdStage ? 'Sobre encasetadas' : 'Sobre recibidas'}
              guideLine={`Guía: ${formatPercent(mortGuiaPct, 1)}`}
              semaforo={mortSemaforo}
            />

            <MetricCard
              title="% Postura vs guía"
              value={isProdStage ? formatPercent(prodWeek.pctProduccionPonderado, 1) : '-'}
              subtitle={
                isProdStage && prodWeek.diferenciaPuntosProd !== null
                  ? `Dif: ${prodWeek.diferenciaPuntosProd >= 0 ? '+' : ''}${formatNumber(
                      prodWeek.diferenciaPuntosProd,
                      1
                    )} pts`
                  : 'Desde semana 19'
              }
              guideLine={
                isProdStage ? `Guía: ${formatPercent(prodWeek.guiaPctProduccion, 1)}` : 'Guía: -'
              }
              semaforo={isProdStage ? prodWeek.semaforoProduccion : { estado: 'sin_dato' }}
              trayPercent={
                isProdStage && prodWeek.pctProduccionPonderado !== null
                  ? {
                      value: prodWeek.pctProduccionPonderado,
                      tone:
                        prodWeek.semaforoProduccion.estado === 'rojo'
                          ? 'rojo'
                          : prodWeek.semaforoProduccion.estado === 'amarillo'
                          ? 'amarillo'
                          : 'verde',
                      label: 'Bandeja postura',
                    }
                  : undefined
              }
            />

            <MetricCard
              title="HAA acumulada"
              value={isProdStage ? formatNumber(prodWeek.haa, 1) : '-'}
              subtitle={
                isProdStage
                  ? `${formatInteger(prodWeek.huevosAcumulados)} huevos`
                  : 'Desde semana 19'
              }
              guideLine={isProdStage ? `Guía: ${formatNumber(prodWeek.guiaHaa, 1)}` : 'Guía: -'}
              semaforo={isProdStage ? prodWeek.semaforoHaa : { estado: 'sin_dato' }}
              trayPercent={
                isProdStage && prodWeek.haa !== null && prodWeek.guiaHaa
                  ? {
                      value: Math.min(100, (prodWeek.haa / prodWeek.guiaHaa) * 100),
                      tone:
                        prodWeek.semaforoHaa.estado === 'rojo'
                          ? 'rojo'
                          : prodWeek.semaforoHaa.estado === 'amarillo'
                          ? 'amarillo'
                          : 'yema',
                      label: 'Avance vs guía',
                    }
                  : undefined
              }
            />

            <MetricCard
              title="Consumo g/ave/d"
              value={consumoActual !== null ? `${formatNumber(consumoActual, 1)} g` : '-'}
              subtitle="Ponderado semanal"
              guideLine={`Guía: ${consumoGuia !== null ? `${formatNumber(consumoGuia, 1)} g` : '-'}`}
              semaforo={consumoSemaforo}
            />

            <MetricCard
              title="Peso huevo vs guía"
              value={
                isProdStage && prodWeek.pesoPromedioHuevoG !== null
                  ? `${formatNumber(prodWeek.pesoPromedioHuevoG, 2)} g`
                  : '-'
              }
              subtitle={
                isProdStage && prodWeek.masaHuevoTotalKg !== null
                  ? `Masa: ${formatNumber(prodWeek.masaHuevoTotalKg, 1)} kg`
                  : 'Clasificación semanal'
              }
              guideLine={
                isProdStage && prodWeek.guiaPesoHuevoG !== null
                  ? `Guía: ${formatNumber(prodWeek.guiaPesoHuevoG, 1)} g`
                  : 'Guía: -'
              }
              semaforo={isProdStage ? prodWeek.semaforoPesoHuevo : { estado: 'sin_dato' }}
            />

            {isAdmin && (
              <>
                <MetricCard
                  title="Vendido esta semana"
                  value={formatCOP(vendidoEstaSemanaCOP)}
                  subtitle={`${formatInteger(huevosVendidosSemana)} huevos`}
                  guideLine={
                    costoProdWeek?.costoPorHuevoCOP !== null &&
                    costoProdWeek?.costoPorHuevoCOP !== undefined
                      ? `Costo/huevo: ${formatCOP(costoProdWeek.costoPorHuevoCOP)}`
                      : 'Desde semana 19'
                  }
                />

                <MetricCard
                  title="Por cobrar"
                  value={formatCOP(porCobrarTotalCOP)}
                  subtitle={
                    clientesEnMoraCount > 0
                      ? `${clientesEnMoraCount} cuenta(s) vencida(s)`
                      : 'Cartera al día'
                  }
                  guideLine="Ver detalle en Dinero → Cobros"
                />

                <MetricCard
                  title="Balance de la semana"
                  value={ventaBalanceWeek ? formatCOP(ventaBalanceWeek.balanceSemanalCOP) : '-'}
                  subtitle={
                    ventaBalanceWeek
                      ? `Ing: ${formatCOP(ventaBalanceWeek.ingresoTotalCOP)} · Costo: ${formatCOP(
                          ventaBalanceWeek.costoProduccionCOP
                        )}`
                      : 'Solo producción'
                  }
                  guideLine={
                    ventaBalanceWeek
                      ? `Acum: ${formatCOP(ventaBalanceWeek.balanceAcumuladoCOP)}`
                      : '-'
                  }
                />
              </>
            )}

            <MetricCard
              title="Bodega de huevo"
              value={formatPanalesYHuevos(bodegaSaldoTotalHuevos, huevosPorPanal, 'panales', false)}
              subtitle={`${formatInteger(bodegaSaldoTotalHuevos)} huevos · Alim: ${formatNumber(saldoAlimentoActualKg, 0)} kg`}
              guideLine={`Alimento: ${formatNumber(saldoAlimentoActualBultos, 1)} bultos disp.`}
            />
          </div>

          {/* Gráficas */}
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-display text-base font-extrabold text-[#3B2314] dark:text-[#FFF4E2]">
                Curvas semanales ({lote.lineaGenetica})
              </h2>
              <div className="inline-flex rounded-full border border-[#DCC3A1] bg-[#FFFDF7] p-1 dark:border-[#5C402D] dark:bg-[#33231A]">
                {(['produccion', 'levante', 'todo'] as const).map((sc) => (
                  <button
                    key={sc}
                    type="button"
                    onClick={() => setChartScope(sc)}
                    className={`min-h-[38px] rounded-full px-3.5 text-xs font-bold transition-colors ${
                      chartScope === sc
                        ? 'bg-[#C8372D] text-white'
                        : 'text-[#6B4A2E] dark:text-[#DFC5A6]'
                    }`}
                  >
                    {sc === 'produccion' ? 'Producción' : sc === 'levante' ? 'Levante' : 'Todo'}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              <SimpleLineChart
                title="% Producción real vs Guía"
                unit="%"
                decimals={1}
                data={prodChartData}
                realColor={FARM_CHART_COLORS.ingresos}
                guideColor={FARM_CHART_COLORS.guia}
                emptyMessage="Registra días desde la semana 19 para graficar postura."
              />
              <SimpleLineChart
                title="% Mortalidad acumulada vs Guía"
                unit="%"
                decimals={2}
                data={mortChartData}
                realColor={FARM_CHART_COLORS.costos}
                guideColor={FARM_CHART_COLORS.guia}
              />
              <SimpleLineChart
                title="Consumo alimento (g/ave/día) vs Guía"
                unit="g"
                decimals={1}
                data={consumoChartData}
                realColor={FARM_CHART_COLORS.yema}
                guideColor={FARM_CHART_COLORS.guia}
              />
              {isAdmin && costoHuevoChartData.length > 0 ? (
                <SimpleLineChart
                  title="Costo por huevo semanal (COP)"
                  unit="COP"
                  decimals={0}
                  data={costoHuevoChartData}
                  realColor={FARM_CHART_COLORS.real}
                  guideColor={FARM_CHART_COLORS.guia}
                />
              ) : (
                <SimpleLineChart
                  title="Peso promedio del huevo (g) vs Guía"
                  unit="g"
                  decimals={1}
                  data={pesoHuevoChartData}
                  realColor={FARM_CHART_COLORS.ingresos}
                  guideColor={FARM_CHART_COLORS.guia}
                />
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
};
