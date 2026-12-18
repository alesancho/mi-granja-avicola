import React, { useEffect, useMemo, useState } from 'react';
import { PackagePlus, PlusCircle, Scale, Truck, X } from 'lucide-react';
import { FARM_UI } from '../../theme/farmTheme';
import {
  FASE_CONCENTRADO_LABELS,
  FASES_CONCENTRADO,
  FaseConcentrado,
  FormaPagoVenta,
  Lote,
  MotivoAjusteConcentrado,
  MotivoOtraSalidaConcentrado,
  MovimientoConcentrado,
  ProductoConcentrado,
  RegistroAlimentoDia,
  RegistroDiarioLevante,
  RegistroDiarioProduccion,
  UserProfile,
} from '../../types/farm';
import {
  computeConcentradoEstado,
  validateSalidaConcentrado,
} from '../../utils/calculations';
import { formatCOP, formatNumber, todayISO } from '../../utils/formatters';
import { nextHlc } from '../../utils/hlc';

export type ConcentradoModalMode = 'entrada' | 'otra_salida' | 'ajuste' | 'completar_precio';

interface ConcentradoMovModalProps {
  open: boolean;
  mode: ConcentradoModalMode;
  initialProductoId?: string | null;
  editingMovimiento?: MovimientoConcentrado | null;
  granjaId: string;
  dispositivoId: string;
  activeUser: UserProfile;
  productos: ProductoConcentrado[];
  movimientos: MovimientoConcentrado[];
  registrosLevante: RegistroDiarioLevante[];
  registrosProduccion: RegistroDiarioProduccion[];
  registrosAlimentoDia?: RegistroAlimentoDia[];
  lotes: Lote[];
  onSaveMovimiento: (
    mov: MovimientoConcentrado,
    baselineActualizadoEn?: string | null
  ) => Promise<boolean | void>;
  onSaveProducto: (prod: ProductoConcentrado) => Promise<void>;
  onClose: () => void;
}

const MOTIVOS_SALIDA: { value: MotivoOtraSalidaConcentrado; label: string }[] = [
  { value: 'traslado_granja', label: 'Traslado a otra granja' },
  { value: 'venta_bultos', label: 'Venta de bultos' },
  { value: 'perdida', label: 'Pérdida' },
  { value: 'dano', label: 'Daño / humedad' },
  { value: 'otro', label: 'Otro motivo' },
];

const MOTIVOS_AJUSTE: { value: MotivoAjusteConcentrado; label: string }[] = [
  { value: 'merma', label: 'Merma' },
  { value: 'error_conteo', label: 'Error de conteo' },
  { value: 'humedad', label: 'Humedad / deterioro' },
  { value: 'otro', label: 'Otro' },
];

