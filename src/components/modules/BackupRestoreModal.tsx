import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  CloudUpload,
  Download,
  FileSpreadsheet,
  FileUp,
  Loader2,
  RefreshCw,
  ShieldCheck,
  X,
  XCircle,
} from 'lucide-react';
import { AppSettings, RolUsuario } from '../../types/farm';
import { FARM_UI } from '../../theme/farmTheme';
import {
  BackupComparisonResult,
  BackupRecordComparisonItem,
  ParsedBackupSource,
  buildFailedRecordsDownloadPayload,
  compareBackupWithCloudSnapshot,
  parseJsonBackupPayload,
} from '../../utils/backupRestore';
import { parseFullExcelBackup } from '../../services/excelService';
import {
  BackupRestoreExecutionReport,
  CloudBackupComparisonSnapshot,
  fetchAllCloudDocsForBackupComparison,
  queueAndUploadBackupSelection,
} from '../../services/firebaseSync';
import { formatCOP, formatPanalesYHuevos } from '../../utils/formatters';

interface BackupRestoreModalProps {
  open: boolean;
  initialFile: File | null;
  farmId: string;
  rol: RolUsuario;
  autor: string;
  settings: AppSettings;
  onClose: () => void;
  onCompleted: () => Promise<void>;
}

type ModalStage = 'idle' | 'comparing' | 'review' | 'uploading' | 'report' | 'error';

