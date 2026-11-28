import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  ClipboardList,
  Plus,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { FARM_UI } from '../../theme/farmTheme';
import {
  ClienteHuevo,
  PedidoHuevo,
  PedidoHuevoDetalle,
  TipoSalidaHuevo,
  UnidadVentaHuevo,
  UserProfile,
} from '../../types/farm';
import {
  BodegaMananaResumen,
  CALIDADES_VENTA_HUEVO,
  convertirUnidadAHuevos,
  getCalidadLabel,
} from '../../utils/calculations';
import {
  formatDateCO,
  formatInteger,
  formatPanalesYHuevos,
} from '../../utils/formatters';
import { generateUUID, nextHlc } from '../../utils/hlc';
import { QualityEggChip } from '../ui/FarmIllustrations';

interface BodegaMananaCardProps {
  granjaId: string;
  dispositivoId: string;
  activeUser: UserProfile;
  bodegaManana: BodegaMananaResumen;
  clientes: ClienteHuevo[];
  huevosPorPanal: number;
  onSavePedido: (pedido: PedidoHuevo) => Promise<void>;
  onDeletePedido: (id: string) => Promise<void>;
  onOpenBodega: () => void;
}

export const BodegaMananaCard: React.FC<BodegaMananaCardProps> = ({
  granjaId,
  dispositivoId,
  activeUser,
  bodegaManana,
  clientes,
  huevosPorPanal,
  onSavePedido,
  onDeletePedido,
  onOpenBodega,
}) => {
  const isAdmin = activeUser.rol === 'Administrador';
  const activeClientes = useMemo(
    () => clientes.filter((c) => !c.eliminadoEn).sort((a, b) => a.nombre.localeCompare(b.nombre, 'es')),
    [clientes]
  );

  const [showOrderForm, setShowOrderForm] = useState(false);
  const [clienteId, setClienteId] = useState<string>(activeClientes[0]?.id ?? '');
  const [clienteNombreManual, setClienteNombreManual] = useState('');
  const [calidad, setCalidad] = useState<TipoSalidaHuevo>('AA');
  const [cantidad, setCantidad] = useState('');
  const [unidad, setUnidad] = useState<UnidadVentaHuevo>('bandejas_30');
  const [notas, setNotas] = useState('');
  const [extraItems, setExtraItems] = useState<PedidoHuevoDetalle[]>([]);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const rowsVisibles = useMemo(
    () =>
      bodegaManana.porCalidad.filter(
        (r) => r.enBodegaHuevos > 0 || r.estimadoMananaHuevos > 0 || r.pedidoMananaHuevos > 0
      ),
    [bodegaManana.porCalidad]
  );

  const handleAddLineToPedido = () => {
    const qty = Math.max(0, Number(cantidad) || 0);
    if (qty <= 0) return;
    const item: PedidoHuevoDetalle = {
      calidad,
      cantidad: qty,
      unidad,
      cantidadHuevos: convertirUnidadAHuevos(qty, unidad, huevosPorPanal),
    };
    setExtraItems((prev) => [...prev, item]);
    setCantidad('');
  };

  const handleGuardarPedido = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    const qty = Math.max(0, Number(cantidad) || 0);
    const itemsFinales: PedidoHuevoDetalle[] = [
      ...extraItems,
      ...(qty > 0
        ? [
            {
              calidad,
              cantidad: qty,
              unidad,
              cantidadHuevos: convertirUnidadAHuevos(qty, unidad, huevosPorPanal),
            },
          ]
        : []),
    ];

    if (itemsFinales.length === 0) {
      setErrorMsg('Agrega al menos una calidad y cantidad para el pedido.');
      return;
    }

    const cliObj = activeClientes.find((c) => c.id === clienteId);
    const nombre = (cliObj?.nombre || clienteNombreManual).trim();
    if (!nombre) {
      setErrorMsg('Selecciona o escribe el nombre del cliente.');
      return;
    }

    const totalHuevos = itemsFinales.reduce((a, i) => a + i.cantidadHuevos, 0);
    const nuevo: PedidoHuevo = {
      id: generateUUID(),
      granjaId,
      dispositivoId,
      creadoEn: new Date().toISOString(),
      actualizadoEn: nextHlc(dispositivoId),
      eliminadoEn: null,
      autor: `${activeUser.nombre} (${activeUser.rol})`,
      fechaPedido: bodegaManana.fechaHoy,
      fechaEntrega: bodegaManana.fechaManana,
      clienteId: cliObj?.id ?? '',
      clienteNombre: nombre,
      items: itemsFinales,
      totalHuevos,
      estado: 'pendiente',
      notas: notas.trim(),
    };
    await onSavePedido(nuevo);
    setExtraItems([]);
    setCantidad('');
    setClienteNombreManual('');
    setNotas('');
    setShowOrderForm(false);
  };

  const handleToggleEntregado = async (p: PedidoHuevo) => {
    await onSavePedido({
      ...p,
      estado: p.estado === 'entregado' ? 'pendiente' : 'entregado',
      actualizadoEn: nextHlc(dispositivoId),
      dispositivoId,
    });
  };

  const semaforoBadge = (sem: 'verde' | 'amarillo' | 'rojo' | 'sin_pedido', diffHuevos: number) => {
    if (sem === 'sin_pedido') {
      return <span className="text-[11px] text-[#6B4A2E] dark:text-[#DFC5A6]">Sin pedido</span>;
    }
    if (sem === 'verde') {
      return (
        <span className="inline-flex items-center rounded-full bg-[#EDF5E6] px-2.5 py-0.5 text-[11px] font-extrabold text-[#3F6B23] dark:bg-[#233818] dark:text-[#B9E29A]">
          Alcanza (+{formatPanalesYHuevos(diffHuevos, huevosPorPanal, 'panales', false)})
        </span>
      );
    }
    if (sem === 'amarillo') {
      return (
        <span className="inline-flex items-center rounded-full bg-[#FEF4DA] px-2.5 py-0.5 text-[11px] font-extrabold text-[#8A5A00] dark:bg-[#473317] dark:text-[#FCE09A]">
          Justo (+{formatPanalesYHuevos(diffHuevos, huevosPorPanal, 'panales', false)})
        </span>
      );
    }
    return (
      <span className="inline-flex items-center rounded-full bg-[#FDECEA] px-2.5 py-0.5 text-[11px] font-extrabold text-[#C8372D] dark:bg-[#49201C] dark:text-[#FFDAD6]">
        Falta {formatPanalesYHuevos(Math.abs(diffHuevos), huevosPorPanal, 'panales', false)}
      </span>
    );
  };

  return (
    <div className={`${FARM_UI.card} overflow-hidden`}>
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#DCC3A1] bg-[#FFF8EC] px-4 py-3.5 dark:border-[#5C402D] dark:bg-[#2C1D14]">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="font-display text-base font-extrabold text-[#3B2314] dark:text-[#FFF4E2]">
              Bodega para mañana ({formatDateCO(bodegaManana.fechaManana)})
            </h2>
            <span className="inline-flex items-center gap-1 rounded-full bg-[#F2A81D]/25 px-2.5 py-0.5 text-[11px] font-extrabold text-[#6B4200] dark:text-[#F7BC46]">
              <Sparkles className="h-3 w-3" strokeWidth={2.25} />
              {bodegaManana.metodo === 'guia'
                ? 'Guía + mezcla 7 días'
                : 'Promedio últimos 7 días'}
            </span>
          </div>
          <p className="mt-0.5 text-xs text-[#6B4A2E] dark:text-[#DFC5A6]">
            En bodega hoy:{' '}
            <strong className="text-[#3B2314] tabular-nums-mono dark:text-[#FFF4E2]">
              {formatPanalesYHuevos(bodegaManana.totalEnBodegaHuevos, huevosPorPanal)}
            </strong>{' '}
            + Estimado mañana:{' '}
            <strong className="text-[#3F6B23] tabular-nums-mono dark:text-[#82B95C]">
              {formatPanalesYHuevos(bodegaManana.totalEstimadoMananaHuevos, huevosPorPanal)}
            </strong>{' '}
            = Total disponible:{' '}
            <strong className="text-[#3B2314] tabular-nums-mono dark:text-[#FFF4E2]">
              {formatPanalesYHuevos(bodegaManana.totalDisponibleMananaHuevos, huevosPorPanal)}
            </strong>
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={onOpenBodega}
            className={`${FARM_UI.btnSecondary} min-h-[40px] px-3.5 text-xs`}
          >
            Abrir bodega
          </button>
          {isAdmin && (
            <button
              type="button"
              onClick={() => setShowOrderForm((v) => !v)}
              className={`${FARM_UI.btnYolk} min-h-[40px] px-3.5 text-xs`}
            >
              <ClipboardList className="h-3.5 w-3.5" strokeWidth={2.25} />
              Pedido para mañana
            </button>
          )}
        </div>
      </div>

      {/* Formulario rápido de Pedidos para mañana (solo Admin) */}
      {isAdmin && showOrderForm && (
        <form
          onSubmit={handleGuardarPedido}
          className="border-b border-[#DCC3A1] bg-[#FFFDF7] p-4 dark:border-[#5C402D] dark:bg-[#33231A]"
        >
          <p className="text-xs font-extrabold text-[#3B2314] dark:text-[#FFF4E2]">
            Nuevo pedido para entregar mañana ({formatDateCO(bodegaManana.fechaManana)})
          </p>

          {errorMsg && (
            <p className="mt-2 text-xs font-bold text-[#C8372D] dark:text-[#FF8C82]">{errorMsg}</p>
          )}

          <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            {activeClientes.length > 0 ? (
              <select
                value={clienteId}
                onChange={(e) => setClienteId(e.target.value)}
                className={FARM_UI.input}
              >
                <option value="">Otro cliente (escribir nombre)...</option>
                {activeClientes.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.nombre}
                  </option>
                ))}
              </select>
            ) : null}
            {(activeClientes.length === 0 || !clienteId) && (
              <input
                type="text"
                value={clienteNombreManual}
                onChange={(e) => setClienteNombreManual(e.target.value)}
                placeholder="Nombre del cliente *"
                className={FARM_UI.input}
              />
            )}
            <input
              type="text"
              value={notas}
              onChange={(e) => setNotas(e.target.value)}
              placeholder="Notas del pedido (opcional)"
              className={FARM_UI.input}
            />
          </div>

          <div className="mt-2.5 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
            <select
              value={calidad}
              onChange={(e) => setCalidad(e.target.value as TipoSalidaHuevo)}
              className={FARM_UI.input}
            >
              {CALIDADES_VENTA_HUEVO.map((c) => (
                <option key={c.key} value={c.key}>
                  {c.label}
                </option>
              ))}
            </select>
            <input
              type="number"
              inputMode="decimal"
              min={0}
              step="any"
              value={cantidad}
              onChange={(e) => setCantidad(e.target.value)}
              placeholder="Cantidad"
              className={`${FARM_UI.input} tabular-nums-mono`}
            />
            <select
              value={unidad}
              onChange={(e) => setUnidad(e.target.value as UnidadVentaHuevo)}
              className={FARM_UI.input}
            >
              <option value="bandejas_30">Panales ({huevosPorPanal})</option>
              <option value="huevos">Huevos</option>
              <option value="docenas">Docenas</option>
            </select>
            <button
              type="button"
              onClick={handleAddLineToPedido}
              className={FARM_UI.btnSecondary}
            >
              <Plus className="h-4 w-4" strokeWidth={2.25} />
              Otra calidad
            </button>
          </div>

          {extraItems.length > 0 && (
            <div className="mt-2.5 flex flex-wrap gap-1.5 text-xs">
              {extraItems.map((it, idx) => (
                <span
                  key={`${it.calidad}-${idx}`}
                  className="inline-flex items-center gap-1 rounded-full border border-[#DCC3A1] bg-[#FFF8EC] px-3 py-1 font-bold dark:border-[#5C402D] dark:bg-[#241710]"
                >
                  {getCalidadLabel(it.calidad)}: {formatInteger(it.cantidadHuevos)} h.
                </span>
              ))}
            </div>
          )}

          <div className="mt-3 flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowOrderForm(false)}
              className={FARM_UI.btnSecondary}
            >
              Cancelar
            </button>
            <button type="submit" className={FARM_UI.btnPrimary}>
              Guardar pedido
            </button>
          </div>
        </form>
      )}

      {/* Tabla comparativa: En bodega + Estimado vs Pedidos */}
      {rowsVisibles.length === 0 ? (
        <div className="p-5 text-center text-xs text-[#6B4A2E] dark:text-[#DFC5A6]">
          Registra al menos un día de producción y clasificación para proyectar la bodega de mañana.
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-[#DCC3A1] bg-[#FFFDF7] text-[#6B4A2E] dark:border-[#5C402D] dark:bg-[#241710] dark:text-[#DFC5A6]">
                <th className="px-3 py-2.5 font-semibold">Calidad</th>
                <th className="px-3 py-2.5 text-right font-semibold">En bodega</th>
                <th className="px-3 py-2.5 text-right font-semibold">Estimado mañana</th>
                <th className="px-3 py-2.5 text-right font-semibold">Total disponible</th>
                <th className="px-3 py-2.5 text-right font-semibold">Pedidos</th>
                <th className="px-3 py-2.5 text-right font-semibold">Estado</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E8D6BC] dark:divide-[#5C402D]">
              {rowsVisibles.map((r) => (
                <tr key={r.calidad}>
                  <td className="px-3 py-2.5 font-semibold">
                    <QualityEggChip calidad={r.calidad} compact />
                  </td>
                  <td className="px-3 py-2.5 text-right font-bold tabular-nums-mono">
                    {formatPanalesYHuevos(r.enBodegaHuevos, huevosPorPanal)}
                  </td>
                  <td className="px-3 py-2.5 text-right text-[#3F6B23] tabular-nums-mono dark:text-[#82B95C]">
                    +{formatPanalesYHuevos(r.estimadoMananaHuevos, huevosPorPanal)}{' '}
                    <span className="ml-1 rounded bg-[#EDF5E6] px-1.5 py-0.5 text-[10px] font-bold text-[#3F6B23] dark:bg-[#233818] dark:text-[#B9E29A]">
                      estimado
                    </span>
                  </td>
                  <td className="px-3 py-2.5 text-right font-extrabold tabular-nums-mono">
                    {formatPanalesYHuevos(r.totalMananaHuevos, huevosPorPanal)}
                  </td>
                  <td className="px-3 py-2.5 text-right tabular-nums-mono">
                    {r.pedidoMananaHuevos > 0
                      ? formatPanalesYHuevos(r.pedidoMananaHuevos, huevosPorPanal)
                      : '—'}
                  </td>
                  <td className="px-3 py-2.5 text-right">
                    {semaforoBadge(r.semaforoPedido, r.diferenciaHuevos)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Lista de pedidos pendientes para mañana */}
      {isAdmin && bodegaManana.pedidosManana.length > 0 && (
        <div className="border-t border-[#DCC3A1] bg-[#FFF8EC]/60 px-4 py-3 dark:border-[#5C402D] dark:bg-[#241710]/60">
          <p className="text-xs font-extrabold text-[#3B2314] dark:text-[#FFF4E2]">
            Pedidos registrados para mañana ({bodegaManana.pedidosManana.length})
          </p>
          <div className="mt-2 space-y-1.5">
            {bodegaManana.pedidosManana.map((p) => (
              <div
                key={p.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#DCC3A1] bg-[#FFFDF7] px-3 py-2 text-xs dark:border-[#5C402D] dark:bg-[#33231A]"
              >
                <div>
                  <strong>{p.clienteNombre}</strong> ·{' '}
                  {p.items
                    .map(
                      (it) =>
                        `${getCalidadLabel(it.calidad)}: ${formatPanalesYHuevos(
                          it.cantidadHuevos,
                          huevosPorPanal,
                          'panales',
                          false
                        )}`
                    )
                    .join(' · ')}
                  {p.notas ? ` (${p.notas})` : ''}
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => handleToggleEntregado(p)}
                    className="inline-flex min-h-[34px] items-center gap-1 rounded-full bg-[#EDF5E6] px-2.5 text-[11px] font-bold text-[#3F6B23] dark:bg-[#233818] dark:text-[#B9E29A]"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" strokeWidth={2.25} />
                    Entregado
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeletePedido(p.id)}
                    className="flex min-h-[34px] min-w-[34px] items-center justify-center rounded-full text-[#C8372D] hover:bg-[#FDECEA] dark:text-[#E66358]"
                    aria-label="Eliminar pedido"
                  >
                    <Trash2 className="h-3.5 w-3.5" strokeWidth={2.25} />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
