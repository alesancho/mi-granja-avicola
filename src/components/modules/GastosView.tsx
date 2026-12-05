import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  Banknote,
  Camera,
  CheckCircle2,
  Edit3,
  Repeat,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { FARM_UI } from '../../theme/farmTheme';
import {
  CategoriaGastoConfig,
  GastoGeneral,
  GastoRecurrente,
  HistorialCambio,
  Lote,
  RegistroDiarioLevante,
  RegistroDiarioProduccion,
  RUBROS_PRODUCCION_LABELS,
  UserProfile,
  VentaHuevo,
} from '../../types/farm';
import {
  computeGastosGeneralesEstado,
  computeRepartoGastoPorLote,
  formatRegistroAutoria,
} from '../../utils/calculations';
import {
  addDaysISO,
  formatCOP,
  formatDateCO,
  formatNumber,
  todayISO,
} from '../../utils/formatters';
import { ConfirmModal } from '../ui/ConfirmModal';
import { renderCategoriaGastoIcon } from './NuevoGastoModal';

interface GastosViewProps {
  activeUser: UserProfile;
  lotes: Lote[];
  registrosLevante: RegistroDiarioLevante[];
  registrosProduccion: RegistroDiarioProduccion[];
  gastos: GastoGeneral[];
  gastosRecurrentes: GastoRecurrente[];
  ventasHuevo: VentaHuevo[];
  categoriasConfig: CategoriaGastoConfig[];
  historialPorRegistro?: Record<string, HistorialCambio[]>;
  onOpenNuevoGasto: (editing?: GastoGeneral | null, fromRecurrente?: GastoRecurrente | null) => void;
  onDeleteGasto: (id: string) => void;
  onAprobarGasto: (gasto: GastoGeneral) => Promise<void>;
  onToggleRecurrente: (rec: GastoRecurrente) => Promise<void>;
  onDeleteRecurrente: (id: string) => void;
}

type PeriodoGastos = 'dia' | 'semana' | 'mes' | 'todo';

