import React, { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Cloud, Download, FileSpreadsheet, FileText, ShoppingBag, Trash2 } from 'lucide-react';
import {
  EggWeightConfig,
  Lote,
  OtraSalidaHuevo,
  ResumenSemanaDoc,
  SalidaHuevo,
  UserProfile,
  VentaHuevo,
  VentaLoteAsignacion,
} from '../../types/farm';
import {
  ClasificacionDiaCalculada,
  getCalidadLabel,
  LevanteDiaCalculado,
  LevanteSemanaResumen,
  ProduccionDiaCalculado,
  ProduccionSemanaResumen,
} from '../../utils/calculations';
import {
  formatCOP,
  formatDateCO,
  formatInteger,
  formatNumber,
  formatPanalesYHuevos,
  formatPercent,
} from '../../utils/formatters';
import { exportCSV } from '../../services/excelService';
import { FARM_UI } from '../../theme/farmTheme';
import { ConfirmModal } from '../ui/ConfirmModal';
import { HenNestIllustration, QualityEggChip } from '../ui/FarmIllustrations';
import { TrafficBadge } from '../ui/TrafficBadge';
import { HelpButton } from '../ui/TutorialModal';

interface WeekAndHistoryViewProps {
  lote: Lote;
  activeUser: UserProfile;
  levanteDias: LevanteDiaCalculado[];
  levanteSemanas: LevanteSemanaResumen[];
  produccionDias: ProduccionDiaCalculado[];
  produccionSemanas: ProduccionSemanaResumen[];
  clasificacionDias: ClasificacionDiaCalculada[];
  salidasLote: SalidaHuevo[];
  ventasHuevo: VentaHuevo[];
  otrasSalidasHuevo: OtraSalidaHuevo[];
  saldoHuevoGranja: number;
  huevosPorPanal?: number;
  asignacionesPorVentaId?: Record<string, VentaLoteAsignacion[]>;
  resumenesSemana?: ResumenSemanaDoc[];
  cloudHistoryLoaded?: boolean;
  loadingFullHistory?: boolean;
  onLoadFullHistory?: () => Promise<unknown>;
  onDownloadExcel: () => void;
  onDeleteLevante: (id: string) => void;
  onDeleteProduccion: (id: string) => void;
  onDeleteSalida: (id: string) => void;
  onOpenFactura?: (ventaId: string) => void;
  onDeleteOtraSalida: (id: string) => void;
  onUpdateEggWeights: (weights: EggWeightConfig) => void;
  onGoToRegister: () => void;
  onOpenNuevaVenta: () => void;
  onOpenOtraSalida: () => void;
}

const PAGE_SIZE = 25;

