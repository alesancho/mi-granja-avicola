import React, { useState } from 'react';
import {
  Ban,
  CheckCircle2,
  Coins,
  Lock,
  LockOpen,
  Pencil,
  Share2,
  Trash2,
  X,
} from 'lucide-react';
import { FARM_UI } from '../../theme/farmTheme';
import {
  CobroAbono,
  FormaPagoVenta,
  UserProfile,
  VentaHuevo,
} from '../../types/farm';
import {
  getCalidadLabel,
  isPendienteNumero,
  validateNuevoAbono,
  VentaHuevoCalculada,
} from '../../utils/calculations';
import { formatCOP, formatDateCO, formatInteger, todayISO } from '../../utils/formatters';
import { generateUUID, nextHlc } from '../../utils/hlc';
import { ConfirmModal } from '../ui/ConfirmModal';

interface DetalleFacturaModalProps {
  ventaCalc: VentaHuevoCalculada | null;
  activeUser: UserProfile;
  granjaId: string;
  dispositivoId: string;
  huevosPorPanal?: number;
  nextReciboPreview: string;
  onClose: () => void;
  onSaveAbono: (abono: CobroAbono, ventaCalc: VentaHuevoCalculada) => Promise<void>;
  onDeleteAbono: (abonoId: string) => Promise<void>;
  onShareFacturaPng: (vc: VentaHuevoCalculada) => void;
  onShareAbonoPng: (vc: VentaHuevoCalculada, abono: CobroAbono) => void;
  onAnularFactura: (ventaId: string, motivo: string) => Promise<void>;
  onReabrirFactura: (ventaId: string, motivo: string) => Promise<void>;
  onCompletarValorVenta?: (venta: VentaHuevo) => void;
}

