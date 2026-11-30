import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CalendarCheck,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Copy,
  Lock,
  MessageCircle,
  Share2,
  Trash2,
} from 'lucide-react';
import { FARM_UI } from '../../theme/farmTheme';
import {
  AjusteBodegaHuevo,
  CierreDiaBodega,
  ClasificacionHuevoDiaria,
  CobroAbono,
  GuiaGeneticaCustom,
  Lote,
  MetodoProyeccionManana,
  MovimientoConcentrado,
  OtraSalidaHuevo,
  PedidoHuevo,
  ProductoConcentrado,
  RecogidaHuevo,
  RegistroAlimentoDia,
  RegistroDiarioLevante,
  RegistroDiarioProduccion,
  SalidaHuevo,
  TipoSalidaHuevo,
  UserProfile,
  VentaHuevo,
} from '../../types/farm';
import {
  buildCierreWhatsAppText,
  computeBodegaEstado,
  computeBodegaParaManana,
  computeCierresEstado,
  computeConcentradoEstado,
  computeVentasEstado,
} from '../../utils/calculations';
import {
  addDaysISO,
  formatCOP,
  formatDateCO,
  formatInteger,
  formatPanalesYHuevos,
  todayISO,
} from '../../utils/formatters';
import { generateUUID, nextHlc } from '../../utils/hlc';
import { ConfirmModal } from '../ui/ConfirmModal';
import { QualityEggChip } from '../ui/FarmIllustrations';
import { HelpButton } from '../ui/TutorialModal';

interface CierreDiaViewProps {
  granjaId: string;
  granjaNombre: string;
  dispositivoId: string;
  activeUser: UserProfile;
  lotes: Lote[];
  registrosLevante: RegistroDiarioLevante[];
  registrosProduccion: RegistroDiarioProduccion[];
  clasificaciones: ClasificacionHuevoDiaria[];
  recogidasHuevo?: RecogidaHuevo[];
  ventasHuevo: VentaHuevo[];
  otrasSalidas: OtraSalidaHuevo[];
  ajustesBodega: AjusteBodegaHuevo[];
  legacySalidas: SalidaHuevo[];
  cobrosAbono: CobroAbono[];
  cierresDia: CierreDiaBodega[];
  pedidosHuevo: PedidoHuevo[];
  guiasCustom: GuiaGeneticaCustom[];
  productosConcentrado?: ProductoConcentrado[];
  movimientosConcentrado?: MovimientoConcentrado[];
  registrosAlimentoDia?: RegistroAlimentoDia[];
  huevosPorPanal: number;
  diasAlertaVejezHuevo: number;
  metodoProyeccionManana: MetodoProyeccionManana;
  onSaveCierre: (cierre: CierreDiaBodega) => Promise<void>;
  onDeleteCierre?: (cierreId: string) => Promise<void>;
  onOpenUserSwitch?: () => void;
  onGoToRegister: () => void;
  onGoToBodega: () => void;
}