export const GastosView: React.FC<GastosViewProps> = ({
  activeUser,
  lotes,
  registrosLevante,
  registrosProduccion,
  gastos,
  gastosRecurrentes,
  ventasHuevo,
  categoriasConfig,
  historialPorRegistro,
  onOpenNuevoGasto,
  onDeleteGasto,
  onAprobarGasto,
  onToggleRecurrente,
  onDeleteRecurrente,
}) => {
  const isAdmin = activeUser.rol === 'Administrador';
  const hoy = todayISO();

  const [periodo, setPeriodo] = useState<PeriodoGastos>('mes');
  const [desdeCustom, setDesdeCustom] = useState<string>('');
  const [hastaCustom, setHastaCustom] = useState<string>('');
  const [filterCategoriaId, setFilterCategoriaId] = useState<string>('TODAS');
  const [filterLoteId, setFilterLoteId] = useState<string>('TODOS');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [deleteGastoId, setDeleteGastoId] = useState<string | null>(null);
  const [deleteRecId, setDeleteRecId] = useState<string | null>(null);
  const [lightboxFoto, setLightboxFoto] = useState<string | null>(null);
  const [showRecurrentes, setShowRecurrentes] = useState(false);

  const catMap = useMemo(
    () => new Map(categoriasConfig.map((c) => [c.id, c])),
    [categoriasConfig]
  );
  const loteMap = useMemo(
    () => new Map(lotes.filter((l) => !l.eliminadoEn).map((l) => [l.id, l.numeroLote])),
    [lotes]
  );

  const rangeDates = useMemo(() => {
    if (desdeCustom || hastaCustom) {
      return { desde: desdeCustom || undefined, hasta: hastaCustom || undefined };
    }
    if (periodo === 'dia') return { desde: hoy, hasta: hoy };
    if (periodo === 'semana') return { desde: addDaysISO(hoy, -6), hasta: hoy };
    if (periodo === 'mes') {
      const monthStart = `${hoy.slice(0, 7)}-01`;
      return { desde: monthStart, hasta: hoy };
    }
    return { desde: undefined, hasta: undefined };
  }, [periodo, hoy, desdeCustom, hastaCustom]);

  const estado = useMemo(
    () =>
      computeGastosGeneralesEstado({
        gastos,
        gastosRecurrentes,
        categoriasConfig,
        ventasHuevo,
        desdeFecha: rangeDates.desde,
        hastaFecha: rangeDates.hasta,
        categoriaId: filterCategoriaId,
        loteId: filterLoteId,
        hoy,
      }),
    [
      gastos,
      gastosRecurrentes,
      categoriasConfig,
      ventasHuevo,
      rangeDates,
      filterCategoriaId,
      filterLoteId,
      hoy,
    ]
  );

  const gastosBuscados = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return estado.gastosFiltrados;
    return estado.gastosFiltrados.filter((g) => {
      const catNom = catMap.get(g.categoriaId)?.nombre ?? '';
      return (
        g.descripcion.toLowerCase().includes(q) ||
        g.proveedor.toLowerCase().includes(q) ||
        (g.nombrePersonalizado ?? '').toLowerCase().includes(q) ||
        catNom.toLowerCase().includes(q)
      );
    });
  }, [estado.gastosFiltrados, searchQuery, catMap]);

  const activeRecurrentes = useMemo(
    () => gastosRecurrentes.filter((r) => !r.eliminadoEn),
    [gastosRecurrentes]
  );

  // Vista Operario: botón grande Registrar gasto + historial sin valores ni totales en COP
  if (!isAdmin) {
    const recientes = [...gastos]
      .filter((g) => !g.eliminadoEn)
      .sort((a, b) => b.fecha.localeCompare(a.fecha) || b.actualizadoEn.localeCompare(a.actualizadoEn))
      .slice(0, 20);

    return (
      <div className="space-y-4">
        <div className={`${FARM_UI.card} p-5`}>
          <h1 className="font-display text-lg font-extrabold text-[#2B1D10] dark:text-[#FFF8EC]">
            Gastos generales de la granja
          </h1>
          <p className="mt-1 text-[13px] text-[#5E4630] dark:text-[#DFCEB4]">
            Registra gastos simples permitidos (transporte, agua u otros). El Administrador revisará los montos y totales.
          </p>
          <button
            type="button"
            onClick={() => onOpenNuevoGasto(null, null)}
            className={`${FARM_UI.btnMoney} mt-4 min-h-[54px] w-full`}
          >
            <Banknote className="h-6 w-6 shrink-0" strokeWidth={2} />
            <span>Registrar gasto</span>
          </button>
        </div>

        <div className={FARM_UI.card}>
          <div className="border-b border-[#E8D9B8] px-4 py-3 text-sm font-bold text-[#2B1D10] dark:border-[#4A3625] dark:text-[#FFF8EC]">
            Últimos gastos registrados ({recientes.length})
          </div>
          {recientes.length === 0 ? (
            <p className="p-6 text-center text-[13px] text-[#5E4630] dark:text-[#DFCEB4]">
              Aún no hay gastos registrados.
            </p>
          ) : (
            <div className="divide-y divide-[#E8D9B8] dark:divide-[#4A3625]">
              {recientes.map((g) => {
                const cat = catMap.get(g.categoriaId);
                return (
                  <div key={g.id} className="flex items-center justify-between gap-3 px-4 py-3 text-[13px]">
                    <div className="flex min-w-0 items-center gap-3">
                      <span
                        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-white"
                        style={{ backgroundColor: cat?.colorHex ?? '#5E4630' }}
                      >
                        {renderCategoriaGastoIcon(cat?.icono ?? 'tag', 'h-4 w-4')}
                      </span>
                      <div className="min-w-0">
                        <p className="truncate font-bold text-[#2B1D10] dark:text-[#FFF8EC]">
                          {cat?.nombre ?? g.categoriaId}
                          {g.nombrePersonalizado ? ` (${g.nombrePersonalizado})` : ''} · {g.descripcion}
                        </p>
                        <p className="text-[#5E4630] dark:text-[#DFCEB4]">
                          {formatDateCO(g.fecha)}
                          {g.loteIds.includes('GRANJA') || g.loteIds.length === 0
                            ? ' · Toda la granja'
                            : ` · ${g.loteIds.map((id) => loteMap.get(id) ?? id).join(', ')}`}
                        </p>
                        {formatRegistroAutoria(g, historialPorRegistro?.[g.id]) && (
                          <p className={FARM_UI.helperText}>
                            {formatRegistroAutoria(g, historialPorRegistro?.[g.id])}
                          </p>
                        )}
                      </div>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      {g.fotoComprobanteDataUrl && (
                        <button
                          type="button"
                          onClick={() => setLightboxFoto(g.fotoComprobanteDataUrl!)}
                          className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full border border-[#E8D9B8] text-[#5E4630] dark:border-[#4A3625] dark:text-[#DFCEB4]"
                          aria-label="Ver comprobante"
                        >
                          <Camera className="h-4 w-4" strokeWidth={2} />
                        </button>
                      )}
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[13px] font-bold ${
                          g.revisadoPorAdmin
                            ? 'bg-[#EAF5EB] text-[#1F4A2A] dark:bg-[#1B341E] dark:text-[#A8E6AC]'
                            : 'bg-[#FFF1D6] text-[#8A5300] dark:bg-[#3D290D] dark:text-[#FFD27D]'
                        }`}
                      >
                        {g.revisadoPorAdmin ? 'Revisado' : 'Pendiente de revisión'}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {lightboxFoto && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4"
            onClick={() => setLightboxFoto(null)}
          >
            <div className="relative max-h-[90vh] max-w-lg" onClick={(e) => e.stopPropagation()}>
              <button
                type="button"
                onClick={() => setLightboxFoto(null)}
                className="absolute -right-2 -top-2 flex h-12 w-12 items-center justify-center rounded-full bg-white text-[#2B1D10] shadow-lg"
                aria-label="Cerrar foto"
              >
                <X className="h-5 w-5" strokeWidth={2} />
              </button>
              <img
                src={lightboxFoto}
                alt="Recibo del gasto"
                className="max-h-[85vh] rounded-2xl object-contain"
              />
            </div>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* CTA principal grande */}
      <div className={`${FARM_UI.card} flex flex-wrap items-center justify-between gap-3 p-4 sm:p-5`}>
        <div>
          <h2 className="font-display text-lg font-extrabold text-[#2B1D10] dark:text-[#FFF8EC]">
            Gastos generales de granja
          </h2>
          <p className="text-[13px] text-[#5E4630] dark:text-[#DFCEB4]">
            Registra fletes, agua, nómina, medicinas y otros gastos (se reparten en el costo por lote).
          </p>
        </div>
        <button
          type="button"
          onClick={() => onOpenNuevoGasto(null, null)}
          className={FARM_UI.btnMoney}
        >
          <Banknote className="h-6 w-6 shrink-0" strokeWidth={2} />
          <span>Registrar gasto</span>
        </button>
      </div>

      {/* Alertas: Gastos pendientes de revisión + Recurrentes vencidos */}
      {estado.pendientesRevisionCount > 0 && (
        <div className={`${FARM_UI.alertWarning} flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-[13px]`}>
          <div className="flex items-center gap-2 font-bold">
            <AlertCircle className="h-4 w-4 shrink-0" strokeWidth={2} />
            Hay {estado.pendientesRevisionCount} gasto(s) registrados por Operario pendientes de revisión.
          </div>
        </div>
      )}

      {estado.recurrentesVencidos.length > 0 && (
        <div className={`${FARM_UI.alertDanger} space-y-2 p-3.5 text-[13px]`}>
          <p className="flex items-center gap-1.5 font-extrabold">
            <Repeat className="h-4 w-4 shrink-0" strokeWidth={2} />
            Gastos recurrentes por registrar ({estado.recurrentesVencidos.length}):
          </p>
          <div className="space-y-1.5">
            {estado.recurrentesVencidos.map((rec) => {
              const cat = catMap.get(rec.categoriaId);
              return (
                <div
                  key={rec.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-white/85 px-3 py-2 text-[#2B1D10] dark:bg-[#261B12] dark:text-[#FFF8EC]"
                >
                  <span>
                    <strong>{cat?.nombre ?? rec.categoriaId}</strong>: {rec.descripcion} ·{' '}
                    <span className="tabular-nums font-bold">{formatCOP(rec.valorCOP)}</span> (vence{' '}
                    {formatDateCO(rec.proximoVencimiento)})
                  </span>
                  <button
                    type="button"
                    onClick={() => onOpenNuevoGasto(null, rec)}
                    className="min-h-[44px] rounded-[12px] bg-[#1F4A2A] px-3.5 text-[13px] font-bold text-white hover:bg-[#173A21]"
                  >
                    Registrar ahora
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Comparación Gastos vs Ingresos por ventas */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className={`${FARM_UI.card} p-4`}>
          <p className="text-[13px] font-semibold text-[#5E4630] dark:text-[#DFCEB4]">
            Gastos del período
          </p>
          <p className="font-display mt-1 text-2xl font-extrabold text-[#B3261E] tabular-nums dark:text-[#F27C74]">
            {formatCOP(estado.totalGastosCOP)}
          </p>
          <p className="mt-1 text-[13px] text-[#5E4630] dark:text-[#DFCEB4]">
            {gastosBuscados.length} movimiento(s)
          </p>
        </div>

        <div className={`${FARM_UI.card} p-4`}>
          <p className="text-[13px] font-semibold text-[#5E4630] dark:text-[#DFCEB4]">
            Ingresos por ventas (mismo período)
          </p>
          <p className="font-display mt-1 text-2xl font-extrabold text-[#2E7D32] tabular-nums dark:text-[#7CD481]">
            {formatCOP(estado.totalIngresosVentasCOP)}
          </p>
          <p className="mt-1 text-[13px] text-[#5E4630] dark:text-[#DFCEB4]">
            Bodega de huevo
          </p>
        </div>

        <div className={`${FARM_UI.card} p-4`}>
          <p className="text-[13px] font-semibold text-[#5E4630] dark:text-[#DFCEB4]">
            Ventas menos Gastos generales
          </p>
          <p
            className={`font-display mt-1 text-2xl font-extrabold tabular-nums ${
              estado.diferenciaNetaCOP >= 0
                ? 'text-[#2E7D32] dark:text-[#7CD481]'
                : 'text-[#B3261E] dark:text-[#F27C74]'
            }`}
          >
            {formatCOP(estado.diferenciaNetaCOP)}
          </p>
          <p className="mt-1 text-[13px] text-[#5E4630] dark:text-[#DFCEB4]">
            Referencia de flujo (sin compras concentrado)
          </p>
        </div>
      </div>

      {/* Filtros */}
      <div className={`${FARM_UI.card} space-y-3 p-4`}>
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex flex-wrap gap-1 rounded-[14px] border border-[#E8D9B8] bg-[#FFFDF7] p-1 dark:border-[#4A3625] dark:bg-[#1A120B]">
            {(
              [
                ['dia', 'Hoy'],
                ['semana', '7 días'],
                ['mes', 'Mes'],
                ['todo', 'Todo'],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => {
                  setPeriodo(id);
                  setDesdeCustom('');
                  setHastaCustom('');
                }}
                className={`min-h-[44px] rounded-[10px] px-3 text-[13px] font-bold transition-colors ${
                  periodo === id && !desdeCustom && !hastaCustom
                    ? 'bg-[#1F4A2A] text-white dark:bg-[#2B6A3B]'
                    : 'text-[#5E4630] dark:text-[#DFCEB4]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <select
            value={filterCategoriaId}
            onChange={(e) => setFilterCategoriaId(e.target.value)}
            className={`${FARM_UI.input} !min-h-[44px] w-auto !text-[13px]`}
          >
            <option value="TODAS">Todas las categorías</option>
            {categoriasConfig
              .filter((c) => !c.oculta)
              .map((c) => (
                <option key={c.id} value={c.id}>
                  {c.nombre}
                </option>
              ))}
          </select>

          <select
            value={filterLoteId}
            onChange={(e) => setFilterLoteId(e.target.value)}
            className={`${FARM_UI.input} !min-h-[44px] w-auto !text-[13px]`}
          >
            <option value="TODOS">Toda la granja y lotes</option>
            <option value="GRANJA">Solo Toda la granja</option>
            {lotes
              .filter((l) => !l.eliminadoEn)
              .map((l) => (
                <option key={l.id} value={l.id}>
                  {l.numeroLote}
                </option>
              ))}
          </select>
        </div>

        <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3.5 top-3.5 h-4 w-4 text-[#5E4630]" strokeWidth={2} />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Buscar descripción o proveedor..."
              className={`${FARM_UI.input} !min-h-[44px] !pl-9 !text-[13px]`}
            />
          </div>
          <input
            type="date"
            value={desdeCustom}
            onChange={(e) => setDesdeCustom(e.target.value)}
            aria-label="Desde fecha"
            className={`${FARM_UI.input} !min-h-[44px] !text-[13px] tabular-nums`}
          />
          <input
            type="date"
            value={hastaCustom}
            onChange={(e) => setHastaCustom(e.target.value)}
            aria-label="Hasta fecha"
            className={`${FARM_UI.input} !min-h-[44px] !text-[13px] tabular-nums`}
          />
        </div>
      </div>

      {/* Gráfica por categoría + desglose */}
      {estado.porCategoria.length > 0 && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <div className={`${FARM_UI.card} p-4`}>
            <h3 className="font-display text-sm font-extrabold text-[#2B1D10] dark:text-[#FFF8EC]">
              Gastos por categoría (COP)
            </h3>
            <div className="mt-3 h-56 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={estado.porCategoria}
                  layout="vertical"
                  margin={{ top: 4, right: 18, left: 10, bottom: 4 }}
                >
                  <XAxis type="number" hide />
                  <YAxis
                    type="category"
                    dataKey="nombre"
                    width={92}
                    tick={{ fontSize: 12, fill: '#5E4630', fontWeight: 700 }}
                  />
                  <Tooltip
                    formatter={(val: unknown) => formatCOP(Number(val ?? 0))}
                    contentStyle={{
                      borderRadius: '14px',
                      borderColor: '#E8D9B8',
                      fontSize: '13px',
                    }}
                  />
                  <Bar dataKey="totalCOP" radius={[0, 8, 8, 0]}>
                    {estado.porCategoria.map((entry) => (
                      <Cell key={entry.categoriaId} fill={entry.colorHex} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className={`${FARM_UI.card} p-4`}>
            <h3 className="font-display text-sm font-extrabold text-[#2B1D10] dark:text-[#FFF8EC]">
              Desglose y rubro contable
            </h3>
            <div className="mt-2 divide-y divide-[#E8D9B8] dark:divide-[#4A3625]">
              {estado.porCategoria.map((c) => (
                <div key={c.categoriaId} className="flex items-center justify-between gap-2 py-2 text-[13px]">
                  <div className="flex min-w-0 items-center gap-2">
                    <span
                      className="h-3 w-3 shrink-0 rounded-full"
                      style={{ backgroundColor: c.colorHex }}
                    />
                    <div className="min-w-0">
                      <p className="truncate font-bold text-[#2B1D10] dark:text-[#FFF8EC]">
                        {c.nombre} ({c.cantidad})
                      </p>
                      <p className="truncate text-[13px] text-[#5E4630] dark:text-[#DFCEB4]">
                        Rubro: {RUBROS_PRODUCCION_LABELS[c.rubroEquivalente]}
                      </p>
                    </div>
                  </div>
                  <div className="shrink-0 text-right tabular-nums">
                    <p className="font-extrabold text-[#2B1D10] dark:text-[#FFF8EC]">
                      {formatCOP(c.totalCOP)}
                    </p>
                    <p className="text-[13px] text-[#5E4630] dark:text-[#DFCEB4]">
                      {formatNumber(c.porcentaje, 1)}%
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Lista de gastos */}
      <div className={FARM_UI.card}>
        <div className="flex items-center justify-between border-b border-[#E8D9B8] px-4 py-3 dark:border-[#4A3625]">
          <h3 className="font-display text-sm font-extrabold text-[#2B1D10] dark:text-[#FFF8EC]">
            Movimientos de gastos ({gastosBuscados.length})
          </h3>
          {activeRecurrentes.length > 0 && (
            <button
              type="button"
              onClick={() => setShowRecurrentes((v) => !v)}
              className="inline-flex min-h-[44px] items-center gap-1.5 text-[13px] font-bold text-[#1F4A2A] hover:underline dark:text-[#7CD481]"
            >
              <Repeat className="h-4 w-4" strokeWidth={2} />
              Recurrentes ({activeRecurrentes.length})
            </button>
          )}
        </div>

        {showRecurrentes && activeRecurrentes.length > 0 && (
          <div className="border-b border-[#E8D9B8] bg-[#FFFDF7] p-3.5 dark:border-[#4A3625] dark:bg-[#1A120B]">
            <p className="text-[13px] font-extrabold text-[#2B1D10] dark:text-[#FFF8EC]">
              Plantillas de gastos recurrentes
            </p>
            <div className="mt-2 space-y-2">
              {activeRecurrentes.map((rec) => {
                const cat = catMap.get(rec.categoriaId);
                return (
                  <div
                    key={rec.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#E8D9B8] bg-[#FFFFFF] px-3 py-2 text-[13px] dark:border-[#4A3625] dark:bg-[#261B12]"
                  >
                    <div>
                      <p className="font-bold">
                        {cat?.nombre ?? rec.categoriaId} · {rec.descripcion} ·{' '}
                        <span className="tabular-nums">{formatCOP(rec.valorCOP)}</span>
                      </p>
                      <p className="text-[13px] text-[#5E4630] dark:text-[#DFCEB4]">
                        Frecuencia: {rec.frecuencia} · Próximo:{' '}
                        {formatDateCO(rec.proximoVencimiento)} ·{' '}
                        {rec.activo ? 'Activo' : 'Pausado'}
                      </p>
                      {formatRegistroAutoria(rec, historialPorRegistro?.[rec.id]) && (
                        <p className={FARM_UI.helperText}>
                          {formatRegistroAutoria(rec, historialPorRegistro?.[rec.id])}
                        </p>
                      )}
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => onToggleRecurrente(rec)}
                        className="min-h-[44px] rounded-full border border-[#E8D9B8] px-3 text-[13px] font-bold dark:border-[#4A3625]"
                      >
                        {rec.activo ? 'Pausar' : 'Activar'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteRecId(rec.id)}
                        className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full text-[#B3261E] hover:bg-[#FDECEB] dark:text-[#F27C74] dark:hover:bg-[#4A1D19]"
                        aria-label="Eliminar recurrente"
                      >
                        <Trash2 className="h-4 w-4" strokeWidth={2} />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {gastosBuscados.length === 0 ? (
          <p className="p-6 text-center text-[13px] text-[#5E4630] dark:text-[#DFCEB4]">
            No hay gastos que coincidan con el filtro seleccionado.
          </p>
        ) : (
          <div className="divide-y divide-[#E8D9B8] dark:divide-[#4A3625]">
            {gastosBuscados.map((g) => {
              const cat = catMap.get(g.categoriaId);
              const reparto = computeRepartoGastoPorLote(
                g,
                lotes,
                registrosLevante,
                registrosProduccion
              );
              return (
                <div
                  key={g.id}
                  className="flex flex-wrap items-start justify-between gap-3 px-4 py-3 text-[13px]"
                >
                  <div className="flex min-w-0 flex-1 items-start gap-3">
                    <span
                      className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-white"
                      style={{ backgroundColor: cat?.colorHex ?? '#5E4630' }}
                    >
                      {renderCategoriaGastoIcon(cat?.icono ?? 'tag', 'h-4 w-4')}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-extrabold text-[#2B1D10] dark:text-[#FFF8EC]">
                          {cat?.nombre ?? g.categoriaId}
                          {g.nombrePersonalizado ? ` (${g.nombrePersonalizado})` : ''}
                        </span>
                        <span className="text-[#5E4630] dark:text-[#DFCEB4]">
                          · {g.descripcion}
                        </span>
                        {!g.revisadoPorAdmin && (
                          <span className="rounded-full bg-[#FFF1D6] px-2.5 py-0.5 text-[13px] font-bold text-[#8A5300] dark:bg-[#3D290D] dark:text-[#FFD27D]">
                            Pendiente revisión
                          </span>
                        )}
                      </div>
                      <p className="mt-0.5 text-[13px] text-[#5E4630] dark:text-[#DFCEB4]">
                        {formatDateCO(g.fecha)}
                        {g.proveedor ? ` · Prov: ${g.proveedor}` : ''}
                        {` · ${g.formaPago}`}
                        {g.loteIds.includes('GRANJA') || g.loteIds.length === 0
                          ? ' · Toda la granja'
                          : ` · ${g.loteIds.map((id) => loteMap.get(id) ?? id).join(', ')}`}
                      </p>
                      {reparto.length > 1 && (
                        <p className="mt-0.5 text-[13px] text-[#5E4630] tabular-nums dark:text-[#DFCEB4]">
                          Reparto: {reparto.map((r) => `${r.numeroLote} ${formatNumber(r.porcentaje, 0)}%`).join(' · ')}
                        </p>
                      )}
                      {formatRegistroAutoria(g, historialPorRegistro?.[g.id]) && (
                        <p className="mt-0.5 text-[12px] text-[#5E4630] dark:text-[#DFCEB4]">
                          {formatRegistroAutoria(g, historialPorRegistro?.[g.id])}
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center gap-1.5">
                    <span className="mr-1 font-display text-sm font-extrabold text-[#2B1D10] tabular-nums dark:text-[#FFF8EC]">
                      {formatCOP(g.valorCOP)}
                    </span>

                    {!g.revisadoPorAdmin && (
                      <button
                        type="button"
                        onClick={() => onAprobarGasto(g)}
                        className="inline-flex min-h-[44px] items-center gap-1 rounded-full bg-[#1F4A2A] px-3 text-[13px] font-bold text-white hover:bg-[#173A21]"
                        title="Aprobar gasto"
                      >
                        <CheckCircle2 className="h-4 w-4" strokeWidth={2} />
                        Aprobar
                      </button>
                    )}

                    {g.fotoComprobanteDataUrl && (
                      <button
                        type="button"
                        onClick={() => setLightboxFoto(g.fotoComprobanteDataUrl!)}
                        className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full border border-[#E8D9B8] text-[#5E4630] hover:bg-[#FFF8EC] dark:border-[#4A3625] dark:text-[#DFCEB4]"
                        aria-label="Ver foto del recibo"
                      >
                        <Camera className="h-4 w-4" strokeWidth={2} />
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => onOpenNuevoGasto(g, null)}
                      className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full border border-[#E8D9B8] text-[#5E4630] hover:bg-[#FFF8EC] dark:border-[#4A3625] dark:text-[#DFCEB4]"
                      aria-label="Editar gasto"
                    >
                      <Edit3 className="h-4 w-4" strokeWidth={2} />
                    </button>

                    <button
                      type="button"
                      onClick={() => setDeleteGastoId(g.id)}
                      className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full text-[#B3261E] hover:bg-[#FDECEB] dark:text-[#F27C74] dark:hover:bg-[#4A1D19]"
                      aria-label="Eliminar gasto"
                    >
                      <Trash2 className="h-4 w-4" strokeWidth={2} />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {lightboxFoto && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4"
          onClick={() => setLightboxFoto(null)}
        >
          <div className="relative max-h-[90vh] max-w-lg" onClick={(e) => e.stopPropagation()}>
            <button
              type="button"
              onClick={() => setLightboxFoto(null)}
              className="absolute -right-2 -top-2 flex h-12 w-12 items-center justify-center rounded-full bg-white text-[#2B1D10] shadow-lg"
              aria-label="Cerrar foto"
            >
              <X className="h-5 w-5" strokeWidth={2} />
            </button>
            <img
              src={lightboxFoto}
              alt="Recibo del gasto"
              className="max-h-[85vh] rounded-2xl object-contain"
            />
          </div>
        </div>
      )}

      <ConfirmModal
        open={Boolean(deleteGastoId)}
        title="Eliminar gasto"
        description="El gasto se marcará como eliminado y podrás usar Deshacer."
        confirmLabel="Eliminar"
        tone="danger"
        onConfirm={() => {
          if (deleteGastoId) onDeleteGasto(deleteGastoId);
          setDeleteGastoId(null);
        }}
        onCancel={() => setDeleteGastoId(null)}
      />

      <ConfirmModal
        open={Boolean(deleteRecId)}
        title="Eliminar gasto recurrente"
        description="Ya no aparecerán recordatorios de este gasto."
        confirmLabel="Eliminar"
        tone="danger"
        onConfirm={() => {
          if (deleteRecId) onDeleteRecurrente(deleteRecId);
          setDeleteRecId(null);
        }}
        onCancel={() => setDeleteRecId(null)}
      />
    </div>
  );
};
