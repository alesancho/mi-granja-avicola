import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CalendarCheck,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  ClipboardCheck,
  Egg,
  Plus,
  ShoppingBag,
  Trash2,
} from 'lucide-react';
import { FARM_UI } from '../../theme/farmTheme';
import {
  AjusteBodegaHuevo,
  AjusteBodegaMotivo,
  ClasificacionHuevoDiaria,
  CobroAbono,
  Lote,
  ModoVistaBodega,
  OtraSalidaHuevo,
  RecogidaHuevo,
  SalidaHuevo,
  TipoSalidaHuevo,
  UserProfile,
  VentaHuevo,
} from '../../types/farm';
import {
  CALIDADES_VENTA_HUEVO,
  computeBodegaEstado,
  getCalidadLabel,
} from '../../utils/calculations';
import {
  addDaysISO,
  formatDateCO,
  formatInteger,
  formatPanalesYHuevos,
  todayISO,
} from '../../utils/formatters';
import { generateUUID, nextHlc } from '../../utils/hlc';
import { ConfirmModal } from '../ui/ConfirmModal';
import { HenNestIllustration, QualityEggChip } from '../ui/FarmIllustrations';
import { HelpButton } from '../ui/TutorialModal';

interface BodegaHuevoViewProps {
  granjaId: string;
  dispositivoId: string;
  activeUser: UserProfile;
  lotes: Lote[];
  clasificaciones: ClasificacionHuevoDiaria[];
  recogidasHuevo?: RecogidaHuevo[];
  ventasHuevo: VentaHuevo[];
  otrasSalidas: OtraSalidaHuevo[];
  ajustesBodega: AjusteBodegaHuevo[];
  legacySalidas: SalidaHuevo[];
  cobrosAbono: CobroAbono[];
  huevosPorPanal: number;
  diasAlertaVejezHuevo: number;
  modoVista: ModoVistaBodega;
  onChangeModoVista: (modo: ModoVistaBodega) => void;
  onSaveAjuste: (ajuste: AjusteBodegaHuevo) => Promise<void>;
  onDeleteAjuste: (id: string) => Promise<void>;
  onOpenNuevaVenta: () => void;
  onOpenOtraSalida: () => void;
  onOpenCierreDia: () => void;
}

const MOTIVO_AJUSTE_LABELS: Record<AjusteBodegaMotivo, string> = {
  merma: 'Merma / deshidratación',
  rotura: 'Rotura en bodega',
  error_conteo: 'Error de conteo',
  otro: 'Otro motivo',
};

