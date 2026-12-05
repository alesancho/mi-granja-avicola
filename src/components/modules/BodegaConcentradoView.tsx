import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Edit3,
  Package,
  PackagePlus,
  Plus,
  Scale,
  Trash2,
  Truck,
  Wheat,
} from 'lucide-react';
import { FARM_UI } from '../../theme/farmTheme';
import {
  FASE_CONCENTRADO_LABELS,
  FASES_CONCENTRADO,
  FaseConcentrado,
  HistorialCambio,
  Lote,
  MovimientoConcentrado,
  ProductoConcentrado,
  RegistroAlimentoDia,
  RegistroDiarioLevante,
  RegistroDiarioProduccion,
  UserProfile,
} from '../../types/farm';
import { computeConcentradoEstado, formatRegistroAutoria } from '../../utils/calculations';
import { formatCOP, formatDateCO, formatNumber } from '../../utils/formatters';
import { nextHlc } from '../../utils/hlc';
import { ConfirmModal } from '../ui/ConfirmModal';
import { HorizontalScrollTable } from '../ui/HorizontalScrollTable';
import { HelpButton } from '../ui/TutorialModal';
import { ConcentradoModalMode } from './ConcentradoMovModal';

interface BodegaConcentradoViewProps {
  granjaId: string;
  dispositivoId: string;
  activeUser: UserProfile;
  lotes: Lote[];
  productos: ProductoConcentrado[];
  movimientos: MovimientoConcentrado[];
  registrosLevante: RegistroDiarioLevante[];
  registrosProduccion: RegistroDiarioProduccion[];
  registrosAlimentoDia?: RegistroAlimentoDia[];
  historialPorRegistro?: Record<string, HistorialCambio[]>;
  onSaveProducto: (prod: ProductoConcentrado) => Promise<void>;
  onDeleteMovimiento: (id: string) => void;
  onOpenMovModal: (
    mode: ConcentradoModalMode,
    productoId?: string,
    editingMov?: MovimientoConcentrado | null
  ) => void;
}

