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
  HistorialCambio,
  UserProfile,
  VentaHuevo,
} from '../../types/farm';
import {
  CarteraClienteResumen,
  VentaHuevoCalculada,
  computeCarteraPorCliente,
  computeVentasEstado,
  formatRegistroAutoria,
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
  historialPorRegistro?: Record<string, HistorialCambio[]>;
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
  historialPorRegistro,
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
        <span className="rounded-[10px] bg-[#EAF5EB] px-2.5 py-0.5 text-[13px] font-bold text-[#1F4A2A] dark:bg-[#1B341E] dark:text-[#7CD481]">
          Al día
        </span>
      );
    }
    if (cli.semaforoAntiguedad === 'rojo') {
      return (
        <span className="rounded-[10px] bg-[#FDECEB] px-2.5 py-0.5 text-[13px] font-extrabold text-[#B3261E] dark:bg-[#4A1D19] dark:text-[#FFDAD6]">
          Mora · {cli.maxDiasSinPago} d
        </span>
      );
    }
    if (cli.semaforoAntiguedad === 'amarillo') {
      return (
        <span className="rounded-[10px] bg-[#FFF1D6] px-2.5 py-0.5 text-[13px] font-bold text-[#8A5300] dark:bg-[#3D290D] dark:text-[#FFD27D]">
          Por vencer · {cli.maxDiasSinPago} d
        </span>
      );
    }
    return (
      <span className="rounded-[10px] bg-[#EAF5EB] px-2.5 py-0.5 text-[13px] font-bold text-[#1F4A2A] dark:bg-[#1B341E] dark:text-[#7CD481]">
        En plazo · {cli.maxDiasSinPago} d
      </span>
    );
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-lg font-extrabold text-[#2B1D10] dark:text-[#FFF8EC]">
            Cobros y cartera por cliente
          </h2>
          <p className="text-[13px] text-[#5E4630] dark:text-[#DFCEB4]">
            Total por cobrar:{' '}
            <strong className="text-[#8A5300] tabular-nums dark:text-[#FFD27D]">
              {formatCOP(totalPorCobrar)}
            </strong>{' '}
            · Alerta desde {diasAlertaCobro} días sin pago
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex min-h-[44px] items-center gap-1.5 rounded-[14px] border border-[#E8D9B8] bg-[#FFFFFF] px-3 py-1 text-[13px] dark:border-[#4A3625] dark:bg-[#261B12]">
            <label htmlFor="dias-alerta" className="font-semibold text-[#5E4630] dark:text-[#DFCEB4]">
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
              className="min-h-[44px] w-14 rounded-[10px] border border-[#E8D9B8] bg-[#FFFFFF] px-2 py-1 text-center font-bold text-[#2B1D10] tabular-nums dark:border-[#4A3625] dark:bg-[#1A120B] dark:text-[#FFF8EC]"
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
        <div className={`${FARM_UI.alertDanger} p-4 text-[13px]`}>
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-[#B3261E] dark:text-[#F27C74]" strokeWidth={2} />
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
          className="rounded-[16px] border-2 border-[#1F4A2A] bg-[#FFFFFF] p-4 shadow-[0_2px_10px_rgba(43,29,16,0.05)] dark:border-[#7CD481] dark:bg-[#261B12]"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="font-display text-sm font-extrabold text-[#2B1D10] dark:text-[#FFF8EC]">
                Registrar abono — {abonoTarget.raw.clienteNombre} (Factura N°{' '}
                <span className="tabular-nums">{abonoTarget.raw.numeroFactura || 'S/N'}</span>)
              </h3>
              <p className="text-[13px] text-[#5E4630] dark:text-[#DFCEB4]">
                Recibo N° <strong className="tabular-nums">{nextReciboPreview}</strong> · Saldo
                pendiente actual:{' '}
                <strong className="tabular-nums">{formatCOP(abonoTarget.saldoPorCobrarCOP)}</strong>
              </p>
            </div>
          </div>

          {abonoError && (
            <div className={`mt-2 ${FARM_UI.alertDanger} p-2.5 text-[13px] font-bold`}>
              {abonoError}
            </div>
          )}

          <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-4">
            <div>
              <label className="block text-[13px] font-semibold text-[#5E4630] dark:text-[#DFCEB4]">
                Fecha abono
              </label>
              <input
                type="date"
                max={todayISO()}
                value={abonoFecha}
                onChange={(e) => setAbonoFecha(e.target.value)}
                required
                className={`${FARM_UI.input} mt-1 tabular-nums`}
              />
            </div>

            <div>
              <label className="block text-[13px] font-semibold text-[#5E4630] dark:text-[#DFCEB4]">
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
                className={`${FARM_UI.input} mt-1 font-extrabold tabular-nums`}
              />
            </div>

            <div>
              <label className="block text-[13px] font-semibold text-[#5E4630] dark:text-[#DFCEB4]">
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
              <label className="block text-[13px] font-semibold text-[#5E4630] dark:text-[#DFCEB4]">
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
              <CheckCircle2 className="h-4 w-4" strokeWidth={2} />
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
          className="space-y-3 rounded-[16px] border-2 border-[#F2A81D] bg-[#FFF1D6] p-4 dark:border-[#F5B536] dark:bg-[#3D290D]"
        >
          <p className="text-sm font-extrabold text-[#2B1D10] dark:text-[#FFF8EC]">
            Reabrir factura N° {reabrirTarget.raw.numeroFactura || 'S/N'} ({reabrirTarget.raw.clienteNombre})
          </p>
          <p className="text-[13px] text-[#5E4630] dark:text-[#DFCEB4]">
            Al reabrirla podrás quitar un abono errado o corregir su estado. Escribe el motivo:
          </p>
          {reabrirError && <p className="text-[13px] font-bold text-[#B3261E] dark:text-[#FFDAD6]">{reabrirError}</p>}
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
            <button type="submit" className={`${FARM_UI.btnPrimary} !min-h-[48px] !px-4 text-[14px]`}>
              Confirmar reapertura
            </button>
            <button
              type="button"
              onClick={() => setReabrirTarget(null)}
              className={`${FARM_UI.btnSecondary} !min-h-[48px] !px-4 text-[13px]`}
            >
              Cancelar
            </button>
          </div>
        </form>
      )}

      {/* Filtro */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex rounded-[14px] border border-[#E8D9B8] bg-[#FFFFFF] p-1 dark:border-[#4A3625] dark:bg-[#261B12]">
          <button
            type="button"
            onClick={() => setSoloPendientes(true)}
            className={`min-h-[44px] rounded-[10px] px-3.5 text-[13px] font-bold ${
              soloPendientes ? 'bg-[#1F4A2A] text-white dark:bg-[#2B6A3B]' : 'text-[#5E4630] dark:text-[#DFCEB4]'
            }`}
          >
            Con saldo ({cartera.filter((c) => c.saldoPorCobrarCOP > 0).length})
          </button>
          <button
            type="button"
            onClick={() => setSoloPendientes(false)}
            className={`min-h-[44px] rounded-[10px] px-3.5 text-[13px] font-bold ${
              !soloPendientes ? 'bg-[#1F4A2A] text-white dark:bg-[#2B6A3B]' : 'text-[#5E4630] dark:text-[#DFCEB4]'
            }`}
          >
            Todos los clientes ({cartera.length})
          </button>
        </div>

        {facturasCerradas.length > 0 && (
          <button
            type="button"
            onClick={() => setShowCerradas((v) => !v)}
            className={`${FARM_UI.btnSecondary} !min-h-[44px] !px-4 text-[13px]`}
          >
            <Lock className="h-4 w-4" strokeWidth={2} />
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
          <p className="font-display mt-3 text-base font-extrabold text-[#2B1D10] dark:text-[#FFF8EC]">
            {soloPendientes ? '¡Todo al día!' : 'Sin clientes con ventas aún'}
          </p>
          <p className="mt-1 text-sm text-[#5E4630] dark:text-[#DFCEB4]">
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
                className={`rounded-[16px] border bg-[#FFFFFF] dark:bg-[#261B12] ${
                  cli.alertaMora
                    ? 'border-[#B3261E] dark:border-[#F27C74]'
                    : 'border-[#E8D9B8] dark:border-[#4A3625]'
                }`}
              >
                <button
                  type="button"
                  onClick={() => setExpandedClientId(expanded ? null : cli.clienteId)}
                  className="flex w-full flex-wrap items-center justify-between gap-3 p-4 text-left"
                >
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-base font-extrabold text-[#2B1D10] dark:text-[#FFF8EC]">
                        {cli.clienteNombre}
                      </span>
                      {renderSemaforoBadge(cli)}
                    </div>
                    <p className="mt-0.5 text-[13px] text-[#5E4630] dark:text-[#DFCEB4]">
                      {cli.telefono && (
                        <span className="mr-2 inline-flex items-center gap-1">
                          <Phone className="h-3.5 w-3.5" strokeWidth={2} />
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
                      <p className="text-[13px] font-semibold text-[#5E4630] dark:text-[#DFCEB4]">
                        Por cobrar
                      </p>
                      <p
                        className={`text-lg font-extrabold tabular-nums ${
                          cli.saldoPorCobrarCOP > 0
                            ? 'text-[#8A5300] dark:text-[#FFD27D]'
                            : 'text-[#2E7D32] dark:text-[#7CD481]'
                        }`}
                      >
                        {formatCOP(cli.saldoPorCobrarCOP)}
                      </p>
                    </div>
                    {expanded ? (
                      <ChevronUp className="h-5 w-5 text-[#5E4630] dark:text-[#DFCEB4]" strokeWidth={2} />
                    ) : (
                      <ChevronDown className="h-5 w-5 text-[#5E4630] dark:text-[#DFCEB4]" strokeWidth={2} />
                    )}
                  </div>
                </button>

                {expanded && (
                  <div className="space-y-3 border-t border-[#E8D9B8] px-4 py-3 dark:border-[#4A3625]">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-[13px] text-[#5E4630] dark:text-[#DFCEB4]">
                        Vendido: <strong className="tabular-nums">{formatCOP(cli.totalCompradoCOP)}</strong> ·
                        Pagado: <strong className="tabular-nums text-[#2E7D32] dark:text-[#7CD481]">{formatCOP(cli.totalPagadoCOP)}</strong>
                      </p>
                      <button
                        type="button"
                        onClick={() => onShareEstadoCuenta(cli)}
                        className={`${FARM_UI.btnSecondary} !min-h-[44px] !px-4 text-[13px]`}
                      >
                        <Share2 className="h-4 w-4 text-[#1F4A2A] dark:text-[#7CD481]" strokeWidth={2} />
                        Compartir estado de cuenta (PNG)
                      </button>
                    </div>

                    {cli.ventasPendientes.length === 0 ? (
                      <p className="text-[13px] text-[#5E4630] dark:text-[#DFCEB4]">
                        Este cliente no tiene facturas pendientes. Pagado total:{' '}
                        {formatCOP(cli.totalPagadoCOP)}.
                      </p>
                    ) : (
                      <div className="space-y-2.5">
                        {cli.ventasPendientes.map((vp) => (
                          <div
                            key={vp.raw.id}
                            className="rounded-2xl border border-[#E8D9B8] bg-[#FFFDF7] p-3 dark:border-[#4A3625] dark:bg-[#1A120B]"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="text-[13px]">
                                <p className="font-bold text-[#2B1D10] dark:text-[#FFF8EC]">
                                  {formatDateCO(vp.raw.fecha)} ·{' '}
                                  {vp.raw.numeroPendiente || isPendienteNumero(vp.raw.numeroFactura) ? (
                                    <span className="rounded-full bg-[#FFF1D6] px-2.5 py-0.5 text-[13px] font-extrabold text-[#8A5300] dark:bg-[#3D290D] dark:text-[#FFD27D]">
                                      Pendiente de número
                                    </span>
                                  ) : (
                                    <>
                                      Factura N°{' '}
                                      <span className="tabular-nums">{vp.raw.numeroFactura || 'S/N'}</span>
                                    </>
                                  )}{' '}
                                  ·{' '}
                                  <span className="tabular-nums">
                                    Total {formatCOP(vp.raw.totalCobrarCOP)}
                                  </span>
                                </p>
                                <p className="text-[#5E4630] dark:text-[#DFCEB4]">
                                  Pagado: {formatCOP(vp.totalPagadoCOP)} · Saldo:{' '}
                                  <strong className="text-[#8A5300] tabular-nums dark:text-[#FFD27D]">
                                    {formatCOP(vp.saldoPorCobrarCOP)}
                                  </strong>{' '}
                                  · {vp.diasSinPago} días sin pago
                                  {vp.fechaLimitePago && (
                                    <span
                                      className={`ml-1.5 font-bold ${
                                        vp.vencidaPorFechaLimite
                                          ? 'text-[#B3261E] dark:text-[#F27C74]'
                                          : ''
                                      }`}
                                    >
                                      · Límite {formatDateCO(vp.fechaLimitePago)}
                                      {vp.vencidaPorFechaLimite ? ' (VENCIDA)' : ''}
                                    </span>
                                  )}
                                </p>
                                {formatRegistroAutoria(vp.raw, historialPorRegistro?.[vp.raw.id]) && (
                                  <p className="mt-0.5 text-[12px] text-[#5E4630] dark:text-[#DFCEB4]">
                                    {formatRegistroAutoria(vp.raw, historialPorRegistro?.[vp.raw.id])}
                                  </p>
                                )}
                              </div>
                              <div className="flex flex-wrap items-center gap-2">
                                <button
                                  type="button"
                                  onClick={() => onOpenFactura(vp.raw.id)}
                                  className={`${FARM_UI.btnSecondary} !min-h-[44px] !px-3.5 text-[13px]`}
                                >
                                  <FileText className="h-4 w-4" strokeWidth={2} />
                                  Ver factura
                                </button>
                                {!vp.raw.valorPendiente && (
                                  <button
                                    type="button"
                                    onClick={() => openAbonoForm(vp)}
                                    className={`${FARM_UI.btnMoney} !min-h-[48px] !px-4 text-[15px]`}
                                  >
                                    <Banknote className="h-5 w-5 shrink-0" strokeWidth={2} />
                                    Registrar abono
                                  </button>
                                )}
                              </div>
                            </div>

                            {vp.abonos.length > 0 && (
                              <div className="mt-2 space-y-1.5 border-t border-[#E8D9B8] pt-2 dark:border-[#4A3625]">
                                <p className="text-[13px] font-bold text-[#5E4630] dark:text-[#DFCEB4]">
                                  Abonos registrados:
                                </p>
                                {vp.abonos.map((ab) => {
                                  const abPendiente = Boolean(
                                    ab.numeroPendiente || isPendienteNumero(ab.numeroRecibo)
                                  );
                                  return (
                                    <div
                                      key={ab.id}
                                      className="flex flex-wrap items-center justify-between gap-2 text-[13px]"
                                    >
                                      <span>
                                        {abPendiente ? (
                                          <span className="mr-1.5 rounded-full bg-[#FFF1D6] px-2.5 py-0.5 text-[13px] font-extrabold text-[#8A5300] dark:bg-[#3D290D] dark:text-[#FFD27D]">
                                            Pendiente de número
                                          </span>
                                        ) : ab.numeroRecibo ? (
                                          `Recibo N° ${ab.numeroRecibo} · `
                                        ) : (
                                          ''
                                        )}
                                        {formatDateCO(ab.fecha)} · {ab.formaPago} ·{' '}
                                        <strong className="tabular-nums">
                                          {formatCOP(ab.montoCOP)}
                                        </strong>
                                        {ab.notas ? ` (${ab.notas})` : ''}
                                        {formatRegistroAutoria(ab, historialPorRegistro?.[ab.id]) && (
                                          <span className="block text-[12px] text-[#5E4630] dark:text-[#DFCEB4]">
                                            {formatRegistroAutoria(ab, historialPorRegistro?.[ab.id])}
                                          </span>
                                        )}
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
                                          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-[12px] border border-[#E8D9B8] bg-[#FFFFFF] px-3 text-[13px] font-bold text-[#2B1D10] disabled:cursor-not-allowed disabled:opacity-45 dark:border-[#4A3625] dark:bg-[#261B12] dark:text-[#FFF8EC]"
                                        >
                                          <Share2 className="h-3.5 w-3.5" strokeWidth={2} />
                                          Recibo PNG
                                        </button>
                                        {isAdmin && !vp.bloqueadaEdicion && (
                                          <button
                                            type="button"
                                            onClick={() => setDeleteAbonoId(ab.id)}
                                            className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-[12px] text-[#B3261E] hover:bg-[#FDECEB] dark:text-[#F27C74] dark:hover:bg-[#4A1D19]"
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
          <div className="border-b border-[#E8D9B8] px-4 py-3 dark:border-[#4A3625]">
            <h3 className="font-display text-sm font-extrabold text-[#2B1D10] dark:text-[#FFF8EC]">
              Facturas pagadas y cerradas ({facturasCerradas.length})
            </h3>
            <p className="text-[13px] text-[#5E4630] dark:text-[#DFCEB4]">
              Cerradas automáticamente al llegar su saldo a $ 0. Solo el Administrador puede reabrirlas con motivo.
            </p>
          </div>
          <div className="divide-y divide-[#E8D9B8] dark:divide-[#4A3625]">
            {facturasCerradas.slice(0, 25).map((vc) => (
              <div
                key={vc.raw.id}
                className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-[13px]"
              >
                <div>
                  <p className="font-bold text-[#2B1D10] dark:text-[#FFF8EC]">
                    Factura N° <span className="tabular-nums">{vc.raw.numeroFactura || 'S/N'}</span> ·{' '}
                    {vc.raw.clienteNombre}
                  </p>
                  <p className="text-[#5E4630] dark:text-[#DFCEB4]">
                    Venta: {formatDateCO(vc.raw.fecha)}
                    {vc.fechaCancelacion ? ` · Cancelada: ${formatDateCO(vc.fechaCancelacion)}` : ''} ·{' '}
                    <strong className="tabular-nums">{formatCOP(vc.raw.totalCobrarCOP)}</strong>
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => onOpenFactura(vc.raw.id)}
                    className={`${FARM_UI.btnSecondary} !min-h-[44px] !px-3.5 text-[13px]`}
                  >
                    <FileText className="h-4 w-4" strokeWidth={2} />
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
                      className="inline-flex min-h-[44px] items-center gap-1.5 rounded-[12px] border border-[#1F4A2A]/40 px-3.5 text-[13px] font-bold text-[#1F4A2A] hover:bg-[#EAF5EB] dark:border-[#7CD481]/40 dark:text-[#7CD481] dark:hover:bg-[#1B341E]"
                    >
                      <LockOpen className="h-4 w-4" strokeWidth={2} />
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
