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
  isOnline?: boolean;
  isStaleOnline?: boolean;
  onSyncBeforeSave?: () => Promise<SaldoHuevoCalidad[] | null>;
  onClose: () => void;
  onSaveOtraSalida: (rec: OtraSalidaHuevo) => Promise<boolean | void>;
}

const MOTIVOS: { id: MotivoOtraSalida; label: string }[] = [
  { id: 'regalo', label: 'Regalo' },
  { id: 'consumo_propio', label: 'Consumo propio' },
  { id: 'dano', label: 'Daño o pérdida' },
  { id: 'otro', label: 'Otro motivo' },
];

export const OtraSalidaModal: React.FC<OtraSalidaModalProps> = ({
  open,
  granjaId,
  dispositivoId,
  activeUser,
  saldoPorCalidad,
  huevosPorPanal = 30,
  isOnline = true,
  isStaleOnline = false,
  onSyncBeforeSave,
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
  const [saving, setSaving] = useState(false);
  const [syncingBeforeSave, setSyncingBeforeSave] = useState(false);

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
    let effectiveSaldoDisp = saldoDisp;
    if (isOnline && isStaleOnline && onSyncBeforeSave) {
      setSyncingBeforeSave(true);
      setSaving(true);
      try {
        const freshList = await onSyncBeforeSave();
        if (freshList) {
          const found = freshList.find((s) => s.calidad === calidad);
          if (found) effectiveSaldoDisp = found.saldo;
        }
      } finally {
        setSyncingBeforeSave(false);
      }
    }

    if (huevosConv > effectiveSaldoDisp) {
      const detalle = `${getCalidadLabel(calidad)}: salen ${formatPanalesYHuevos(huevosConv, huevosPorPanal)}, en bodega hay ${formatPanalesYHuevos(effectiveSaldoDisp, huevosPorPanal)}`;
      if (!isAdmin) {
        setSaving(false);
        setErrorMsg(
          `Saldo insuficiente en bodega (${detalle}). Solo un Administrador puede autorizarla.`
        );
        return;
      }
      if (!confirmOverride) {
        setSaving(false);
        setErrorMsg(
          `Saldo insuficiente en bodega (${detalle}). Marca la confirmación de Administrador para guardar.`
        );
        return;
      }
    }

    setSaving(true);
    try {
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
      const res = await onSaveOtraSalida(rec);
      if (res !== false) {
        onClose();
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-[#1A120B]/70 p-0 sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
    >
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-lg rounded-t-[20px] border border-[#E8D9B8] bg-[#FFFFFF] shadow-2xl dark:border-[#4A3625] dark:bg-[#261B12] sm:rounded-[20px]"
      >
        <div className="flex items-center justify-between border-b border-[#E8D9B8] px-5 py-4 dark:border-[#4A3625]">
          <div>
            <h2 className={`text-lg ${FARM_UI.headingText}`}>
              Salida sin venta
            </h2>
            <p className={FARM_UI.helperText}>
              Bodega única de granja · Regalo, consumo propio, daño o pérdida
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full text-[#5E4630] hover:bg-[#FFF8EC] dark:text-[#DFCEB4] dark:hover:bg-[#312317]"
            aria-label="Cerrar"
          >
            <X className="h-5 w-5" strokeWidth={2} />
          </button>
        </div>

        <div className="space-y-3.5 p-5">
          {!isOnline && (
            <div className={`${FARM_UI.alertWarning} flex items-start gap-2 p-3 text-sm font-bold`}>
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" strokeWidth={2} />
              <span>Estás sin conexión; el inventario puede no estar al día</span>
            </div>
          )}

          {syncingBeforeSave && (
            <div className="rounded-[14px] border border-[#0B5D73]/40 bg-[#E6F4F7] p-3 text-sm font-bold text-[#0B5D73] dark:border-[#66C7E0]/40 dark:bg-[#0D323C] dark:text-[#A5E3F2]">
              Actualizando… un momento
            </div>
          )}

          {errorMsg && (
            <div className={`${FARM_UI.alertDanger} p-3 text-sm font-bold`}>
              {errorMsg}
            </div>
          )}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-[13px] font-semibold text-[#5E4630] dark:text-[#DFCEB4]">
                Fecha
              </label>
              <input
                type="date"
                max={hoy}
                value={fecha}
                onChange={(e) => setFecha(e.target.value)}
                required
                className={`${FARM_UI.input} mt-1 tabular-nums`}
              />
            </div>

            <div>
              <label className="block text-[13px] font-semibold text-[#5E4630] dark:text-[#DFCEB4]">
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
              <label className="block text-[13px] font-semibold text-[#5E4630] dark:text-[#DFCEB4]">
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
              <label className="block text-[13px] font-semibold text-[#5E4630] dark:text-[#DFCEB4]">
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
                className={`${FARM_UI.input} mt-1 font-extrabold tabular-nums`}
              />
            </div>

            <div>
              <label className="block text-[13px] font-semibold text-[#5E4630] dark:text-[#DFCEB4]">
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
            <div className={`${FARM_UI.alertWarning} p-3 text-[13px]`}>
              <p className="flex items-center gap-1.5 font-bold">
                <AlertTriangle className="h-4 w-4 shrink-0 text-[#8A5300] dark:text-[#F5B536]" strokeWidth={2} />
                {getCalidadLabel(calidad)}: salen {formatPanalesYHuevos(huevosConv, huevosPorPanal)}, en bodega hay{' '}
                {formatPanalesYHuevos(saldoDisp, huevosPorPanal)}.
              </p>
              {isAdmin && (
                <label className="mt-2 flex min-h-[44px] cursor-pointer items-center gap-2 font-semibold text-[#2B1D10] dark:text-[#FFF8EC]">
                  <input
                    type="checkbox"
                    checked={confirmOverride}
                    onChange={(e) => setConfirmOverride(e.target.checked)}
                    className="h-4 w-4 accent-[#1F4A2A]"
                  />
                  Confirmo descontar aunque el saldo quede negativo
                </label>
              )}
            </div>
          )}

          <div>
            <label className="block text-[13px] font-semibold text-[#5E4630] dark:text-[#DFCEB4]">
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

        <div className="flex justify-end gap-2.5 border-t border-[#E8D9B8] px-5 py-3 dark:border-[#4A3625]">
          <button type="button" onClick={onClose} className={FARM_UI.btnSecondary}>
            Cancelar
          </button>
          <button
            type="submit"
            disabled={saving || (superaSaldo && !isAdmin)}
            className={FARM_UI.btnPrimary}
          >
            <CheckCircle2 className="h-4 w-4" strokeWidth={2} />
            {syncingBeforeSave
              ? 'Actualizando… un momento'
              : saving
              ? 'Guardando...'
              : 'Guardar salida'}
          </button>
        </div>
      </form>
    </div>
  );
};
