import React, { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { FileText, Pencil, Share2, Trash2 } from 'lucide-react';
import { FARM_CHART_COLORS, FARM_UI } from '../../theme/farmTheme';
import {
  ClienteHuevo,
  CobroAbono,
  HistorialCambio,
  Lote,
  MetodoCosteoHuevo,
  OtraSalidaHuevo,
  RegistroDiarioProduccion,
  VentaHuevo,
  VentaLoteAsignacion,
} from '../../types/farm';
import {
  CostoProduccionCalculado,
  ProduccionDiaCalculado,
  VentaHuevoCalculada,
  VentaSemanaResumen,
  computeResumenDinero,
  computeVentasEstado,
  formatRegistroAutoria,
  getCalidadLabel,
  getDiaVida,
  getSemanaVida,
  isPendienteNumero,
} from '../../utils/calculations';
import { formatCOP, formatDateCO, formatInteger, formatPercent, todayISO } from '../../utils/formatters';
import { ConfirmModal } from '../ui/ConfirmModal';
import { HenNestIllustration, QualityEggChip } from '../ui/FarmIllustrations';
import { HorizontalScrollTable } from '../ui/HorizontalScrollTable';
import { HelpButton } from '../ui/TutorialModal';

interface VentasResumenViewProps {
  activeLote: Lote;
  lotes: Lote[];
  ventas: VentaHuevo[];
  abonos: CobroAbono[];
  clientes: ClienteHuevo[];
  otrasSalidas: OtraSalidaHuevo[];
  produccionDias: ProduccionDiaCalculado[];
  costosProduccionCalculados: CostoProduccionCalculado[];
  ventasYBalance: VentaSemanaResumen[];
  allProduccionRaw: RegistroDiarioProduccion[];
  diasAlertaCobro: number;
  metodoCosteoHuevo?: MetodoCosteoHuevo;
  farmWeightedAvgCostCOP?: number | null;
  asignacionesPorVentaId?: Record<string, VentaLoteAsignacion[]>;
  isAdmin?: boolean;
  historialPorRegistro?: Record<string, HistorialCambio[]>;
  onOpenFactura: (ventaId: string) => void;
  onShareFacturaPng: (vc: VentaHuevoCalculada) => void;
  onCompletarValorVenta?: (venta: VentaHuevo) => void;
  onDeleteOtraSalida?: (id: string) => void;
}

type FiltroPeriodo = 'dia' | 'semana' | 'mes' | 'todo';

export const VentasResumenView: React.FC<VentasResumenViewProps> = ({
  activeLote,
  lotes,
  ventas,
  abonos,
  clientes,
  otrasSalidas,
  produccionDias,
  costosProduccionCalculados,
  ventasYBalance,
  allProduccionRaw,
  diasAlertaCobro,
  metodoCosteoHuevo = 'peps_lote',
  farmWeightedAvgCostCOP = null,
  asignacionesPorVentaId,
  isAdmin = true,
  historialPorRegistro,
  onOpenFactura,
  onShareFacturaPng,
  onCompletarValorVenta,
  onDeleteOtraSalida,
}) => {
  const hoy = todayISO();
  const [periodo, setPeriodo] = useState<FiltroPeriodo>('todo');
  const [loteScope, setLoteScope] = useState<'activo' | 'todos'>('todos');
  const [soloPendienteValor, setSoloPendienteValor] = useState(false);
  const [fechaDia, setFechaDia] = useState(hoy);
  const [mesFiltro, setMesFiltro] = useState(hoy.slice(0, 7));
  const [deleteOtraTarget, setDeleteOtraTarget] = useState<OtraSalidaHuevo | null>(null);

  const ventasEstadoAll = useMemo(
    () =>
      computeVentasEstado(ventas, abonos, hoy, diasAlertaCobro, {
        includeAnuladas: true,
      }),
    [ventas, abonos, hoy, diasAlertaCobro]
  );

  const ventasValidasAll = useMemo(
    () => ventasEstadoAll.filter((v) => !v.anulada),
    [ventasEstadoAll]
  );

  // Rango de fechas según el filtro elegido
  const latestSaleDate =
    ventasValidasAll.length > 0 ? ventasValidasAll[0].raw.fecha : hoy;

  const matchesFechaFiltro = (f: string): boolean => {
    if (periodo === 'dia') return f === fechaDia;
    if (periodo === 'mes') return f.slice(0, 7) === mesFiltro;
    if (periodo === 'semana') {
      const refDate = fechaDia || latestSaleDate;
      const semRef = getSemanaVida(getDiaVida(activeLote.fechaNacimiento, refDate));
      const semF = getSemanaVida(getDiaVida(activeLote.fechaNacimiento, f));
      if (loteScope === 'activo') return semF === semRef;
      const dRef = new Date(`${refDate}T00:00:00`).getTime();
      const dF = new Date(`${f}T00:00:00`).getTime();
      const diffDays = (dRef - dF) / (1000 * 60 * 60 * 24);
      return diffDays >= 0 && diffDays < 7;
    }
    return true;
  };

  const pendientesValorCount = useMemo(
    () => ventasValidasAll.filter((v) => v.raw.valorPendiente).length,
    [ventasValidasAll]
  );

  const ventasFiltradas = useMemo(() => {
    return ventasEstadoAll.filter((vc) => {
      if (loteScope === 'activo') {
        const asigs = asignacionesPorVentaId?.[vc.raw.id] ?? [];
        const assignedToActive = asigs.some((a) => a.loteId === activeLote.id);
        if (vc.raw.loteId !== activeLote.id && !assignedToActive) return false;
      }
      if (soloPendienteValor && (!vc.raw.valorPendiente || vc.anulada)) return false;
      return matchesFechaFiltro(vc.raw.fecha);
    });
  }, [ventasEstadoAll, loteScope, soloPendienteValor, activeLote, asignacionesPorVentaId, periodo, fechaDia, mesFiltro, latestSaleDate]);

  const abonosEnPeriodo = useMemo(() => {
    return abonos.filter((ab) => {
      if (ab.eliminadoEn) return false;
      if (loteScope === 'activo') {
        const asigs = asignacionesPorVentaId?.[ab.ventaId] ?? [];
        const assignedToActive = asigs.some((a) => a.loteId === activeLote.id);
        if (ab.loteId !== activeLote.id && !assignedToActive) return false;
      }
      return matchesFechaFiltro(ab.fecha);
    });
  }, [abonos, loteScope, activeLote, asignacionesPorVentaId, periodo, fechaDia, mesFiltro, latestSaleDate]);

  const ventasAnuladasIds = useMemo(
    () => new Set(ventasEstadoAll.filter((v) => v.anulada).map((v) => v.raw.id)),
    [ventasEstadoAll]
  );

  const prodDiasFiltrados = useMemo(() => {
    if (loteScope === 'activo') {
      return produccionDias.filter((p) => {
        if (periodo === 'dia') return p.raw.fecha === fechaDia;
        if (periodo === 'mes') return p.raw.fecha.slice(0, 7) === mesFiltro;
        if (periodo === 'semana') {
          const semRef = getSemanaVida(getDiaVida(activeLote.fechaNacimiento, fechaDia));
          return p.semana === semRef;
        }
        return true;
      });
    }
    return allProduccionRaw
      .filter((r) => !r.eliminadoEn && r.descarteCantidad > 0)
      .filter((r) => {
        if (periodo === 'dia') return r.fecha === fechaDia;
        if (periodo === 'mes') return r.fecha.slice(0, 7) === mesFiltro;
        return true;
      })
      .map((r) => ({
        raw: r,
        diaVida: 0,
        semana: 0,
        saldoAvesInicio: 0,
        saldoAvesFin: 0,
        consumoKg: 0,
        consumoBultos: 0,
        entradaKg: 0,
        trasladoKg: 0,
        saldoAlimentoKg: 0,
        saldoAlimentoBultos: 0,
        pctProduccionDiaria: null,
        gAveDia: null,
        mlAguaAveDia: null,
        relacionAguaAlimento: null,
        ingresoDescarte: r.descarteCantidad * r.descartePrecioPromedio,
        costoAlimentoDiaCOP: 0,
      }));
  }, [loteScope, produccionDias, allProduccionRaw, periodo, fechaDia, mesFiltro, activeLote.fechaNacimiento]);

  const useFarmAvgCost =
    loteScope === 'todos' || metodoCosteoHuevo === 'promedio_granja';

  const resumen = useMemo(
    () =>
      computeResumenDinero(
        ventasFiltradas,
        clientes,
        prodDiasFiltrados,
        loteScope === 'activo' ? costosProduccionCalculados : [],
        useFarmAvgCost ? farmWeightedAvgCostCOP : undefined,
        abonosEnPeriodo,
        ventasAnuladasIds
      ),
    [
      ventasFiltradas,
      clientes,
      prodDiasFiltrados,
      loteScope,
      costosProduccionCalculados,
      useFarmAvgCost,
      farmWeightedAvgCostCOP,
      abonosEnPeriodo,
      ventasAnuladasIds,
    ]
  );

  // Gráfica de ingresos por semana
  const ingresosSemanaChart = useMemo(() => {
    if (loteScope === 'activo' && ventasYBalance.length > 0) {
      return ventasYBalance.map((v) => ({
        semana: `S${v.semana}`,
        ingresos: Math.round(v.ingresoTotalCOP),
        costos: Math.round(v.costoProduccionCOP),
      }));
    }
    const map = new Map<string, number>();
    for (const vc of ventasFiltradas) {
      if (vc.anulada) continue;
      const loteMatch = lotes.find((l) => l.id === vc.raw.loteId) ?? activeLote;
      const sem = getSemanaVida(getDiaVida(loteMatch.fechaNacimiento, vc.raw.fecha));
      const key = `S${sem}`;
      map.set(key, (map.get(key) ?? 0) + vc.raw.totalCobrarCOP);
    }
    return Array.from(map.entries()).map(([semana, ingresos]) => ({
      semana,
      ingresos: Math.round(ingresos),
      costos: 0,
    }));
  }, [loteScope, ventasYBalance, ventasFiltradas, lotes, activeLote]);

  const barDataCalidad = resumen.porCalidad.map((c) => ({
    calidad: c.label.replace('Segunda · ', '2ª '),
    dinero: c.dineroIngresadoCOP,
  }));

  const otrasSalidasActivas = useMemo(
    () =>
      otrasSalidas
        .filter(
          (o) =>
            !o.eliminadoEn &&
            (loteScope === 'todos' ||
              o.loteId === activeLote.id ||
              !o.loteId ||
              o.loteId === 'GRANJA')
        )
        .sort((a, b) => b.fecha.localeCompare(a.fecha)),
    [otrasSalidas, loteScope, activeLote.id]
  );

  const totalIngresosLote = ventasYBalance.reduce((a, v) => a + v.ingresoTotalCOP, 0);
  const totalCostosProdLote = ventasYBalance.reduce((a, v) => a + v.costoProduccionCOP, 0);
  const balanceAcumLote = totalIngresosLote - totalCostosProdLote;
  const mostrarBalanceGranja = loteScope === 'todos' && farmWeightedAvgCostCOP !== null;
  const balanceMostrado = mostrarBalanceGranja
    ? resumen.totalVendidoCOP +
      resumen.totalDescarteCOP -
      Math.round((farmWeightedAvgCostCOP ?? 0) * resumen.totalHuevosVendidos)
    : balanceAcumLote;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-lg font-extrabold text-[#2B1D10] dark:text-[#FFF8EC]">
            Resumen del dinero ingresado
          </h2>
          <p className="text-[13px] text-[#5E4630] dark:text-[#DFCEB4]">
            Ventas por calidad, clientes, ingresos semanales y balance contra costos
          </p>
        </div>
        <HelpButton
          title="Resumen de Ventas"
          body="Filtra por día, semana, mes o todo el historial y compara el precio promedio de cada calidad contra tu costo por huevo para ver el margen real."
        />
      </div>

      {/* Filtros */}
      <div className={`${FARM_UI.card} flex flex-wrap items-center justify-between gap-2.5 p-3`}>
        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              ['todo', 'Todo'],
              ['mes', 'Mes'],
              ['semana', 'Semana'],
              ['dia', 'Día'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setPeriodo(id)}
              className={`min-h-[44px] rounded-[12px] px-3.5 text-[13px] font-bold transition-colors ${
                periodo === id
                  ? 'bg-[#1F4A2A] text-white dark:bg-[#2B6A3B]'
                  : 'bg-[#FFF8EC] text-[#5E4630] dark:bg-[#1A120B] dark:text-[#DFCEB4]'
              }`}
            >
              {label}
            </button>
          ))}

          {(periodo === 'dia' || periodo === 'semana') && (
            <input
              type="date"
              value={fechaDia}
              onChange={(e) => setFechaDia(e.target.value)}
              className="min-h-[44px] rounded-[12px] border border-[#E8D9B8] bg-[#FFFFFF] px-3 text-[13px] tabular-nums dark:border-[#4A3625] dark:bg-[#1A120B]"
            />
          )}
          {periodo === 'mes' && (
            <input
              type="month"
              value={mesFiltro}
              onChange={(e) => setMesFiltro(e.target.value)}
              className="min-h-[44px] rounded-[12px] border border-[#E8D9B8] bg-[#FFFFFF] px-3 text-[13px] tabular-nums dark:border-[#4A3625] dark:bg-[#1A120B]"
            />
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {pendientesValorCount > 0 && (
            <button
              type="button"
              onClick={() => setSoloPendienteValor((v) => !v)}
              className={`min-h-[44px] rounded-[12px] border px-3.5 text-[13px] font-bold transition-colors ${
                soloPendienteValor
                  ? 'border-[#F2A81D] bg-[#F2A81D] text-[#2B1D10]'
                  : 'border-[#E5B85C] bg-[#FFF1D6] text-[#8A5300] dark:border-[#F5B536]/60 dark:bg-[#3D290D] dark:text-[#FFD27D]'
              }`}
            >
              Pendiente valor ({pendientesValorCount})
            </button>
          )}
          <div className="inline-flex rounded-[14px] border border-[#E8D9B8] bg-[#FFF8EC] p-1 dark:border-[#4A3625] dark:bg-[#1A120B]">
            <button
              type="button"
              onClick={() => setLoteScope('activo')}
              className={`min-h-[44px] rounded-[10px] px-3.5 text-[13px] font-bold ${
                loteScope === 'activo'
                  ? 'bg-[#2B1D10] text-[#FFFFFF] dark:bg-[#F2A81D] dark:text-[#2B1D10]'
                  : 'text-[#5E4630] dark:text-[#DFCEB4]'
              }`}
            >
              {activeLote.numeroLote}
            </button>
            <button
              type="button"
              onClick={() => setLoteScope('todos')}
              className={`min-h-[44px] rounded-[10px] px-3.5 text-[13px] font-bold ${
                loteScope === 'todos'
                  ? 'bg-[#2B1D10] text-[#FFFFFF] dark:bg-[#F2A81D] dark:text-[#2B1D10]'
                  : 'text-[#5E4630] dark:text-[#DFCEB4]'
              }`}
            >
              Toda la granja
            </button>
          </div>
        </div>
      </div>

      {/* Tarjetas principales */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className={`${FARM_UI.card} p-4`}>
          <p className="text-[13px] font-bold text-[#5E4630] dark:text-[#DFCEB4]">Total vendido</p>
          <p className="font-display mt-1 text-2xl font-extrabold text-[#2B1D10] tabular-nums dark:text-[#FFF8EC]">
            {formatCOP(resumen.totalVendidoCOP)}
          </p>
          <p className="mt-1 text-[13px] text-[#5E4630] tabular-nums dark:text-[#DFCEB4]">
            {formatInteger(resumen.totalHuevosVendidos)} huevos
          </p>
        </div>

        <div className={`${FARM_UI.card} p-4`}>
          <p className="text-[13px] font-bold text-[#5E4630] dark:text-[#DFCEB4]">Dinero recibido</p>
          <p className="font-display mt-1 text-2xl font-extrabold text-[#2E7D32] tabular-nums dark:text-[#7CD481]">
            {formatCOP(resumen.dineroRecibidoCOP)}
          </p>
          <p className="mt-1 text-[13px] text-[#5E4630] dark:text-[#DFCEB4]">
            Efectivo + transferencias + abonos
          </p>
        </div>

        <div className={`${FARM_UI.card} p-4`}>
          <p className="text-[13px] font-bold text-[#5E4630] dark:text-[#DFCEB4]">Dinero por cobrar</p>
          <p
            className={`font-display mt-1 text-2xl font-extrabold tabular-nums ${
              resumen.dineroPorCobrarCOP > 0
                ? 'text-[#8A5300] dark:text-[#FFD27D]'
                : 'text-[#2B1D10] dark:text-[#FFF8EC]'
            }`}
          >
            {formatCOP(resumen.dineroPorCobrarCOP)}
          </p>
          <p className="mt-1 text-[13px] text-[#5E4630] dark:text-[#DFCEB4]">
            Cartera pendiente del filtro
          </p>
        </div>

        <div className={`${FARM_UI.card} p-4`}>
          <p className="text-[13px] font-bold text-[#5E4630] dark:text-[#DFCEB4]">
            {mostrarBalanceGranja
              ? 'Balance estimado (Toda la granja)'
              : `Balance acumulado (${activeLote.numeroLote})`}
          </p>
          <p
            className={`font-display mt-1 text-2xl font-extrabold tabular-nums ${
              balanceMostrado >= 0
                ? 'text-[#2E7D32] dark:text-[#7CD481]'
                : 'text-[#B3261E] dark:text-[#F27C74]'
            }`}
          >
            {formatCOP(balanceMostrado)}
          </p>
          <p className="mt-1 text-[13px] text-[#5E4630] tabular-nums dark:text-[#DFCEB4]">
            Costo prom./huevo:{' '}
            {resumen.costoPromedioPorHuevoCOP !== null
              ? formatCOP(resumen.costoPromedioPorHuevoCOP)
              : '-'}
          </p>
        </div>
      </div>

      {/* Gráficas: Barras por calidad + Línea ingresos por semana */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className={`${FARM_UI.card} p-4`}>
          <h3 className="font-display text-sm font-extrabold text-[#2B1D10] dark:text-[#FFF8EC]">
            Ingresos por calidad de huevo (COP)
          </h3>
          {barDataCalidad.length === 0 ? (
            <div className="mt-3 flex h-52 flex-col items-center justify-center rounded-2xl border border-[#E8D9B8] bg-[#FFF8EC] p-4 text-center text-[13px] text-[#5E4630] dark:border-[#4A3625] dark:bg-[#1A120B] dark:text-[#DFCEB4]">
              <HenNestIllustration className="h-20 w-28" />
              <span className="mt-2 font-semibold">Sin ventas registradas en este filtro.</span>
            </div>
          ) : (
            <div className="mt-3 h-60 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={barDataCalidad} margin={{ top: 8, right: 12, left: 0, bottom: 4 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke={FARM_CHART_COLORS.gridLight} opacity={0.75} />
                  <XAxis dataKey="calidad" tick={{ fontSize: 12, fill: '#5E4630' }} />
                  <YAxis
                    tick={{ fontSize: 12, fill: '#5E4630' }}
                    tickFormatter={(v: number) => `${Math.round(v / 1000)}k`}
                  />
                  <Tooltip
                    formatter={(val: unknown) => [formatCOP(Number(val)), 'Ingresos']}
                    contentStyle={{
                      borderRadius: '14px',
                      border: '1px solid #E8D9B8',
                      backgroundColor: '#FFFFFF',
                      color: '#2B1D10',
                      fontSize: '13px',
                    }}
                  />
                  <Bar dataKey="dinero" fill={FARM_CHART_COLORS.yema} radius={[10, 10, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        <div className={`${FARM_UI.card} p-4`}>
          <h3 className="font-display text-sm font-extrabold text-[#2B1D10] dark:text-[#FFF8EC]">
            Ingresos vs Costos por semana (COP)
          </h3>
          {ingresosSemanaChart.length === 0 ? (
            <div className="mt-3 flex h-52 flex-col items-center justify-center rounded-2xl border border-[#E8D9B8] bg-[#FFF8EC] p-4 text-center text-[13px] text-[#5E4630] dark:border-[#4A3625] dark:bg-[#1A120B] dark:text-[#DFCEB4]">
              <HenNestIllustration className="h-20 w-28" />
              <span className="mt-2 font-semibold">Sin semanas de producción registradas.</span>
            </div>
          ) : (
            <div className="mt-3 h-60 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={ingresosSemanaChart} margin={{ top: 8, right: 12, left: 0, bottom: 4 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke={FARM_CHART_COLORS.gridLight} opacity={0.75} />
                  <XAxis dataKey="semana" tick={{ fontSize: 12, fill: '#5E4630' }} />
                  <YAxis
                    tick={{ fontSize: 12, fill: '#5E4630' }}
                    tickFormatter={(v: number) => `${Math.round(v / 1000)}k`}
                  />
                  <Tooltip
                    formatter={(val: unknown, name: unknown) => [
                      formatCOP(Number(val)),
                      name === 'ingresos' ? 'Ingresos' : 'Costos',
                    ]}
                    contentStyle={{
                      borderRadius: '14px',
                      border: '1px solid #E8D9B8',
                      backgroundColor: '#FFFFFF',
                      color: '#2B1D10',
                      fontSize: '13px',
                    }}
                  />
                  <Legend
                    formatter={(v) => (v === 'ingresos' ? 'Ingresos' : 'Costos')}
                    wrapperStyle={{ fontSize: '13px' }}
                  />
                  <Line
                    type="monotone"
                    dataKey="ingresos"
                    stroke={FARM_CHART_COLORS.ingresos}
                    strokeWidth={2.75}
                    dot={{ r: 3.5 }}
                  />
                  {loteScope === 'activo' && (
                    <Line
                      type="monotone"
                      dataKey="costos"
                      stroke={FARM_CHART_COLORS.costos}
                      strokeWidth={2.25}
                      strokeDasharray="5 4"
                      dot={{ r: 2.5 }}
                    />
                  )}
                </LineChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      </div>

      {/* Tabla por calidad (con margen por huevo vs costo) */}
      <div className={FARM_UI.card}>
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E8D9B8] px-4 py-3 dark:border-[#4A3625]">
          <h3 className="font-display text-sm font-extrabold text-[#2B1D10] dark:text-[#FFF8EC]">
            Detalle por calidad de huevo
          </h3>
          <span className="rounded-full border border-[#E8D9B8] bg-[#FFFDF7] px-3 py-1 text-[13px] font-bold text-[#5E4630] dark:border-[#4A3625] dark:bg-[#1A120B] dark:text-[#DFCEB4]">
            Costeo: {useFarmAvgCost ? 'Promedio ponderado granja' : 'PEPS por lote'}
          </span>
        </div>
        {resumen.porCalidad.length === 0 ? (
          <div className="flex flex-col items-center p-6 text-center text-[13px] text-[#5E4630] dark:text-[#DFCEB4]">
            <HenNestIllustration className="h-24 w-32" />
            <p className="mt-2 font-semibold">
              Registra una venta con el botón &ldquo;Vender huevos&rdquo; para ver el desglose por calidad.
            </p>
          </div>
        ) : (
          <HorizontalScrollTable className="pt-2">
            <table className="w-full border-collapse text-left text-[13px]">
              <thead>
                <tr className="border-b border-[#E8D9B8] bg-[#FFFDF7] text-[#5E4630] dark:border-[#4A3625] dark:bg-[#1A120B] dark:text-[#DFCEB4]">
                  <th className="px-3 py-3 font-semibold">Calidad</th>
                  <th className="px-3 py-3 text-right font-semibold">Huevos</th>
                  <th className="px-3 py-3 text-right font-semibold">Ingresado</th>
                  <th className="px-3 py-3 text-right font-semibold">Precio prom.</th>
                  <th className="px-3 py-3 text-right font-semibold">% Part.</th>
                  <th className="px-3 py-3 text-right font-semibold">Margen/huevo</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E8D9B8] dark:divide-[#4A3625]">
                {resumen.porCalidad.map((c) => (
                  <tr key={c.calidad}>
                    <td className="px-3 py-2.5 font-semibold">
                      <QualityEggChip calidad={c.calidad} compact />
                    </td>
                    <td className="px-3 py-2.5 text-right tabular-nums">
                      {formatInteger(c.cantidadHuevos)}
                    </td>
                    <td className="px-3 py-2.5 text-right font-semibold tabular-nums">
                      {formatCOP(c.dineroIngresadoCOP)}
                    </td>
                    <td className="px-3 py-2.5 text-right tabular-nums">
                      {formatCOP(c.precioPromedioPonderadoCOP)}
                    </td>
                    <td className="px-3 py-2.5 text-right tabular-nums">
                      {formatPercent(c.participacionPct, 1)}
                    </td>
                    <td
                      className={`px-3 py-2.5 text-right font-bold tabular-nums ${
                        c.margenPorHuevoCOP === null
                          ? ''
                          : c.margenPorHuevoCOP >= 0
                          ? 'text-[#2E7D32] dark:text-[#7CD481]'
                          : 'text-[#B3261E] dark:text-[#F27C74]'
                      }`}
                    >
                      {c.margenPorHuevoCOP !== null ? formatCOP(c.margenPorHuevoCOP) : '-'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </HorizontalScrollTable>
        )}
      </div>

      {/* Tabla por cliente */}
      <div className={FARM_UI.card}>
        <div className="border-b border-[#E8D9B8] px-4 py-3 dark:border-[#4A3625]">
          <h3 className="font-display text-sm font-extrabold text-[#2B1D10] dark:text-[#FFF8EC]">
            Resumen por cliente
          </h3>
        </div>
        {resumen.porCliente.length === 0 ? (
          <div className="p-6 text-center text-[13px] text-[#5E4630] dark:text-[#DFCEB4]">
            Sin clientes con ventas en este período.
          </div>
        ) : (
          <HorizontalScrollTable className="pt-2">
            <table className="w-full border-collapse text-left text-[13px]">
              <thead>
                <tr className="border-b border-[#E8D9B8] bg-[#FFFDF7] text-[#5E4630] dark:border-[#4A3625] dark:bg-[#1A120B] dark:text-[#DFCEB4]">
                  <th className="px-3 py-3 font-semibold">Cliente</th>
                  <th className="px-3 py-3 text-right font-semibold">Huevos</th>
                  <th className="px-3 py-3 text-right font-semibold">Total vendido</th>
                  <th className="px-3 py-3 text-right font-semibold">Pagado</th>
                  <th className="px-3 py-3 text-right font-semibold">Saldo</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E8D9B8] dark:divide-[#4A3625]">
                {resumen.porCliente.map((cli) => (
                  <tr key={cli.clienteId}>
                    <td className="px-3 py-2.5 font-semibold">{cli.clienteNombre}</td>
                    <td className="px-3 py-2.5 text-right tabular-nums">
                      {formatInteger(cli.cantidadHuevos)}
                    </td>
                    <td className="px-3 py-2.5 text-right font-semibold tabular-nums">
                      {formatCOP(cli.totalCompradoCOP)}
                    </td>
                    <td className="px-3 py-2.5 text-right text-[#2E7D32] tabular-nums dark:text-[#7CD481]">
                      {formatCOP(cli.totalPagadoCOP)}
                    </td>
                    <td
                      className={`px-3 py-2.5 text-right font-bold tabular-nums ${
                        cli.saldoPorCobrarCOP > 0 ? 'text-[#8A5300] dark:text-[#FFD27D]' : ''
                      }`}
                    >
                      {formatCOP(cli.saldoPorCobrarCOP)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </HorizontalScrollTable>
        )}
      </div>

      {/* Balance semanal y acumulado */}
      {ventasYBalance.length > 0 && (
        <div className={FARM_UI.card}>
          <div className="border-b border-[#E8D9B8] px-4 py-3 dark:border-[#4A3625]">
            <h3 className="font-display text-sm font-extrabold text-[#2B1D10] dark:text-[#FFF8EC]">
              Balance semanal vs costos de producción ({activeLote.numeroLote})
            </h3>
          </div>
          <HorizontalScrollTable className="pt-2">
            <table className="w-full border-collapse text-left text-[13px]">
              <thead>
                <tr className="border-b border-[#E8D9B8] bg-[#FFFDF7] text-[#5E4630] dark:border-[#4A3625] dark:bg-[#1A120B] dark:text-[#DFCEB4]">
                  <th className="px-3 py-3 font-semibold">Sem</th>
                  <th className="px-3 py-3 text-right font-semibold">Huevos</th>
                  <th className="px-3 py-3 text-right font-semibold">Ingresos</th>
                  <th className="px-3 py-3 text-right font-semibold">Costo prod.</th>
                  <th className="px-3 py-3 text-right font-semibold">Balance sem.</th>
                  <th className="px-3 py-3 text-right font-semibold">Acumulado</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E8D9B8] dark:divide-[#4A3625]">
                {[...ventasYBalance].reverse().map((v) => (
                  <tr key={v.semana}>
                    <td className="px-3 py-2.5 font-bold tabular-nums">S{v.semana}</td>
                    <td className="px-3 py-2.5 text-right tabular-nums">
                      {formatInteger(v.cantidadHuevosVendidos)}
                    </td>
                    <td className="px-3 py-2.5 text-right font-medium tabular-nums">
                      {formatCOP(v.ingresoTotalCOP)}
                    </td>
                    <td className="px-3 py-2.5 text-right tabular-nums">
                      {formatCOP(v.costoProduccionCOP)}
                    </td>
                    <td
                      className={`px-3 py-2.5 text-right font-semibold tabular-nums ${
                        v.balanceSemanalCOP >= 0
                          ? 'text-[#2E7D32] dark:text-[#7CD481]'
                          : 'text-[#B3261E] dark:text-[#F27C74]'
                      }`}
                    >
                      {formatCOP(v.balanceSemanalCOP)}
                    </td>
                    <td className="px-3 py-2.5 text-right font-bold tabular-nums">
                      {formatCOP(v.balanceAcumuladoCOP)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </HorizontalScrollTable>
        </div>
      )}

      {/* Ventas de aves de descarte */}
      <div className={FARM_UI.card}>
        <div className="flex items-center justify-between border-b border-[#E8D9B8] px-4 py-3 dark:border-[#4A3625]">
          <h3 className="font-display text-sm font-extrabold text-[#2B1D10] dark:text-[#FFF8EC]">
            Ventas de aves de descarte
          </h3>
          <span className="text-[13px] font-bold text-[#2E7D32] tabular-nums dark:text-[#7CD481]">
            Total: {formatCOP(resumen.totalDescarteCOP)}
          </span>
        </div>
        {resumen.descartes.length === 0 ? (
          <div className="p-5 text-[13px] text-[#5E4630] dark:text-[#DFCEB4]">
            Sin ventas de aves de descarte registradas en este período. Puedes anotarlas en
            "Registrar" dentro de la pestaña Aves.
          </div>
        ) : (
          <HorizontalScrollTable className="pt-2">
            <table className="w-full border-collapse text-left text-[13px]">
              <thead>
                <tr className="border-b border-[#E8D9B8] bg-[#FFFDF7] text-[#5E4630] dark:border-[#4A3625] dark:bg-[#1A120B] dark:text-[#DFCEB4]">
                  <th className="px-3 py-2.5 font-semibold">Fecha</th>
                  <th className="px-3 py-2.5 text-right font-semibold">Cantidad aves</th>
                  <th className="px-3 py-2.5 text-right font-semibold">Precio prom.</th>
                  <th className="px-3 py-2.5 font-semibold">Comprador</th>
                  <th className="px-3 py-2.5 text-right font-semibold">Total COP</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E8D9B8] dark:divide-[#4A3625]">
                {resumen.descartes.map((d, i) => (
                  <tr key={`${d.fecha}-${i}`}>
                    <td className="px-3 py-2.5 tabular-nums">{formatDateCO(d.fecha)}</td>
                    <td className="px-3 py-2.5 text-right font-semibold tabular-nums">
                      {formatInteger(d.cantidad)}
                    </td>
                    <td className="px-3 py-2.5 text-right tabular-nums">
                      {formatCOP(d.precioPromedio)}
                    </td>
                    <td className="px-3 py-2.5">{d.comprador}</td>
                    <td className="px-3 py-2.5 text-right font-bold tabular-nums">
                      {formatCOP(d.totalCOP)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </HorizontalScrollTable>
        )}
      </div>

      {/* Listado reciente de facturas y otras salidas */}
      <div className={FARM_UI.card}>
        <div className="border-b border-[#E8D9B8] px-4 py-3 dark:border-[#4A3625]">
          <h3 className="font-display text-sm font-extrabold text-[#2B1D10] dark:text-[#FFF8EC]">
            Últimas ventas registradas ({ventasFiltradas.length})
          </h3>
        </div>
        {ventasFiltradas.length === 0 ? (
          <div className="flex flex-col items-center p-6 text-center text-[13px] text-[#5E4630] dark:text-[#DFCEB4]">
            <HenNestIllustration className="h-24 w-32" />
            <p className="mt-2 font-semibold">No hay ventas registradas en este filtro.</p>
          </div>
        ) : (
          <div className="divide-y divide-[#E8D9B8] dark:divide-[#4A3625]">
            {ventasFiltradas.slice(0, 40).map((vc) => (
              <div
                key={vc.raw.id}
                className={`flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-[13px] ${
                  vc.anulada ? 'bg-[#FDECEB]/50 opacity-85 dark:bg-[#4A1D19]/30' : ''
                }`}
              >
                <button
                  type="button"
                  onClick={() => onOpenFactura(vc.raw.id)}
                  className="min-w-0 flex-1 text-left"
                >
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="rounded-full border border-[#E8D9B8] bg-[#FFF8EC] px-2.5 py-0.5 text-[13px] font-extrabold text-[#2B1D10] tabular-nums dark:border-[#4A3625] dark:bg-[#1A120B] dark:text-[#F5B536]">
                      {vc.raw.numeroPendiente || isPendienteNumero(vc.raw.numeroFactura)
                        ? 'Pendiente de número'
                        : `N° ${vc.raw.numeroFactura || 'S/N'}`}
                    </span>
                    <span className="font-bold text-[#2B1D10] dark:text-[#FFF8EC]">
                      {formatDateCO(vc.raw.fecha)} · {vc.raw.clienteNombre}
                    </span>
                    {vc.raw.valorPendiente && !vc.anulada && (
                      <span className="rounded-full bg-[#FFF1D6] px-2.5 py-0.5 text-[13px] font-extrabold text-[#8A5300] dark:bg-[#3D290D] dark:text-[#FFD27D]">
                        Pendiente de valor
                      </span>
                    )}
                    {vc.anulada && (
                      <span className="rounded-full bg-[#FDECEB] px-2.5 py-0.5 text-[13px] font-extrabold text-[#B3261E] dark:bg-[#4A1D19] dark:text-[#FFDAD6]">
                        ANULADA
                      </span>
                    )}
                  </div>
                  <p className="mt-0.5 text-[#5E4630] dark:text-[#DFCEB4]">
                    {vc.raw.items
                      .map((it) => `${getCalidadLabel(it.calidad)}: ${formatInteger(it.cantidadHuevos)} huevos`)
                      .join(' · ')}
                  </p>
                  {formatRegistroAutoria(vc.raw, historialPorRegistro?.[vc.raw.id]) && (
                    <p className="mt-0.5 text-[12px] text-[#5E4630] dark:text-[#DFCEB4]">
                      {formatRegistroAutoria(vc.raw, historialPorRegistro?.[vc.raw.id])}
                    </p>
                  )}
                </button>

                <div className="flex flex-wrap items-center gap-2">
                  <div className="text-right">
                    <p
                      className={`font-bold tabular-nums ${
                        vc.anulada ? 'line-through text-[#5E4630] dark:text-[#DFCEB4]' : ''
                      }`}
                    >
                      {vc.raw.valorPendiente && !vc.anulada
                        ? 'Por valorizar'
                        : formatCOP(vc.anulada ? 0 : vc.raw.totalCobrarCOP)}
                    </p>
                    <p
                      className={`text-[13px] font-bold ${
                        vc.anulada
                          ? 'text-[#B3261E] dark:text-[#F27C74]'
                          : vc.raw.valorPendiente
                          ? 'text-[#8A5300] dark:text-[#FFD27D]'
                          : vc.pagada
                          ? 'text-[#2E7D32] dark:text-[#7CD481]'
                          : 'text-[#8A5300] dark:text-[#FFD27D]'
                      }`}
                    >
                      {vc.anulada
                        ? 'Anulada'
                        : vc.raw.valorPendiente
                        ? 'Despacho operario'
                        : vc.pagada
                        ? 'Pagada'
                        : `Saldo: ${formatCOP(vc.saldoPorCobrarCOP)}`}
                    </p>
                  </div>

                  {isAdmin && vc.raw.valorPendiente && !vc.anulada && onCompletarValorVenta && (
                    <button
                      type="button"
                      onClick={() => onCompletarValorVenta(vc.raw)}
                      className={`${FARM_UI.btnMoney} !min-h-[44px] !px-3.5 text-[14px]`}
                    >
                      <Pencil className="h-4 w-4" strokeWidth={2} />
                      Completar valor
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => onOpenFactura(vc.raw.id)}
                    className={`${FARM_UI.btnSecondary} !min-h-[44px] !px-3.5 text-[13px]`}
                    aria-label="Ver factura"
                  >
                    <FileText className="h-4 w-4" strokeWidth={2} />
                    Ver
                  </button>
                  <button
                    type="button"
                    disabled={Boolean(
                      vc.raw.valorPendiente ||
                        vc.raw.numeroPendiente ||
                        isPendienteNumero(vc.raw.numeroFactura)
                    )}
                    title={
                      vc.raw.valorPendiente ||
                      vc.raw.numeroPendiente ||
                      isPendienteNumero(vc.raw.numeroFactura)
                        ? 'Disponible cuando tenga número y valor'
                        : 'Compartir comprobante PNG'
                    }
                    onClick={() => onShareFacturaPng(vc)}
                    className={`${FARM_UI.btnSecondary} !min-h-[44px] !px-3.5 text-[13px] disabled:cursor-not-allowed disabled:opacity-45`}
                    aria-label="Compartir comprobante PNG"
                  >
                    <Share2 className="h-4 w-4 text-[#1F4A2A] dark:text-[#7CD481]" strokeWidth={2} />
                    PNG
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {otrasSalidasActivas.length > 0 && (
        <div className={FARM_UI.card}>
          <div className="border-b border-[#E8D9B8] px-4 py-3 dark:border-[#4A3625]">
            <h3 className="font-display text-sm font-extrabold text-[#2B1D10] dark:text-[#FFF8EC]">
              Otras salidas sin venta ({otrasSalidasActivas.length})
            </h3>
          </div>
          <div className="divide-y divide-[#E8D9B8] px-4 dark:divide-[#4A3625]">
            {otrasSalidasActivas.slice(0, 15).map((o) => (
              <div key={o.id} className="flex items-center justify-between gap-2 py-2.5 text-[13px]">
                <div className="min-w-0">
                  <span className="flex flex-wrap items-center gap-2">
                    <span>{formatDateCO(o.fecha)}</span>
                    <QualityEggChip calidad={o.calidad} compact />
                    <strong>{formatInteger(o.cantidadHuevos)} huevos</strong>
                  </span>
                  {formatRegistroAutoria(o, historialPorRegistro?.[o.id]) && (
                    <p className={FARM_UI.helperText}>
                      {formatRegistroAutoria(o, historialPorRegistro?.[o.id])}
                    </p>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-[#5E4630] dark:text-[#DFCEB4]">
                    {o.motivo === 'consumo_propio'
                      ? 'Consumo propio'
                      : o.motivo === 'regalo'
                      ? 'Regalo'
                      : o.motivo === 'dano'
                      ? 'Daño'
                      : 'Otro'}
                    {o.notas ? ` · ${o.notas}` : ''}
                  </span>
                  {isAdmin && onDeleteOtraSalida && (
                    <button
                      type="button"
                      onClick={() => setDeleteOtraTarget(o)}
                      className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full text-[#B3261E] hover:bg-[#FDECEB] dark:text-[#F27C74] dark:hover:bg-[#4A1D19]"
                      aria-label="Eliminar salida"
                    >
                      <Trash2 className="h-4 w-4" strokeWidth={2} />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      <ConfirmModal
        open={Boolean(deleteOtraTarget)}
        title="Eliminar otra salida de huevo"
        description={
          deleteOtraTarget
            ? `¿Eliminar la salida de ${formatInteger(
                deleteOtraTarget.cantidadHuevos
              )} huevos (${getCalidadLabel(deleteOtraTarget.calidad)}) del ${formatDateCO(
                deleteOtraTarget.fecha
              )}? Esos huevos regresarán al saldo de bodega. Tendrás 10 segundos para deshacer.`
            : ''
        }
        confirmLabel="Sí, eliminar salida"
        tone="danger"
        onConfirm={() => {
          if (deleteOtraTarget && onDeleteOtraSalida) {
            onDeleteOtraSalida(deleteOtraTarget.id);
          }
          setDeleteOtraTarget(null);
        }}
        onCancel={() => setDeleteOtraTarget(null)}
      />
    </div>
  );
};
