import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  PackagePlus,
  Save,
  ShoppingBag,
  Wheat,
} from 'lucide-react';
import { getGuiaLevanteForWeek, getGuiaProduccionForWeek } from '../../data/isaBrownGuide';
import { FARM_UI } from '../../theme/farmTheme';
import {
  ClasificacionHuevoDiaria,
  ConsumoModo,
  EggWeightConfig,
  FASE_CONCENTRADO_LABELS,
  GuiaGeneticaCustom,
  Lote,
  MovimientoConcentrado,
  OtraSalidaHuevo,
  ProductoConcentrado,
  RegistroDiarioLevante,
  RegistroDiarioProduccion,
  UserProfile,
  VentaHuevo,
} from '../../types/farm';
import {
  CATEGORIAS_CLASIFICADO,
  CATEGORIAS_NO_CONFORME,
  CATEGORIAS_REVOLTURA,
  computeClasificacionDia,
  computeConcentradoEstado,
  getCalidadLabel,
  getDefaultProductoConcentradoForLote,
  getDiaVida,
  getSemanaVida,
  LevanteDiaCalculado,
  ProduccionDiaCalculado,
  validateSalidaConcentrado,
} from '../../utils/calculations';
import {
  addDaysISO,
  evaluateTrafficLight,
  formatCOP,
  formatDateCO,
  formatInteger,
  formatNumber,
  formatPercent,
  getKgPorBulto,
  todayISO,
} from '../../utils/formatters';
import { nextHlc } from '../../utils/hlc';
import { QualityEggChip } from '../ui/FarmIllustrations';
import { StepperNumberInput } from '../ui/StepperNumberInput';
import { TrafficBadge } from '../ui/TrafficBadge';
import { HelpButton } from '../ui/TutorialModal';

interface RegisterTodayViewProps {
  lote: Lote;
  lotes: Lote[];
  granjaId: string;
  dispositivoId: string;
  activeUser: UserProfile;
  avesEncasetadas: number;
  levanteDias: LevanteDiaCalculado[];
  produccionDias: ProduccionDiaCalculado[];
  allLevanteRaw: RegistroDiarioLevante[];
  allProduccionRaw: RegistroDiarioProduccion[];
  clasificacionRecords: ClasificacionHuevoDiaria[];
  ventasHuevo: VentaHuevo[];
  otrasSalidasHuevo: OtraSalidaHuevo[];
  guiasCustom: GuiaGeneticaCustom[];
  productosConcentrado: ProductoConcentrado[];
  movimientosConcentrado: MovimientoConcentrado[];
  onSaveLevante: (rec: RegistroDiarioLevante, silent?: boolean) => Promise<void>;
  onSaveProduccion: (rec: RegistroDiarioProduccion, silent?: boolean) => Promise<void>;
  onSaveClasificacion: (rec: ClasificacionHuevoDiaria, silent?: boolean) => Promise<void>;
  onOpenNuevaVenta: () => void;
  onOpenOtraSalida: () => void;
  onOpenNuevaEntradaConcentrado: (productoId?: string | null) => void;
}

interface DailyDraft {
  mortalidad: string;
  seleccion: string;
  huevosProducidos: string;
  productoConcentradoId: string;
  consumoModo: ConsumoModo;
  consumoCantidad: string;
  litrosAgua: string;
  bultosEntran: string;
  valorPorBulto: string;
  documentoEntrada: string;
  pesoPromedioG: string;
  uniformidadPct: string;
  descarteCantidad: string;
  descartePrecioPromedio: string;
  descarteComprador: string;
  observaciones: string;
  clasif: Record<keyof EggWeightConfig, string>;
}

const emptyClasif = (): Record<keyof EggWeightConfig, string> => ({
  AAAA: '0',
  AAA: '0',
  AA: '0',
  A: '0',
  B: '0',
  C: '0',
  Congolo: '0',
  revolturaGrande: '0',
  revolturaMediana: '0',
  revolturaPequena: '0',
  problemaColor: '0',
  problemaCascara: '0',
  vencido: '0',
  roto: '0',
});