export const BodegaConcentradoView: React.FC<BodegaConcentradoViewProps> = ({
  granjaId,
  dispositivoId,
  activeUser,
  lotes,
  productos,
  movimientos,
  registrosLevante,
  registrosProduccion,
  registrosAlimentoDia = [],
  historialPorRegistro,
  onSaveProducto,
  onDeleteMovimiento,
  onOpenMovModal,
}) => {
  const isAdmin = activeUser.rol === 'Administrador';
  const [filterProductoId, setFilterProductoId] = useState<string>('TODOS');
  const [filterLoteId, setFilterLoteId] = useState<string>('TODOS');
  const [filterTipo, setFilterTipo] = useState<string>('TODOS');
  const [desdeFecha, setDesdeFecha] = useState<string>('');
  const [hastaFecha, setHastaFecha] = useState<string>('');

  const [editingProduct, setEditingProduct] = useState<ProductoConcentrado | null>(null);
  const [showProdForm, setShowProdForm] = useState(false);
  const [prodNombre, setProdNombre] = useState('');
  const [prodFase, setProdFase] = useState<FaseConcentrado>('postura_1');
  const [prodMarca, setProdMarca] = useState('');
  const [prodKg, setProdKg] = useState('40');
  const [prodMin, setProdMin] = useState('15');
  const [prodActivo, setProdActivo] = useState(true);
  const [deleteMovTarget, setDeleteMovTarget] = useState<MovimientoConcentrado | null>(null);

  const estado = useMemo(
    () =>
      computeConcentradoEstado(
        productos,
        movimientos,
        registrosLevante,
        registrosProduccion,
        lotes,
        '9999-12-31',
        registrosAlimentoDia
      ),
    [productos, movimientos, registrosLevante, registrosProduccion, lotes, registrosAlimentoDia]
  );

  const movById = useMemo(() => new Map(movimientos.map((m) => [m.id, m])), [movimientos]);

  const comprasPendientes = useMemo(
    () =>
      movimientos
        .filter((m) => !m.eliminadoEn && m.tipo === 'entrada' && m.precioPendiente)
        .sort((a, b) => b.fecha.localeCompare(a.fecha)),
    [movimientos]
  );

  const ledgerFiltrado = useMemo(() => {
    return [...estado.ledger]
      .reverse()
      .filter((e) => {
        if (filterProductoId !== 'TODOS' && e.productoId !== filterProductoId) return false;
        if (filterLoteId !== 'TODOS' && e.loteId !== filterLoteId) return false;
        if (filterTipo !== 'TODOS' && e.tipo !== filterTipo) return false;
        if (desdeFecha && e.fecha < desdeFecha) return false;
        if (hastaFecha && e.fecha > hastaFecha) return false;
        return true;
      });
  }, [estado.ledger, filterProductoId, filterLoteId, filterTipo, desdeFecha, hastaFecha]);

  const openProductEditor = (prod?: ProductoConcentrado) => {
    if (prod) {
      setEditingProduct(prod);
      setProdNombre(prod.nombre);
      setProdFase(prod.fase);
      setProdMarca(prod.marca);
      setProdKg(String(prod.kgPorBulto));
      setProdMin(String(prod.stockMinimoBultos));
      setProdActivo(prod.activo);
    } else {
      setEditingProduct(null);
      setProdNombre('');
      setProdFase('postura_1');
      setProdMarca('');
      setProdKg('40');
      setProdMin('15');
      setProdActivo(true);
    }
    setShowProdForm(true);
  };

  const handleSaveProdForm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!prodNombre.trim()) return;
    const now = new Date().toISOString();
    const rec: ProductoConcentrado = {
      id: editingProduct?.id ?? crypto.randomUUID(),
      granjaId,
      dispositivoId,
      creadoEn: editingProduct?.creadoEn ?? now,
      actualizadoEn: nextHlc(dispositivoId),
      eliminadoEn: null,
      autor: `${activeUser.nombre} (${activeUser.rol})`,
      nombre: prodNombre.trim(),
      fase: prodFase,
      marca: prodMarca.trim() || 'Genérica',
      kgPorBulto: Math.max(1, Number(prodKg || 40)),
      stockMinimoBultos: Math.max(0, Number(prodMin || 0)),
      activo: prodActivo,
    };
    await onSaveProducto(rec);
    setShowProdForm(false);
    setEditingProduct(null);
  };

  const activeLotes = useMemo(() => lotes.filter((l) => !l.eliminadoEn), [lotes]);

  return (
    <div className="space-y-4">
      {/* Encabezado y acciones */}
      <div className={`${FARM_UI.card} p-4`}>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <Wheat className="h-5 w-5 text-[#8A5300] dark:text-[#FFD27D]" strokeWidth={2} />
              <h2 className={`text-lg ${FARM_UI.headingText}`}>
                Bodega única de concentrado
              </h2>
            </div>
            <p className={`mt-0.5 ${FARM_UI.helperText}`}>
              Inventario único de alimento para toda la granja · Separado de la bodega de huevo
            </p>
          </div>
          <HelpButton
            title="Bodega de concentrado"
            body="Todas las compras de bultos entran aquí y el consumo diario de cada lote se descuenta automáticamente. Si el concentrado llega a cero, la app bloquea el consumo hasta registrar la entrada."
          />
        </div>

        {/* KPIs principales */}
        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className={`${FARM_UI.cardSoft} p-3.5`}>
            <p className={`text-[13px] font-semibold ${FARM_UI.mutedText}`}>Total en bodega</p>
            <p className="font-display mt-1 text-2xl font-extrabold text-[#2B1D10] tabular-nums dark:text-[#FFF8EC]">
              {formatNumber(estado.totalSaldoBultos, 1)} bultos
            </p>
            <p className={`text-[13px] tabular-nums ${FARM_UI.mutedText}`}>
              {formatNumber(estado.totalSaldoKg, 0)} kg disponibles
            </p>
          </div>

          <div
            className={`rounded-[16px] border p-3.5 ${
              estado.alertaFarmPocosDias
                ? 'border-[#B3261E] bg-[#FDECEB] text-[#8E1C16] dark:border-[#F27C74] dark:bg-[#4A1D19] dark:text-[#FFDAD6]'
                : 'border-[#E8D9B8] bg-[#FFF8EC] text-[#2B1D10] dark:border-[#4A3625] dark:bg-[#312317] dark:text-[#FFF8EC]'
            }`}
          >
            <p className="text-[13px] font-semibold opacity-90">Autonomía estimada (últ. 7 d)</p>
            <p className="font-display mt-1 text-2xl font-extrabold tabular-nums">
              {estado.diasAutonomiaFarm !== null
                ? `${formatNumber(estado.diasAutonomiaFarm, 1)} días`
                : 'Sin consumo'}
            </p>
            <p className="text-[13px] tabular-nums opacity-90">
              Prom: {formatNumber(estado.consumoDiarioPromedio7dFarmKg, 1)} kg/día (todos los lotes)
            </p>
          </div>

          <div className={`${FARM_UI.cardSoft} p-3.5`}>
            <p className={`text-[13px] font-semibold ${FARM_UI.mutedText}`}>Estado y alertas</p>
            <p className="font-display mt-1 text-lg font-extrabold text-[#2B1D10] dark:text-[#FFF8EC]">
              {estado.alertaPocosDiasCount > 0
                ? `${estado.alertaPocosDiasCount} prod. < 3 días`
                : estado.alertaStockMinimoCount > 0
                ? `${estado.alertaStockMinimoCount} prod. bajo mínimo`
                : 'Stock saludable'}
            </p>
            <p className={FARM_UI.helperText}>
              {isAdmin && estado.comprasPrecioPendienteTotal > 0
                ? `${estado.comprasPrecioPendienteTotal} entrada(s) con precio pendiente`
                : `${estado.productos.length} producto(s) configurado(s)`}
            </p>
          </div>
        </div>

        {/* Botonera principal */}
        <div className="mt-4 flex flex-wrap gap-3">
          <button
            type="button"
            onClick={() => onOpenMovModal('entrada')}
            className={FARM_UI.btnGreenOutline}
          >
            <PackagePlus className="h-6 w-6 shrink-0" strokeWidth={2} />
            <span>Recibir concentrado</span>
          </button>
          {isAdmin && (
            <>
              <button
                type="button"
                onClick={() => onOpenMovModal('otra_salida')}
                className={FARM_UI.btnSecondary}
              >
                <Truck className="h-5 w-5" strokeWidth={2} />
                Salida sin venta
              </button>
              <button
                type="button"
                onClick={() => onOpenMovModal('ajuste')}
                className={FARM_UI.btnSecondary}
              >
                <Scale className="h-5 w-5 text-[#1F4A2A] dark:text-[#7CD481]" strokeWidth={2} />
                Ajuste físico
              </button>
              <button
                type="button"
                onClick={() => openProductEditor()}
                className={FARM_UI.btnSecondary}
              >
                <Plus className="h-5 w-5" strokeWidth={2} />
                Agregar producto
              </button>
            </>
          )}
        </div>
      </div>

      {/* Alertas visibles para Operario y Administrador */}
      {estado.productos.some((p) => p.alertaPocosDias || p.alertaStockMinimo) && (
        <div className="space-y-2">
          {estado.productos
            .filter((p) => p.alertaPocosDias)
            .map((p) => (
              <div
                key={`red-${p.producto.id}`}
                className={`${FARM_UI.alertDanger} flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-[13px] font-bold`}
              >
                <div className="flex items-center gap-2">
                  <AlertTriangle className="h-4 w-4 shrink-0" strokeWidth={2} />
                  <span>
                    Alerta crítica: {p.producto.nombre} alcanza solo para{' '}
                    {formatNumber(p.diasAutonomia ?? 0, 1)} días ({formatNumber(p.saldoBultos, 1)} bultos).
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => onOpenMovModal('entrada', p.producto.id)}
                  className="min-h-[44px] underline"
                >
                  Recibir concentrado
                </button>
              </div>
            ))}

          {estado.productos
            .filter((p) => !p.alertaPocosDias && p.alertaStockMinimo)
            .map((p) => (
              <div
                key={`yel-${p.producto.id}`}
                className={`${FARM_UI.alertWarning} flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-[13px] font-bold`}
              >
                <div className="flex items-center gap-2">
                  <AlertTriangle className="h-4 w-4 shrink-0" strokeWidth={2} />
                  <span>
                    Stock bajo mínimo: {p.producto.nombre} tiene{' '}
                    {formatNumber(p.saldoBultos, 1)} bultos (mínimo {p.producto.stockMinimoBultos}).
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => onOpenMovModal('entrada', p.producto.id)}
                  className="min-h-[44px] underline"
                >
                  Recibir concentrado
                </button>
              </div>
            ))}
        </div>
      )}

      {/* Entradas con precio pendiente (solo Admin) */}
      {isAdmin && comprasPendientes.length > 0 && (
        <div className={`${FARM_UI.alertWarning} border-2 p-4`}>
          <p className="font-display text-sm font-extrabold">
            Entradas con precio pendiente ({comprasPendientes.length})
          </p>
          <p className="mt-0.5 text-[13px]">
            Completa el precio por bulto para que el costo promedio del alimento se actualice.
          </p>
          <div className="mt-3 space-y-2">
            {comprasPendientes.map((m) => {
              const prod = productos.find((p) => p.id === m.productoId);
              return (
                <div
                  key={m.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-[16px] border border-[#E8D9B8] bg-[#FFFFFF] px-3.5 py-2.5 text-[13px] text-[#2B1D10] dark:border-[#4A3625] dark:bg-[#261B12] dark:text-[#FFF8EC]"
                >
                  <div>
                    <p className="font-bold">
                      {formatDateCO(m.fecha)} · {prod?.nombre ?? 'Concentrado'} ·{' '}
                      {formatNumber(m.cantidadBultos, 1)} bultos ({formatNumber(m.cantidadKg, 0)} kg)
                    </p>
                    <p className={FARM_UI.helperText}>
                      {m.proveedor || 'Sin proveedor'} {m.numeroFactura ? `· Doc ${m.numeroFactura}` : ''} ·{' '}
                      <span className="font-bold text-[#8A5300] dark:text-[#FFD27D]">Precio pendiente</span>
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onOpenMovModal('completar_precio', m.productoId, m)}
                    className={`${FARM_UI.btnMoney} !min-h-[44px] px-4 text-[14px]`}
                  >
                    Completar precio
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Formulario crear/editar producto (solo Admin) */}
      {isAdmin && showProdForm && (
        <form onSubmit={handleSaveProdForm} className={`${FARM_UI.card} space-y-3 p-4`}>
          <h3 className={`text-sm ${FARM_UI.headingText}`}>
            {editingProduct ? `Editar producto: ${editingProduct.nombre}` : 'Agregar producto de concentrado'}
          </h3>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label className={`block text-[13px] font-bold ${FARM_UI.mutedText}`}>Nombre</label>
              <input
                type="text"
                value={prodNombre}
                onChange={(e) => setProdNombre(e.target.value)}
                placeholder="Ej. Solla Ponedora Fase 1"
                className={`mt-1 ${FARM_UI.input}`}
                required
              />
            </div>
            <div>
              <label className={`block text-[13px] font-bold ${FARM_UI.mutedText}`}>Fase</label>
              <select
                value={prodFase}
                onChange={(e) => setProdFase(e.target.value as FaseConcentrado)}
                className={`mt-1 ${FARM_UI.input}`}
              >
                {FASES_CONCENTRADO.map((f) => (
                  <option key={f} value={f}>
                    {FASE_CONCENTRADO_LABELS[f]}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className={`block text-[13px] font-bold ${FARM_UI.mutedText}`}>Marca</label>
              <input
                type="text"
                value={prodMarca}
                onChange={(e) => setProdMarca(e.target.value)}
                placeholder="Ej. Italcol / Solla"
                className={`mt-1 ${FARM_UI.input}`}
              />
            </div>
            <div>
              <label className={`block text-[13px] font-bold ${FARM_UI.mutedText}`}>Kilos por bulto</label>
              <input
                type="number"
                min={1}
                value={prodKg}
                onChange={(e) => setProdKg(e.target.value)}
                className={`mt-1 ${FARM_UI.input} tabular-nums`}
                required
              />
            </div>
            <div>
              <label className={`block text-[13px] font-bold ${FARM_UI.mutedText}`}>Stock mínimo (bultos)</label>
              <input
                type="number"
                min={0}
                value={prodMin}
                onChange={(e) => setProdMin(e.target.value)}
                className={`mt-1 ${FARM_UI.input} tabular-nums`}
              />
            </div>
            <div className="flex items-end">
              <label className="flex min-h-[44px] cursor-pointer items-center gap-2 text-[13px] font-bold">
                <input
                  type="checkbox"
                  checked={prodActivo}
                  onChange={(e) => setProdActivo(e.target.checked)}
                  className="h-5 w-5 accent-[#1F4A2A]"
                />
                Producto activo
              </label>
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowProdForm(false)}
              className={FARM_UI.btnSecondary}
            >
              Cancelar
            </button>
            <button type="submit" className={FARM_UI.btnPrimary}>
              Guardar producto
            </button>
          </div>
        </form>
      )}

      {/* Saldos por producto */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {estado.productos.map((st) => {
          const p = st.producto;
          const borderClass = st.alertaPocosDias || st.saldoNegativo
            ? 'border-2 border-[#B3261E] dark:border-[#F27C74]'
            : st.alertaStockMinimo
            ? 'border-2 border-[#F2A81D] dark:border-[#F5B536]'
            : 'border border-[#E8D9B8] dark:border-[#4A3625]';
          return (
            <div
              key={p.id}
              className={`rounded-[16px] bg-[#FFFFFF] p-4 shadow-[0_2px_10px_rgba(43,29,16,0.05)] dark:bg-[#261B12] dark:shadow-none ${borderClass}`}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="rounded-full border border-[#E8D9B8] bg-[#FFFDF7] px-2.5 py-0.5 text-[13px] font-bold text-[#5E4630] dark:border-[#4A3625] dark:bg-[#312317] dark:text-[#DFCEB4]">
                      {FASE_CONCENTRADO_LABELS[p.fase]}
                    </span>
                    {!p.activo && (
                      <span className="rounded-full border border-[#E8D9B8] bg-[#FFF1D6] px-2.5 py-0.5 text-[13px] font-bold text-[#8A5300] dark:border-[#4A3625] dark:bg-[#3D290D] dark:text-[#FFD27D]">
                        Inactivo
                      </span>
                    )}
                  </div>
                  <h3 className="font-display mt-1 truncate text-base font-extrabold text-[#2B1D10] dark:text-[#FFF8EC]">
                    {p.nombre}
                  </h3>
                  <p className={FARM_UI.helperText}>
                    {p.marca} · {p.kgPorBulto} kg/bulto · Mín: {p.stockMinimoBultos}
                  </p>
                </div>
                {isAdmin && (
                  <button
                    type="button"
                    onClick={() => openProductEditor(p)}
                    className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full border border-[#E8D9B8] text-[#5E4630] hover:bg-[#FFF8EC] dark:border-[#4A3625] dark:text-[#DFCEB4]"
                    aria-label={`Editar ${p.nombre}`}
                  >
                    <Edit3 className="h-4 w-4" strokeWidth={2} />
                  </button>
                )}
              </div>

              <div className="mt-3 flex items-baseline justify-between border-t border-[#E8D9B8] pt-3 dark:border-[#4A3625]">
                <div>
                  <p className="font-display text-2xl font-extrabold text-[#2B1D10] tabular-nums dark:text-[#FFF8EC]">
                    {formatNumber(st.saldoBultos, 1)} bultos
                  </p>
                  <p className={`${FARM_UI.helperText} tabular-nums`}>
                    {formatNumber(st.saldoKg, 1)} kg
                  </p>
                </div>
                <div className="text-right text-[13px]">
                  <p
                    className={`font-bold ${
                      st.alertaPocosDias
                        ? 'text-[#B3261E] dark:text-[#F27C74]'
                        : 'text-[#2E7D32] dark:text-[#7CD481]'
                    }`}
                  >
                    {st.diasAutonomia !== null
                      ? `Alcanza ~${formatNumber(st.diasAutonomia, 1)} d`
                      : 'Sin consumo rec.'}
                  </p>
                  {isAdmin && st.costoPromedioPonderadoBultoCOP !== null && (
                    <p className={`${FARM_UI.helperText} tabular-nums`}>
                      Prom: {formatCOP(st.costoPromedioPonderadoBultoCOP)}/b
                    </p>
                  )}
                </div>
              </div>
            </div>
          );
        })}

        {estado.productos.length === 0 && (
          <div className={`${FARM_UI.card} col-span-full p-6 text-center`}>
            <Package className={`mx-auto h-8 w-8 ${FARM_UI.mutedText}`} strokeWidth={2} />
            <p className="mt-2 text-sm font-bold text-[#2B1D10] dark:text-[#FFF8EC]">
              Aún no hay productos en la bodega de concentrado
            </p>
            <p className={`mt-1 ${FARM_UI.helperText}`}>
              Toca &ldquo;Recibir concentrado&rdquo; para crear el primer producto y registrar tu compra.
            </p>
          </div>
        )}
      </div>

      {/* Movimientos y filtros */}
      <div className={FARM_UI.card}>
        <div className="border-b border-[#E8D9B8] p-4 dark:border-[#4A3625]">
          <h3 className={`text-sm ${FARM_UI.headingText}`}>
            Movimientos de concentrado ({ledgerFiltrado.length})
          </h3>
          <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-5">
            <select
              value={filterProductoId}
              onChange={(e) => setFilterProductoId(e.target.value)}
              className={`${FARM_UI.input} !min-h-[44px] !text-[13px]`}
            >
              <option value="TODOS">Todos los productos</option>
              {estado.productos.map((p) => (
                <option key={p.producto.id} value={p.producto.id}>
                  {p.producto.nombre}
                </option>
              ))}
            </select>
            <select
              value={filterLoteId}
              onChange={(e) => setFilterLoteId(e.target.value)}
              className={`${FARM_UI.input} !min-h-[44px] !text-[13px]`}
            >
              <option value="TODOS">Todos los lotes</option>
              {activeLotes.map((l) => (
                <option key={l.id} value={l.id}>
                  Lote {l.numeroLote}
                </option>
              ))}
            </select>
            <select
              value={filterTipo}
              onChange={(e) => setFilterTipo(e.target.value)}
              className={`${FARM_UI.input} !min-h-[44px] !text-[13px]`}
            >
              <option value="TODOS">Todos los movimientos</option>
              <option value="entrada">Entradas (compras)</option>
              <option value="consumo">Consumo diario</option>
              <option value="otra_salida">Salidas sin venta</option>
              <option value="ajuste">Ajustes físicos</option>
            </select>
            <input
              type="date"
              value={desdeFecha}
              onChange={(e) => setDesdeFecha(e.target.value)}
              aria-label="Desde fecha"
              className={`${FARM_UI.input} !min-h-[44px] !text-[13px]`}
            />
            <input
              type="date"
              value={hastaFecha}
              onChange={(e) => setHastaFecha(e.target.value)}
              aria-label="Hasta fecha"
              className={`${FARM_UI.input} !min-h-[44px] !text-[13px]`}
            />
          </div>
        </div>

        {ledgerFiltrado.length === 0 ? (
          <p className={`p-6 text-center ${FARM_UI.helperText}`}>
            No hay movimientos con los filtros seleccionados.
          </p>
        ) : (
          <HorizontalScrollTable className="pt-2">
            <table className="w-full border-collapse text-left text-[13px]">
              <thead>
                <tr className="border-b border-[#E8D9B8] bg-[#FFFDF7] text-[#5E4630] dark:border-[#4A3625] dark:bg-[#312317] dark:text-[#DFCEB4]">
                  <th className="px-3 py-2.5 font-semibold">Fecha</th>
                  <th className="px-3 py-2.5 font-semibold">Producto</th>
                  <th className="px-3 py-2.5 font-semibold">Tipo / Detalle</th>
                  <th className="px-3 py-2.5 text-right font-semibold">Bultos</th>
                  <th className="px-3 py-2.5 text-right font-semibold">Kg</th>
                  <th className="px-3 py-2.5 text-right font-semibold">Saldo después</th>
                  {isAdmin && <th className="px-3 py-2.5 text-right font-semibold">Valor</th>}
                  {isAdmin && <th className="px-3 py-2.5 text-right font-semibold">Acción</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E8D9B8] dark:divide-[#4A3625]">
                {ledgerFiltrado.slice(0, 120).map((e) => {
                  const rawMov = e.tipo !== 'consumo' ? movById.get(e.sourceRecordId) : undefined;
                  const tipoLabel =
                    e.tipo === 'entrada'
                      ? 'Compra / Entrada'
                      : e.tipo === 'consumo'
                      ? `Consumo · ${e.loteNombre ?? ''}`
                      : e.tipo === 'otra_salida'
                      ? `Salida sin venta (${e.motivo || 'salida'})`
                      : `Ajuste (${e.motivo || 'conteo'})`;
                  return (
                    <tr key={e.id}>
                      <td className="px-3 py-2 whitespace-nowrap tabular-nums">
                        {formatDateCO(e.fecha)}
                      </td>
                      <td className="px-3 py-2 font-semibold">{e.productoNombre}</td>
                      <td className="px-3 py-2">
                        <span className="font-bold">{tipoLabel}</span>
                        {(e.proveedor || e.numeroFactura) && (
                          <span className={`block ${FARM_UI.helperText}`}>
                            {[e.proveedor, e.numeroFactura ? `Doc ${e.numeroFactura}` : '']
                              .filter(Boolean)
                              .join(' · ')}
                          </span>
                        )}
                        {rawMov && formatRegistroAutoria(rawMov, historialPorRegistro?.[rawMov.id]) && (
                          <span className={`block ${FARM_UI.helperText}`}>
                            {formatRegistroAutoria(rawMov, historialPorRegistro?.[rawMov.id])}
                          </span>
                        )}
                      </td>
                      <td
                        className={`px-3 py-2 text-right font-bold tabular-nums ${
                          e.deltaBultos >= 0
                            ? 'text-[#2E7D32] dark:text-[#7CD481]'
                            : 'text-[#B3261E] dark:text-[#F27C74]'
                        }`}
                      >
                        {e.deltaBultos >= 0 ? '+' : ''}
                        {formatNumber(e.deltaBultos, 2)}
                      </td>
                      <td className="px-3 py-2 text-right tabular-nums">
                        {e.deltaKg >= 0 ? '+' : ''}
                        {formatNumber(e.deltaKg, 1)}
                      </td>
                      <td
                        className={`px-3 py-2 text-right font-bold tabular-nums ${
                          e.saldoDespuesKg < -0.001 ? 'text-[#B3261E] dark:text-[#F27C74]' : ''
                        }`}
                      >
                        {formatNumber(e.saldoDespuesBultos, 1)} b. ({formatNumber(e.saldoDespuesKg, 0)} kg)
                      </td>
                      {isAdmin && (
                        <td className="px-3 py-2 text-right tabular-nums">
                          {e.tipo === 'entrada' ? (
                            e.precioPendiente ? (
                              <button
                                type="button"
                                onClick={() =>
                                  rawMov && onOpenMovModal('completar_precio', rawMov.productoId, rawMov)
                                }
                                className="rounded-full bg-[#FFF1D6] px-2.5 py-1 text-[13px] font-bold text-[#8A5300] underline dark:bg-[#3D290D] dark:text-[#FFD27D]"
                              >
                                Precio pendiente
                              </button>
                            ) : (
                              formatCOP(e.totalCOP)
                            )
                          ) : (
                            '-'
                          )}
                        </td>
                      )}
                      {isAdmin && (
                        <td className="px-3 py-2 text-right">
                          {rawMov ? (
                            <button
                              type="button"
                              onClick={() => setDeleteMovTarget(rawMov)}
                              className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full text-[#B3261E] hover:bg-[#FDECEB] dark:text-[#F27C74] dark:hover:bg-[#4A1D19]"
                              aria-label="Eliminar movimiento"
                            >
                              <Trash2 className="h-4 w-4" strokeWidth={2} />
                            </button>
                          ) : (
                            <span className={FARM_UI.helperText}>Registro día</span>
                          )}
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </HorizontalScrollTable>
        )}
      </div>

      <ConfirmModal
        open={Boolean(deleteMovTarget)}
        title="Eliminar movimiento de concentrado"
        description={
          deleteMovTarget
            ? `¿Eliminar este movimiento de ${formatDateCO(deleteMovTarget.fecha)} (${formatNumber(
                deleteMovTarget.cantidadBultos,
                1
              )} bultos)? Se recalculará el saldo y costo promedio en bodega. Tendrás 10 segundos para deshacer.`
            : ''
        }
        confirmLabel="Sí, eliminar"
        tone="danger"
        onConfirm={() => {
          if (deleteMovTarget) {
            onDeleteMovimiento(deleteMovTarget.id);
          }
          setDeleteMovTarget(null);
        }}
        onCancel={() => setDeleteMovTarget(null)}
      />
    </div>
  );
};
