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
      return <Truck className={className} strokeWidth={2.25} />;
    case 'wheat':
      return <Wheat className={className} strokeWidth={2.25} />;
    case 'droplets':
      return <Droplets className={className} strokeWidth={2.25} />;
    case 'pill':
      return <Pill className={className} strokeWidth={2.25} />;
    case 'users':
      return <Users className={className} strokeWidth={2.25} />;
    case 'stethoscope':
      return <Stethoscope className={className} strokeWidth={2.25} />;
    case 'tag':
      return <Tag className={className} strokeWidth={2.25} />;
    default:
      return <Receipt className={className} strokeWidth={2.25} />;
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
      className="fixed inset-0 z-50 flex items-end justify-center bg-[#241710]/65 p-0 backdrop-blur-[2px] sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
    >
      <form
        onSubmit={handleSubmit}
        className="max-h-[92vh] w-full max-w-xl overflow-y-auto rounded-t-[28px] border border-[#DCC3A1] bg-[#FFFDF7] p-5 shadow-2xl dark:border-[#5C402D] dark:bg-[#33231A] sm:rounded-[24px]"
      >
        <div className="flex items-center justify-between border-b border-[#DCC3A1] pb-3 dark:border-[#5C402D]">
          <div>
            <h2 className={`text-lg ${FARM_UI.headingText}`}>
              {editingGasto
                ? 'Editar gasto'
                : prefillFromRecurrente
                ? 'Confirmar gasto recurrente'
                : 'Nuevo gasto de granja'}
            </h2>
            <p className={`text-xs ${FARM_UI.mutedText}`}>
              {isAdmin
                ? 'Se asigna automáticamente al costo de producción y levante.'
                : 'Registra el gasto rápidamente. Quedará pendiente de revisión del Administrador.'}
            </p>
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

        <div className="mt-4 space-y-4">
          {/* Categorías con botones grandes de icono y color */}
          <div>
            <label className="block text-xs font-extrabold uppercase tracking-wide text-[#6B4A2E] dark:text-[#DFC5A6]">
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
                    className={`flex min-h-[60px] flex-col items-center justify-center gap-1 rounded-2xl border-2 px-2 py-2 text-center text-xs font-bold transition-all ${
                      selected
                        ? 'border-[#3B2314] bg-[#FFF8EC] shadow-sm dark:border-[#F7BC46] dark:bg-[#241710]'
                        : 'border-[#E8D6BC] bg-[#FFFDF7] hover:bg-[#FFF8EC]/70 dark:border-[#5C402D] dark:bg-[#2C1D14]'
                    }`}
                  >
                    <span
                      className="flex h-8 w-8 items-center justify-center rounded-full text-white"
                      style={{ backgroundColor: cat.colorHex }}
                    >
                      {renderCategoriaGastoIcon(cat.icono, 'h-4 w-4')}
                    </span>
                    <span className="line-clamp-1 text-[#3B2314] dark:text-[#FFF4E2]">
                      {cat.nombre}
                    </span>
                  </button>
                );
              })}
            </div>
            {isAdmin && selectedCat && (
              <p className="mt-1.5 text-[11px] text-[#6B4A2E] dark:text-[#DFC5A6]">
                Equivalencia en estructura de costos:{' '}
                <strong>{RUBROS_PRODUCCION_LABELS[selectedCat.rubroEquivalente]}</strong>
              </p>
            )}
          </div>

          {/* Aclaración categoría Alimento + alerta anti-duplicación con Bodega de concentrado */}
          {(categoriaId === 'alimento' || alertaPalabraConcentrado) && (
            <div className="rounded-2xl border-2 border-[#D99110]/70 bg-[#FEF4DA] p-3.5 text-xs text-[#3B2314] dark:border-[#F7BC46]/60 dark:bg-[#473317] dark:text-[#FFF4E2]">
              <div className="flex items-start gap-2">
                <AlertTriangle
                  className="mt-0.5 h-4 w-4 shrink-0 text-[#B87B0C] dark:text-[#F7BC46]"
                  strokeWidth={2.25}
                />
                <div className="space-y-2">
                  <p className="font-bold">
                    {alertaPalabraConcentrado
                      ? '¿Es compra de concentrado en bultos?'
                      : 'Solo alimentos no concentrados'}
                  </p>
                  <p>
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
                      className="inline-flex min-h-[38px] items-center gap-1.5 rounded-full bg-[#3F6B23] px-3.5 text-xs font-bold text-white hover:bg-[#32571B]"
                    >
                      Ir a Nueva entrada de concentrado
                    </button>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* Nombre personalizado si eligió "Otro" + sugerencias rápidas */}
          {categoriaId === 'otro' && (
            <div className="rounded-2xl border border-[#DCC3A1] bg-[#FFF8EC] p-3 dark:border-[#5C402D] dark:bg-[#241710]">
              <label className="block text-xs font-bold text-[#3B2314] dark:text-[#FFF4E2]">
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
                      className={`rounded-full border px-3 py-1 text-xs font-bold transition-colors ${
                        nombrePersonalizado === sug
                          ? 'border-[#C8372D] bg-[#C8372D] text-white'
                          : 'border-[#DCC3A1] bg-[#FFFDF7] text-[#6B4A2E] hover:bg-[#F7EBD5] dark:border-[#5C402D] dark:bg-[#33231A] dark:text-[#DFC5A6]'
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
              <label className="block text-xs font-bold text-[#6B4A2E] dark:text-[#DFC5A6]">
                Fecha
              </label>
              <input
                type="date"
                value={fecha}
                onChange={(e) => setFecha(e.target.value)}
                className={`${FARM_UI.input} mt-1 tabular-nums-mono`}
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-[#6B4A2E] dark:text-[#DFC5A6]">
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
                className={`${FARM_UI.input} mt-1 text-lg font-extrabold tabular-nums-mono`}
              />
            </div>
          </div>

          {/* Descripción */}
          <div>
            <label className="block text-xs font-bold text-[#6B4A2E] dark:text-[#DFC5A6]">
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
              <label className="block text-xs font-bold text-[#6B4A2E] dark:text-[#DFC5A6]">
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
              <label className="block text-xs font-bold text-[#6B4A2E] dark:text-[#DFC5A6]">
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
          <div className="rounded-2xl border border-[#DCC3A1] bg-[#FFF8EC] p-3.5 dark:border-[#5C402D] dark:bg-[#241710]">
            <label className="block text-xs font-extrabold uppercase tracking-wide text-[#6B4A2E] dark:text-[#DFC5A6]">
              ¿A qué lote corresponde?
            </label>
            <div className="mt-2 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => {
                  setTodaLaGranja(true);
                  setSelectedLoteIds([]);
                }}
                className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-full border-2 px-3.5 text-xs font-bold transition-colors ${
                  todaLaGranja
                    ? 'border-[#C8372D] bg-[#C8372D] text-white'
                    : 'border-[#DCC3A1] bg-[#FFFDF7] text-[#3B2314] dark:border-[#5C402D] dark:bg-[#33231A] dark:text-[#FFF4E2]'
                }`}
              >
                {todaLaGranja && <Check className="h-3.5 w-3.5" strokeWidth={2.5} />}
                Toda la granja (reparte por aves)
              </button>

              {activeLotes.map((l) => {
                const active = !todaLaGranja && selectedLoteIds.includes(l.id);
                return (
                  <button
                    key={l.id}
                    type="button"
                    onClick={() => toggleLote(l.id)}
                    className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-full border-2 px-3.5 text-xs font-bold transition-colors ${
                      active
                        ? 'border-[#3F6B23] bg-[#3F6B23] text-white'
                        : 'border-[#DCC3A1] bg-[#FFFDF7] text-[#3B2314] dark:border-[#5C402D] dark:bg-[#33231A] dark:text-[#FFF4E2]'
                    }`}
                  >
                    {active && <Check className="h-3.5 w-3.5" strokeWidth={2.5} />}
                    {l.numeroLote}
                  </button>
                );
              })}
            </div>

            {repartoPreview.length > 1 && (
              <div className="mt-2.5 space-y-1 border-t border-[#E8D6BC] pt-2 text-[11px] text-[#6B4A2E] dark:border-[#5C402D] dark:text-[#DFC5A6]">
                <p className="font-bold">Reparto proporcional según aves vivas a la fecha:</p>
                <div className="flex flex-wrap gap-x-3 gap-y-1">
                  {repartoPreview.map((r) => (
                    <span key={r.loteId} className="tabular-nums-mono">
                      <strong>{r.numeroLote}:</strong> {formatNumber(r.porcentaje, 0)}%
                      {isAdmin && valorNum > 0 ? ` (${formatCOP(Math.round(r.valorAsignadoCOP))})` : ''}
                    </span>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Foto del recibo / comprobante (comprimida offline) */}
          <div className="rounded-2xl border border-[#DCC3A1] bg-[#FFF8EC] p-3.5 dark:border-[#5C402D] dark:bg-[#241710]">
            <label className="block text-xs font-bold text-[#6B4A2E] dark:text-[#DFC5A6]">
              Foto del recibo / factura (opcional · Solo en este teléfono, no se sube a la nube)
            </label>
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <label className={`${FARM_UI.btnSecondary} !min-h-[42px] cursor-pointer !px-3.5 text-xs`}>
                <Camera className="h-4 w-4" strokeWidth={2.25} />
                Tomar foto
                <input
                  type="file"
                  accept="image/*"
                  capture="environment"
                  onChange={handleFileChange}
                  className="sr-only"
                />
              </label>
              <label className={`${FARM_UI.btnSecondary} !min-h-[42px] cursor-pointer !px-3.5 text-xs`}>
                <ImageIcon className="h-4 w-4" strokeWidth={2.25} />
                Elegir imagen
                <input
                  type="file"
                  accept="image/*"
                  onChange={handleFileChange}
                  className="sr-only"
                />
              </label>
              {busyImage && (
                <span className="text-xs font-semibold text-[#6B4A2E] dark:text-[#DFC5A6]">
                  Comprimiendo imagen...
                </span>
              )}
            </div>

            {fotoDataUrl && (
              <div className="mt-3 flex items-center gap-3">
                <img
                  src={fotoDataUrl}
                  alt="Comprobante adjunto"
                  className="h-20 w-20 rounded-xl border border-[#DCC3A1] object-cover dark:border-[#5C402D]"
                />
                <button
                  type="button"
                  onClick={() => setFotoDataUrl(null)}
                  className="inline-flex min-h-[38px] items-center gap-1 rounded-full border border-[#C8372D]/40 px-3 text-xs font-bold text-[#C8372D] hover:bg-[#FDECEA] dark:text-[#E66358]"
                >
                  <Trash2 className="h-3.5 w-3.5" strokeWidth={2.25} />
                  Quitar foto
                </button>
              </div>
            )}
          </div>

          {/* Gasto recurrente (solo Admin al crear nuevo) */}
          {isAdmin && !editingGasto && !prefillFromRecurrente && (
            <div className="rounded-2xl border border-[#DCC3A1] bg-[#FFF8EC] p-3.5 dark:border-[#5C402D] dark:bg-[#241710]">
              <label className="flex cursor-pointer items-center justify-between gap-2 text-xs font-bold text-[#3B2314] dark:text-[#FFF4E2]">
                <span className="flex items-center gap-2">
                  <Repeat className="h-4 w-4 text-[#6B4A2E] dark:text-[#F2A81D]" strokeWidth={2.25} />
                  Programar recordatorio recurrente (opcional)
                </span>
                <input
                  type="checkbox"
                  checked={esRecurrente}
                  onChange={(e) => setEsRecurrente(e.target.checked)}
                  className="h-5 w-5 accent-[#C8372D]"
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
                      className={`min-h-[38px] rounded-full border px-3.5 text-xs font-bold ${
                        frecuencia === id
                          ? 'border-[#C8372D] bg-[#C8372D] text-white'
                          : 'border-[#DCC3A1] bg-[#FFFDF7] text-[#6B4A2E] dark:border-[#5C402D] dark:bg-[#33231A] dark:text-[#DFC5A6]'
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
            <div className="rounded-2xl border border-[#C8372D] bg-[#FDECEA] p-3 text-xs font-bold text-[#6A1B16] dark:border-[#E66358] dark:bg-[#49201C] dark:text-[#FFDAD6]">
              {errorMsg}
            </div>
          )}
        </div>

        <div className="mt-5 flex flex-wrap gap-2.5 border-t border-[#DCC3A1] pt-4 dark:border-[#5C402D]">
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
