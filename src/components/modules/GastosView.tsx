import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  Camera,
  CheckCircle2,
  Edit3,
  Plus,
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

  // Vista Operario: botón grande Nuevo gasto + historial sin valores ni totales en COP
  if (!isAdmin) {
    const recientes = [...gastos]
      .filter((g) => !g.eliminadoEn)
      .sort((a, b) => b.fecha.localeCompare(a.fecha) || b.actualizadoEn.localeCompare(a.actualizadoEn))
      .slice(0, 20);

    return (
      <div className="space-y-4">
        <div className={`${FARM_UI.card} p-5`}>
          <h1 className="font-display text-lg font-extrabold text-[#3B2314] dark:text-[#FFF4E2]">
            Gastos generales de la granja
          </h1>
          <p className="mt-1 text-xs text-[#6B4A2E] dark:text-[#DFC5A6]">
            Registra gastos simples permitidos (transporte, agua u otros). El Administrador revisará los montos y totales.
          </p>
          <button
            type="button"
            onClick={() => onOpenNuevoGasto(null, null)}
            className={`${FARM_UI.btnPrimary} mt-4 min-h-[54px] w-full text-base`}
          >
            <Plus className="h-5 w-5" strokeWidth={2.5} />
            Nuevo gasto
          </button>
        </div>

        <div className={FARM_UI.card}>
          <div className="border-b border-[#DCC3A1] px-4 py-3 text-sm font-bold text-[#3B2314] dark:border-[#5C402D] dark:text-[#FFF4E2]">
            Últimos gastos registrados ({recientes.length})
          </div>
          {recientes.length === 0 ? (
            <p className="p-6 text-center text-xs text-[#6B4A2E] dark:text-[#DFC5A6]">
              Aún no hay gastos registrados.
            </p>
          ) : (
            <div className="divide-y divide-[#E8D6BC] dark:divide-[#5C402D]">
              {recientes.map((g) => {
                const cat = catMap.get(g.categoriaId);
                return (
                  <div key={g.id} className="flex items-center justify-between gap-3 px-4 py-3 text-xs">
                    <div className="flex min-w-0 items-center gap-3">
                      <span
                        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-white"
                        style={{ backgroundColor: cat?.colorHex ?? '#6B4A2E' }}
                      >
                        {renderCategoriaGastoIcon(cat?.icono ?? 'tag', 'h-4 w-4')}
                      </span>
                      <div className="min-w-0">
                        <p className="truncate font-bold text-[#3B2314] dark:text-[#FFF4E2]">
                          {cat?.nombre ?? g.categoriaId}
                          {g.nombrePersonalizado ? ` (${g.nombrePersonalizado})` : ''} · {g.descripcion}
                        </p>
                        <p className="text-[#6B4A2E] dark:text-[#DFC5A6]">
                          {formatDateCO(g.fecha)}
                          {g.loteIds.includes('GRANJA') || g.loteIds.length === 0
                            ? ' · Toda la granja'
                            : ` · ${g.loteIds.map((id) => loteMap.get(id) ?? id).join(', ')}`}
                        </p>
                      </div>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      {g.fotoComprobanteDataUrl && (
                        <button
                          type="button"
                          onClick={() => setLightboxFoto(g.fotoComprobanteDataUrl!)}
                          className="rounded-full border border-[#DCC3A1] p-2 text-[#6B4A2E] dark:border-[#5C402D] dark:text-[#DFC5A6]"
                          aria-label="Ver comprobante"
                        >
                          <Camera className="h-3.5 w-3.5" strokeWidth={2.25} />
                        </button>
                      )}
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                          g.revisadoPorAdmin
                            ? 'bg-[#EDF5E6] text-[#3F6B23] dark:bg-[#233818] dark:text-[#B9E29A]'
                            : 'bg-[#FFF3D6] text-[#6B4200] dark:bg-[#4A3211] dark:text-[#FCE09A]'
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
                className="absolute -right-2 -top-2 flex h-10 w-10 items-center justify-center rounded-full bg-white text-[#3B2314] shadow-lg"
              >
                <X className="h-5 w-5" />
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
          <h2 className="font-display text-lg font-extrabold text-[#3B2314] dark:text-[#FFF4E2]">
            Gastos generales de granja
          </h2>
          <p className="text-xs text-[#6B4A2E] dark:text-[#DFC5A6]">
            Registra fletes, agua, nómina, medicinas y otros gastos (se reparten en el costo por lote).
          </p>
        </div>
        <button
          type="button"
          onClick={() => onOpenNuevoGasto(null, null)}
          className={`${FARM_UI.btnPrimary} min-h-[52px] px-5 text-base`}
        >
          <Plus className="h-5 w-5" strokeWidth={2.5} />
          Nuevo gasto
        </button>
      </div>

      {/* Alertas: Gastos pendientes de revisión + Recurrentes vencidos */}
      {estado.pendientesRevisionCount > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#F2A81D] bg-[#FEF4DA] px-4 py-3 text-xs text-[#3B2314] dark:border-[#F7BC46] dark:bg-[#473317] dark:text-[#FFF4E2]">
          <div className="flex items-center gap-2 font-bold">
            <AlertCircle className="h-4 w-4 shrink-0 text-[#B87B0C] dark:text-[#F7BC46]" />
            Hay {estado.pendientesRevisionCount} gasto(s) registrados por Operario pendientes de revisión.
          </div>
        </div>
      )}

      {estado.recurrentesVencidos.length > 0 && (
        <div className="space-y-2 rounded-2xl border border-[#C8372D]/45 bg-[#FDECEA]/70 p-3.5 text-xs text-[#6A1B16] dark:border-[#E66358]/50 dark:bg-[#49201C] dark:text-[#FFDAD6]">
          <p className="flex items-center gap-1.5 font-extrabold">
            <Repeat className="h-4 w-4 shrink-0" />
            Gastos recurrentes por registrar ({estado.recurrentesVencidos.length}):
          </p>
          <div className="space-y-1.5">
            {estado.recurrentesVencidos.map((rec) => {
              const cat = catMap.get(rec.categoriaId);
              return (
                <div
                  key={rec.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-white/75 px-3 py-2 dark:bg-[#33231A]"
                >
                  <span>
                    <strong>{cat?.nombre ?? rec.categoriaId}</strong>: {rec.descripcion} ·{' '}
                    <span className="tabular-nums-mono font-bold">{formatCOP(rec.valorCOP)}</span> (vence{' '}
                    {formatDateCO(rec.proximoVencimiento)})
                  </span>
                  <button
                    type="button"
                    onClick={() => onOpenNuevoGasto(null, rec)}
                    className="min-h-[36px] rounded-full bg-[#C8372D] px-3.5 text-xs font-bold text-white hover:bg-[#AD2D24]"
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
          <p className="text-xs font-semibold text-[#6B4A2E] dark:text-[#DFC5A6]">
            Gastos del período
          </p>
          <p className="font-display mt-1 text-2xl font-extrabold text-[#C8372D] tabular-nums-mono dark:text-[#E66358]">
            {formatCOP(estado.totalGastosCOP)}
          </p>
          <p className="mt-1 text-[11px] text-[#6B4A2E] dark:text-[#DFC5A6]">
            {gastosBuscados.length} movimiento(s)
          </p>
        </div>

        <div className={`${FARM_UI.card} p-4`}>
          <p className="text-xs font-semibold text-[#6B4A2E] dark:text-[#DFC5A6]">
            Ingresos por ventas (mismo período)
          </p>
          <p className="font-display mt-1 text-2xl font-extrabold text-[#3F6B23] tabular-nums-mono dark:text-[#82B95C]">
            {formatCOP(estado.totalIngresosVentasCOP)}
          </p>
          <p className="mt-1 text-[11px] text-[#6B4A2E] dark:text-[#DFC5A6]">
            Bodega de huevo
          </p>
        </div>

        <div className={`${FARM_UI.card} p-4`}>
          <p className="text-xs font-semibold text-[#6B4A2E] dark:text-[#DFC5A6]">
            Ventas menos Gastos generales
          </p>
          <p
            className={`font-display mt-1 text-2xl font-extrabold tabular-nums-mono ${
              estado.diferenciaNetaCOP >= 0
                ? 'text-[#3F6B23] dark:text-[#82B95C]'
                : 'text-[#C8372D] dark:text-[#E66358]'
            }`}
          >
            {formatCOP(estado.diferenciaNetaCOP)}
          </p>
          <p className="mt-1 text-[11px] text-[#6B4A2E] dark:text-[#DFC5A6]">
            Referencia de flujo (sin compras concentrado)
          </p>
        </div>
      </div>

      {/* Filtros */}
      <div className={`${FARM_UI.card} space-y-3 p-4`}>
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-full border border-[#DCC3A1] bg-[#FFF8EC] p-1 dark:border-[#5C402D] dark:bg-[#241710]">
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
                className={`min-h-[38px] rounded-full px-3 text-xs font-bold transition-colors ${
                  periodo === id && !desdeCustom && !hastaCustom
                    ? 'bg-[#C8372D] text-white'
                    : 'text-[#6B4A2E] dark:text-[#DFC5A6]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <select
            value={filterCategoriaId}
            onChange={(e) => setFilterCategoriaId(e.target.value)}
            className={`${FARM_UI.input} !min-h-[42px] w-auto !text-xs`}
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
            className={`${FARM_UI.input} !min-h-[42px] w-auto !text-xs`}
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
            <Search className="pointer-events-none absolute left-3.5 top-3.5 h-4 w-4 text-[#6B4A2E]" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Buscar descripción o proveedor..."
              className={`${FARM_UI.input} !min-h-[42px] !pl-9 !text-xs`}
            />
          </div>
          <input
            type="date"
            value={desdeCustom}
            onChange={(e) => setDesdeCustom(e.target.value)}
            aria-label="Desde fecha"
            className={`${FARM_UI.input} !min-h-[42px] !text-xs tabular-nums-mono`}
          />
          <input
            type="date"
            value={hastaCustom}
            onChange={(e) => setHastaCustom(e.target.value)}
            aria-label="Hasta fecha"
            className={`${FARM_UI.input} !min-h-[42px] !text-xs tabular-nums-mono`}
          />
        </div>
      </div>

      {/* Gráfica por categoría + desglose */}
      {estado.porCategoria.length > 0 && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <div className={`${FARM_UI.card} p-4`}>
            <h3 className="font-display text-sm font-extrabold text-[#3B2314] dark:text-[#FFF4E2]">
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
                    tick={{ fontSize: 11, fill: '#6B4A2E', fontWeight: 700 }}
                  />
                  <Tooltip
                    formatter={(val: unknown) => formatCOP(Number(val ?? 0))}
                    contentStyle={{
                      borderRadius: '14px',
                      borderColor: '#DCC3A1',
                      fontSize: '12px',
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
            <h3 className="font-display text-sm font-extrabold text-[#3B2314] dark:text-[#FFF4E2]">
              Desglose y rubro contable
            </h3>
            <div className="mt-2 divide-y divide-[#E8D6BC] dark:divide-[#5C402D]">
              {estado.porCategoria.map((c) => (
                <div key={c.categoriaId} className="flex items-center justify-between gap-2 py-2 text-xs">
                  <div className="flex min-w-0 items-center gap-2">
                    <span
                      className="h-3 w-3 shrink-0 rounded-full"
                      style={{ backgroundColor: c.colorHex }}
                    />
                    <div className="min-w-0">
                      <p className="truncate font-bold text-[#3B2314] dark:text-[#FFF4E2]">
                        {c.nombre} ({c.cantidad})
                      </p>
                      <p className="truncate text-[11px] text-[#6B4A2E] dark:text-[#DFC5A6]">
                        Rubro: {RUBROS_PRODUCCION_LABELS[c.rubroEquivalente]}
                      </p>
                    </div>
                  </div>
                  <div className="shrink-0 text-right tabular-nums-mono">
                    <p className="font-extrabold text-[#3B2314] dark:text-[#FFF4E2]">
                      {formatCOP(c.totalCOP)}
                    </p>
                    <p className="text-[11px] text-[#6B4A2E] dark:text-[#DFC5A6]">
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
        <div className="flex items-center justify-between border-b border-[#DCC3A1] px-4 py-3 dark:border-[#5C402D]">
          <h3 className="font-display text-sm font-extrabold text-[#3B2314] dark:text-[#FFF4E2]">
            Movimientos de gastos ({gastosBuscados.length})
          </h3>
          {activeRecurrentes.length > 0 && (
            <button
              type="button"
              onClick={() => setShowRecurrentes((v) => !v)}
              className="inline-flex min-h-[34px] items-center gap-1 text-xs font-bold text-[#6B4A2E] hover:underline dark:text-[#F2A81D]"
            >
              <Repeat className="h-3.5 w-3.5" />
              Recurrentes ({activeRecurrentes.length})
            </button>
          )}
        </div>

        {showRecurrentes && activeRecurrentes.length > 0 && (
          <div className="border-b border-[#DCC3A1] bg-[#FFF8EC] p-3.5 dark:border-[#5C402D] dark:bg-[#241710]">
            <p className="text-xs font-extrabold text-[#3B2314] dark:text-[#FFF4E2]">
              Plantillas de gastos recurrentes
            </p>
            <div className="mt-2 space-y-2">
              {activeRecurrentes.map((rec) => {
                const cat = catMap.get(rec.categoriaId);
                return (
                  <div
                    key={rec.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#DCC3A1] bg-[#FFFDF7] px-3 py-2 text-xs dark:border-[#5C402D] dark:bg-[#33231A]"
                  >
                    <div>
                      <p className="font-bold">
                        {cat?.nombre ?? rec.categoriaId} · {rec.descripcion} ·{' '}
                        <span className="tabular-nums-mono">{formatCOP(rec.valorCOP)}</span>
                      </p>
                      <p className="text-[11px] text-[#6B4A2E] dark:text-[#DFC5A6]">
                        Frecuencia: {rec.frecuencia} · Próximo:{' '}
                        {formatDateCO(rec.proximoVencimiento)} ·{' '}
                        {rec.activo ? 'Activo' : 'Pausado'}
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => onToggleRecurrente(rec)}
                        className="rounded-full border border-[#DCC3A1] px-2.5 py-1 text-[11px] font-bold dark:border-[#5C402D]"
                      >
                        {rec.activo ? 'Pausar' : 'Activar'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteRecId(rec.id)}
                        className="rounded-full p-1.5 text-[#C8372D] hover:bg-[#FDECEA]"
                        aria-label="Eliminar recurrente"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {gastosBuscados.length === 0 ? (
          <p className="p-6 text-center text-xs text-[#6B4A2E] dark:text-[#DFC5A6]">
            No hay gastos que coincidan con el filtro seleccionado.
          </p>
        ) : (
          <div className="divide-y divide-[#E8D6BC] dark:divide-[#5C402D]">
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
                  className="flex flex-wrap items-start justify-between gap-3 px-4 py-3 text-xs"
                >
                  <div className="flex min-w-0 flex-1 items-start gap-3">
                    <span
                      className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-white"
                      style={{ backgroundColor: cat?.colorHex ?? '#6B4A2E' }}
                    >
                      {renderCategoriaGastoIcon(cat?.icono ?? 'tag', 'h-4 w-4')}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-extrabold text-[#3B2314] dark:text-[#FFF4E2]">
                          {cat?.nombre ?? g.categoriaId}
                          {g.nombrePersonalizado ? ` (${g.nombrePersonalizado})` : ''}
                        </span>
                        <span className="text-[#6B4A2E] dark:text-[#DFC5A6]">
                          · {g.descripcion}
                        </span>
                        {!g.revisadoPorAdmin && (
                          <span className="rounded-full bg-[#FFF3D6] px-2 py-0.5 text-[10px] font-bold text-[#6B4200] dark:bg-[#4A3211] dark:text-[#FCE09A]">
                            Pendiente revisión
                          </span>
                        )}
                      </div>
                      <p className="mt-0.5 text-[11px] text-[#6B4A2E] dark:text-[#DFC5A6]">
                        {formatDateCO(g.fecha)}
                        {g.proveedor ? ` · Prov: ${g.proveedor}` : ''}
                        {` · ${g.formaPago}`}
                        {g.loteIds.includes('GRANJA') || g.loteIds.length === 0
                          ? ' · Toda la granja'
                          : ` · ${g.loteIds.map((id) => loteMap.get(id) ?? id).join(', ')}`}
                      </p>
                      {reparto.length > 1 && (
                        <p className="mt-0.5 text-[10px] text-[#6B4A2E]/85 tabular-nums-mono dark:text-[#DFC5A6]/80">
                          Reparto: {reparto.map((r) => `${r.numeroLote} ${formatNumber(r.porcentaje, 0)}%`).join(' · ')}
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center gap-1.5">
                    <span className="mr-1 font-display text-sm font-extrabold text-[#3B2314] tabular-nums-mono dark:text-[#FFF4E2]">
                      {formatCOP(g.valorCOP)}
                    </span>

                    {!g.revisadoPorAdmin && (
                      <button
                        type="button"
                        onClick={() => onAprobarGasto(g)}
                        className="inline-flex min-h-[36px] items-center gap-1 rounded-full bg-[#3F6B23] px-2.5 text-[11px] font-bold text-white hover:bg-[#32571B]"
                        title="Aprobar gasto"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Aprobar
                      </button>
                    )}

                    {g.fotoComprobanteDataUrl && (
                      <button
                        type="button"
                        onClick={() => setLightboxFoto(g.fotoComprobanteDataUrl!)}
                        className="flex min-h-[38px] min-w-[38px] items-center justify-center rounded-full border border-[#DCC3A1] text-[#6B4A2E] hover:bg-[#FFF8EC] dark:border-[#5C402D] dark:text-[#DFC5A6]"
                        aria-label="Ver foto del recibo"
                      >
                        <Camera className="h-4 w-4" />
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => onOpenNuevoGasto(g, null)}
                      className="flex min-h-[38px] min-w-[38px] items-center justify-center rounded-full border border-[#DCC3A1] text-[#6B4A2E] hover:bg-[#FFF8EC] dark:border-[#5C402D] dark:text-[#DFC5A6]"
                      aria-label="Editar gasto"
                    >
                      <Edit3 className="h-4 w-4" />
                    </button>

                    <button
                      type="button"
                      onClick={() => setDeleteGastoId(g.id)}
                      className="flex min-h-[38px] min-w-[38px] items-center justify-center rounded-full text-[#C8372D] hover:bg-[#FDECEA] dark:text-[#E66358]"
                      aria-label="Eliminar gasto"
                    >
                      <Trash2 className="h-4 w-4" />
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
              className="absolute -right-2 -top-2 flex h-10 w-10 items-center justify-center rounded-full bg-white text-[#3B2314] shadow-lg"
            >
              <X className="h-5 w-5" />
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
