import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Camera,
  Check,
  Droplets,
  Image as ImageIcon,
  Pill,
  Receipt,
  Repeat,
  Stethoscope,
  Tag,
  Trash2,
  Truck,
  Users,
  Wheat,
  X,
} from 'lucide-react';
import { FARM_UI } from '../../theme/farmTheme';
import {
  CategoriaGastoConfig,
  FormaPagoVenta,
  FrecuenciaGastoRecurrente,
  GastoGeneral,
  GastoRecurrente,
  Lote,
  RegistroDiarioLevante,
  RegistroDiarioProduccion,
  RUBROS_PRODUCCION_LABELS,
  UserProfile,
} from '../../types/farm';
import {
  computeRepartoGastoPorLote,
  detectaPalabraConcentrado,
  getNextFechaRecurrente,
} from '../../utils/calculations';
import { formatCOP, formatNumber, todayISO } from '../../utils/formatters';
import { nextHlc } from '../../utils/hlc';
import { compressReceiptImage } from '../../utils/imageCompress';

export function renderCategoriaGastoIcon(icono: string, className = 'h-5 w-5') {
  switch (icono) {
    case 'truck':
      return <Truck className={className} strokeWidth={2} />;
    case 'wheat':
      return <Wheat className={className} strokeWidth={2} />;
    case 'droplets':
      return <Droplets className={className} strokeWidth={2} />;
    case 'pill':
      return <Pill className={className} strokeWidth={2} />;
    case 'users':
      return <Users className={className} strokeWidth={2} />;
    case 'stethoscope':
      return <Stethoscope className={className} strokeWidth={2} />;
    case 'tag':
      return <Tag className={className} strokeWidth={2} />;
    default:
      return <Receipt className={className} strokeWidth={2} />;
  }
}

interface NuevoGastoModalProps {
  open: boolean;
  editingGasto?: GastoGeneral | null;
  prefillFromRecurrente?: GastoRecurrente | null;
  granjaId: string;
  dispositivoId: string;
  activeUser: UserProfile;
  lotes: Lote[];
  registrosLevante: RegistroDiarioLevante[];
  registrosProduccion: RegistroDiarioProduccion[];
  categoriasConfig: CategoriaGastoConfig[];
  sugerenciasOtro: string[];
  onSaveGasto: (
    gasto: GastoGeneral,
    recurrente?: GastoRecurrente | null,
    nuevaSugerenciaOtro?: string
  ) => Promise<void>;
  onOpenEntradaConcentrado?: () => void;
  onClose: () => void;
}