export const WeekAndHistoryView: React.FC<WeekAndHistoryViewProps> = ({
  lote,
  activeUser,
  levanteDias,
  levanteSemanas,
  produccionDias,
  produccionSemanas,
  clasificacionDias,
  salidasLote,
  ventasHuevo,
  otrasSalidasHuevo,
  saldoHuevoGranja,
  huevosPorPanal = 30,
  asignacionesPorVentaId,
  resumenesSemana = [],
  cloudHistoryLoaded = true,
  loadingFullHistory = false,
  onLoadFullHistory,
  onDownloadExcel,
  onDeleteLevante,
  onDeleteProduccion,
  onDeleteSalida,
  onOpenFactura,
  onDeleteOtraSalida,
  onGoToRegister,
  onOpenNuevaVenta,
  onOpenOtraSalida,
}) => {
  const isAdmin = activeUser.rol === 'Administrador';
  const [subTab, setSubTab] = useState<'semanal' | 'diario' | 'salidas'>('semanal');
  const [etapa, setEtapa] = useState<'produccion' | 'levante'>(
    produccionSemanas.length > 0 ? 'produccion' : 'levante'
  );
  const [page, setPage] = useState(0);
  const [searchDate, setSearchDate] = useState('');
  const [deleteConfirm, setDeleteConfirm] = useState<{
    type: 'levante' | 'produccion' | 'salida' | 'otra_salida';
    id: string;
    label: string;
  } | null>(null);

  const ventasLote = useMemo(
    () =>
      ventasHuevo
        .filter((v) => {
          if (v.eliminadoEn) return false;
          if (!v.loteId || v.loteId === 'GRANJA' || v.loteId === lote.id) return true;
          const asigs = asignacionesPorVentaId?.[v.id] ?? [];
          return asigs.some((a) => a.loteId === lote.id);
        })
        .sort((a, b) => b.fecha.localeCompare(a.fecha)),
    [ventasHuevo, lote.id, asignacionesPorVentaId]
  );

  const otrasLote = useMemo(
    () =>
      otrasSalidasHuevo
        .filter(
          (o) => !o.eliminadoEn && (!o.loteId || o.loteId === 'GRANJA' || o.loteId === lote.id)
        )
        .sort((a, b) => b.fecha.localeCompare(a.fecha)),
    [otrasSalidasHuevo, lote.id]
  );

  const clasifByDate = useMemo(
    () => new Map(clasificacionDias.map((c) => [c.raw.fecha, c])),
    [clasificacionDias]
  );

  // Lista paginada/virtualizada para soportar 18 meses (>550 días) sin lentitud
  const dailyList = useMemo(() => {
    const rawList =
      etapa === 'produccion'
        ? [...produccionDias].reverse().map((d) => ({ kind: 'prod' as const, d }))
        : [...levanteDias].reverse().map((d) => ({ kind: 'lev' as const, d }));
    if (!searchDate.trim()) return rawList;
    return rawList.filter(
      (item) =>
        item.d.raw.fecha.includes(searchDate.trim()) ||
        formatDateCO(item.d.raw.fecha).includes(searchDate.trim())
    );
  }, [etapa, produccionDias, levanteDias, searchDate]);

  const totalPages = Math.max(1, Math.ceil(dailyList.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages - 1);
  const visibleDaily = dailyList.slice(safePage * PAGE_SIZE, (safePage + 1) * PAGE_SIZE);

  const handleExportCSV = () => {
    if (etapa === 'produccion') {
      exportCSV(
        `resumen-produccion-${lote.numeroLote}.csv`,
        ['Semana', 'Aves fin', 'Huevos sem', '% Prod', 'Guía %', 'HAA', 'g/ave/d', 'Peso huevo g', 'Masa kg'],
        produccionSemanas.map((s) => [
          s.semana,
          s.saldoAvesFin,
          s.huevosSemana,
          s.pctProduccionPonderado !== null ? Number(s.pctProduccionPonderado.toFixed(1)) : '-',
          s.guiaPctProduccion !== null ? Number(s.guiaPctProduccion.toFixed(1)) : '-',
          s.haa !== null ? Number(s.haa.toFixed(1)) : '-',
          s.consumoGAveDiaPonderado !== null ? Number(s.consumoGAveDiaPonderado.toFixed(1)) : '-',
          s.pesoPromedioHuevoG !== null ? Number(s.pesoPromedioHuevoG.toFixed(2)) : '-',
          s.masaHuevoTotalKg !== null ? Number(s.masaHuevoTotalKg.toFixed(1)) : '-',
        ])
      );
    } else {
      exportCSV(
        `resumen-levante-${lote.numeroLote}.csv`,
        ['Semana', 'Aves fin', '% Mort acum', 'g/ave/d', 'Guía g/ave/d', 'Peso ave g', 'Guía peso g', 'Unif %'],
        levanteSemanas.map((s) => [
          s.semana,
          s.saldoAvesFin,
          s.pctMortSelAcumulado !== null ? Number(s.pctMortSelAcumulado.toFixed(2)) : '-',
          s.consumoGAveDiaPonderado !== null ? Number(s.consumoGAveDiaPonderado.toFixed(1)) : '-',
          s.guiaConsumoGAveDia ?? '-',
          s.pesoPromedioG ?? '-',
          s.guiaPesoG ?? '-',
          s.uniformidadPct ?? '-',
        ])
      );
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className={`text-xl sm:text-2xl ${FARM_UI.headingText}`}>
            Resumen semanal e historial
          </h1>
          <p className={`text-xs ${FARM_UI.mutedText}`}>
            {lote.numeroLote} · Saldo en Bodega de la granja:{' '}
            <strong className="tabular-nums-mono text-[#3F6B23] dark:text-[#82B95C]">
              {formatPanalesYHuevos(saldoHuevoGranja, huevosPorPanal)}
            </strong>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {!cloudHistoryLoaded && onLoadFullHistory && (
            <button
              type="button"
              disabled={loadingFullHistory}
              onClick={() => void onLoadFullHistory()}
              className={`${FARM_UI.btnSecondary} !min-h-[44px] !px-4 text-xs whitespace-nowrap`}
            >
              <Cloud className="h-4 w-4 text-[#3F6B23] dark:text-[#82B95C]" strokeWidth={2.25} />
              {loadingFullHistory ? 'Cargando historial...' : 'Ver historial completo (>14 días)'}
            </button>
          )}
          <button
            type="button"
            onClick={onDownloadExcel}
            className={`${FARM_UI.btnPrimary} !min-h-[44px] !px-4 text-xs whitespace-nowrap`}
          >
            <FileSpreadsheet className="h-4 w-4" strokeWidth={2.25} />
            Descargar Excel
          </button>
          <button
            type="button"
            onClick={handleExportCSV}
            className={`${FARM_UI.btnSecondary} !min-h-[44px] !px-4 text-xs`}
          >
            <Download className="h-4 w-4" strokeWidth={2.25} />
            CSV
          </button>
          <HelpButton
            title="Semana e historial"
            body="Aquí revisas el consolidado por semana comparado contra la guía, buscas cualquier día anterior (soporta 18 meses sin lentitud) y registras despachos o salidas de huevo."
          />
        </div>
      </div>

      {/* Selector de sub-vista y etapa */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-full border border-[#DCC3A1] bg-[#FFFDF7] p-1 dark:border-[#5C402D] dark:bg-[#33231A]">
          {(
            [
              ['semanal', 'Resumen semanal'],
              ['diario', 'Historial diario'],
              ['salidas', `Ventas y salidas (${ventasLote.length + otrasLote.length})`],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setSubTab(id)}
              className={`min-h-[42px] rounded-full px-3.5 text-xs font-bold transition-colors whitespace-nowrap ${
                subTab === id
                  ? 'bg-[#C8372D] text-white dark:bg-[#D94B41]'
                  : 'text-[#6B4A2E] hover:text-[#3B2314] dark:text-[#DFC5A6] dark:hover:text-[#FFF4E2]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {subTab !== 'salidas' && (
          <div className="inline-flex rounded-full border border-[#DCC3A1] bg-[#FFFDF7] p-1 dark:border-[#5C402D] dark:bg-[#33231A]">
            <button
              type="button"
              onClick={() => {
                setEtapa('produccion');
                setPage(0);
              }}
              className={`min-h-[40px] rounded-full px-3.5 text-xs font-bold transition-colors ${
                etapa === 'produccion'
                  ? 'bg-[#3B2314] text-[#FFFDF7] dark:bg-[#F2A81D] dark:text-[#3B2314]'
                  : 'text-[#6B4A2E] dark:text-[#DFC5A6]'
              }`}
            >
              Producción ({produccionSemanas.length} sem.)
            </button>
            <button
              type="button"
              onClick={() => {
                setEtapa('levante');
                setPage(0);
              }}
              className={`min-h-[40px] rounded-full px-3.5 text-xs font-bold transition-colors ${
                etapa === 'levante'
                  ? 'bg-[#3B2314] text-[#FFFDF7] dark:bg-[#F2A81D] dark:text-[#3B2314]'
                  : 'text-[#6B4A2E] dark:text-[#DFC5A6]'
              }`}
            >
              Levante ({levanteSemanas.length} sem.)
            </button>
          </div>
        )}
      </div>

      {/* RESUMEN SEMANAL */}
      {subTab === 'semanal' && (
        <div className={`overflow-hidden ${FARM_UI.card}`}>
          {etapa === 'produccion' ? (
            produccionSemanas.length === 0 ? (
              <div className="p-8 text-center">
                <HenNestIllustration className="mx-auto mb-3 h-28 w-36" />
                <p className={`text-sm ${FARM_UI.mutedText}`}>
                  Aún no hay semanas registradas en producción (desde semana 19).
                </p>
                <button
                  type="button"
                  onClick={onGoToRegister}
                  className={`mt-4 ${FARM_UI.btnPrimary}`}
                >
                  Registrar hoy
                </button>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-b border-[#DCC3A1] bg-[#FFF8EC] text-[#6B4A2E] dark:border-[#5C402D] dark:bg-[#2C1D14] dark:text-[#DFC5A6]">
                      <th className="px-3 py-3 font-bold">Sem</th>
                      <th className="px-3 py-3 text-right font-bold">Aves</th>
                      <th className="px-3 py-3 text-right font-bold">Huevos</th>
                      <th className="px-3 py-3 text-right font-bold">% Prod</th>
                      <th className="px-3 py-3 text-right font-bold">Guía %</th>
                      <th className="px-3 py-3 text-right font-bold">HAA</th>
                      <th className="px-3 py-3 text-right font-bold">g/ave/d</th>
                      <th className="px-3 py-3 text-right font-bold">g/huevo</th>
                      <th className="px-3 py-3 text-right font-bold">kg/doc</th>
                      <th className="px-3 py-3 text-right font-bold">Peso h.</th>
                      <th className="px-3 py-3 text-right font-bold">Masa kg</th>
                      <th className="px-3 py-3 font-bold">Semáforo</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E5D1B3] dark:divide-[#5C402D]">
                    {[...produccionSemanas].reverse().map((s) => (
                      <tr key={s.semana}>
                        <td className="px-3 py-3 font-bold tabular-nums-mono">S{s.semana}</td>
                        <td className="px-3 py-3 text-right tabular-nums-mono">
                          {formatInteger(s.saldoAvesFin)}
                        </td>
                        <td className="px-3 py-3 text-right tabular-nums-mono">
                          {formatInteger(s.huevosSemana)}
                        </td>
                        <td className="px-3 py-3 text-right font-bold tabular-nums-mono">
                          {formatPercent(s.pctProduccionPonderado, 1)}
                        </td>
                        <td className={`px-3 py-3 text-right tabular-nums-mono ${FARM_UI.mutedText}`}>
                          {formatPercent(s.guiaPctProduccion, 1)}
                        </td>
                        <td className="px-3 py-3 text-right tabular-nums-mono">
                          {formatNumber(s.haa, 1)}
                        </td>
                        <td className="px-3 py-3 text-right tabular-nums-mono">
                          {formatNumber(s.consumoGAveDiaPonderado, 1)}
                        </td>
                        <td className="px-3 py-3 text-right tabular-nums-mono">
                          {formatNumber(s.gramosAlimentoPorHuevo, 1)}
                        </td>
                        <td className="px-3 py-3 text-right tabular-nums-mono">
                          {formatNumber(s.kgAlimentoPorDocena, 2)}
                        </td>
                        <td className="px-3 py-3 text-right tabular-nums-mono">
                          {s.pesoPromedioHuevoG !== null
                            ? `${formatNumber(s.pesoPromedioHuevoG, 1)} g`
                            : '-'}
                        </td>
                        <td className="px-3 py-3 text-right tabular-nums-mono">
                          {formatNumber(s.masaHuevoTotalKg, 1)}
                        </td>
                        <td className="px-3 py-3">
                          <TrafficBadge
                            estado={s.semaforoProduccion.estado}
                            cumplimientoPct={s.semaforoProduccion.cumplimientoPct}
                            compact
                          />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )
          ) : levanteSemanas.length === 0 ? (
            <div className="p-8 text-center">
              <HenNestIllustration className="mx-auto mb-3 h-28 w-36" />
              <p className={`text-sm ${FARM_UI.mutedText}`}>
                Aún no hay semanas registradas en levante (semanas 1–18).
              </p>
              <button
                type="button"
                onClick={onGoToRegister}
                className={`mt-4 ${FARM_UI.btnPrimary}`}
              >
                Registrar primer día
              </button>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-[#DCC3A1] bg-[#FFF8EC] text-[#6B4A2E] dark:border-[#5C402D] dark:bg-[#2C1D14] dark:text-[#DFC5A6]">
                    <th className="px-3 py-3 font-bold">Sem</th>
                    <th className="px-3 py-3 text-right font-bold">Aves</th>
                    <th className="px-3 py-3 text-right font-bold">% Mort acum</th>
                    <th className="px-3 py-3 text-right font-bold">g/ave/d</th>
                    <th className="px-3 py-3 text-right font-bold">Guía g/d</th>
                    <th className="px-3 py-3 text-right font-bold">Peso (g)</th>
                    <th className="px-3 py-3 text-right font-bold">Guía peso</th>
                    <th className="px-3 py-3 text-right font-bold">Ganancia</th>
                    <th className="px-3 py-3 text-right font-bold">Unif %</th>
                    <th className="px-3 py-3 font-bold">Estado peso</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E5D1B3] dark:divide-[#5C402D]">
                  {[...levanteSemanas].reverse().map((s) => (
                    <tr key={s.semana}>
                      <td className="px-3 py-3 font-bold tabular-nums-mono">S{s.semana}</td>
                      <td className="px-3 py-3 text-right tabular-nums-mono">
                        {formatInteger(s.saldoAvesFin)}
                      </td>
                      <td className="px-3 py-3 text-right tabular-nums-mono">
                        {formatPercent(s.pctMortSelAcumulado, 2)}
                      </td>
                      <td className="px-3 py-3 text-right tabular-nums-mono">
                        {formatNumber(s.consumoGAveDiaPonderado, 1)}
                      </td>
                      <td className={`px-3 py-3 text-right tabular-nums-mono ${FARM_UI.mutedText}`}>
                        {formatNumber(s.guiaConsumoGAveDia, 1)}
                      </td>
                      <td className="px-3 py-3 text-right font-bold tabular-nums-mono">
                        {s.pesoPromedioG !== null ? formatInteger(s.pesoPromedioG) : '-'}
                      </td>
                      <td className={`px-3 py-3 text-right tabular-nums-mono ${FARM_UI.mutedText}`}>
                        {s.guiaPesoG !== null ? formatNumber(s.guiaPesoG, 1) : '-'}
                      </td>
                      <td className="px-3 py-3 text-right tabular-nums-mono">
                        {s.gananciaPesoG !== null ? `+${formatInteger(s.gananciaPesoG)}` : '-'}
                      </td>
                      <td className="px-3 py-3 text-right tabular-nums-mono">
                        {formatPercent(s.uniformidadPct, 1)}
                      </td>
                      <td className="px-3 py-3">
                        <TrafficBadge
                          estado={s.semaforoPeso.estado}
                          cumplimientoPct={s.semaforoPeso.cumplimientoPct}
                          compact
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {(() => {
            const loadedWeeksSet = new Set(
              (etapa === 'produccion' ? produccionSemanas : levanteSemanas).map((s) => s.semana)
            );
            const cloudOnlyWeeks = resumenesSemana
              .filter(
                (r) =>
                  !r.eliminadoEn &&
                  r.loteId === lote.id &&
                  r.etapa === etapa &&
                  !loadedWeeksSet.has(r.semana)
              )
              .sort((a, b) => b.semana - a.semana);
            if (cloudOnlyWeeks.length === 0) return null;
            return (
              <div className="border-t border-[#DCC3A1] bg-[#FFF8EC]/60 p-4 dark:border-[#5C402D] dark:bg-[#241710]">
                <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Cloud className="h-4 w-4 text-[#3F6B23] dark:text-[#82B95C]" strokeWidth={2.25} />
                    <h3 className="font-display text-xs font-extrabold text-[#3B2314] dark:text-[#FFF4E2]">
                      Semanas históricas en la nube ({cloudOnlyWeeks.length})
                    </h3>
                    <span className="rounded-full bg-[#EDF5E6] px-2 py-0.5 text-[10px] font-bold text-[#3F6B23] dark:bg-[#233818] dark:text-[#B9E29A]">
                      Resumen nube
                    </span>
                  </div>
                  {!cloudHistoryLoaded && onLoadFullHistory && (
                    <button
                      type="button"
                      disabled={loadingFullHistory}
                      onClick={() => void onLoadFullHistory()}
                      className="text-xs font-extrabold text-[#C8372D] underline dark:text-[#F7BC46]"
                    >
                      {loadingFullHistory ? 'Cargando detalle...' : 'Cargar detalle diario'}
                    </button>
                  )}
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full border-collapse text-left text-xs">
                    <thead>
                      <tr className="border-b border-[#DCC3A1] text-[#6B4A2E] dark:border-[#5C402D] dark:text-[#DFC5A6]">
                        <th className="px-2 py-1.5 font-bold">Sem</th>
                        <th className="px-2 py-1.5 text-right font-bold">Días</th>
                        <th className="px-2 py-1.5 text-right font-bold">Aves fin</th>
                        <th className="px-2 py-1.5 text-right font-bold">Huevos</th>
                        <th className="px-2 py-1.5 text-right font-bold">% Post.</th>
                        <th className="px-2 py-1.5 text-right font-bold">Consumo (kg)</th>
                        <th className="px-2 py-1.5 text-right font-bold">Mort + Sel</th>
                        <th className="px-2 py-1.5 text-right font-bold">Peso prom (g)</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E5D1B3] dark:divide-[#5C402D]">
                      {cloudOnlyWeeks.map((rw) => (
                        <tr key={rw.id}>
                          <td className="px-2 py-2 font-bold tabular-nums-mono">S{rw.semana}</td>
                          <td className="px-2 py-2 text-right tabular-nums-mono">{rw.diasRegistrados}</td>
                          <td className="px-2 py-2 text-right tabular-nums-mono">
                            {formatInteger(rw.avesFinalSemana)}
                          </td>
                          <td className="px-2 py-2 text-right tabular-nums-mono">
                            {formatInteger(rw.huevosTotales)}
                          </td>
                          <td className="px-2 py-2 text-right tabular-nums-mono">
                            {formatPercent(rw.pctPosturaPromedio, 1)}
                          </td>
                          <td className="px-2 py-2 text-right tabular-nums-mono">
                            {formatNumber(rw.consumoKg, 1)}
                          </td>
                          <td className="px-2 py-2 text-right tabular-nums-mono">
                            {formatInteger(rw.mortalidad + rw.seleccion)}
                          </td>
                          <td className="px-2 py-2 text-right tabular-nums-mono">
                            {rw.pesoPromedioG !== null ? formatNumber(rw.pesoPromedioG, 1) : '-'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            );
          })()}
        </div>
      )}

      {/* HISTORIAL DIARIO PAGINADO (para 18 meses sin lentitud) */}
      {subTab === 'diario' && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <input
              type="search"
              value={searchDate}
              onChange={(e) => {
                setSearchDate(e.target.value);
                setPage(0);
              }}
              placeholder="Buscar fecha (ej. 24/08/2025)"
              className={`${FARM_UI.input} !w-full sm:!w-64 !text-sm`}
            />
            <div className={`flex items-center gap-2 text-xs ${FARM_UI.mutedText}`}>
              <span>
                {dailyList.length} días · Pág. {safePage + 1} de {totalPages}
              </span>
              <button
                type="button"
                disabled={safePage === 0}
                onClick={() => setPage((p) => Math.max(0, p - 1))}
                className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full border border-[#DCC3A1] bg-[#FFFDF7] text-[#3B2314] disabled:opacity-40 dark:border-[#5C402D] dark:bg-[#33231A] dark:text-[#FFF4E2]"
                aria-label="Página anterior"
              >
                <ChevronLeft className="h-4 w-4" strokeWidth={2.25} />
              </button>
              <button
                type="button"
                disabled={safePage >= totalPages - 1}
                onClick={() => setPage((p) => Math.min(totalPages - 1, p + 1))}
                className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full border border-[#DCC3A1] bg-[#FFFDF7] text-[#3B2314] disabled:opacity-40 dark:border-[#5C402D] dark:bg-[#33231A] dark:text-[#FFF4E2]"
                aria-label="Página siguiente"
              >
                <ChevronRight className="h-4 w-4" strokeWidth={2.25} />
              </button>
            </div>
          </div>

          <div className={`overflow-hidden ${FARM_UI.card}`}>
            {visibleDaily.length === 0 ? (
              <div className={`p-8 text-center text-sm ${FARM_UI.mutedText}`}>
                <HenNestIllustration className="mx-auto mb-3 h-28 w-36" />
                No hay registros para mostrar en esta búsqueda.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-b border-[#DCC3A1] bg-[#FFF8EC] text-[#6B4A2E] dark:border-[#5C402D] dark:bg-[#2C1D14] dark:text-[#DFC5A6]">
                      <th className="px-3 py-3 font-bold">Fecha</th>
                      <th className="px-3 py-3 text-right font-bold">Día/Sem</th>
                      {etapa === 'produccion' && (
                        <th className="px-3 py-3 text-right font-bold">Huevos</th>
                      )}
                      <th className="px-3 py-3 text-right font-bold">Mort/Sel</th>
                      <th className="px-3 py-3 text-right font-bold">Saldo aves</th>
                      <th className="px-3 py-3 text-right font-bold">g/ave/d</th>
                      <th className="px-3 py-3 text-right font-bold">Agua L</th>
                      <th className="px-3 py-3 text-right font-bold">Sin clasif.</th>
                      {isAdmin && <th className="px-3 py-3 text-right font-bold">Borrar</th>}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E5D1B3] dark:divide-[#5C402D]">
                    {visibleDaily.map((item) => {
                      const d = item.d;
                      const clas = clasifByDate.get(d.raw.fecha);
                      return (
                        <tr key={d.raw.id}>
                          <td className="px-3 py-3 font-semibold tabular-nums-mono whitespace-nowrap">
                            {formatDateCO(d.raw.fecha)}
                          </td>
                          <td className={`px-3 py-3 text-right tabular-nums-mono ${FARM_UI.mutedText}`}>
                            D{d.diaVida}·S{d.semana}
                          </td>
                          {item.kind === 'prod' && (
                            <td className="px-3 py-3 text-right font-bold text-[#3F6B23] tabular-nums-mono dark:text-[#82B95C]">
                              <div className="flex flex-col items-end gap-1">
                                <span>{formatInteger(item.d.raw.huevosProducidos)}</span>
                                {item.d.porVerificar && (
                                  <span className="rounded-full bg-[#FCE8E6] px-2 py-0.5 text-[10px] font-bold text-[#8E211A] dark:bg-[#4A221F] dark:text-[#FFDAD6]">
                                    Por verificar
                                  </span>
                                )}
                                {!item.d.porVerificar && item.d.esParcial && (
                                  <span className="rounded-full bg-[#FFF3D6] px-2 py-0.5 text-[10px] font-bold text-[#6B4200] dark:bg-[#4A3211] dark:text-[#FCE09A]">
                                    Parcial
                                  </span>
                                )}
                              </div>
                            </td>
                          )}
                          <td className="px-3 py-3 text-right tabular-nums-mono">
                            {d.raw.mortalidad}/{d.raw.seleccion}
                          </td>
                          <td className="px-3 py-3 text-right font-semibold tabular-nums-mono">
                            {formatInteger(d.saldoAvesFin)}
                          </td>
                          <td className="px-3 py-3 text-right tabular-nums-mono">
                            {formatNumber(d.gAveDia, 1)}
                          </td>
                          <td className="px-3 py-3 text-right tabular-nums-mono">
                            {formatNumber(d.raw.litrosAgua, 0)}
                          </td>
                          <td
                            className={`px-3 py-3 text-right tabular-nums-mono ${
                              clas?.alertaNegativo ? 'font-bold text-[#C8372D] dark:text-[#E66358]' : ''
                            }`}
                          >
                            {clas && clas.sinClasificar !== null
                              ? formatInteger(clas.sinClasificar)
                              : '-'}
                          </td>
                          {isAdmin && (
                            <td className="px-3 py-3 text-right">
                              {d.raw.id.startsWith('virt-') ? (
                                <span
                                  className={`text-[10px] font-semibold ${FARM_UI.mutedText}`}
                                  title="Edita o borra las recogidas y alimento desde Registrar"
                                >
                                  En Registrar
                                </span>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setDeleteConfirm({
                                      type: item.kind === 'prod' ? 'produccion' : 'levante',
                                      id: d.raw.id,
                                      label: formatDateCO(d.raw.fecha),
                                    })
                                  }
                                  className="inline-flex min-h-[40px] min-w-[40px] items-center justify-center rounded-full text-[#C8372D] hover:bg-[#FCE8E6] dark:text-[#E66358] dark:hover:bg-[#4A221F]"
                                  aria-label="Eliminar día"
                                >
                                  <Trash2 className="h-4 w-4" strokeWidth={2.25} />
                                </button>
                              )}
                            </td>
                          )}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* VENTAS Y OTRAS SALIDAS DE HUEVO */}
      {subTab === 'salidas' && (
        <div className="space-y-4">
          <div className={`flex flex-wrap items-center justify-between gap-3 p-4 ${FARM_UI.card}`}>
            <div>
              <h2 className={`text-base ${FARM_UI.headingText}`}>
                Ventas y otras salidas de huevo
              </h2>
              <p className={`text-xs ${FARM_UI.mutedText}`}>
                Las salidas por calidad se registran con el módulo de Ventas o como Otra salida sin venta
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={onOpenOtraSalida}
                className={`${FARM_UI.btnSecondary} !min-h-[44px] !px-4 text-xs`}
              >
                Otra salida
              </button>
              <button
                type="button"
                onClick={onOpenNuevaVenta}
                className={`${FARM_UI.btnPrimary} !min-h-[44px] !px-4 text-xs`}
              >
                <ShoppingBag className="h-4 w-4" strokeWidth={2.25} />
                Nueva venta
              </button>
            </div>
          </div>

          <div className={`overflow-hidden ${FARM_UI.card}`}>
            <div className="border-b border-[#DCC3A1] px-4 py-3 text-sm font-bold text-[#3B2314] dark:border-[#5C402D] dark:text-[#FFF4E2]">
              Ventas por calidad ({ventasLote.length})
            </div>
            {ventasLote.length === 0 ? (
              <div className={`p-6 text-center text-xs ${FARM_UI.mutedText}`}>
                <HenNestIllustration className="mx-auto mb-2 h-24 w-32" />
                Aún no hay ventas registradas para este lote.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-b border-[#DCC3A1] bg-[#FFF8EC] text-[#6B4A2E] dark:border-[#5C402D] dark:bg-[#2C1D14] dark:text-[#DFC5A6]">
                      <th className="px-3 py-3 font-bold">Fecha</th>
                      <th className="px-3 py-3 font-bold">Cliente / Factura</th>
                      <th className="px-3 py-3 font-bold">Calidades</th>
                      <th className="px-3 py-3 text-right font-bold">Huevos</th>
                      {isAdmin && <th className="px-3 py-3 text-right font-bold">Total COP</th>}
                      {isAdmin && <th className="px-3 py-3 text-right font-bold">Factura</th>}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E5D1B3] dark:divide-[#5C402D]">
                    {ventasLote.map((v) => {
                      const anulada = v.estado === 'anulada';
                      return (
                        <tr key={v.id} className={anulada ? 'bg-[#FCE8E6]/35 opacity-80 dark:bg-[#49201C]/25' : ''}>
                          <td className="px-3 py-3 tabular-nums-mono whitespace-nowrap">
                            {formatDateCO(v.fecha)}
                          </td>
                          <td className="px-3 py-3">
                            <span className="font-semibold">{v.clienteNombre}</span>
                            {v.numeroFactura ? ` · N° ${v.numeroFactura}` : ''}
                            {anulada && (
                              <span className="ml-1.5 rounded-full bg-[#FCE8E6] px-2 py-0.5 text-[10px] font-extrabold text-[#C8372D] dark:bg-[#49201C] dark:text-[#FFDAD6]">
                                ANULADA
                              </span>
                            )}
                          </td>
                          <td className="px-3 py-3">
                            <div className="flex flex-wrap items-center gap-1.5">
                              {v.items.map((it, idx) => (
                                <span key={`${v.id}-${it.calidad}-${idx}`} className="inline-flex items-center gap-1">
                                  <QualityEggChip calidad={it.calidad} compact />
                                  <span className={`font-semibold tabular-nums-mono ${FARM_UI.mutedText}`}>
                                    ({formatInteger(it.cantidadHuevos)})
                                  </span>
                                </span>
                              ))}
                            </div>
                          </td>
                          <td className="px-3 py-3 text-right font-bold tabular-nums-mono">
                            {anulada ? 0 : formatInteger(v.totalHuevos)}
                          </td>
                          {isAdmin && (
                            <td className="px-3 py-3 text-right font-bold tabular-nums-mono">
                              {anulada ? formatCOP(0) : formatCOP(v.totalCobrarCOP)}
                            </td>
                          )}
                          {isAdmin && (
                            <td className="px-3 py-3 text-right">
                              {onOpenFactura && (
                                <button
                                  type="button"
                                  onClick={() => onOpenFactura(v.id)}
                                  className="inline-flex min-h-[38px] items-center gap-1 rounded-full border border-[#DCC3A1] px-3 text-[11px] font-bold text-[#3B2314] hover:bg-[#FFF8EC] dark:border-[#5C402D] dark:text-[#FFF4E2] dark:hover:bg-[#2C1D14]"
                                >
                                  <FileText className="h-3.5 w-3.5" strokeWidth={2.25} />
                                  Ver
                                </button>
                              )}
                            </td>
                          )}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {otrasLote.length > 0 && (
            <div className={`overflow-hidden ${FARM_UI.card}`}>
              <div className="border-b border-[#DCC3A1] px-4 py-3 text-sm font-bold text-[#3B2314] dark:border-[#5C402D] dark:text-[#FFF4E2]">
                Otras salidas sin venta ({otrasLote.length})
              </div>
              <div className="divide-y divide-[#E5D1B3] px-4 dark:divide-[#5C402D]">
                {otrasLote.map((o) => (
                  <div key={o.id} className="flex items-center justify-between gap-2 py-3 text-xs">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2 font-semibold">
                        <span className="tabular-nums-mono">{formatDateCO(o.fecha)}</span>
                        <QualityEggChip calidad={o.calidad} compact />
                        <span className="tabular-nums-mono">{formatInteger(o.cantidadHuevos)} huevos</span>
                      </div>
                      <p className={FARM_UI.mutedText}>
                        Motivo: {o.motivo}
                        {o.notas ? ` · ${o.notas}` : ''}
                      </p>
                    </div>
                    {isAdmin && (
                      <button
                        type="button"
                        onClick={() =>
                          setDeleteConfirm({
                            type: 'otra_salida',
                            id: o.id,
                            label: `salida de ${formatInteger(o.cantidadHuevos)} huevos`,
                          })
                        }
                        className="inline-flex min-h-[38px] min-w-[38px] items-center justify-center rounded-full text-[#C8372D] hover:bg-[#FCE8E6] dark:text-[#E66358] dark:hover:bg-[#4A221F]"
                        aria-label="Eliminar salida"
                      >
                        <Trash2 className="h-4 w-4" strokeWidth={2.25} />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {salidasLote.length > 0 && (
            <div className={`overflow-hidden ${FARM_UI.card}`}>
              <div className="border-b border-[#DCC3A1] px-4 py-3 text-sm font-bold text-[#3B2314] dark:border-[#5C402D] dark:text-[#FFF4E2]">
                Salidas históricas ({salidasLote.length})
              </div>
              <div className="divide-y divide-[#E5D1B3] px-4 dark:divide-[#5C402D]">
                {salidasLote.map((s) => (
                  <div key={s.id} className="flex items-center justify-between py-2.5 text-xs">
                    <span>
                      {formatDateCO(s.fecha)} · {s.tipo} · {formatInteger(s.cantidad)} h. ·{' '}
                      {s.destinoCliente || '-'}
                    </span>
                    {isAdmin && (
                      <button
                        type="button"
                        onClick={() =>
                          setDeleteConfirm({
                            type: 'salida',
                            id: s.id,
                            label: `${formatInteger(s.cantidad)} huevos`,
                          })
                        }
                        className="inline-flex min-h-[36px] min-w-[36px] items-center justify-center rounded-full text-[#C8372D] hover:bg-[#FCE8E6] dark:text-[#E66358] dark:hover:bg-[#4A221F]"
                        aria-label="Eliminar salida histórica"
                      >
                        <Trash2 className="h-4 w-4" strokeWidth={2.25} />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      <ConfirmModal
        open={Boolean(deleteConfirm)}
        title={`¿Borrar ${deleteConfirm?.label ?? ''}?`}
        description="Se marcará como eliminado y podrás deshacer justo después si fue un error."
        confirmLabel="Sí, borrar"
        tone="danger"
        onConfirm={() => {
          if (!deleteConfirm) return;
          if (deleteConfirm.type === 'levante') onDeleteLevante(deleteConfirm.id);
          if (deleteConfirm.type === 'produccion') onDeleteProduccion(deleteConfirm.id);
          if (deleteConfirm.type === 'salida') onDeleteSalida(deleteConfirm.id);
          if (deleteConfirm.type === 'otra_salida') onDeleteOtraSalida(deleteConfirm.id);
          setDeleteConfirm(null);
        }}
        onCancel={() => setDeleteConfirm(null)}
      />
    </div>
  );
};
