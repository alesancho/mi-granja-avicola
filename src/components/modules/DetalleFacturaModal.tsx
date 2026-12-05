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
  HistorialCambio,
  UserProfile,
  VentaHuevo,
} from '../../types/farm';
import {
  formatRegistroAutoria,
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
  historialPorRegistro?: Record<string, HistorialCambio[]>;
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
  historialPorRegistro,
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
    ? { label: 'ANULADA', cls: 'bg-[#FDECEB] text-[#B3261E] dark:bg-[#4A1D19] dark:text-[#FFDAD6]' }
    : ventaCalc.pagada
    ? { label: 'PAGADA Y CERRADA', cls: 'bg-[#EAF5EB] text-[#1F4A2A] dark:bg-[#1B341E] dark:text-[#A8E6AC]' }
    : { label: 'A CRÉDITO · PENDIENTE', cls: 'bg-[#FFF1D6] text-[#8A5300] dark:bg-[#3D290D] dark:text-[#FFD27D]' };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-[#1A120B]/70 sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
    >
      <div className={`${FARM_UI.card} flex max-h-[94vh] w-full max-w-2xl flex-col overflow-hidden shadow-2xl`}>
        {/* Cabecera */}
        <div className="flex items-center justify-between border-b border-[#E8D9B8] px-5 py-3.5 dark:border-[#4A3625]">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className={`text-lg ${FARM_UI.headingText}`}>
                {facturaPendienteNumero ? (
                  <span>Factura · Pendiente de número</span>
                ) : (
                  <>
                    Factura N° <span className="tabular-nums">{v.numeroFactura || 'S/N'}</span>
                  </>
                )}
              </h2>
              <span className={`rounded-full px-3 py-0.5 text-[13px] font-extrabold ${statusBadge.cls}`}>
                {statusBadge.label}
              </span>
              {v.valorPendiente && !ventaCalc.anulada && (
                <span className="rounded-full bg-[#FFF1D6] px-3 py-0.5 text-[13px] font-extrabold text-[#8A5300] dark:bg-[#3D290D] dark:text-[#FFD27D]">
                  Pendiente de valor
                </span>
              )}
            </div>
            <p className={FARM_UI.helperText}>
              {formatDateCO(v.fecha)}
              {v.horaCreacion ? ` · ${v.horaCreacion}` : ''} · {v.clienteNombre}
            </p>
            {formatRegistroAutoria(v, historialPorRegistro?.[v.id]) && (
              <p className="mt-0.5 text-[12px] text-[#5E4630] dark:text-[#DFCEB4]">
                {formatRegistroAutoria(v, historialPorRegistro?.[v.id])}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full text-[#5E4630] hover:bg-[#FFF8EC] dark:text-[#DFCEB4] dark:hover:bg-[#312317]"
            aria-label="Cerrar detalle de factura"
          >
            <X className="h-5 w-5" strokeWidth={2} />
          </button>
        </div>

        {/* Contenido */}
        <div className="flex-1 space-y-4 overflow-y-auto p-5">
          {isAdmin && v.valorPendiente && !ventaCalc.anulada && (
            <div className={`${FARM_UI.alertWarning} flex flex-wrap items-center justify-between gap-2 p-3.5 text-[13px]`}>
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
                  className={`${FARM_UI.btnMoney} !min-h-[44px] !px-4 text-[14px]`}
                >
                  <Pencil className="h-4 w-4" strokeWidth={2} />
                  Completar valor
                </button>
              )}
            </div>
          )}

          {ventaCalc.anulada && (
            <div className={`${FARM_UI.alertDanger} p-3.5 text-[13px]`}>
              <p className="font-extrabold">
                Esta factura fue ANULADA — sus huevos regresaron a la Bodega y su número no se vuelve a usar.
              </p>
              {v.motivoAnulacion && <p className="mt-1">Motivo: {v.motivoAnulacion}</p>}
              {v.anuladaPor && <p className="mt-0.5 opacity-85">Por: {v.anuladaPor}</p>}
            </div>
          )}

          {v.reabiertaEn && !ventaCalc.anulada && (
            <div className={`${FARM_UI.alertWarning} p-3 text-[13px]`}>
              <p className="font-bold">
                Factura reabierta para ajuste ({v.reabiertaPor || 'Administrador'}).
              </p>
              {v.motivoReapertura && <p className="mt-0.5">Motivo: {v.motivoReapertura}</p>}
            </div>
          )}

          {ventaCalc.bloqueadaEdicion && !ventaCalc.anulada && (
            <div className={`${FARM_UI.alertSuccess} flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 text-[13px]`}>
              <div className="flex items-center gap-2 font-bold">
                <Lock className="h-4 w-4 shrink-0" strokeWidth={2} />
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
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full bg-[#1F4A2A] px-4 text-[13px] font-extrabold text-white hover:bg-[#173A21] dark:bg-[#2B6A3B] dark:hover:bg-[#21542E]"
                >
                  <LockOpen className="h-4 w-4" strokeWidth={2} />
                  Reabrir factura
                </button>
              )}
            </div>
          )}

          {/* Detalle de calidades */}
          <div className="overflow-hidden rounded-[16px] border border-[#E8D9B8] dark:border-[#4A3625]">
            <table className="w-full border-collapse text-left text-[13px]">
              <thead>
                <tr className="bg-[#FFF8EC] text-[#5E4630] dark:bg-[#312317] dark:text-[#DFCEB4]">
                  <th className="px-3 py-2.5 font-bold">Calidad</th>
                  <th className="px-3 py-2.5 font-bold">Cantidad</th>
                  {isAdmin && <th className="px-3 py-2.5 text-right font-bold">Vr. Unit</th>}
                  {isAdmin && <th className="px-3 py-2.5 text-right font-bold">Subtotal</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E8D9B8] dark:divide-[#4A3625]">
                {v.items.map((it, idx) => (
                  <tr key={`${v.id}-${it.calidad}-${idx}`}>
                    <td className="px-3 py-2.5 font-bold text-[#2B1D10] dark:text-[#FFF8EC]">
                      {getCalidadLabel(it.calidad)}
                    </td>
                    <td className="px-3 py-2.5 tabular-nums text-[#2B1D10] dark:text-[#FFF8EC]">
                      {it.unidad === 'bandejas_30'
                        ? `${formatInteger(it.cantidad)} panales (${huevosPorPanal})`
                        : it.unidad === 'docenas'
                        ? `${formatInteger(it.cantidad)} docenas`
                        : `${formatInteger(it.cantidad)} huevos`}{' '}
                      <span className={FARM_UI.mutedText}>({formatInteger(it.cantidadHuevos)} huevos)</span>
                    </td>
                    {isAdmin && (
                      <td className="px-3 py-2.5 text-right tabular-nums text-[#2B1D10] dark:text-[#FFF8EC]">
                        {formatCOP(it.precioPorUnidadCOP)}
                      </td>
                    )}
                    {isAdmin && (
                      <td className="px-3 py-2.5 text-right font-bold tabular-nums text-[#2B1D10] dark:text-[#FFF8EC]">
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
            <div className={`${FARM_UI.cardSoft} grid grid-cols-2 gap-3 p-3.5 text-[13px] sm:grid-cols-4`}>
              <div>
                <p className={FARM_UI.mutedText}>Total factura</p>
                <p className="mt-0.5 text-sm font-extrabold tabular-nums text-[#2B1D10] dark:text-[#FFF8EC]">
                  {formatCOP(v.totalCobrarCOP)}
                </p>
              </div>
              <div>
                <p className={FARM_UI.mutedText}>Total pagado</p>
                <p className="mt-0.5 text-sm font-extrabold text-[#2E7D32] tabular-nums dark:text-[#7CD481]">
                  {formatCOP(ventaCalc.totalPagadoCOP)}
                </p>
              </div>
              <div>
                <p className={FARM_UI.mutedText}>Saldo pendiente</p>
                <p
                  className={`mt-0.5 text-sm font-extrabold tabular-nums ${
                    ventaCalc.saldoPorCobrarCOP > 0
                      ? 'text-[#B3261E] dark:text-[#F27C74]'
                      : 'text-[#2E7D32] dark:text-[#7CD481]'
                  }`}
                >
                  {formatCOP(ventaCalc.saldoPorCobrarCOP)}
                </p>
              </div>
              <div>
                <p className={FARM_UI.mutedText}>Forma / Límite</p>
                <p className="mt-0.5 font-bold text-[#2B1D10] dark:text-[#FFF8EC]">
                  {v.formaPago === 'credito' ? 'Crédito' : v.formaPago === 'transferencia' ? 'Transferencia' : 'Efectivo'}
                  {ventaCalc.fechaLimitePago ? ` · Lím ${formatDateCO(ventaCalc.fechaLimitePago)}` : ''}
                </p>
              </div>
            </div>
          )}

          {/* Historial de abonos (solo Admin) */}
          {isAdmin && (
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <h3 className={`text-sm ${FARM_UI.headingText}`}>
                  Abonos registrados ({ventaCalc.abonos.length})
                </h3>
                {puedeAbonar && (
                  <button
                    type="button"
                    onClick={openAbonoForm}
                    className={`${FARM_UI.btnPrimary} !min-h-[44px] !px-4 text-[13px]`}
                  >
                    <Coins className="h-4 w-4" strokeWidth={2} />
                    Registrar abono
                  </button>
                )}
              </div>

              {ventaCalc.abonos.length === 0 ? (
                <p className={FARM_UI.helperText}>
                  {v.valorPagadoInicialCOP > 0
                    ? `Pago inicial al entregar: ${formatCOP(v.valorPagadoInicialCOP)}. Sin abonos posteriores.`
                    : 'Sin abonos registrados todavía.'}
                </p>
              ) : (
                <div className="divide-y divide-[#E8D9B8] rounded-[16px] border border-[#E8D9B8] bg-[#FFFFFF] px-3.5 dark:divide-[#4A3625] dark:border-[#4A3625] dark:bg-[#312317]">
                  {ventaCalc.abonos.map((ab) => {
                    const abPendiente = Boolean(
                      ab.numeroPendiente || isPendienteNumero(ab.numeroRecibo)
                    );
                    return (
                      <div key={ab.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-[13px]">
                        <div>
                          <p className="font-bold text-[#2B1D10] dark:text-[#FFF8EC]">
                            {abPendiente ? (
                              <span className="mr-1.5 rounded-full bg-[#FFF1D6] px-2.5 py-0.5 text-[13px] font-extrabold text-[#8A5300] dark:bg-[#3D290D] dark:text-[#FFD27D]">
                                Pendiente de número
                              </span>
                            ) : ab.numeroRecibo ? (
                              `Recibo N° ${ab.numeroRecibo} · `
                            ) : (
                              ''
                            )}
                            {formatDateCO(ab.fecha)} ·{' '}
                            <span className="text-[#2E7D32] tabular-nums dark:text-[#7CD481]">
                              {formatCOP(ab.montoCOP)}
                            </span>
                          </p>
                          <p className={FARM_UI.helperText}>
                            {ab.formaPago === 'transferencia' ? 'Transferencia' : 'Efectivo'}
                            {ab.notas ? ` · ${ab.notas}` : ''}
                          </p>
                          {formatRegistroAutoria(ab, historialPorRegistro?.[ab.id]) && (
                            <p className="text-[12px] text-[#5E4630] dark:text-[#DFCEB4]">
                              {formatRegistroAutoria(ab, historialPorRegistro?.[ab.id])}
                            </p>
                          )}
                        </div>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            disabled={abPendiente}
                            title={abPendiente ? 'Disponible al asignar número de recibo' : 'Compartir recibo PNG'}
                            onClick={() => onShareAbonoPng(ventaCalc, ab)}
                            className={`${FARM_UI.btnSecondary} !min-h-[44px] !px-3.5 text-[13px] disabled:cursor-not-allowed disabled:opacity-45`}
                          >
                            <Share2 className="h-4 w-4" strokeWidth={2} />
                            Recibo PNG
                          </button>
                          {isAdmin && !ventaCalc.bloqueadaEdicion && !ventaCalc.anulada && (
                            <button
                              type="button"
                              onClick={() => setDeleteAbonoTarget(ab)}
                              className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full text-[#B3261E] hover:bg-[#FDECEB] dark:text-[#F27C74] dark:hover:bg-[#4A1D19]"
                              aria-label="Eliminar abono"
                            >
                              <Trash2 className="h-4 w-4" strokeWidth={2} />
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
              className="space-y-3 rounded-[16px] border-2 border-[#1F4A2A] bg-[#EAF5EB] p-4 dark:border-[#7CD481] dark:bg-[#1B341E]"
            >
              <div className="flex items-center justify-between">
                <p className="text-sm font-extrabold text-[#1F4A2A] dark:text-[#A8E6AC]">
                  Registrar abono · Recibo N° <span className="tabular-nums">{nextReciboPreview}</span>
                </p>
                <button
                  type="button"
                  onClick={() => setShowAbonoForm(false)}
                  className="min-h-[44px] px-2 text-[13px] font-bold text-[#5E4630] underline dark:text-[#DFCEB4]"
                >
                  Cancelar
                </button>
              </div>
              {abError && (
                <p className={`${FARM_UI.alertDanger} px-3 py-2 text-[13px] font-bold`}>
                  {abError}
                </p>
              )}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div>
                  <label className="block text-[13px] font-bold text-[#2B1D10] dark:text-[#FFF8EC]">Fecha</label>
                  <input
                    type="date"
                    value={abFecha}
                    onChange={(e) => setAbFecha(e.target.value)}
                    className={`mt-1 ${FARM_UI.input} !text-sm tabular-nums`}
                    required
                  />
                </div>
                <div>
                  <label className="block text-[13px] font-bold text-[#2B1D10] dark:text-[#FFF8EC]">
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
                    className={`mt-1 ${FARM_UI.input} !text-sm tabular-nums`}
                    required
                  />
                </div>
                <div>
                  <label className="block text-[13px] font-bold text-[#2B1D10] dark:text-[#FFF8EC]">Forma de pago</label>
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
                <label className="block text-[13px] font-bold text-[#2B1D10] dark:text-[#FFF8EC]">Nota (opcional)</label>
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
                <CheckCircle2 className="h-4 w-4" strokeWidth={2} />
                {savingAbono ? 'Guardando abono...' : 'Guardar abono y generar recibo'}
              </button>
            </form>
          )}

          {/* Formulario inline Reabrir factura */}
          {isAdmin && showReabrirBox && (
            <form
              onSubmit={handleConfirmReabrir}
              className={`${FARM_UI.alertWarning} space-y-3 border-2 p-4`}
            >
              <p className="text-sm font-extrabold text-[#2B1D10] dark:text-[#FFF8EC]">
                Reabrir factura N° {v.numeroFactura}
              </p>
              <p className={FARM_UI.helperText}>
                Al reabrirla podrás corregir o anular un abono equivocado. Escribe el motivo:
              </p>
              {reabrirError && (
                <p className="text-[13px] font-bold text-[#B3261E] dark:text-[#F27C74]">{reabrirError}</p>
              )}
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
                <button type="submit" className={`${FARM_UI.btnPrimary} !min-h-[44px] !px-4 text-[14px]`}>
                  Confirmar reapertura
                </button>
                <button
                  type="button"
                  onClick={() => setShowReabrirBox(false)}
                  className={`${FARM_UI.btnSecondary} !min-h-[44px] !px-4 text-[13px]`}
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
              className={`${FARM_UI.alertDanger} space-y-3 border-2 p-4`}
            >
              <p className="text-sm font-extrabold text-[#8E1C16] dark:text-[#FFDAD6]">
                ¿Anular factura N° {v.numeroFactura}?
              </p>
              <p className="text-[13px] text-[#8E1C16] dark:text-[#FFDAD6]">
                La factura quedará visible como ANULADA conservando su número, los huevos volverán a la Bodega y no sumará en ventas ni cartera.
              </p>
              {anularError && (
                <p className="text-[13px] font-bold text-[#B3261E] dark:text-[#F27C74]">{anularError}</p>
              )}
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
                  className={`${FARM_UI.btnDanger} !min-h-[44px] px-5 text-[13px]`}
                >
                  <Ban className="h-4 w-4" strokeWidth={2} />
                  Sí, anular factura
                </button>
                <button
                  type="button"
                  onClick={() => setShowAnularBox(false)}
                  className={`${FARM_UI.btnSecondary} !min-h-[44px] !px-4 text-[13px]`}
                >
                  Cancelar
                </button>
              </div>
            </form>
          )}
        </div>

        {/* Footer de acciones */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#E8D9B8] bg-[#FFFFFF] px-5 py-3.5 dark:border-[#4A3625] dark:bg-[#261B12]">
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
                className={`${FARM_UI.btnPrimary} !min-h-[46px] !px-4 text-[13px] disabled:cursor-not-allowed disabled:opacity-45`}
              >
                <Share2 className="h-4 w-4" strokeWidth={2} />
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
                className="inline-flex min-h-[46px] items-center gap-1.5 rounded-full border border-[#B3261E]/50 px-4 text-[13px] font-bold text-[#B3261E] hover:bg-[#FDECEB] dark:border-[#F27C74]/50 dark:text-[#F27C74] dark:hover:bg-[#4A1D19]"
              >
                <Ban className="h-4 w-4" strokeWidth={2} />
                Anular
              </button>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className={`${FARM_UI.btnSecondary} !min-h-[46px] !px-5 text-[13px]`}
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
