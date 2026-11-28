import React, { useMemo, useState } from 'react';
import { AlertTriangle, CheckCircle2, X } from 'lucide-react';
import { FARM_UI } from '../../theme/farmTheme';
import {
  Lote,
  MotivoOtraSalida,
  OtraSalidaHuevo,
  TipoSalidaHuevo,
  UnidadVentaHuevo,
  UserProfile,
} from '../../types/farm';
import {
  CALIDADES_VENTA_HUEVO,
  SaldoHuevoCalidad,
  convertirUnidadAHuevos,
  getCalidadLabel,
} from '../../utils/calculations';
import { formatInteger, formatPanalesYHuevos, todayISO } from '../../utils/formatters';
import { generateUUID, nextHlc } from '../../utils/hlc';
import { QualityEggChip } from '../ui/FarmIllustrations';

interface OtraSalidaModalProps {
  open: boolean;
  lote?: Lote | null;
  granjaId: string;
  dispositivoId: string;
  activeUser: UserProfile;
  saldoPorCalidad: SaldoHuevoCalidad[];
  huevosPorPanal?: number;
  onClose: () => void;
  onSaveOtraSalida: (rec: OtraSalidaHuevo) => Promise<void>;
}

const MOTIVOS: { id: MotivoOtraSalida; label: string }[] = [
  { id: 'consumo_propio', label: 'Consumo propio' },
  { id: 'regalo', label: 'Regalo / Cortesía' },
  { id: 'dano', label: 'Daño / Pérdida' },
  { id: 'otro', label: 'Otro motivo' },
];

