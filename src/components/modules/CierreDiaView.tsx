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
import { HorizontalScrollTable } from '../ui/HorizontalScrollTable';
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
  isOnline?: boolean;
  isStaleOnline?: boolean;
  onSyncBeforeSave?: () => Promise<boolean>;
  onSaveCierre: (
    cierre: CierreDiaBodega,
    baselineActualizadoEn?: string | null
  ) => Promise<boolean | void>;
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
  isOnline = true,
  isStaleOnline = false,
  onSyncBeforeSave,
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
  const [syncingBeforeSave, setSyncingBeforeSave] = useState(false);
  const [preSaveSyncNotice, setPreSaveSyncNotice] = useState<string | null>(null);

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
    setPreSaveSyncNotice(null);
    if (isOnline && isStaleOnline && onSyncBeforeSave) {
      setSyncingBeforeSave(true);
      try {
        const changed = await onSyncBeforeSave();
        if (changed) {
          setPreSaveSyncNotice(
            'Se descargaron datos nuevos de la nube. Revisa los totales actualizados y vuelve a confirmar.'
          );
          return;
        }
      } finally {
        setSyncingBeforeSave(false);
      }
    }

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
    await onSaveCierre(record, existing?.actualizadoEn ?? null);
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
          <h1 className={`text-xl ${FARM_UI.headingText}`}>
            Cierre del día · Bodega única
          </h1>
          <p className={FARM_UI.helperText}>
            Saldo inicial + entra hoy − vendido − otras salidas = saldo final que pasa a mañana
          </p>
        </div>
        <HelpButton
          title="Cierre del día"
          body="Revisa todo lo que entró de los lotes, lo que salió en ventas y lo que queda en bodega para mañana. Si un día no hubo ventas, igual puedes confirmarlo para dejar el saldo listo para el día siguiente."
        />
      </div>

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

      {preSaveSyncNotice && (
        <div className={`${FARM_UI.alertWarning} flex items-start gap-2 p-3 text-sm font-bold`}>
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" strokeWidth={2} />
          <span>{preSaveSyncNotice}</span>
        </div>
      )}

      {/* Selector de fecha */}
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

        <div className="flex items-center gap-2">
          {cierreEstado.cierreGuardado?.confirmado ? (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#EAF5EB] px-3.5 py-1.5 text-[13px] font-extrabold text-[#1F4A2A] dark:bg-[#1B341E] dark:text-[#A8E6AC]">
              <CheckCircle2 className="h-4 w-4" strokeWidth={2} />
              Cierre confirmado ({cierreEstado.cierreGuardado.confirmadoPor})
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#FFF1D6] px-3.5 py-1.5 text-[13px] font-extrabold text-[#8A5300] dark:bg-[#3D290D] dark:text-[#FFD27D]">
              Pendiente de confirmar
            </span>
          )}
        </div>
      </div>

      {/* Días anteriores sin cierre confirmado (Auto-cierre) */}
      {cierreEstado.diasSinCierreConfirmado.length > 0 && (
        <div className={`${FARM_UI.alertWarning} p-4 text-[13px]`}>
          <p className="flex items-center gap-2 font-extrabold">
            <AlertTriangle className="h-4 w-4 shrink-0" strokeWidth={2} />
            Día(s) sin cierre confirmado (el saldo ya pasó automáticamente)
          </p>
          <div className="mt-2 space-y-2">
            {cierreEstado.diasSinCierreConfirmado.slice(0, 5).map((d) => (
              <div
                key={d.fecha}
                className="flex flex-wrap items-center justify-between gap-2 rounded-[14px] border border-[#E8D9B8] bg-[#FFFFFF] px-3 py-2 text-[#2B1D10] dark:border-[#4A3625] dark:bg-[#261B12] dark:text-[#FFF8EC]"
              >
                <div>
                  <strong className="tabular-nums">{formatDateCO(d.fecha)}</strong> · Entra:{' '}
                  {formatInteger(d.entraHuevos)} huevos · Vendido: {formatInteger(d.vendidoHuevos)} huevos ·
                  Queda: {formatPanalesYHuevos(d.saldoFinalHuevos, huevosPorPanal)}
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setFecha(d.fecha)}
                    className="min-h-[44px] px-2 font-bold text-[#1F4A2A] underline dark:text-[#7CD481]"
                  >
                    Ver
                  </button>
                  {isAdmin && (
                    <button
                      type="button"
                      onClick={() => handleConfirmarCierre(d.fecha)}
                      className={`${FARM_UI.btnSuccess} !min-h-[44px] px-3.5 text-[13px]`}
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
        <div className={`${FARM_UI.alertWarning} border-2 p-4 text-[13px]`}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="flex items-center gap-2 font-extrabold">
                <AlertTriangle className="h-4 w-4 shrink-0" strokeWidth={2} />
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
              className={`${FARM_UI.btnPrimary} !min-h-[44px] px-4 text-[14px]`}
            >
              Ir a clasificar
            </button>
          </div>
        </div>
      )}

      {/* Resumen de fórmula del día */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        <div className={`${FARM_UI.card} p-3.5`}>
          <p className={FARM_UI.helperText}>Saldo inicial</p>
          <p className="font-display mt-1 text-base font-extrabold tabular-nums">
            {formatPanalesYHuevos(r.totalSaldoInicial, huevosPorPanal, 'panales', false)}
          </p>
          <p className={`${FARM_UI.helperText} tabular-nums`}>
            {formatInteger(r.totalSaldoInicial)} huevos
          </p>
        </div>
        <div className={`${FARM_UI.card} p-3.5`}>
          <p className={FARM_UI.helperText}>(+) Entra hoy</p>
          <p className="font-display mt-1 text-base font-extrabold text-[#2E7D32] tabular-nums dark:text-[#7CD481]">
            +{formatPanalesYHuevos(r.totalEntra, huevosPorPanal, 'panales', false)}
          </p>
          <p className={`${FARM_UI.helperText} tabular-nums`}>
            {formatInteger(r.totalEntra)} huevos
          </p>
        </div>
        <div className={`${FARM_UI.card} p-3.5`}>
          <p className={FARM_UI.helperText}>(−) Vendido hoy</p>
          <p className="font-display mt-1 text-base font-extrabold text-[#B3261E] tabular-nums dark:text-[#F27C74]">
            −{formatPanalesYHuevos(r.totalVendido, huevosPorPanal, 'panales', false)}
          </p>
          <p className={`${FARM_UI.helperText} tabular-nums`}>
            {formatInteger(r.totalVendido)} huevos
          </p>
        </div>
        <div className={`${FARM_UI.card} p-3.5`}>
          <p className={FARM_UI.helperText}>(−) Otras / Ajustes</p>
          <p className="font-display mt-1 text-base font-extrabold tabular-nums">
            {formatInteger(r.totalOtrasSalidas)} huevos / {r.totalAjustes >= 0 ? '+' : ''}
            {formatInteger(r.totalAjustes)} huevos
          </p>
        </div>
        <div className="col-span-2 rounded-[16px] border-2 border-[#1F4A2A] bg-[#EAF5EB] p-3.5 sm:col-span-1 dark:border-[#7CD481] dark:bg-[#1B341E]">
          <p className="text-[13px] font-bold text-[#1F4A2A] dark:text-[#A8E6AC]">
            (=) Saldo final para mañana
          </p>
          <p className="font-display mt-1 text-lg font-extrabold text-[#1F4A2A] tabular-nums dark:text-[#FFF8EC]">
            {formatPanalesYHuevos(r.totalSaldoFinal, huevosPorPanal, 'panales', false)}
          </p>
          <p className="text-[13px] font-bold text-[#1F4A2A] tabular-nums dark:text-[#A8E6AC]">
            {formatInteger(r.totalSaldoFinal)} huevos totales
          </p>
        </div>
      </div>

      {/* Mensaje cuando no hubo ventas */}
      {r.sinVentas && (
        <div className={`${FARM_UI.cardSoft} px-4 py-3 text-[13px] font-bold text-[#2B1D10] dark:text-[#FFF8EC]`}>
          Hoy no hubo ventas; todo el saldo final queda en bodega para el día siguiente.
        </div>
      )}

      {/* Tabla por calidad del cierre */}
      <div className={FARM_UI.card}>
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E8D9B8] px-4 py-3 dark:border-[#4A3625]">
          <h2 className="font-display text-sm font-extrabold text-[#2B1D10] dark:text-[#FFF8EC]">
            Movimiento por calidad · {formatDateCO(fecha)}
          </h2>
          <button
            type="button"
            onClick={onGoToBodega}
            className="min-h-[44px] px-2 text-[13px] font-extrabold text-[#1F4A2A] hover:underline dark:text-[#7CD481]"
          >
            Ver detalle en Bodega
          </button>
        </div>
        {rowsCalidad.length === 0 ? (
          <p className={`p-6 text-center ${FARM_UI.helperText}`}>
            Sin movimientos de huevo registrados en esta fecha.
          </p>
        ) : (
          <HorizontalScrollTable className="pt-2">
            <table className="w-full border-collapse text-left text-[13px]">
              <thead>
                <tr className="border-b border-[#E8D9B8] bg-[#FFFDF7] text-[#5E4630] dark:border-[#4A3625] dark:bg-[#312317] dark:text-[#DFCEB4]">
                  <th className="px-3 py-2.5 font-semibold">Calidad</th>
                  <th className="px-3 py-2.5 text-right font-semibold">Inicial</th>
                  <th className="px-3 py-2.5 text-right font-semibold">Entra</th>
                  <th className="px-3 py-2.5 text-right font-semibold">Vendido</th>
                  <th className="px-3 py-2.5 text-right font-semibold">Otras</th>
                  <th className="px-3 py-2.5 text-right font-semibold">Ajuste</th>
                  <th className="px-3 py-2.5 text-right font-semibold">Saldo final</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E8D9B8] dark:divide-[#4A3625]">
                {rowsCalidad.map((c) => (
                  <tr key={c.calidad}>
                    <td className="px-3 py-2.5 font-semibold">
                      <QualityEggChip calidad={c.calidad} compact />
                    </td>
                    <td className="px-3 py-2.5 text-right tabular-nums">
                      {formatPanalesYHuevos(c.saldoInicial, huevosPorPanal, 'panales', false)}
                    </td>
                    <td className="px-3 py-2.5 text-right font-bold text-[#2E7D32] tabular-nums dark:text-[#7CD481]">
                      {c.entraHoy > 0
                        ? `+${formatPanalesYHuevos(c.entraHoy, huevosPorPanal, 'panales', false)}`
                        : '0'}
                    </td>
                    <td className="px-3 py-2.5 text-right tabular-nums">
                      {c.vendidoHoy > 0
                        ? formatPanalesYHuevos(c.vendidoHoy, huevosPorPanal, 'panales', false)
                        : '0'}
                    </td>
                    <td className="px-3 py-2.5 text-right tabular-nums">
                      {c.otrasSalidasHoy > 0
                        ? formatPanalesYHuevos(c.otrasSalidasHoy, huevosPorPanal, 'panales', false)
                        : '0'}
                    </td>
                    <td className="px-3 py-2.5 text-right tabular-nums">
                      {c.ajustesHoy !== 0 ? formatInteger(c.ajustesHoy) : '0'}
                    </td>
                    <td className="px-3 py-2.5 text-right font-extrabold tabular-nums">
                      {formatPanalesYHuevos(c.saldoFinal, huevosPorPanal)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </HorizontalScrollTable>
        )}
      </div>

      {/* Dinero del día + Botón Confirmar Cierre (solo Admin) */}
      {isAdmin ? (
        <div className={`${FARM_UI.card} space-y-4 p-4 sm:p-5`}>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className={`${FARM_UI.cardSoft} p-3.5`}>
              <p className={FARM_UI.helperText}>Vendido hoy</p>
              <p className="font-display mt-1 text-xl font-extrabold tabular-nums">
                {formatCOP(r.vendidoCOP)}
              </p>
            </div>
            <div className={`${FARM_UI.cardSoft} p-3.5`}>
              <p className={FARM_UI.helperText}>Ingresado hoy (contado + abonos)</p>
              <p className="font-display mt-1 text-xl font-extrabold text-[#2E7D32] tabular-nums dark:text-[#7CD481]">
                {formatCOP(r.ingresadoCOP)}
              </p>
            </div>
            <div className={`${FARM_UI.cardSoft} p-3.5`}>
              <p className={FARM_UI.helperText}>Por cobrar de hoy</p>
              <p className="font-display mt-1 text-xl font-extrabold text-[#8A5300] tabular-nums dark:text-[#FFD27D]">
                {formatCOP(cierreEstado.porCobrarHoyCOP)}
              </p>
            </div>
          </div>

          <div>
            <label className="block text-[13px] font-bold text-[#5E4630] dark:text-[#DFCEB4]">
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
              disabled={syncingBeforeSave}
              onClick={() => handleConfirmarCierre(fecha)}
              className={`${FARM_UI.btnPrimary} min-h-[50px] px-6`}
            >
              <CalendarCheck className="h-5 w-5" strokeWidth={2} />
              {syncingBeforeSave
                ? 'Actualizando… un momento'
                : cierreEstado.cierreGuardado?.confirmado
                ? 'Actualizar cierre confirmado'
                : 'Confirmar cierre del día'}
            </button>
            {isAdmin && cierreEstado.cierreGuardado && onDeleteCierre && (
              <button
                type="button"
                onClick={() => setConfirmDeleteCierre(true)}
                className="inline-flex min-h-[46px] items-center gap-1.5 rounded-[16px] border border-[#B3261E]/50 px-4 text-[13px] font-bold text-[#B3261E] hover:bg-[#FDECEB] dark:border-[#F27C74]/50 dark:text-[#F27C74] dark:hover:bg-[#4A1D19]"
              >
                <Trash2 className="h-4 w-4" strokeWidth={2} />
                Eliminar cierre
              </button>
            )}
          </div>
        </div>
      ) : (
        <div className={`${FARM_UI.card} flex flex-wrap items-center justify-between gap-3 p-4`}>
          <div className={`flex items-center gap-2.5 ${FARM_UI.helperText}`}>
            <Lock className="h-4 w-4 shrink-0" strokeWidth={2} />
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
            <h2 className="font-display text-sm font-extrabold text-[#2B1D10] dark:text-[#FFF8EC]">
              Resumen para compartir por WhatsApp
            </h2>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={handleCopyText}
                className={`${FARM_UI.btnSecondary} !min-h-[44px] px-3.5 text-[13px]`}
              >
                <Copy className="h-4 w-4" strokeWidth={2} />
                {copiedMsg ? '¡Texto copiado!' : 'Copiar texto'}
              </button>
              {typeof navigator !== 'undefined' && typeof navigator.share === 'function' && (
                <button
                  type="button"
                  onClick={handleNativeShare}
                  className={`${FARM_UI.btnSecondary} !min-h-[44px] px-3.5 text-[13px]`}
                >
                  <Share2 className="h-4 w-4" strokeWidth={2} />
                  Compartir
                </button>
              )}
              <a
                href={whatsAppHref}
                target="_blank"
                rel="noopener noreferrer"
                className={`${FARM_UI.btnSuccess} !min-h-[44px] px-4 text-[13px]`}
              >
                <MessageCircle className="h-4 w-4" strokeWidth={2} />
                Abrir WhatsApp
              </a>
            </div>
          </div>

          <pre className="max-h-60 overflow-y-auto whitespace-pre-wrap rounded-[16px] border border-[#E8D9B8] bg-[#FFF8EC] p-3.5 font-sans text-[13px] leading-relaxed text-[#2B1D10] dark:border-[#4A3625] dark:bg-[#312317] dark:text-[#FFF8EC]">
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