export const DetalleFacturaModal: React.FC<DetalleFacturaModalProps> = ({
  ventaCalc,
  activeUser,
  granjaId,
  dispositivoId,
  huevosPorPanal = 30,
  nextReciboPreview,
  onClose,
  onSaveAbono,
  onDeleteAbono,
  onShareFacturaPng,
  onShareAbonoPng,
  onAnularFactura,
  onReabrirFactura,
  onCompletarValorVenta,
}) => {
  const isAdmin = activeUser.rol === 'Administrador';
  const [showAbonoForm, setShowAbonoForm] = useState(false);
  const [abFecha, setAbFecha] = useState(todayISO());
  const [abMonto, setAbMonto] = useState('');
  const [abFormaPago, setAbFormaPago] = useState<Exclude<FormaPagoVenta, 'credito'>>('efectivo');
  const [abNotas, setAbNotas] = useState('');
  const [abError, setAbError] = useState<string | null>(null);
  const [savingAbono, setSavingAbono] = useState(false);

  const [showAnularBox, setShowAnularBox] = useState(false);
  const [motivoAnulacion, setMotivoAnulacion] = useState('');
  const [anularError, setAnularError] = useState<string | null>(null);

  const [showReabrirBox, setShowReabrirBox] = useState(false);
  const [motivoReapertura, setMotivoReapertura] = useState('');
  const [reabrirError, setReabrirError] = useState<string | null>(null);
  const [deleteAbonoTarget, setDeleteAbonoTarget] = useState<CobroAbono | null>(null);

  if (!ventaCalc) return null;
  const v = ventaCalc.raw;
  const facturaPendienteNumero = Boolean(v.numeroPendiente || isPendienteNumero(v.numeroFactura));
  const puedeAbonar =
    isAdmin &&
    !ventaCalc.anulada &&
    !v.valorPendiente &&
    ventaCalc.saldoPorCobrarCOP > 0 &&
    (!ventaCalc.bloqueadaEdicion || Boolean(v.reabiertaEn));

  const openAbonoForm = () => {
    setAbFecha(todayISO());
    setAbMonto(String(ventaCalc.saldoPorCobrarCOP));
    setAbFormaPago('efectivo');
    setAbNotas('');
    setAbError(null);
    setShowAbonoForm(true);
    setShowAnularBox(false);
    setShowReabrirBox(false);
  };

  const handleSubmitAbono = async (e: React.FormEvent) => {
    e.preventDefault();
    const montoNum = Math.round(Number(abMonto) || 0);
    const check = validateNuevoAbono(ventaCalc.saldoPorCobrarCOP, montoNum);
    if (!check.ok) {
      setAbError(check.error ?? 'Monto inválido.');
      return;
    }
    setSavingAbono(true);
    try {
      const now = new Date().toISOString();
      const nuevoAbono: CobroAbono = {
        id: generateUUID(),
        granjaId,
        dispositivoId,
        creadoEn: now,
        actualizadoEn: nextHlc(dispositivoId),
        eliminadoEn: null,
        autor: `${activeUser.nombre} (${activeUser.rol})`,
        ventaId: v.id,
        clienteId: v.clienteId,
        loteId: v.loteId ?? 'GRANJA',
        numeroRecibo: nextReciboPreview,
        fecha: abFecha,
        montoCOP: montoNum,
        formaPago: abFormaPago,
        notas: abNotas.trim(),
      };
      await onSaveAbono(nuevoAbono, ventaCalc);
      setShowAbonoForm(false);
      setAbError(null);
    } finally {
      setSavingAbono(false);
    }
  };

  const handleConfirmAnular = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!motivoAnulacion.trim()) {
      setAnularError('Escribe el motivo por el cual se anula esta factura.');
      return;
    }
    await onAnularFactura(v.id, motivoAnulacion.trim());
    setShowAnularBox(false);
    setMotivoAnulacion('');
    setAnularError(null);
  };

  const handleConfirmReabrir = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!motivoReapertura.trim()) {
      setReabrirError('Escribe el motivo para reabrir la factura.');
      return;
    }
    await onReabrirFactura(v.id, motivoReapertura.trim());
    setShowReabrirBox(false);
    setMotivoReapertura('');
    setReabrirError(null);
  };

  const statusBadge = ventaCalc.anulada
    ? { label: 'ANULADA', cls: 'bg-[#FCE8E6] text-[#8E211A] dark:bg-[#4A221F] dark:text-[#FFDAD6]' }
    : ventaCalc.pagada
    ? { label: 'PAGADA Y CERRADA', cls: 'bg-[#EDF5E6] text-[#234312] dark:bg-[#233818] dark:text-[#B9E29A]' }
    : { label: 'A CRÉDITO · PENDIENTE', cls: 'bg-[#FEF4DA] text-[#6B4200] dark:bg-[#4A3211] dark:text-[#FCE09A]' };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/55 sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
    >
      <div className={`${FARM_UI.card} flex max-h-[94vh] w-full max-w-2xl flex-col overflow-hidden shadow-2xl`}>
        {/* Cabecera */}
        <div className="flex items-center justify-between border-b border-[#DCC3A1] px-5 py-3.5 dark:border-[#5C402D]">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className={`text-lg ${FARM_UI.headingText}`}>
                {facturaPendienteNumero ? (
                  <span>Factura · Pendiente de número</span>
                ) : (
                  <>
                    Factura N° <span className="tabular-nums-mono">{v.numeroFactura || 'S/N'}</span>
                  </>
                )}
              </h2>
              <span className={`rounded-full px-3 py-0.5 text-xs font-extrabold ${statusBadge.cls}`}>
                {statusBadge.label}
              </span>
              {v.valorPendiente && !ventaCalc.anulada && (
                <span className="rounded-full bg-[#FEF4DA] px-3 py-0.5 text-xs font-extrabold text-[#6B4200] dark:bg-[#473317] dark:text-[#FCE09A]">
                  Pendiente de valor
                </span>
              )}
            </div>
            <p className={`text-xs ${FARM_UI.mutedText}`}>
              {formatDateCO(v.fecha)}
              {v.horaCreacion ? ` · ${v.horaCreacion}` : ''} · {v.clienteNombre}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full text-[#6B4A2E] hover:bg-[#F7EBD5] dark:text-[#DFC5A6] dark:hover:bg-[#3F2B20]"
            aria-label="Cerrar detalle de factura"
          >
            <X className="h-5 w-5" strokeWidth={2.25} />
          </button>
        </div>

        {/* Contenido */}
        <div className="flex-1 space-y-4 overflow-y-auto p-5">
          {isAdmin && v.valorPendiente && !ventaCalc.anulada && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#D99110] bg-[#FEF4DA] p-3.5 text-xs text-[#6B4200] dark:border-[#F2A81D] dark:bg-[#473317] dark:text-[#FCE09A]">
              <p className="font-bold">
                Este despacho fue registrado por un operario sin precios. Completa los valores para emitir el comprobante y habilitar abonos.
              </p>
              {onCompletarValorVenta && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onCompletarValorVenta(v);
                  }}
                  className={`${FARM_UI.btnYolk} !min-h-[38px] !px-4 text-xs`}
                >
                  <Pencil className="h-3.5 w-3.5" strokeWidth={2.25} />
                  Completar valor
                </button>
              )}
            </div>
          )}

          {ventaCalc.anulada && (
            <div className="rounded-2xl border border-[#C8372D] bg-[#FCE8E6] p-3.5 text-xs text-[#6A1B16] dark:border-[#E66358] dark:bg-[#49201C] dark:text-[#FFDAD6]">
              <p className="font-extrabold">
                Esta factura fue ANULADA — sus huevos regresaron a la Bodega y su número no se vuelve a usar.
              </p>
              {v.motivoAnulacion && <p className="mt-1">Motivo: {v.motivoAnulacion}</p>}
              {v.anuladaPor && <p className="mt-0.5 opacity-80">Por: {v.anuladaPor}</p>}
            </div>
          )}

          {v.reabiertaEn && !ventaCalc.anulada && (
            <div className="rounded-2xl border border-[#F2A81D] bg-[#FEF4DA] p-3 text-xs text-[#6B4200] dark:border-[#F7BC46] dark:bg-[#473317] dark:text-[#FCE09A]">
              <p className="font-bold">
                Factura reabierta para ajuste ({v.reabiertaPor || 'Administrador'}).
              </p>
              {v.motivoReapertura && <p className="mt-0.5">Motivo: {v.motivoReapertura}</p>}
            </div>
          )}

          {ventaCalc.bloqueadaEdicion && !ventaCalc.anulada && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#82B95C]/60 bg-[#EDF5E6] px-3.5 py-2.5 text-xs text-[#234312] dark:border-[#5B8C3A] dark:bg-[#233818] dark:text-[#D5F0BE]">
              <div className="flex items-center gap-2 font-bold">
                <Lock className="h-4 w-4 shrink-0" strokeWidth={2.25} />
                Pagada y cerrada{ventaCalc.fechaCancelacion ? ` el ${formatDateCO(ventaCalc.fechaCancelacion)}` : ''}. Edición bloqueada.
              </div>
              {isAdmin && (
                <button
                  type="button"
                  onClick={() => {
                    setShowReabrirBox(true);
                    setShowAnularBox(false);
                    setShowAbonoForm(false);
                  }}
                  className="inline-flex min-h-[36px] items-center gap-1 rounded-full bg-[#3F6B23] px-3 text-xs font-extrabold text-white"
                >
                  <LockOpen className="h-3.5 w-3.5" strokeWidth={2.25} />
                  Reabrir factura
                </button>
              )}
            </div>
          )}

          {/* Detalle de calidades */}
          <div className="overflow-hidden rounded-2xl border border-[#E5D1B3] dark:border-[#5C402D]">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="bg-[#FFF8EC] text-[#6B4A2E] dark:bg-[#2C1D14] dark:text-[#DFC5A6]">
                  <th className="px-3 py-2.5 font-bold">Calidad</th>
                  <th className="px-3 py-2.5 font-bold">Cantidad</th>
                  {isAdmin && <th className="px-3 py-2.5 text-right font-bold">Vr. Unit</th>}
                  {isAdmin && <th className="px-3 py-2.5 text-right font-bold">Subtotal</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5D1B3] dark:divide-[#5C402D]">
                {v.items.map((it, idx) => (
                  <tr key={`${v.id}-${it.calidad}-${idx}`}>
                    <td className="px-3 py-2.5 font-bold">{getCalidadLabel(it.calidad)}</td>
                    <td className="px-3 py-2.5 tabular-nums-mono">
                      {it.unidad === 'bandejas_30'
                        ? `${formatInteger(it.cantidad)} panales (${huevosPorPanal})`
                        : it.unidad === 'docenas'
                        ? `${formatInteger(it.cantidad)} docenas`
                        : `${formatInteger(it.cantidad)} h.`}{' '}
                      <span className={FARM_UI.mutedText}>({formatInteger(it.cantidadHuevos)} h.)</span>
                    </td>
                    {isAdmin && (
                      <td className="px-3 py-2.5 text-right tabular-nums-mono">
                        {formatCOP(it.precioPorUnidadCOP)}
                      </td>
                    )}
                    {isAdmin && (
                      <td className="px-3 py-2.5 text-right font-bold tabular-nums-mono">
                        {formatCOP(it.subtotalCOP)}
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Resumen financiero (solo Administrador) */}
          {isAdmin && (
            <div className="grid grid-cols-2 gap-3 rounded-2xl border border-[#DCC3A1] bg-[#FFF8EC] p-3.5 text-xs dark:border-[#5C402D] dark:bg-[#241710] sm:grid-cols-4">
              <div>
                <p className={FARM_UI.mutedText}>Total factura</p>
                <p className="mt-0.5 text-sm font-extrabold tabular-nums-mono">{formatCOP(v.totalCobrarCOP)}</p>
              </div>
              <div>
                <p className={FARM_UI.mutedText}>Total pagado</p>
                <p className="mt-0.5 text-sm font-extrabold text-[#3F6B23] tabular-nums-mono dark:text-[#82B95C]">
                  {formatCOP(ventaCalc.totalPagadoCOP)}
                </p>
              </div>
              <div>
                <p className={FARM_UI.mutedText}>Saldo pendiente</p>
                <p
                  className={`mt-0.5 text-sm font-extrabold tabular-nums-mono ${
                    ventaCalc.saldoPorCobrarCOP > 0
                      ? 'text-[#C8372D] dark:text-[#FF8A80]'
                      : 'text-[#3F6B23] dark:text-[#82B95C]'
                  }`}
                >
                  {formatCOP(ventaCalc.saldoPorCobrarCOP)}
                </p>
              </div>
              <div>
                <p className={FARM_UI.mutedText}>Forma / Límite</p>
                <p className="mt-0.5 font-bold">
                  {v.formaPago === 'credito' ? 'Crédito' : v.formaPago === 'transferencia' ? 'Transferencia' : 'Efectivo'}
                  {ventaCalc.fechaLimitePago ? ` · Lím ${formatDateCO(ventaCalc.fechaLimitePago)}` : ''}
                </p>
              </div>
            </div>
          )}

          {/* Historial de abonos (solo Admin) */}
          {isAdmin && (
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <h3 className={`text-sm ${FARM_UI.headingText}`}>
                  Abonos registrados ({ventaCalc.abonos.length})
                </h3>
                {puedeAbonar && (
                  <button
                    type="button"
                    onClick={openAbonoForm}
                    className={`${FARM_UI.btnPrimary} !min-h-[42px] !px-4 text-xs`}
                  >
                    <Coins className="h-4 w-4" strokeWidth={2.25} />
                    Registrar abono
                  </button>
                )}
              </div>

              {ventaCalc.abonos.length === 0 ? (
                <p className={`text-xs ${FARM_UI.mutedText}`}>
                  {v.valorPagadoInicialCOP > 0
                    ? `Pago inicial al entregar: ${formatCOP(v.valorPagadoInicialCOP)}. Sin abonos posteriores.`
                    : 'Sin abonos registrados todavía.'}
                </p>
              ) : (
                <div className="divide-y divide-[#E5D1B3] rounded-2xl border border-[#E5D1B3] bg-[#FFFDF7] px-3.5 dark:divide-[#5C402D] dark:border-[#5C402D] dark:bg-[#2C1D14]">
                  {ventaCalc.abonos.map((ab) => {
                    const abPendiente = Boolean(
                      ab.numeroPendiente || isPendienteNumero(ab.numeroRecibo)
                    );
                    return (
                      <div key={ab.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-xs">
                        <div>
                          <p className="font-bold">
                            {abPendiente ? (
                              <span className="mr-1.5 rounded-full bg-[#FEF4DA] px-2 py-0.5 text-[10px] font-extrabold text-[#6B4200] dark:bg-[#473317] dark:text-[#FCE09A]">
                                Pendiente de número
                              </span>
                            ) : ab.numeroRecibo ? (
                              `Recibo N° ${ab.numeroRecibo} · `
                            ) : (
                              ''
                            )}
                            {formatDateCO(ab.fecha)} ·{' '}
                            <span className="text-[#3F6B23] tabular-nums-mono dark:text-[#82B95C]">
                              {formatCOP(ab.montoCOP)}
                            </span>
                          </p>
                          <p className={FARM_UI.mutedText}>
                            {ab.formaPago === 'transferencia' ? 'Transferencia' : 'Efectivo'}
                            {ab.notas ? ` · ${ab.notas}` : ''}
                          </p>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            disabled={abPendiente}
                            title={abPendiente ? 'Disponible al asignar número de recibo' : 'Compartir recibo PNG'}
                            onClick={() => onShareAbonoPng(ventaCalc, ab)}
                            className={`${FARM_UI.btnSecondary} !min-h-[38px] !px-3 text-[11px] disabled:cursor-not-allowed disabled:opacity-45`}
                          >
                            <Share2 className="h-3.5 w-3.5" strokeWidth={2.25} />
                            Recibo PNG
                          </button>
                          {isAdmin && !ventaCalc.bloqueadaEdicion && !ventaCalc.anulada && (
                            <button
                              type="button"
                              onClick={() => setDeleteAbonoTarget(ab)}
                              className="inline-flex min-h-[38px] min-w-[38px] items-center justify-center rounded-full text-[#C8372D] hover:bg-[#FCE8E6] dark:text-[#E66358] dark:hover:bg-[#4A221F]"
                              aria-label="Eliminar abono"
                            >
                              <Trash2 className="h-4 w-4" strokeWidth={2.25} />
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* Formulario inline de nuevo abono */}
          {isAdmin && showAbonoForm && puedeAbonar && (
            <form
              onSubmit={handleSubmitAbono}
              className="space-y-3 rounded-2xl border-2 border-[#3F6B23] bg-[#EDF5E6]/60 p-4 dark:border-[#5B8C3A] dark:bg-[#233818]"
            >
              <div className="flex items-center justify-between">
                <p className="text-sm font-extrabold text-[#234312] dark:text-[#D5F0BE]">
                  Registrar abono · Recibo N° <span className="tabular-nums-mono">{nextReciboPreview}</span>
                </p>
                <button
                  type="button"
                  onClick={() => setShowAbonoForm(false)}
                  className="text-xs font-bold text-[#6B4A2E] underline dark:text-[#DFC5A6]"
                >
                  Cancelar
                </button>
              </div>
              {abError && (
                <p className="rounded-xl bg-[#FCE8E6] px-3 py-2 text-xs font-bold text-[#8E211A]">
                  {abError}
                </p>
              )}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div>
                  <label className="block text-xs font-bold">Fecha</label>
                  <input
                    type="date"
                    value={abFecha}
                    onChange={(e) => setAbFecha(e.target.value)}
                    className={`mt-1 ${FARM_UI.input} !text-sm tabular-nums-mono`}
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold">
                    Valor (máx {formatCOP(ventaCalc.saldoPorCobrarCOP)})
                  </label>
                  <input
                    type="number"
                    inputMode="numeric"
                    min={1}
                    max={ventaCalc.saldoPorCobrarCOP}
                    value={abMonto}
                    onChange={(e) => {
                      setAbMonto(e.target.value);
                      setAbError(null);
                    }}
                    className={`mt-1 ${FARM_UI.input} !text-sm tabular-nums-mono`}
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold">Forma de pago</label>
                  <select
                    value={abFormaPago}
                    onChange={(e) =>
                      setAbFormaPago(e.target.value as Exclude<FormaPagoVenta, 'credito'>)
                    }
                    className={`mt-1 ${FARM_UI.input} !text-sm`}
                  >
                    <option value="efectivo">Efectivo</option>
                    <option value="transferencia">Transferencia</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-xs font-bold">Nota (opcional)</label>
                <input
                  type="text"
                  value={abNotas}
                  onChange={(e) => setAbNotas(e.target.value)}
                  placeholder="Ej: Transferencia Nequi / pago completo"
                  className={`mt-1 ${FARM_UI.input} !text-sm`}
                />
              </div>
              <button
                type="submit"
                disabled={savingAbono}
                className={`${FARM_UI.btnPrimary} w-full`}
              >
                <CheckCircle2 className="h-4 w-4" strokeWidth={2.25} />
                {savingAbono ? 'Guardando abono...' : 'Guardar abono y generar recibo'}
              </button>
            </form>
          )}

          {/* Formulario inline Reabrir factura */}
          {isAdmin && showReabrirBox && (
            <form
              onSubmit={handleConfirmReabrir}
              className="space-y-3 rounded-2xl border-2 border-[#F2A81D] bg-[#FEF4DA] p-4 dark:border-[#F7BC46] dark:bg-[#473317]"
            >
              <p className="text-sm font-extrabold text-[#3B2314] dark:text-[#FFF4E2]">
                Reabrir factura N° {v.numeroFactura}
              </p>
              <p className={`text-xs ${FARM_UI.mutedText}`}>
                Al reabrirla podrás corregir o anular un abono equivocado. Escribe el motivo:
              </p>
              {reabrirError && <p className="text-xs font-bold text-[#C8372D]">{reabrirError}</p>}
              <input
                type="text"
                value={motivoReapertura}
                onChange={(e) => {
                  setMotivoReapertura(e.target.value);
                  setReabrirError(null);
                }}
                placeholder="Ej: Se registró un abono por error / monto incorrecto"
                className={`${FARM_UI.input} !text-sm`}
              />
              <div className="flex flex-wrap gap-2">
                <button type="submit" className={`${FARM_UI.btnYolk} !min-h-[44px] !px-4 text-xs`}>
                  Confirmar reapertura
                </button>
                <button
                  type="button"
                  onClick={() => setShowReabrirBox(false)}
                  className={`${FARM_UI.btnSecondary} !min-h-[44px] !px-4 text-xs`}
                >
                  Cancelar
                </button>
              </div>
            </form>
          )}

          {/* Formulario inline Anular factura */}
          {isAdmin && showAnularBox && (
            <form
              onSubmit={handleConfirmAnular}
              className="space-y-3 rounded-2xl border-2 border-[#C8372D] bg-[#FCE8E6] p-4 dark:border-[#E66358] dark:bg-[#49201C]"
            >
              <p className="text-sm font-extrabold text-[#8E211A] dark:text-[#FFDAD6]">
                ¿Anular factura N° {v.numeroFactura}?
              </p>
              <p className="text-xs text-[#6A1B16] dark:text-[#FFDAD6]">
                La factura quedará visible como ANULADA conservando su número, los huevos volverán a la Bodega y no sumará en ventas ni cartera.
              </p>
              {anularError && <p className="text-xs font-bold text-[#C8372D]">{anularError}</p>}
              <input
                type="text"
                value={motivoAnulacion}
                onChange={(e) => {
                  setMotivoAnulacion(e.target.value);
                  setAnularError(null);
                }}
                placeholder="Motivo obligatorio (ej: Cliente devolvió pedido / error de factura)"
                className={`${FARM_UI.input} !text-sm`}
              />
              <div className="flex flex-wrap gap-2">
                <button
                  type="submit"
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full bg-[#C8372D] px-5 text-xs font-extrabold text-white"
                >
                  <Ban className="h-4 w-4" strokeWidth={2.25} />
                  Sí, anular factura
                </button>
                <button
                  type="button"
                  onClick={() => setShowAnularBox(false)}
                  className={`${FARM_UI.btnSecondary} !min-h-[44px] !px-4 text-xs`}
                >
                  Cancelar
                </button>
              </div>
            </form>
          )}
        </div>

        {/* Footer de acciones */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#DCC3A1] bg-[#FFFDF7] px-5 py-3.5 dark:border-[#5C402D] dark:bg-[#33231A]">
          <div className="flex flex-wrap items-center gap-2">
            {isAdmin && (
              <button
                type="button"
                disabled={Boolean(v.valorPendiente || facturaPendienteNumero)}
                title={
                  v.valorPendiente || facturaPendienteNumero
                    ? 'Disponible cuando tenga número y valor'
                    : 'Compartir comprobante PNG'
                }
                onClick={() => onShareFacturaPng(ventaCalc)}
                className={`${FARM_UI.btnPrimary} !min-h-[46px] !px-4 text-xs disabled:cursor-not-allowed disabled:opacity-45`}
              >
                <Share2 className="h-4 w-4" strokeWidth={2.25} />
                Comprobante PNG
              </button>
            )}
            {isAdmin && !ventaCalc.anulada && !showAnularBox && (
              <button
                type="button"
                onClick={() => {
                  setShowAnularBox(true);
                  setShowAbonoForm(false);
                  setShowReabrirBox(false);
                }}
                className="inline-flex min-h-[46px] items-center gap-1.5 rounded-full border border-[#C8372D]/50 px-4 text-xs font-bold text-[#C8372D] hover:bg-[#FCE8E6] dark:border-[#E66358]/50 dark:text-[#FF8A80] dark:hover:bg-[#4A221F]"
              >
                <Ban className="h-4 w-4" strokeWidth={2.25} />
                Anular
              </button>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className={`${FARM_UI.btnSecondary} !min-h-[46px] !px-5 text-xs`}
          >
            Cerrar
          </button>
        </div>
      </div>

      <ConfirmModal
        open={Boolean(deleteAbonoTarget)}
        title="Eliminar abono"
        description={
          deleteAbonoTarget
            ? `¿Eliminar el abono ${deleteAbonoTarget.numeroRecibo || ''} por ${formatCOP(
                deleteAbonoTarget.montoCOP
              )}? El saldo pendiente de la factura y la cartera del cliente volverán a aumentar. Tendrás 10 segundos para deshacer.`
            : ''
        }
        confirmLabel="Sí, eliminar abono"
        tone="danger"
        onConfirm={async () => {
          if (deleteAbonoTarget) {
            await onDeleteAbono(deleteAbonoTarget.id);
          }
          setDeleteAbonoTarget(null);
        }}
        onCancel={() => setDeleteAbonoTarget(null)}
      />
    </div>
  );
};