export const RegisterTodayView: React.FC<RegisterTodayViewProps> = ({
  lote,
  lotes,
  granjaId,
  dispositivoId,
  activeUser,
  avesEncasetadas,
  levanteDias,
  produccionDias,
  allLevanteRaw,
  allProduccionRaw,
  clasificacionRecords,
  ventasHuevo,
  otrasSalidasHuevo,
  guiasCustom,
  productosConcentrado,
  movimientosConcentrado,
  onSaveLevante,
  onSaveProduccion,
  onSaveClasificacion,
  onOpenNuevaVenta,
  onOpenOtraSalida,
  onOpenNuevaEntradaConcentrado,
}) => {
  const isAdmin = activeUser.rol === 'Administrador';
  const hoy = todayISO();
  const baseKgPorBulto = getKgPorBulto(lote.presentacionAlimento);

  const [fecha, setFecha] = useState<string>(hoy >= lote.fechaNacimiento ? hoy : lote.fechaNacimiento);
  const [showClasificacion, setShowClasificacion] = useState(false);
  const [showExtrasAlimento, setShowExtrasAlimento] = useState(false);
  const [showExtrasAves, setShowExtrasAves] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [blockedConcentradoProdId, setBlockedConcentradoProdId] = useState<string | null>(null);
  const [autosaveStatus, setAutosaveStatus] = useState<string | null>(null);
  const [resultadosDia, setResultadosDia] = useState<{
    pctProduccion: number | null;
    guiaPctProd: number | null;
    gAveDia: number | null;
    guiaGAveDia: number | null;
    saldoAves: number;
    esProduccion: boolean;
  } | null>(null);

  const diaVida = getDiaVida(lote.fechaNacimiento, fecha);
  const semana = getSemanaVida(diaVida);
  const esProduccion = diaVida >= 127;

  const activeConcentradoProducts = useMemo(
    () => productosConcentrado.filter((p) => !p.eliminadoEn && p.activo),
    [productosConcentrado]
  );

  const defaultProdForDay = useMemo(
    () => getDefaultProductoConcentradoForLote(lote, diaVida, productosConcentrado),
    [lote, diaVida, productosConcentrado]
  );

  const concentradoEstadoHoy = useMemo(
    () =>
      computeConcentradoEstado(
        productosConcentrado,
        movimientosConcentrado,
        allLevanteRaw,
        allProduccionRaw,
        lotes,
        '9999-12-31'
      ),
    [productosConcentrado, movimientosConcentrado, allLevanteRaw, allProduccionRaw, lotes]
  );

  const draftKey = `granja_draft_${lote.id}_${fecha}`;

  const [draft, setDraft] = useState<DailyDraft>({
    mortalidad: '0',
    seleccion: '0',
    huevosProducidos: '',
    productoConcentradoId: defaultProdForDay?.id ?? '',
    consumoModo: lote.presentacionAlimento === 'kilos' ? 'kg' : 'bultos',
    consumoCantidad: '',
    litrosAgua: '',
    bultosEntran: '0',
    valorPorBulto: '',
    documentoEntrada: '',
    pesoPromedioG: '',
    uniformidadPct: '',
    descarteCantidad: '0',
    descartePrecioPromedio: '0',
    descarteComprador: '',
    observaciones: '',
    clasif: emptyClasif(),
  });

  useEffect(() => {
    setErrorMsg(null);
    setBlockedConcentradoProdId(null);
    setResultadosDia(null);
    setAutosaveStatus(null);

    try {
      const savedDraftRaw = localStorage.getItem(draftKey);
      if (savedDraftRaw) {
        const parsed = JSON.parse(savedDraftRaw) as DailyDraft;
        setDraft({
          ...parsed,
          productoConcentradoId: parsed.productoConcentradoId || defaultProdForDay?.id || '',
        });
        return;
      }
    } catch {
      // Ignorar borrador corrupto
    }

    const existingProd = produccionDias.find((p) => p.raw.fecha === fecha)?.raw;
    const existingLev = levanteDias.find((l) => l.raw.fecha === fecha)?.raw;
    const existingClas = clasificacionRecords.find(
      (c) => !c.eliminadoEn && c.loteId === lote.id && c.fecha === fecha
    );

    const source = esProduccion ? existingProd : existingLev;

    setDraft({
      mortalidad: source ? String(source.mortalidad) : '0',
      seleccion: source ? String(source.seleccion) : '0',
      huevosProducidos: existingProd ? String(existingProd.huevosProducidos) : '',
      productoConcentradoId: source?.productoConcentradoId || defaultProdForDay?.id || '',
      consumoModo: source
        ? source.consumoModo
        : lote.presentacionAlimento === 'kilos'
        ? 'kg'
        : 'bultos',
      consumoCantidad: source ? String(source.consumoCantidad) : '',
      litrosAgua: source ? String(source.litrosAgua) : '',
      bultosEntran: source ? String(source.bultosEntran) : '0',
      valorPorBulto: source && source.valorPorBulto > 0 ? String(source.valorPorBulto) : '',
      documentoEntrada: source ? source.documentoEntradaAlimento : '',
      pesoPromedioG:
        source && source.pesoPromedioG !== null && source.pesoPromedioG !== undefined
          ? String(source.pesoPromedioG)
          : '',
      uniformidadPct:
        source && source.uniformidadPct !== null && source.uniformidadPct !== undefined
          ? String(source.uniformidadPct)
          : '',
      descarteCantidad: existingProd ? String(existingProd.descarteCantidad) : '0',
      descartePrecioPromedio: existingProd ? String(existingProd.descartePrecioPromedio) : '0',
      descarteComprador: existingProd ? existingProd.descarteComprador : '',
      observaciones: source ? source.observaciones : '',
      clasif: existingClas
        ? {
            AAAA: String(existingClas.AAAA),
            AAA: String(existingClas.AAA),
            AA: String(existingClas.AA),
            A: String(existingClas.A),
            B: String(existingClas.B),
            C: String(existingClas.C),
            Congolo: String(existingClas.Congolo),
            revolturaGrande: String(existingClas.revolturaGrande),
            revolturaMediana: String(existingClas.revolturaMediana),
            revolturaPequena: String(existingClas.revolturaPequena),
            problemaColor: String(existingClas.problemaColor),
            problemaCascara: String(existingClas.problemaCascara),
            vencido: String(existingClas.vencido),
            roto: String(existingClas.roto),
          }
        : emptyClasif(),
    });
  }, [
    draftKey,
    fecha,
    esProduccion,
    levanteDias,
    produccionDias,
    clasificacionRecords,
    lote.id,
    lote.presentacionAlimento,
    defaultProdForDay?.id,
  ]);

  const updateDraft = (patch: Partial<DailyDraft>) => {
    setDraft((prev) => {
      const next = { ...prev, ...patch };
      try {
        localStorage.setItem(draftKey, JSON.stringify(next));
      } catch {
        // Ignorar límite de localStorage
      }
      return next;
    });
  };

  const saldoPrevioAves = useMemo(() => {
    if (esProduccion) {
      const prev = produccionDias.filter((d) => d.raw.fecha < fecha);
      return prev.length > 0 ? prev[prev.length - 1].saldoAvesFin : avesEncasetadas;
    }
    const prev = levanteDias.filter((d) => d.raw.fecha < fecha);
    return prev.length > 0 ? prev[prev.length - 1].saldoAvesFin : lote.pollitasRecibidas;
  }, [esProduccion, produccionDias, levanteDias, fecha, avesEncasetadas, lote.pollitasRecibidas]);

  const clasifPreview = useMemo(() => {
    const mock: ClasificacionHuevoDiaria = {
      id: 'preview',
      granjaId,
      dispositivoId,
      creadoEn: '',
      actualizadoEn: '',
      eliminadoEn: null,
      autor: '',
      loteId: lote.id,
      fecha,
      AAAA: Number(draft.clasif.AAAA || 0),
      AAA: Number(draft.clasif.AAA || 0),
      AA: Number(draft.clasif.AA || 0),
      A: Number(draft.clasif.A || 0),
      B: Number(draft.clasif.B || 0),
      C: Number(draft.clasif.C || 0),
      Congolo: Number(draft.clasif.Congolo || 0),
      revolturaGrande: Number(draft.clasif.revolturaGrande || 0),
      revolturaMediana: Number(draft.clasif.revolturaMediana || 0),
      revolturaPequena: Number(draft.clasif.revolturaPequena || 0),
      problemaColor: Number(draft.clasif.problemaColor || 0),
      problemaCascara: Number(draft.clasif.problemaCascara || 0),
      vencido: Number(draft.clasif.vencido || 0),
      roto: Number(draft.clasif.roto || 0),
      observaciones: '',
    };
    const huevos = draft.huevosProducidos !== '' ? Number(draft.huevosProducidos) : null;
    return computeClasificacionDia(mock, lote, huevos);
  }, [draft.clasif, draft.huevosProducidos, lote, fecha, granjaId, dispositivoId]);

  const selectedProductoId =
    draft.productoConcentradoId ||
    defaultProdForDay?.id ||
    activeConcentradoProducts[0]?.id ||
    '';

  const selectedProducto = useMemo(
    () =>
      productosConcentrado.find((p) => !p.eliminadoEn && p.id === selectedProductoId) ??
      defaultProdForDay ??
      activeConcentradoProducts[0],
    [productosConcentrado, selectedProductoId, defaultProdForDay, activeConcentradoProducts]
  );

  const kgPorBulto =
    selectedProducto?.kgPorBulto && selectedProducto.kgPorBulto > 0
      ? selectedProducto.kgPorBulto
      : baseKgPorBulto;

  const selectedProductoEstado = useMemo(
    () =>
      concentradoEstadoHoy.productos.find((p) => p.producto.id === selectedProducto?.id) ?? null,
    [concentradoEstadoHoy.productos, selectedProducto?.id]
  );

  const validateAndCommit = async (silent: boolean) => {
    if (fecha > hoy) {
      if (!silent) setErrorMsg('No puedes registrar una fecha futura. Elige hoy o un día anterior.');
      return false;
    }
    if (fecha < lote.fechaNacimiento) {
      if (!silent) {
        setErrorMsg(
          `Esta fecha es anterior al nacimiento del lote (${formatDateCO(lote.fechaNacimiento)}).`
        );
      }
      return false;
    }

    const mort = Number(draft.mortalidad || 0);
    const sel = Number(draft.seleccion || 0);
    const descCant = Number(draft.descarteCantidad || 0);
    const huevos = Number(draft.huevosProducidos || 0);
    const consumoCant = Number(draft.consumoCantidad || 0);
    const agua = Number(draft.litrosAgua || 0);

    if (mort < 0 || sel < 0 || descCant < 0 || huevos < 0 || consumoCant < 0 || agua < 0) {
      if (!silent) setErrorMsg('Revisa los números: no pueden ser menores que cero.');
      return false;
    }

    const bajas = mort + sel + (esProduccion ? descCant : 0);
    if (bajas > saldoPrevioAves) {
      if (!silent) {
        setErrorMsg(
          `Las aves muertas y seleccionadas (${bajas}) superan las aves vivas disponibles (${formatInteger(
            saldoPrevioAves
          )}). Corrige la cantidad.`
        );
      }
      return false;
    }

    if (
      silent &&
      draft.consumoCantidad === '' &&
      draft.huevosProducidos === '' &&
      mort === 0 &&
      sel === 0
    ) {
      return false;
    }

    const existing = esProduccion
      ? produccionDias.find((p) => p.raw.fecha === fecha)?.raw
      : levanteDias.find((l) => l.raw.fecha === fecha)?.raw;

    // REGLA OBLIGATORIA: nunca permitir guardar si el consumo supera el saldo en Bodega de concentrado
    const consumoKgCheck =
      draft.consumoModo === 'kg' ? consumoCant : consumoCant * kgPorBulto;
    if (consumoKgCheck > 0) {
      const valStock = validateSalidaConcentrado({
        productoId: selectedProducto?.id,
        fecha,
        nuevoConsumoKg: consumoKgCheck,
        editingConsumoRecordId: existing?.id,
        productos: productosConcentrado,
        movimientosConcentrado,
        registrosLevante: allLevanteRaw,
        registrosProduccion: allProduccionRaw,
        lotes,
      });
      if (!valStock.ok) {
        setAutosaveStatus(null);
        setBlockedConcentradoProdId(selectedProducto?.id ?? null);
        setErrorMsg(
          valStock.message ??
            'No hay suficiente concentrado en bodega. Registra primero la entrada de concentrado.'
        );
        return false;
      }
    }
    setBlockedConcentradoProdId(null);

    const nowISO = new Date().toISOString();
    const hlc = nextHlc(dispositivoId);
    const autor = `${activeUser.nombre} (${activeUser.rol})`;
    const peso = draft.pesoPromedioG === '' ? null : Number(draft.pesoPromedioG);
    const unif = draft.uniformidadPct === '' ? null : Number(draft.uniformidadPct);

    if (esProduccion) {
      const existingProd = existing as RegistroDiarioProduccion | undefined;
      const rec: RegistroDiarioProduccion = {
        id: existingProd ? existingProd.id : crypto.randomUUID(),
        granjaId,
        dispositivoId,
        creadoEn: existingProd ? existingProd.creadoEn : nowISO,
        actualizadoEn: hlc,
        eliminadoEn: null,
        autor,
        loteId: lote.id,
        fecha,
        mortalidad: Math.round(mort),
        seleccion: Math.round(sel),
        avesVendidasTrasladadas: existingProd?.avesVendidasTrasladadas ?? 0,
        litrosAgua: agua,
        documentoEntradaAlimento: existingProd?.documentoEntradaAlimento ?? '',
        valorPorBulto: existingProd?.valorPorBulto ?? 0,
        bultosEntran: existingProd?.bultosEntran ?? 0,
        productoConcentradoId: selectedProducto?.id,
        consumoModo: draft.consumoModo,
        consumoCantidad: consumoCant,
        bultosTrasladados: existingProd?.bultosTrasladados ?? 0,
        huevosProducidos: Math.round(huevos),
        descarteCantidad: Math.round(descCant),
        descartePrecioPromedio: Math.round(Number(draft.descartePrecioPromedio || 0)),
        descarteComprador: draft.descarteComprador.trim(),
        pesoPromedioG: peso,
        uniformidadPct: unif,
        observaciones: draft.observaciones.trim(),
      };
      await onSaveProduccion(rec, silent);

      if (clasifPreview.totalProcesado > 0) {
        const existingClas = clasificacionRecords.find(
          (c) => !c.eliminadoEn && c.loteId === lote.id && c.fecha === fecha
        );
        const clasRec: ClasificacionHuevoDiaria = {
          id: existingClas ? existingClas.id : crypto.randomUUID(),
          granjaId,
          dispositivoId,
          creadoEn: existingClas ? existingClas.creadoEn : nowISO,
          actualizadoEn: nextHlc(dispositivoId),
          eliminadoEn: null,
          autor,
          loteId: lote.id,
          fecha,
          AAAA: Math.round(Number(draft.clasif.AAAA || 0)),
          AAA: Math.round(Number(draft.clasif.AAA || 0)),
          AA: Math.round(Number(draft.clasif.AA || 0)),
          A: Math.round(Number(draft.clasif.A || 0)),
          B: Math.round(Number(draft.clasif.B || 0)),
          C: Math.round(Number(draft.clasif.C || 0)),
          Congolo: Math.round(Number(draft.clasif.Congolo || 0)),
          revolturaGrande: Math.round(Number(draft.clasif.revolturaGrande || 0)),
          revolturaMediana: Math.round(Number(draft.clasif.revolturaMediana || 0)),
          revolturaPequena: Math.round(Number(draft.clasif.revolturaPequena || 0)),
          problemaColor: Math.round(Number(draft.clasif.problemaColor || 0)),
          problemaCascara: Math.round(Number(draft.clasif.problemaCascara || 0)),
          vencido: Math.round(Number(draft.clasif.vencido || 0)),
          roto: Math.round(Number(draft.clasif.roto || 0)),
          observaciones: '',
        };
        await onSaveClasificacion(clasRec, silent);
      }
    } else {
      const existingLev = existing as RegistroDiarioLevante | undefined;
      const rec: RegistroDiarioLevante = {
        id: existingLev ? existingLev.id : crypto.randomUUID(),
        granjaId,
        dispositivoId,
        creadoEn: existingLev ? existingLev.creadoEn : nowISO,
        actualizadoEn: hlc,
        eliminadoEn: null,
        autor,
        loteId: lote.id,
        fecha,
        mortalidad: Math.round(mort),
        seleccion: Math.round(sel),
        avesVendidasTrasladadas: existingLev?.avesVendidasTrasladadas ?? 0,
        litrosAgua: agua,
        documentoEntradaAlimento: existingLev?.documentoEntradaAlimento ?? '',
        valorPorBulto: existingLev?.valorPorBulto ?? 0,
        bultosEntran: existingLev?.bultosEntran ?? 0,
        productoConcentradoId: selectedProducto?.id,
        consumoModo: draft.consumoModo,
        consumoCantidad: consumoCant,
        bultosTrasladados: existingLev?.bultosTrasladados ?? 0,
        pesoPromedioG: peso,
        uniformidadPct: unif,
        observaciones: draft.observaciones.trim(),
      };
      await onSaveLevante(rec, silent);
    }

    if (silent) {
      setErrorMsg(null);
      setAutosaveStatus('Autoguardado en este teléfono');
      return true;
    }

    try {
      localStorage.removeItem(draftKey);
    } catch {
      // Ignorar
    }

    const saldoFinal = Math.max(0, saldoPrevioAves - bajas);
    const consumoKg =
      draft.consumoModo === 'kg' ? consumoCant : consumoCant * kgPorBulto;
    const gAveDia = saldoFinal > 0 ? (consumoKg * 1000) / saldoFinal : null;
    const pctProduccion =
      esProduccion && saldoFinal > 0 ? (huevos / saldoFinal) * 100 : null;

    const guiaProd = esProduccion
      ? getGuiaProduccionForWeek(semana, guiasCustom, lote.lineaGenetica)
      : null;
    const guiaLev = !esProduccion
      ? getGuiaLevanteForWeek(semana, guiasCustom, lote.lineaGenetica)
      : null;

    setErrorMsg(null);
    setAutosaveStatus('¡Excelente trabajo! Registro del día guardado.');
    setResultadosDia({
      pctProduccion,
      guiaPctProd: guiaProd?.pctProduccion ?? null,
      gAveDia,
      guiaGAveDia: esProduccion
        ? guiaProd?.consumoGAveDia ?? null
        : guiaLev?.consumoGAveDia ?? null,
      saldoAves: saldoFinal,
      esProduccion,
    });
    return true;
  };

  const handleFieldBlur = () => {
    void validateAndCommit(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await validateAndCommit(false);
  };

  const changeDay = (delta: number) => {
    const next = addDaysISO(fecha, delta);
    if (next < lote.fechaNacimiento || next > hoy) return;
    setFecha(next);
  };

  const consumoKgPreview =
    draft.consumoCantidad === ''
      ? 0
      : draft.consumoModo === 'kg'
      ? Number(draft.consumoCantidad)
      : Number(draft.consumoCantidad) * kgPorBulto;

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      {/* Encabezado y selector de fecha con flechas */}
      <div className={`${FARM_UI.card} p-4`}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h1 className="font-display text-lg font-extrabold text-[#3B2314] dark:text-[#FFF4E2]">
              Registrar hoy
            </h1>
            <p className="text-xs font-medium text-[#6B4A2E] dark:text-[#DFC5A6]">
              {lote.numeroLote} · Día {diaVida} · Sem. {semana} ({esProduccion ? 'Producción' : 'Levante'})
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onOpenNuevaEntradaConcentrado(selectedProducto?.id)}
              className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-full border px-3 text-xs font-extrabold tabular-nums-mono transition-colors ${
                concentradoEstadoHoy.alertaFarmPocosDias || concentradoEstadoHoy.totalSaldoBultos <= 0
                  ? 'border-[#C8372D] bg-[#FDECEA] text-[#8E211A] dark:border-[#E66358] dark:bg-[#49201C] dark:text-[#FFDAD6]'
                  : concentradoEstadoHoy.alertaStockMinimoCount > 0
                  ? 'border-[#F2A81D] bg-[#FEF4DA] text-[#6B4200] dark:border-[#F7BC46] dark:bg-[#473317] dark:text-[#FCE09A]'
                  : 'border-[#5B8C3A]/50 bg-[#EDF5E6] text-[#2A4B16] dark:border-[#82B95C]/50 dark:bg-[#233818] dark:text-[#B9E29A]'
              }`}
              title="Saldo actual en Bodega de concentrado"
            >
              <Wheat className="h-3.5 w-3.5" strokeWidth={2.25} />
              Bodega: {formatNumber(concentradoEstadoHoy.totalSaldoBultos, 1)} bultos
            </button>
            <HelpButton
              title="Cómo registrar el día"
              body="Anota solo las aves muertas o seleccionadas, los huevos recogidos (si está en postura), el concentrado y el agua. El consumo se descuenta automáticamente de la Bodega de concentrado y se bloquea si no hay stock suficiente."
            />
          </div>
        </div>

        <div className="mt-3 flex items-center gap-2">
          <button
            type="button"
            onClick={() => changeDay(-1)}
            disabled={fecha <= lote.fechaNacimiento}
            className="flex min-h-[48px] min-w-[48px] shrink-0 items-center justify-center rounded-full border-2 border-[#DCC3A1] bg-[#FFF8EC] text-[#3B2314] disabled:opacity-35 dark:border-[#5C402D] dark:bg-[#241710] dark:text-[#FFF4E2]"
            aria-label="Día anterior"
          >
            <ChevronLeft className="h-5 w-5" strokeWidth={2.25} />
          </button>

          <input
            type="date"
            min={lote.fechaNacimiento}
            max={hoy}
            value={fecha}
            onChange={(e) => setFecha(e.target.value)}
            className={`${FARM_UI.input} text-center font-bold tabular-nums-mono`}
          />

          <button
            type="button"
            onClick={() => changeDay(1)}
            disabled={fecha >= hoy}
            className="flex min-h-[48px] min-w-[48px] shrink-0 items-center justify-center rounded-full border-2 border-[#DCC3A1] bg-[#FFF8EC] text-[#3B2314] disabled:opacity-35 dark:border-[#5C402D] dark:bg-[#241710] dark:text-[#FFF4E2]"
            aria-label="Día siguiente"
          >
            <ChevronRight className="h-5 w-5" strokeWidth={2.25} />
          </button>
        </div>

        {autosaveStatus && (
          <p className="mt-2 flex items-center gap-1.5 text-xs font-bold text-[#3F6B23] dark:text-[#82B95C]">
            <CheckCircle2 className="h-4 w-4" strokeWidth={2.25} />
            {autosaveStatus}
          </p>
        )}

        <div className="mt-3 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={onOpenNuevaVenta}
            className={`${FARM_UI.btnYolk} flex-1`}
          >
            <ShoppingBag className="h-4 w-4" strokeWidth={2.25} />
            Nueva venta
          </button>
          <button
            type="button"
            onClick={onOpenOtraSalida}
            className={FARM_UI.btnSecondary}
          >
            Otra salida
          </button>
          <button
            type="button"
            onClick={() => onOpenNuevaEntradaConcentrado(selectedProducto?.id)}
            className={FARM_UI.btnSecondary}
          >
            <PackagePlus className="h-4 w-4 text-[#3F6B23] dark:text-[#82B95C]" strokeWidth={2.25} />
            Entrada concentrado
          </button>
        </div>
      </div>

      {errorMsg && (
        <div className="space-y-3 rounded-2xl border-2 border-[#C8372D] bg-[#FDECEA] p-4 text-sm font-bold text-[#6A1B16] dark:border-[#E66358] dark:bg-[#49201C] dark:text-[#FFDAD6]">
          <div className="flex items-start gap-2">
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" strokeWidth={2.25} />
            <span>{errorMsg}</span>
          </div>
          {blockedConcentradoProdId !== null && (
            <button
              type="button"
              onClick={() => onOpenNuevaEntradaConcentrado(blockedConcentradoProdId)}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-full bg-[#3F6B23] px-4 text-xs font-extrabold text-white hover:bg-[#32571B]"
            >
              <PackagePlus className="h-4 w-4" strokeWidth={2.25} />
              Nueva entrada de concentrado
            </button>
          )}
        </div>
      )}

      {/* Tarjeta 1: AVES */}
      <section className={`${FARM_UI.card} p-4`}>
        <div className="flex items-center justify-between">
          <h2 className="font-display text-base font-extrabold text-[#3B2314] dark:text-[#FFF4E2]">
            1. Aves
          </h2>
          <span className="text-xs font-bold text-[#6B4A2E] dark:text-[#DFC5A6] tabular-nums-mono">
            Disponibles hoy: {formatInteger(saldoPrevioAves)}
          </span>
        </div>

        <div className="mt-3 grid grid-cols-1 gap-4 sm:grid-cols-2">
          <StepperNumberInput
            label="Muertas"
            value={draft.mortalidad}
            onChange={(v) => updateDraft({ mortalidad: v })}
            onBlurSave={handleFieldBlur}
          />
          <StepperNumberInput
            label="Seleccionadas (descarte)"
            value={draft.seleccion}
            onChange={(v) => updateDraft({ seleccion: v })}
            onBlurSave={handleFieldBlur}
          />
        </div>

        {esProduccion && (
          <div className="mt-3 border-t border-[#E8D6BC] pt-3 dark:border-[#5C402D]">
            <button
              type="button"
              onClick={() => setShowExtrasAves((v) => !v)}
              className="flex min-h-[44px] w-full items-center justify-between text-left text-sm font-semibold text-[#6B4A2E] dark:text-[#DFC5A6]"
            >
              <span>Venta de aves de descarte (opcional)</span>
              {showExtrasAves ? (
                <ChevronUp className="h-4 w-4" strokeWidth={2.25} />
              ) : (
                <ChevronDown className="h-4 w-4" strokeWidth={2.25} />
              )}
            </button>
            {showExtrasAves && (
              <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-3">
                <StepperNumberInput
                  label="Cantidad vendida"
                  value={draft.descarteCantidad}
                  onChange={(v) => updateDraft({ descarteCantidad: v })}
                  onBlurSave={handleFieldBlur}
                />
                {isAdmin && (
                  <div>
                    <label className="block text-sm font-bold text-[#3B2314] dark:text-[#FFF4E2]">
                      Precio prom. (COP)
                    </label>
                    <input
                      type="number"
                      inputMode="numeric"
                      min={0}
                      value={draft.descartePrecioPromedio}
                      onChange={(e) => updateDraft({ descartePrecioPromedio: e.target.value })}
                      onBlur={handleFieldBlur}
                      className={`${FARM_UI.input} mt-1.5 tabular-nums-mono`}
                    />
                  </div>
                )}
                <div>
                  <label className="block text-sm font-bold text-[#3B2314] dark:text-[#FFF4E2]">
                    Comprador
                  </label>
                  <input
                    type="text"
                    value={draft.descarteComprador}
                    onChange={(e) => updateDraft({ descarteComprador: e.target.value })}
                    onBlur={handleFieldBlur}
                    className={`${FARM_UI.input} mt-1.5`}
                  />
                </div>
              </div>
            )}
          </div>
        )}
      </section>

      {/* Tarjeta 2: HUEVOS */}
      <section className={`${FARM_UI.card} p-4`}>
        <div className="flex items-center justify-between">
          <h2 className="font-display text-base font-extrabold text-[#3B2314] dark:text-[#FFF4E2]">
            2. Huevos
          </h2>
          {!esProduccion && (
            <span className="text-xs font-medium text-[#6B4A2E] dark:text-[#DFC5A6]">
              En levante (postura inicia sem. 19)
            </span>
          )}
        </div>

        {esProduccion ? (
          <>
            <div className="mt-3">
              <StepperNumberInput
                label="Huevos producidos hoy"
                value={draft.huevosProducidos}
                onChange={(v) => updateDraft({ huevosProducidos: v })}
                onBlurSave={handleFieldBlur}
                step={10}
                highlight
                helperText={
                  draft.huevosProducidos !== '' && saldoPrevioAves > 0
                    ? `Postura estimada: ${formatPercent(
                        (Number(draft.huevosProducidos) / saldoPrevioAves) * 100,
                        1
                      )}`
                    : 'Usa +10 / -10 o toca el número para digitar'
                }
              />
            </div>

            <div className="mt-4 border-t border-[#E8D6BC] pt-3 dark:border-[#5C402D]">
              <button
                type="button"
                onClick={() => setShowClasificacion((v) => !v)}
                className="flex min-h-[48px] w-full items-center justify-between rounded-2xl border border-[#DCC3A1] bg-[#FFF8EC] px-4 text-left text-sm font-bold text-[#3B2314] dark:border-[#5C402D] dark:bg-[#241710] dark:text-[#FFF4E2]"
              >
                <span>
                  Clasificación y no conforme{' '}
                  {clasifPreview.totalProcesado > 0
                    ? `(${formatInteger(clasifPreview.totalProcesado)} clasificados)`
                    : '(toca para abrir)'}
                </span>
                {showClasificacion ? (
                  <ChevronUp className="h-5 w-5" strokeWidth={2.25} />
                ) : (
                  <ChevronDown className="h-5 w-5" strokeWidth={2.25} />
                )}
              </button>

              {showClasificacion && (
                <div className="mt-3 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#DCC3A1] bg-[#FFF8EC] p-3 text-xs dark:border-[#5C402D] dark:bg-[#241710]">
                    <span>
                      Sin clasificar:{' '}
                      <strong
                        className={`tabular-nums-mono ${
                          clasifPreview.alertaNegativo
                            ? 'text-[#C8372D] dark:text-[#E66358]'
                            : 'text-[#3B2314] dark:text-[#FFF4E2]'
                        }`}
                      >
                        {clasifPreview.sinClasificar !== null
                          ? formatInteger(clasifPreview.sinClasificar)
                          : '-'}
                      </strong>
                    </span>
                    <span>
                      Peso prom. huevo:{' '}
                      <strong className="tabular-nums-mono text-[#3F6B23] dark:text-[#82B95C]">
                        {clasifPreview.pesoPromedioHuevoG !== null
                          ? `${formatNumber(clasifPreview.pesoPromedioHuevoG, 2)} g`
                          : '-'}
                      </strong>
                    </span>
                  </div>

                  {clasifPreview.alertaNegativo && (
                    <div className="flex items-start gap-2 rounded-2xl border border-[#C8372D] bg-[#FDECEA] p-3 text-xs font-bold text-[#6A1B16] dark:border-[#E66358] dark:bg-[#49201C] dark:text-[#FFDAD6]">
                      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" strokeWidth={2.25} />
                      <span>
                        Alerta: el total clasificado supera los huevos producidos del día.
                      </span>
                    </div>
                  )}

                  <div>
                    <p className="text-xs font-bold text-[#6B4A2E] dark:text-[#DFC5A6]">
                      Clasificado por tamaño
                    </p>
                    <div className="mt-2 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                      {CATEGORIAS_CLASIFICADO.map((cat) => (
                        <div key={cat.key} className="space-y-1">
                          <QualityEggChip calidad={cat.key} compact />
                          <input
                            type="number"
                            inputMode="numeric"
                            min={0}
                            aria-label={cat.label}
                            value={draft.clasif[cat.key]}
                            onChange={(e) =>
                              updateDraft({
                                clasif: { ...draft.clasif, [cat.key]: e.target.value },
                              })
                            }
                            onBlur={handleFieldBlur}
                            className={`${FARM_UI.input} font-bold tabular-nums-mono`}
                          />
                        </div>
                      ))}
                    </div>
                  </div>

                  <div>
                    <p className="text-xs font-bold text-[#6B4A2E] dark:text-[#DFC5A6]">
                      Revoltura y No conforme
                    </p>
                    <div className="mt-2 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                      {[...CATEGORIAS_REVOLTURA, ...CATEGORIAS_NO_CONFORME].map((cat) => (
                        <div key={cat.key} className="space-y-1">
                          <QualityEggChip calidad={cat.key} compact />
                          <input
                            type="number"
                            inputMode="numeric"
                            min={0}
                            aria-label={cat.label}
                            value={draft.clasif[cat.key]}
                            onChange={(e) =>
                              updateDraft({
                                clasif: { ...draft.clasif, [cat.key]: e.target.value },
                              })
                            }
                            onBlur={handleFieldBlur}
                            className={`${FARM_UI.input} font-bold tabular-nums-mono`}
                          />
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              )}
            </div>
          </>
        ) : (
          <p className="mt-2 text-sm text-[#6B4A2E] dark:text-[#DFC5A6]">
            El lote está en etapa de Levante (Semana {semana}). La postura se habilita desde la
            semana 19.
          </p>
        )}
      </section>

      {/* Tarjeta 3: ALIMENTO Y AGUA */}
      <section className={`${FARM_UI.card} p-4`}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-display text-base font-extrabold text-[#3B2314] dark:text-[#FFF4E2]">
            3. Alimento y agua
          </h2>
          <div className="inline-flex rounded-full border border-[#DCC3A1] bg-[#FFF8EC] p-1 dark:border-[#5C402D] dark:bg-[#241710]">
            <button
              type="button"
              onClick={() => updateDraft({ consumoModo: 'bultos' })}
              className={`min-h-[38px] rounded-full px-3.5 text-xs font-bold ${
                draft.consumoModo === 'bultos'
                  ? 'bg-[#C8372D] text-white'
                  : 'text-[#6B4A2E] dark:text-[#DFC5A6]'
              }`}
            >
              Bultos
            </button>
            <button
              type="button"
              onClick={() => updateDraft({ consumoModo: 'kg' })}
              className={`min-h-[38px] rounded-full px-3.5 text-xs font-bold ${
                draft.consumoModo === 'kg'
                  ? 'bg-[#C8372D] text-white'
                  : 'text-[#6B4A2E] dark:text-[#DFC5A6]'
              }`}
            >
              Kilos
            </button>
          </div>
        </div>

        {/* Selector de producto de concentrado y saldo disponible */}
        <div className="mt-3 rounded-2xl border border-[#DCC3A1] bg-[#FFF8EC] p-3 dark:border-[#5C402D] dark:bg-[#241710]">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label className="text-xs font-bold text-[#6B4A2E] dark:text-[#DFC5A6]">
              Concentrado consumido de Bodega:
            </label>
            {selectedProductoEstado && (
              <span
                className={`text-xs font-extrabold tabular-nums-mono ${
                  selectedProductoEstado.saldoBultos <= 0
                    ? 'text-[#C8372D] dark:text-[#E66358]'
                    : 'text-[#3F6B23] dark:text-[#82B95C]'
                }`}
              >
                Saldo: {formatNumber(selectedProductoEstado.saldoBultos, 1)} bultos (
                {formatNumber(selectedProductoEstado.saldoKg, 0)} kg)
              </span>
            )}
          </div>
          {activeConcentradoProducts.length > 0 ? (
            <select
              value={selectedProducto?.id ?? ''}
              onChange={(e) => {
                updateDraft({ productoConcentradoId: e.target.value });
                setBlockedConcentradoProdId(null);
              }}
              className={`${FARM_UI.input} mt-1.5 !min-h-[44px] !text-sm font-bold`}
            >
              {activeConcentradoProducts.map((p) => {
                const st = concentradoEstadoHoy.productos.find((x) => x.producto.id === p.id);
                return (
                  <option key={p.id} value={p.id}>
                    {p.nombre} ({FASE_CONCENTRADO_LABELS[p.fase]}) · {p.kgPorBulto} kg — Hay{' '}
                    {formatNumber(st?.saldoBultos ?? 0, 1)} bultos
                  </option>
                );
              })}
            </select>
          ) : (
            <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs text-[#C8372D] dark:text-[#E66358]">
              <span className="font-bold">
                No hay productos en la Bodega de concentrado.
              </span>
              <button
                type="button"
                onClick={() => onOpenNuevaEntradaConcentrado(null)}
                className="rounded-full bg-[#3F6B23] px-3 py-1.5 font-bold text-white"
              >
                Nueva entrada de concentrado
              </button>
            </div>
          )}
        </div>

        <div className="mt-3 grid grid-cols-1 gap-4 sm:grid-cols-2">
          <StepperNumberInput
            label={`Consumo (${draft.consumoModo === 'bultos' ? 'bultos' : 'kg'})`}
            value={draft.consumoCantidad}
            onChange={(v) => updateDraft({ consumoCantidad: v })}
            onBlurSave={handleFieldBlur}
            step={draft.consumoModo === 'bultos' ? 0.5 : 5}
            allowDecimal
            helperText={`Equivalente: ${formatNumber(consumoKgPreview, 1)} kg (${kgPorBulto} kg/bulto)`}
          />

          <StepperNumberInput
            label="Agua bebida (litros)"
            value={draft.litrosAgua}
            onChange={(v) => updateDraft({ litrosAgua: v })}
            onBlurSave={handleFieldBlur}
            step={10}
            allowDecimal
          />
        </div>

        <div className="mt-3 border-t border-[#E8D6BC] pt-3 dark:border-[#5C402D]">
          <button
            type="button"
            onClick={() => setShowExtrasAlimento((v) => !v)}
            className="flex min-h-[44px] w-full items-center justify-between text-left text-sm font-semibold text-[#6B4A2E] dark:text-[#DFC5A6]"
          >
            <span>Pesaje semanal de aves o compra de concentrado (opcional)</span>
            {showExtrasAlimento ? (
              <ChevronUp className="h-4 w-4" strokeWidth={2.25} />
            ) : (
              <ChevronDown className="h-4 w-4" strokeWidth={2.25} />
            )}
          </button>

          {showExtrasAlimento && (
            <div className="mt-3 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#DCC3A1] bg-[#FFF8EC] p-3 text-xs dark:border-[#5C402D] dark:bg-[#241710]">
                <span className="font-semibold text-[#6B4A2E] dark:text-[#DFC5A6]">
                  ¿Llegó concentrado nuevo a la bodega?
                </span>
                <button
                  type="button"
                  onClick={() => onOpenNuevaEntradaConcentrado(selectedProducto?.id)}
                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-full bg-[#3F6B23] px-3.5 text-xs font-bold text-white hover:bg-[#32571B]"
                >
                  <PackagePlus className="h-3.5 w-3.5" strokeWidth={2.25} />
                  Nueva entrada de concentrado
                </button>
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-sm font-bold text-[#3B2314] dark:text-[#FFF4E2]">
                    Peso muestra ave (g)
                  </label>
                  <input
                    type="number"
                    inputMode="decimal"
                    min={0}
                    value={draft.pesoPromedioG}
                    onChange={(e) => updateDraft({ pesoPromedioG: e.target.value })}
                    onBlur={handleFieldBlur}
                    placeholder="Opcional"
                    className={`${FARM_UI.input} mt-1.5 tabular-nums-mono`}
                  />
                </div>
                <div>
                  <label className="block text-sm font-bold text-[#3B2314] dark:text-[#FFF4E2]">
                    Uniformidad (%)
                  </label>
                  <input
                    type="number"
                    inputMode="decimal"
                    min={0}
                    max={100}
                    value={draft.uniformidadPct}
                    onChange={(e) => updateDraft({ uniformidadPct: e.target.value })}
                    onBlur={handleFieldBlur}
                    placeholder="Opcional"
                    className={`${FARM_UI.input} mt-1.5 tabular-nums-mono`}
                  />
                </div>
              </div>
            </div>
          )}
        </div>
      </section>

      {/* Tarjeta 4: NOTAS */}
      <section className={`${FARM_UI.card} p-4`}>
        <label
          htmlFor="notas-hoy"
          className="font-display block text-base font-extrabold text-[#3B2314] dark:text-[#FFF4E2]"
        >
          4. Notas
        </label>
        <textarea
          id="notas-hoy"
          rows={2}
          value={draft.observaciones}
          onChange={(e) => updateDraft({ observaciones: e.target.value })}
          onBlur={handleFieldBlur}
          placeholder="Escribe aquí cualquier novedad del galpón (opcional)..."
          className={`${FARM_UI.input} mt-2 min-h-[76px] py-3`}
        />
      </section>

      {/* Ventas y otras salidas del día (bodega de la granja) */}
      {(() => {
        const ventasDelDia = ventasHuevo.filter(
          (v) => !v.eliminadoEn && v.estado !== 'anulada' && v.fecha === fecha
        );
        const otrasDelDia = otrasSalidasHuevo.filter(
          (o) => !o.eliminadoEn && o.fecha === fecha
        );
        return (
          <section className={`${FARM_UI.card} p-4`}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="font-display text-base font-extrabold text-[#3B2314] dark:text-[#FFF4E2]">
                  Ventas y salidas de bodega ({formatDateCO(fecha)})
                </h2>
                <p className="text-[11px] text-[#6B4A2E] dark:text-[#DFC5A6]">
                  Bodega única de toda la granja
                </p>
              </div>
              <button
                type="button"
                onClick={onOpenNuevaVenta}
                className={`${FARM_UI.btnYolk} min-h-[42px] px-4 text-xs`}
              >
                <ShoppingBag className="h-3.5 w-3.5" strokeWidth={2.25} />
                Nueva venta
              </button>
            </div>
            {ventasDelDia.length === 0 && otrasDelDia.length === 0 ? (
              <p className="mt-2 text-xs text-[#6B4A2E] dark:text-[#DFC5A6]">
                Aún no hay ventas ni otras salidas registradas para este día.
              </p>
            ) : (
              <div className="mt-2.5 divide-y divide-[#E8D6BC] text-xs dark:divide-[#5C402D]">
                {ventasDelDia.map((v) => (
                  <div key={v.id} className="flex items-center justify-between gap-2 py-2.5">
                    <div className="min-w-0">
                      <p className="font-bold text-[#3B2314] dark:text-[#FFF4E2]">
                        Venta · {v.clienteNombre} {v.numeroFactura ? `(${v.numeroFactura})` : ''}
                      </p>
                      <p className="text-[#6B4A2E] dark:text-[#DFC5A6]">
                        {v.items
                          .map(
                            (it) =>
                              `${getCalidadLabel(it.calidad)}: ${formatInteger(it.cantidadHuevos)} h.`
                          )
                          .join(' · ')}
                      </p>
                    </div>
                    <div className="shrink-0 text-right">
                      <p className="font-bold tabular-nums-mono">
                        {formatInteger(v.totalHuevos)} huevos
                      </p>
                      {isAdmin && (
                        <p className="font-bold text-[#3F6B23] tabular-nums-mono dark:text-[#82B95C]">
                          {formatCOP(v.totalCobrarCOP)}
                        </p>
                      )}
                    </div>
                  </div>
                ))}
                {otrasDelDia.map((o) => (
                  <div key={o.id} className="flex items-center justify-between py-2.5">
                    <span>
                      Otra salida ({o.motivo}) · {getCalidadLabel(o.calidad)}
                    </span>
                    <span className="font-bold tabular-nums-mono">
                      {formatInteger(o.cantidadHuevos)} huevos
                    </span>
                  </div>
                ))}
              </div>
            )}
          </section>
        );
      })()}

      {/* Un solo botón Guardar */}
      <button
        type="submit"
        className={`${FARM_UI.btnPrimary} min-h-[54px] w-full text-base`}
      >
        <Save className="h-5 w-5" strokeWidth={2.25} />
        Guardar
      </button>

      {/* 3 Resultados instantáneos del día comparados con la guía */}
      {resultadosDia && (
        <section
          aria-live="polite"
          className="rounded-[20px] border-2 border-[#5B8C3A] bg-[#FFFDF7] p-4 shadow-sm dark:border-[#82B95C] dark:bg-[#33231A]"
        >
          <p className="text-xs font-extrabold uppercase tracking-wide text-[#3F6B23] dark:text-[#82B95C]">
            ¡Bien hecho en el galpón!
          </p>
          <h3 className="font-display mt-0.5 text-base font-extrabold text-[#3B2314] dark:text-[#FFF4E2]">
            Resultados de hoy ({formatDateCO(fecha)})
          </h3>
          <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="rounded-2xl border border-[#DCC3A1] bg-[#FFF8EC] p-3.5 dark:border-[#5C402D] dark:bg-[#241710]">
              <p className="text-xs font-semibold text-[#6B4A2E] dark:text-[#DFC5A6]">
                % Producción
              </p>
              <p className="font-display mt-1 tabular-nums-mono text-2xl font-extrabold text-[#3B2314] dark:text-[#FFF4E2]">
                {resultadosDia.esProduccion
                  ? formatPercent(resultadosDia.pctProduccion, 1)
                  : 'Levante'}
              </p>
              <div className="mt-1.5 flex items-center justify-between gap-2 text-xs">
                <span className="text-[#6B4A2E] dark:text-[#DFC5A6]">
                  Guía:{' '}
                  {resultadosDia.esProduccion
                    ? formatPercent(resultadosDia.guiaPctProd, 1)
                    : '-'}
                </span>
                {resultadosDia.esProduccion && (
                  <TrafficBadge
                    {...evaluateTrafficLight(
                      resultadosDia.pctProduccion,
                      resultadosDia.guiaPctProd,
                      false
                    )}
                    compact
                  />
                )}
              </div>
            </div>

            <div className="rounded-2xl border border-[#DCC3A1] bg-[#FFF8EC] p-3.5 dark:border-[#5C402D] dark:bg-[#241710]">
              <p className="text-xs font-semibold text-[#6B4A2E] dark:text-[#DFC5A6]">
                Alimento por ave
              </p>
              <p className="font-display mt-1 tabular-nums-mono text-2xl font-extrabold text-[#3B2314] dark:text-[#FFF4E2]">
                {resultadosDia.gAveDia !== null
                  ? `${formatNumber(resultadosDia.gAveDia, 1)} g`
                  : '-'}
              </p>
              <div className="mt-1.5 flex items-center justify-between gap-2 text-xs">
                <span className="text-[#6B4A2E] dark:text-[#DFC5A6]">
                  Guía:{' '}
                  {resultadosDia.guiaGAveDia !== null
                    ? `${formatNumber(resultadosDia.guiaGAveDia, 1)} g`
                    : '-'}
                </span>
                <TrafficBadge
                  {...evaluateTrafficLight(
                    resultadosDia.gAveDia,
                    resultadosDia.guiaGAveDia,
                    false
                  )}
                  compact
                />
              </div>
            </div>

            <div className="rounded-2xl border border-[#DCC3A1] bg-[#FFF8EC] p-3.5 dark:border-[#5C402D] dark:bg-[#241710]">
              <p className="text-xs font-semibold text-[#6B4A2E] dark:text-[#DFC5A6]">
                Saldo de aves
              </p>
              <p className="font-display mt-1 tabular-nums-mono text-2xl font-extrabold text-[#3B2314] dark:text-[#FFF4E2]">
                {formatInteger(resultadosDia.saldoAves)}
              </p>
              <p className="mt-1.5 text-xs font-medium text-[#6B4A2E] dark:text-[#DFC5A6]">
                Aves vivas al cierre del día
              </p>
            </div>
          </div>
        </section>
      )}
    </form>
  );
};