export const BackupRestoreModal: React.FC<BackupRestoreModalProps> = ({
  open,
  initialFile,
  farmId,
  rol,
  autor,
  settings,
  onClose,
  onCompleted,
}) => {
  const [stage, setStage] = useState<ModalStage>('idle');
  const [activeFile, setActiveFile] = useState<File | null>(null);
  const [progressMsg, setProgressMsg] = useState('Preparando comparación…');
  const [progressPct, setProgressPct] = useState(0);
  const [uploadProgress, setUploadProgress] = useState({
    phase: '',
    done: 0,
    total: 0,
    currentPath: '',
  });
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [parsedBackup, setParsedBackup] = useState<ParsedBackupSource | null>(null);
  const [cloudSnapshot, setCloudSnapshot] = useState<CloudBackupComparisonSnapshot | null>(null);
  const [comparison, setComparison] = useState<BackupComparisonResult | null>(null);
  const [items, setItems] = useState<BackupRecordComparisonItem[]>([]);
  const [showMissingList, setShowMissingList] = useState(false);
  const [report, setReport] = useState<BackupRestoreExecutionReport | null>(null);

  const isAdmin = rol === 'Administrador';

  const runComparisonForFile = async (file: File) => {
    setActiveFile(file);
    setStage('comparing');
    setErrorMsg(null);
    setReport(null);
    setComparison(null);
    setParsedBackup(null);
    setCloudSnapshot(null);
    setItems([]);
    setProgressPct(5);
    setProgressMsg('Leyendo archivo de respaldo…');

    try {
      if (!isAdmin) {
        throw new Error('Solo el Administrador puede comparar o importar respaldos.');
      }

      const lowerName = file.name.toLowerCase();
      const isExcel = lowerName.endsWith('.xlsx') || lowerName.endsWith('.xls');

      let jsonParsed: ParsedBackupSource | null = null;
      if (!isExcel) {
        const text = await file.text();
        jsonParsed = parseJsonBackupPayload(text, file.name);
      }

      const snapshot = await fetchAllCloudDocsForBackupComparison({
        farmId,
        rol,
        onProgress: (label, pct) => {
          setProgressMsg(label);
          setProgressPct(pct);
        },
      });

      let parsed: ParsedBackupSource;
      if (isExcel) {
        setProgressMsg('Analizando hojas del archivo Excel (.xlsx)…');
        setProgressPct(98);
        parsed = await parseFullExcelBackup(file, {
          farmId,
          autor,
          dispositivoId: settings.dispositivoId,
          cloudCollections: snapshot.collections,
        });
      } else {
        parsed = jsonParsed!;
      }

      const cmp = compareBackupWithCloudSnapshot({
        parsedBackup: parsed,
        cloudCollections: snapshot.collections,
      });

      setParsedBackup(parsed);
      setCloudSnapshot(snapshot);
      setComparison(cmp);
      setItems(cmp.items);
      setShowMissingList(cmp.totals.missingCount <= 25);
      setStage('review');
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'No se pudo comparar el respaldo contra la nube.'
      );
      setStage('error');
    }
  };

  useEffect(() => {
    if (!open) {
      setStage('idle');
      setActiveFile(null);
      setErrorMsg(null);
      setComparison(null);
      setReport(null);
      return;
    }
    if (initialFile) {
      void runComparisonForFile(initialFile);
    } else {
      setStage('idle');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, initialFile]);

  const missingItems = useMemo(
    () => items.filter((it) => it.status === 'missing_in_cloud'),
    [items]
  );
  const classificationRestorableItems = useMemo(
    () => items.filter((it) => it.status === 'different_in_cloud' && it.isClassificationOnlyDiff),
    [items]
  );
  const otherDifferentItems = useMemo(
    () => items.filter((it) => it.status === 'different_in_cloud' && !it.isClassificationOnlyDiff),
    [items]
  );
  const selectedMissingCount = useMemo(
    () => missingItems.filter((it) => it.selectedToImport).length,
    [missingItems]
  );
  const selectedClassificationCount = useMemo(
    () =>
      classificationRestorableItems.filter(
        (it) => it.selectedToImport && it.conflictChoice === 'use_backup'
      ).length,
    [classificationRestorableItems]
  );
  const selectedOtherOverrideCount = useMemo(
    () =>
      otherDifferentItems.filter(
        (it) => it.selectedToImport && it.conflictChoice === 'use_backup'
      ).length,
    [otherDifferentItems]
  );
  const selectedOverrideCount = selectedClassificationCount + selectedOtherOverrideCount;
  const totalSelectedToImport = selectedMissingCount + selectedOverrideCount;

  if (!open || !isAdmin) return null;

  const setConflictChoice = (key: string, choice: 'keep_cloud' | 'use_backup') => {
    setItems((prev) =>
      prev.map((it) =>
        it.key === key
          ? {
              ...it,
              conflictChoice: choice,
              selectedToImport: choice === 'use_backup',
              classificationPatchOnly: Boolean(it.isClassificationOnlyDiff && choice === 'use_backup'),
            }
          : it
      )
    );
  };

  const setAllClassificationChoice = (choice: 'keep_cloud' | 'use_backup') => {
    setItems((prev) =>
      prev.map((it) =>
        it.status === 'different_in_cloud' && it.isClassificationOnlyDiff
          ? {
              ...it,
              conflictChoice: choice,
              selectedToImport: choice === 'use_backup',
              classificationPatchOnly: choice === 'use_backup',
            }
          : it
      )
    );
  };

  const setAllOtherConflictsChoice = (choice: 'keep_cloud' | 'use_backup') => {
    setItems((prev) =>
      prev.map((it) =>
        it.status === 'different_in_cloud' && !it.isClassificationOnlyDiff
          ? {
              ...it,
              conflictChoice: choice,
              selectedToImport: choice === 'use_backup',
            }
          : it
      )
    );
  };

  const toggleMissingItem = (key: string) => {
    setItems((prev) =>
      prev.map((it) =>
        it.key === key && it.status === 'missing_in_cloud'
          ? { ...it, selectedToImport: !it.selectedToImport }
          : it
      )
    );
  };

  const setAllMissingSelected = (selected: boolean) => {
    setItems((prev) =>
      prev.map((it) =>
        it.status === 'missing_in_cloud' ? { ...it, selectedToImport: selected } : it
      )
    );
  };

  const executeUploadForItems = async (itemsToProcess: BackupRecordComparisonItem[], targetTotal: number) => {
    if (!parsedBackup || !cloudSnapshot || targetTotal === 0) return;
    setStage('uploading');
    setErrorMsg(null);
    setUploadProgress({
      phase: 'Preparando cola segura de subida…',
      done: 0,
      total: targetTotal,
      currentPath: '',
    });

    try {
      const execReport = await queueAndUploadBackupSelection({
        farmId,
        rol,
        settings,
        autor,
        selectedItems: itemsToProcess,
        parsedBackup,
        cloudSnapshot,
        onProgress: (info) => setUploadProgress(info),
      });
      setReport(execReport);
      setStage('report');
      await onCompleted();
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Ocurrió un error al subir los registros marcados.'
      );
      setStage('error');
    }
  };

  const handleStartImport = async () => {
    await executeUploadForItems(items, totalSelectedToImport);
  };

  const handleStartClassificationOnlyImport = async () => {
    if (selectedClassificationCount === 0) return;
    const onlyClassificationItems = items.map((it) =>
      it.isClassificationOnlyDiff
        ? it
        : {
            ...it,
            selectedToImport: false,
            conflictChoice: it.status === 'different_in_cloud' ? ('keep_cloud' as const) : it.conflictChoice,
          }
    );
    await executeUploadForItems(onlyClassificationItems, selectedClassificationCount);
  };

  const handleDownloadFailedRecords = () => {
    if (!report || report.failures.length === 0) return;
    const { downloadFileName, jsonText } = buildFailedRecordsDownloadPayload({
      farmId,
      fileName: activeFile?.name || 'respaldo',
      failures: report.failures,
    });
    const blob = new Blob([jsonText], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = downloadFileName;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#1A120B]/75 p-3 backdrop-blur-[2px] sm:p-5"
      role="dialog"
      aria-modal="true"
    >
      <div
        className={`${FARM_UI.card} flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden shadow-2xl`}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#E8D9B8] px-5 py-4 dark:border-[#4A3625]">
          <div className="flex items-center gap-2.5">
            <ShieldCheck className="h-5 w-5 text-[#1F4A2A] dark:text-[#7CD481]" strokeWidth={2} />
            <div>
              <h3 className={`text-base ${FARM_UI.headingText}`}>
                Restaurar respaldo sin pisar la nube
              </h3>
              {activeFile && (
                <p className={`text-xs ${FARM_UI.mutedText}`}>
                  Archivo: <strong>{activeFile.name}</strong>
                  {parsedBackup?.exportedAt
                    ? ` · Exportado: ${new Date(parsedBackup.exportedAt).toLocaleString('es-CO')}`
                    : ''}
                </p>
              )}
            </div>
          </div>
          <button
            type="button"
            disabled={stage === 'comparing' || stage === 'uploading'}
            onClick={onClose}
            className={`flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full hover:bg-[#FFF8EC] disabled:opacity-40 dark:hover:bg-[#312317] ${FARM_UI.mutedText}`}
            aria-label="Cerrar"
          >
            <X className="h-5 w-5" strokeWidth={2} />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4">
          {stage === 'idle' && (
            <div className="space-y-4 py-4">
              <div className="rounded-[16px] border border-[#1E5A78]/35 bg-[#E6F1F6] px-4 py-3 text-sm text-[#16445B] dark:border-[#7CC2E4]/35 dark:bg-[#162C37] dark:text-[#BEE5F8]">
                <p className="font-bold">Comparación previa obligatoria (solo lectura)</p>
                <p className="mt-1 text-[13px]">
                  Primero comparamos cada registro de tu copia JSON o Excel contra lo que existe en
                  la nube. No se escribe ni se borra nada hasta que revises y confirmes.
                </p>
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <label className={`cursor-pointer ${FARM_UI.btnSecondary} !justify-center`}>
                  <FileUp className="h-4 w-4" strokeWidth={2} />
                  Elegir respaldo JSON (.json)
                  <input
                    type="file"
                    accept="application/json,.json"
                    className="sr-only"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) void runComparisonForFile(f);
                      e.target.value = '';
                    }}
                  />
                </label>
                <label className={`cursor-pointer ${FARM_UI.btnSecondary} !justify-center`}>
                  <FileSpreadsheet className="h-4 w-4" strokeWidth={2} />
                  Elegir respaldo Excel (.xlsx)
                  <input
                    type="file"
                    accept=".xlsx,.xls"
                    className="sr-only"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) void runComparisonForFile(f);
                      e.target.value = '';
                    }}
                  />
                </label>
              </div>
            </div>
          )}

          {stage === 'comparing' && (
            <div className="space-y-4 py-8 text-center">
              <Loader2 className="mx-auto h-9 w-9 animate-spin text-[#1F4A2A] dark:text-[#7CD481]" />
              <div>
                <p className={`text-base font-bold ${FARM_UI.headingText}`}>
                  Comparando respaldo contra la nube…
                </p>
                <p className={`mt-1 text-sm ${FARM_UI.mutedText}`}>{progressMsg}</p>
                <p className="mt-1 text-xs font-semibold text-[#1F4A2A] dark:text-[#7CD481]">
                  Modo solo lectura: todavía no se ha modificado ningún dato.
                </p>
              </div>
              <div className="mx-auto h-2.5 w-full max-w-md overflow-hidden rounded-full bg-[#EFE4CC] dark:bg-[#3A2B1D]">
                <div
                  className="h-full rounded-full bg-[#1F4A2A] transition-all duration-300 dark:bg-[#49A457]"
                  style={{ width: `${Math.max(5, progressPct)}%` }}
                />
              </div>
            </div>
          )}

          {stage === 'error' && (
            <div className="space-y-4 py-4">
              <div className={`${FARM_UI.alertDanger} px-4 py-3 text-sm`}>
                <p className="font-bold">No se pudo completar el proceso</p>
                <p className="mt-1">{errorMsg}</p>
              </div>
              <div className="flex flex-wrap gap-2.5">
                {activeFile && (
                  <button
                    type="button"
                    onClick={() => void runComparisonForFile(activeFile)}
                    className={FARM_UI.btnPrimary}
                  >
                    <RefreshCw className="h-4 w-4" strokeWidth={2} />
                    Reintentar comparación
                  </button>
                )}
                <button type="button" onClick={onClose} className={FARM_UI.btnSecondary}>
                  Cerrar
                </button>
              </div>
            </div>
          )}

          {stage === 'review' && comparison && (
            <>
              {/* Totales de comparación */}
              <div className="grid grid-cols-3 gap-2.5">
                <div className="rounded-[16px] border border-[#2D6E3E]/30 bg-[#EBF7EE] p-3 text-center dark:border-[#49A457]/30 dark:bg-[#193320]">
                  <p className="text-xl font-extrabold tabular-nums text-[#1F4A2A] dark:text-[#8BE296]">
                    {comparison.totals.missingCount}
                  </p>
                  <p className="text-[12px] font-bold text-[#1F4A2A] dark:text-[#8BE296]">
                    Faltan en la nube
                  </p>
                </div>
                <div className="rounded-[16px] border border-[#C98A1B]/35 bg-[#FFF6E0] p-3 text-center dark:border-[#F0B84D]/35 dark:bg-[#382811]">
                  <p className="text-xl font-extrabold tabular-nums text-[#8F5A00] dark:text-[#F6C868]">
                    {comparison.totals.differentCount}
                  </p>
                  <p className="text-[12px] font-bold text-[#8F5A00] dark:text-[#F6C868]">
                    Existen pero distintos
                  </p>
                </div>
                <div className="rounded-[16px] border border-[#E8D9B8] bg-[#FFF8EC] p-3 text-center dark:border-[#4A3625] dark:bg-[#2C2016]">
                  <p className={`text-xl font-extrabold tabular-nums ${FARM_UI.headingText}`}>
                    {comparison.totals.equalCount}
                  </p>
                  <p className={`text-[12px] font-bold ${FARM_UI.mutedText}`}>
                    Ya están igual
                  </p>
                </div>
              </div>

              {comparison.warnings.length > 0 && (
                <div className={`${FARM_UI.alertWarning} px-4 py-3 text-[13px]`}>
                  <p className="font-bold">Notas al leer el respaldo:</p>
                  <ul className="mt-1 list-disc space-y-0.5 pl-4">
                    {comparison.warnings.map((w, i) => (
                      <li key={i}>{w}</li>
                    ))}
                  </ul>
                </div>
              )}

              {/* Tabla por colección */}
              <div className="overflow-x-auto rounded-[16px] border border-[#E8D9B8] dark:border-[#4A3625]">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#FFF8EC] text-[#5C4430] dark:bg-[#2C2016] dark:text-[#E8D9B8]">
                    <tr>
                      <th className="px-3 py-2.5 font-bold">Colección</th>
                      <th className="px-2.5 py-2.5 text-right font-bold">Respaldo</th>
                      <th className="px-2.5 py-2.5 text-right font-bold">Igual en nube</th>
                      <th className="px-2.5 py-2.5 text-right font-bold">Distintos</th>
                      <th className="px-3 py-2.5 text-right font-bold">Faltan en nube</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EFE4CC] dark:divide-[#3D2C1E]">
                    {comparison.summaries.map((s) => (
                      <tr key={s.tableName}>
                        <td className={`px-3 py-2 font-semibold ${FARM_UI.headingText}`}>
                          {s.label}
                        </td>
                        <td className="px-2.5 py-2 text-right tabular-nums">{s.totalInBackup}</td>
                        <td className="px-2.5 py-2 text-right tabular-nums text-[#6E5640] dark:text-[#C9B39B]">
                          {s.equalCount}
                        </td>
                        <td className="px-2.5 py-2 text-right font-bold tabular-nums text-[#9A6000] dark:text-[#F6C868]">
                          {s.differentCount}
                        </td>
                        <td className="px-3 py-2 text-right font-bold tabular-nums text-[#1F4A2A] dark:text-[#8BE296]">
                          {s.missingCount}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Recogidas con clasificación restaurable automáticamente */}
              {classificationRestorableItems.length > 0 && (
                <div className="space-y-3 rounded-[18px] border border-[#2D6E3E]/45 bg-[#EFF8F1] p-4 dark:border-[#49A457]/40 dark:bg-[#162C1C]">
                  <div className="flex flex-wrap items-start justify-between gap-2.5">
                    <div>
                      <p className="text-sm font-extrabold text-[#1F4A2A] dark:text-[#8BE296]">
                        Recogidas con clasificación restaurable ({classificationRestorableItems.length})
                      </p>
                      <p className="mt-0.5 text-xs text-[#235430] dark:text-[#BCEAC2]">
                        Su única diferencia es la <strong>clasificación</strong> (huevos por calidad y
                        sin clasificar). Se suben uno por uno actualizando{' '}
                        <strong>solo la clasificación</strong>, conservando intactos{' '}
                        <code>cantidad</code>, <code>hora</code>, <code>autor</code>,{' '}
                        <code>creadoEn</code> y <code>granjaId</code> de la nube, marcados como{' '}
                        <strong>migrado</strong>.
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => setAllClassificationChoice('use_backup')}
                        className="min-h-[38px] rounded-full bg-[#1F4A2A] px-3 text-xs font-bold text-white hover:bg-[#173920]"
                      >
                        Aplicar todas ({classificationRestorableItems.length})
                      </button>
                      <button
                        type="button"
                        onClick={() => setAllClassificationChoice('keep_cloud')}
                        className="min-h-[38px] rounded-full border border-[#1F4A2A]/40 bg-white px-3 text-xs font-bold text-[#1F4A2A] hover:bg-[#E4F3E8] dark:bg-[#1C2A20] dark:text-[#8BE296]"
                      >
                        Omitir todas
                      </button>
                    </div>
                  </div>

                  {selectedClassificationCount > 0 && (
                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-[12px] border border-[#2D6E3E]/30 bg-white/80 px-3 py-2.5 dark:bg-[#112115]">
                      <p className="text-xs font-semibold text-[#1F4A2A] dark:text-[#BCEAC2]">
                        Marcadas para restaurar clasificación:{' '}
                        <strong>{selectedClassificationCount}</strong> de{' '}
                        {classificationRestorableItems.length}
                      </p>
                      <button
                        type="button"
                        onClick={() => void handleStartClassificationOnlyImport()}
                        className="inline-flex min-h-[38px] items-center gap-1.5 rounded-full bg-[#1F4A2A] px-3.5 text-xs font-bold text-white hover:bg-[#173920]"
                      >
                        <CloudUpload className="h-3.5 w-3.5" strokeWidth={2} />
                        Restaurar solo clasificación ({selectedClassificationCount})
                      </button>
                    </div>
                  )}

                  <div className="max-h-72 space-y-2 overflow-y-auto pr-1">
                    {classificationRestorableItems.map((item) => (
                      <div
                        key={item.key}
                        className="rounded-[14px] border border-[#BFE2C6] bg-white p-3 dark:border-[#2E5E39] dark:bg-[#121D15]"
                      >
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div>
                            <p className={`text-sm font-bold ${FARM_UI.headingText}`}>
                              {item.summaryTitle}
                            </p>
                            <p className={`text-xs ${FARM_UI.mutedText}`}>{item.summarySubtitle}</p>
                          </div>
                          <div className="flex gap-1.5">
                            <button
                              type="button"
                              onClick={() => setConflictChoice(item.key, 'use_backup')}
                              className={`min-h-[36px] rounded-full px-3 text-xs font-bold transition-colors ${
                                item.conflictChoice === 'use_backup'
                                  ? 'bg-[#1F4A2A] text-white dark:bg-[#2E6F3E]'
                                  : 'border border-[#D8C5A0] text-[#5C4430] dark:border-[#4A3625] dark:text-[#E8D9B8]'
                              }`}
                            >
                              Usar clasificación del respaldo
                            </button>
                            <button
                              type="button"
                              onClick={() => setConflictChoice(item.key, 'keep_cloud')}
                              className={`min-h-[36px] rounded-full px-3 text-xs font-bold transition-colors ${
                                item.conflictChoice === 'keep_cloud'
                                  ? 'bg-[#7B4D00] text-white'
                                  : 'border border-[#D8C5A0] text-[#5C4430] dark:border-[#4A3625] dark:text-[#E8D9B8]'
                              }`}
                            >
                              Conservar nube
                            </button>
                          </div>
                        </div>

                        <div className="mt-2 overflow-x-auto rounded-[10px] border border-[#DCEEE0] dark:border-[#27462E]">
                          <table className="w-full text-left text-xs">
                            <thead className="bg-[#F3FAF5] text-[#1F4A2A] dark:bg-[#182B1D] dark:text-[#9CE4A6]">
                              <tr>
                                <th className="px-2.5 py-1.5 font-bold">En la nube</th>
                                <th className="px-2.5 py-1.5 font-bold">Clasificación en respaldo</th>
                              </tr>
                            </thead>
                            <tbody>
                              {item.fieldDiffs.map((d) => (
                                <tr key={d.field}>
                                  <td className="px-2.5 py-1.5 text-[#7B4D00] dark:text-[#F6C868]">
                                    {d.cloudValue}
                                  </td>
                                  <td className="px-2.5 py-1.5 font-semibold text-[#1F4A2A] dark:text-[#8BE296]">
                                    {d.backupValue}
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Otras diferencias: La nube manda */}
              {otherDifferentItems.length > 0 && (
                <div className="space-y-3 rounded-[18px] border border-[#C98A1B]/45 bg-[#FFF9ED] p-4 dark:border-[#F0B84D]/35 dark:bg-[#2F2312]">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="text-sm font-extrabold text-[#7B4D00] dark:text-[#F6C868]">
                        Otros registros distintos entre nube y respaldo ({otherDifferentItems.length})
                      </p>
                      <p className="text-xs text-[#7B4D00]/90 dark:text-[#EAD5AC]">
                        Por seguridad la nube manda y ninguno se importa por defecto. Decide uno por
                        uno o todos juntos.
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => setAllOtherConflictsChoice('keep_cloud')}
                        className="min-h-[40px] rounded-full border border-[#8F5A00]/40 bg-white px-3 text-xs font-bold text-[#7B4D00] hover:bg-[#FFF3D6] dark:bg-[#24190E] dark:text-[#F6C868]"
                      >
                        Conservar todos de la nube
                      </button>
                      <button
                        type="button"
                        onClick={() => setAllOtherConflictsChoice('use_backup')}
                        className="min-h-[40px] rounded-full border border-[#8F5A00] bg-[#8F5A00] px-3 text-xs font-bold text-white hover:bg-[#734800]"
                      >
                        Usar respaldo en todos
                      </button>
                    </div>
                  </div>

                  <div className="space-y-2.5">
                    {otherDifferentItems.map((item) => (
                      <div
                        key={item.key}
                        className="rounded-[14px] border border-[#E6CE9E] bg-white p-3 dark:border-[#5C4527] dark:bg-[#1E160D]"
                      >
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div>
                            <span className="text-[11px] font-bold uppercase tracking-wide text-[#8F5A00] dark:text-[#F6C868]">
                              {item.tableLabel}
                            </span>
                            <p className={`text-sm font-bold ${FARM_UI.headingText}`}>
                              {item.summaryTitle}
                            </p>
                            <p className={`text-xs ${FARM_UI.mutedText}`}>{item.summarySubtitle}</p>
                          </div>
                          <div className="flex gap-1.5">
                            <button
                              type="button"
                              onClick={() => setConflictChoice(item.key, 'keep_cloud')}
                              className={`min-h-[38px] rounded-full px-3 text-xs font-bold transition-colors ${
                                item.conflictChoice === 'keep_cloud'
                                  ? 'bg-[#1F4A2A] text-white dark:bg-[#2E6F3E]'
                                  : 'border border-[#D8C5A0] text-[#5C4430] dark:border-[#4A3625] dark:text-[#E8D9B8]'
                              }`}
                            >
                              Conservar el de la nube
                            </button>
                            <button
                              type="button"
                              onClick={() => setConflictChoice(item.key, 'use_backup')}
                              className={`min-h-[38px] rounded-full px-3 text-xs font-bold transition-colors ${
                                item.conflictChoice === 'use_backup'
                                  ? 'bg-[#9A5B00] text-white'
                                  : 'border border-[#D8C5A0] text-[#5C4430] dark:border-[#4A3625] dark:text-[#E8D9B8]'
                              }`}
                            >
                              Usar el del respaldo
                            </button>
                          </div>
                        </div>

                        <div className="mt-2.5 overflow-x-auto rounded-[10px] border border-[#EFE4CC] dark:border-[#3D2C1E]">
                          <table className="w-full text-left text-xs">
                            <thead className="bg-[#FAF2E1] text-[#5C4430] dark:bg-[#2A1F14] dark:text-[#E8D9B8]">
                              <tr>
                                <th className="px-2.5 py-1.5 font-bold">Campo</th>
                                <th className="px-2.5 py-1.5 font-bold">En la nube</th>
                                <th className="px-2.5 py-1.5 font-bold">En el respaldo</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-[#EFE4CC] dark:divide-[#3D2C1E]">
                              {item.fieldDiffs.map((d) => (
                                <tr key={d.field}>
                                  <td className="px-2.5 py-1.5 font-semibold">{d.label}</td>
                                  <td className="px-2.5 py-1.5 text-[#1F4A2A] dark:text-[#8BE296]">
                                    {d.cloudValue}
                                  </td>
                                  <td className="px-2.5 py-1.5 text-[#9A5B00] dark:text-[#F6C868]">
                                    {d.backupValue}
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Faltan en la nube (marcados por defecto) */}
              {missingItems.length > 0 && (
                <div className="rounded-[18px] border border-[#E8D9B8] bg-[#FFFDF8] p-4 dark:border-[#4A3625] dark:bg-[#241B12]">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => setShowMissingList((v) => !v)}
                      className={`flex min-h-[42px] items-center gap-2 text-left text-sm font-extrabold ${FARM_UI.headingText}`}
                    >
                      {showMissingList ? (
                        <ChevronUp className="h-4 w-4" />
                      ) : (
                        <ChevronDown className="h-4 w-4" />
                      )}
                      Registros que faltan en la nube ({selectedMissingCount} de{' '}
                      {missingItems.length} marcados)
                    </button>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => setAllMissingSelected(true)}
                        className="min-h-[36px] rounded-full border border-[#D8C5A0] px-3 text-xs font-bold hover:bg-[#FFF8EC] dark:border-[#4A3625]"
                      >
                        Marcar todos
                      </button>
                      <button
                        type="button"
                        onClick={() => setAllMissingSelected(false)}
                        className="min-h-[36px] rounded-full border border-[#D8C5A0] px-3 text-xs font-bold hover:bg-[#FFF8EC] dark:border-[#4A3625]"
                      >
                        Desmarcar todos
                      </button>
                    </div>
                  </div>

                  {showMissingList && (
                    <div className="mt-3 max-h-64 space-y-1.5 overflow-y-auto pr-1">
                      {missingItems.map((it) => (
                        <label
                          key={it.key}
                          className="flex cursor-pointer items-center gap-3 rounded-[12px] border border-[#EFE4CC] bg-white px-3 py-2 text-xs hover:bg-[#FFF8EC] dark:border-[#3D2C1E] dark:bg-[#1B140C] dark:hover:bg-[#2B1F14]"
                        >
                          <input
                            type="checkbox"
                            checked={it.selectedToImport}
                            onChange={() => toggleMissingItem(it.key)}
                            className="h-4 w-4 accent-[#1F4A2A]"
                          />
                          <div className="min-w-0 flex-1">
                            <p className={`truncate font-bold ${FARM_UI.headingText}`}>
                              [{it.tableLabel}] {it.summaryTitle}
                            </p>
                            <p className={`truncate ${FARM_UI.mutedText}`}>{it.summarySubtitle}</p>
                          </div>
                        </label>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {comparison.totals.missingCount === 0 && comparison.totals.differentCount === 0 && (
                <div className={`${FARM_UI.alertSuccess} px-4 py-3 text-sm font-semibold`}>
                  Todos los registros de este respaldo ya existen exactamente igual en la nube. No
                  falta nada por subir.
                </div>
              )}
            </>
          )}

          {stage === 'uploading' && (
            <div className="space-y-4 py-8 text-center">
              <CloudUpload className="mx-auto h-10 w-10 animate-pulse text-[#1F4A2A] dark:text-[#7CD481]" />
              <div>
                <p className={`text-base font-bold ${FARM_UI.headingText}`}>{uploadProgress.phase}</p>
                <p className={`mt-1 text-sm tabular-nums ${FARM_UI.mutedText}`}>
                  Progreso: <strong>{uploadProgress.done}</strong> de{' '}
                  <strong>{Math.max(1, uploadProgress.total)}</strong>
                </p>
                {uploadProgress.currentPath && (
                  <p className="mt-1 truncate text-xs text-[#7B624B] dark:text-[#B9A48E]">
                    {uploadProgress.currentPath}
                  </p>
                )}
              </div>
              <div className="mx-auto h-2.5 w-full max-w-md overflow-hidden rounded-full bg-[#EFE4CC] dark:bg-[#3A2B1D]">
                <div
                  className="h-full rounded-full bg-[#1F4A2A] transition-all duration-200 dark:bg-[#49A457]"
                  style={{
                    width: `${
                      uploadProgress.total > 0
                        ? Math.min(100, Math.round((uploadProgress.done / uploadProgress.total) * 100))
                        : 10
                    }%`,
                  }}
                />
              </div>
            </div>
          )}

          {stage === 'report' && report && (
            <div className="space-y-4">
              {/* Resumen subida */}
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                <div className="rounded-[16px] border border-[#2D6E3E]/30 bg-[#EBF7EE] p-3 text-center dark:border-[#49A457]/30 dark:bg-[#193320]">
                  <p className="text-xl font-extrabold tabular-nums text-[#1F4A2A] dark:text-[#8BE296]">
                    {report.uploadedCount}
                  </p>
                  <p className="text-[12px] font-bold text-[#1F4A2A] dark:text-[#8BE296]">
                    Subidos
                  </p>
                  {report.repairedAndMigratedCount > 0 && (
                    <p className="text-[11px] text-[#2B6A3B] dark:text-[#A4E9AC]">
                      ({report.repairedAndMigratedCount} migrados)
                    </p>
                  )}
                </div>
                <div className="rounded-[16px] border border-[#E8D9B8] bg-[#FFF8EC] p-3 text-center dark:border-[#4A3625] dark:bg-[#2C2016]">
                  <p className={`text-xl font-extrabold tabular-nums ${FARM_UI.headingText}`}>
                    {report.alreadySyncedCount}
                  </p>
                  <p className={`text-[12px] font-bold ${FARM_UI.mutedText}`}>Ya estaban</p>
                </div>
                <div className="rounded-[16px] border border-[#C62828]/30 bg-[#FDECEC] p-3 text-center dark:border-[#F87171]/30 dark:bg-[#3B1717]">
                  <p className="text-xl font-extrabold tabular-nums text-[#B91C1C] dark:text-[#FCA5A5]">
                    {report.failedCount}
                  </p>
                  <p className="text-[12px] font-bold text-[#B91C1C] dark:text-[#FCA5A5]">
                    Fallidos
                  </p>
                </div>
                <div className="rounded-[16px] border border-[#C98A1B]/35 bg-[#FFF6E0] p-3 text-center dark:border-[#F0B84D]/35 dark:bg-[#382811]">
                  <p className="text-xl font-extrabold tabular-nums text-[#8F5A00] dark:text-[#F6C868]">
                    {report.remainingPendingCount}
                  </p>
                  <p className="text-[12px] font-bold text-[#8F5A00] dark:text-[#F6C868]">
                    Pendientes en cola
                  </p>
                </div>
              </div>

              {report.abortedByQuotaOrOffline && (
                <div className={`${FARM_UI.alertWarning} px-4 py-3 text-sm`}>
                  <p className="font-bold">Subida pausada con seguridad</p>
                  <p className="mt-1 text-[13px]">{report.abortedByQuotaOrOffline}</p>
                </div>
              )}

              {/* Registros fallidos + descarga */}
              {report.failures.length > 0 && (
                <div className="space-y-2.5 rounded-[16px] border border-[#C62828]/35 bg-[#FEF2F2] p-4 dark:border-[#F87171]/35 dark:bg-[#341616]">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-sm font-extrabold text-[#991B1B] dark:text-[#FCA5A5]">
                      Detalle de registros rechazados ({report.failures.length})
                    </p>
                    <button
                      type="button"
                      onClick={handleDownloadFailedRecords}
                      className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full bg-[#B91C1C] px-3.5 text-xs font-bold text-white hover:bg-[#991B1B]"
                    >
                      <Download className="h-3.5 w-3.5" strokeWidth={2} />
                      Descargar registros fallidos
                    </button>
                  </div>
                  <div className="max-h-48 space-y-1.5 overflow-y-auto text-xs">
                    {report.failures.map((f, idx) => (
                      <div
                        key={`${f.path}-${idx}`}
                        className="rounded-[10px] border border-[#FCA5A5]/50 bg-white px-3 py-2 dark:bg-[#1E1010]"
                      >
                        <p className="font-bold text-[#991B1B] dark:text-[#FCA5A5]">{f.path}</p>
                        <p className="text-[#4A2020] dark:text-[#FECACA]">{f.reason}</p>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Consecutivos de facturas y recibos */}
              {report.consecutivesResult && (
                <div className="rounded-[16px] border border-[#E8D9B8] bg-[#FFF8EC] p-3.5 text-xs dark:border-[#4A3625] dark:bg-[#2C2016]">
                  <p className={`font-extrabold ${FARM_UI.headingText}`}>
                    Consecutivos de facturación y recibos
                  </p>
                  {report.consecutivesResult.error ? (
                    <p className="mt-1 text-[#991B1B] dark:text-[#FCA5A5]">
                      {report.consecutivesResult.error}
                    </p>
                  ) : (
                    <p className={`mt-1 ${FARM_UI.mutedText}`}>
                      Próxima factura en nube:{' '}
                      <strong>
                        {report.consecutivesResult.facturasBefore} →{' '}
                        {report.consecutivesResult.facturasAfter}
                      </strong>{' '}
                      · Próximo recibo:{' '}
                      <strong>
                        {report.consecutivesResult.recibosBefore} →{' '}
                        {report.consecutivesResult.recibosAfter}
                      </strong>
                    </p>
                  )}
                </div>
              )}

              {/* Informe específico de clasificación de recogidas */}
              {report.recogidaClassificationStats && (
                <div className="space-y-2 rounded-[16px] border border-[#2D6E3E]/35 bg-[#EFF8F1] p-4 dark:border-[#49A457]/35 dark:bg-[#162C1C]">
                  <p className="text-sm font-extrabold text-[#1F4A2A] dark:text-[#8BE296]">
                    Informe de recogidas y clasificación
                  </p>
                  <div className="grid grid-cols-3 gap-2 text-center text-xs">
                    <div className="rounded-[12px] bg-white px-2.5 py-2 dark:bg-[#112115]">
                      <p className="text-lg font-extrabold tabular-nums text-[#1F4A2A] dark:text-[#8BE296]">
                        {report.recogidaClassificationStats.updatedCount}
                      </p>
                      <p className="font-bold text-[#235430] dark:text-[#BCEAC2]">Actualizadas</p>
                    </div>
                    <div className="rounded-[12px] bg-white px-2.5 py-2 dark:bg-[#112115]">
                      <p className={`text-lg font-extrabold tabular-nums ${FARM_UI.headingText}`}>
                        {report.recogidaClassificationStats.alreadyEqualCount}
                      </p>
                      <p className={`font-bold ${FARM_UI.mutedText}`}>Ya estaban iguales</p>
                    </div>
                    <div className="rounded-[12px] bg-white px-2.5 py-2 dark:bg-[#112115]">
                      <p className="text-lg font-extrabold tabular-nums text-[#B91C1C] dark:text-[#FCA5A5]">
                        {report.recogidaClassificationStats.failedCount}
                      </p>
                      <p className="font-bold text-[#B91C1C] dark:text-[#FCA5A5]">Fallaron</p>
                    </div>
                  </div>
                </div>
              )}

              {/* Verificación automática de saldo de bodega */}
              {report.bodegaError && (
                <div className={`${FARM_UI.alertWarning} px-4 py-3 text-xs`}>
                  No se pudo verificar automáticamente el saldo de bodega: {report.bodegaError}
                </div>
              )}

              {/* Recálculo de bodega con todo el historial por calidad */}
              {report.bodegaExpectedComparison && (
                <div className="space-y-2.5 rounded-[16px] border border-[#E8D9B8] bg-white p-4 dark:border-[#4A3625] dark:bg-[#1E160D]">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      {report.bodegaExpectedComparison.allMatchExpected ? (
                        <CheckCircle2 className="h-5 w-5 text-[#1F4A2A] dark:text-[#7CD481]" />
                      ) : (
                        <AlertTriangle className="h-5 w-5 text-[#C98A1B]" />
                      )}
                      <div>
                        <p className={`text-sm font-extrabold ${FARM_UI.headingText}`}>
                          Bodega recalculada (historial completo):{' '}
                          {report.bodegaExpectedComparison.totalActualHuevos.toLocaleString('es-CO')} huevos
                        </p>
                        <p className={`text-xs ${FARM_UI.mutedText}`}>
                          Referencia esperada:{' '}
                          <strong>
                            {report.bodegaExpectedComparison.totalExpectedHuevos.toLocaleString('es-CO')} huevos
                          </strong>{' '}
                          ·{' '}
                          {report.bodegaExpectedComparison.allMatchExpected
                            ? 'Coincide exactamente en todas las calidades'
                            : `Diferencia total: ${
                                report.bodegaExpectedComparison.totalDiffHuevos > 0 ? '+' : ''
                              }${report.bodegaExpectedComparison.totalDiffHuevos} huevos`}
                        </p>
                      </div>
                    </div>
                  </div>

                  <div className="overflow-x-auto rounded-[10px] border border-[#EFE4CC] dark:border-[#3D2C1E]">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-[#FFF8EC] dark:bg-[#2C2016]">
                        <tr>
                          <th className="px-2.5 py-1.5 font-bold">Calidad</th>
                          <th className="px-2.5 py-1.5 text-right font-bold">Saldo actual</th>
                          <th className="px-2.5 py-1.5 text-right font-bold">Esperado</th>
                          <th className="px-2.5 py-1.5 text-right font-bold">Dif.</th>
                          <th className="px-2.5 py-1.5 text-center font-bold">Estado</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#EFE4CC] dark:divide-[#3D2C1E]">
                        {report.bodegaExpectedComparison.rows.map((r) => (
                          <tr key={r.calidad}>
                            <td className="px-2.5 py-1.5 font-bold">{r.label}</td>
                            <td className="px-2.5 py-1.5 text-right font-semibold tabular-nums">
                              {r.actualHuevos.toLocaleString('es-CO')} h. (
                              {formatPanalesYHuevos(r.actualHuevos)})
                            </td>
                            <td className="px-2.5 py-1.5 text-right tabular-nums">
                              {r.expectedHuevos.toLocaleString('es-CO')} h.
                            </td>
                            <td
                              className={`px-2.5 py-1.5 text-right font-bold tabular-nums ${
                                r.matches
                                  ? 'text-[#1F4A2A] dark:text-[#8BE296]'
                                  : 'text-[#B91C1C] dark:text-[#FCA5A5]'
                              }`}
                            >
                              {r.diferenciaHuevos === 0
                                ? '0'
                                : `${r.diferenciaHuevos > 0 ? '+' : ''}${r.diferenciaHuevos}`}
                            </td>
                            <td className="px-2.5 py-1.5 text-center">
                              {r.matches ? (
                                <CheckCircle2 className="mx-auto h-4 w-4 text-[#1F4A2A] dark:text-[#7CD481]" />
                              ) : (
                                <XCircle className="mx-auto h-4 w-4 text-[#B91C1C]" />
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  {!report.bodegaExpectedComparison.allMatchExpected &&
                    report.bodegaExpectedComparison.summaryReasons.length > 0 && (
                      <div className={`${FARM_UI.alertWarning} px-3.5 py-2.5 text-xs`}>
                        <p className="font-bold">Explicación de diferencias por calidad:</p>
                        <ul className="mt-1 list-disc space-y-0.5 pl-4">
                          {report.bodegaExpectedComparison.summaryReasons.map((reason, idx) => (
                            <li key={idx}>{reason}</li>
                          ))}
                        </ul>
                      </div>
                    )}
                </div>
              )}

              {report.bodegaVerification && (
                <div className="space-y-2 rounded-[16px] border border-[#E8D9B8] bg-white p-4 dark:border-[#4A3625] dark:bg-[#1E160D]">
                  <div className="flex items-center gap-2">
                    {report.bodegaVerification.allMatch ? (
                      <CheckCircle2 className="h-5 w-5 text-[#1F4A2A] dark:text-[#7CD481]" />
                    ) : (
                      <AlertTriangle className="h-5 w-5 text-[#C98A1B]" />
                    )}
                    <p className={`text-sm font-extrabold ${FARM_UI.headingText}`}>
                      Verificación de saldo teléfono vs nube:{' '}
                      {report.bodegaVerification.allMatch
                        ? 'Coincide al 100% con la nube'
                        : 'Hay diferencias pendientes'}
                    </p>
                  </div>
                  <div className="overflow-x-auto rounded-[10px] border border-[#EFE4CC] dark:border-[#3D2C1E]">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-[#FFF8EC] dark:bg-[#2C2016]">
                        <tr>
                          <th className="px-2.5 py-1.5 font-bold">Calidad</th>
                          <th className="px-2.5 py-1.5 font-bold">Teléfono</th>
                          <th className="px-2.5 py-1.5 font-bold">Nube</th>
                          <th className="px-2.5 py-1.5 text-center font-bold">Estado</th>
                        </tr>
                      </thead>
                    <tbody className="divide-y divide-[#EFE4CC] dark:divide-[#3D2C1E]">
                      {report.bodegaVerification.rows.map((r) => (
                        <tr key={r.calidad}>
                          <td className="px-2.5 py-1.5 font-bold">{r.label || r.calidad}</td>
                          <td className="px-2.5 py-1.5 tabular-nums">
                            {formatPanalesYHuevos(r.localSaldo)}
                          </td>
                          <td className="px-2.5 py-1.5 tabular-nums">
                            {formatPanalesYHuevos(r.serverSaldo)}
                          </td>
                          <td className="px-2.5 py-1.5 text-center">
                            {r.matches ? (
                              <CheckCircle2 className="mx-auto h-4 w-4 text-[#1F4A2A] dark:text-[#7CD481]" />
                            ) : (
                              <XCircle className="mx-auto h-4 w-4 text-[#B91C1C]" />
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* Cuadre de cartera por cliente */}
              {report.carteraReconciliation?.hasSalesInBackup && (
                <div className="space-y-2 rounded-[16px] border border-[#E8D9B8] bg-white p-4 dark:border-[#4A3625] dark:bg-[#1E160D]">
                  <div className="flex items-center gap-2">
                    {report.carteraReconciliation.allClientsMatch ? (
                      <CheckCircle2 className="h-5 w-5 text-[#1F4A2A] dark:text-[#7CD481]" />
                    ) : (
                      <AlertTriangle className="h-5 w-5 text-[#C98A1B]" />
                    )}
                    <div>
                      <p className={`text-sm font-extrabold ${FARM_UI.headingText}`}>
                        Cuadre de cartera por cliente
                      </p>
                      <p className={`text-xs ${FARM_UI.mutedText}`}>
                        Respaldo:{' '}
                        <strong>
                          {formatCOP(report.carteraReconciliation.backupTotalAdeudadoCOP)}
                        </strong>{' '}
                        · Actual:{' '}
                        <strong>
                          {formatCOP(report.carteraReconciliation.currentTotalAdeudadoCOP)}
                        </strong>
                      </p>
                    </div>
                  </div>
                  {report.carteraReconciliation.clients.length > 0 && (
                    <div className="max-h-44 overflow-x-auto overflow-y-auto rounded-[10px] border border-[#EFE4CC] dark:border-[#3D2C1E]">
                      <table className="w-full text-left text-xs">
                        <thead className="bg-[#FFF8EC] dark:bg-[#2C2016]">
                          <tr>
                            <th className="px-2.5 py-1.5 font-bold">Cliente</th>
                            <th className="px-2.5 py-1.5 text-right font-bold">Respaldo</th>
                            <th className="px-2.5 py-1.5 text-right font-bold">Actual</th>
                            <th className="px-2.5 py-1.5 text-center font-bold">Cuadre</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#EFE4CC] dark:divide-[#3D2C1E]">
                          {report.carteraReconciliation.clients.map((c) => (
                            <tr key={c.clienteKey}>
                              <td className="px-2.5 py-1.5 font-semibold">{c.clienteNombre}</td>
                              <td className="px-2.5 py-1.5 text-right tabular-nums">
                                {formatCOP(c.backupAdeudadoCOP)}
                              </td>
                              <td className="px-2.5 py-1.5 text-right tabular-nums">
                                {formatCOP(c.currentAdeudadoCOP)}
                              </td>
                              <td className="px-2.5 py-1.5 text-center">
                                {c.matches ? (
                                  <span className="font-bold text-[#1F4A2A] dark:text-[#8BE296]">
                                    OK
                                  </span>
                                ) : (
                                  <span className="font-bold text-[#B91C1C] dark:text-[#FCA5A5]">
                                    Dif: {formatCOP(c.diffCOP)}
                                  </span>
                                )}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#E8D9B8] bg-[#FFFDF8] px-5 py-3.5 dark:border-[#4A3625] dark:bg-[#241B12]">
          {stage === 'review' ? (
            <>
              <p className={`text-xs font-semibold ${FARM_UI.mutedText}`}>
                Marcados para importar: <strong>{totalSelectedToImport}</strong> (
                {selectedMissingCount} faltantes
                {selectedOverrideCount > 0 ? ` + ${selectedOverrideCount} del respaldo` : ''})
              </p>
              <div className="flex flex-wrap gap-2">
                <button type="button" onClick={onClose} className={FARM_UI.btnSecondary}>
                  Cancelar
                </button>
                <button
                  type="button"
                  disabled={totalSelectedToImport === 0}
                  onClick={() => void handleStartImport()}
                  className={FARM_UI.btnPrimary}
                >
                  <CloudUpload className="h-4 w-4" strokeWidth={2} />
                  {selectedOverrideCount > 0
                    ? `Importar ${totalSelectedToImport} marcados`
                    : 'Importar lo que falta'}
                </button>
              </div>
            </>
          ) : stage === 'report' ? (
            <>
              <p className={`text-xs ${FARM_UI.mutedText}`}>
                Los registros importados quedaron sincronizados o en cola segura.
              </p>
              <button type="button" onClick={onClose} className={FARM_UI.btnPrimary}>
                Listo
              </button>
            </>
          ) : (
            <div className="ml-auto">
              <button
                type="button"
                disabled={stage === 'comparing' || stage === 'uploading'}
                onClick={onClose}
                className={FARM_UI.btnSecondary}
              >
                Cerrar
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