export const BodegaHuevoView: React.FC<BodegaHuevoViewProps> = ({
  granjaId,
  dispositivoId,
  activeUser,
  lotes,
  clasificaciones,
  recogidasHuevo = [],
  ventasHuevo,
  otrasSalidas,
  ajustesBodega,
  legacySalidas,
  cobrosAbono,
  huevosPorPanal,
  diasAlertaVejezHuevo,
  modoVista,
  onChangeModoVista,
  onSaveAjuste,
  onDeleteAjuste,
  onOpenNuevaVenta,
  onOpenOtraSalida,
  onOpenCierreDia,
}) => {
  const isAdmin = activeUser.rol === 'Administrador';
  const hoy = todayISO();
  const [fecha, setFecha] = useState(hoy);
  const [expandedCalidad, setExpandedCalidad] = useState<TipoSalidaHuevo | null>(null);
  const [showSoloConMovimiento, setShowSoloConMovimiento] = useState(true);

  // Ajuste de inventario físico (solo Admin)
  const [showAjusteForm, setShowAjusteForm] = useState(false);
  const [ajusteCalidad, setAjusteCalidad] = useState<TipoSalidaHuevo>('AA');
  const [ajustePanales, setAjustePanales] = useState('0');
  const [ajusteSueltos, setAjusteSueltos] = useState('0');
  const [ajusteMotivo, setAjusteMotivo] = useState<AjusteBodegaMotivo>('error_conteo');
  const [ajusteNotas, setAjusteNotas] = useState('');
  const [ajusteError, setAjusteError] = useState<string | null>(null);
  const [deleteAjusteId, setDeleteAjusteId] = useState<string | null>(null);

  const bodega = useMemo(
    () =>
      computeBodegaEstado(
        lotes,
        clasificaciones,
        ventasHuevo,
        otrasSalidas,
        ajustesBodega,
        legacySalidas,
        fecha,
        diasAlertaVejezHuevo,
        cobrosAbono,
        recogidasHuevo
      ),
    [
      lotes,
      clasificaciones,
      ventasHuevo,
      otrasSalidas,
      ajustesBodega,
      legacySalidas,
      fecha,
      diasAlertaVejezHuevo,
      cobrosAbono,
      recogidasHuevo,
    ]
  );

  const dia = bodega.diaSeleccionado;
  const rowsVisibles = useMemo(() => {
    if (!showSoloConMovimiento) return dia.porCalidad;
    return dia.porCalidad.filter(
      (r) =>
        r.saldoInicial !== 0 ||
        r.entraHoy !== 0 ||
        r.vendidoHoy !== 0 ||
        r.otrasSalidasHoy !== 0 ||
        r.ajustesHoy !== 0 ||
        r.saldoFinal !== 0
    );
  }, [dia.porCalidad, showSoloConMovimiento]);

  const saldoSistemaSeleccionado = useMemo(
    () =>
      bodega.saldoActualPorCalidad.find((s) => s.calidad === ajusteCalidad)?.saldo ?? 0,
    [bodega.saldoActualPorCalidad, ajusteCalidad]
  );

  const conteoFisicoTotal =
    Math.max(0, Math.round(Number(ajustePanales) || 0)) * huevosPorPanal +
    Math.max(0, Math.round(Number(ajusteSueltos) || 0));
  const diferenciaAjuste = conteoFisicoTotal - saldoSistemaSeleccionado;

  const openAjusteForCalidad = (cal: TipoSalidaHuevo) => {
    const actual = bodega.saldoActualPorCalidad.find((s) => s.calidad === cal)?.saldo ?? 0;
    const pos = Math.max(0, Math.round(actual));
    const p = Math.floor(pos / huevosPorPanal);
    const s = pos % huevosPorPanal;
    setAjusteCalidad(cal);
    setAjustePanales(String(p));
    setAjusteSueltos(String(s));
    setAjusteMotivo('error_conteo');
    setAjusteNotas('');
    setAjusteError(null);
    setShowAjusteForm(true);
  };

  const handleGuardarAjuste = async (e: React.FormEvent) => {
    e.preventDefault();
    setAjusteError(null);
    if (fecha > hoy) {
      setAjusteError('No puedes registrar un ajuste en una fecha futura.');
      return;
    }
    if (diferenciaAjuste === 0) {
      setAjusteError('El conteo físico es igual al saldo del sistema; no hay diferencia que ajustar.');
      return;
    }

    const nuevo: AjusteBodegaHuevo = {
      id: generateUUID(),
      granjaId,
      dispositivoId,
      creadoEn: new Date().toISOString(),
      actualizadoEn: nextHlc(dispositivoId),
      eliminadoEn: null,
      autor: `${activeUser.nombre} (${activeUser.rol})`,
      fecha,
      calidad: ajusteCalidad,
      saldoSistemaHuevos: saldoSistemaSeleccionado,
      conteoFisicoHuevos: conteoFisicoTotal,
      diferenciaHuevos: diferenciaAjuste,
      motivo: ajusteMotivo,
      notas: ajusteNotas.trim(),
    };
    await onSaveAjuste(nuevo);
    setShowAjusteForm(false);
    setAjusteNotas('');
  };

  const ajustesActivos = useMemo(
    () =>
      ajustesBodega
        .filter((a) => !a.eliminadoEn)
        .sort((a, b) => b.fecha.localeCompare(a.fecha)),
    [ajustesBodega]
  );

  const fmt = (huevos: number, includeTotal = true) =>
    formatPanalesYHuevos(huevos, huevosPorPanal, modoVista, includeTotal);

  return (
    <div className="space-y-4">
      {/* Encabezado sin selector de lote */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-xl font-extrabold text-[#3B2314] dark:text-[#FFF4E2]">
            Bodega de huevo (toda la granja)
          </h1>
          <p className="text-xs text-[#6B4A2E] dark:text-[#DFC5A6]">
            Suma diaria de todos los lotes activos · Descuento automático PEPS (más antiguo primero)
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <HelpButton
            title="Bodega única de huevo"
            body="Aquí se junta todo el huevo clasificado de todos los lotes activos de la granja. Todas las ventas salen de esta bodega única en panales y huevos sueltos, descontando automáticamente primero el lote más antiguo (PEPS)."
          />
          <button
            type="button"
            onClick={onOpenCierreDia}
            className={`${FARM_UI.btnYolk} min-h-[44px] px-4 text-xs`}
          >
            <CalendarCheck className="h-4 w-4" strokeWidth={2.25} />
            Cierre del día
          </button>
        </div>
      </div>

      {/* Controles de fecha y modo de visualización */}
      <div className={`${FARM_UI.card} flex flex-wrap items-center justify-between gap-3 p-3.5`}>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setFecha(addDaysISO(fecha, -1))}
            className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full border border-[#DCC3A1] bg-[#FFF8EC] text-[#3B2314] hover:bg-[#F7EBD5] dark:border-[#5C402D] dark:bg-[#241710] dark:text-[#FFF4E2]"
            aria-label="Día anterior"
          >
            <ChevronLeft className="h-5 w-5" strokeWidth={2.25} />
          </button>
          <input
            type="date"
            max={hoy}
            value={fecha}
            onChange={(e) => e.target.value && setFecha(e.target.value)}
            className={`${FARM_UI.input} w-auto min-h-[44px] px-3 text-sm font-bold tabular-nums-mono`}
          />
          <button
            type="button"
            disabled={fecha >= hoy}
            onClick={() => setFecha(addDaysISO(fecha, 1))}
            className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full border border-[#DCC3A1] bg-[#FFF8EC] text-[#3B2314] hover:bg-[#F7EBD5] disabled:opacity-40 dark:border-[#5C402D] dark:bg-[#241710] dark:text-[#FFF4E2]"
            aria-label="Día siguiente"
          >
            <ChevronRight className="h-5 w-5" strokeWidth={2.25} />
          </button>
        </div>

        <div className="inline-flex rounded-full border border-[#DCC3A1] bg-[#FFF8EC] p-1 dark:border-[#5C402D] dark:bg-[#241710]">
          {(
            [
              ['panales', `Panales (${huevosPorPanal})`],
              ['huevos', 'Huevos'],
              ['docenas', 'Docenas'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => onChangeModoVista(id)}
              className={`min-h-[38px] rounded-full px-3 text-xs font-bold transition-colors ${
                modoVista === id
                  ? 'bg-[#C8372D] text-white'
                  : 'text-[#6B4A2E] dark:text-[#DFC5A6]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* Alertas: Saldos negativos o huevos envejecidos */}
      {bodega.calidadesNegativas.length > 0 && (
        <div className="rounded-[20px] border-2 border-[#C8372D] bg-[#FDECEA] p-4 text-xs text-[#6A1B16] dark:border-[#E66358] dark:bg-[#49201C] dark:text-[#FFDAD6]">
          <p className="flex items-center gap-2 font-extrabold">
            <AlertTriangle className="h-4 w-4 shrink-0" strokeWidth={2.25} />
            Calidades con saldo negativo en bodega
          </p>
          <p className="mt-1">
            {bodega.calidadesNegativas
              .map((c) => `${c.label}: ${fmt(c.saldo)}`)
              .join(' · ')}{' '}
            — Verifica si falta clasificar huevos o realiza un ajuste por conteo físico.
          </p>
        </div>
      )}

      {bodega.huevosEnvejecidos.length > 0 && (
        <div className="rounded-[20px] border border-[#F2A81D] bg-[#FEF4DA] p-4 text-xs text-[#3B2314] dark:border-[#F7BC46] dark:bg-[#473317] dark:text-[#FFF4E2]">
          <p className="flex items-center gap-2 font-extrabold">
            <AlertTriangle className="h-4 w-4 shrink-0 text-[#B87B0C] dark:text-[#F7BC46]" strokeWidth={2.25} />
            Huevos con más de {diasAlertaVejezHuevo} días en bodega (priorizar venta)
          </p>
          <ul className="mt-1.5 list-disc space-y-0.5 pl-5">
            {bodega.huevosEnvejecidos.map((h) => (
              <li key={h.calidad}>
                <strong>{h.label}</strong>: {fmt(h.cantidadHuevos)} desde el{' '}
                {formatDateCO(h.fechaMasAntigua)} ({h.diasEnBodega} días · {h.loteNombre}).
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Tarjetas resumen del día */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className={`${FARM_UI.card} p-4`}>
          <p className="text-xs font-bold text-[#6B4A2E] dark:text-[#DFC5A6]">Saldo actual bodega</p>
          <p className="font-display mt-1 text-lg font-extrabold text-[#3F6B23] tabular-nums-mono dark:text-[#82B95C]">
            {fmt(bodega.totalSaldoActualHuevos, false)}
          </p>
          <p className="mt-0.5 text-xs text-[#6B4A2E] tabular-nums-mono dark:text-[#DFC5A6]">
            {formatInteger(bodega.totalSaldoActualHuevos)} huevos totales
          </p>
        </div>

        <div className={`${FARM_UI.card} p-4`}>
          <p className="text-xs font-bold text-[#6B4A2E] dark:text-[#DFC5A6]">Saldo anterior</p>
          <p className="font-display mt-1 text-lg font-extrabold text-[#3B2314] tabular-nums-mono dark:text-[#FFF4E2]">
            {fmt(dia.totalSaldoInicial, false)}
          </p>
          <p className="mt-0.5 text-xs text-[#6B4A2E] tabular-nums-mono dark:text-[#DFC5A6]">
            {formatInteger(dia.totalSaldoInicial)} huevos
          </p>
        </div>

        <div className={`${FARM_UI.card} p-4`}>
          <p className="text-xs font-bold text-[#6B4A2E] dark:text-[#DFC5A6]">Entra hoy (todos los lotes)</p>
          <p className="font-display mt-1 text-lg font-extrabold text-[#3F6B23] tabular-nums-mono dark:text-[#82B95C]">
            +{fmt(dia.totalEntra, false)}
          </p>
          <p className="mt-0.5 text-xs text-[#6B4A2E] tabular-nums-mono dark:text-[#DFC5A6]">
            {formatInteger(dia.totalEntra)} huevos clasificados
          </p>
        </div>

        <div className={`${FARM_UI.card} p-4`}>
          <p className="text-xs font-bold text-[#6B4A2E] dark:text-[#DFC5A6]">Salidas hoy (ventas + otras)</p>
          <p className="font-display mt-1 text-lg font-extrabold text-[#C8372D] tabular-nums-mono dark:text-[#E66358]">
            -{fmt(dia.totalVendido + dia.totalOtrasSalidas, false)}
          </p>
          <p className="mt-0.5 text-xs text-[#6B4A2E] tabular-nums-mono dark:text-[#DFC5A6]">
            Vendidos: {formatInteger(dia.totalVendido)} h. · Otras: {formatInteger(dia.totalOtrasSalidas)} h.
          </p>
        </div>
      </div>

      {/* Acciones rápidas de bodega */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={onOpenNuevaVenta}
            className={`${FARM_UI.btnPrimary} min-h-[46px] px-5 text-xs`}
          >
            <ShoppingBag className="h-4 w-4" strokeWidth={2.25} />
            Nueva venta desde bodega
          </button>
          <button
            type="button"
            onClick={onOpenOtraSalida}
            className={`${FARM_UI.btnSecondary} min-h-[46px] px-4 text-xs`}
          >
            Otra salida (consumo / daño)
          </button>
          {isAdmin && (
            <button
              type="button"
              onClick={() => {
                if (!showAjusteForm) openAjusteForCalidad(ajusteCalidad);
                else setShowAjusteForm(false);
              }}
              className={`${FARM_UI.btnSecondary} min-h-[46px] px-4 text-xs`}
            >
              <ClipboardCheck className="h-4 w-4 text-[#C8372D] dark:text-[#F7BC46]" strokeWidth={2.25} />
              Ajuste de inventario
            </button>
          )}
        </div>

        <label className="inline-flex min-h-[40px] cursor-pointer items-center gap-2 text-xs font-bold text-[#6B4A2E] dark:text-[#DFC5A6]">
          <input
            type="checkbox"
            checked={showSoloConMovimiento}
            onChange={(e) => setShowSoloConMovimiento(e.target.checked)}
            className="h-4 w-4 accent-[#C8372D]"
          />
          Ocultar calidades en cero
        </label>
      </div>

      {/* Formulario Ajuste de Inventario Físico (Admin) */}
      {isAdmin && showAjusteForm && (
        <form onSubmit={handleGuardarAjuste} className={`${FARM_UI.card} border-2 border-[#F2A81D] p-4 sm:p-5`}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-base font-extrabold text-[#3B2314] dark:text-[#FFF4E2]">
                Ajuste por conteo físico ({formatDateCO(fecha)})
              </h2>
              <p className="text-xs text-[#6B4A2E] dark:text-[#DFC5A6]">
                Cuenta los panales y huevos sueltos en bodega; la app ajusta la diferencia sin borrar ventas.
              </p>
            </div>
          </div>

          {ajusteError && (
            <div className="mt-3 rounded-2xl border border-[#C8372D] bg-[#FDECEA] p-3 text-xs font-bold text-[#7A1B14] dark:border-[#E66358] dark:bg-[#49201C] dark:text-[#FFDAD6]">
              {ajusteError}
            </div>
          )}

          <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <label className="block text-xs font-bold text-[#6B4A2E] dark:text-[#DFC5A6]">
                Calidad
              </label>
              <select
                value={ajusteCalidad}
                onChange={(e) => openAjusteForCalidad(e.target.value as TipoSalidaHuevo)}
                className={`${FARM_UI.input} mt-1`}
              >
                {CALIDADES_VENTA_HUEVO.map((c) => {
                  const s = bodega.saldoActualPorCalidad.find((x) => x.calidad === c.key)?.saldo ?? 0;
                  return (
                    <option key={c.key} value={c.key}>
                      {c.label} (Sistema: {formatInteger(s)} h.)
                    </option>
                  );
                })}
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold text-[#6B4A2E] dark:text-[#DFC5A6]">
                Panales físicos ({huevosPorPanal} h.)
              </label>
              <input
                type="number"
                inputMode="numeric"
                min={0}
                value={ajustePanales}
                onChange={(e) => setAjustePanales(e.target.value)}
                className={`${FARM_UI.input} mt-1 font-bold tabular-nums-mono`}
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-[#6B4A2E] dark:text-[#DFC5A6]">
                Huevos sueltos físicos
              </label>
              <input
                type="number"
                inputMode="numeric"
                min={0}
                value={ajusteSueltos}
                onChange={(e) => setAjusteSueltos(e.target.value)}
                className={`${FARM_UI.input} mt-1 font-bold tabular-nums-mono`}
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-[#6B4A2E] dark:text-[#DFC5A6]">
                Motivo del ajuste
              </label>
              <select
                value={ajusteMotivo}
                onChange={(e) => setAjusteMotivo(e.target.value as AjusteBodegaMotivo)}
                className={`${FARM_UI.input} mt-1`}
              >
                {(Object.keys(MOTIVO_AJUSTE_LABELS) as AjusteBodegaMotivo[]).map((m) => (
                  <option key={m} value={m}>
                    {MOTIVO_AJUSTE_LABELS[m]}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-bold text-[#6B4A2E] dark:text-[#DFC5A6]">
                Observación (opcional)
              </label>
              <input
                type="text"
                value={ajusteNotas}
                onChange={(e) => setAjusteNotas(e.target.value)}
                placeholder="Ej. Conteo físico de inventario semanal"
                className={`${FARM_UI.input} mt-1`}
              />
            </div>
            <div className={`${FARM_UI.cardSoft} flex flex-col justify-center px-4 py-2.5 text-xs`}>
              <div className="flex justify-between">
                <span>Saldo en sistema:</span>
                <strong className="tabular-nums-mono">{fmt(saldoSistemaSeleccionado)}</strong>
              </div>
              <div className="mt-1 flex justify-between">
                <span>Conteo físico:</span>
                <strong className="tabular-nums-mono">{fmt(conteoFisicoTotal)}</strong>
              </div>
              <div className="mt-1 flex justify-between border-t border-[#E5D1B3] pt-1 dark:border-[#5C402D]">
                <span>Diferencia a registrar:</span>
                <strong
                  className={`tabular-nums-mono ${
                    diferenciaAjuste < 0
                      ? 'text-[#C8372D] dark:text-[#E66358]'
                      : diferenciaAjuste > 0
                      ? 'text-[#3F6B23] dark:text-[#82B95C]'
                      : ''
                  }`}
                >
                  {diferenciaAjuste > 0 ? '+' : ''}
                  {fmt(diferenciaAjuste)}
                </strong>
              </div>
            </div>
          </div>

          <div className="mt-4 flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowAjusteForm(false)}
              className={FARM_UI.btnSecondary}
            >
              Cancelar
            </button>
            <button type="submit" className={FARM_UI.btnPrimary}>
              <Plus className="h-4 w-4" strokeWidth={2.25} />
              Guardar ajuste
            </button>
          </div>
        </form>
      )}

      {/* Tabla principal de Bodega Única */}
      <div className={FARM_UI.card}>
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#DCC3A1] px-4 py-3 dark:border-[#5C402D]">
          <div className="flex items-center gap-2">
            <Egg className="h-5 w-5 text-[#F2A81D]" strokeWidth={2.25} />
            <h2 className="font-display text-sm font-extrabold text-[#3B2314] dark:text-[#FFF4E2]">
              Saldo por calidad · {formatDateCO(fecha)}
            </h2>
          </div>
          <span className="text-xs font-semibold text-[#6B4A2E] dark:text-[#DFC5A6]">
            Toca "Ver lotes" en Entra hoy para ver cuánto aportó cada lote
          </span>
        </div>

        {rowsVisibles.length === 0 ? (
          <div className="flex flex-col items-center p-8 text-center text-xs text-[#6B4A2E] dark:text-[#DFC5A6]">
            <HenNestIllustration className="h-24 w-32" />
            <p className="mt-2 font-bold text-[#3B2314] dark:text-[#FFF4E2]">
              Aún no hay movimientos de huevo en bodega para este día
            </p>
            <p className="mt-1 max-w-md">
              Clasifica los huevos recogidos en "Registrar hoy" de cada lote para verlos sumados aquí automáticamente.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-[#DCC3A1] bg-[#FFF8EC] text-[#6B4A2E] dark:border-[#5C402D] dark:bg-[#241710] dark:text-[#DFC5A6]">
                  <th className="px-3 py-3 font-semibold">Calidad</th>
                  <th className="px-3 py-3 text-right font-semibold">Saldo anterior</th>
                  <th className="px-3 py-3 text-right font-semibold">Entra hoy</th>
                  <th className="px-3 py-3 text-right font-semibold">Vendido</th>
                  <th className="px-3 py-3 text-right font-semibold">Otras salidas</th>
                  <th className="px-3 py-3 text-right font-semibold">Ajustes</th>
                  <th className="px-3 py-3 text-right font-semibold">Saldo actual</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E8D6BC] dark:divide-[#5C402D]">
                {rowsVisibles.map((r) => {
                  const isExp = expandedCalidad === r.calidad;
                  return (
                    <React.Fragment key={r.calidad}>
                      <tr className="hover:bg-[#FFF8EC]/60 dark:hover:bg-[#3F2B20]/40">
                        <td className="px-3 py-2.5 font-semibold">
                          <div className="flex items-center gap-2">
                            <QualityEggChip calidad={r.calidad} compact />
                          </div>
                        </td>
                        <td className="px-3 py-2.5 text-right tabular-nums-mono">
                          {r.saldoInicial === 0 ? '0' : fmt(r.saldoInicial)}
                        </td>
                        <td className="px-3 py-2.5 text-right tabular-nums-mono">
                          {r.entraHoy > 0 ? (
                            <div className="inline-flex flex-col items-end">
                              <span className="font-bold text-[#3F6B23] dark:text-[#82B95C]">
                                +{fmt(r.entraHoy)}
                              </span>
                              {r.detallePorLote.length > 0 && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setExpandedCalidad(isExp ? null : r.calidad)
                                  }
                                  className="mt-0.5 inline-flex items-center gap-0.5 text-[11px] font-bold text-[#C8372D] hover:underline dark:text-[#F7BC46]"
                                >
                                  {r.detallePorLote.length} lote(s)
                                  {isExp ? (
                                    <ChevronUp className="h-3 w-3" />
                                  ) : (
                                    <ChevronDown className="h-3 w-3" />
                                  )}
                                </button>
                              )}
                            </div>
                          ) : (
                            '0'
                          )}
                        </td>
                        <td className="px-3 py-2.5 text-right tabular-nums-mono">
                          {r.vendidoHoy > 0 ? fmt(r.vendidoHoy) : '0'}
                        </td>
                        <td className="px-3 py-2.5 text-right tabular-nums-mono">
                          {r.otrasSalidasHoy > 0 ? fmt(r.otrasSalidasHoy) : '0'}
                        </td>
                        <td className="px-3 py-2.5 text-right tabular-nums-mono">
                          {r.ajustesHoy !== 0 ? (
                            <span
                              className={
                                r.ajustesHoy < 0
                                  ? 'font-bold text-[#C8372D] dark:text-[#E66358]'
                                  : 'font-bold text-[#3F6B23] dark:text-[#82B95C]'
                              }
                            >
                              {r.ajustesHoy > 0 ? '+' : ''}
                              {fmt(r.ajustesHoy)}
                            </span>
                          ) : (
                            '0'
                          )}
                        </td>
                        <td
                          className={`px-3 py-2.5 text-right font-extrabold tabular-nums-mono ${
                            r.saldoFinal < 0
                              ? 'text-[#C8372D] dark:text-[#E66358]'
                              : r.saldoFinal > 0
                              ? 'text-[#3F6B23] dark:text-[#82B95C]'
                              : ''
                          }`}
                        >
                          <div>{fmt(r.saldoFinal)}</div>
                        </td>
                      </tr>
                      {isExp && r.detallePorLote.length > 0 && (
                        <tr className="bg-[#FFF8EC]/80 dark:bg-[#241710]/80">
                          <td colSpan={7} className="px-4 py-2.5">
                            <div className="flex flex-wrap items-center gap-2 text-xs">
                              <span className="font-bold text-[#6B4A2E] dark:text-[#DFC5A6]">
                                Entrada del día por lote ({r.label}):
                              </span>
                              {r.detallePorLote.map((det) => (
                                <span
                                  key={det.loteId}
                                  className="rounded-full border border-[#DCC3A1] bg-[#FFFDF7] px-3 py-1 font-bold text-[#3B2314] tabular-nums-mono dark:border-[#5C402D] dark:bg-[#33231A] dark:text-[#FFF4E2]"
                                >
                                  {det.numeroLote}: {fmt(det.cantidadHuevos)}
                                </span>
                              ))}
                            </div>
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Historial de ajustes físicos */}
      {ajustesActivos.length > 0 && (
        <div className={FARM_UI.card}>
          <div className="border-b border-[#DCC3A1] px-4 py-3 dark:border-[#5C402D]">
            <h3 className="font-display text-sm font-extrabold text-[#3B2314] dark:text-[#FFF4E2]">
              Ajustes físicos de inventario ({ajustesActivos.length})
            </h3>
          </div>
          <div className="divide-y divide-[#E8D6BC] px-4 dark:divide-[#5C402D]">
            {ajustesActivos.slice(0, 15).map((a) => (
              <div key={a.id} className="flex items-center justify-between gap-2 py-3 text-xs">
                <div className="min-w-0">
                  <p className="font-bold text-[#3B2314] dark:text-[#FFF4E2]">
                    {formatDateCO(a.fecha)} · {getCalidadLabel(a.calidad)} ·{' '}
                    <span
                      className={
                        a.diferenciaHuevos < 0
                          ? 'text-[#C8372D] dark:text-[#E66358]'
                          : 'text-[#3F6B23] dark:text-[#82B95C]'
                      }
                    >
                      {a.diferenciaHuevos > 0 ? '+' : ''}
                      {fmt(a.diferenciaHuevos)}
                    </span>
                  </p>
                  <p className="text-[#6B4A2E] dark:text-[#DFC5A6]">
                    {MOTIVO_AJUSTE_LABELS[a.motivo]} · Sistema: {formatInteger(a.saldoSistemaHuevos)} h. →
                    Físico: {formatInteger(a.conteoFisicoHuevos)} h.
                    {a.notas ? ` · ${a.notas}` : ''}
                  </p>
                </div>
                {isAdmin && (
                  <button
                    type="button"
                    onClick={() => setDeleteAjusteId(a.id)}
                    className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-full text-[#C8372D] hover:bg-[#FDECEA] dark:text-[#E66358]"
                    aria-label="Eliminar ajuste"
                  >
                    <Trash2 className="h-4 w-4" strokeWidth={2.25} />
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      <ConfirmModal
        open={Boolean(deleteAjusteId)}
        title="¿Eliminar este ajuste de inventario?"
        description="El ajuste se revertirá en el saldo de bodega y podrás usar Deshacer justo después."
        confirmLabel="Sí, eliminar"
        tone="danger"
        onConfirm={async () => {
          if (deleteAjusteId) await onDeleteAjuste(deleteAjusteId);
          setDeleteAjusteId(null);
        }}
        onCancel={() => setDeleteAjusteId(null)}
      />
    </div>
  );
};