export const ConcentradoMovModal: React.FC<ConcentradoMovModalProps> = ({
  open,
  mode,
  initialProductoId,
  editingMovimiento,
  granjaId,
  dispositivoId,
  activeUser,
  productos,
  movimientos,
  registrosLevante,
  registrosProduccion,
  registrosAlimentoDia = [],
  lotes,
  onSaveMovimiento,
  onSaveProducto,
  onClose,
}) => {
  const isAdmin = activeUser.rol === 'Administrador';
  const activeProducts = useMemo(
    () => productos.filter((p) => !p.eliminadoEn && p.activo),
    [productos]
  );

  const [fecha, setFecha] = useState(todayISO());
  const [productoId, setProductoId] = useState('');
  const [proveedor, setProveedor] = useState('');
  const [numeroFactura, setNumeroFactura] = useState('');
  const [bultosStr, setBultosStr] = useState('');
  const [precioStr, setPrecioStr] = useState('');
  const [precioPendienteCheck, setPrecioPendienteCheck] = useState(false);
  const [formaPago, setFormaPago] = useState<FormaPagoVenta>('efectivo');
  const [motivoSalida, setMotivoSalida] = useState<MotivoOtraSalidaConcentrado>('traslado_granja');
  const [motivoAjuste, setMotivoAjuste] = useState<MotivoAjusteConcentrado>('error_conteo');
  const [conteoFisicoBultosStr, setConteoFisicoBultosStr] = useState('');
  const [valorVentaStr, setValorVentaStr] = useState('');
  const [notas, setNotas] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [editingBaselineHlc, setEditingBaselineHlc] = useState<string | null>(
    editingMovimiento?.actualizadoEn ?? null
  );

  // Creación rápida de producto si no hay o usuario desea añadir uno nuevo al momento
  const [showNewProd, setShowNewProd] = useState(false);
  const [newProdNombre, setNewProdNombre] = useState('');
  const [newProdFase, setNewProdFase] = useState<FaseConcentrado>('postura_1');
  const [newProdMarca, setNewProdMarca] = useState('');
  const [newProdKg, setNewProdKg] = useState('40');
  const [newProdMin, setNewProdMin] = useState('15');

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

  useEffect(() => {
    if (!open) return;
    setErrorMsg(null);
    setShowNewProd(isAdmin && activeProducts.length === 0);
    setEditingBaselineHlc(editingMovimiento?.actualizadoEn ?? null);

    if (editingMovimiento) {
      setFecha(editingMovimiento.fecha);
      setProductoId(editingMovimiento.productoId);
      setProveedor(editingMovimiento.proveedor);
      setNumeroFactura(editingMovimiento.numeroFactura);
      setBultosStr(String(Math.abs(editingMovimiento.cantidadBultos)));
      setPrecioStr(
        editingMovimiento.precioPorBultoCOP > 0 ? String(editingMovimiento.precioPorBultoCOP) : ''
      );
      setPrecioPendienteCheck(editingMovimiento.precioPendiente);
      setFormaPago(editingMovimiento.formaPago);
      setNotas(editingMovimiento.notas);
      return;
    }

    const defaultId = initialProductoId || activeProducts[0]?.id || '';
    setFecha(todayISO());
    setProductoId(defaultId);
    setProveedor('');
    setNumeroFactura('');
    setBultosStr('');
    setPrecioStr('');
    setPrecioPendienteCheck(!isAdmin);
    setFormaPago('efectivo');
    setMotivoSalida('traslado_granja');
    setMotivoAjuste('error_conteo');
    setValorVentaStr('');
    setNotas('');

    const estProd = estado.productos.find((p) => p.producto.id === defaultId);
    setConteoFisicoBultosStr(estProd ? String(Number(estProd.saldoBultos.toFixed(2))) : '0');
  }, [open, mode, initialProductoId, editingMovimiento, activeProducts, isAdmin, estado.productos]);

  if (!open) return null;

  const selectedProd =
    activeProducts.find((p) => p.id === productoId) ?? activeProducts[0] ?? null;
  const selectedEstado = selectedProd
    ? estado.productos.find((p) => p.producto.id === selectedProd.id)
    : null;
  const kgPorBulto = selectedProd?.kgPorBulto || 40;
  const bultosNum = Math.max(0, Number(bultosStr || 0));
  const kgNum = bultosNum * kgPorBulto;
  const precioNum = Math.max(0, Number(precioStr || 0));
  const totalCOP = Math.round(bultosNum * precioNum);

  const handleQuickCreateProducto = async () => {
    const nombre = newProdNombre.trim();
    if (!nombre) {
      setErrorMsg('Escribe el nombre del concentrado.');
      return;
    }
    const kg = Math.max(1, Number(newProdKg || 40));
    const now = new Date().toISOString();
    const created: ProductoConcentrado = {
      id: crypto.randomUUID(),
      granjaId,
      dispositivoId,
      creadoEn: now,
      actualizadoEn: nextHlc(dispositivoId),
      eliminadoEn: null,
      autor: `${activeUser.nombre} (${activeUser.rol})`,
      nombre,
      fase: newProdFase,
      marca: newProdMarca.trim() || 'Genérica',
      kgPorBulto: kg,
      stockMinimoBultos: Math.max(0, Number(newProdMin || 0)),
      activo: true,
    };
    await onSaveProducto(created);
    setProductoId(created.id);
    setProveedor(created.marca);
    setNewProdNombre('');
    setNewProdMarca('');
    setShowNewProd(false);
    setErrorMsg(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (!selectedProd) {
      setErrorMsg('Crea o selecciona primero un producto de concentrado.');
      return;
    }

    const nowISO = new Date().toISOString();
    const autor = `${activeUser.nombre} (${activeUser.rol})`;

    if (mode === 'completar_precio' && editingMovimiento) {
      if (!isAdmin) return;
      if (precioNum <= 0) {
        setErrorMsg('Ingresa el precio por bulto para completar la compra.');
        return;
      }
      setBusy(true);
      try {
        const res = await onSaveMovimiento(
          {
            ...editingMovimiento,
            actualizadoEn: nextHlc(dispositivoId),
            autor,
            proveedor: proveedor.trim() || editingMovimiento.proveedor,
            numeroFactura: numeroFactura.trim(),
            precioPorBultoCOP: Math.round(precioNum),
            totalCOP: Math.round(editingMovimiento.cantidadBultos * precioNum),
            precioPendiente: false,
            formaPago,
            notas: notas.trim(),
          },
          editingBaselineHlc
        );
        if (res !== false) {
          onClose();
        }
      } finally {
        setBusy(false);
      }
      return;
    }

    if (mode === 'ajuste') {
      if (!isAdmin) return;
      const conteoBultos = Number(conteoFisicoBultosStr);
      if (Number.isNaN(conteoBultos) || conteoBultos < 0) {
        setErrorMsg('El conteo físico no puede ser negativo.');
        return;
      }
      const sistemaKg = selectedEstado?.saldoKg ?? 0;
      const conteoKg = conteoBultos * kgPorBulto;
      const diffKg = conteoKg - sistemaKg;
      const diffBultos = kgPorBulto > 0 ? diffKg / kgPorBulto : 0;

      if (Math.abs(diffKg) < 0.01) {
        setErrorMsg('El conteo físico coincide con el saldo en bodega (diferencia 0).');
        return;
      }

      setBusy(true);
      try {
        await onSaveMovimiento({
          id: crypto.randomUUID(),
          granjaId,
          dispositivoId,
          creadoEn: nowISO,
          actualizadoEn: nextHlc(dispositivoId),
          eliminadoEn: null,
          autor,
          fecha,
          productoId: selectedProd.id,
          tipo: 'ajuste',
          cantidadBultos: Number(diffBultos.toFixed(3)),
          cantidadKg: Number(diffKg.toFixed(2)),
          proveedor: '',
          numeroFactura: '',
          precioPorBultoCOP: 0,
          totalCOP: 0,
          precioPendiente: false,
          formaPago: 'efectivo',
          motivo: motivoAjuste,
          conteoFisicoBultos: conteoBultos,
          conteoFisicoKg: conteoKg,
          notas: notas.trim() || `Conteo físico: ${formatNumber(conteoBultos, 1)} bultos`,
        });
        onClose();
      } finally {
        setBusy(false);
      }
      return;
    }

    if (bultosNum <= 0) {
      setErrorMsg('Ingresa una cantidad mayor a cero bultos.');
      return;
    }

    if (mode === 'otra_salida') {
      const check = validateSalidaConcentrado({
        productoId: selectedProd.id,
        fecha,
        nuevoConsumoKg: kgNum,
        editingMovimientoId: editingMovimiento?.id,
        productos,
        movimientosConcentrado: movimientos,
        registrosLevante,
        registrosProduccion,
        registrosAlimentoDia,
        lotes,
      });
      if (!check.ok) {
        setErrorMsg(check.message);
        return;
      }

      setBusy(true);
      try {
        const res = await onSaveMovimiento(
          {
            id: editingMovimiento?.id ?? crypto.randomUUID(),
            granjaId,
            dispositivoId,
            creadoEn: editingMovimiento?.creadoEn ?? nowISO,
            actualizadoEn: nextHlc(dispositivoId),
            eliminadoEn: null,
            autor,
            fecha,
            productoId: selectedProd.id,
            tipo: 'otra_salida',
            cantidadBultos: bultosNum,
            cantidadKg: kgNum,
            proveedor: '',
            numeroFactura: numeroFactura.trim(),
            precioPorBultoCOP: 0,
            totalCOP: 0,
            precioPendiente: false,
            formaPago,
            motivo: motivoSalida,
            valorVentaCOP: motivoSalida === 'venta_bultos' ? Math.round(Number(valorVentaStr || 0)) : 0,
            notas: notas.trim(),
          },
          editingMovimiento ? editingBaselineHlc : null
        );
        if (res !== false) {
          onClose();
        }
      } finally {
        setBusy(false);
      }
      return;
    }

    // Entrada (compra)
    const sinPrecio = !isAdmin || precioPendienteCheck || precioNum <= 0;
    const finalPrecio = sinPrecio ? 0 : Math.round(precioNum);
    const finalTotal = sinPrecio ? 0 : Math.round(bultosNum * finalPrecio);

    setBusy(true);
    try {
      const res = await onSaveMovimiento(
        {
          id: editingMovimiento?.id ?? crypto.randomUUID(),
          granjaId,
          dispositivoId,
          creadoEn: editingMovimiento?.creadoEn ?? nowISO,
          actualizadoEn: nextHlc(dispositivoId),
          eliminadoEn: null,
          autor,
          fecha,
          productoId: selectedProd.id,
          tipo: 'entrada',
          cantidadBultos: bultosNum,
          cantidadKg: kgNum,
          proveedor: proveedor.trim() || selectedProd.marca,
          numeroFactura: numeroFactura.trim(),
          precioPorBultoCOP: finalPrecio,
          totalCOP: finalTotal,
          precioPendiente: sinPrecio,
          formaPago,
          notas: notas.trim(),
        },
        editingMovimiento ? editingBaselineHlc : null
      );
      if (res !== false) {
        onClose();
      }
    } finally {
      setBusy(false);
    }
  };

  const titles: Record<ConcentradoModalMode, string> = {
    entrada: 'Recibir concentrado',
    otra_salida: 'Salida sin venta de concentrado',
    ajuste: 'Ajuste físico de concentrado',
    completar_precio: 'Completar precio de compra',
  };

  const icons: Record<ConcentradoModalMode, React.ReactNode> = {
    entrada: <PackagePlus className="h-5 w-5 text-[#1F4A2A] dark:text-[#7CD481]" strokeWidth={2} />,
    otra_salida: <Truck className="h-5 w-5 text-[#8A5300] dark:text-[#F5B536]" strokeWidth={2} />,
    ajuste: <Scale className="h-5 w-5 text-[#1F4A2A] dark:text-[#7CD481]" strokeWidth={2} />,
    completar_precio: <PackagePlus className="h-5 w-5 text-[#1F4A2A] dark:text-[#7CD481]" strokeWidth={2} />,
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-[#1A120B]/70 p-0 backdrop-blur-[2px] sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
    >
      <div className="max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-t-[20px] border border-[#E8D9B8] bg-[#FFFFFF] p-5 shadow-xl sm:rounded-[20px] dark:border-[#4A3625] dark:bg-[#261B12]">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            {icons[mode]}
            <h3 className={`text-base ${FARM_UI.headingText}`}>{titles[mode]}</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className={`flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full hover:bg-[#FFF8EC] dark:hover:bg-[#312317] ${FARM_UI.mutedText}`}
            aria-label="Cerrar"
          >
            <X className="h-5 w-5" strokeWidth={2} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-3.5">
          {errorMsg && (
            <div className={`${FARM_UI.alertDanger} px-3.5 py-2.5 text-[13px] font-bold`}>
              {errorMsg}
            </div>
          )}

          {/* Selección de producto */}
          <div>
            <div className="flex items-center justify-between">
              <label className={`text-[13px] font-bold ${FARM_UI.mutedText}`}>Producto</label>
              {isAdmin && mode === 'entrada' && (
                <button
                  type="button"
                  onClick={() => setShowNewProd((v) => !v)}
                  className="inline-flex min-h-[44px] items-center gap-1 text-[13px] font-bold text-[#1F4A2A] hover:underline dark:text-[#7CD481]"
                >
                  <PlusCircle className="h-4 w-4" strokeWidth={2} />
                  {showNewProd ? 'Cancelar nuevo' : 'Crear producto'}
                </button>
              )}
            </div>
            {!isAdmin && activeProducts.length === 0 && (
              <div className={`${FARM_UI.alertWarning} mt-1.5 px-3 py-2 text-[13px] font-semibold`}>
                Aún no hay productos de concentrado configurados. Pide al Administrador que cree el primer producto.
              </div>
            )}
            {activeProducts.length > 0 && (
              <select
                disabled={mode === 'completar_precio'}
                value={selectedProd?.id ?? ''}
                onChange={(e) => {
                  const id = e.target.value;
                  setProductoId(id);
                  const st = estado.productos.find((p) => p.producto.id === id);
                  if (mode === 'ajuste' && st) {
                    setConteoFisicoBultosStr(String(Number(st.saldoBultos.toFixed(2))));
                  }
                }}
                className={`mt-1 ${FARM_UI.input} !text-sm`}
              >
                {activeProducts.map((p) => {
                  const st = estado.productos.find((x) => x.producto.id === p.id);
                  return (
                    <option key={p.id} value={p.id}>
                      {p.nombre} ({FASE_CONCENTRADO_LABELS[p.fase]} · {p.kgPorBulto} kg) — Hay{' '}
                      {formatNumber(st?.saldoBultos ?? 0, 1)} bultos
                    </option>
                  );
                })}
              </select>
            )}
          </div>

          {isAdmin && showNewProd && (
            <div className={`${FARM_UI.cardSoft} space-y-2.5 p-3.5`}>
              <p className="text-[13px] font-extrabold text-[#2B1D10] dark:text-[#FFF8EC]">
                Agregar producto de concentrado
              </p>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <input
                  type="text"
                  value={newProdNombre}
                  onChange={(e) => setNewProdNombre(e.target.value)}
                  placeholder="Nombre (ej. Italcol Pico)"
                  className={`${FARM_UI.input} !min-h-[44px] !text-sm`}
                />
                <select
                  value={newProdFase}
                  onChange={(e) => setNewProdFase(e.target.value as FaseConcentrado)}
                  className={`${FARM_UI.input} !min-h-[44px] !text-sm`}
                >
                  {FASES_CONCENTRADO.map((f) => (
                    <option key={f} value={f}>
                      {FASE_CONCENTRADO_LABELS[f]}
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  value={newProdMarca}
                  onChange={(e) => setNewProdMarca(e.target.value)}
                  placeholder="Marca (ej. Italcol)"
                  className={`${FARM_UI.input} !min-h-[44px] !text-sm`}
                />
                <div className="grid grid-cols-2 gap-2">
                  <select
                    value={newProdKg}
                    onChange={(e) => setNewProdKg(e.target.value)}
                    className={`${FARM_UI.input} !min-h-[44px] !text-sm`}
                  >
                    <option value="40">40 kg / bulto</option>
                    <option value="50">50 kg / bulto</option>
                    <option value="25">25 kg / bulto</option>
                  </select>
                  <input
                    type="number"
                    min={0}
                    value={newProdMin}
                    onChange={(e) => setNewProdMin(e.target.value)}
                    placeholder="Mín. bultos"
                    className={`${FARM_UI.input} !min-h-[44px] !text-sm tabular-nums`}
                  />
                </div>
              </div>
              <button
                type="button"
                onClick={handleQuickCreateProducto}
                className={`${FARM_UI.btnSecondary} !min-h-[44px] w-full text-[13px]`}
              >
                Guardar y usar este producto
              </button>
            </div>
          )}

          {/* Fecha */}
          {mode !== 'completar_precio' && (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className={`block text-[13px] font-bold ${FARM_UI.mutedText}`}>Fecha</label>
                <input
                  type="date"
                  max={todayISO()}
                  value={fecha}
                  onChange={(e) => setFecha(e.target.value)}
                  className={`mt-1 ${FARM_UI.input} !text-sm tabular-nums`}
                  required
                />
              </div>

              {mode === 'ajuste' ? (
                <div>
                  <label className={`block text-[13px] font-bold ${FARM_UI.mutedText}`}>
                    Conteo físico real (bultos de {kgPorBulto} kg)
                  </label>
                  <input
                    type="number"
                    inputMode="decimal"
                    step="0.1"
                    min={0}
                    value={conteoFisicoBultosStr}
                    onChange={(e) => setConteoFisicoBultosStr(e.target.value)}
                    className={`mt-1 ${FARM_UI.input} !text-sm font-bold tabular-nums`}
                    required
                  />
                </div>
              ) : (
                <div>
                  <label className={`block text-[13px] font-bold ${FARM_UI.mutedText}`}>
                    {mode === 'entrada' ? 'Bultos recibidos' : 'Bultos que salen'} ({kgPorBulto} kg c/u)
                  </label>
                  <input
                    type="number"
                    inputMode="decimal"
                    step="0.1"
                    min={0.1}
                    value={bultosStr}
                    onChange={(e) => setBultosStr(e.target.value)}
                    placeholder="Ej. 25"
                    className={`mt-1 ${FARM_UI.input} !text-sm font-bold tabular-nums`}
                    required
                  />
                  {bultosNum > 0 && (
                    <p className={`mt-1 text-[13px] font-semibold tabular-nums ${FARM_UI.mutedText}`}>
                      Equivale a {formatNumber(kgNum, 1)} kg
                    </p>
                  )}
                </div>
              )}
            </div>
          )}

          {mode === 'ajuste' && selectedEstado && (
            <div className={`${FARM_UI.cardSoft} space-y-2 p-3 text-[13px]`}>
              <div className="flex justify-between">
                <span className={FARM_UI.mutedText}>Saldo actual en sistema:</span>
                <strong className="tabular-nums text-[#2B1D10] dark:text-[#FFF8EC]">
                  {formatNumber(selectedEstado.saldoBultos, 1)} bultos ({formatNumber(selectedEstado.saldoKg, 1)} kg)
                </strong>
              </div>
              <div>
                <label className={`block text-[13px] font-bold ${FARM_UI.mutedText}`}>
                  Motivo del ajuste
                </label>
                <select
                  value={motivoAjuste}
                  onChange={(e) => setMotivoAjuste(e.target.value as MotivoAjusteConcentrado)}
                  className={`mt-1 ${FARM_UI.input} !min-h-[44px] !text-sm`}
                >
                  {MOTIVOS_AJUSTE.map((m) => (
                    <option key={m.value} value={m.value}>
                      {m.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          )}

          {(mode === 'entrada' || mode === 'completar_precio') && (
            <>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className={`block text-[13px] font-bold ${FARM_UI.mutedText}`}>Proveedor</label>
                  <input
                    type="text"
                    value={proveedor}
                    onChange={(e) => setProveedor(e.target.value)}
                    placeholder="Ej. Distrigranja"
                    className={`mt-1 ${FARM_UI.input} !text-sm`}
                  />
                </div>
                <div>
                  <label className={`block text-[13px] font-bold ${FARM_UI.mutedText}`}>
                    Factura o remisión
                  </label>
                  <input
                    type="text"
                    value={numeroFactura}
                    onChange={(e) => setNumeroFactura(e.target.value)}
                    placeholder="Ej. REM-1042"
                    className={`mt-1 ${FARM_UI.input} !text-sm`}
                  />
                </div>
              </div>

              {isAdmin ? (
                <div className={`${FARM_UI.cardSoft} space-y-3 p-3.5`}>
                  {mode === 'entrada' && (
                    <label className="flex min-h-[44px] cursor-pointer items-center gap-2 text-[13px] font-bold text-[#2B1D10] dark:text-[#FFF8EC]">
                      <input
                        type="checkbox"
                        checked={precioPendienteCheck}
                        onChange={(e) => setPrecioPendienteCheck(e.target.checked)}
                        className="h-4 w-4 accent-[#1F4A2A]"
                      />
                      Dejar precio pendiente (completar cuando llegue factura)
                    </label>
                  )}

                  {!precioPendienteCheck && (
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <div>
                        <label className={`block text-[13px] font-bold ${FARM_UI.mutedText}`}>
                          Precio por bulto (COP)
                        </label>
                        <input
                          type="number"
                          inputMode="numeric"
                          min={0}
                          value={precioStr}
                          onChange={(e) => setPrecioStr(e.target.value)}
                          placeholder="Ej. 86000"
                          className={`mt-1 ${FARM_UI.input} !text-sm font-bold tabular-nums`}
                          required={mode === 'completar_precio'}
                        />
                      </div>
                      <div>
                        <label className={`block text-[13px] font-bold ${FARM_UI.mutedText}`}>
                          Forma de pago
                        </label>
                        <select
                          value={formaPago}
                          onChange={(e) => setFormaPago(e.target.value as FormaPagoVenta)}
                          className={`mt-1 ${FARM_UI.input} !text-sm`}
                        >
                          <option value="efectivo">Efectivo</option>
                          <option value="transferencia">Transferencia</option>
                          <option value="credito">Crédito</option>
                        </select>
                      </div>
                    </div>
                  )}

                  {!precioPendienteCheck && totalCOP > 0 && (
                    <div className="flex items-center justify-between border-t border-[#E8D9B8] pt-2 text-[13px] dark:border-[#4A3625]">
                      <span className={FARM_UI.mutedText}>Total compra (pasa directo a Alimento):</span>
                      <strong className="font-display text-sm font-extrabold text-[#2E7D32] tabular-nums dark:text-[#7CD481]">
                        {formatCOP(totalCOP)}
                      </strong>
                    </div>
                  )}
                </div>
              ) : (
                <div className={`${FARM_UI.alertWarning} px-3.5 py-2.5 text-[13px] font-semibold`}>
                  El Operario registra la entrada física sin ver precios. Quedará marcada como{' '}
                  <strong>&ldquo;Precio pendiente&rdquo;</strong> para que el Administrador la complete.
                </div>
              )}
            </>
          )}

          {mode === 'otra_salida' && (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className={`block text-[13px] font-bold ${FARM_UI.mutedText}`}>Motivo</label>
                <select
                  value={motivoSalida}
                  onChange={(e) => setMotivoSalida(e.target.value as MotivoOtraSalidaConcentrado)}
                  className={`mt-1 ${FARM_UI.input} !text-sm`}
                >
                  {MOTIVOS_SALIDA.map((m) => (
                    <option key={m.value} value={m.value}>
                      {m.label}
                    </option>
                  ))}
                </select>
              </div>
              {isAdmin && motivoSalida === 'venta_bultos' && (
                <div>
                  <label className={`block text-[13px] font-bold ${FARM_UI.mutedText}`}>
                    Valor venta bultos (COP)
                  </label>
                  <input
                    type="number"
                    inputMode="numeric"
                    min={0}
                    value={valorVentaStr}
                    onChange={(e) => setValorVentaStr(e.target.value)}
                    placeholder="Opcional"
                    className={`mt-1 ${FARM_UI.input} !text-sm tabular-nums`}
                  />
                </div>
              )}
            </div>
          )}

          <div>
            <label className={`block text-[13px] font-bold ${FARM_UI.mutedText}`}>Notas (opcional)</label>
            <input
              type="text"
              value={notas}
              onChange={(e) => setNotas(e.target.value)}
              placeholder="Observación breve..."
              className={`mt-1 ${FARM_UI.input} !text-sm`}
            />
          </div>

          <div className="flex gap-2.5 pt-2">
            <button
              type="button"
              onClick={onClose}
              className={`${FARM_UI.btnSecondary} flex-1`}
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={busy}
              className={`${FARM_UI.btnPrimary} flex-1`}
            >
              {mode === 'completar_precio' ? 'Guardar precio' : 'Guardar movimiento'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
