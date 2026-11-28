import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Banknote,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Phone,
  Trash2,
} from 'lucide-react';
import { FARM_UI } from '../../theme/farmTheme';
import {
  ClienteHuevo,
  CobroAbono,
  UserProfile,
  VentaHuevo,
} from '../../types/farm';
import {
  VentaHuevoCalculada,
  computeCarteraPorCliente,
  computeVentasEstado,
} from '../../utils/calculations';
import { formatCOP, formatDateCO, todayISO } from '../../utils/formatters';
import { generateUUID, nextHlc } from '../../utils/hlc';
import { ConfirmModal } from '../ui/ConfirmModal';
import { HenNestIllustration } from '../ui/FarmIllustrations';
import { HelpButton } from '../ui/TutorialModal';

interface CobrosViewProps {
  granjaId: string;
  dispositivoId: string;
  activeUser: UserProfile;
  ventas: VentaHuevo[];
  abonos: CobroAbono[];
  clientes: ClienteHuevo[];
  diasAlertaCobro: number;
  onUpdateDiasAlerta: (dias: number) => void;
  onSaveAbono: (abono: CobroAbono) => Promise<void>;
  onDeleteAbono: (id: string) => Promise<void>;
}

export const CobrosView: React.FC<CobrosViewProps> = ({
  granjaId,
  dispositivoId,
  activeUser,
  ventas,
  abonos,
  clientes,
  diasAlertaCobro,
  onUpdateDiasAlerta,
  onSaveAbono,
  onDeleteAbono,
}) => {
  const [soloPendientes, setSoloPendientes] = useState(true);
  const [expandedClientId, setExpandedClientId] = useState<string | null>(null);
  const [abonoTarget, setAbonoTarget] = useState<VentaHuevoCalculada | null>(null);
  const [abonoFecha, setAbonoFecha] = useState(todayISO());
  const [abonoMonto, setAbonoMonto] = useState('');
  const [abonoFormaPago, setAbonoFormaPago] = useState<'efectivo' | 'transferencia'>('efectivo');
  const [abonoNotas, setAbonoNotas] = useState('');
  const [abonoError, setAbonoError] = useState<string | null>(null);
  const [deleteAbonoId, setDeleteAbonoId] = useState<string | null>(null);

  const ventasCalc = useMemo(
    () => computeVentasEstado(ventas, abonos, todayISO(), diasAlertaCobro),
    [ventas, abonos, diasAlertaCobro]
  );

  const cartera = useMemo(
    () => computeCarteraPorCliente(ventasCalc, clientes),
    [ventasCalc, clientes]
  );

  const visibleCartera = soloPendientes
    ? cartera.filter((c) => c.saldoPorCobrarCOP > 0)
    : cartera;

  const totalPorCobrar = cartera.reduce((acc, c) => acc + c.saldoPorCobrarCOP, 0);
  const clientesEnMora = cartera.filter((c) => c.alertaMora);

  const openAbonoForm = (vc: VentaHuevoCalculada) => {
    setAbonoTarget(vc);
    setAbonoFecha(todayISO());
    setAbonoMonto(String(vc.saldoPorCobrarCOP));
    setAbonoFormaPago('efectivo');
    setAbonoNotas('');
    setAbonoError(null);
  };

  const handleSaveAbono = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!abonoTarget) return;
    setAbonoError(null);
    const monto = Math.round(Number(abonoMonto) || 0);
    if (monto <= 0) {
      setAbonoError('El abono debe ser mayor a $ 0.');
      return;
    }
    if (monto > abonoTarget.saldoPorCobrarCOP) {
      setAbonoError(
        `El abono supera el saldo pendiente (${formatCOP(abonoTarget.saldoPorCobrarCOP)}).`
      );
      return;
    }

    const nuevo: CobroAbono = {
      id: generateUUID(),
      granjaId,
      dispositivoId,
      creadoEn: new Date().toISOString(),
      actualizadoEn: nextHlc(dispositivoId),
      eliminadoEn: null,
      autor: `${activeUser.nombre} (${activeUser.rol})`,
      ventaId: abonoTarget.raw.id,
      clienteId: abonoTarget.raw.clienteId,
      loteId: abonoTarget.raw.loteId,
      fecha: abonoFecha,
      montoCOP: monto,
      formaPago: abonoFormaPago,
      notas: abonoNotas.trim(),
    };
    await onSaveAbono(nuevo);
    setAbonoTarget(null);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-lg font-extrabold text-[#3B2314] dark:text-[#FFF4E2]">
            Cobros y cartera por cliente
          </h2>
          <p className="text-xs text-[#6B4A2E] dark:text-[#DFC5A6]">
            Total por cobrar:{' '}
            <strong className="text-[#B87B0C] tabular-nums-mono dark:text-[#F7BC46]">
              {formatCOP(totalPorCobrar)}
            </strong>{' '}
            · Alerta desde {diasAlertaCobro} días sin pago
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1.5 rounded-full border border-[#DCC3A1] bg-[#FFFDF7] px-3 py-1.5 text-xs dark:border-[#5C402D] dark:bg-[#33231A]">
            <label htmlFor="dias-alerta" className="font-semibold text-[#6B4A2E] dark:text-[#DFC5A6]">
              Alerta días:
            </label>
            <input
              id="dias-alerta"
              type="number"
              inputMode="numeric"
              min={1}
              max={180}
              value={diasAlertaCobro}
              onChange={(e) => onUpdateDiasAlerta(Math.max(1, Number(e.target.value) || 15))}
              className="w-14 rounded-full border border-[#DCC3A1] bg-[#FFF8EC] px-2 py-1 text-center font-bold tabular-nums-mono dark:border-[#5C402D] dark:bg-[#241710]"
            />
          </div>
          <HelpButton
            title="Cobros y abonos"
            body="Aquí ves cuánto debe cada cliente y desde qué fecha. Toca 'Abonar' para registrar pagos parciales o totales; cuando el saldo llega a $ 0 la venta queda marcada como pagada."
          />
        </div>
      </div>

      {/* Alerta de mora */}
      {clientesEnMora.length > 0 && (
        <div className="rounded-[20px] border border-[#C8372D] bg-[#FDECEA] p-4 text-xs text-[#6A1B16] dark:border-[#E66358] dark:bg-[#49201C] dark:text-[#FFDAD6]">
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-[#C8372D] dark:text-[#E66358]" strokeWidth={2.25} />
            <div>
              <p className="text-sm font-bold">
                {clientesEnMora.length} cliente(s) con más de {diasAlertaCobro} días sin pago
              </p>
              <p className="mt-0.5">
                {clientesEnMora
                  .map(
                    (c) =>
                      `${c.clienteNombre} (${formatCOP(c.saldoPorCobrarCOP)}, ${c.maxDiasSinPago} d)`
                  )
                  .join(' · ')}
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Panel rápido para registrar abono */}
      {abonoTarget && (
        <form
          onSubmit={handleSaveAbono}
          className="rounded-[20px] border-2 border-[#5B8C3A] bg-[#FFFDF7] p-4 shadow-sm dark:border-[#82B95C] dark:bg-[#33231A]"
        >
          <h3 className="font-display text-sm font-extrabold text-[#3B2314] dark:text-[#FFF4E2]">
            Registrar abono — {abonoTarget.raw.clienteNombre} (Factura{' '}
            {abonoTarget.raw.numeroFactura || 'S/N'})
          </h3>
          <p className="text-xs text-[#6B4A2E] dark:text-[#DFC5A6]">
            Saldo pendiente actual:{' '}
            <strong className="tabular-nums-mono">{formatCOP(abonoTarget.saldoPorCobrarCOP)}</strong>
          </p>

          {abonoError && (
            <div className="mt-2 rounded-2xl border border-[#C8372D] bg-[#FDECEA] p-2.5 text-xs font-bold text-[#6A1B16]">
              {abonoError}
            </div>
          )}

          <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-4">
            <div>
              <label className="block text-xs font-semibold text-[#6B4A2E] dark:text-[#DFC5A6]">
                Fecha abono
              </label>
              <input
                type="date"
                max={todayISO()}
                value={abonoFecha}
                onChange={(e) => setAbonoFecha(e.target.value)}
                required
                className={`${FARM_UI.input} mt-1 tabular-nums-mono`}
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#6B4A2E] dark:text-[#DFC5A6]">
                Valor abonado (COP)
              </label>
              <input
                type="number"
                inputMode="numeric"
                min={1}
                max={abonoTarget.saldoPorCobrarCOP}
                value={abonoMonto}
                onChange={(e) => setAbonoMonto(e.target.value)}
                required
                className={`${FARM_UI.input} mt-1 font-extrabold tabular-nums-mono`}
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#6B4A2E] dark:text-[#DFC5A6]">
                Forma de pago
              </label>
              <select
                value={abonoFormaPago}
                onChange={(e) =>
                  setAbonoFormaPago(e.target.value as 'efectivo' | 'transferencia')
                }
                className={`${FARM_UI.input} mt-1`}
              >
                <option value="efectivo">Efectivo</option>
                <option value="transferencia">Transferencia</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#6B4A2E] dark:text-[#DFC5A6]">
                Nota
              </label>
              <input
                type="text"
                value={abonoNotas}
                onChange={(e) => setAbonoNotas(e.target.value)}
                placeholder="Ej. Nequi / Bancolombia"
                className={`${FARM_UI.input} mt-1`}
              />
            </div>
          </div>

          <div className="mt-3 flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setAbonoTarget(null)}
              className={FARM_UI.btnSecondary}
            >
              Cancelar
            </button>
            <button type="submit" className={FARM_UI.btnPrimary}>
              <CheckCircle2 className="h-4 w-4" strokeWidth={2.25} />
              Guardar abono
            </button>
          </div>
        </form>
      )}

      {/* Filtro */}
      <div className="flex items-center justify-between gap-2">
        <div className="inline-flex rounded-full border border-[#DCC3A1] bg-[#FFFDF7] p-1 dark:border-[#5C402D] dark:bg-[#33231A]">
          <button
            type="button"
            onClick={() => setSoloPendientes(true)}
            className={`min-h-[38px] rounded-full px-3.5 text-xs font-bold ${
              soloPendientes ? 'bg-[#C8372D] text-white' : 'text-[#6B4A2E] dark:text-[#DFC5A6]'
            }`}
          >
            Con saldo ({cartera.filter((c) => c.saldoPorCobrarCOP > 0).length})
          </button>
          <button
            type="button"
            onClick={() => setSoloPendientes(false)}
            className={`min-h-[38px] rounded-full px-3.5 text-xs font-bold ${
              !soloPendientes ? 'bg-[#C8372D] text-white' : 'text-[#6B4A2E] dark:text-[#DFC5A6]'
            }`}
          >
            Todos los clientes ({cartera.length})
          </button>
        </div>
      </div>

      {/* Lista de clientes */}
      {visibleCartera.length === 0 ? (
        <div className={`${FARM_UI.card} flex flex-col items-center p-8 text-center`}>
          <HenNestIllustration className="h-28 w-36" />
          <p className="font-display mt-3 text-base font-extrabold text-[#3B2314] dark:text-[#FFF4E2]">
            {soloPendientes ? '¡Todo al día!' : 'Sin clientes con ventas aún'}
          </p>
          <p className="mt-1 text-sm text-[#6B4A2E] dark:text-[#DFC5A6]">
            {soloPendientes
              ? 'No hay facturas pendientes por cobrar.'
              : 'Cuando registres una venta verás aquí el estado de cuenta de cada cliente.'}
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {visibleCartera.map((cli) => {
            const expanded = expandedClientId === cli.clienteId;
            return (
              <div
                key={cli.clienteId}
                className={`rounded-[20px] border bg-[#FFFDF7] dark:bg-[#33231A] ${
                  cli.alertaMora
                    ? 'border-[#C8372D] dark:border-[#E66358]'
                    : 'border-[#DCC3A1] dark:border-[#5C402D]'
                }`}
              >
                <button
                  type="button"
                  onClick={() => setExpandedClientId(expanded ? null : cli.clienteId)}
                  className="flex w-full flex-wrap items-center justify-between gap-3 p-4 text-left"
                >
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-base font-extrabold text-[#3B2314] dark:text-[#FFF4E2]">
                        {cli.clienteNombre}
                      </span>
                      {cli.alertaMora && (
                        <span className="rounded-full bg-[#FDECEA] px-2.5 py-0.5 text-[11px] font-bold text-[#C8372D] dark:bg-[#49201C] dark:text-[#FFDAD6]">
                          {cli.maxDiasSinPago} días sin pago
                        </span>
                      )}
                      {cli.saldoPorCobrarCOP === 0 && (
                        <span className="rounded-full bg-[#5B8C3A]/15 px-2.5 py-0.5 text-[11px] font-bold text-[#3F6B23] dark:bg-[#5B8C3A]/25 dark:text-[#B9E29C]">
                          Al día
                        </span>
                      )}
                    </div>
                    <p className="mt-0.5 text-xs text-[#6B4A2E] dark:text-[#DFC5A6]">
                      {cli.telefono && (
                        <span className="mr-2 inline-flex items-center gap-1">
                          <Phone className="h-3 w-3" strokeWidth={2.25} />
                          {cli.telefono}
                        </span>
                      )}
                      {cli.desdeFecha
                        ? `Debe desde ${formatDateCO(cli.desdeFecha)} (${cli.maxDiasSinPago} d)`
                        : `Total comprado: ${formatCOP(cli.totalCompradoCOP)}`}
                    </p>
                  </div>

                  <div className="flex items-center gap-3">
                    <div className="text-right">
                      <p className="text-[11px] font-semibold text-[#6B4A2E] dark:text-[#DFC5A6]">
                        Por cobrar
                      </p>
                      <p
                        className={`text-lg font-extrabold tabular-nums-mono ${
                          cli.saldoPorCobrarCOP > 0
                            ? 'text-[#B87B0C] dark:text-[#F7BC46]'
                            : 'text-[#3F6B23] dark:text-[#82B95C]'
                        }`}
                      >
                        {formatCOP(cli.saldoPorCobrarCOP)}
                      </p>
                    </div>
                    {expanded ? (
                      <ChevronUp className="h-5 w-5 text-[#6B4A2E]" strokeWidth={2.25} />
                    ) : (
                      <ChevronDown className="h-5 w-5 text-[#6B4A2E]" strokeWidth={2.25} />
                    )}
                  </div>
                </button>

                {expanded && (
                  <div className="border-t border-[#E8D6BC] px-4 py-3 dark:border-[#5C402D]">
                    {cli.ventasPendientes.length === 0 ? (
                      <p className="text-xs text-[#6B4A2E] dark:text-[#DFC5A6]">
                        Este cliente no tiene facturas pendientes. Pagado total:{' '}
                        {formatCOP(cli.totalPagadoCOP)}.
                      </p>
                    ) : (
                      <div className="space-y-2.5">
                        {cli.ventasPendientes.map((vp) => (
                          <div
                            key={vp.raw.id}
                            className="rounded-2xl border border-[#DCC3A1] bg-[#FFF8EC] p-3 dark:border-[#5C402D] dark:bg-[#241710]"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="text-xs">
                                <p className="font-bold text-[#3B2314] dark:text-[#FFF4E2]">
                                  {formatDateCO(vp.raw.fecha)} ·{' '}
                                  {vp.raw.numeroFactura || 'Sin factura'} ·{' '}
                                  <span className="tabular-nums-mono">
                                    Total {formatCOP(vp.raw.totalCobrarCOP)}
                                  </span>
                                </p>
                                <p className="text-[#6B4A2E] dark:text-[#DFC5A6]">
                                  Pagado: {formatCOP(vp.totalPagadoCOP)} · Saldo:{' '}
                                  <strong className="text-[#B87B0C] tabular-nums-mono dark:text-[#F7BC46]">
                                    {formatCOP(vp.saldoPorCobrarCOP)}
                                  </strong>{' '}
                                  · {vp.diasSinPago} días sin pago
                                </p>
                              </div>
                              <button
                                type="button"
                                onClick={() => openAbonoForm(vp)}
                                className={`${FARM_UI.btnYolk} min-h-[40px] px-4 text-xs`}
                              >
                                <Banknote className="h-4 w-4" strokeWidth={2.25} />
                                Abonar
                              </button>
                            </div>

                            {vp.abonos.length > 0 && (
                              <div className="mt-2 space-y-1 border-t border-[#E8D6BC] pt-2 dark:border-[#5C402D]">
                                <p className="text-[11px] font-bold text-[#6B4A2E] dark:text-[#DFC5A6]">
                                  Abonos registrados:
                                </p>
                                {vp.abonos.map((ab) => (
                                  <div
                                    key={ab.id}
                                    className="flex items-center justify-between text-[11px]"
                                  >
                                    <span>
                                      {formatDateCO(ab.fecha)} · {ab.formaPago} ·{' '}
                                      <strong className="tabular-nums-mono">
                                        {formatCOP(ab.montoCOP)}
                                      </strong>
                                      {ab.notas ? ` (${ab.notas})` : ''}
                                    </span>
                                    <button
                                      type="button"
                                      onClick={() => setDeleteAbonoId(ab.id)}
                                      className="p-1 text-[#C8372D] dark:text-[#E66358]"
                                      aria-label="Eliminar abono"
                                    >
                                      <Trash2 className="h-3.5 w-3.5" strokeWidth={2.25} />
                                    </button>
                                  </div>
                                ))}
                              </div>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      <ConfirmModal
        open={Boolean(deleteAbonoId)}
        title="¿Eliminar abono registrado?"
        description="El saldo volverá a sumarse a la cuenta por cobrar del cliente y podrás usar Deshacer."
        confirmLabel="Eliminar abono"
        tone="danger"
        onConfirm={() => {
          if (deleteAbonoId) void onDeleteAbono(deleteAbonoId);
          setDeleteAbonoId(null);
        }}
        onCancel={() => setDeleteAbonoId(null)}
      />
    </div>
  );
};
