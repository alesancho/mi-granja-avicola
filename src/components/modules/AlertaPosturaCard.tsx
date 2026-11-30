import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ClipboardCheck,
  History,
  Phone,
  Stethoscope,
} from 'lucide-react';
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { getGuiaLevanteForWeek, getGuiaProduccionForWeek } from '../../data/isaBrownGuide';
import { FARM_CHART_COLORS, FARM_UI } from '../../theme/farmTheme';
import {
  ALERTA_CHECKLIST_ITEMS,
  AlertaProductiva,
  AlertaProductivaTipo,
  AlertasConfig,
  GuiaGeneticaCustom,
  Lote,
  UserProfile,
} from '../../types/farm';
import {
  evaluateSeguimientoAlerta3Dias,
  LevanteDiaCalculado,
  ProduccionDiaCalculado,
} from '../../utils/calculations';
import { formatDateCO, formatNumber, todayISO } from '../../utils/formatters';

interface AlertaPosturaCardProps {
  lote: Lote;
  activeUser: UserProfile;
  alertasLote: AlertaProductiva[];
  produccionDias: ProduccionDiaCalculado[];
  levanteDias?: LevanteDiaCalculado[];
  guiasCustom: GuiaGeneticaCustom[];
  alertasConfig: AlertasConfig;
  onToggleChecklist: (alertaId: string, itemKey: string) => Promise<void>;
  onAtenderAlerta: (
    alertaId: string,
    payload: { accionTomada: string; accionFecha: string; accionResponsable: string }
  ) => Promise<void>;
}

const TIPO_TITULO: Record<AlertaProductivaTipo, string> = {
  caida_postura: 'Caída brusca de postura',
  bajo_guia: 'Postura por debajo de la guía',
  consumo_alimento: 'Caída en consumo de alimento',
  mortalidad_alta: 'Mortalidad diaria alta',
};