export const CierreDiaView: React.FC<CierreDiaViewProps> = ({
  granjaId,
  granjaNombre,
  dispositivoId,
  activeUser,
  lotes,
  registrosLevante,
  registrosProduccion,
  clasificaciones,
  recogidasHuevo = [],
  ventasHuevo,
  otrasSalidas,
  ajustesBodega,
  legacySalidas,
  cobrosAbono,
  cierresDia,
  pedidosHuevo,
  guiasCustom,
  productosConcentrado = [],
  movimientosConcentrado = [],
  registrosAlimentoDia = [],
  huevosPorPanal,
  diasAlertaVejezHuevo,
  metodoProyeccionManana,
  onSaveCierre,
  onDeleteCierre,
  onGoToRegister,
  onGoToBodega,
}) => {
  const isAdmin = activeUser.rol === 'Administrador';
  const hoy = todayISO();
  const [fecha, setFecha] = useState(hoy);
  const [confirmDeleteCierre, setConfirmDeleteCierre] = useState(false);
  const [notas, setNotas] = useState('');
  const [copiedMsg, setCopiedMsg] = useState(false);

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

  const cierreEstado = useMemo(
    () =>
      computeCierresEstado(
        fecha,
        bodega,
        lotes,
        registrosProduccion,
        clasificaciones,
        ventasHuevo,
        cobrosAbono,
        cierresDia,
        hoy,
        recogidasHuevo
      ),
    [
      fecha,
      bodega,
      lotes,
      registrosProduccion,
      clasificaciones,
      ventasHuevo,
      cobrosAbono,
      cierresDia,
      hoy,
      recogidasHuevo,
    ]
  );

  const bodegaManana = useMemo(
    () =>
      computeBodegaParaManana(
        fecha,
        bodega,
        lotes,
        registrosLevante,
        registrosProduccion,
        clasificaciones,
        pedidosHuevo,
        guiasCustom,
        metodoProyeccionManana,
        huevosPorPanal
      ),
    [
      fecha,
      bodega,
      lotes,
      registrosLevante,
      registrosProduccion,
      clasificaciones,
      pedidosHuevo,
      guiasCustom,
      metodoProyeccionManana,
      huevosPorPanal,
    ]
  );

  const r = cierreEstado.resumenDia;
  const rowsCalidad = r.porCalidad.filter(
    (c) =>
      c.saldoInicial !== 0 ||
      c.entraHoy !== 0 ||
      c.vendidoHoy !== 0 ||
      c.otrasSalidasHoy !== 0 ||
      c.ajustesHoy !== 0 ||
      c.saldoFinal !== 0
  );

  const whatsAppText = useMemo(
    () => buildCierreWhatsAppText(granjaNombre, cierreEstado, bodegaManana, huevosPorPanal),
    [granjaNombre, cierreEstado, bodegaManana, huevosPorPanal]
  );
  const whatsAppHref = `https://wa.me/?text=${encodeURIComponent(whatsAppText)}`;

  const handleConfirmarCierre = async (targetFecha: string) => {
    const targetBodegaDia =
      bodega.dias.find((d) => d.fecha === targetFecha) ??
      computeBodegaEstado(
        lotes,
        clasificaciones,
        ventasHuevo,
        otrasSalidas,
        ajustesBodega,
        legacySalidas,
        targetFecha,
        diasAlertaVejezHuevo,
        cobrosAbono,
        recogidasHuevo
      ).diaSeleccionado;

    const existing = cierresDia.find((c) => !c.eliminadoEn && c.fecha === targetFecha);
    const ventasEstadoTarget = computeVentasEstado(ventasHuevo, cobrosAbono, targetFecha);
    const porCobrarTarget = ventasEstadoTarget
      .filter((v) => v.raw.fecha === targetFecha)
      .reduce((acc, v) => acc + v.saldoPorCobrarCOP, 0);

    const saldoFinalPorCalidad: Partial<Record<TipoSalidaHuevo, number>> = {};
    for (const c of targetBodegaDia.porCalidad) {
      saldoFinalPorCalidad[c.calidad] = c.saldoFinal;
    }

    let saldoConcentradoPorProducto: CierreDiaBodega['saldoConcentradoPorProducto'] | undefined;
    if (productosConcentrado.length > 0) {
      const concEstado = computeConcentradoEstado(
        productosConcentrado,
        movimientosConcentrado,
        registrosLevante,
        registrosProduccion,
        lotes,
        targetFecha,
        registrosAlimentoDia
      );
      const mapConc: NonNullable<CierreDiaBodega['saldoConcentradoPorProducto']> = {};
      for (const p of concEstado.productos) {
        mapConc[p.producto.id] = {
          kg: Number(p.saldoKg.toFixed(2)),
          bultos: Number(p.saldoBultos.toFixed(3)),
        };
      }
      saldoConcentradoPorProducto = mapConc;
    }

    const record: CierreDiaBodega = {
      id: existing ? existing.id : generateUUID(),
      granjaId,
      dispositivoId,
      creadoEn: existing ? existing.creadoEn : new Date().toISOString(),
      actualizadoEn: nextHlc(dispositivoId),
      eliminadoEn: null,
      autor: `${activeUser.nombre} (${activeUser.rol})`,
      fecha: targetFecha,
      confirmado: true,
      confirmadoPor: activeUser.nombre,
      confirmadoEn: new Date().toISOString(),
      sinVentas: targetBodegaDia.sinVentas,
      saldoInicialHuevos: targetBodegaDia.totalSaldoInicial,
      entraHoyHuevos: targetBodegaDia.totalEntra,
      vendidoHoyHuevos: targetBodegaDia.totalVendido,
      otrasSalidasHoyHuevos: targetBodegaDia.totalOtrasSalidas,
      ajustesHoyHuevos: targetBodegaDia.totalAjustes,
      saldoFinalHuevos: targetBodegaDia.totalSaldoFinal,
      saldoFinalPorCalidad,
      saldoConcentradoPorProducto,
      vendidoCOP: targetBodegaDia.vendidoCOP,
      ingresadoCOP: targetBodegaDia.ingresadoCOP,
      porCobrarCOP: porCobrarTarget,
      notas: targetFecha === fecha ? notas.trim() || existing?.notas || '' : existing?.notas || 'Cierre confirmado',
    };
    await onSaveCierre(record);
  };

  const handleCopyText = async () => {
    try {
      await navigator.clipboard?.writeText(whatsAppText);
      setCopiedMsg(true);
      setTimeout(() => setCopiedMsg(false), 2500);
    } catch {
      // Ignorar si no hay permisos de portapapeles
    }
  };

  const handleNativeShare = async () => {
    if (navigator.share) {
      try {
        await navigator.share({
          title: `Cierre ${granjaNombre} ${formatDateCO(fecha)}`,
          text: whatsAppText,
        });
      } catch {
        // Usuario canceló
      }
    }
  };

  return (
    <div className="space-y-4">
      {/* Cabecera */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-xl font-extrabold text-[#3B2314] dark:text-[#FFF4E2]">
            Cierre del día · Bodega única
          </h1>
          <p className="text-xs text-[#6B4A2E] dark:text-[#DFC5A6]">
            Saldo inicial + entra hoy − vendido − otras salidas = saldo final que pasa a mañana
          </p>
        </div>
        <HelpButton
          title="Cierre del día"
          body="Revisa todo lo que entró de los lotes, lo que salió en ventas y lo que queda en bodega para mañana. Si un día no hubo ventas, igual puedes confirmarlo para dejar el saldo listo para el día siguiente."
        />
      </div>

      {/* Selector de fecha */}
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

        <div className="flex items-center gap-2">
          {cierreEstado.cierreGuardado?.confirmado ? (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#EDF5E6] px-3.5 py-1.5 text-xs font-extrabold text-[#3F6B23] dark:bg-[#233818] dark:text-[#B9E29A]">
              <CheckCircle2 className="h-4 w-4" strokeWidth={2.25} />
              Cierre confirmado ({cierreEstado.cierreGuardado.confirmadoPor})
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#FEF4DA] px-3.5 py-1.5 text-xs font-extrabold text-[#6B4200] dark:bg-[#473317] dark:text-[#FCE09A]">
              Pendiente de confirmar
            </span>
          )}
        </div>
      </div>

      {/* Días anteriores sin cierre confirmado (Auto-cierre) */}
      {cierreEstado.diasSinCierreConfirmado.length > 0 && (
        <div className="rounded-[20px] border border-[#F2A81D] bg-[#FEF4DA] p-4 text-xs text-[#3B2314] dark:border-[#F7BC46] dark:bg-[#473317] dark:text-[#FFF4E2]">
          <p className="flex items-center gap-2 font-extrabold">
            <AlertTriangle className="h-4 w-4 shrink-0 text-[#B87B0C] dark:text-[#F7BC46]" strokeWidth={2.25} />
            Día(s) sin cierre confirmado (el saldo ya pasó automáticamente)
          </p>
          <div className="mt-2 space-y-2">
            {cierreEstado.diasSinCierreConfirmado.slice(0, 5).map((d) => (
              <div
                key={d.fecha}
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#DCC3A1] bg-[#FFFDF7] px-3 py-2 dark:border-[#5C402D] dark:bg-[#33231A]"
              >
                <div>
                  <strong className="tabular-nums-mono">{formatDateCO(d.fecha)}</strong> · Entra:{' '}
                  {formatInteger(d.entraHuevos)} h. · Vendido: {formatInteger(d.vendidoHuevos)} h. ·
                  Queda: {formatPanalesYHuevos(d.saldoFinalHuevos, huevosPorPanal)}
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setFecha(d.fecha)}
                    className="font-bold text-[#6B4A2E] underline dark:text-[#DFC5A6]"
                  >
                    Ver
                  </button>
                  {isAdmin && (
                    <button
                      type="button"
                      onClick={() => handleConfirmarCierre(d.fecha)}
                      className={`${FARM_UI.btnSuccess} min-h-[36px] px-3 text-xs`}
                    >
                      Confirmar
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Aviso si algún lote tiene huevos producidos sin clasificar ese día */}
      {cierreEstado.lotesSinClasificar.length > 0 && (
        <div className="rounded-[20px] border-2 border-[#C8372D] bg-[#FDECEA] p-4 text-xs text-[#6A1B16] dark:border-[#E66358] dark:bg-[#49201C] dark:text-[#FFDAD6]">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="flex items-center gap-2 font-extrabold">
                <AlertTriangle className="h-4 w-4 shrink-0" strokeWidth={2.25} />
                Hay huevo recogido sin clasificar en {formatDateCO(fecha)}
              </p>
              <ul className="mt-1 list-disc pl-5">
                {cierreEstado.lotesSinClasificar.map((l) => (
                  <li key={l.loteId}>
                    <strong>{l.numeroLote}</strong>: {formatInteger(l.sinClasificar)} huevos sin
                    clasificar (producidos {formatInteger(l.huevosProducidos)}, clasificados{' '}
                    {formatInteger(l.totalClasificado)}).
                  </li>
                ))}
              </ul>
            </div>
            <button
              type="button"
              onClick={onGoToRegister}
              className="rounded-full bg-[#C8372D] px-4 py-2 text-xs font-extrabold text-white"
            >
              Ir a clasificar
            </button>
          </div>
        </div>
      )}

      {/* Resumen de fórmula del día */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        <div className={`${FARM_UI.card} p-3.5`}>
          <p className="text-[11px] font-bold text-[#6B4A2E] dark:text-[#DFC5A6]">Saldo inicial</p>
          <p className="font-display mt-1 text-base font-extrabold tabular-nums-mono">
            {formatPanalesYHuevos(r.totalSaldoInicial, huevosPorPanal, 'panales', false)}
          </p>
          <p className="text-[11px] text-[#6B4A2E] tabular-nums-mono dark:text-[#DFC5A6]">
            {formatInteger(r.totalSaldoInicial)} h.
          </p>
        </div>
        <div className={`${FARM_UI.card} p-3.5`}>
          <p className="text-[11px] font-bold text-[#6B4A2E] dark:text-[#DFC5A6]">(+) Entra hoy</p>
          <p className="font-display mt-1 text-base font-extrabold text-[#3F6B23] tabular-nums-mono dark:text-[#82B95C]">
            +{formatPanalesYHuevos(r.totalEntra, huevosPorPanal, 'panales', false)}
          </p>
          <p className="text-[11px] text-[#6B4A2E] tabular-nums-mono dark:text-[#DFC5A6]">
            {formatInteger(r.totalEntra)} h.
          </p>
        </div>
        <div className={`${FARM_UI.card} p-3.5`}>
          <p className="text-[11px] font-bold text-[#6B4A2E] dark:text-[#DFC5A6]">(−) Vendido hoy</p>
          <p className="font-display mt-1 text-base font-extrabold text-[#C8372D] tabular-nums-mono dark:text-[#E66358]">
            −{formatPanalesYHuevos(r.totalVendido, huevosPorPanal, 'panales', false)}
          </p>
          <p className="text-[11px] text-[#6B4A2E] tabular-nums-mono dark:text-[#DFC5A6]">
            {formatInteger(r.totalVendido)} h.
          </p>
        </div>
        <div className={`${FARM_UI.card} p-3.5`}>
          <p className="text-[11px] font-bold text-[#6B4A2E] dark:text-[#DFC5A6]">(−) Otras / Ajustes</p>
          <p className="font-display mt-1 text-base font-extrabold tabular-nums-mono">
            {formatInteger(r.totalOtrasSalidas)} h. / {r.totalAjustes >= 0 ? '+' : ''}
            {formatInteger(r.totalAjustes)} h.
          </p>
        </div>
        <div className="col-span-2 rounded-[20px] border-2 border-[#3F6B23] bg-[#EDF5E6] p-3.5 sm:col-span-1 dark:border-[#82B95C] dark:bg-[#233818]">
          <p className="text-[11px] font-bold text-[#3F6B23] dark:text-[#B9E29A]">
            (=) Saldo final para mañana
          </p>
          <p className="font-display mt-1 text-lg font-extrabold text-[#2A4B16] tabular-nums-mono dark:text-[#FFF4E2]">
            {formatPanalesYHuevos(r.totalSaldoFinal, huevosPorPanal, 'panales', false)}
          </p>
          <p className="text-[11px] font-bold text-[#3F6B23] tabular-nums-mono dark:text-[#B9E29A]">
            {formatInteger(r.totalSaldoFinal)} huevos totales
          </p>
        </div>
      </div>

      {/* Mensaje cuando no hubo ventas */}
      {r.sinVentas && (
        <div className={`${FARM_UI.cardSoft} px-4 py-3 text-xs font-bold text-[#3B2314] dark:text-[#FFF4E2]`}>
          Hoy no hubo ventas; todo el saldo final queda en bodega para el día siguiente.
        </div>
      )}

      {/* Tabla por calidad del cierre */}
      <div className={FARM_UI.card}>
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#DCC3A1] px-4 py-3 dark:border-[#5C402D]">
          <h2 className="font-display text-sm font-extrabold text-[#3B2314] dark:text-[#FFF4E2]">
            Movimiento por calidad · {formatDateCO(fecha)}
          </h2>
          <button
            type="button"
            onClick={onGoToBodega}
            className="text-xs font-extrabold text-[#C8372D] hover:underline dark:text-[#F7BC46]"
          >
            Ver detalle en Bodega
          </button>
        </div>
        {rowsCalidad.length === 0 ? (
          <p className="p-6 text-center text-xs text-[#6B4A2E] dark:text-[#DFC5A6]">
            Sin movimientos de huevo registrados en esta fecha.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-[#DCC3A1] bg-[#FFF8EC] text-[#6B4A2E] dark:border-[#5C402D] dark:bg-[#241710] dark:text-[#DFC5A6]">
                  <th className="px-3 py-2.5 font-semibold">Calidad</th>
                  <th className="px-3 py-2.5 text-right font-semibold">Inicial</th>
                  <th className="px-3 py-2.5 text-right font-semibold">Entra</th>
                  <th className="px-3 py-2.5 text-right font-semibold">Vendido</th>
                  <th className="px-3 py-2.5 text-right font-semibold">Otras</th>
                  <th className="px-3 py-2.5 text-right font-semibold">Ajuste</th>
                  <th className="px-3 py-2.5 text-right font-semibold">Saldo final</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E8D6BC] dark:divide-[#5C402D]">
                {rowsCalidad.map((c) => (
                  <tr key={c.calidad}>
                    <td className="px-3 py-2.5 font-semibold">
                      <QualityEggChip calidad={c.calidad} compact />
                    </td>
                    <td className="px-3 py-2.5 text-right tabular-nums-mono">
                      {formatPanalesYHuevos(c.saldoInicial, huevosPorPanal, 'panales', false)}
                    </td>
                    <td className="px-3 py-2.5 text-right font-bold text-[#3F6B23] tabular-nums-mono dark:text-[#82B95C]">
                      {c.entraHoy > 0
                        ? `+${formatPanalesYHuevos(c.entraHoy, huevosPorPanal, 'panales', false)}`
                        : '0'}
                    </td>
                    <td className="px-3 py-2.5 text-right tabular-nums-mono">
                      {c.vendidoHoy > 0
                        ? formatPanalesYHuevos(c.vendidoHoy, huevosPorPanal, 'panales', false)
                        : '0'}
                    </td>
                    <td className="px-3 py-2.5 text-right tabular-nums-mono">
                      {c.otrasSalidasHoy > 0
                        ? formatPanalesYHuevos(c.otrasSalidasHoy, huevosPorPanal, 'panales', false)
                        : '0'}
                    </td>
                    <td className="px-3 py-2.5 text-right tabular-nums-mono">
                      {c.ajustesHoy !== 0 ? formatInteger(c.ajustesHoy) : '0'}
                    </td>
                    <td className="px-3 py-2.5 text-right font-extrabold tabular-nums-mono">
                      {formatPanalesYHuevos(c.saldoFinal, huevosPorPanal)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Dinero del día + Botón Confirmar Cierre (solo Admin) */}
      {isAdmin ? (
        <div className={`${FARM_UI.card} space-y-4 p-4 sm:p-5`}>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className={`${FARM_UI.cardSoft} p-3.5`}>
              <p className="text-xs font-bold text-[#6B4A2E] dark:text-[#DFC5A6]">Vendido hoy</p>
              <p className="font-display mt-1 text-xl font-extrabold tabular-nums-mono">
                {formatCOP(r.vendidoCOP)}
              </p>
            </div>
            <div className={`${FARM_UI.cardSoft} p-3.5`}>
              <p className="text-xs font-bold text-[#6B4A2E] dark:text-[#DFC5A6]">Ingresado hoy (contado + abonos)</p>
              <p className="font-display mt-1 text-xl font-extrabold text-[#3F6B23] tabular-nums-mono dark:text-[#82B95C]">
                {formatCOP(r.ingresadoCOP)}
              </p>
            </div>
            <div className={`${FARM_UI.cardSoft} p-3.5`}>
              <p className="text-xs font-bold text-[#6B4A2E] dark:text-[#DFC5A6]">Por cobrar de hoy</p>
              <p className="font-display mt-1 text-xl font-extrabold text-[#B87B0C] tabular-nums-mono dark:text-[#F7BC46]">
                {formatCOP(cierreEstado.porCobrarHoyCOP)}
              </p>
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-[#6B4A2E] dark:text-[#DFC5A6]">
              Notas del cierre (opcional)
            </label>
            <input
              type="text"
              value={notas || cierreEstado.cierreGuardado?.notas || ''}
              onChange={(e) => setNotas(e.target.value)}
              placeholder="Ej. Inventario verificado en bodega al finalizar la tarde"
              className={`${FARM_UI.input} mt-1`}
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => handleConfirmarCierre(fecha)}
              className={`${FARM_UI.btnPrimary} min-h-[50px] px-6`}
            >
              <CalendarCheck className="h-5 w-5" strokeWidth={2.25} />
              {cierreEstado.cierreGuardado?.confirmado
                ? 'Actualizar cierre confirmado'
                : 'Confirmar cierre del día'}
            </button>
            {isAdmin && cierreEstado.cierreGuardado && onDeleteCierre && (
              <button
                type="button"
                onClick={() => setConfirmDeleteCierre(true)}
                className="inline-flex min-h-[46px] items-center gap-1.5 rounded-full border border-[#C8372D]/50 px-4 text-xs font-bold text-[#C8372D] hover:bg-[#FCE8E6] dark:border-[#E66358]/50 dark:text-[#FF8A80] dark:hover:bg-[#4A221F]"
              >
                <Trash2 className="h-4 w-4" strokeWidth={2.25} />
                Eliminar cierre
              </button>
            )}
          </div>
        </div>
      ) : (
        <div className={`${FARM_UI.card} flex flex-wrap items-center justify-between gap-3 p-4`}>
          <div className="flex items-center gap-2.5 text-xs text-[#6B4A2E] dark:text-[#DFC5A6]">
            <Lock className="h-4 w-4 shrink-0" strokeWidth={2.25} />
            <span>
              Solo el Administrador confirma el cierre diario y visualiza los montos en dinero (rol asignado por cuenta de Google en Más → Personas).
            </span>
          </div>
        </div>
      )}

      {/* Resumen listo para enviar por WhatsApp (Admin) */}
      {isAdmin && (
        <div className={`${FARM_UI.card} space-y-3 p-4 sm:p-5`}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-display text-sm font-extrabold text-[#3B2314] dark:text-[#FFF4E2]">
              Resumen para compartir por WhatsApp
            </h2>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={handleCopyText}
                className={`${FARM_UI.btnSecondary} min-h-[42px] px-3.5 text-xs`}
              >
                <Copy className="h-4 w-4" strokeWidth={2.25} />
                {copiedMsg ? '¡Texto copiado!' : 'Copiar texto'}
              </button>
              {typeof navigator !== 'undefined' && typeof navigator.share === 'function' && (
                <button
                  type="button"
                  onClick={handleNativeShare}
                  className={`${FARM_UI.btnSecondary} min-h-[42px] px-3.5 text-xs`}
                >
                  <Share2 className="h-4 w-4" strokeWidth={2.25} />
                  Compartir
                </button>
              )}
              <a
                href={whatsAppHref}
                target="_blank"
                rel="noopener noreferrer"
                className={`${FARM_UI.btnSuccess} min-h-[42px] px-4 text-xs`}
              >
                <MessageCircle className="h-4 w-4" strokeWidth={2.25} />
                Abrir WhatsApp
              </a>
            </div>
          </div>

          <pre className="max-h-60 overflow-y-auto whitespace-pre-wrap rounded-2xl border border-[#DCC3A1] bg-[#FFF8EC] p-3.5 font-sans text-xs leading-relaxed text-[#3B2314] dark:border-[#5C402D] dark:bg-[#241710] dark:text-[#FFF4E2]">
            {whatsAppText}
          </pre>
        </div>
      )}

      <ConfirmModal
        open={confirmDeleteCierre && Boolean(cierreEstado.cierreGuardado)}
        title="Eliminar cierre del día"
        description={`¿Eliminar el cierre guardado del ${formatDateCO(
          fecha
        )}? El día quedará nuevamente abierto para editar o cerrar. Tendrás 10 segundos para deshacer.`}
        confirmLabel="Sí, eliminar cierre"
        tone="danger"
        onConfirm={async () => {
          if (cierreEstado.cierreGuardado && onDeleteCierre) {
            await onDeleteCierre(cierreEstado.cierreGuardado.id);
          }
          setConfirmDeleteCierre(false);
        }}
        onCancel={() => setConfirmDeleteCierre(false)}
      />
    </div>
  );
};