export const OtraSalidaModal: React.FC<OtraSalidaModalProps> = ({
  open,
  granjaId,
  dispositivoId,
  activeUser,
  saldoPorCalidad,
  huevosPorPanal = 30,
  onClose,
  onSaveOtraSalida,
}) => {
  const isAdmin = activeUser.rol === 'Administrador';
  const hoy = todayISO();

  const saldoMap = useMemo(() => {
    const map = new Map<TipoSalidaHuevo, number>();
    for (const s of saldoPorCalidad) map.set(s.calidad, s.saldo);
    return map;
  }, [saldoPorCalidad]);

  const defaultQuality =
    saldoPorCalidad.find((s) => s.saldo > 0)?.calidad ?? 'roto';

  const [fecha, setFecha] = useState(hoy);
  const [calidad, setCalidad] = useState<TipoSalidaHuevo>(defaultQuality);
  const [cantidad, setCantidad] = useState('');
  const [unidad, setUnidad] = useState<UnidadVentaHuevo>('huevos');
  const [motivo, setMotivo] = useState<MotivoOtraSalida>('consumo_propio');
  const [notas, setNotas] = useState('');
  const [confirmOverride, setConfirmOverride] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  if (!open) return null;

  const qtyNum = Math.max(0, Number(cantidad) || 0);
  const huevosConv = convertirUnidadAHuevos(qtyNum, unidad, huevosPorPanal);
  const saldoDisp = saldoMap.get(calidad) ?? 0;
  const superaSaldo = huevosConv > saldoDisp;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    if (fecha > hoy) {
      setErrorMsg('La fecha no puede ser futura.');
      return;
    }
    if (huevosConv <= 0) {
      setErrorMsg('Escribe una cantidad mayor a 0.');
      return;
    }
    if (superaSaldo) {
      const detalle = `${getCalidadLabel(calidad)}: salen ${formatPanalesYHuevos(huevosConv, huevosPorPanal)}, en bodega hay ${formatPanalesYHuevos(saldoDisp, huevosPorPanal)}`;
      if (!isAdmin) {
        setErrorMsg(
          `Saldo insuficiente en bodega (${detalle}). Solo un Administrador puede autorizarla.`
        );
        return;
      }
      if (!confirmOverride) {
        setErrorMsg(
          `Saldo insuficiente en bodega (${detalle}). Marca la confirmación de Administrador para guardar.`
        );
        return;
      }
    }

    const rec: OtraSalidaHuevo = {
      id: generateUUID(),
      granjaId,
      dispositivoId,
      creadoEn: new Date().toISOString(),
      actualizadoEn: nextHlc(dispositivoId),
      eliminadoEn: null,
      autor: `${activeUser.nombre} (${activeUser.rol})`,
      loteId: 'GRANJA',
      fecha,
      calidad,
      cantidad: qtyNum,
      unidad,
      cantidadHuevos: huevosConv,
      motivo,
      notas: notas.trim(),
    };
    await onSaveOtraSalida(rec);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/55 p-0 sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
    >
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-lg rounded-t-[24px] border border-[#DCC3A1] bg-[#FFFDF7] shadow-2xl dark:border-[#5C402D] dark:bg-[#33231A] sm:rounded-[20px]"
      >
        <div className="flex items-center justify-between border-b border-[#DCC3A1] px-5 py-4 dark:border-[#5C402D]">
          <div>
            <h2 className="font-display text-lg font-extrabold text-[#3B2314] dark:text-[#FFF4E2]">
              Otra salida de huevo (sin venta)
            </h2>
            <p className="text-xs text-[#6B4A2E] dark:text-[#DFC5A6]">
              Bodega única de granja · Regalo, consumo propio o daño
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full text-[#6B4A2E] hover:bg-[#F7EBD5] dark:text-[#DFC5A6]"
            aria-label="Cerrar"
          >
            <X className="h-5 w-5" strokeWidth={2.25} />
          </button>
        </div>

        <div className="space-y-3.5 p-5">
          {errorMsg && (
            <div className="rounded-2xl border border-[#C8372D] bg-[#FDECEA] p-3 text-sm font-bold text-[#6A1B16] dark:border-[#E66358] dark:bg-[#49201C] dark:text-[#FFDAD6]">
              {errorMsg}
            </div>
          )}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold text-[#6B4A2E] dark:text-[#DFC5A6]">
                Fecha
              </label>
              <input
                type="date"
                max={hoy}
                value={fecha}
                onChange={(e) => setFecha(e.target.value)}
                required
                className={`${FARM_UI.input} mt-1 tabular-nums-mono`}
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#6B4A2E] dark:text-[#DFC5A6]">
                Motivo
              </label>
              <select
                value={motivo}
                onChange={(e) => setMotivo(e.target.value as MotivoOtraSalida)}
                className={`${FARM_UI.input} mt-1`}
              >
                {MOTIVOS.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <div className="mb-1 flex items-center justify-between gap-2">
              <label className="block text-xs font-semibold text-[#6B4A2E] dark:text-[#DFC5A6]">
                Calidad de huevo (saldo disponible)
              </label>
              <QualityEggChip calidad={calidad} compact />
            </div>
            <select
              value={calidad}
              onChange={(e) => {
                setCalidad(e.target.value as TipoSalidaHuevo);
                setConfirmOverride(false);
              }}
              className={FARM_UI.input}
            >
              {CALIDADES_VENTA_HUEVO.map((c) => (
                <option key={c.key} value={c.key}>
                  {c.label} — En bodega: {formatPanalesYHuevos(saldoMap.get(c.key) ?? 0, huevosPorPanal)}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[#6B4A2E] dark:text-[#DFC5A6]">
                Cantidad
              </label>
              <input
                type="number"
                inputMode="decimal"
                min={0}
                step="any"
                value={cantidad}
                onChange={(e) => {
                  setCantidad(e.target.value);
                  setConfirmOverride(false);
                }}
                placeholder="0"
                required
                className={`${FARM_UI.input} mt-1 font-extrabold tabular-nums-mono`}
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#6B4A2E] dark:text-[#DFC5A6]">
                Unidad ({formatInteger(huevosConv)} huevos)
              </label>
              <select
                value={unidad}
                onChange={(e) => setUnidad(e.target.value as UnidadVentaHuevo)}
                className={`${FARM_UI.input} mt-1`}
              >
                <option value="huevos">Huevos</option>
                <option value="bandejas_30">Panales ({huevosPorPanal})</option>
                <option value="docenas">Docenas</option>
              </select>
            </div>
          </div>

          {superaSaldo && (
            <div className="rounded-2xl border border-[#F2A81D] bg-[#FEF4DA] p-3 text-xs text-[#3B2314] dark:border-[#F7BC46] dark:bg-[#473317] dark:text-[#FFF4E2]">
              <p className="flex items-center gap-1.5 font-bold">
                <AlertTriangle className="h-4 w-4 shrink-0 text-[#B87B0C] dark:text-[#F7BC46]" strokeWidth={2.25} />
                {getCalidadLabel(calidad)}: salen {formatPanalesYHuevos(huevosConv, huevosPorPanal)}, en bodega hay{' '}
                {formatPanalesYHuevos(saldoDisp, huevosPorPanal)}.
              </p>
              {isAdmin && (
                <label className="mt-2 flex cursor-pointer items-center gap-2 font-semibold">
                  <input
                    type="checkbox"
                    checked={confirmOverride}
                    onChange={(e) => setConfirmOverride(e.target.checked)}
                    className="h-4 w-4 accent-[#C8372D]"
                  />
                  Confirmo descontar aunque el saldo quede negativo
                </label>
              )}
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-[#6B4A2E] dark:text-[#DFC5A6]">
              Detalle / Observación
            </label>
            <input
              type="text"
              value={notas}
              onChange={(e) => setNotas(e.target.value)}
              placeholder="Ej. Consumo personal del equipo / huevo partido"
              className={`${FARM_UI.input} mt-1`}
            />
          </div>
        </div>

        <div className="flex justify-end gap-2.5 border-t border-[#DCC3A1] px-5 py-3 dark:border-[#5C402D]">
          <button type="button" onClick={onClose} className={FARM_UI.btnSecondary}>
            Cancelar
          </button>
          <button
            type="submit"
            disabled={superaSaldo && !isAdmin}
            className={FARM_UI.btnPrimary}
          >
            <CheckCircle2 className="h-4 w-4" strokeWidth={2.25} />
            Guardar salida
          </button>
        </div>
      </form>
    </div>
  );
};