export const AlertaPosturaCard: React.FC<AlertaPosturaCardProps> = ({
  lote,
  activeUser,
  alertasLote,
  produccionDias,
  levanteDias = [],
  guiasCustom,
  alertasConfig,
  onToggleChecklist,
  onAtenderAlerta,
}) => {
  const isAdmin = activeUser.rol === 'Administrador';
  const hoy = todayISO();

  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({});
  const [showHistorial, setShowHistorial] = useState(false);
  const [accionDrafts, setAccionDrafts] = useState<
    Record<string, { nota: string; fecha: string; responsable: string }>
  >({});

  const activeAlerts = useMemo(
    () =>
      alertasLote
        .filter((a) => !a.eliminadoEn && a.estado === 'activa')
        .sort((a, b) => {
          if (a.nivel !== b.nivel) return a.nivel === 'rojo' ? -1 : 1;
          return b.fecha.localeCompare(a.fecha);
        }),
    [alertasLote]
  );

  const attendedAlerts = useMemo(
    () =>
      alertasLote
        .filter((a) => !a.eliminadoEn && a.estado === 'atendida')
        .sort((a, b) => b.fecha.localeCompare(a.fecha)),
    [alertasLote]
  );

  // Alertas atendidas recientes dentro de la ventana de seguimiento de 3 días que aún persisten bajas o requieren visibilidad
  const seguimientoReciente = useMemo(
    () =>
      attendedAlerts
        .slice(0, 5)
        .map((a) => ({
          alerta: a,
          seguimiento: evaluateSeguimientoAlerta3Dias({
            alerta: a,
            produccionDias,
            alertasConfig,
            fechaHoy: hoy,
          }),
        })),
    [attendedAlerts, produccionDias, alertasConfig, hoy]
  );

  if (activeAlerts.length === 0 && attendedAlerts.length === 0) {
    return null;
  }

  const getDraft = (a: AlertaProductiva) =>
    accionDrafts[a.id] ?? {
      nota: a.accionTomada || '',
      fecha: a.accionFecha || hoy,
      responsable: a.accionResponsable || activeUser.nombre,
    };

  const setDraft = (
    id: string,
    patch: Partial<{ nota: string; fecha: string; responsable: string }>,
    base: { nota: string; fecha: string; responsable: string }
  ) => {
    setAccionDrafts((prev) => ({
      ...prev,
      [id]: { ...base, ...patch },
    }));
  };

  const buildMiniChartData = (alerta: AlertaProductiva) => {
    if (alerta.tipo === 'consumo_alimento') {
      const days = [...levanteDias, ...produccionDias]
        .filter((d) => d.raw.fecha <= alerta.fecha && d.hasFeedRecord && d.gAveDia !== null)
        .sort((a, b) => a.raw.fecha.localeCompare(b.raw.fecha))
        .slice(-10);
      return days.map((d) => {
        const guia =
          d.diaVida >= 127
            ? getGuiaProduccionForWeek(d.semana, guiasCustom, lote.lineaGenetica)?.consumoGAveDia ?? null
            : getGuiaLevanteForWeek(d.semana, guiasCustom, lote.lineaGenetica)?.consumoGAveDia ?? null;
        return {
          label: formatDateCO(d.raw.fecha).slice(0, 5),
          real: d.gAveDia !== null ? Number(d.gAveDia.toFixed(1)) : null,
          guia: guia !== null ? Number(guia.toFixed(1)) : null,
        };
      });
    }

    const days = produccionDias
      .filter(
        (d) =>
          d.raw.fecha <= alerta.fecha &&
          !d.porVerificar &&
          d.pctProduccionDiaria !== null &&
          (d.raw.fecha === alerta.fecha || !d.esParcial)
      )
      .slice(-10);

    return days.map((d) => {
      const guia =
        getGuiaProduccionForWeek(d.semana, guiasCustom, lote.lineaGenetica)?.pctProduccion ?? null;
      return {
        label: formatDateCO(d.raw.fecha).slice(0, 5),
        real: d.pctProduccionDiaria !== null ? Number(d.pctProduccionDiaria.toFixed(1)) : null,
        guia: guia !== null ? Number(guia.toFixed(1)) : null,
      };
    });
  };

  const phoneClean = (alertasConfig.telefonoVeterinario || '').replace(/[^\d+]/g, '');

  return (
    <div className="space-y-3">
      {activeAlerts.map((alerta) => {
        const isRed = alerta.nivel === 'rojo';
        const isPostura = alerta.tipo === 'caida_postura' || alerta.tipo === 'bajo_guia';
        const isConsumo = alerta.tipo === 'consumo_alimento';
        const unit = isConsumo ? 'g/ave/d' : '%';
        const decimals = isConsumo ? 1 : alerta.tipo === 'mortalidad_alta' ? 2 : 1;
        const chartData = buildMiniChartData(alerta);
        const expanded = expandedIds[alerta.id] ?? true;
        const checkedCount = Object.values(alerta.checklist ?? {}).filter(Boolean).length;
        const draft = getDraft(alerta);

        const cardStyle = isRed
          ? FARM_UI.alertDanger
          : FARM_UI.alertWarning;

        return (
          <div key={alerta.id} className={`border-2 p-4 shadow-sm ${cardStyle}`}>
            {/* Cabecera de alerta */}
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="flex items-start gap-2.5">
                <div
                  className={`mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl ${
                    isRed ? 'bg-[#B3261E] text-white dark:bg-[#C63830]' : 'bg-[#F2A81D] text-[#2B1D10]'
                  }`}
                >
                  <AlertTriangle className="h-5 w-5" strokeWidth={2} />
                </div>
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[13px] font-extrabold uppercase tracking-wide ${
                        isRed ? 'bg-[#B3261E] text-white dark:bg-[#C63830]' : 'bg-[#F2A81D] text-[#2B1D10]'
                      }`}
                    >
                      {isRed ? 'Alerta roja' : 'Alerta amarilla'}
                    </span>
                    <span className="text-[13px] font-extrabold">
                      {lote.numeroLote} · Galpón {lote.numeroGalpon} · {formatDateCO(alerta.fecha)}
                    </span>
                  </div>
                  <h3 className="font-display mt-1 text-base font-extrabold">
                    {TIPO_TITULO[alerta.tipo]}
                  </h3>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setExpandedIds((p) => ({ ...p, [alerta.id]: !expanded }))}
                className="inline-flex min-h-[44px] items-center gap-1 rounded-full border border-current/25 bg-[#FFFFFF]/80 px-3.5 text-[13px] font-bold text-[#2B1D10] dark:bg-[#1A120B]/80 dark:text-[#FFF8EC]"
              >
                {expanded ? (
                  <>
                    Ocultar <ChevronUp className="h-4 w-4" strokeWidth={2} />
                  </>
                ) : (
                  <>
                    Revisar ({checkedCount}/{ALERTA_CHECKLIST_ITEMS.length}){' '}
                    <ChevronDown className="h-4 w-4" strokeWidth={2} />
                  </>
                )}
              </button>
            </div>

            {/* Métricas clave */}
            <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
              <div className="rounded-2xl border border-current/15 bg-[#FFFFFF]/90 px-3 py-2 text-[#2B1D10] dark:bg-[#1A120B]/85 dark:text-[#FFF8EC]">
                <p className="text-[13px] font-semibold text-[#5E4630] dark:text-[#DFCEB4]">
                  {isPostura ? '% de hoy' : isConsumo ? 'Consumo hoy' : 'Mort. hoy'}
                </p>
                <p className="font-display text-base font-extrabold tabular-nums">
                  {formatNumber(alerta.valorActual, decimals)} {unit}
                </p>
              </div>
              <div className="rounded-2xl border border-current/15 bg-[#FFFFFF]/90 px-3 py-2 text-[#2B1D10] dark:bg-[#1A120B]/85 dark:text-[#FFF8EC]">
                <p className="text-[13px] font-semibold text-[#5E4630] dark:text-[#DFCEB4]">
                  {alerta.tipo === 'mortalidad_alta' ? 'Esperado guía/d' : 'Prom. últimos 10 d.'}
                </p>
                <p className="font-display text-base font-extrabold tabular-nums">
                  {alerta.valorBase10d !== null
                    ? `${formatNumber(alerta.valorBase10d, decimals)} ${unit}`
                    : 'Sin base (min. 3)'}
                </p>
              </div>
              <div className="rounded-2xl border border-current/15 bg-[#FFFFFF]/90 px-3 py-2 text-[#2B1D10] dark:bg-[#1A120B]/85 dark:text-[#FFF8EC]">
                <p className="text-[13px] font-semibold text-[#5E4630] dark:text-[#DFCEB4]">
                  Esperado según guía
                </p>
                <p className="font-display text-base font-extrabold tabular-nums">
                  {alerta.valorEsperado !== null
                    ? `${formatNumber(alerta.valorEsperado, decimals)} ${unit}`
                    : '-'}
                </p>
                {alerta.valorGuia !== null && isPostura && (
                  <p className="text-[13px] text-[#5E4630] tabular-nums dark:text-[#DFCEB4]">
                    Guía sem.: {formatNumber(alerta.valorGuia, 1)} %
                  </p>
                )}
              </div>
              <div className="rounded-2xl border border-current/15 bg-[#FFFFFF]/90 px-3 py-2 text-[#2B1D10] dark:bg-[#1A120B]/85 dark:text-[#FFF8EC]">
                <p className="text-[13px] font-semibold text-[#5E4630] dark:text-[#DFCEB4]">
                  {isPostura ? 'Caída' : 'Variación'}
                </p>
                <p
                  className={`font-display text-base font-extrabold tabular-nums ${
                    isRed ? 'text-[#B3261E] dark:text-[#F27C74]' : 'text-[#8A5300] dark:text-[#F5B536]'
                  }`}
                >
                  {alerta.caidaPuntos !== null
                    ? `-${formatNumber(alerta.caidaPuntos, 1)} ${isPostura ? 'pts' : 'g'}`
                    : alerta.desviacionPct !== null
                    ? `${formatNumber(alerta.desviacionPct, 1)} %`
                    : '-'}
                </p>
              </div>
            </div>

            {expanded && (
              <div className="mt-3 space-y-3">
                {/* Mini gráfica últimos 10 días contra la guía */}
                {chartData.length > 0 && alerta.tipo !== 'mortalidad_alta' && (
                  <div className="rounded-2xl border border-current/15 bg-[#FFFFFF]/90 p-3 text-[#2B1D10] dark:bg-[#1A120B]/85 dark:text-[#FFF8EC]">
                    <div className="mb-1 flex items-center justify-between text-[13px] font-bold text-[#5E4630] dark:text-[#DFCEB4]">
                      <span>
                        Últimos {chartData.length} días vs guía ({isConsumo ? 'g/ave/d' : '% postura'})
                      </span>
                      <span className="flex items-center gap-3">
                        <span className="inline-flex items-center gap-1">
                          <span className="inline-block h-2 w-3 rounded bg-[#1F4A2A] dark:bg-[#7CD481]" /> Real
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <span className="inline-block h-2 w-3 rounded bg-[#8A5300] dark:bg-[#F5B536]" /> Guía
                        </span>
                      </span>
                    </div>
                    <div className="h-36 w-full">
                      <ResponsiveContainer width="100%" height="100%">
                        <LineChart data={chartData} margin={{ top: 6, right: 8, left: -18, bottom: 0 }}>
                          <CartesianGrid
                            strokeDasharray="3 3"
                            stroke={FARM_CHART_COLORS.gridLight}
                            opacity={0.6}
                          />
                          <XAxis dataKey="label" tick={{ fontSize: 12, fill: '#5E4630' }} />
                          <YAxis
                            domain={['auto', 'auto']}
                            tick={{ fontSize: 12, fill: '#5E4630' }}
                            axisLine={false}
                            tickLine={false}
                          />
                          <Tooltip
                            contentStyle={{
                              borderRadius: '12px',
                              border: '1px solid #E8D9B8',
                              backgroundColor: '#FFFFFF',
                              color: '#2B1D10',
                              fontSize: '13px',
                            }}
                          />
                          <Line
                            type="monotone"
                            dataKey="guia"
                            name="Guía"
                            stroke={FARM_CHART_COLORS.guia}
                            strokeWidth={2}
                            strokeDasharray="4 3"
                            dot={false}
                            connectNulls
                          />
                          <Line
                            type="monotone"
                            dataKey="real"
                            name="Real"
                            stroke={FARM_CHART_COLORS.real}
                            strokeWidth={2.5}
                            dot={{ r: 3 }}
                            connectNulls
                          />
                        </LineChart>
                      </ResponsiveContainer>
                    </div>
                  </div>
                )}

                {/* Lista de verificación sugerida (Operario y Administrador pueden marcar) */}
                <div className="rounded-2xl border border-current/15 bg-[#FFFFFF]/90 p-3.5 text-[#2B1D10] dark:bg-[#1A120B]/85 dark:text-[#FFF8EC]">
                  <p className="flex items-center gap-1.5 text-[13px] font-extrabold">
                    <ClipboardCheck className="h-4 w-4 text-[#1F4A2A] dark:text-[#7CD481]" strokeWidth={2} />
                    Lista de verificación sugerida ({checkedCount}/{ALERTA_CHECKLIST_ITEMS.length})
                  </p>
                  <div className="mt-2 grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                    {ALERTA_CHECKLIST_ITEMS.map((item) => {
                      const checked = Boolean(alerta.checklist?.[item.key]);
                      return (
                        <label
                          key={item.key}
                          className={`flex min-h-[44px] cursor-pointer items-center gap-2.5 rounded-xl border px-3 py-1.5 text-[13px] transition-colors ${
                            checked
                              ? 'border-[#2E7D32]/45 bg-[#EAF5EB] font-semibold text-[#1F4A2A] dark:border-[#7CD481]/45 dark:bg-[#1B341E] dark:text-[#A8E6AC]'
                              : 'border-[#E8D9B8] bg-[#FFFFFF] text-[#2B1D10] dark:border-[#4A3625] dark:bg-[#261B12] dark:text-[#FFF8EC]'
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => void onToggleChecklist(alerta.id, item.key)}
                            className="h-4 w-4 shrink-0 accent-[#1F4A2A]"
                          />
                          <span>{item.label}</span>
                        </label>
                      );
                    })}
                  </div>

                  {/* Aviso fijo veterinario + botón Llamar al veterinario */}
                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#E8D9B8] bg-[#FFF8EC] px-3 py-2 text-[13px] text-[#2B1D10] dark:border-[#4A3625] dark:bg-[#312317] dark:text-[#FFF8EC]">
                    <span className="flex items-center gap-1.5 font-semibold">
                      <Stethoscope className="h-4 w-4 shrink-0 text-[#1F4A2A] dark:text-[#7CD481]" strokeWidth={2} />
                      Esta alerta es una guía, el diagnóstico lo hace el veterinario
                    </span>
                    {phoneClean ? (
                      <a
                        href={`tel:${phoneClean}`}
                        className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full bg-[#1F4A2A] px-3.5 text-[13px] font-extrabold text-white shadow-sm hover:bg-[#173A21] dark:bg-[#2B6A3B] dark:hover:bg-[#21542E]"
                      >
                        <Phone className="h-3.5 w-3.5" strokeWidth={2} />
                        Llamar al veterinario
                      </a>
                    ) : (
                      <span className={FARM_UI.helperText}>
                        Configura el tel. del veterinario en Ajustes
                      </span>
                    )}
                  </div>
                </div>

                {/* Acción tomada + Marcar atendida (Admin) */}
                {isAdmin ? (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      if (!draft.nota.trim()) return;
                      void onAtenderAlerta(alerta.id, {
                        accionTomada: draft.nota.trim(),
                        accionFecha: draft.fecha || hoy,
                        accionResponsable: draft.responsable.trim() || activeUser.nombre,
                      });
                    }}
                    className="rounded-2xl border border-current/15 bg-[#FFFFFF]/90 p-3.5 text-[#2B1D10] dark:bg-[#1A120B]/85 dark:text-[#FFF8EC]"
                  >
                    <p className="text-[13px] font-extrabold">Registrar acción tomada (Administrador)</p>
                    <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-3">
                      <input
                        type="text"
                        required
                        value={draft.nota}
                        onChange={(e) => setDraft(alerta.id, { nota: e.target.value }, draft)}
                        placeholder="Ej. Vitaminas en agua + ajuste bebederos"
                        className={`${FARM_UI.input} sm:col-span-2 !min-h-[44px] !text-[13px]`}
                      />
                      <input
                        type="date"
                        max={hoy}
                        value={draft.fecha}
                        onChange={(e) => setDraft(alerta.id, { fecha: e.target.value }, draft)}
                        className={`${FARM_UI.input} !min-h-[44px] !text-[13px] tabular-nums`}
                      />
                    </div>
                    <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                      <input
                        type="text"
                        value={draft.responsable}
                        onChange={(e) => setDraft(alerta.id, { responsable: e.target.value }, draft)}
                        placeholder="Responsable"
                        className={`${FARM_UI.input} !min-h-[44px] sm:max-w-[240px] !text-[13px]`}
                      />
                      <button
                        type="submit"
                        disabled={!draft.nota.trim()}
                        className={`${FARM_UI.btnSuccess} !min-h-[44px] px-4 text-[13px] disabled:opacity-50`}
                      >
                        <CheckCircle2 className="h-4 w-4" strokeWidth={2} />
                        Marcar atendida
                      </button>
                    </div>
                  </form>
                ) : (
                  <p className="rounded-xl bg-[#FFFFFF]/75 px-3 py-2 text-[13px] font-semibold text-[#2B1D10] dark:bg-[#1A120B]/75 dark:text-[#DFCEB4]">
                    Puedes marcar los puntos revisados arriba. El Administrador registra la acción tomada y cierra la alerta.
                  </p>
                )}
              </div>
            )}
          </div>
        );
      })}

      {/* Seguimiento de alertas atendidas (3 días) + historial desplegable */}
      {attendedAlerts.length > 0 && (
        <div className={`${FARM_UI.cardSoft} overflow-hidden`}>
          <button
            type="button"
            onClick={() => setShowHistorial((v) => !v)}
            className="flex min-h-[48px] w-full items-center justify-between gap-2 px-4 py-2.5 text-left text-[13px] font-extrabold text-[#2B1D10] dark:text-[#FFF8EC]"
          >
            <span className="flex items-center gap-2">
              <History className="h-4 w-4 text-[#5E4630] dark:text-[#DFCEB4]" strokeWidth={2} />
              Historial de alertas del lote ({attendedAlerts.length} atendida(s))
            </span>
            {showHistorial ? <ChevronUp className="h-4 w-4" strokeWidth={2} /> : <ChevronDown className="h-4 w-4" strokeWidth={2} />}
          </button>

          {(showHistorial ||
            seguimientoReciente.some((s) => s.seguimiento.resultado === 'persiste_baja')) && (
            <div className="divide-y divide-[#E8D9B8] border-t border-[#E8D9B8] px-4 py-2 dark:divide-[#4A3625] dark:border-[#4A3625]">
              {(showHistorial
                ? seguimientoReciente
                : seguimientoReciente.filter((s) => s.seguimiento.resultado === 'persiste_baja')
              ).map(({ alerta, seguimiento }) => (
                <div key={alerta.id} className="space-y-1 py-2.5 text-[13px]">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-bold text-[#2B1D10] dark:text-[#FFF8EC]">
                      {formatDateCO(alerta.fecha)} · {TIPO_TITULO[alerta.tipo]} (
                      {formatNumber(alerta.valorActual, 1)}
                      {alerta.tipo === 'consumo_alimento' ? ' g/d' : '%'})
                    </span>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[13px] font-extrabold ${
                        seguimiento.resultado === 'recuperado'
                          ? 'bg-[#EAF5EB] text-[#2E7D32] dark:bg-[#1B341E] dark:text-[#A8E6AC]'
                          : seguimiento.resultado === 'persiste_baja'
                          ? 'bg-[#FDECEB] text-[#B3261E] dark:bg-[#4A1D19] dark:text-[#FFDAD6]'
                          : 'bg-[#FFF1D6] text-[#8A5300] dark:bg-[#3D290D] dark:text-[#FFD27D]'
                      }`}
                    >
                      {seguimiento.resultado === 'recuperado'
                        ? 'Seguimiento 3d: Recuperado'
                        : seguimiento.resultado === 'persiste_baja'
                        ? 'Seguimiento 3d: Persiste baja'
                        : 'En monitoreo (3 días)'}
                    </span>
                  </div>
                  <p className={FARM_UI.helperText}>
                    Acción ({alerta.accionFecha ? formatDateCO(alerta.accionFecha) : ''}{' '}
                    {alerta.accionResponsable ? `· ${alerta.accionResponsable}` : ''}):{' '}
                    <strong>{alerta.accionTomada || 'Sin nota'}</strong>
                  </p>
                  <p className={FARM_UI.helperText}>
                    {seguimiento.detalle}
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
