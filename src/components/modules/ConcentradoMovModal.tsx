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
  onSaveMovimiento: (mov: MovimientoConcentrado) => Promise<void>;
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
        await onSaveMovimiento({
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
        });
        onClose();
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
        await onSaveMovimiento({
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
        });
        onClose();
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
      await onSaveMovimiento({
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
      });
      onClose();
    } finally {
      setBusy(false);
    }
  };

  const titles: Record<ConcentradoModalMode, string> = {
    entrada: 'Nueva entrada de concentrado',
    otra_salida: 'Otra salida de concentrado',
    ajuste: 'Ajuste físico de concentrado',
    completar_precio: 'Completar precio de compra',
  };

  const icons: Record<ConcentradoModalMode, React.ReactNode> = {
    entrada: <PackagePlus className="h-5 w-5 text-[#3F6B23] dark:text-[#82B95C]" strokeWidth={2.25} />,
    otra_salida: <Truck className="h-5 w-5 text-[#C8372D] dark:text-[#E66358]" strokeWidth={2.25} />,
    ajuste: <Scale className="h-5 w-5 text-[#D97706] dark:text-[#F7BC46]" strokeWidth={2.25} />,
    completar_precio: <PackagePlus className="h-5 w-5 text-[#3F6B23] dark:text-[#82B95C]" strokeWidth={2.25} />,
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-[#241710]/65 p-0 backdrop-blur-[2px] sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
    >
      <div className="max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-t-[24px] border border-[#DCC3A1] bg-[#FFFDF7] p-5 shadow-xl sm:rounded-[24px] dark:border-[#5C402D] dark:bg-[#33231A]">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            {icons[mode]}
            <h3 className={`text-base ${FARM_UI.headingText}`}>{titles[mode]}</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className={`flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full hover:bg-[#F7EBD5] dark:hover:bg-[#3F2B20] ${FARM_UI.mutedText}`}
            aria-label="Cerrar"
          >
            <X className="h-5 w-5" strokeWidth={2.25} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-3.5">
          {errorMsg && (
            <div className="rounded-2xl border border-[#C8372D] bg-[#FDECEA] px-3.5 py-2.5 text-xs font-bold text-[#6A1B16] dark:border-[#E66358] dark:bg-[#49201C] dark:text-[#FFDAD6]">
              {errorMsg}
            </div>
          )}

          {/* Selección de producto */}
          <div>
            <div className="flex items-center justify-between">
              <label className={`text-xs font-bold ${FARM_UI.mutedText}`}>Producto</label>
              {isAdmin && mode === 'entrada' && (
                <button
                  type="button"
                  onClick={() => setShowNewProd((v) => !v)}
                  className="inline-flex min-h-[32px] items-center gap-1 text-xs font-bold text-[#C8372D] hover:underline dark:text-[#F7BC46]"
                >
                  <PlusCircle className="h-3.5 w-3.5" strokeWidth={2.25} />
                  {showNewProd ? 'Cancelar nuevo' : 'Crear producto'}
                </button>
              )}
            </div>
            {!isAdmin && activeProducts.length === 0 && (
              <div className="mt-1.5 rounded-2xl border border-[#D99110]/45 bg-[#FFF3D6] px-3 py-2 text-xs font-semibold text-[#6B4200] dark:border-[#F2A81D]/40 dark:bg-[#4A3211] dark:text-[#FCE09A]">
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
              <p className="text-xs font-extrabold text-[#3B2314] dark:text-[#FFF4E2]">
                Nuevo producto de concentrado
              </p>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <input
                  type="text"
                  value={newProdNombre}
                  onChange={(e) => setNewProdNombre(e.target.value)}
                  placeholder="Nombre (ej. Italcol Pico)"
                  className={`${FARM_UI.input} !min-h-[42px] !text-xs`}
                />
                <select
                  value={newProdFase}
                  onChange={(e) => setNewProdFase(e.target.value as FaseConcentrado)}
                  className={`${FARM_UI.input} !min-h-[42px] !text-xs`}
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
                  className={`${FARM_UI.input} !min-h-[42px] !text-xs`}
                />
                <div className="grid grid-cols-2 gap-2">
                  <select
                    value={newProdKg}
                    onChange={(e) => setNewProdKg(e.target.value)}
                    className={`${FARM_UI.input} !min-h-[42px] !text-xs`}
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
                    className={`${FARM_UI.input} !min-h-[42px] !text-xs tabular-nums-mono`}
                  />
                </div>
              </div>
              <button
                type="button"
                onClick={handleQuickCreateProducto}
                className={`${FARM_UI.btnSecondary} !min-h-[40px] w-full text-xs`}
              >
                Guardar y usar este producto
              </button>
            </div>
          )}

          {/* Fecha */}
          {mode !== 'completar_precio' && (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className={`block text-xs font-bold ${FARM_UI.mutedText}`}>Fecha</label>
                <input
                  type="date"
                  max={todayISO()}
                  value={fecha}
                  onChange={(e) => setFecha(e.target.value)}
                  className={`mt-1 ${FARM_UI.input} !text-sm`}
                  required
                />
              </div>

              {mode === 'ajuste' ? (
                <div>
                  <label className={`block text-xs font-bold ${FARM_UI.mutedText}`}>
                    Conteo físico real (bultos de {kgPorBulto} kg)
                  </label>
                  <input
                    type="number"
                    inputMode="decimal"
                    step="0.1"
                    min={0}
                    value={conteoFisicoBultosStr}
                    onChange={(e) => setConteoFisicoBultosStr(e.target.value)}
                    className={`mt-1 ${FARM_UI.input} !text-sm font-bold tabular-nums-mono`}
                    required
                  />
                </div>
              ) : (
                <div>
                  <label className={`block text-xs font-bold ${FARM_UI.mutedText}`}>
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
                    className={`mt-1 ${FARM_UI.input} !text-sm font-bold tabular-nums-mono`}
                    required
                  />
                  {bultosNum > 0 && (
                    <p className={`mt-1 text-[11px] font-semibold tabular-nums-mono ${FARM_UI.mutedText}`}>
                      Equivale a {formatNumber(kgNum, 1)} kg
                    </p>
                  )}
                </div>
              )}
            </div>
          )}

          {mode === 'ajuste' && selectedEstado && (
            <div className={`${FARM_UI.cardSoft} space-y-2 p-3 text-xs`}>
              <div className="flex justify-between">
                <span>Saldo actual en sistema:</span>
                <strong className="tabular-nums-mono">
                  {formatNumber(selectedEstado.saldoBultos, 1)} bultos ({formatNumber(selectedEstado.saldoKg, 1)} kg)
                </strong>
              </div>
              <div>
                <label className={`block text-xs font-bold ${FARM_UI.mutedText}`}>
                  Motivo del ajuste
                </label>
                <select
                  value={motivoAjuste}
                  onChange={(e) => setMotivoAjuste(e.target.value as MotivoAjusteConcentrado)}
                  className={`mt-1 ${FARM_UI.input} !min-h-[42px] !text-xs`}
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
                  <label className={`block text-xs font-bold ${FARM_UI.mutedText}`}>Proveedor</label>
                  <input
                    type="text"
                    value={proveedor}
                    onChange={(e) => setProveedor(e.target.value)}
                    placeholder="Ej. Distrigranja"
                    className={`mt-1 ${FARM_UI.input} !text-sm`}
                  />
                </div>
                <div>
                  <label className={`block text-xs font-bold ${FARM_UI.mutedText}`}>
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
                    <label className="flex min-h-[36px] cursor-pointer items-center gap-2 text-xs font-bold text-[#3B2314] dark:text-[#FFF4E2]">
                      <input
                        type="checkbox"
                        checked={precioPendienteCheck}
                        onChange={(e) => setPrecioPendienteCheck(e.target.checked)}
                        className="h-4 w-4 accent-[#C8372D]"
                      />
                      Dejar precio pendiente (completar cuando llegue factura)
                    </label>
                  )}

                  {!precioPendienteCheck && (
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <div>
                        <label className={`block text-xs font-bold ${FARM_UI.mutedText}`}>
                          Precio por bulto (COP)
                        </label>
                        <input
                          type="number"
                          inputMode="numeric"
                          min={0}
                          value={precioStr}
                          onChange={(e) => setPrecioStr(e.target.value)}
                          placeholder="Ej. 86000"
                          className={`mt-1 ${FARM_UI.input} !text-sm font-bold tabular-nums-mono`}
                          required={mode === 'completar_precio'}
                        />
                      </div>
                      <div>
                        <label className={`block text-xs font-bold ${FARM_UI.mutedText}`}>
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
                    <div className="flex items-center justify-between border-t border-[#E5D1B3] pt-2 text-xs dark:border-[#5C402D]">
                      <span className={FARM_UI.mutedText}>Total compra (pasa directo a Alimento):</span>
                      <strong className="font-display text-sm font-extrabold text-[#3F6B23] tabular-nums-mono dark:text-[#82B95C]">
                        {formatCOP(totalCOP)}
                      </strong>
                    </div>
                  )}
                </div>
              ) : (
                <div className="rounded-2xl border border-[#F2A81D] bg-[#FEF4DA] px-3.5 py-2.5 text-xs font-semibold text-[#6B4200] dark:border-[#F7BC46] dark:bg-[#473317] dark:text-[#FCE09A]">
                  El Operario registra la entrada física sin ver precios. Quedará marcada como{' '}
                  <strong>&ldquo;Precio pendiente&rdquo;</strong> para que el Administrador la complete.
                </div>
              )}
            </>
          )}

          {mode === 'otra_salida' && (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className={`block text-xs font-bold ${FARM_UI.mutedText}`}>Motivo</label>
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
                  <label className={`block text-xs font-bold ${FARM_UI.mutedText}`}>
                    Valor venta bultos (COP)
                  </label>
                  <input
                    type="number"
                    inputMode="numeric"
                    min={0}
                    value={valorVentaStr}
                    onChange={(e) => setValorVentaStr(e.target.value)}
                    placeholder="Opcional"
                    className={`mt-1 ${FARM_UI.input} !text-sm tabular-nums-mono`}
                  />
                </div>
              )}
            </div>
          )}

          <div>
            <label className={`block text-xs font-bold ${FARM_UI.mutedText}`}>Notas (opcional)</label>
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
