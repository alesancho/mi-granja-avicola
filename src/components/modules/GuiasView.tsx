import React, { useMemo, useState } from 'react';
import { Download, Save, Upload } from 'lucide-react';
import {
  ISA_BROWN_GUIA_LEVANTE,
  ISA_BROWN_GUIA_PRODUCCION,
  parseCsvGuiaLevante,
  parseCsvGuiaProduccion,
} from '../../data/isaBrownGuide';
import {
  GuiaGeneticaCustom,
  LINEAS_GENETICAS,
  Lote,
  UserProfile,
} from '../../types/farm';
import { FARM_UI } from '../../theme/farmTheme';
import { exportCSV } from '../../services/excelService';
import { formatNumber } from '../../utils/formatters';
import { generateUUID, nextHlc } from '../../utils/hlc';
import { HelpButton } from '../ui/TutorialModal';

interface GuiasViewProps {
  lote: Lote;
  granjaId: string;
  dispositivoId: string;
  activeUser: UserProfile;
  guiasCustom: GuiaGeneticaCustom[];
  onSaveGuiasBulk: (rows: GuiaGeneticaCustom[]) => void;
}

export const GuiasView: React.FC<GuiasViewProps> = ({
  lote,
  granjaId,
  dispositivoId,
  activeUser,
  guiasCustom,
  onSaveGuiasBulk,
}) => {
  const isAdmin = activeUser.rol === 'Administrador';
  const [linea, setLinea] = useState<string>(lote.lineaGenetica);
  const [etapa, setEtapa] = useState<'levante' | 'produccion'>('levante');
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [edits, setEdits] = useState<Record<number, { v1?: string; v2?: string; v3?: string }>>({});

  const rows = useMemo(() => {
    const customMap = new Map<number, GuiaGeneticaCustom>();
    for (const c of guiasCustom) {
      if (!c.eliminadoEn && c.lineaGenetica === linea && c.etapa === etapa) {
        customMap.set(c.semana, c);
      }
    }

    if (etapa === 'levante') {
      return ISA_BROWN_GUIA_LEVANTE.map((base) => {
        const c = customMap.get(base.semana);
        return {
          semana: base.semana,
          col1: c?.pesoObjetivoG ?? base.pesoObjetivoG,
          col2: c?.consumoGAveDia ?? base.consumoGAveDia,
          col3: c?.mortalidadAcumPct ?? base.mortalidadAcumPct,
          extra: c?.consumoAcumuladoG ?? base.consumoAcumuladoG,
          customId: c?.id,
          creadoEn: c?.creadoEn,
        };
      });
    }

    return ISA_BROWN_GUIA_PRODUCCION.map((base) => {
      const c = customMap.get(base.semana);
      return {
        semana: base.semana,
        col1: c?.pctProduccion ?? base.pctProduccion,
        col2: c?.consumoGAveDia ?? base.consumoGAveDia,
        col3: c?.pesoHuevoG ?? base.pesoHuevoG,
        extra: c?.haa ?? base.haa,
        customId: c?.id,
        creadoEn: c?.creadoEn,
      };
    });
  }, [guiasCustom, linea, etapa]);

  const handleSaveEdits = () => {
    const now = new Date().toISOString();
    const toSave: GuiaGeneticaCustom[] = [];
    for (const r of rows) {
      const ed = edits[r.semana];
      if (!ed) continue;
      const v1 = ed.v1 !== undefined ? Number(ed.v1) : r.col1;
      const v2 = ed.v2 !== undefined ? Number(ed.v2) : r.col2;
      const v3 = ed.v3 !== undefined ? Number(ed.v3) : r.col3;
      const baseProd = ISA_BROWN_GUIA_PRODUCCION.find((p) => p.semana === r.semana);
      const baseLev = ISA_BROWN_GUIA_LEVANTE.find((l) => l.semana === r.semana);

      toSave.push({
        id: r.customId ?? generateUUID(),
        granjaId,
        dispositivoId,
        creadoEn: r.creadoEn ?? now,
        actualizadoEn: nextHlc(dispositivoId),
        eliminadoEn: null,
        autor: `${activeUser.nombre} (${activeUser.rol})`,
        lineaGenetica: linea,
        etapa,
        semana: r.semana,
        pesoObjetivoG: etapa === 'levante' ? v1 : undefined,
        consumoGAveDia: v2,
        consumoAcumuladoG: baseLev?.consumoAcumuladoG,
        mortalidadAcumPct: etapa === 'levante' ? v3 : baseProd?.mortalidadAcumPct ?? 1,
        pctProduccion: etapa === 'produccion' ? v1 : undefined,
        haa: baseProd?.haa,
        pesoHuevoG: etapa === 'produccion' ? v3 : undefined,
        pesoHuevoAcumG: baseProd?.pesoHuevoAcumG,
        masaHuevoSemanalG: baseProd?.masaHuevoSemanalG,
        masaHuevoAcumG: baseProd?.masaHuevoAcumG,
        pesoAveG: baseProd?.pesoAveG,
      });
    }
    if (toSave.length > 0) {
      onSaveGuiasBulk(toSave);
      setEdits({});
      setStatusMsg(`Se guardaron ${toSave.length} semanas para ${linea}.`);
    }
  };

  const handleImportCsv = async (file: File) => {
    const text = await file.text();
    const now = new Date().toISOString();
    if (etapa === 'levante') {
      const parsed = parseCsvGuiaLevante(text);
      if (parsed.length === 0) {
        setStatusMsg('No se encontraron filas válidas en el CSV de levante.');
        return;
      }
      onSaveGuiasBulk(
        parsed.map((p) => ({
          id: generateUUID(),
          granjaId,
          dispositivoId,
          creadoEn: now,
          actualizadoEn: nextHlc(dispositivoId),
          eliminadoEn: null,
          autor: `${activeUser.nombre} (${activeUser.rol})`,
          lineaGenetica: linea,
          etapa: 'levante',
          semana: p.semana,
          pesoObjetivoG: p.pesoObjetivoG,
          consumoGAveDia: p.consumoGAveDia,
          consumoAcumuladoG: p.consumoAcumuladoG,
          mortalidadAcumPct: p.mortalidadAcumPct,
        }))
      );
      setStatusMsg(`Importadas ${parsed.length} semanas de levante para ${linea}.`);
    } else {
      const parsed = parseCsvGuiaProduccion(text);
      if (parsed.length === 0) {
        setStatusMsg('No se encontraron filas válidas en el CSV de producción.');
        return;
      }
      onSaveGuiasBulk(
        parsed.map((p) => ({
          id: generateUUID(),
          granjaId,
          dispositivoId,
          creadoEn: now,
          actualizadoEn: nextHlc(dispositivoId),
          eliminadoEn: null,
          autor: `${activeUser.nombre} (${activeUser.rol})`,
          lineaGenetica: linea,
          etapa: 'produccion',
          semana: p.semana,
          pctProduccion: p.pctProduccion,
          haa: p.haa,
          mortalidadAcumPct: p.mortalidadAcumPct,
          consumoGAveDia: p.consumoGAveDia,
          pesoHuevoG: p.pesoHuevoG,
          pesoHuevoAcumG: p.pesoHuevoAcumG,
          masaHuevoSemanalG: p.masaHuevoSemanalG,
          masaHuevoAcumG: p.masaHuevoAcumG,
          pesoAveG: p.pesoAveG,
        }))
      );
      setStatusMsg(`Importadas ${parsed.length} semanas de producción para ${linea}.`);
    }
  };

  const handleExportCsv = () => {
    if (etapa === 'levante') {
      exportCSV(
        `guia-levante-${linea}.csv`,
        ['semana', 'peso_g', 'consumo_g_ave_dia', 'consumo_acumulado_g', 'mortalidad_acum_pct'],
        rows.map((r) => [r.semana, r.col1, r.col2, r.extra, r.col3])
      );
    } else {
      exportCSV(
        `guia-produccion-${linea}.csv`,
        ['semana', 'pct_produccion', 'consumo_g_ave_dia', 'peso_huevo_g', 'haa'],
        rows.map((r) => [r.semana, r.col1, r.col2, r.col3, r.extra])
      );
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className={`text-xl sm:text-2xl ${FARM_UI.headingText}`}>
            Guías por línea genética
          </h1>
          <p className={`text-sm ${FARM_UI.mutedText}`}>
            Estándar Isa Brown precargado · Editable o importable por CSV
          </p>
        </div>
        <HelpButton
          title="Guías genéticas"
          body="Estas metas semanales se comparan contra tus datos reales para calcular los semáforos verde, amarillo y rojo. El administrador puede editar cualquier valor o cargar un CSV de otra línea genética."
        />
      </div>

      <div className={`flex flex-wrap items-center gap-3 p-4 ${FARM_UI.card}`}>
        <select
          value={linea}
          onChange={(e) => {
            setLinea(e.target.value);
            setEdits({});
          }}
          className={`${FARM_UI.input} !w-auto !text-sm font-bold`}
        >
          {LINEAS_GENETICAS.map((l) => (
            <option key={l} value={l}>
              {l}
            </option>
          ))}
        </select>

        <div className="inline-flex rounded-full border border-[#DCC3A1] bg-[#FFF8EC] p-1 dark:border-[#5C402D] dark:bg-[#241710]">
          <button
            type="button"
            onClick={() => {
              setEtapa('levante');
              setEdits({});
            }}
            className={`min-h-[42px] rounded-full px-4 text-sm font-bold transition-colors ${
              etapa === 'levante' ? 'bg-[#C8372D] text-white' : 'text-[#6B4A2E] dark:text-[#DFC5A6]'
            }`}
          >
            Levante (S1–18)
          </button>
          <button
            type="button"
            onClick={() => {
              setEtapa('produccion');
              setEdits({});
            }}
            className={`min-h-[42px] rounded-full px-4 text-sm font-bold transition-colors ${
              etapa === 'produccion'
                ? 'bg-[#C8372D] text-white'
                : 'text-[#6B4A2E] dark:text-[#DFC5A6]'
            }`}
          >
            Producción (S18–90)
          </button>
        </div>

        <div className="ml-auto flex flex-wrap gap-2">
          <button
            type="button"
            onClick={handleExportCsv}
            className={`${FARM_UI.btnSecondary} !min-h-[44px] !px-3.5 text-xs`}
          >
            <Download className="h-4 w-4" strokeWidth={2.25} />
            CSV
          </button>
          {isAdmin && (
            <label className={`cursor-pointer ${FARM_UI.btnSecondary} !min-h-[44px] !px-3.5 text-xs`}>
              <Upload className="h-4 w-4" strokeWidth={2.25} />
              Importar CSV
              <input
                type="file"
                accept=".csv,text/csv"
                className="sr-only"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) handleImportCsv(f);
                  e.target.value = '';
                }}
              />
            </label>
          )}
        </div>
      </div>

      {statusMsg && (
        <div className="rounded-2xl border border-[#5B8C3A]/40 bg-[#EDF5E6] px-4 py-3 text-sm font-semibold text-[#2A4B16] dark:border-[#82B95C]/40 dark:bg-[#233818] dark:text-[#B9E29A]">
          {statusMsg}
        </div>
      )}

      {isAdmin && Object.keys(edits).length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#5B8C3A]/40 bg-[#EDF5E6] px-4 py-3 dark:border-[#82B95C]/40 dark:bg-[#233818]">
          <span className="text-sm font-bold text-[#2A4B16] dark:text-[#B9E29A]">
            Tienes cambios sin guardar en la guía.
          </span>
          <button
            type="button"
            onClick={handleSaveEdits}
            className={`${FARM_UI.btnPrimary} !min-h-[44px] !px-4 text-sm`}
          >
            <Save className="h-4 w-4" strokeWidth={2.25} />
            Guardar cambios
          </button>
        </div>
      )}

      <div className={`overflow-x-auto ${FARM_UI.card}`}>
        <table className="w-full border-collapse text-left text-sm">
          <thead>
            <tr className="border-b border-[#DCC3A1] bg-[#FFF8EC] text-xs font-bold text-[#6B4A2E] dark:border-[#5C402D] dark:bg-[#2C1D14] dark:text-[#DFC5A6]">
              <th className="px-3 py-3">Sem.</th>
              <th className="px-3 py-3 text-right">
                {etapa === 'levante' ? 'Peso obj. (g)' : '% Postura'}
              </th>
              <th className="px-3 py-3 text-right">Cons. g/ave/d</th>
              <th className="px-3 py-3 text-right">
                {etapa === 'levante' ? '% Mort. acum' : 'Peso huevo (g)'}
              </th>
              <th className="px-3 py-3 text-right">
                {etapa === 'levante' ? 'Acum. alim. (g)' : 'HAA'}
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E5D1B3] dark:divide-[#5C402D]">
            {rows.map((r) => {
              const ed = edits[r.semana];
              return (
                <tr key={r.semana}>
                  <td className="px-3 py-2.5 font-bold text-[#3B2314] tabular-nums-mono dark:text-[#FFF4E2]">
                    S{r.semana}
                  </td>
                  <td className="px-3 py-2 text-right">
                    {isAdmin ? (
                      <input
                        type="number"
                        step="0.1"
                        inputMode="decimal"
                        value={ed?.v1 ?? String(r.col1)}
                        onChange={(e) =>
                          setEdits({ ...edits, [r.semana]: { ...ed, v1: e.target.value } })
                        }
                        className="min-h-[40px] w-24 rounded-xl border border-[#C9A882] bg-[#FFFDF7] px-2 text-right text-sm font-semibold text-[#3B2314] tabular-nums-mono dark:border-[#6B4A2E] dark:bg-[#241710] dark:text-[#FFF4E2]"
                      />
                    ) : (
                      <span className="tabular-nums-mono">{formatNumber(r.col1, 1)}</span>
                    )}
                  </td>
                  <td className="px-3 py-2 text-right">
                    {isAdmin ? (
                      <input
                        type="number"
                        step="0.5"
                        inputMode="decimal"
                        value={ed?.v2 ?? String(r.col2)}
                        onChange={(e) =>
                          setEdits({ ...edits, [r.semana]: { ...ed, v2: e.target.value } })
                        }
                        className="min-h-[40px] w-20 rounded-xl border border-[#C9A882] bg-[#FFFDF7] px-2 text-right text-sm font-semibold text-[#3B2314] tabular-nums-mono dark:border-[#6B4A2E] dark:bg-[#241710] dark:text-[#FFF4E2]"
                      />
                    ) : (
                      <span className="tabular-nums-mono">{formatNumber(r.col2, 1)}</span>
                    )}
                  </td>
                  <td className="px-3 py-2 text-right">
                    {isAdmin ? (
                      <input
                        type="number"
                        step="0.1"
                        inputMode="decimal"
                        value={ed?.v3 ?? String(r.col3)}
                        onChange={(e) =>
                          setEdits({ ...edits, [r.semana]: { ...ed, v3: e.target.value } })
                        }
                        className="min-h-[40px] w-20 rounded-xl border border-[#C9A882] bg-[#FFFDF7] px-2 text-right text-sm font-semibold text-[#3B2314] tabular-nums-mono dark:border-[#6B4A2E] dark:bg-[#241710] dark:text-[#FFF4E2]"
                      />
                    ) : (
                      <span className="tabular-nums-mono">{formatNumber(r.col3, 1)}</span>
                    )}
                  </td>
                  <td className={`px-3 py-2.5 text-right tabular-nums-mono ${FARM_UI.mutedText}`}>
                    {formatNumber(r.extra, 1)}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
};
