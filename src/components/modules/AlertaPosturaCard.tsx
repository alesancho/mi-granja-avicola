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
          ? 'border-[#C8372D] bg-[#FDECEA] text-[#6A1B16] dark:border-[#E66358] dark:bg-[#49201C] dark:text-[#FFDAD6]'
          : 'border-[#F2A81D] bg-[#FEF4DA] text-[#5C3900] dark:border-[#F7BC46] dark:bg-[#473317] dark:text-[#FCE09A]';

        return (
          <div key={alerta.id} className={`rounded-[24px] border-2 p-4 shadow-sm ${cardStyle}`}>
            {/* Cabecera de alerta */}
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="flex items-start gap-2.5">
                <div
                  className={`mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl ${
                    isRed ? 'bg-[#C8372D] text-white' : 'bg-[#F2A81D] text-[#3B2314]'
                  }`}
                >
                  <AlertTriangle className="h-5 w-5" strokeWidth={2.25} />
                </div>
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[11px] font-extrabold uppercase tracking-wide ${
                        isRed ? 'bg-[#C8372D] text-white' : 'bg-[#F2A81D] text-[#3B2314]'
                      }`}
                    >
                      {isRed ? 'Alerta roja' : 'Alerta amarilla'}
                    </span>
                    <span className="text-xs font-extrabold">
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
                className="inline-flex min-h-[40px] items-center gap-1 rounded-full border border-current/25 bg-white/70 px-3 text-xs font-bold text-[#3B2314] dark:bg-[#241710]/70 dark:text-[#FFF4E2]"
              >
                {expanded ? (
                  <>
                    Ocultar <ChevronUp className="h-4 w-4" />
                  </>
                ) : (
                  <>
                    Revisar ({checkedCount}/{ALERTA_CHECKLIST_ITEMS.length}){' '}
                    <ChevronDown className="h-4 w-4" />
                  </>
                )}
              </button>
            </div>

            {/* Métricas clave */}
            <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
              <div className="rounded-2xl border border-current/15 bg-white/80 px-3 py-2 text-[#3B2314] dark:bg-[#241710]/80 dark:text-[#FFF4E2]">
                <p className="text-[11px] font-semibold text-[#6B4A2E] dark:text-[#DFC5A6]">
                  {isPostura ? '% de hoy' : isConsumo ? 'Consumo hoy' : 'Mort. hoy'}
                </p>
                <p className="font-display text-base font-extrabold tabular-nums-mono">
                  {formatNumber(alerta.valorActual, decimals)} {unit}
                </p>
              </div>
              <div className="rounded-2xl border border-current/15 bg-white/80 px-3 py-2 text-[#3B2314] dark:bg-[#241710]/80 dark:text-[#FFF4E2]">
                <p className="text-[11px] font-semibold text-[#6B4A2E] dark:text-[#DFC5A6]">
                  {alerta.tipo === 'mortalidad_alta' ? 'Esperado guía/d' : 'Prom. últimos 10 d.'}
                </p>
                <p className="font-display text-base font-extrabold tabular-nums-mono">
                  {alerta.valorBase10d !== null
                    ? `${formatNumber(alerta.valorBase10d, decimals)} ${unit}`
                    : 'Sin base (min. 3)'}
                </p>
              </div>
              <div className="rounded-2xl border border-current/15 bg-white/80 px-3 py-2 text-[#3B2314] dark:bg-[#241710]/80 dark:text-[#FFF4E2]">
                <p className="text-[11px] font-semibold text-[#6B4A2E] dark:text-[#DFC5A6]">
                  Esperado según guía
                </p>
                <p className="font-display text-base font-extrabold tabular-nums-mono">
                  {alerta.valorEsperado !== null
                    ? `${formatNumber(alerta.valorEsperado, decimals)} ${unit}`
                    : '-'}
                </p>
                {alerta.valorGuia !== null && isPostura && (
                  <p className="text-[10px] text-[#6B4A2E] tabular-nums-mono dark:text-[#DFC5A6]">
                    Guía sem.: {formatNumber(alerta.valorGuia, 1)} %
                  </p>
                )}
              </div>
              <div className="rounded-2xl border border-current/15 bg-white/80 px-3 py-2 text-[#3B2314] dark:bg-[#241710]/80 dark:text-[#FFF4E2]">
                <p className="text-[11px] font-semibold text-[#6B4A2E] dark:text-[#DFC5A6]">
                  {isPostura ? 'Caída' : 'Variación'}
                </p>
                <p
                  className={`font-display text-base font-extrabold tabular-nums-mono ${
                    isRed ? 'text-[#C8372D] dark:text-[#E66358]' : 'text-[#9A5B00] dark:text-[#F7BC46]'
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
                  <div className="rounded-2xl border border-current/15 bg-white/85 p-3 text-[#3B2314] dark:bg-[#241710]/85 dark:text-[#FFF4E2]">
                    <div className="mb-1 flex items-center justify-between text-[11px] font-bold text-[#6B4A2E] dark:text-[#DFC5A6]">
                      <span>
                        Últimos {chartData.length} días vs guía ({isConsumo ? 'g/ave/d' : '% postura'})
                      </span>
                      <span className="flex items-center gap-3">
                        <span className="inline-flex items-center gap-1">
                          <span className="inline-block h-2 w-3 rounded bg-[#C8372D]" /> Real
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <span className="inline-block h-2 w-3 rounded bg-[#8C7055]" /> Guía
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
                          <XAxis dataKey="label" tick={{ fontSize: 10, fill: '#6B4A2E' }} />
                          <YAxis
                            domain={['auto', 'auto']}
                            tick={{ fontSize: 10, fill: '#6B4A2E' }}
                            axisLine={false}
                            tickLine={false}
                          />
                          <Tooltip
                            contentStyle={{
                              borderRadius: '12px',
                              border: '1px solid #DCC3A1',
                              backgroundColor: '#FFFDF7',
                              color: '#3B2314',
                              fontSize: '11px',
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
                <div className="rounded-2xl border border-current/15 bg-white/85 p-3.5 text-[#3B2314] dark:bg-[#241710]/85 dark:text-[#FFF4E2]">
                  <p className="flex items-center gap-1.5 text-xs font-extrabold">
                    <ClipboardCheck className="h-4 w-4 text-[#C8372D] dark:text-[#F7BC46]" />
                    Lista de verificación sugerida ({checkedCount}/{ALERTA_CHECKLIST_ITEMS.length})
                  </p>
                  <div className="mt-2 grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                    {ALERTA_CHECKLIST_ITEMS.map((item) => {
                      const checked = Boolean(alerta.checklist?.[item.key]);
                      return (
                        <label
                          key={item.key}
                          className={`flex min-h-[42px] cursor-pointer items-center gap-2.5 rounded-xl border px-3 py-1.5 text-xs transition-colors ${
                            checked
                              ? 'border-[#3F6B23]/45 bg-[#EDF5E6] font-semibold text-[#2A4B16] dark:border-[#82B95C]/45 dark:bg-[#233818] dark:text-[#B9E29A]'
                              : 'border-[#E5D1B3] bg-[#FFFDF7] text-[#3B2314] dark:border-[#5C402D] dark:bg-[#33231A] dark:text-[#FFF4E2]'
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => void onToggleChecklist(alerta.id, item.key)}
                            className="h-4 w-4 shrink-0 accent-[#3F6B23]"
                          />
                          <span>{item.label}</span>
                        </label>
                      );
                    })}
                  </div>

                  {/* Aviso fijo veterinario + botón Llamar al veterinario */}
                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#DCC3A1] bg-[#FFF8EC] px-3 py-2 text-xs text-[#3B2314] dark:border-[#5C402D] dark:bg-[#2C1D14] dark:text-[#FFF4E2]">
                    <span className="flex items-center gap-1.5 font-semibold">
                      <Stethoscope className="h-4 w-4 shrink-0 text-[#C8372D] dark:text-[#F7BC46]" />
                      Esta alerta es una guía, el diagnóstico lo hace el veterinario
                    </span>
                    {phoneClean ? (
                      <a
                        href={`tel:${phoneClean}`}
                        className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full bg-[#3F6B23] px-3.5 text-xs font-extrabold text-white shadow-sm hover:bg-[#32571B]"
                      >
                        <Phone className="h-3.5 w-3.5" />
                        Llamar al veterinario
                      </a>
                    ) : (
                      <span className="text-[11px] text-[#6B4A2E] dark:text-[#DFC5A6]">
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
                    className="rounded-2xl border border-current/15 bg-white/85 p-3.5 text-[#3B2314] dark:bg-[#241710]/85 dark:text-[#FFF4E2]"
                  >
                    <p className="text-xs font-extrabold">Registrar acción tomada (Administrador)</p>
                    <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-3">
                      <input
                        type="text"
                        required
                        value={draft.nota}
                        onChange={(e) => setDraft(alerta.id, { nota: e.target.value }, draft)}
                        placeholder="Ej. Vitaminas en agua + ajuste bebederos"
                        className={`${FARM_UI.input} sm:col-span-2 !min-h-[44px] !text-xs`}
                      />
                      <input
                        type="date"
                        max={hoy}
                        value={draft.fecha}
                        onChange={(e) => setDraft(alerta.id, { fecha: e.target.value }, draft)}
                        className={`${FARM_UI.input} !min-h-[44px] !text-xs tabular-nums-mono`}
                      />
                    </div>
                    <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                      <input
                        type="text"
                        value={draft.responsable}
                        onChange={(e) => setDraft(alerta.id, { responsable: e.target.value }, draft)}
                        placeholder="Responsable"
                        className={`${FARM_UI.input} !min-h-[44px] sm:max-w-[240px] !text-xs`}
                      />
                      <button
                        type="submit"
                        disabled={!draft.nota.trim()}
                        className={`${FARM_UI.btnSuccess} !min-h-[44px] px-4 text-xs disabled:opacity-50`}
                      >
                        <CheckCircle2 className="h-4 w-4" />
                        Marcar atendida
                      </button>
                    </div>
                  </form>
                ) : (
                  <p className="rounded-xl bg-white/65 px-3 py-2 text-[11px] font-semibold text-[#3B2314] dark:bg-[#241710]/65 dark:text-[#DFC5A6]">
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
            className="flex min-h-[48px] w-full items-center justify-between gap-2 px-4 py-2.5 text-left text-xs font-extrabold text-[#3B2314] dark:text-[#FFF4E2]"
          >
            <span className="flex items-center gap-2">
              <History className="h-4 w-4 text-[#6B4A2E] dark:text-[#DFC5A6]" />
              Historial de alertas del lote ({attendedAlerts.length} atendida(s))
            </span>
            {showHistorial ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
          </button>

          {(showHistorial ||
            seguimientoReciente.some((s) => s.seguimiento.resultado === 'persiste_baja')) && (
            <div className="divide-y divide-[#E5D1B3] border-t border-[#E5D1B3] px-4 py-2 dark:divide-[#5C402D] dark:border-[#5C402D]">
              {(showHistorial
                ? seguimientoReciente
                : seguimientoReciente.filter((s) => s.seguimiento.resultado === 'persiste_baja')
              ).map(({ alerta, seguimiento }) => (
                <div key={alerta.id} className="space-y-1 py-2.5 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-bold text-[#3B2314] dark:text-[#FFF4E2]">
                      {formatDateCO(alerta.fecha)} · {TIPO_TITULO[alerta.tipo]} (
                      {formatNumber(alerta.valorActual, 1)}
                      {alerta.tipo === 'consumo_alimento' ? ' g/d' : '%'})
                    </span>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[11px] font-extrabold ${
                        seguimiento.resultado === 'recuperado'
                          ? 'bg-[#EDF5E6] text-[#3F6B23] dark:bg-[#233818] dark:text-[#B9E29A]'
                          : seguimiento.resultado === 'persiste_baja'
                          ? 'bg-[#FCE8E6] text-[#8E211A] dark:bg-[#4A221F] dark:text-[#FFDAD6]'
                          : 'bg-[#FFF3D6] text-[#6B4200] dark:bg-[#4A3211] dark:text-[#FCE09A]'
                      }`}
                    >
                      {seguimiento.resultado === 'recuperado'
                        ? 'Seguimiento 3d: Recuperado'
                        : seguimiento.resultado === 'persiste_baja'
                        ? 'Seguimiento 3d: Persiste baja'
                        : 'En monitoreo (3 días)'}
                    </span>
                  </div>
                  <p className="text-[11px] text-[#6B4A2E] dark:text-[#DFC5A6]">
                    Acción ({alerta.accionFecha ? formatDateCO(alerta.accionFecha) : ''}{' '}
                    {alerta.accionResponsable ? `· ${alerta.accionResponsable}` : ''}):{' '}
                    <strong>{alerta.accionTomada || 'Sin nota'}</strong>
                  </p>
                  <p className="text-[11px] text-[#6B4A2E] dark:text-[#DFC5A6]">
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