export const NuevoGastoModal: React.FC<NuevoGastoModalProps> = ({
  open,
  editingGasto,
  prefillFromRecurrente,
  granjaId,
  dispositivoId,
  activeUser,
  lotes,
  registrosLevante,
  registrosProduccion,
  categoriasConfig,
  sugerenciasOtro,
  onSaveGasto,
  onOpenEntradaConcentrado,
  onClose,
}) => {
  const isAdmin = activeUser.rol === 'Administrador';
  const activeLotes = useMemo(() => lotes.filter((l) => !l.eliminadoEn), [lotes]);

  const categoriasDisponibles = useMemo(() => {
    return categoriasConfig.filter((c) => !c.oculta && (isAdmin || c.operarioPermitido));
  }, [categoriasConfig, isAdmin]);

  const [fecha, setFecha] = useState(todayISO());
  const [categoriaId, setCategoriaId] = useState<string>('transporte');
  const [nombrePersonalizado, setNombrePersonalizado] = useState('');
  const [descripcion, setDescripcion] = useState('');
  const [valorStr, setValorStr] = useState('');
  const [proveedor, setProveedor] = useState('');
  const [formaPago, setFormaPago] = useState<FormaPagoVenta>('efectivo');
  const [todaLaGranja, setTodaLaGranja] = useState(true);
  const [selectedLoteIds, setSelectedLoteIds] = useState<string[]>([]);
  const [fotoDataUrl, setFotoDataUrl] = useState<string | null>(null);
  const [esRecurrente, setEsRecurrente] = useState(false);
  const [frecuencia, setFrecuencia] = useState<FrecuenciaGastoRecurrente>('mensual');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [busyImage, setBusyImage] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setErrorMsg(null);
    setSaving(false);

    if (editingGasto) {
      setFecha(editingGasto.fecha);
      setCategoriaId(editingGasto.categoriaId);
      setNombrePersonalizado(editingGasto.nombrePersonalizado ?? '');
      setDescripcion(editingGasto.descripcion);
      setValorStr(editingGasto.valorCOP > 0 ? String(editingGasto.valorCOP) : '');
      setProveedor(editingGasto.proveedor);
      setFormaPago(editingGasto.formaPago);
      const isGranja =
        editingGasto.loteIds.length === 0 || editingGasto.loteIds.includes('GRANJA');
      setTodaLaGranja(isGranja);
      setSelectedLoteIds(isGranja ? [] : editingGasto.loteIds);
      setFotoDataUrl(editingGasto.fotoComprobanteDataUrl ?? null);
      setEsRecurrente(false);
      return;
    }

    if (prefillFromRecurrente) {
      setFecha(todayISO());
      setCategoriaId(prefillFromRecurrente.categoriaId);
      setNombrePersonalizado(prefillFromRecurrente.nombrePersonalizado ?? '');
      setDescripcion(prefillFromRecurrente.descripcion);
      setValorStr(
        prefillFromRecurrente.valorCOP > 0 ? String(prefillFromRecurrente.valorCOP) : ''
      );
      setProveedor(prefillFromRecurrente.proveedor);
      setFormaPago(prefillFromRecurrente.formaPago);
      const isGranja =
        prefillFromRecurrente.loteIds.length === 0 ||
        prefillFromRecurrente.loteIds.includes('GRANJA');
      setTodaLaGranja(isGranja);
      setSelectedLoteIds(isGranja ? [] : prefillFromRecurrente.loteIds);
      setFotoDataUrl(null);
      setEsRecurrente(false);
      return;
    }

    setFecha(todayISO());
    setCategoriaId(categoriasDisponibles[0]?.id ?? 'transporte');
    setNombrePersonalizado('');
    setDescripcion('');
    setValorStr('');
    setProveedor('');
    setFormaPago('efectivo');
    setTodaLaGranja(true);
    setSelectedLoteIds([]);
    setFotoDataUrl(null);
    setEsRecurrente(false);
    setFrecuencia('mensual');
  }, [open, editingGasto, prefillFromRecurrente, categoriasDisponibles]);

  const selectedCat = useMemo(
    () => categoriasConfig.find((c) => c.id === categoriaId) ?? categoriasDisponibles[0],
    [categoriasConfig, categoriasDisponibles, categoriaId]
  );

  const valorNum = Math.max(0, Math.round(Number(valorStr) || 0));
  const loteIdsFinal = todaLaGranja
    ? ['GRANJA']
    : selectedLoteIds.length > 0
    ? selectedLoteIds
    : ['GRANJA'];

  const repartoPreview = useMemo(() => {
    const dummyGasto: GastoGeneral = {
      id: 'preview',
      granjaId,
      dispositivoId,
      creadoEn: '',
      actualizadoEn: '',
      eliminadoEn: null,
      autor: '',
      fecha,
      categoriaId,
      descripcion,
      valorCOP: valorNum > 0 ? valorNum : 100000,
      proveedor,
      formaPago,
      loteIds: loteIdsFinal,
      revisadoPorAdmin: isAdmin,
    };
    return computeRepartoGastoPorLote(
      dummyGasto,
      activeLotes,
      registrosLevante,
      registrosProduccion
    );
  }, [
    granjaId,
    dispositivoId,
    fecha,
    categoriaId,
    descripcion,
    valorNum,
    proveedor,
    formaPago,
    loteIdsFinal,
    isAdmin,
    activeLotes,
    registrosLevante,
    registrosProduccion,
  ]);

  const alertaPalabraConcentrado = useMemo(
    () => detectaPalabraConcentrado(`${descripcion} ${proveedor} ${nombrePersonalizado}`),
    [descripcion, proveedor, nombrePersonalizado]
  );

  if (!open) return null;

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setBusyImage(true);
    setErrorMsg(null);
    try {
      const compressed = await compressReceiptImage(file);
      setFotoDataUrl(compressed);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'No se pudo cargar la foto.');
    } finally {
      setBusyImage(false);
    }
  };

  const toggleLote = (id: string) => {
    setTodaLaGranja(false);
    setSelectedLoteIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (!fecha) {
      setErrorMsg('Selecciona la fecha del gasto.');
      return;
    }
    if (categoriaId === 'otro' && !nombrePersonalizado.trim() && !descripcion.trim()) {
      setErrorMsg('Escribe el nombre o descripción del gasto en "Otro".');
      return;
    }
    if (!descripcion.trim() && !(categoriaId === 'otro' && nombrePersonalizado.trim())) {
      setErrorMsg('Escribe una descripción corta para identificar el gasto.');
      return;
    }
    if (valorNum <= 0) {
      setErrorMsg('Ingresa un valor mayor a $0.');
      return;
    }
    if (!todaLaGranja && selectedLoteIds.length === 0) {
      setErrorMsg('Elige al menos un lote o deja marcada la opción "Toda la granja".');
      return;
    }

    setSaving(true);
    try {
      const nowISO = new Date().toISOString();
      const hlc = nextHlc(dispositivoId);
      const autor = `${activeUser.nombre} (${activeUser.rol})`;
      const descFinal =
        descripcion.trim() ||
        (categoriaId === 'otro' ? nombrePersonalizado.trim() : selectedCat?.nombre ?? 'Gasto');

      const gasto: GastoGeneral = {
        id: editingGasto ? editingGasto.id : crypto.randomUUID(),
        granjaId,
        dispositivoId,
        creadoEn: editingGasto ? editingGasto.creadoEn : nowISO,
        actualizadoEn: hlc,
        eliminadoEn: null,
        autor,
        fecha,
        categoriaId,
        nombrePersonalizado:
          categoriaId === 'otro' && nombrePersonalizado.trim()
            ? nombrePersonalizado.trim()
            : undefined,
        descripcion: descFinal,
        valorCOP: valorNum,
        proveedor: proveedor.trim(),
        formaPago,
        loteIds: loteIdsFinal,
        fotoComprobanteDataUrl: fotoDataUrl,
        revisadoPorAdmin: editingGasto ? (isAdmin ? true : editingGasto.revisadoPorAdmin) : isAdmin,
        recurrenteOrigenId:
          prefillFromRecurrente?.id ?? editingGasto?.recurrenteOrigenId ?? null,
      };

      let recurrenteToSave: GastoRecurrente | null = null;
      if (isAdmin && !editingGasto && !prefillFromRecurrente && esRecurrente) {
        recurrenteToSave = {
          id: crypto.randomUUID(),
          granjaId,
          dispositivoId,
          creadoEn: nowISO,
          actualizadoEn: nextHlc(dispositivoId),
          eliminadoEn: null,
          autor,
          categoriaId,
          nombrePersonalizado: gasto.nombrePersonalizado,
          descripcion: descFinal,
          valorCOP: valorNum,
          proveedor: proveedor.trim(),
          formaPago,
          loteIds: loteIdsFinal,
          frecuencia,
          proximoVencimiento: getNextFechaRecurrente(fecha, frecuencia),
          ultimaAplicacion: fecha,
          activo: true,
        };
        gasto.recurrenteOrigenId = recurrenteToSave.id;
      }

      const nuevaSugerencia =
        categoriaId === 'otro' && nombrePersonalizado.trim()
          ? nombrePersonalizado.trim()
          : undefined;

      await onSaveGasto(gasto, recurrenteToSave, nuevaSugerencia);
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'No se pudo guardar el gasto.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-[#1A120B]/70 p-0 backdrop-blur-[2px] sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
    >
      <form
        onSubmit={handleSubmit}
        className="max-h-[92vh] w-full max-w-xl overflow-y-auto rounded-t-[20px] border border-[#E8D9B8] bg-[#FFFFFF] p-5 shadow-2xl dark:border-[#4A3625] dark:bg-[#261B12] sm:rounded-[20px]"
      >
        <div className="flex items-center justify-between border-b border-[#E8D9B8] pb-3 dark:border-[#4A3625]">
          <div>
            <h2 className={`text-lg ${FARM_UI.headingText}`}>
              {editingGasto
                ? 'Editar gasto'
                : prefillFromRecurrente
                ? 'Confirmar gasto recurrente'
                : 'Registrar gasto de granja'}
            </h2>
            <p className={FARM_UI.helperText}>
              {isAdmin
                ? 'Se asigna automáticamente al costo de producción y levante.'
                : 'Registra el gasto rápidamente. Quedará pendiente de revisión del Administrador.'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className={`flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full hover:bg-[#FFF8EC] dark:hover:bg-[#312317] ${FARM_UI.mutedText}`}
            aria-label="Cerrar"
          >
            <X className="h-5 w-5" strokeWidth={2} />
          </button>
        </div>

        <div className="mt-4 space-y-4">
          {/* Categorías con botones grandes de icono y color */}
          <div>
            <label className="block text-[13px] font-extrabold uppercase tracking-wide text-[#5E4630] dark:text-[#DFCEB4]">
              1. Categoría del gasto
            </label>
            <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
              {categoriasDisponibles.map((cat) => {
                const selected = categoriaId === cat.id;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setCategoriaId(cat.id)}
                    className={`flex min-h-[60px] flex-col items-center justify-center gap-1 rounded-[16px] border-2 px-2 py-2 text-center text-[13px] font-bold transition-all ${
                      selected
                        ? 'border-[#1F4A2A] bg-[#EAF5EB] shadow-sm dark:border-[#7CD481] dark:bg-[#1B341E]'
                        : 'border-[#E8D9B8] bg-[#FFFFFF] hover:bg-[#FFF8EC] dark:border-[#4A3625] dark:bg-[#312317]'
                    }`}
                  >
                    <span
                      className="flex h-8 w-8 items-center justify-center rounded-full text-white"
                      style={{ backgroundColor: cat.colorHex }}
                    >
                      {renderCategoriaGastoIcon(cat.icono, 'h-4 w-4')}
                    </span>
                    <span className="line-clamp-1 text-[#2B1D10] dark:text-[#FFF8EC]">
                      {cat.nombre}
                    </span>
                  </button>
                );
              })}
            </div>
            {isAdmin && selectedCat && (
              <p className={`mt-1.5 ${FARM_UI.helperText}`}>
                Equivalencia en estructura de costos:{' '}
                <strong>{RUBROS_PRODUCCION_LABELS[selectedCat.rubroEquivalente]}</strong>
              </p>
            )}
          </div>

          {/* Aclaración categoría Alimento + alerta anti-duplicación con Bodega de concentrado */}
          {(categoriaId === 'alimento' || alertaPalabraConcentrado) && (
            <div className={`${FARM_UI.alertWarning} p-3.5 text-[13px]`}>
              <div className="flex items-start gap-2">
                <AlertTriangle
                  className="mt-0.5 h-4 w-4 shrink-0 text-[#8A5300] dark:text-[#F5B536]"
                  strokeWidth={2}
                />
                <div className="space-y-2">
                  <p className="font-bold">
                    {alertaPalabraConcentrado
                      ? '¿Es compra de concentrado en bultos?'
                      : 'Solo alimentos no concentrados'}
                  </p>
                  <p className="text-[#2B1D10] dark:text-[#FFF8EC]">
                    Las compras de <strong>bultos de concentrado</strong> se registran en{' '}
                    <strong>Bodega de concentrado</strong> para sumar stock y evitar duplicar el
                    costo. Usa esta categoría solo para maíz, sal, calcio, vitaminas o melaza.
                  </p>
                  {onOpenEntradaConcentrado && (
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onOpenEntradaConcentrado();
                      }}
                      className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full bg-[#1F4A2A] px-4 text-[13px] font-bold text-white hover:bg-[#173A21] dark:bg-[#2B6A3B] dark:hover:bg-[#21542E]"
                    >
                      Ir a Recibir concentrado
                    </button>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* Nombre personalizado si eligió "Otro" + sugerencias rápidas */}
          {categoriaId === 'otro' && (
            <div className={`${FARM_UI.cardSoft} p-3`}>
              <label className="block text-[13px] font-bold text-[#2B1D10] dark:text-[#FFF8EC]">
                Nombre del gasto ("Otro")
              </label>
              <input
                type="text"
                value={nombrePersonalizado}
                onChange={(e) => setNombrePersonalizado(e.target.value)}
                placeholder="Ej. Bombillos, cortina, herramienta..."
                className={`${FARM_UI.input} mt-1 !text-sm`}
              />
              {sugerenciasOtro.length > 0 && (
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {sugerenciasOtro.slice(0, 8).map((sug) => (
                    <button
                      key={sug}
                      type="button"
                      onClick={() => setNombrePersonalizado(sug)}
                      className={`min-h-[44px] rounded-full border px-3.5 py-1.5 text-[13px] font-bold transition-colors ${
                        nombrePersonalizado === sug
                          ? 'border-[#1F4A2A] bg-[#1F4A2A] text-white dark:border-[#2B6A3B] dark:bg-[#2B6A3B]'
                          : 'border-[#E8D9B8] bg-[#FFFFFF] text-[#5E4630] hover:bg-[#FFF8EC] dark:border-[#4A3625] dark:bg-[#261B12] dark:text-[#DFCEB4]'
                      }`}
                    >
                      {sug}
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Fecha y Valor COP */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className={`block text-[13px] font-bold ${FARM_UI.mutedText}`}>
                Fecha
              </label>
              <input
                type="date"
                value={fecha}
                onChange={(e) => setFecha(e.target.value)}
                className={`${FARM_UI.input} mt-1 tabular-nums`}
              />
            </div>

            <div>
              <label className={`block text-[13px] font-bold ${FARM_UI.mutedText}`}>
                Valor pagado (COP) *
              </label>
              <input
                type="number"
                inputMode="numeric"
                min={0}
                step={100}
                value={valorStr}
                onChange={(e) => setValorStr(e.target.value)}
                placeholder="Ej. 85000"
                className={`${FARM_UI.input} mt-1 text-lg font-extrabold tabular-nums`}
              />
            </div>
          </div>

          {/* Descripción */}
          <div>
            <label className={`block text-[13px] font-bold ${FARM_UI.mutedText}`}>
              Descripción corta *
            </label>
            <input
              type="text"
              value={descripcion}
              onChange={(e) => setDescripcion(e.target.value)}
              placeholder="Ej. Flete camión huevos, recibo acueducto, jornal..."
              className={`${FARM_UI.input} mt-1 !text-sm`}
            />
          </div>

          {/* Proveedor y Forma de pago */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className={`block text-[13px] font-bold ${FARM_UI.mutedText}`}>
                Proveedor / persona (opcional)
              </label>
              <input
                type="text"
                value={proveedor}
                onChange={(e) => setProveedor(e.target.value)}
                placeholder="Ej. Ferretería Central, Juan..."
                className={`${FARM_UI.input} mt-1 !text-sm`}
              />
            </div>

            <div>
              <label className={`block text-[13px] font-bold ${FARM_UI.mutedText}`}>
                Forma de pago
              </label>
              <select
                value={formaPago}
                onChange={(e) => setFormaPago(e.target.value as FormaPagoVenta)}
                className={`${FARM_UI.input} mt-1 !text-sm`}
              >
                <option value="efectivo">Efectivo</option>
                <option value="transferencia">Transferencia</option>
                <option value="credito">Crédito</option>
              </select>
            </div>
          </div>

          {/* Lote o Toda la granja */}
          <div className={`${FARM_UI.cardSoft} p-3.5`}>
            <label className="block text-[13px] font-extrabold uppercase tracking-wide text-[#5E4630] dark:text-[#DFCEB4]">
              ¿A qué lote corresponde?
            </label>
            <div className="mt-2 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => {
                  setTodaLaGranja(true);
                  setSelectedLoteIds([]);
                }}
                className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-full border-2 px-3.5 text-[13px] font-bold transition-colors ${
                  todaLaGranja
                    ? 'border-[#1F4A2A] bg-[#1F4A2A] text-white dark:border-[#2B6A3B] dark:bg-[#2B6A3B]'
                    : 'border-[#E8D9B8] bg-[#FFFFFF] text-[#2B1D10] dark:border-[#4A3625] dark:bg-[#261B12] dark:text-[#FFF8EC]'
                }`}
              >
                {todaLaGranja && <Check className="h-3.5 w-3.5" strokeWidth={2} />}
                Toda la granja (reparte por aves)
              </button>

              {activeLotes.map((l) => {
                const active = !todaLaGranja && selectedLoteIds.includes(l.id);
                return (
                  <button
                    key={l.id}
                    type="button"
                    onClick={() => toggleLote(l.id)}
                    className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-full border-2 px-3.5 text-[13px] font-bold transition-colors ${
                      active
                        ? 'border-[#1F4A2A] bg-[#1F4A2A] text-white dark:border-[#2B6A3B] dark:bg-[#2B6A3B]'
                        : 'border-[#E8D9B8] bg-[#FFFFFF] text-[#2B1D10] dark:border-[#4A3625] dark:bg-[#261B12] dark:text-[#FFF8EC]'
                    }`}
                  >
                    {active && <Check className="h-3.5 w-3.5" strokeWidth={2} />}
                    {l.numeroLote}
                  </button>
                );
              })}
            </div>

            {repartoPreview.length > 1 && (
              <div className={`mt-2.5 space-y-1 border-t border-[#E8D9B8] pt-2 dark:border-[#4A3625] ${FARM_UI.helperText}`}>
                <p className="font-bold">Reparto proporcional según aves vivas a la fecha:</p>
                <div className="flex flex-wrap gap-x-3 gap-y-1">
                  {repartoPreview.map((r) => (
                    <span key={r.loteId} className="tabular-nums">
                      <strong>{r.numeroLote}:</strong> {formatNumber(r.porcentaje, 0)}%
                      {isAdmin && valorNum > 0 ? ` (${formatCOP(Math.round(r.valorAsignadoCOP))})` : ''}
                    </span>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Foto del recibo / comprobante (comprimida offline) */}
          <div className={`${FARM_UI.cardSoft} p-3.5`}>
            <label className={`block text-[13px] font-bold ${FARM_UI.mutedText}`}>
              Foto del recibo / factura (opcional · Solo en este teléfono, no se sube a la nube)
            </label>
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <label className={`${FARM_UI.btnSecondary} !min-h-[44px] cursor-pointer !px-3.5 text-[13px]`}>
                <Camera className="h-4 w-4" strokeWidth={2} />
                Tomar foto
                <input
                  type="file"
                  accept="image/*"
                  capture="environment"
                  onChange={handleFileChange}
                  className="sr-only"
                />
              </label>
              <label className={`${FARM_UI.btnSecondary} !min-h-[44px] cursor-pointer !px-3.5 text-[13px]`}>
                <ImageIcon className="h-4 w-4" strokeWidth={2} />
                Elegir imagen
                <input
                  type="file"
                  accept="image/*"
                  onChange={handleFileChange}
                  className="sr-only"
                />
              </label>
              {busyImage && (
                <span className={`font-semibold ${FARM_UI.helperText}`}>
                  Comprimiendo imagen...
                </span>
              )}
            </div>

            {fotoDataUrl && (
              <div className="mt-3 flex items-center gap-3">
                <img
                  src={fotoDataUrl}
                  alt="Comprobante adjunto"
                  className="h-20 w-20 rounded-xl border border-[#E8D9B8] object-cover dark:border-[#4A3625]"
                />
                <button
                  type="button"
                  onClick={() => setFotoDataUrl(null)}
                  className="inline-flex min-h-[44px] items-center gap-1 rounded-full border border-[#B3261E]/40 px-3.5 text-[13px] font-bold text-[#B3261E] hover:bg-[#FDECEB] dark:border-[#F27C74]/40 dark:text-[#F27C74] dark:hover:bg-[#4A1D19]"
                >
                  <Trash2 className="h-4 w-4" strokeWidth={2} />
                  Quitar foto
                </button>
              </div>
            )}
          </div>

          {/* Gasto recurrente (solo Admin al crear nuevo) */}
          {isAdmin && !editingGasto && !prefillFromRecurrente && (
            <div className={`${FARM_UI.cardSoft} p-3.5`}>
              <label className="flex min-h-[44px] cursor-pointer items-center justify-between gap-2 text-[13px] font-bold text-[#2B1D10] dark:text-[#FFF8EC]">
                <span className="flex items-center gap-2">
                  <Repeat className="h-4 w-4 text-[#1F4A2A] dark:text-[#7CD481]" strokeWidth={2} />
                  Programar recordatorio recurrente (opcional)
                </span>
                <input
                  type="checkbox"
                  checked={esRecurrente}
                  onChange={(e) => setEsRecurrente(e.target.checked)}
                  className="h-5 w-5 accent-[#1F4A2A]"
                />
              </label>
              {esRecurrente && (
                <div className="mt-2.5 flex flex-wrap gap-2">
                  {(
                    [
                      ['semanal', 'Cada semana'],
                      ['quincenal', 'Cada 15 días'],
                      ['mensual', 'Cada mes'],
                    ] as const
                  ).map(([id, label]) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => setFrecuencia(id)}
                      className={`min-h-[44px] rounded-full border px-4 text-[13px] font-bold transition-colors ${
                        frecuencia === id
                          ? 'border-[#1F4A2A] bg-[#1F4A2A] text-white dark:border-[#2B6A3B] dark:bg-[#2B6A3B]'
                          : 'border-[#E8D9B8] bg-[#FFFFFF] text-[#5E4630] dark:border-[#4A3625] dark:bg-[#261B12] dark:text-[#DFCEB4]'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          {errorMsg && (
            <div className={`${FARM_UI.alertDanger} p-3 text-[13px] font-bold`}>
              {errorMsg}
            </div>
          )}
        </div>

        <div className="mt-5 flex flex-wrap gap-2.5 border-t border-[#E8D9B8] pt-4 dark:border-[#4A3625]">
          <button
            type="button"
            onClick={onClose}
            className={`${FARM_UI.btnSecondary} flex-1`}
          >
            Cancelar
          </button>
          <button
            type="submit"
            disabled={saving || busyImage}
            className={`${FARM_UI.btnPrimary} flex-1`}
          >
            {saving ? 'Guardando...' : editingGasto ? 'Guardar cambios' : 'Guardar gasto'}
          </button>
        </div>
      </form>
    </div>
  );
};
