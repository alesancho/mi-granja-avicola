import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpRight,
  Banknote,
  CalendarCheck,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  ClipboardCheck,
  Egg,
  Plus,
  RefreshCw,
  Trash2,
} from 'lucide-react';
import { FARM_UI } from '../../theme/farmTheme';
import {
  AjusteBodegaHuevo,
  AjusteBodegaMotivo,
  ClasificacionHuevoDiaria,
  CobroAbono,
  HistorialCambio,
  Lote,
  ModoVistaBodega,
  OtraSalidaHuevo,
  RecogidaHuevo,
  SalidaHuevo,
  TipoSalidaHuevo,
  UserProfile,
  VentaHuevo,
} from '../../types/farm';
import { computePhysicalCountDifferences } from '../../utils/bodegaVerification';
import {
  CALIDADES_VENTA_HUEVO,
  computeBodegaEstado,
  formatRegistroAutoria,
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
import { HorizontalScrollTable } from '../ui/HorizontalScrollTable';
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
  isBodegaSyncReady?: boolean;
  historialPorRegistro?: Record<string, HistorialCambio[]>;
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
  isBodegaSyncReady = true,
  historialPorRegistro,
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

  // Ajuste de bodega por conteo físico (solo Admin)
  const [showAjusteForm, setShowAjusteForm] = useState(false);
  const [showAllCalidadesAjuste, setShowAllCalidadesAjuste] = useState(false);
  const [conteoInputs, setConteoInputs] = useState<
    Partial<Record<TipoSalidaHuevo, { panales: string; sueltos: string }>>
  >({});
  const [ajusteMotivo, setAjusteMotivo] = useState<AjusteBodegaMotivo>('error_conteo');
  const [ajusteNotas, setAjusteNotas] = useState('');
  const [ajusteError, setAjusteError] = useState<string | null>(null);
  const [savingAjuste, setSavingAjuste] = useState(false);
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

  const systemSaldoMap = useMemo(() => {
    const m = new Map<TipoSalidaHuevo, number>();
    for (const s of bodega.saldoActualPorCalidad) {
      m.set(s.calidad, s.saldo);
    }
    return m;
  }, [bodega.saldoActualPorCalidad]);

  const calidadesParaConteo = useMemo(() => {
    if (showAllCalidadesAjuste) return CALIDADES_VENTA_HUEVO;
    const activeKeys = new Set<TipoSalidaHuevo>();
    for (const r of dia.porCalidad) {
      if (
        r.saldoInicial !== 0 ||
        r.entraHoy !== 0 ||
        r.vendidoHoy !== 0 ||
        r.otrasSalidasHoy !== 0 ||
        r.ajustesHoy !== 0 ||
        r.saldoFinal !== 0
      ) {
        activeKeys.add(r.calidad);
      }
    }
    for (const s of bodega.saldoActualPorCalidad) {
      if (s.saldo !== 0) activeKeys.add(s.calidad);
    }
    if (activeKeys.size === 0) {
      for (const k of ['AAAA', 'AAA', 'AA', 'A', 'B', 'C', 'Congolo'] as TipoSalidaHuevo[]) {
        activeKeys.add(k);
      }
    }
    return CALIDADES_VENTA_HUEVO.filter((c) => activeKeys.has(c.key));
  }, [bodega.saldoActualPorCalidad, dia.porCalidad, showAllCalidadesAjuste]);

  const openConteoFisicoForm = () => {
    const initial: Partial<Record<TipoSalidaHuevo, { panales: string; sueltos: string }>> = {};
    for (const c of CALIDADES_VENTA_HUEVO) {
      const actual = systemSaldoMap.get(c.key) ?? 0;
      const pos = Math.max(0, Math.round(actual));
      initial[c.key] = {
        panales: String(Math.floor(pos / huevosPorPanal)),
        sueltos: String(pos % huevosPorPanal),
      };
    }
    setConteoInputs(initial);
    setAjusteMotivo('error_conteo');
    setAjusteNotas('');
    setAjusteError(null);
    setShowAllCalidadesAjuste(false);
    setShowAjusteForm(true);
  };

  const pendingConteoDiffs = useMemo(() => {
    const entries = calidadesParaConteo.map((c) => {
      const val = conteoInputs[c.key];
      const saldoSistemaHuevos = systemSaldoMap.get(c.key) ?? 0;
      const pos = Math.max(0, Math.round(saldoSistemaHuevos));
      return {
        calidad: c.key,
        panales: val ? Number(val.panales) : Math.floor(pos / huevosPorPanal),
        sueltos: val ? Number(val.sueltos) : pos % huevosPorPanal,
        saldoSistemaHuevos,
      };
    });
    return computePhysicalCountDifferences(entries, huevosPorPanal);
  }, [calidadesParaConteo, conteoInputs, huevosPorPanal, systemSaldoMap]);

  const handleGuardarAjuste = async (e: React.FormEvent) => {
    e.preventDefault();
    if (savingAjuste) return;
    setAjusteError(null);
    if (fecha > hoy) {
      setAjusteError('No puedes registrar un ajuste en una fecha futura.');
      return;
    }
    if (pendingConteoDiffs.length === 0) {
      setAjusteError(
        'El conteo físico coincide con el saldo del sistema en todas las calidades; no hay diferencias que ajustar.'
      );
      return;
    }

    setSavingAjuste(true);
    try {
      const nowIso = new Date().toISOString();
      for (const diff of pendingConteoDiffs) {
        const nuevo: AjusteBodegaHuevo = {
          id: generateUUID(),
          granjaId,
          dispositivoId,
          creadoEn: nowIso,
          actualizadoEn: nextHlc(dispositivoId),
          eliminadoEn: null,
          autor: `${activeUser.nombre} (${activeUser.rol})`,
          fecha,
          calidad: diff.calidad,
          saldoSistemaHuevos: diff.saldoSistemaHuevos,
          conteoFisicoHuevos: diff.conteoFisicoHuevos,
          diferenciaHuevos: diff.diferenciaHuevos,
          motivo: ajusteMotivo,
          notas: ajusteNotas.trim() || 'Ajuste de bodega por conteo físico',
        };
        await onSaveAjuste(nuevo);
      }
      setShowAjusteForm(false);
      setAjusteNotas('');
    } finally {
      setSavingAjuste(false);
    }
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
          <h1 className={`text-xl ${FARM_UI.headingText}`}>
            Bodega de huevo (toda la granja)
          </h1>
          <p className={FARM_UI.helperText}>
            Suma diaria de todos los lotes activos · Descuento automático PEPS (más antiguo primero)
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <HelpButton
            title="Bodega única de huevo"
            body={
              isAdmin
                ? 'Aquí se junta todo el huevo clasificado de todos los lotes activos de la granja. Todas las ventas salen de esta bodega única en panales y huevos sueltos, descontando automáticamente primero el lote más antiguo (PEPS).'
                : 'Aquí se junta todo el huevo clasificado de todos los lotes activos de la granja en panales y huevos sueltos. Los despachos y salidas registradas por administración se descuentan automáticamente del inventario.'
            }
          />
          <button
            type="button"
            onClick={onOpenCierreDia}
            className={`${FARM_UI.btnSecondary} !min-h-[44px] px-4 text-sm`}
          >
            <CalendarCheck className="h-4 w-4 text-[#1F4A2A] dark:text-[#7CD481]" strokeWidth={2} />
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
            className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full border border-[#E8D9B8] bg-[#FFF8EC] text-[#2B1D10] hover:bg-[#F5EBD6] dark:border-[#4A3625] dark:bg-[#312317] dark:text-[#FFF8EC]"
            aria-label="Día anterior"
          >
            <ChevronLeft className="h-5 w-5" strokeWidth={2} />
          </button>
          <input
            type="date"
            max={hoy}
            value={fecha}
            onChange={(e) => e.target.value && setFecha(e.target.value)}
            className={`${FARM_UI.input} w-auto !min-h-[44px] px-3 text-sm font-bold tabular-nums`}
          />
          <button
            type="button"
            disabled={fecha >= hoy}
            onClick={() => setFecha(addDaysISO(fecha, 1))}
            className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full border border-[#E8D9B8] bg-[#FFF8EC] text-[#2B1D10] hover:bg-[#F5EBD6] disabled:opacity-40 dark:border-[#4A3625] dark:bg-[#312317] dark:text-[#FFF8EC]"
            aria-label="Día siguiente"
          >
            <ChevronRight className="h-5 w-5" strokeWidth={2} />
          </button>
        </div>

        <div className="inline-flex rounded-full border border-[#E8D9B8] bg-[#FFFFFF] p-1 dark:border-[#4A3625] dark:bg-[#312317]">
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
              className={`min-h-[44px] rounded-full px-3.5 text-[13px] font-bold transition-colors ${
                modoVista === id
                  ? 'bg-[#1F4A2A] text-white dark:bg-[#2B6A3B]'
                  : 'text-[#5E4630] dark:text-[#DFCEB4]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* Alertas: Espera de descarga completa o saldos negativos */}
      {!isBodegaSyncReady ? (
        <div className={`${FARM_UI.alertWarning} flex items-center gap-2.5 p-4 text-[13px]`}>
          <RefreshCw className="h-4 w-4 shrink-0 animate-spin" strokeWidth={2} />
          <div>
            <p className="font-extrabold">Actualizando datos…</p>
            <p className="mt-0.5">
              Esperando completar la descarga completa desde el servidor antes de validar saldos.
            </p>
          </div>
        </div>
      ) : (
        bodega.calidadesNegativas.length > 0 && (
          <div className={`${FARM_UI.alertDanger} border-2 p-4 text-[13px]`}>
            <p className="flex items-center gap-2 font-extrabold">
              <AlertTriangle className="h-4 w-4 shrink-0" strokeWidth={2} />
              Calidades con saldo negativo en bodega
            </p>
            <p className="mt-1">
              {bodega.calidadesNegativas
                .map((c) => `${c.label}: ${fmt(c.saldo)}`)
                .join(' · ')}{' '}
              — Verifica si falta clasificar huevos o realiza un ajuste por conteo físico.
            </p>
          </div>
        )
      )}

      {bodega.huevosEnvejecidos.length > 0 && (
        <div className={`${FARM_UI.alertWarning} p-4 text-[13px]`}>
          <p className="flex items-center gap-2 font-extrabold">
            <AlertTriangle className="h-4 w-4 shrink-0" strokeWidth={2} />
            Huevos con más de {diasAlertaVejezHuevo} días en bodega (
            {isAdmin ? 'priorizar venta' : 'priorizar despacho'})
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
          <p className="text-[13px] font-bold text-[#5E4630] dark:text-[#DFCEB4]">Saldo actual bodega</p>
          <p className="font-display mt-1 text-lg font-extrabold text-[#2E7D32] tabular-nums dark:text-[#7CD481]">
            {fmt(bodega.totalSaldoActualHuevos, false)}
          </p>
          <p className={`mt-0.5 ${FARM_UI.helperText} tabular-nums`}>
            {formatInteger(bodega.totalSaldoActualHuevos)} huevos totales
          </p>
        </div>

        <div className={`${FARM_UI.card} p-4`}>
          <p className="text-[13px] font-bold text-[#5E4630] dark:text-[#DFCEB4]">Saldo anterior</p>
          <p className="font-display mt-1 text-lg font-extrabold text-[#2B1D10] tabular-nums dark:text-[#FFF8EC]">
            {fmt(dia.totalSaldoInicial, false)}
          </p>
          <p className={`mt-0.5 ${FARM_UI.helperText} tabular-nums`}>
            {formatInteger(dia.totalSaldoInicial)} huevos
          </p>
        </div>

        <div className={`${FARM_UI.card} p-4`}>
          <p className="text-[13px] font-bold text-[#5E4630] dark:text-[#DFCEB4]">Entra hoy (todos los lotes)</p>
          <p className="font-display mt-1 text-lg font-extrabold text-[#2E7D32] tabular-nums dark:text-[#7CD481]">
            +{fmt(dia.totalEntra, false)}
          </p>
          <p className={`mt-0.5 ${FARM_UI.helperText} tabular-nums`}>
            {formatInteger(dia.totalEntra)} huevos clasificados
          </p>
        </div>

        <div className={`${FARM_UI.card} p-4`}>
          <p className="text-[13px] font-bold text-[#5E4630] dark:text-[#DFCEB4]">
            {isAdmin ? 'Salidas hoy (ventas + otras)' : 'Salidas de bodega hoy'}
          </p>
          <p className="font-display mt-1 text-lg font-extrabold text-[#B3261E] tabular-nums dark:text-[#F27C74]">
            -{fmt(dia.totalVendido + dia.totalOtrasSalidas, false)}
          </p>
          <p className={`mt-0.5 ${FARM_UI.helperText} tabular-nums`}>
            {isAdmin
              ? `Vendidos: ${formatInteger(dia.totalVendido)} huevos · Otras: ${formatInteger(dia.totalOtrasSalidas)} huevos`
              : `Despachados: ${formatInteger(dia.totalVendido + dia.totalOtrasSalidas)} huevos`}
          </p>
        </div>
      </div>

      {/* Acciones rápidas de bodega */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-3">
          {isAdmin && (
            <>
              <button
                type="button"
                onClick={onOpenNuevaVenta}
                className={FARM_UI.btnMoney}
              >
                <Banknote className="h-6 w-6 shrink-0" strokeWidth={2} />
                <span>Vender huevos</span>
              </button>
              <button
                type="button"
                onClick={onOpenOtraSalida}
                className={FARM_UI.btnMoneyOutline}
              >
                <ArrowUpRight className="h-6 w-6 shrink-0" strokeWidth={2} />
                <span>Salida sin venta</span>
              </button>
            </>
          )}
          {isAdmin && (
            <button
              type="button"
              onClick={() => {
                if (!showAjusteForm) openConteoFisicoForm();
                else setShowAjusteForm(false);
              }}
              className={FARM_UI.btnSecondary}
            >
              <ClipboardCheck className="h-5 w-5 text-[#1F4A2A] dark:text-[#7CD481]" strokeWidth={2} />
              Ajuste de bodega por conteo físico
            </button>
          )}
        </div>

        <label className="inline-flex min-h-[44px] cursor-pointer items-center gap-2 text-[13px] font-bold text-[#5E4630] dark:text-[#DFCEB4]">
          <input
            type="checkbox"
            checked={showSoloConMovimiento}
            onChange={(e) => setShowSoloConMovimiento(e.target.checked)}
            className="h-5 w-5 accent-[#1F4A2A]"
          />
          Ocultar calidades en cero
        </label>
      </div>

      {/* Formulario Ajuste de Bodega por Conteo Físico (Admin) */}
      {isAdmin && showAjusteForm && (
        <form onSubmit={handleGuardarAjuste} className={`${FARM_UI.card} border-2 border-[#1F4A2A] p-4 sm:p-5`}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className={`text-base ${FARM_UI.headingText}`}>
                Ajuste de bodega por conteo físico ({formatDateCO(fecha)})
              </h2>
              <p className={FARM_UI.helperText}>
                Cuenta cuántos panales y huevos sueltos hay realmente por calidad. Se crea un ajuste auditado en el historial sin borrar ni cambiar registros anteriores.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowAllCalidadesAjuste((v) => !v)}
              className={`${FARM_UI.btnSecondary} !min-h-[40px] px-3 text-xs`}
            >
              {showAllCalidadesAjuste ? 'Solo calidades activas' : 'Mostrar todas las calidades'}
            </button>
          </div>

          {ajusteError && (
            <div className={`${FARM_UI.alertDanger} mt-3 p-3 text-[13px] font-bold`}>
              {ajusteError}
            </div>
          )}

          <div className="mt-4 divide-y divide-[#E8D9B8] rounded-2xl border border-[#E8D9B8] bg-[#FFFDF7] dark:divide-[#4A3625] dark:border-[#4A3625] dark:bg-[#1A120B]">
            {calidadesParaConteo.map((c) => {
              const sistema = systemSaldoMap.get(c.key) ?? 0;
              const pos = Math.max(0, Math.round(sistema));
              const input = conteoInputs[c.key] ?? {
                panales: String(Math.floor(pos / huevosPorPanal)),
                sueltos: String(pos % huevosPorPanal),
              };
              const fisicoHuevos =
                Math.max(0, Math.round(Number(input.panales) || 0)) * huevosPorPanal +
                Math.max(0, Math.round(Number(input.sueltos) || 0));
              const diff = fisicoHuevos - sistema;

              return (
                <div
                  key={c.key}
                  className="grid grid-cols-1 items-center gap-3 px-3.5 py-3 sm:grid-cols-12"
                >
                  <div className="sm:col-span-4">
                    <p className="font-bold text-[#2B1D10] dark:text-[#FFF8EC]">{c.label}</p>
                    <p className="text-xs text-[#5E4630] tabular-nums dark:text-[#DFCEB4]">
                      Sistema: <strong>{fmt(sistema)}</strong>
                    </p>
                  </div>

                  <div className="grid grid-cols-2 gap-2 sm:col-span-5">
                    <div>
                      <label className="block text-[11px] font-bold text-[#5E4630] dark:text-[#DFCEB4]">
                        Panales ({huevosPorPanal})
                      </label>
                      <input
                        type="number"
                        inputMode="numeric"
                        min={0}
                        value={input.panales}
                        onChange={(e) =>
                          setConteoInputs((prev) => ({
                            ...prev,
                            [c.key]: { ...input, panales: e.target.value },
                          }))
                        }
                        className={`${FARM_UI.input} mt-0.5 !min-h-[42px] px-2.5 text-sm font-bold tabular-nums`}
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-[#5E4630] dark:text-[#DFCEB4]">
                        Huevos sueltos
                      </label>
                      <input
                        type="number"
                        inputMode="numeric"
                        min={0}
                        value={input.sueltos}
                        onChange={(e) =>
                          setConteoInputs((prev) => ({
                            ...prev,
                            [c.key]: { ...input, sueltos: e.target.value },
                          }))
                        }
                        className={`${FARM_UI.input} mt-0.5 !min-h-[42px] px-2.5 text-sm font-bold tabular-nums`}
                      />
                    </div>
                  </div>

                  <div className="sm:col-span-3 sm:text-right">
                    <span className="block text-[11px] font-bold text-[#5E4630] dark:text-[#DFCEB4]">
                      Diferencia
                    </span>
                    <span
                      className={`text-sm font-extrabold tabular-nums ${
                        diff < 0
                          ? 'text-[#B3261E] dark:text-[#F27C74]'
                          : diff > 0
                          ? 'text-[#2E7D32] dark:text-[#7CD481]'
                          : 'text-[#5E4630] dark:text-[#DFCEB4]'
                      }`}
                    >
                      {diff > 0 ? '+' : ''}
                      {diff === 0 ? 'Sin cambio' : fmt(diff)}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-[13px] font-bold text-[#5E4630] dark:text-[#DFCEB4]">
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

            <div>
              <label className="block text-[13px] font-bold text-[#5E4630] dark:text-[#DFCEB4]">
                Observación (opcional)
              </label>
              <input
                type="text"
                value={ajusteNotas}
                onChange={(e) => setAjusteNotas(e.target.value)}
                placeholder="Ej. Conteo físico de bodega"
                className={`${FARM_UI.input} mt-1`}
              />
            </div>
          </div>

          <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
            <span className={`text-xs font-bold ${FARM_UI.helperText}`}>
              {pendingConteoDiffs.length === 0
                ? 'Ninguna calidad tiene diferencia todavía.'
                : `${pendingConteoDiffs.length} calidad(es) se ajustarán en el historial.`}
            </span>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                disabled={savingAjuste}
                onClick={() => setShowAjusteForm(false)}
                className={FARM_UI.btnSecondary}
              >
                Cancelar
              </button>
              <button type="submit" disabled={savingAjuste} className={FARM_UI.btnPrimary}>
                <Plus className="h-4 w-4" strokeWidth={2} />
                {savingAjuste ? 'Guardando…' : 'Guardar ajuste auditado'}
              </button>
            </div>
          </div>
        </form>
      )}

      {/* Tabla principal de Bodega Única */}
      <div className={FARM_UI.card}>
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E8D9B8] px-4 py-3 dark:border-[#4A3625]">
          <div className="flex items-center gap-2">
            <Egg className="h-5 w-5 text-[#F2A81D]" strokeWidth={2} />
            <h2 className="font-display text-sm font-extrabold text-[#2B1D10] dark:text-[#FFF8EC]">
              Saldo por calidad · {formatDateCO(fecha)}
            </h2>
          </div>
          <span className={FARM_UI.helperText}>
            Toca &ldquo;lote(s)&rdquo; en Entra hoy para ver cuánto aportó cada lote
          </span>
        </div>

        {rowsVisibles.length === 0 ? (
          <div className="flex flex-col items-center p-8 text-center text-[13px] text-[#5E4630] dark:text-[#DFCEB4]">
            <HenNestIllustration className="h-24 w-32" />
            <p className="mt-2 font-bold text-[#2B1D10] dark:text-[#FFF8EC]">
              Aún no hay movimientos de huevo en bodega para este día
            </p>
            <p className="mt-1 max-w-md">
              Clasifica los huevos recogidos en &ldquo;Registrar&rdquo; de cada lote para verlos sumados aquí automáticamente.
            </p>
          </div>
        ) : (
          <HorizontalScrollTable className="pt-2">
            <table className="w-full border-collapse text-left text-[13px]">
              <thead>
                <tr className="border-b border-[#E8D9B8] bg-[#FFFDF7] text-[#5E4630] dark:border-[#4A3625] dark:bg-[#312317] dark:text-[#DFCEB4]">
                  <th className="px-3 py-3 font-semibold">Calidad</th>
                  <th className="px-3 py-3 text-right font-semibold">Saldo anterior</th>
                  <th className="px-3 py-3 text-right font-semibold">Entra hoy</th>
                  {isAdmin ? (
                    <>
                      <th className="px-3 py-3 text-right font-semibold">Vendido</th>
                      <th className="px-3 py-3 text-right font-semibold">Salidas sin venta</th>
                    </>
                  ) : (
                    <th className="px-3 py-3 text-right font-semibold">Salidas</th>
                  )}
                  <th className="px-3 py-3 text-right font-semibold">Ajustes</th>
                  <th className="px-3 py-3 text-right font-semibold">Saldo actual</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E8D9B8] dark:divide-[#4A3625]">
                {rowsVisibles.map((r) => {
                  const isExp = expandedCalidad === r.calidad;
                  return (
                    <React.Fragment key={r.calidad}>
                      <tr className="hover:bg-[#FFF8EC]/60 dark:hover:bg-[#312317]/60">
                        <td className="px-3 py-2.5 font-semibold">
                          <div className="flex items-center gap-2">
                            <QualityEggChip calidad={r.calidad} compact />
                          </div>
                        </td>
                        <td className="px-3 py-2.5 text-right tabular-nums">
                          {r.saldoInicial === 0 ? '0' : fmt(r.saldoInicial)}
                        </td>
                        <td className="px-3 py-2.5 text-right tabular-nums">
                          {r.entraHoy > 0 ? (
                            <div className="inline-flex flex-col items-end">
                              <span className="font-bold text-[#2E7D32] dark:text-[#7CD481]">
                                +{fmt(r.entraHoy)}
                              </span>
                              {r.detallePorLote.length > 0 && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setExpandedCalidad(isExp ? null : r.calidad)
                                  }
                                  className="mt-0.5 inline-flex min-h-[44px] items-center gap-0.5 text-[13px] font-bold text-[#1F4A2A] hover:underline dark:text-[#7CD481]"
                                >
                                  {r.detallePorLote.length} lote(s)
                                  {isExp ? (
                                    <ChevronUp className="h-3.5 w-3.5" strokeWidth={2} />
                                  ) : (
                                    <ChevronDown className="h-3.5 w-3.5" strokeWidth={2} />
                                  )}
                                </button>
                              )}
                            </div>
                          ) : (
                            '0'
                          )}
                        </td>
                        {isAdmin ? (
                          <>
                            <td className="px-3 py-2.5 text-right tabular-nums">
                              {r.vendidoHoy > 0 ? fmt(r.vendidoHoy) : '0'}
                            </td>
                            <td className="px-3 py-2.5 text-right tabular-nums">
                              {r.otrasSalidasHoy > 0 ? fmt(r.otrasSalidasHoy) : '0'}
                            </td>
                          </>
                        ) : (
                          <td className="px-3 py-2.5 text-right tabular-nums">
                            {r.vendidoHoy + r.otrasSalidasHoy > 0
                              ? fmt(r.vendidoHoy + r.otrasSalidasHoy)
                              : '0'}
                          </td>
                        )}
                        <td className="px-3 py-2.5 text-right tabular-nums">
                          {r.ajustesHoy !== 0 ? (
                            <span
                              className={
                                r.ajustesHoy < 0
                                  ? 'font-bold text-[#B3261E] dark:text-[#F27C74]'
                                  : 'font-bold text-[#2E7D32] dark:text-[#7CD481]'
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
                          className={`px-3 py-2.5 text-right font-extrabold tabular-nums ${
                            r.saldoFinal < 0
                              ? 'text-[#B3261E] dark:text-[#F27C74]'
                              : r.saldoFinal > 0
                              ? 'text-[#2E7D32] dark:text-[#7CD481]'
                              : ''
                          }`}
                        >
                          <div>{fmt(r.saldoFinal)}</div>
                        </td>
                      </tr>
                      {isExp && r.detallePorLote.length > 0 && (
                        <tr className="bg-[#FFFDF7] dark:bg-[#312317]/80">
                          <td colSpan={isAdmin ? 7 : 6} className="px-4 py-2.5">
                            <div className="flex flex-wrap items-center gap-2 text-[13px]">
                              <span className="font-bold text-[#5E4630] dark:text-[#DFCEB4]">
                                Entrada del día por lote ({r.label}):
                              </span>
                              {r.detallePorLote.map((det) => (
                                <span
                                  key={det.loteId}
                                  className="rounded-full border border-[#E8D9B8] bg-[#FFFFFF] px-3 py-1 font-bold text-[#2B1D10] tabular-nums dark:border-[#4A3625] dark:bg-[#261B12] dark:text-[#FFF8EC]"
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
          </HorizontalScrollTable>
        )}
      </div>

      {/* Historial de ajustes físicos */}
      {ajustesActivos.length > 0 && (
        <div className={FARM_UI.card}>
          <div className="border-b border-[#E8D9B8] px-4 py-3 dark:border-[#4A3625]">
            <h3 className="font-display text-sm font-extrabold text-[#2B1D10] dark:text-[#FFF8EC]">
              Ajustes físicos de inventario ({ajustesActivos.length})
            </h3>
          </div>
          <div className="divide-y divide-[#E8D9B8] px-4 dark:divide-[#4A3625]">
            {ajustesActivos.slice(0, 15).map((a) => (
              <div key={a.id} className="flex items-center justify-between gap-2 py-3 text-[13px]">
                <div className="min-w-0">
                  <p className="font-bold text-[#2B1D10] dark:text-[#FFF8EC]">
                    {formatDateCO(a.fecha)} · {getCalidadLabel(a.calidad)} ·{' '}
                    <span
                      className={
                        a.diferenciaHuevos < 0
                          ? 'text-[#B3261E] dark:text-[#F27C74]'
                          : 'text-[#2E7D32] dark:text-[#7CD481]'
                      }
                    >
                      {a.diferenciaHuevos > 0 ? '+' : ''}
                      {fmt(a.diferenciaHuevos)}
                    </span>
                  </p>
                  <p className={FARM_UI.helperText}>
                    {MOTIVO_AJUSTE_LABELS[a.motivo]} · Sistema: {formatInteger(a.saldoSistemaHuevos)} huevos →
                    Físico: {formatInteger(a.conteoFisicoHuevos)} huevos
                    {a.notas ? ` · ${a.notas}` : ''}
                  </p>
                  {formatRegistroAutoria(a, historialPorRegistro?.[a.id]) && (
                    <p className={FARM_UI.helperText}>
                      {formatRegistroAutoria(a, historialPorRegistro?.[a.id])}
                    </p>
                  )}
                </div>
                {isAdmin && (
                  <button
                    type="button"
                    onClick={() => setDeleteAjusteId(a.id)}
                    className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full text-[#B3261E] hover:bg-[#FDECEB] dark:text-[#F27C74] dark:hover:bg-[#4A1D19]"
                    aria-label="Eliminar ajuste"
                  >
                    <Trash2 className="h-4 w-4" strokeWidth={2} />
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
