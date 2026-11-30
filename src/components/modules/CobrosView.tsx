import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Banknote,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  FileText,
  Lock,
  LockOpen,
  Phone,
  Share2,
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
  CarteraClienteResumen,
  VentaHuevoCalculada,
  computeCarteraPorCliente,
  computeVentasEstado,
  isPendienteNumero,
  validateNuevoAbono,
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
  nextReciboPreview?: string;
  serieDispositivo?: string;
  onUpdateDiasAlerta: (dias: number) => void;
  onSaveAbono: (abono: CobroAbono, ventaCalc?: VentaHuevoCalculada) => Promise<void>;
  onDeleteAbono: (id: string) => Promise<void>;
  onOpenFactura: (ventaId: string) => void;
  onShareAbonoPng: (vc: VentaHuevoCalculada, abono: CobroAbono) => void;
  onShareEstadoCuenta: (cli: CarteraClienteResumen) => void;
  onReabrirFactura: (ventaId: string, motivo: string) => Promise<void>;
}

export const CobrosView: React.FC<CobrosViewProps> = ({
  granjaId,
  dispositivoId,
  activeUser,
  ventas,
  abonos,
  clientes,
  diasAlertaCobro,
  nextReciboPreview = '01',
  serieDispositivo = '',
  onUpdateDiasAlerta,
  onSaveAbono,
  onDeleteAbono,
  onOpenFactura,
  onShareAbonoPng,
  onShareEstadoCuenta,
  onReabrirFactura,
}) => {
  const isAdmin = activeUser.rol === 'Administrador';
  const [soloPendientes, setSoloPendientes] = useState(true);
  const [expandedClientId, setExpandedClientId] = useState<string | null>(null);
  const [abonoTarget, setAbonoTarget] = useState<VentaHuevoCalculada | null>(null);
  const [abonoFecha, setAbonoFecha] = useState(todayISO());
  const [abonoMonto, setAbonoMonto] = useState('');
  const [abonoFormaPago, setAbonoFormaPago] = useState<'efectivo' | 'transferencia'>('efectivo');
  const [abonoNotas, setAbonoNotas] = useState('');
  const [abonoError, setAbonoError] = useState<string | null>(null);
  const [savingAbono, setSavingAbono] = useState(false);
  const [deleteAbonoId, setDeleteAbonoId] = useState<string | null>(null);

  const [showCerradas, setShowCerradas] = useState(false);
  const [reabrirTarget, setReabrirTarget] = useState<VentaHuevoCalculada | null>(null);
  const [motivoReapertura, setMotivoReapertura] = useState('');
  const [reabrirError, setReabrirError] = useState<string | null>(null);

  const ventasCalc = useMemo(
    () => computeVentasEstado(ventas, abonos, todayISO(), diasAlertaCobro),
    [ventas, abonos, diasAlertaCobro]
  );

  const cartera = useMemo(
    () => computeCarteraPorCliente(ventasCalc, clientes),
    [ventasCalc, clientes]
  );

  const facturasCerradas = useMemo(
    () => ventasCalc.filter((v) => v.pagada && !v.anulada),
    [ventasCalc]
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
    const validation = validateNuevoAbono(abonoTarget.saldoPorCobrarCOP, monto);
    if (!validation.ok) {
      setAbonoError(validation.error ?? 'El monto del abono no es válido.');
      return;
    }

    setSavingAbono(true);
    try {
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
        numeroRecibo: nextReciboPreview,
        serieDispositivo,
        fecha: abonoFecha,
        montoCOP: monto,
        formaPago: abonoFormaPago,
        notas: abonoNotas.trim(),
      };
      await onSaveAbono(nuevo, abonoTarget);
      setAbonoTarget(null);
    } finally {
      setSavingAbono(false);
    }
  };

  const renderSemaforoBadge = (cli: CarteraClienteResumen) => {
    if (cli.saldoPorCobrarCOP === 0 || cli.semaforoAntiguedad === 'pagada') {
      return (
        <span className="rounded-full bg-[#EDF5E6] px-2.5 py-0.5 text-[11px] font-bold text-[#3F6B23] dark:bg-[#233818] dark:text-[#B9E29C]">
          Al día
        </span>
      );
    }
    if (cli.semaforoAntiguedad === 'rojo') {
      return (
        <span className="rounded-full bg-[#FCE8E6] px-2.5 py-0.5 text-[11px] font-extrabold text-[#C8372D] dark:bg-[#49201C] dark:text-[#FFDAD6]">
          Mora · {cli.maxDiasSinPago} d
        </span>
      );
    }
    if (cli.semaforoAntiguedad === 'amarillo') {
      return (
        <span className="rounded-full bg-[#FEF4DA] px-2.5 py-0.5 text-[11px] font-bold text-[#9A6000] dark:bg-[#4A3211] dark:text-[#FCE09A]">
          Por vencer · {cli.maxDiasSinPago} d
        </span>
      );
    }
    return (
      <span className="rounded-full bg-[#EDF5E6] px-2.5 py-0.5 text-[11px] font-bold text-[#3F6B23] dark:bg-[#233818] dark:text-[#B9E29C]">
        En plazo · {cli.maxDiasSinPago} d
      </span>
    );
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
            body="Aquí ves cuánto debe cada cliente, sus fechas límite y antigüedad en semáforo. Toca 'Registrar abono' para generar recibo consecutivo y comprobante PNG; al llegar a $ 0 la factura se cierra automáticamente."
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
                {clientesEnMora.length} cliente(s) con facturas vencidas o más de {diasAlertaCobro} días sin pago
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
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="font-display text-sm font-extrabold text-[#3B2314] dark:text-[#FFF4E2]">
                Registrar abono — {abonoTarget.raw.clienteNombre} (Factura N°{' '}
                <span className="tabular-nums-mono">{abonoTarget.raw.numeroFactura || 'S/N'}</span>)
              </h3>
              <p className="text-xs text-[#6B4A2E] dark:text-[#DFC5A6]">
                Recibo N° <strong className="tabular-nums-mono">{nextReciboPreview}</strong> · Saldo
                pendiente actual:{' '}
                <strong className="tabular-nums-mono">{formatCOP(abonoTarget.saldoPorCobrarCOP)}</strong>
              </p>
            </div>
          </div>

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
            <button type="submit" disabled={savingAbono} className={FARM_UI.btnPrimary}>
              <CheckCircle2 className="h-4 w-4" strokeWidth={2.25} />
              {savingAbono ? 'Guardando...' : 'Guardar abono y recibo PNG'}
            </button>
          </div>
        </form>
      )}

      {/* Reabrir factura */}
      {reabrirTarget && (
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (!motivoReapertura.trim()) {
              setReabrirError('Escribe el motivo para reabrir la factura.');
              return;
            }
            await onReabrirFactura(reabrirTarget.raw.id, motivoReapertura.trim());
            setReabrirTarget(null);
            setMotivoReapertura('');
            setReabrirError(null);
          }}
          className="space-y-3 rounded-[20px] border-2 border-[#F2A81D] bg-[#FEF4DA] p-4 dark:border-[#F7BC46] dark:bg-[#473317]"
        >
          <p className="text-sm font-extrabold text-[#3B2314] dark:text-[#FFF4E2]">
            Reabrir factura N° {reabrirTarget.raw.numeroFactura || 'S/N'} ({reabrirTarget.raw.clienteNombre})
          </p>
          <p className="text-xs text-[#6B4A2E] dark:text-[#DFC5A6]">
            Al reabrirla podrás quitar un abono errado o corregir su estado. Escribe el motivo:
          </p>
          {reabrirError && <p className="text-xs font-bold text-[#C8372D]">{reabrirError}</p>}
          <input
            type="text"
            value={motivoReapertura}
            onChange={(e) => {
              setMotivoReapertura(e.target.value);
              setReabrirError(null);
            }}
            placeholder="Ej. Abono aplicado a factura equivocada"
            className={FARM_UI.input}
          />
          <div className="flex flex-wrap gap-2">
            <button type="submit" className={`${FARM_UI.btnYolk} !min-h-[44px] !px-4 text-xs`}>
              Confirmar reapertura
            </button>
            <button
              type="button"
              onClick={() => setReabrirTarget(null)}
              className={`${FARM_UI.btnSecondary} !min-h-[44px] !px-4 text-xs`}
            >
              Cancelar
            </button>
          </div>
        </form>
      )}

      {/* Filtro */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex rounded-full border border-[#DCC3A1] bg-[#FFFDF7] p-1 dark:border-[#5C402D] dark:bg-[#33231A]">
          <button
            type="button"
            onClick={() => setSoloPendientes(true)}
            className={`min-h-[42px] rounded-full px-3.5 text-xs font-bold ${
              soloPendientes ? 'bg-[#C8372D] text-white' : 'text-[#6B4A2E] dark:text-[#DFC5A6]'
            }`}
          >
            Con saldo ({cartera.filter((c) => c.saldoPorCobrarCOP > 0).length})
          </button>
          <button
            type="button"
            onClick={() => setSoloPendientes(false)}
            className={`min-h-[42px] rounded-full px-3.5 text-xs font-bold ${
              !soloPendientes ? 'bg-[#C8372D] text-white' : 'text-[#6B4A2E] dark:text-[#DFC5A6]'
            }`}
          >
            Todos los clientes ({cartera.length})
          </button>
        </div>

        {facturasCerradas.length > 0 && (
          <button
            type="button"
            onClick={() => setShowCerradas((v) => !v)}
            className={`${FARM_UI.btnSecondary} !min-h-[42px] !px-4 text-xs`}
          >
            <Lock className="h-3.5 w-3.5" strokeWidth={2.25} />
            {showCerradas
              ? 'Ocultar pagadas y cerradas'
              : `Pagadas y cerradas (${facturasCerradas.length})`}
          </button>
        )}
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
                      {renderSemaforoBadge(cli)}
                    </div>
                    <p className="mt-0.5 text-xs text-[#6B4A2E] dark:text-[#DFC5A6]">
                      {cli.telefono && (
                        <span className="mr-2 inline-flex items-center gap-1">
                          <Phone className="h-3 w-3" strokeWidth={2.25} />
                          {cli.telefono}
                        </span>
                      )}
                      {cli.desdeFecha
                        ? `Debe desde ${formatDateCO(cli.desdeFecha)} (${cli.ventasPendientes.length} fact.)`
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
                  <div className="space-y-3 border-t border-[#E8D6BC] px-4 py-3 dark:border-[#5C402D]">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-xs text-[#6B4A2E] dark:text-[#DFC5A6]">
                        Vendido: <strong className="tabular-nums-mono">{formatCOP(cli.totalCompradoCOP)}</strong> ·
                        Pagado: <strong className="tabular-nums-mono text-[#3F6B23] dark:text-[#82B95C]">{formatCOP(cli.totalPagadoCOP)}</strong>
                      </p>
                      <button
                        type="button"
                        onClick={() => onShareEstadoCuenta(cli)}
                        className={`${FARM_UI.btnSecondary} !min-h-[42px] !px-4 text-xs`}
                      >
                        <Share2 className="h-4 w-4 text-[#C8372D] dark:text-[#F7BC46]" strokeWidth={2.25} />
                        Compartir estado de cuenta (PNG)
                      </button>
                    </div>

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
                                  {vp.raw.numeroPendiente || isPendienteNumero(vp.raw.numeroFactura) ? (
                                    <span className="rounded-full bg-[#FEF4DA] px-2 py-0.5 text-[10px] font-extrabold text-[#6B4200] dark:bg-[#473317] dark:text-[#FCE09A]">
                                      Pendiente de número
                                    </span>
                                  ) : (
                                    <>
                                      Factura N°{' '}
                                      <span className="tabular-nums-mono">{vp.raw.numeroFactura || 'S/N'}</span>
                                    </>
                                  )}{' '}
                                  ·{' '}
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
                                  {vp.fechaLimitePago && (
                                    <span
                                      className={`ml-1.5 font-bold ${
                                        vp.vencidaPorFechaLimite
                                          ? 'text-[#C8372D] dark:text-[#FF8A80]'
                                          : ''
                                      }`}
                                    >
                                      · Límite {formatDateCO(vp.fechaLimitePago)}
                                      {vp.vencidaPorFechaLimite ? ' (VENCIDA)' : ''}
                                    </span>
                                  )}
                                </p>
                              </div>
                              <div className="flex flex-wrap items-center gap-2">
                                <button
                                  type="button"
                                  onClick={() => onOpenFactura(vp.raw.id)}
                                  className={`${FARM_UI.btnSecondary} !min-h-[42px] !px-3.5 text-xs`}
                                >
                                  <FileText className="h-3.5 w-3.5" strokeWidth={2.25} />
                                  Ver factura
                                </button>
                                {!vp.raw.valorPendiente && (
                                  <button
                                    type="button"
                                    onClick={() => openAbonoForm(vp)}
                                    className={`${FARM_UI.btnYolk} !min-h-[42px] !px-4 text-xs`}
                                  >
                                    <Banknote className="h-4 w-4" strokeWidth={2.25} />
                                    Registrar abono
                                  </button>
                                )}
                              </div>
                            </div>

                            {vp.abonos.length > 0 && (
                              <div className="mt-2 space-y-1.5 border-t border-[#E8D6BC] pt-2 dark:border-[#5C402D]">
                                <p className="text-[11px] font-bold text-[#6B4A2E] dark:text-[#DFC5A6]">
                                  Abonos registrados:
                                </p>
                                {vp.abonos.map((ab) => {
                                  const abPendiente = Boolean(
                                    ab.numeroPendiente || isPendienteNumero(ab.numeroRecibo)
                                  );
                                  return (
                                    <div
                                      key={ab.id}
                                      className="flex flex-wrap items-center justify-between gap-2 text-[11px]"
                                    >
                                      <span>
                                        {abPendiente ? (
                                          <span className="mr-1.5 rounded-full bg-[#FEF4DA] px-2 py-0.5 text-[10px] font-extrabold text-[#6B4200] dark:bg-[#473317] dark:text-[#FCE09A]">
                                            Pendiente de número
                                          </span>
                                        ) : ab.numeroRecibo ? (
                                          `Recibo N° ${ab.numeroRecibo} · `
                                        ) : (
                                          ''
                                        )}
                                        {formatDateCO(ab.fecha)} · {ab.formaPago} ·{' '}
                                        <strong className="tabular-nums-mono">
                                          {formatCOP(ab.montoCOP)}
                                        </strong>
                                        {ab.notas ? ` (${ab.notas})` : ''}
                                      </span>
                                      <div className="flex items-center gap-1">
                                        <button
                                          type="button"
                                          disabled={abPendiente}
                                          title={
                                            abPendiente
                                              ? 'Disponible al asignar número de recibo'
                                              : 'Compartir recibo PNG'
                                          }
                                          onClick={() => onShareAbonoPng(vp, ab)}
                                          className="inline-flex min-h-[34px] items-center gap-1 rounded-full border border-[#DCC3A1] bg-[#FFFDF7] px-2.5 text-[11px] font-bold text-[#3B2314] disabled:cursor-not-allowed disabled:opacity-45 dark:border-[#5C402D] dark:bg-[#33231A] dark:text-[#FFF4E2]"
                                        >
                                          <Share2 className="h-3 w-3" strokeWidth={2.25} />
                                          Recibo PNG
                                        </button>
                                        {isAdmin && !vp.bloqueadaEdicion && (
                                          <button
                                            type="button"
                                            onClick={() => setDeleteAbonoId(ab.id)}
                                            className="flex min-h-[34px] min-w-[34px] items-center justify-center rounded-full text-[#C8372D] hover:bg-[#FCE8E6] dark:text-[#E66358]"
                                            aria-label="Eliminar abono"
                                          >
                                            <Trash2 className="h-3.5 w-3.5" strokeWidth={2.25} />
                                          </button>
                                        )}
                                      </div>
                                    </div>
                                  );
                                })}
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

      {/* Facturas pagadas y cerradas */}
      {showCerradas && facturasCerradas.length > 0 && (
        <div className={FARM_UI.card}>
          <div className="border-b border-[#DCC3A1] px-4 py-3 dark:border-[#5C402D]">
            <h3 className="font-display text-sm font-extrabold text-[#3B2314] dark:text-[#FFF4E2]">
              Facturas pagadas y cerradas ({facturasCerradas.length})
            </h3>
            <p className="text-[11px] text-[#6B4A2E] dark:text-[#DFC5A6]">
              Cerradas automáticamente al llegar su saldo a $ 0. Solo el Administrador puede reabrirlas con motivo.
            </p>
          </div>
          <div className="divide-y divide-[#E8D6BC] dark:divide-[#5C402D]">
            {facturasCerradas.slice(0, 25).map((vc) => (
              <div
                key={vc.raw.id}
                className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-xs"
              >
                <div>
                  <p className="font-bold text-[#3B2314] dark:text-[#FFF4E2]">
                    Factura N° <span className="tabular-nums-mono">{vc.raw.numeroFactura || 'S/N'}</span> ·{' '}
                    {vc.raw.clienteNombre}
                  </p>
                  <p className="text-[#6B4A2E] dark:text-[#DFC5A6]">
                    Venta: {formatDateCO(vc.raw.fecha)}
                    {vc.fechaCancelacion ? ` · Cancelada: ${formatDateCO(vc.fechaCancelacion)}` : ''} ·{' '}
                    <strong className="tabular-nums-mono">{formatCOP(vc.raw.totalCobrarCOP)}</strong>
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => onOpenFactura(vc.raw.id)}
                    className={`${FARM_UI.btnSecondary} !min-h-[40px] !px-3.5 text-xs`}
                  >
                    <FileText className="h-3.5 w-3.5" strokeWidth={2.25} />
                    Ver
                  </button>
                  {vc.bloqueadaEdicion && (
                    <button
                      type="button"
                      onClick={() => {
                        setReabrirTarget(vc);
                        setMotivoReapertura('');
                        setReabrirError(null);
                      }}
                      className="inline-flex min-h-[40px] items-center gap-1 rounded-full border border-[#5B8C3A]/50 px-3 text-xs font-bold text-[#3F6B23] hover:bg-[#EDF5E6] dark:text-[#82B95C] dark:hover:bg-[#233818]"
                    >
                      <LockOpen className="h-3.5 w-3.5" strokeWidth={2.25} />
                      Reabrir
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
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
