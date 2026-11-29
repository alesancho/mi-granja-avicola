import React, { useState } from 'react';
import { Download, FileSpreadsheet, Share2, Upload, X } from 'lucide-react';
import { Lote } from '../../types/farm';
import { FARM_UI } from '../../theme/farmTheme';
import { ExcelExportOptions } from '../../services/excelService';
import { todayISO } from '../../utils/formatters';

interface ExcelExportModalProps {
  open: boolean;
  lotes: Lote[];
  activeLoteId: string | null;
  onClose: () => void;
  onExportExcel: (opts: ExcelExportOptions, tryShare: boolean) => Promise<void>;
  onImportExcel: (file: File) => Promise<string>;
}

export const ExcelExportModal: React.FC<ExcelExportModalProps> = ({
  open,
  lotes,
  activeLoteId,
  onClose,
  onExportExcel,
  onImportExcel,
}) => {
  const [scope, setScope] = useState<'lote' | 'rango' | 'todo'>('lote');
  const [loteId, setLoteId] = useState<string>(activeLoteId ?? lotes[0]?.id ?? '');
  const [desdeFecha, setDesdeFecha] = useState<string>('');
  const [hastaFecha, setHastaFecha] = useState<string>(todayISO());
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  if (!open) return null;

  const selectedLote = loteId || activeLoteId || lotes[0]?.id;

  const runExport = async (tryShare: boolean) => {
    setBusy(true);
    setMsg(null);
    try {
      await onExportExcel(
        {
          scope,
          loteId: scope === 'lote' ? selectedLote : undefined,
          desdeFecha: scope === 'rango' ? desdeFecha : undefined,
          hastaFecha: scope === 'rango' ? hastaFecha : undefined,
        },
        tryShare
      );
      setMsg('Archivo Excel (.xlsx) generado con todas las hojas y fórmulas.');
    } catch (err) {
      setMsg(err instanceof Error ? err.message : 'No se pudo generar el Excel.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#241710]/65 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
    >
      <div className="w-full max-w-md rounded-[24px] border border-[#DCC3A1] bg-[#FFFDF7] p-6 shadow-xl dark:border-[#5C402D] dark:bg-[#33231A]">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <FileSpreadsheet className="h-5 w-5 text-[#3F6B23] dark:text-[#82B95C]" strokeWidth={2.25} />
            <h3 className={`text-base ${FARM_UI.headingText}`}>
              Exportar e importar Excel (.xlsx)
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className={`flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full hover:bg-[#F7EBD5] dark:hover:bg-[#3F2B20] ${FARM_UI.mutedText}`}
            aria-label="Cerrar"
          >
            <X className="h-5 w-5" strokeWidth={2.25} />
          </button>
        </div>

        <p className={`mt-2 text-xs ${FARM_UI.mutedText}`}>
          Incluye las hojas: Iniciar, Manejos, Levante, PROD, RECOGIDAS, ALERTAS, INVENTARIOS, Sem-L,
          ECONO, Pr-Sem, Guías, VENTAS, COBROS, PRECIOS, BODEGA, CIERRES, CONCENTRADO, COMPRAS y
          GASTOS con fórmulas reales y pesos colombianos (COP).
        </p>

        <div className="mt-4 space-y-3">
          <label className={`block text-xs font-bold ${FARM_UI.mutedText}`}>
            ¿Qué deseas incluir?
          </label>
          <div className="grid grid-cols-3 gap-2">
            {([
              { id: 'lote', label: 'Un lote' },
              { id: 'rango', label: 'Por fechas' },
              { id: 'todo', label: 'Todo' },
            ] as const).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setScope(opt.id)}
                className={`min-h-[46px] rounded-full border-2 text-xs font-bold transition-colors ${
                  scope === opt.id
                    ? 'border-[#C8372D] bg-[#C8372D] text-white'
                    : 'border-[#DCC3A1] text-[#3B2314] dark:border-[#5C402D] dark:text-[#FFF4E2]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {scope === 'lote' && lotes.length > 0 && (
            <select
              value={selectedLote}
              onChange={(e) => setLoteId(e.target.value)}
              className={`${FARM_UI.input} !text-sm`}
            >
              {lotes.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.numeroLote} · {l.razonSocial}
                </option>
              ))}
            </select>
          )}

          {scope === 'rango' && (
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className={`block text-xs font-semibold ${FARM_UI.mutedText}`}>Desde</label>
                <input
                  type="date"
                  value={desdeFecha}
                  onChange={(e) => setDesdeFecha(e.target.value)}
                  className={`mt-1 ${FARM_UI.input} !min-h-[46px] !text-sm`}
                />
              </div>
              <div>
                <label className={`block text-xs font-semibold ${FARM_UI.mutedText}`}>Hasta</label>
                <input
                  type="date"
                  value={hastaFecha}
                  onChange={(e) => setHastaFecha(e.target.value)}
                  className={`mt-1 ${FARM_UI.input} !min-h-[46px] !text-sm`}
                />
              </div>
            </div>
          )}
        </div>

        {msg && (
          <div className="mt-4 rounded-2xl border border-[#5B8C3A]/40 bg-[#EDF5E6] px-3.5 py-2.5 text-xs font-semibold text-[#2A4B16] dark:border-[#82B95C]/40 dark:bg-[#233818] dark:text-[#B9E29A]">
            {msg}
          </div>
        )}

        <div className="mt-5 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          <button
            type="button"
            disabled={busy}
            onClick={() => runExport(false)}
            className={FARM_UI.btnPrimary}
          >
            <Download className="h-4 w-4" strokeWidth={2.25} />
            Descargar .xlsx
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => runExport(true)}
            className={FARM_UI.btnSecondary}
          >
            <Share2 className="h-4 w-4" strokeWidth={2.25} />
            Compartir
          </button>
        </div>

        <div className="mt-4 border-t border-[#DCC3A1] pt-4 dark:border-[#5C402D]">
          <label className={`inline-flex min-h-[48px] w-full cursor-pointer items-center justify-center gap-2 rounded-full border-2 border-dashed border-[#C9A882] bg-[#FFF8EC]/70 px-4 text-xs font-bold hover:bg-[#F7EBD5]/70 dark:border-[#5C402D] dark:bg-[#241710] dark:hover:bg-[#3F2B20] ${FARM_UI.mutedText}`}>
            <Upload className="h-4 w-4" strokeWidth={2.25} />
            Importar datos desde Excel (.xlsx con hojas Levante / PROD)
            <input
              type="file"
              accept=".xlsx,.xls"
              className="sr-only"
              onChange={async (e) => {
                const f = e.target.files?.[0];
                if (!f) return;
                setBusy(true);
                try {
                  const res = await onImportExcel(f);
                  setMsg(res);
                } catch (err) {
                  setMsg(err instanceof Error ? err.message : 'No se pudo leer el Excel.');
                } finally {
                  setBusy(false);
                  e.target.value = '';
                }
              }}
            />
          </label>
        </div>
      </div>
    </div>
  );
};
