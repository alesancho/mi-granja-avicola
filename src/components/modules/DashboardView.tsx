import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CalendarCheck,
  CheckCircle2,
  Clock,
  Cloud,
  Egg,
  FileSpreadsheet,
  PackagePlus,
  Repeat,
  Wheat,
} from 'lucide-react';
import { FARM_CHART_COLORS, FARM_UI } from '../../theme/farmTheme';
import {
  AlertaProductiva,
  AlertasConfig,
  CategoriaGastoConfig,
  ClienteHuevo,
  FASE_CONCENTRADO_LABELS,
  GastoRecurrente,
  GuiaGeneticaCustom,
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
  ConcentradoBodegaEstado,
  CostoProduccionCalculado,
  HuevoEnvejecidoAlerta,
  LevanteDiaCalculado,
  LevanteSemanaResumen,
  ManejoSanitarioCalculado,
  ProduccionDiaCalculado,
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
import { AlertaPosturaCard } from './AlertaPosturaCard';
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
  saldoAlimentoActualKg?: number;
  saldoAlimentoActualBultos?: number;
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
  levanteDias: LevanteDiaCalculado[];
  produccionDias: ProduccionDiaCalculado[];
  levanteSemanas: LevanteSemanaResumen[];
  produccionSemanas: ProduccionSemanaResumen[];
  guiasCustom: GuiaGeneticaCustom[];
  alertasLote: AlertaProductiva[];
  alertasConfig: AlertasConfig;
  porVerificarCount: number;
  faltaAlimentoHoy: boolean;
  recogidasHoyParcial: boolean;
  onToggleAlertaChecklist: (alertaId: string, itemKey: string) => Promise<void>;
  onAtenderAlerta: (
    alertaId: string,
    payload: { accionTomada: string; accionFecha: string; accionResponsable: string }
  ) => Promise<void>;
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
  concentradoEstado: ConcentradoBodegaEstado;
  gastosSemanaCOP: number;
  pendientesRevisionGastosCount: number;
  gastosRecurrentesVencidos: GastoRecurrente[];
  categoriasGastoConfig: CategoriaGastoConfig[];
  onOpenNuevaEntradaConcentrado: (productoId?: string | null) => void;
  onRegistrarGastoRecurrente: (rec: GastoRecurrente) => void;
  onOpenGastos: () => void;
  onGoToTab: (tab: NavTabPrincipal, subMas?: SubVistaMas) => void;
  onDownloadExcel: () => void;
  cloudHistoryLoaded?: boolean;
  isBodegaSyncReady?: boolean;
  loadingFullHistory?: boolean;
  onLoadFullHistory?: () => Promise<unknown>;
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
  levanteDias,
  produccionDias,
  levanteSemanas,
  produccionSemanas,
  guiasCustom,
  alertasLote,
  alertasConfig,
  porVerificarCount,
  faltaAlimentoHoy,
  recogidasHoyParcial,
  onToggleAlertaChecklist,
  onAtenderAlerta,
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
  concentradoEstado,
  gastosSemanaCOP,
  pendientesRevisionGastosCount,
  gastosRecurrentesVencidos,
  categoriasGastoConfig,
  onOpenNuevaEntradaConcentrado,
  onRegistrarGastoRecurrente,
  onOpenGastos,
  onGoToTab,
  onDownloadExcel,
  cloudHistoryLoaded = true,
  isBodegaSyncReady = true,
  loadingFullHistory = false,
  onLoadFullHistory,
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
              <p className="text-[13px] font-extrabold uppercase tracking-wide text-[#1F4A2A] dark:text-[#7CD481]">
                {getGreetingByHour(lote.razonSocial)}
              </p>
              <h1 className="font-display mt-0.5 text-xl font-extrabold text-[#2B1D10] dark:text-[#FFF8EC]">
                Inicio — {lote.numeroLote}
              </h1>
              <p className="text-[13px] font-medium text-[#5E4630] dark:text-[#DFCEB4]">
                {lote.lineaGenetica} · Galpón {lote.numeroGalpon} ·{' '}
                {getClimaFromAltitud(lote.altitud)}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <HelpButton
              title="Inicio del lote"
              body="Aquí ves cómo va tu granja hoy y semana por semana frente a la guía genética. Verde bosque significa dentro de la meta, amarillo yema alerta leve y rojo atención urgente. Toca 'Registrar' para anotar los datos del galpón."
            />
            <button
              type="button"
              onClick={() => onGoToTab('mas', 'bodega')}
              className={`${FARM_UI.btnSecondary} min-h-[48px] px-4 text-[13px]`}
            >
              <Egg className="h-4 w-4 text-[#F2A81D]" strokeWidth={2} />
              Huevos en bodega
            </button>
            {isAdmin && (
              <button
                type="button"
                onClick={onDownloadExcel}
                className={`${FARM_UI.btnSecondary} min-h-[48px] px-4 text-[13px]`}
              >
                <FileSpreadsheet className="h-4 w-4 text-[#1F4A2A] dark:text-[#7CD481]" strokeWidth={2} />
                Excel
              </button>
            )}
            <button
              type="button"
              onClick={() => onGoToTab('registrar')}
              className={`${FARM_UI.btnPrimary} min-h-[48px] px-5 text-[13px]`}
            >
              Registrar hoy
              <ArrowRight className="h-4 w-4" strokeWidth={2} />
            </button>
          </div>
        </div>
      </div>

      {/* Alertas productivas (caída de postura, bajo guía, consumo alimento o mortalidad alta) */}
      <AlertaPosturaCard
        lote={lote}
        activeUser={activeUser}
        alertasLote={alertasLote}
        produccionDias={produccionDias}
        levanteDias={levanteDias}
        guiasCustom={guiasCustom}
        alertasConfig={alertasConfig}
        onToggleChecklist={onToggleAlertaChecklist}
        onAtenderAlerta={onAtenderAlerta}
      />

      {/* Insignia "Por verificar" (> 100 % aves vivas) + recordatorio discreto de alimento */}
      {porVerificarCount > 0 && (
        <div className={`${FARM_UI.alertDanger} flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-[13px]`}>
          <div className="flex items-center gap-2 font-extrabold">
            <AlertTriangle className="h-4 w-4 shrink-0" strokeWidth={2} />
            <span>
              Por verificar: {porVerificarCount} recogida(s) superan las aves vivas del lote.
              Excluido de alertas hasta confirmar o corregir.
            </span>
          </div>
          <button
            type="button"
            onClick={() => onGoToTab('registrar')}
            className="min-h-[44px] rounded-full bg-[#B3261E] px-4 font-extrabold text-white hover:bg-[#931E17]"
          >
            Revisar en Registrar
          </button>
        </div>
      )}

      {faltaAlimentoHoy && (
        <div className={`${FARM_UI.alertWarning} flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 text-[13px]`}>
          <span className="flex items-center gap-2 font-semibold">
            <Wheat className="h-4 w-4 shrink-0" strokeWidth={2} />
            Falta registrar el alimento de hoy en {lote.numeroLote}
          </span>
          <button
            type="button"
            onClick={() => onGoToTab('registrar')}
            className="min-h-[44px] px-2 font-extrabold text-[#1F4A2A] hover:underline dark:text-[#7CD481]"
          >
            Registrar alimento
          </button>
        </div>
      )}

      {/* Tarjeta destacada: Cierre del día */}
      <div
        className={`flex flex-wrap items-center justify-between gap-3 rounded-[16px] border px-4 py-3.5 ${
          cierreConfirmadoHoy
            ? 'border-[#2E7D32]/40 bg-[#EAF5EB] text-[#1F4A2A] dark:border-[#7CD481]/40 dark:bg-[#1B341E] dark:text-[#A8E6AC]'
            : recordarCierreAhora || cierreEstadoHoy.diasSinCierreConfirmado.length > 0
            ? 'border-[#E5B85C] bg-[#FFF1D6] text-[#2B1D10] shadow-sm dark:border-[#F5B536] dark:bg-[#3D290D] dark:text-[#FFF8EC]'
            : 'border-[#E8D9B8] bg-[#FFFFFF] text-[#2B1D10] dark:border-[#4A3625] dark:bg-[#261B12] dark:text-[#FFF8EC]'
        }`}
      >
        <div className="flex items-start gap-2.5">
          {cierreConfirmadoHoy ? (
            <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-[#2E7D32] dark:text-[#7CD481]" strokeWidth={2} />
          ) : (
            <Clock className="mt-0.5 h-5 w-5 shrink-0 text-[#8A5300] dark:text-[#F5B536]" strokeWidth={2} />
          )}
          <div>
            <p className="font-display text-sm font-extrabold">
              {cierreConfirmadoHoy
                ? `Cierre del día confirmado (${formatDateCO(cierreEstadoHoy.fecha)})`
                : recordarCierreAhora
                ? `Hora del Cierre del día (desde ${horaRecordatorioCierre})`
                : 'Cierre del día y cuadre de bodega'}
            </p>
            <p className="text-[13px] opacity-90">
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
          className={cierreConfirmadoHoy ? `${FARM_UI.btnSecondary} min-h-[48px] px-4 text-[14px]` : `${FARM_UI.btnPrimary} min-h-[48px] px-4 text-[14px]`}
        >
          <CalendarCheck className="h-4 w-4" strokeWidth={2} />
          {isAdmin
            ? cierreConfirmadoHoy
              ? 'Ver cierre y WhatsApp'
              : 'Hacer Cierre del día'
            : cierreConfirmadoHoy
            ? 'Ver resumen del día'
            : 'Ver cuadre de bodega'}
        </button>
      </div>

      {/* Selector de semana si hay datos */}
      {availableWeeks.length > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          <label
            htmlFor="week-selector"
            className="text-[13px] font-bold text-[#5E4630] dark:text-[#DFCEB4]"
          >
            Semana mostrada:
          </label>
          <select
            id="week-selector"
            value={activeWeek}
            onChange={(e) => setSelectedWeek(Number(e.target.value))}
            className={`${FARM_UI.input} w-auto px-3.5 text-sm font-bold tabular-nums`}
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
        concentradoEstado.alertaFarmPocosDias ||
        concentradoEstado.alertaStockMinimoCount > 0 ||
        (isAdmin && concentradoEstado.comprasPrecioPendienteTotal > 0) ||
        (isAdmin && gastosRecurrentesVencidos.length > 0) ||
        huevosEnvejecidos.length > 0 ||
        sanitariasUrgentes.length > 0 ||
        stockAlertas.length > 0 ||
        clasificacionesConAlertaNegativa.length > 0 ||
        missingLevanteDates.length > 0 ||
        missingProduccionDates.length > 0 ||
        (isAdmin && backupDue)) && (
        <div className="space-y-2">
          {concentradoEstado.alertaFarmPocosDias && (
            <div className={`${FARM_UI.alertDanger} flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-[13px]`}>
              <div className="flex items-center gap-2 font-bold">
                <AlertTriangle className="h-4 w-4 shrink-0" strokeWidth={2} />
                ¡Alerta crítica! Concentrado alcanza para{' '}
                {formatNumber(concentradoEstado.diasAutonomiaFarm ?? 0, 1)} días (&lt; 3 días)
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={() => onGoToTab('mas', 'concentrado')}
                  className="min-h-[44px] font-extrabold underline"
                >
                  Ver Bodega de concentrado
                </button>
                <button
                  type="button"
                  onClick={() => onOpenNuevaEntradaConcentrado()}
                  className="min-h-[44px] rounded-full bg-[#B3261E] px-4 font-extrabold text-white hover:bg-[#931E17]"
                >
                  Recibir concentrado
                </button>
              </div>
            </div>
          )}

          {concentradoEstado.alertaStockMinimoCount > 0 && (
            <div className={`${FARM_UI.alertWarning} flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-[13px]`}>
              <div className="flex items-center gap-2 font-bold">
                <AlertTriangle className="h-4 w-4 shrink-0" strokeWidth={2} />
                Concentrado bajo el mínimo:{' '}
                {concentradoEstado.productos
                  .filter((p) => p.alertaStockMinimo)
                  .map((p) => `${p.producto.nombre} (${formatNumber(p.saldoBultos, 1)} bultos)`)
                  .join(' · ')}
              </div>
              <button
                type="button"
                onClick={() => onOpenNuevaEntradaConcentrado()}
                className="min-h-[44px] font-extrabold underline"
              >
                Recibir concentrado
              </button>
            </div>
          )}

          {isAdmin && concentradoEstado.comprasPrecioPendienteTotal > 0 && (
            <div className={`${FARM_UI.alertWarning} flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-[13px]`}>
              <div className="flex items-center gap-2 font-bold">
                <Clock className="h-4 w-4 shrink-0" strokeWidth={2} />
                {concentradoEstado.comprasPrecioPendienteTotal} compra(s) de concentrado con Precio pendiente
              </div>
              <button
                type="button"
                onClick={() => onGoToTab('mas', 'concentrado')}
                className="min-h-[44px] font-extrabold underline"
              >
                Completar precio
              </button>
            </div>
          )}

          {isAdmin && gastosRecurrentesVencidos.length > 0 && (
            <div className="space-y-2">
              {gastosRecurrentesVencidos.map((rec) => {
                const catNombre =
                  categoriasGastoConfig.find((c) => c.id === rec.categoriaId)?.nombre ??
                  rec.categoriaId;
                return (
                  <div
                    key={rec.id}
                    className={`${FARM_UI.alertWarning} flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-[13px]`}
                  >
                    <div className="flex items-center gap-2 font-bold">
                      <Repeat className="h-4 w-4 shrink-0" strokeWidth={2} />
                      Gasto recurrente pendiente ({catNombre}):{' '}
                      {rec.descripcion || rec.nombrePersonalizado || catNombre} ·{' '}
                      <span className="tabular-nums">{formatCOP(rec.valorCOP)}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={onOpenGastos}
                        className="min-h-[44px] font-bold underline"
                      >
                        Ver gastos
                      </button>
                      <button
                        type="button"
                        onClick={() => onRegistrarGastoRecurrente(rec)}
                        className="min-h-[44px] rounded-full bg-[#1F4A2A] px-4 font-extrabold text-white hover:bg-[#173A21]"
                      >
                        Registrar ahora
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
          {cierreEstadoHoy.diasSinCierreConfirmado.length > 0 && (
            <div className={`${FARM_UI.alertWarning} flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-[13px]`}>
              <div className="flex items-center gap-2 font-bold">
                <AlertTriangle className="h-4 w-4 shrink-0" strokeWidth={2} />
                Día sin cierre confirmado: {cierreEstadoHoy.diasSinCierreConfirmado.length} día(s) anterior(es) con saldo trasladado automáticamente.
              </div>
              <button
                type="button"
                onClick={() => onGoToTab('mas', 'cierre')}
                className="min-h-[44px] font-extrabold underline"
              >
                Confirmar cierre
              </button>
            </div>
          )}

          {huevosEnvejecidos.length > 0 && (
            <div className={`${FARM_UI.alertWarning} flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-[13px]`}>
              <div className="flex items-center gap-2 font-bold">
                <AlertTriangle className="h-4 w-4 shrink-0" strokeWidth={2} />
                Huevos con más de {diasAlertaVejezHuevo} días en bodega:{' '}
                {huevosEnvejecidos
                  .slice(0, 3)
                  .map(
                    (h) =>
                      `${h.label} (${formatPanalesYHuevos(h.cantidadHuevos, huevosPorPanal, 'panales', false)}, ${h.diasEnBodega} días)`
                  )
                  .join(' · ')}
              </div>
              <button
                type="button"
                onClick={() => onGoToTab('mas', 'bodega')}
                className="min-h-[44px] font-extrabold underline"
              >
                Ver Bodega de huevo
              </button>
            </div>
          )}
          {conflictCount > 0 && (
            <div className={`${FARM_UI.alertDanger} flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-[13px]`}>
              <div className="flex items-center gap-2 font-bold">
                <AlertTriangle className="h-4 w-4 shrink-0" strokeWidth={2} />
                Hay {conflictCount} conflicto(s) de sincronización por revisar.
              </div>
              <button
                type="button"
                onClick={() => onGoToTab('mas', 'conflictos')}
                className="min-h-[44px] font-extrabold underline"
              >
                Resolver
              </button>
            </div>
          )}

          {sanitariasUrgentes.length > 0 && (
            <div className={`${FARM_UI.alertWarning} flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-[13px]`}>
              <div className="flex items-center gap-2 font-bold">
                <AlertTriangle className="h-4 w-4 shrink-0" strokeWidth={2} />
                Vacuna / manejo próximo o vencido: {sanitariasUrgentes[0].raw.descripcion} (
                {formatDateCO(sanitariasUrgentes[0].fechaProgramada)})
              </div>
              <button
                type="button"
                onClick={() => onGoToTab('mas', 'manejos')}
                className="min-h-[44px] font-extrabold underline"
              >
                Ver calendario
              </button>
            </div>
          )}

          {stockAlertas.length > 0 && (
            <div className={`${FARM_UI.alertWarning} flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-[13px]`}>
              <div className="flex items-center gap-2 font-bold">
                <AlertTriangle className="h-4 w-4 shrink-0" strokeWidth={2} />
                Stock bajo: {stockAlertas.map((a) => `${a.nombre} (${a.saldo})`).join(', ')}
              </div>
              <button
                type="button"
                onClick={() => onGoToTab('mas', 'inventarios')}
                className="min-h-[44px] font-extrabold underline"
              >
                Inventarios
              </button>
            </div>
          )}

          {isBodegaSyncReady && clasificacionesConAlertaNegativa.length > 0 && (
            <div className={`${FARM_UI.alertDanger} flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-[13px]`}>
              <div className="flex items-center gap-2 font-bold">
                <AlertTriangle className="h-4 w-4 shrink-0" strokeWidth={2} />
                {clasificacionesConAlertaNegativa.length} día(s) con huevo sin clasificar negativo.
              </div>
              <button
                type="button"
                onClick={() => onGoToTab('registrar')}
                className="min-h-[44px] font-extrabold underline"
              >
                Revisar
              </button>
            </div>
          )}

          {(missingLevanteDates.length > 0 || missingProduccionDates.length > 0) && (
            <div className={`${FARM_UI.alertWarning} flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-[13px]`}>
              <div className="flex items-center gap-2 font-bold">
                <AlertTriangle className="h-4 w-4 shrink-0" strokeWidth={2} />
                Días sin registrar: {missingLevanteDates.length + missingProduccionDates.length}
              </div>
              <button
                type="button"
                onClick={() => onGoToTab('registrar')}
                className="min-h-[44px] font-extrabold underline"
              >
                Completar
              </button>
            </div>
          )}

          {isAdmin && backupDue && (
            <div className={`${FARM_UI.alertWarning} flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-[13px]`}>
              <span className="font-bold">Hace 7 días que no descargas un respaldo.</span>
              <button
                type="button"
                onClick={() => onGoToTab('mas', 'respaldo')}
                className="min-h-[44px] font-extrabold text-[#2B1D10] underline dark:text-[#FFF8EC]"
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

      {/* Tarjeta fija: Concentrado en bodega (separada de Bodega de huevo, visible para Operario y Admin sin precios) */}
      <div className={`${FARM_UI.card} p-4 sm:p-5`}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-[#EAF5EB] text-[#1F4A2A] dark:bg-[#1B341E] dark:text-[#7CD481]">
              <Wheat className="h-5 w-5" strokeWidth={2} />
            </div>
            <div>
              <h2 className="font-display text-base font-extrabold text-[#2B1D10] dark:text-[#FFF8EC]">
                Concentrado en bodega
              </h2>
              <p className="text-[13px] text-[#5E4630] dark:text-[#DFCEB4]">
                Saldo total granja:{' '}
                <strong className="tabular-nums text-[#2B1D10] dark:text-[#FFF8EC]">
                  {formatNumber(concentradoEstado.totalSaldoBultos, 1)} bultos
                </strong>{' '}
                ({formatNumber(concentradoEstado.totalSaldoKg, 0)} kg)
                {concentradoEstado.diasAutonomiaFarm !== null && (
                  <>
                    {' · '}
                    <span
                      className={`font-extrabold ${
                        concentradoEstado.diasAutonomiaFarm < 3
                          ? 'text-[#B3261E] dark:text-[#F27C74]'
                          : 'text-[#2E7D32] dark:text-[#7CD481]'
                      }`}
                    >
                      alcanza para {formatNumber(concentradoEstado.diasAutonomiaFarm, 1)} días
                    </span>
                  </>
                )}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => onGoToTab('mas', 'concentrado')}
              className={FARM_UI.btnSecondary}
            >
              <Wheat className="h-5 w-5 text-[#1F4A2A] dark:text-[#7CD481]" strokeWidth={2} />
              Bodega de concentrado
            </button>
            <button
              type="button"
              onClick={() => onOpenNuevaEntradaConcentrado()}
              className={FARM_UI.btnGreenOutline}
            >
              <PackagePlus className="h-6 w-6 shrink-0" strokeWidth={2} />
              <span>Recibir concentrado</span>
            </button>
          </div>
        </div>

        {concentradoEstado.productos.length === 0 ? (
          <p className="mt-3 text-[13px] text-[#5E4630] dark:text-[#DFCEB4]">
            Aún no hay productos de concentrado creados. Toca &ldquo;Bodega de concentrado&rdquo; o &ldquo;Recibir concentrado&rdquo; para comenzar.
          </p>
        ) : (
          <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
            {concentradoEstado.productos.map((item) => {
              const dotColor = item.alertaPocosDias || item.saldoNegativo
                ? 'bg-[#B3261E]'
                : item.alertaStockMinimo
                ? 'bg-[#F2A81D]'
                : 'bg-[#2E7D32]';
              return (
                <div
                  key={item.producto.id}
                  className="flex items-center justify-between gap-2 rounded-2xl border border-[#E8D9B8] bg-[#FFFDF7] px-3.5 py-2.5 dark:border-[#4A3625] dark:bg-[#1A120B]"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${dotColor}`} />
                      <p className="truncate text-[13px] font-extrabold text-[#2B1D10] dark:text-[#FFF8EC]">
                        {item.producto.nombre}
                      </p>
                    </div>
                    <p className="mt-0.5 text-[13px] text-[#5E4630] dark:text-[#DFCEB4]">
                      {FASE_CONCENTRADO_LABELS[item.producto.fase]} · {item.producto.kgPorBulto} kg/bulto
                    </p>
                  </div>
                  <div className="shrink-0 text-right">
                    <p className="tabular-nums text-[13px] font-extrabold text-[#2B1D10] dark:text-[#FFF8EC]">
                      {formatNumber(item.saldoBultos, 1)} bultos
                    </p>
                    <p className="tabular-nums text-[13px] text-[#5E4630] dark:text-[#DFCEB4]">
                      {formatNumber(item.saldoKg, 0)} kg
                      {item.diasAutonomia !== null
                        ? ` · ${formatNumber(item.diasAutonomia, 1)} d`
                        : ''}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {availableWeeks.length === 0 ? (
        <div className={`${FARM_UI.card} flex flex-col items-center p-8 text-center`}>
          <HenNestIllustration className="h-32 w-40" />
          <h2 className="font-display mt-3 text-lg font-extrabold text-[#2B1D10] dark:text-[#FFF8EC]">
            Nido listo para empezar
          </h2>
          <p className="mx-auto mt-2 max-w-md text-sm text-[#5E4630] dark:text-[#DFCEB4]">
            Aún no hay días registrados en {lote.numeroLote}. Toca el botón Registrar abajo o aquí para anotar el primer día.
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
              title={
                isProdStage && activeWeek === edadSemanasHoy && recogidasHoyParcial
                  ? '% Postura vs guía (parcial)'
                  : '% Postura vs guía'
              }
              value={isProdStage ? formatPercent(prodWeek.pctProduccionPonderado, 1) : '-'}
              subtitle={
                isProdStage && prodWeek.diferenciaPuntosProd !== null
                  ? `Dif: ${prodWeek.diferenciaPuntosProd >= 0 ? '+' : ''}${formatNumber(
                      prodWeek.diferenciaPuntosProd,
                      1
                    )} pts${activeWeek === edadSemanasHoy && recogidasHoyParcial ? ' · día en curso' : ''}`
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

                <MetricCard
                  title="Gastos de la semana"
                  value={formatCOP(gastosSemanaCOP)}
                  subtitle={
                    pendientesRevisionGastosCount > 0
                      ? `${pendientesRevisionGastosCount} pendiente(s) de revisión`
                      : 'Últimos 7 días · Toda la granja'
                  }
                  guideLine="Ver detalle en Dinero → Gastos"
                />
              </>
            )}

            <MetricCard
              title="Bodega de huevo"
              value={formatPanalesYHuevos(bodegaSaldoTotalHuevos, huevosPorPanal, 'panales', false)}
              subtitle={`${formatInteger(bodegaSaldoTotalHuevos)} huevos · Bodega única`}
              guideLine="Ver detalle en Más → Bodega de huevo"
            />
          </div>

          {/* Gráficas */}
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="font-display text-base font-extrabold text-[#2B1D10] dark:text-[#FFF8EC]">
                  Curvas semanales ({lote.lineaGenetica})
                </h2>
                {!cloudHistoryLoaded && onLoadFullHistory && (
                  <button
                    type="button"
                    disabled={loadingFullHistory}
                    onClick={() => void onLoadFullHistory()}
                    className={`${FARM_UI.btnSecondary} !min-h-[44px] !px-3.5 text-[13px]`}
                  >
                    <Cloud className="h-4 w-4 text-[#1F4A2A] dark:text-[#7CD481]" strokeWidth={2} />
                    {loadingFullHistory ? 'Cargando historial...' : 'Ver historial completo (>14 días)'}
                  </button>
                )}
              </div>
              <div className="inline-flex rounded-[14px] border border-[#E8D9B8] bg-[#FFFFFF] p-1 dark:border-[#4A3625] dark:bg-[#261B12]">
                {(['produccion', 'levante', 'todo'] as const).map((sc) => (
                  <button
                    key={sc}
                    type="button"
                    onClick={() => setChartScope(sc)}
                    className={`min-h-[44px] rounded-[10px] px-3.5 text-[13px] font-bold transition-colors ${
                      chartScope === sc
                        ? 'bg-[#1F4A2A] text-white dark:bg-[#2B6A3B]'
                        : 'text-[#5E4630] dark:text-[#DFCEB4]'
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
