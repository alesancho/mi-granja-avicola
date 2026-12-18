import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpRight,
  Banknote,
  Calendar,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Clock,
  Edit3,
  Egg,
  HelpCircle,
  Loader2,
  Lock,
  Package,
  PackagePlus,
  Trash2,
  X,
} from 'lucide-react';
import { getGuiaLevanteForWeek, getGuiaProduccionForWeek } from '../../data/isaBrownGuide';
import { FARM_UI } from '../../theme/farmTheme';
import {
  AlertasConfig,
  CierreRecogidaLote,
  ClasificacionHuevoDiaria,
  ConsumoModo,
  EggWeightConfig,
  FASE_CONCENTRADO_LABELS,
  GuiaGeneticaCustom,
  HistorialCambio,
  Lote,
  MovimientoConcentrado,
  OtraSalidaHuevo,
  ProductoConcentrado,
  RecogidaHuevo,
  RegistroAlimentoDia,
  RegistroDiarioLevante,
  RegistroDiarioProduccion,
  UserProfile,
  VentaHuevo,
} from '../../types/farm';
import {
  canUserEditDeleteRecogida,
  CATEGORIAS_CLASIFICADO,
  CATEGORIAS_NO_CONFORME,
  CATEGORIAS_REVOLTURA,
  ClasificacionPanalSueltosDraft,
  clasificacionPanalesSueltosDraftToEggCounts,
  clasificacionRecordToPanalesSueltosDraft,
  computeClasificacionAvance,
  computeClasificacionDia,
  computeConcentradoEstado,
  decomposeRecogidaEnPanalesYSueltos,
  emptyClasificacionPanalesSueltosDraft,
  formatRegistroAutoria,
  getCalidadLabel,
  getDefaultProductoConcentradoForLote,
  getDiaVida,
  getSemanaVida,
  HUEVOS_POR_PANAL_RECOGIDA,
  isDiaRecogidaCerrado,
  LevanteDiaCalculado,
  mergeClasificacionesConRecogidas,
  normalizeRecogidaPanalesSueltos,
  parseNonNegativeIntInput,
  ProduccionDiaCalculado,
  TODAS_CATEGORIAS_HUEVO,
  validateRecogidaVsAvesVivas,
  validateSalidaConcentrado,
} from '../../utils/calculations';
import {
  addDaysISO,
  evaluateTrafficLight,
  formatCOP,
  formatDateCO,
  formatInteger,
  formatNumber,
  formatPanalesYHuevos,
  formatPercent,
  getKgPorBulto,
  todayISO,
} from '../../utils/formatters';
import { generateUUID, nextHlc } from '../../utils/hlc';
import { ConfirmModal } from '../ui/ConfirmModal';
import { QualityEggChip } from '../ui/FarmIllustrations';
import { MetricCard } from '../ui/MetricCard';
import { StepperNumberInput } from '../ui/StepperNumberInput';

type RegistrarSubTab = 'huevos' | 'alimento' | 'aves' | 'resumen';
const REGISTRAR_TAB_STORAGE_KEY = 'ecohuevos_registrar_tab';
const sessionDismissedAlimBanners = new Set<string>();

const DIAS_SEMANA_CORTOS = ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb'] as const;
const MESES_CORTOS = [
  'ene',
  'feb',
  'mar',
  'abr',
  'may',
  'jun',
  'jul',
  'ago',
  'sep',
  'oct',
  'nov',
  'dic',
] as const;

function formatFechaAmigable(isoDate: string, hoy: string): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  if (!y || !m || !d) return isoDate;
  const dt = new Date(y, m - 1, d);
  const diaCorto = DIAS_SEMANA_CORTOS[dt.getDay()] ?? '';
  const mesCorto = MESES_CORTOS[dt.getMonth()] ?? '';
  if (isoDate === hoy) {
    return `Hoy, ${diaCorto} ${d} ${mesCorto}`;
  }
  const capDia = diaCorto.charAt(0).toUpperCase() + diaCorto.slice(1);
  return `${capDia}, ${d} ${mesCorto}`;
}

function loadSavedSubTab(): RegistrarSubTab {
  try {
    const raw = localStorage.getItem(REGISTRAR_TAB_STORAGE_KEY);
    if (raw === 'huevos' || raw === 'alimento' || raw === 'aves' || raw === 'resumen') {
      return raw;
    }
  } catch {
    // Ignorar errores de almacenamiento privado
  }
  return 'huevos';
}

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
  recogidasHuevo: RecogidaHuevo[];
  cierresRecogida: CierreRecogidaLote[];
  registrosAlimentoDia: RegistroAlimentoDia[];
  clasificacionRecords: ClasificacionHuevoDiaria[];
  ventasHuevo: VentaHuevo[];
  otrasSalidasHuevo: OtraSalidaHuevo[];
  guiasCustom: GuiaGeneticaCustom[];
  productosConcentrado: ProductoConcentrado[];
  movimientosConcentrado: MovimientoConcentrado[];
  alertasConfig: AlertasConfig;
  huevosPorPanal?: number;
  huevosEnBodegaTotalHuevos?: number;
  historialPorRegistro?: Record<string, HistorialCambio[]>;
  onOpenBodegaHuevo?: () => void;
  onOpenBodegaConcentrado?: () => void;
  offlineBanner?: React.ReactNode;
  onSelectLote: (loteId: string) => Promise<void>;
  onSaveRecogida: (
    rec: RecogidaHuevo
  ) => Promise<{ alertaRojaMsg: string | null; alertaAmarillaMsg: string | null }>;
  onDeleteRecogida: (id: string) => Promise<void>;
  onConfirmarPorVerificar: (loteId: string, fecha: string, nota: string) => Promise<void>;
  onCerrarRecogidasDia: (loteId: string, fecha: string) => Promise<void>;
  onSaveAlimentoDia: (
    rec: RegistroAlimentoDia,
    baselineActualizadoEn?: string | null
  ) => Promise<boolean | void>;
  onDeleteAlimentoDia?: (id: string) => Promise<void>;
  onSaveLevante: (rec: RegistroDiarioLevante, silent?: boolean) => Promise<void>;
  onSaveProduccion: (rec: RegistroDiarioProduccion, silent?: boolean) => Promise<void>;
  onDeleteAvesDia?: (tipo: 'levante' | 'produccion', id: string) => Promise<void>;
  onSaveClasificacion: (
    rec: ClasificacionHuevoDiaria,
    silent?: boolean,
    baselineActualizadoEn?: string | null
  ) => Promise<boolean | void>;
  onOpenNuevaVenta: () => void;
  onOpenOtraSalida: () => void;
  onDeleteOtraSalida?: (id: string) => Promise<void>;
  onOpenNuevaEntradaConcentrado: (productoId?: string | null) => void;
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

function currentHHMM(): string {
  const d = new Date();
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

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
  recogidasHuevo,
  cierresRecogida,
  registrosAlimentoDia,
  clasificacionRecords,
  ventasHuevo,
  otrasSalidasHuevo,
  guiasCustom,
  productosConcentrado,
  movimientosConcentrado,
  alertasConfig,
  huevosPorPanal = 30,
  huevosEnBodegaTotalHuevos = 0,
  historialPorRegistro,
  onOpenBodegaHuevo,
  onOpenBodegaConcentrado,
  offlineBanner,
  onSelectLote,
  onSaveRecogida,
  onDeleteRecogida,
  onConfirmarPorVerificar,
  onCerrarRecogidasDia,
  onSaveAlimentoDia,
  onDeleteAlimentoDia,
  onSaveLevante,
  onSaveProduccion,
  onDeleteAvesDia,
  onSaveClasificacion,
  onOpenNuevaVenta,
  onOpenOtraSalida,
  onDeleteOtraSalida,
  onOpenNuevaEntradaConcentrado,
}) => {
  const isAdmin = activeUser.rol === 'Administrador';
  const hoy = todayISO();
  const baseKgPorBulto = getKgPorBulto(lote.presentacionAlimento);

  const [fecha, setFecha] = useState<string>(hoy >= lote.fechaNacimiento ? hoy : lote.fechaNacimiento);
  const [activeSubTab, setActiveSubTab] = useState<RegistrarSubTab>(loadSavedSubTab);
  const [, setDismissRevision] = useState(0);
  const [showVentasDiaModal, setShowVentasDiaModal] = useState(false);
  const [showProductoPicker, setShowProductoPicker] = useState(false);

  const dateInputRef = useRef<HTMLInputElement | null>(null);

  const diaVida = getDiaVida(lote.fechaNacimiento, fecha);
  const semana = getSemanaVida(diaVida);
  const esProduccion = diaVida >= 127;

  const selectSubTab = (tab: RegistrarSubTab) => {
    setActiveSubTab(tab);
    try {
      localStorage.setItem(REGISTRAR_TAB_STORAGE_KEY, tab);
    } catch {
      // Ignorar errores de almacenamiento
    }
  };

  // Estado Recogidas de huevo
  const [showRecogidaModal, setShowRecogidaModal] = useState(false);
  const [editingRecogida, setEditingRecogida] = useState<RecogidaHuevo | null>(null);
  const [recLoteId, setRecLoteId] = useState(lote.id);
  const [recHora, setRecHora] = useState(currentHHMM);
  const [recHuevosParts, setRecHuevosParts] = useState<{ panales: string; sueltos: string }>({
    panales: '0',
    sueltos: '0',
  });
  const [recShowClasif, setRecShowClasif] = useState(false);
  const [recClasif, setRecClasif] = useState<Record<keyof EggWeightConfig, string>>(emptyClasif);
  const [recError, setRecError] = useState<string | null>(null);
  const [savingRecogida, setSavingRecogida] = useState(false);
  const [recAlertBanner, setRecAlertBanner] = useState<{
    red?: string | null;
    yellow?: string | null;
  } | null>(null);
  const [deleteRecogidaTarget, setDeleteRecogidaTarget] = useState<RecogidaHuevo | null>(null);

  // Confirmación de huevos > 100 % ("Por verificar")
  const [showVerificarForm, setShowVerificarForm] = useState(false);
  const [verificarNota, setVerificarNota] = useState('');

  // Clasificación adicional del día
  const [showClasificacion, setShowClasificacion] = useState(false);
  const [clasifDraft, setClasifDraft] = useState<ClasificacionPanalSueltosDraft>(
    emptyClasificacionPanalesSueltosDraft
  );
  const [savingClasif, setSavingClasif] = useState(false);
  const [clasifSavedAt, setClasifSavedAt] = useState<string | null>(null);

  // Estado Alimento y agua del día
  const [alimProdId, setAlimProdId] = useState('');
  const [alimModo, setAlimModo] = useState<ConsumoModo>(
    lote.presentacionAlimento === 'kilos' ? 'kg' : 'bultos'
  );
  const [alimCantidad, setAlimCantidad] = useState('');
  const [alimAgua, setAlimAgua] = useState('');
  const [alimObs, setAlimObs] = useState('');
  const [alimError, setAlimError] = useState<string | null>(null);
  const [blockedConcentradoProdId, setBlockedConcentradoProdId] = useState<string | null>(null);
  const [savingAlim, setSavingAlim] = useState(false);
  const [alimSavedAt, setAlimSavedAt] = useState<string | null>(null);
  const [deleteAlimConfirm, setDeleteAlimConfirm] = useState(false);
  const [deleteAvesConfirm, setDeleteAvesConfirm] = useState(false);
  const [deleteOtraSalidaTarget, setDeleteOtraSalidaTarget] = useState<OtraSalidaHuevo | null>(null);

  // Estado Aves (mortalidad, selección, descarte, pesaje)
  const [avesMort, setAvesMort] = useState('');
  const [avesSel, setAvesSel] = useState('');
  const [avesDescarteCant, setAvesDescarteCant] = useState('');
  const [avesDescartePrecio, setAvesDescartePrecio] = useState('');
  const [avesDescarteComprador, setAvesDescarteComprador] = useState('');
  const [avesPeso, setAvesPeso] = useState('');
  const [avesUnif, setAvesUnif] = useState('');
  const [avesObs, setAvesObs] = useState('');
  const [showPesajeAccordion, setShowPesajeAccordion] = useState(false);
  const [showDescarteAccordion, setShowDescarteAccordion] = useState(false);
  const [avesError, setAvesError] = useState<string | null>(null);
  const [savingAves, setSavingAves] = useState(false);
  const [avesSavedAt, setAvesSavedAt] = useState<string | null>(null);

  const clasifBaselineRef = useRef<{ key: string; hlc: string | null; dirty: boolean }>({
    key: '',
    hlc: null,
    dirty: false,
  });
  const alimBaselineRef = useRef<{ key: string; hlc: string | null; dirty: boolean }>({
    key: '',
    hlc: null,
    dirty: false,
  });

  useEffect(() => {
    if (!alimSavedAt) return;
    const t = window.setTimeout(() => setAlimSavedAt(null), 2000);
    return () => window.clearTimeout(t);
  }, [alimSavedAt]);

  useEffect(() => {
    if (!avesSavedAt) return;
    const t = window.setTimeout(() => setAvesSavedAt(null), 2000);
    return () => window.clearTimeout(t);
  }, [avesSavedAt]);

  useEffect(() => {
    if (!clasifSavedAt) return;
    const t = window.setTimeout(() => setClasifSavedAt(null), 2000);
    return () => window.clearTimeout(t);
  }, [clasifSavedAt]);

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
        '9999-12-31',
        registrosAlimentoDia
      ),
    [
      productosConcentrado,
      movimientosConcentrado,
      allLevanteRaw,
      allProduccionRaw,
      lotes,
      registrosAlimentoDia,
    ]
  );

  // Registros del lote/fecha seleccionados
  const recogidasDia = useMemo(
    () =>
      recogidasHuevo
        .filter((r) => !r.eliminadoEn && r.loteId === lote.id && r.fecha === fecha)
        .sort((a, b) => a.hora.localeCompare(b.hora)),
    [recogidasHuevo, lote.id, fecha]
  );

  const totalHuevosDia = useMemo(
    () => recogidasDia.reduce((sum, r) => sum + Math.max(0, Math.round(r.cantidad || 0)), 0),
    [recogidasDia]
  );

  const diaPorVerificar = useMemo(
    () => recogidasDia.some((r) => r.porVerificar),
    [recogidasDia]
  );

  const diaCerrado = useMemo(
    () =>
      isDiaRecogidaCerrado({
        loteId: lote.id,
        fecha,
        cierresRecogida,
        alertasConfig,
        fechaHoy: hoy,
      }),
    [lote.id, fecha, cierresRecogida, alertasConfig, hoy]
  );

  const cierreManualDia = useMemo(
    () =>
      cierresRecogida.find(
        (c) => !c.eliminadoEn && c.loteId === lote.id && c.fecha === fecha && c.cerrado
      ) ?? null,
    [cierresRecogida, lote.id, fecha]
  );

  const existingAlimentoDia = useMemo(
    () =>
      registrosAlimentoDia.find(
        (a) => !a.eliminadoEn && a.loteId === lote.id && a.fecha === fecha
      ) ?? null,
    [registrosAlimentoDia, lote.id, fecha]
  );

  const existingAvesDia = useMemo(() => {
    if (esProduccion) {
      return (
        allProduccionRaw.find((p) => !p.eliminadoEn && p.loteId === lote.id && p.fecha === fecha) ??
        null
      );
    }
    return (
      allLevanteRaw.find((l) => !l.eliminadoEn && l.loteId === lote.id && l.fecha === fecha) ??
      null
    );
  }, [esProduccion, allProduccionRaw, allLevanteRaw, lote.id, fecha]);

  const saldoPrevioAves = useMemo(() => {
    if (esProduccion) {
      const prev = produccionDias.filter((d) => d.raw.fecha < fecha);
      return prev.length > 0 ? prev[prev.length - 1].saldoAvesFin : avesEncasetadas;
    }
    const prev = levanteDias.filter((d) => d.raw.fecha < fecha);
    return prev.length > 0 ? prev[prev.length - 1].saldoAvesFin : lote.pollitasRecibidas;
  }, [esProduccion, produccionDias, levanteDias, fecha, avesEncasetadas, lote.pollitasRecibidas]);

  const avesVivasDia = useMemo(() => {
    const prod = produccionDias.find((p) => p.raw.fecha === fecha);
    if (prod) return prod.saldoAvesFin;
    const lev = levanteDias.find((l) => l.raw.fecha === fecha);
    if (lev) return lev.saldoAvesFin;
    return saldoPrevioAves;
  }, [produccionDias, levanteDias, fecha, saldoPrevioAves]);

  const pctProduccionDia = useMemo(
    () => (esProduccion && avesVivasDia > 0 && totalHuevosDia > 0 ? (totalHuevosDia / avesVivasDia) * 100 : null),
    [esProduccion, avesVivasDia, totalHuevosDia]
  );

  const ventasDelDia = useMemo(
    () =>
      ventasHuevo.filter(
        (v) => !v.eliminadoEn && v.estado !== 'anulada' && v.fecha === fecha
      ),
    [ventasHuevo, fecha]
  );

  const otrasDelDia = useMemo(
    () => otrasSalidasHuevo.filter((o) => !o.eliminadoEn && o.fecha === fecha),
    [otrasSalidasHuevo, fecha]
  );

  const totalHuevosVendidosDia = useMemo(
    () => ventasDelDia.reduce((sum, v) => sum + Math.max(0, v.totalHuevos || 0), 0),
    [ventasDelDia]
  );

  // Sincronizar formularios al cambiar lote o fecha
  useEffect(() => {
    setRecAlertBanner(null);
    setShowVerificarForm(false);
    setVerificarNota('');
    setAlimError(null);
    setBlockedConcentradoProdId(null);
    setAlimSavedAt(null);
    setAvesError(null);
    setAvesSavedAt(null);
    setClasifSavedAt(null);

    const dayKey = `${lote.id}_${fecha}`;
    const existingProd = allProduccionRaw.find(
      (p) => !p.eliminadoEn && p.loteId === lote.id && p.fecha === fecha
    );
    const existingLev = allLevanteRaw.find(
      (l) => !l.eliminadoEn && l.loteId === lote.id && l.fecha === fecha
    );
    const existingClas = clasificacionRecords.find(
      (c) => !c.eliminadoEn && c.loteId === lote.id && c.fecha === fecha
    );

    if (alimBaselineRef.current.key !== dayKey) {
      alimBaselineRef.current = {
        key: dayKey,
        hlc: existingAlimentoDia?.actualizadoEn ?? null,
        dirty: false,
      };
    } else if (!alimBaselineRef.current.dirty) {
      alimBaselineRef.current.hlc = existingAlimentoDia?.actualizadoEn ?? null;
    }

    // Alimento y agua (no pisar si el usuario ya está editando en pantalla)
    if (!alimBaselineRef.current.dirty) {
      if (existingAlimentoDia) {
        setAlimProdId(existingAlimentoDia.productoConcentradoId || defaultProdForDay?.id || '');
        setAlimModo(existingAlimentoDia.consumoModo);
        setAlimCantidad(
          existingAlimentoDia.consumoCantidad > 0 ? String(existingAlimentoDia.consumoCantidad) : ''
        );
        setAlimAgua(
          existingAlimentoDia.litrosAgua > 0 ? String(existingAlimentoDia.litrosAgua) : ''
        );
        setAlimObs(existingAlimentoDia.observaciones || '');
      } else {
        setAlimProdId(defaultProdForDay?.id || activeConcentradoProducts[0]?.id || '');
        setAlimModo(lote.presentacionAlimento === 'kilos' ? 'kg' : 'bultos');
        setAlimCantidad('');
        setAlimAgua('');
        setAlimObs('');
      }
    }

    // Aves
    const avesSrc = esProduccion ? existingProd : existingLev;
    setAvesMort(avesSrc && avesSrc.mortalidad > 0 ? String(avesSrc.mortalidad) : '');
    setAvesSel(avesSrc && avesSrc.seleccion > 0 ? String(avesSrc.seleccion) : '');
    setAvesDescarteCant(
      existingProd && existingProd.descarteCantidad > 0 ? String(existingProd.descarteCantidad) : ''
    );
    setAvesDescartePrecio(
      existingProd && existingProd.descartePrecioPromedio > 0
        ? String(existingProd.descartePrecioPromedio)
        : ''
    );
    setAvesDescarteComprador(existingProd ? existingProd.descarteComprador : '');
    setAvesPeso(
      avesSrc && avesSrc.pesoPromedioG !== null && avesSrc.pesoPromedioG !== undefined
        ? String(avesSrc.pesoPromedioG)
        : ''
    );
    setAvesUnif(
      avesSrc && avesSrc.uniformidadPct !== null && avesSrc.uniformidadPct !== undefined
        ? String(avesSrc.uniformidadPct)
        : ''
    );
    setAvesObs(avesSrc ? avesSrc.observaciones : '');

    if (clasifBaselineRef.current.key !== dayKey) {
      clasifBaselineRef.current = {
        key: dayKey,
        hlc: existingClas?.actualizadoEn ?? null,
        dirty: false,
      };
    } else if (!clasifBaselineRef.current.dirty) {
      clasifBaselineRef.current.hlc = existingClas?.actualizadoEn ?? null;
    }

    // Clasificación adicional (no pisar si el usuario ya está editando en pantalla)
    if (!clasifBaselineRef.current.dirty) {
      setClasifDraft(
        clasificacionRecordToPanalesSueltosDraft(existingClas, HUEVOS_POR_PANAL_RECOGIDA)
      );
    }
  }, [
    lote.id,
    lote.presentacionAlimento,
    fecha,
    esProduccion,
    existingAlimentoDia,
    allProduccionRaw,
    allLevanteRaw,
    clasificacionRecords,
    defaultProdForDay?.id,
    activeConcentradoProducts,
  ]);

  const selectedProductoId =
    alimProdId || defaultProdForDay?.id || activeConcentradoProducts[0]?.id || '';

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

  // Clasificación efectiva sumando inline recogidas + tabla clasificacionesHuevo
  const effectiveClasMergedDay = useMemo(() => {
    const merged = mergeClasificacionesConRecogidas(
      clasificacionRecords.filter((c) => !c.eliminadoEn && c.loteId === lote.id && c.fecha === fecha),
      recogidasDia
    );
    return merged[0] ?? null;
  }, [clasificacionRecords, recogidasDia, lote.id, fecha]);

  const inlineClasifSumDia = useMemo(() => {
    let sum = 0;
    for (const r of recogidasDia) {
      if (!r.clasificacion) continue;
      for (const cat of TODAS_CATEGORIAS_HUEVO) {
        sum += Math.max(0, Math.round(r.clasificacion[cat.key] || 0));
      }
    }
    return sum;
  }, [recogidasDia]);

  const clasifDraftEggCounts = useMemo(
    () => clasificacionPanalesSueltosDraftToEggCounts(clasifDraft, HUEVOS_POR_PANAL_RECOGIDA),
    [clasifDraft]
  );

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
      AAAA:
        clasifDraftEggCounts.AAAA +
        recogidasDia.reduce((s, r) => s + (r.clasificacion?.AAAA || 0), 0),
      AAA:
        clasifDraftEggCounts.AAA +
        recogidasDia.reduce((s, r) => s + (r.clasificacion?.AAA || 0), 0),
      AA:
        clasifDraftEggCounts.AA +
        recogidasDia.reduce((s, r) => s + (r.clasificacion?.AA || 0), 0),
      A:
        clasifDraftEggCounts.A +
        recogidasDia.reduce((s, r) => s + (r.clasificacion?.A || 0), 0),
      B:
        clasifDraftEggCounts.B +
        recogidasDia.reduce((s, r) => s + (r.clasificacion?.B || 0), 0),
      C:
        clasifDraftEggCounts.C +
        recogidasDia.reduce((s, r) => s + (r.clasificacion?.C || 0), 0),
      Congolo:
        clasifDraftEggCounts.Congolo +
        recogidasDia.reduce((s, r) => s + (r.clasificacion?.Congolo || 0), 0),
      revolturaGrande:
        clasifDraftEggCounts.revolturaGrande +
        recogidasDia.reduce((s, r) => s + (r.clasificacion?.revolturaGrande || 0), 0),
      revolturaMediana:
        clasifDraftEggCounts.revolturaMediana +
        recogidasDia.reduce((s, r) => s + (r.clasificacion?.revolturaMediana || 0), 0),
      revolturaPequena:
        clasifDraftEggCounts.revolturaPequena +
        recogidasDia.reduce((s, r) => s + (r.clasificacion?.revolturaPequena || 0), 0),
      problemaColor:
        clasifDraftEggCounts.problemaColor +
        recogidasDia.reduce((s, r) => s + (r.clasificacion?.problemaColor || 0), 0),
      problemaCascara:
        clasifDraftEggCounts.problemaCascara +
        recogidasDia.reduce((s, r) => s + (r.clasificacion?.problemaCascara || 0), 0),
      vencido:
        clasifDraftEggCounts.vencido +
        recogidasDia.reduce((s, r) => s + (r.clasificacion?.vencido || 0), 0),
      roto:
        clasifDraftEggCounts.roto +
        recogidasDia.reduce((s, r) => s + (r.clasificacion?.roto || 0), 0),
      observaciones: '',
    };
    return computeClasificacionDia(mock, lote, totalHuevosDia > 0 ? totalHuevosDia : null);
  }, [clasifDraftEggCounts, recogidasDia, lote, fecha, granjaId, dispositivoId, totalHuevosDia]);

  const clasifAvance = useMemo(
    () =>
      computeClasificacionAvance(
        clasifPreview.totalProcesado,
        totalHuevosDia,
        HUEVOS_POR_PANAL_RECOGIDA
      ),
    [clasifPreview.totalProcesado, totalHuevosDia]
  );

  const handleClasifPanalesChange = (key: keyof EggWeightConfig, raw: string) => {
    clasifBaselineRef.current.dirty = true;
    setClasifSavedAt(null);
    if (raw === '') {
      setClasifDraft((prev) => ({
        ...prev,
        [key]: { ...prev[key], panales: '' },
      }));
      return;
    }
    const digits = raw.replace(/[^0-9]/g, '');
    if (digits === '') return;
    setClasifDraft((prev) => ({
      ...prev,
      [key]: { ...prev[key], panales: String(parseNonNegativeIntInput(digits)) },
    }));
  };

  const handleClasifSueltosChange = (key: keyof EggWeightConfig, raw: string) => {
    clasifBaselineRef.current.dirty = true;
    setClasifSavedAt(null);
    if (raw === '') {
      setClasifDraft((prev) => ({
        ...prev,
        [key]: { ...prev[key], sueltos: '' },
      }));
      return;
    }
    const digits = raw.replace(/[^0-9]/g, '');
    if (digits === '') return;
    const typedSueltos = parseNonNegativeIntInput(digits);
    setClasifDraft((prev) => {
      const current = prev[key];
      if (typedSueltos >= HUEVOS_POR_PANAL_RECOGIDA) {
        const norm = normalizeRecogidaPanalesSueltos(
          parseNonNegativeIntInput(current.panales),
          typedSueltos,
          HUEVOS_POR_PANAL_RECOGIDA
        );
        return {
          ...prev,
          [key]: {
            panales: String(norm.panales),
            sueltos: String(norm.sueltos),
          },
        };
      }
      return {
        ...prev,
        [key]: { ...current, sueltos: String(typedSueltos) },
      };
    });
  };

  const handleClasifBlur = (key: keyof EggWeightConfig) => {
    setClasifDraft((prev) => {
      const current = prev[key];
      const norm = normalizeRecogidaPanalesSueltos(
        parseNonNegativeIntInput(current.panales),
        parseNonNegativeIntInput(current.sueltos),
        HUEVOS_POR_PANAL_RECOGIDA
      );
      return {
        ...prev,
        [key]: {
          panales: String(norm.panales),
          sueltos: String(norm.sueltos),
        },
      };
    });
  };

  const recPanalesNum = parseNonNegativeIntInput(recHuevosParts.panales);
  const recSueltosNum = parseNonNegativeIntInput(recHuevosParts.sueltos);
  const recNormalized = normalizeRecogidaPanalesSueltos(
    recPanalesNum,
    recSueltosNum,
    HUEVOS_POR_PANAL_RECOGIDA
  );
  const recTotalHuevos = recNormalized.totalHuevos;

  const handleRecPanalesChange = (raw: string) => {
    setRecError(null);
    if (raw === '') {
      setRecHuevosParts((prev) => ({ ...prev, panales: '' }));
      return;
    }
    const digits = raw.replace(/[^0-9]/g, '');
    if (digits === '') return;
    setRecHuevosParts((prev) => ({
      ...prev,
      panales: String(parseNonNegativeIntInput(digits)),
    }));
  };

  const handleRecSueltosChange = (raw: string) => {
    setRecError(null);
    if (raw === '') {
      setRecHuevosParts((prev) => ({ ...prev, sueltos: '' }));
      return;
    }
    const digits = raw.replace(/[^0-9]/g, '');
    if (digits === '') return;
    const typedSueltos = parseNonNegativeIntInput(digits);
    setRecHuevosParts((prev) => {
      if (typedSueltos >= HUEVOS_POR_PANAL_RECOGIDA) {
        const norm = normalizeRecogidaPanalesSueltos(
          parseNonNegativeIntInput(prev.panales),
          typedSueltos,
          HUEVOS_POR_PANAL_RECOGIDA
        );
        return {
          panales: String(norm.panales),
          sueltos: String(norm.sueltos),
        };
      }
      return {
        ...prev,
        sueltos: String(typedSueltos),
      };
    });
  };

  const handleRecPanalesBlur = () => {
    setRecHuevosParts((prev) => ({
      ...prev,
      panales: String(parseNonNegativeIntInput(prev.panales)),
    }));
  };

  const handleRecSueltosBlur = () => {
    setRecHuevosParts((prev) => {
      const norm = normalizeRecogidaPanalesSueltos(
        parseNonNegativeIntInput(prev.panales),
        parseNonNegativeIntInput(prev.sueltos),
        HUEVOS_POR_PANAL_RECOGIDA
      );
      return {
        panales: String(norm.panales),
        sueltos: String(norm.sueltos),
      };
    });
  };

  // Modal + Nueva recogida / Editar recogida
  const openNewRecogidaModal = () => {
    setEditingRecogida(null);
    setRecLoteId(lote.id);
    setRecHora(currentHHMM());
    setRecHuevosParts({ panales: '0', sueltos: '0' });
    setRecShowClasif(false);
    setRecClasif(emptyClasif());
    setRecError(null);
    setShowRecogidaModal(true);
  };

  const openEditRecogidaModal = (rec: RecogidaHuevo) => {
    setEditingRecogida(rec);
    setRecLoteId(rec.loteId);
    setRecHora(rec.hora);
    const desglose = decomposeRecogidaEnPanalesYSueltos(
      rec.cantidad,
      HUEVOS_POR_PANAL_RECOGIDA
    );
    setRecHuevosParts({
      panales: String(desglose.panales),
      sueltos: String(desglose.sueltos),
    });
    if (rec.clasificacion) {
      setRecShowClasif(true);
      setRecClasif({
        AAAA: String(rec.clasificacion.AAAA ?? 0),
        AAA: String(rec.clasificacion.AAA ?? 0),
        AA: String(rec.clasificacion.AA ?? 0),
        A: String(rec.clasificacion.A ?? 0),
        B: String(rec.clasificacion.B ?? 0),
        C: String(rec.clasificacion.C ?? 0),
        Congolo: String(rec.clasificacion.Congolo ?? 0),
        revolturaGrande: String(rec.clasificacion.revolturaGrande ?? 0),
        revolturaMediana: String(rec.clasificacion.revolturaMediana ?? 0),
        revolturaPequena: String(rec.clasificacion.revolturaPequena ?? 0),
        problemaColor: String(rec.clasificacion.problemaColor ?? 0),
        problemaCascara: String(rec.clasificacion.problemaCascara ?? 0),
        vencido: String(rec.clasificacion.vencido ?? 0),
        roto: String(rec.clasificacion.roto ?? 0),
      });
    } else {
      setRecShowClasif(false);
      setRecClasif(emptyClasif());
    }
    setRecError(null);
    setShowRecogidaModal(true);
  };

  const recModalTotalClasif = useMemo(() => {
    let sum = 0;
    for (const cat of TODAS_CATEGORIAS_HUEVO) {
      sum += Math.max(0, Math.round(Number(recClasif[cat.key] || 0)));
    }
    return sum;
  }, [recClasif]);

  const recModalTargetLote = useMemo(
    () => lotes.find((l) => l.id === recLoteId) ?? lote,
    [lotes, recLoteId, lote]
  );

  const recModalAvesVivas = useMemo(() => {
    if (recLoteId === lote.id) return avesVivasDia;
    const pDays = allProduccionRaw.filter(
      (p) => !p.eliminadoEn && p.loteId === recLoteId && p.fecha <= fecha
    );
    const lDays = allLevanteRaw.filter(
      (l) => !l.eliminadoEn && l.loteId === recLoteId && l.fecha <= fecha
    );
    let aves =
      recModalTargetLote.avesEncasetadasManual && recModalTargetLote.avesEncasetadasManual > 0
        ? recModalTargetLote.avesEncasetadasManual
        : recModalTargetLote.pollitasRecibidas;
    for (const r of lDays) {
      aves = Math.max(0, aves - r.mortalidad - r.seleccion - r.avesVendidasTrasladadas);
    }
    if (recModalTargetLote.avesEncasetadasManual && recModalTargetLote.avesEncasetadasManual > 0) {
      aves = recModalTargetLote.avesEncasetadasManual;
    }
    for (const r of pDays) {
      aves = Math.max(
        0,
        aves - r.mortalidad - r.seleccion - r.avesVendidasTrasladadas - r.descarteCantidad
      );
    }
    return aves;
  }, [recLoteId, lote.id, avesVivasDia, allProduccionRaw, allLevanteRaw, fecha, recModalTargetLote]);

  const handleSubmitRecogida = async (e: React.FormEvent) => {
    e.preventDefault();
    setRecError(null);
    if (fecha > hoy) {
      setRecError('No puedes registrar recogidas en una fecha futura.');
      return;
    }
    const cant = recTotalHuevos;
    if (cant <= 0) {
      setRecError('Ingresa una cantidad de huevos mayor a cero.');
      return;
    }
    if (recShowClasif && recModalTotalClasif > cant) {
      setRecError(
        `La clasificación (${formatInteger(recModalTotalClasif)}) supera la cantidad recogida (${formatInteger(cant)}).`
      );
      return;
    }

    const prevSumSameLote = recogidasHuevo
      .filter(
        (r) =>
          !r.eliminadoEn &&
          r.loteId === recLoteId &&
          r.fecha === fecha &&
          r.id !== editingRecogida?.id
      )
      .reduce((sum, r) => sum + Math.max(0, Math.round(r.cantidad || 0)), 0);

    const val = validateRecogidaVsAvesVivas({
      cantidadNueva: cant,
      totalDiaConNueva: prevSumSameLote + cant,
      avesVivas: recModalAvesVivas,
    });

    const clasObj: Partial<EggWeightConfig> | undefined =
      recShowClasif && recModalTotalClasif > 0
        ? {
            AAAA: Math.round(Number(recClasif.AAAA || 0)),
            AAA: Math.round(Number(recClasif.AAA || 0)),
            AA: Math.round(Number(recClasif.AA || 0)),
            A: Math.round(Number(recClasif.A || 0)),
            B: Math.round(Number(recClasif.B || 0)),
            C: Math.round(Number(recClasif.C || 0)),
            Congolo: Math.round(Number(recClasif.Congolo || 0)),
            revolturaGrande: Math.round(Number(recClasif.revolturaGrande || 0)),
            revolturaMediana: Math.round(Number(recClasif.revolturaMediana || 0)),
            revolturaPequena: Math.round(Number(recClasif.revolturaPequena || 0)),
            problemaColor: Math.round(Number(recClasif.problemaColor || 0)),
            problemaCascara: Math.round(Number(recClasif.problemaCascara || 0)),
            vencido: Math.round(Number(recClasif.vencido || 0)),
            roto: Math.round(Number(recClasif.roto || 0)),
          }
        : undefined;

    const nowISO = new Date().toISOString();
    const rec: RecogidaHuevo = {
      id: editingRecogida ? editingRecogida.id : generateUUID(),
      granjaId,
      dispositivoId,
      creadoEn: editingRecogida ? editingRecogida.creadoEn : nowISO,
      actualizadoEn: nextHlc(dispositivoId),
      eliminadoEn: null,
      autor: editingRecogida
        ? editingRecogida.autor
        : `${activeUser.nombre} (${activeUser.rol})`,
      loteId: recLoteId,
      fecha,
      hora: recHora || currentHHMM(),
      cantidad: cant,
      clasificacion: clasObj,
      porVerificar: val.supera100Dia,
      verificadoConfirmado: val.supera100Dia ? false : editingRecogida?.verificadoConfirmado,
      verificadoNota: val.supera100Dia ? '' : editingRecogida?.verificadoNota ?? '',
      esMigrada: editingRecogida?.esMigrada,
    };

    setSavingRecogida(true);
    try {
      const res = await onSaveRecogida(rec);
      if (recLoteId !== lote.id) {
        await onSelectLote(recLoteId);
      }
      setShowRecogidaModal(false);
      setRecAlertBanner({
        red: res.alertaRojaMsg,
        yellow: res.alertaAmarillaMsg,
      });
    } finally {
      setSavingRecogida(false);
    }
  };

  // Guardar clasificación adicional (sin clasificar del día)
  const handleSaveClasificacionDia = async (e: React.FormEvent) => {
    e.preventDefault();
    if (clasifAvance.excedido) return;
    setClasifSavedAt(null);
    setSavingClasif(true);
    try {
      const existingClas = clasificacionRecords.find(
        (c) => !c.eliminadoEn && c.loteId === lote.id && c.fecha === fecha
      );
      const nowISO = new Date().toISOString();
      const clasRec: ClasificacionHuevoDiaria = {
        id: existingClas ? existingClas.id : generateUUID(),
        granjaId,
        dispositivoId,
        creadoEn: existingClas ? existingClas.creadoEn : nowISO,
        actualizadoEn: nextHlc(dispositivoId),
        eliminadoEn: null,
        autor: `${activeUser.nombre} (${activeUser.rol})`,
        loteId: lote.id,
        fecha,
        AAAA: clasifDraftEggCounts.AAAA,
        AAA: clasifDraftEggCounts.AAA,
        AA: clasifDraftEggCounts.AA,
        A: clasifDraftEggCounts.A,
        B: clasifDraftEggCounts.B,
        C: clasifDraftEggCounts.C,
        Congolo: clasifDraftEggCounts.Congolo,
        revolturaGrande: clasifDraftEggCounts.revolturaGrande,
        revolturaMediana: clasifDraftEggCounts.revolturaMediana,
        revolturaPequena: clasifDraftEggCounts.revolturaPequena,
        problemaColor: clasifDraftEggCounts.problemaColor,
        problemaCascara: clasifDraftEggCounts.problemaCascara,
        vencido: clasifDraftEggCounts.vencido,
        roto: clasifDraftEggCounts.roto,
        observaciones: '',
      };
      const saved = await onSaveClasificacion(clasRec, false, clasifBaselineRef.current.hlc);
      if (saved !== false) {
        clasifBaselineRef.current.dirty = false;
        clasifBaselineRef.current.hlc = clasRec.actualizadoEn;
        setClasifSavedAt(currentHHMM());
      }
    } finally {
      setSavingClasif(false);
    }
  };

  // Guardar alimento y agua del día (único por lote y día)
  const handleSubmitAlimento = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setAlimError(null);
    setAlimSavedAt(null);
    setBlockedConcentradoProdId(null);

    if (fecha > hoy) {
      setAlimError('No puedes registrar alimento en una fecha futura.');
      return;
    }
    if (fecha < lote.fechaNacimiento) {
      setAlimError(`Esta fecha es anterior al nacimiento del lote (${formatDateCO(lote.fechaNacimiento)}).`);
      return;
    }
    const cant = Number(alimCantidad || 0);
    const agua = Number(alimAgua || 0);
    if (cant < 0 || agua < 0) {
      setAlimError('Los valores de alimento y agua no pueden ser negativos.');
      return;
    }
    if (cant === 0 && agua === 0) {
      setAlimError('Ingresa el alimento suministrado o el agua bebida.');
      return;
    }

    const consumoKgCheck = alimModo === 'kg' ? cant : cant * kgPorBulto;
    if (consumoKgCheck > 0) {
      const legacySameDay = esProduccion
        ? allProduccionRaw.find((p) => !p.eliminadoEn && p.loteId === lote.id && p.fecha === fecha)
        : allLevanteRaw.find((l) => !l.eliminadoEn && l.loteId === lote.id && l.fecha === fecha);
      const valStock = validateSalidaConcentrado({
        productoId: selectedProducto?.id,
        fecha,
        nuevoConsumoKg: consumoKgCheck,
        editingConsumoRecordId: !existingAlimentoDia ? legacySameDay?.id : undefined,
        editingAlimentoDiaId: existingAlimentoDia?.id,
        productos: productosConcentrado,
        movimientosConcentrado,
        registrosLevante: allLevanteRaw,
        registrosProduccion: allProduccionRaw,
        registrosAlimentoDia,
        lotes,
      });
      if (!valStock.ok) {
        setBlockedConcentradoProdId(selectedProducto?.id ?? null);
        const dispBultos = selectedProductoEstado
          ? `${formatNumber(selectedProductoEstado.saldoBultos, 1)} bultos`
          : '0 bultos';
        setAlimError(
          valStock.message ??
            `No hay suficiente concentrado en bodega (disponible: ${dispBultos}). Registra primero la entrada de concentrado.`
        );
        return;
      }
    }

    setSavingAlim(true);
    try {
      const nowISO = new Date().toISOString();
      const rec: RegistroAlimentoDia = {
        id: existingAlimentoDia ? existingAlimentoDia.id : `${lote.id}_${fecha}`,
        granjaId,
        dispositivoId,
        creadoEn: existingAlimentoDia ? existingAlimentoDia.creadoEn : nowISO,
        actualizadoEn: nextHlc(dispositivoId),
        eliminadoEn: null,
        autor: `${activeUser.nombre} (${activeUser.rol})`,
        loteId: lote.id,
        fecha,
        hora: existingAlimentoDia?.hora ?? currentHHMM(),
        etapa: esProduccion ? 'produccion' : 'levante',
        productoConcentradoId: selectedProducto?.id,
        consumoModo: alimModo,
        consumoCantidad: cant,
        litrosAgua: agua,
        observaciones: alimObs.trim(),
      };

      const saved = await onSaveAlimentoDia(rec, alimBaselineRef.current.hlc);
      if (saved !== false) {
        alimBaselineRef.current.dirty = false;
        alimBaselineRef.current.hlc = rec.actualizadoEn;
        setAlimSavedAt(currentHHMM());
      }
    } finally {
      setSavingAlim(false);
    }
  };

  // Guardar aves (mortalidad, selección, descarte, peso)
  const handleSubmitAves = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setAvesError(null);
    setAvesSavedAt(null);

    if (fecha > hoy) {
      setAvesError('No puedes registrar una fecha futura.');
      return;
    }
    if (fecha < lote.fechaNacimiento) {
      setAvesError(`Fecha anterior al nacimiento (${formatDateCO(lote.fechaNacimiento)}).`);
      return;
    }
      const existingProd = esProduccion
        ? allProduccionRaw.find((p) => !p.eliminadoEn && p.loteId === lote.id && p.fecha === fecha)
        : undefined;
      const mort = Math.round(Number(avesMort || 0));
      const sel = Math.round(Number(avesSel || 0));
      const descCant = isAdmin
        ? Math.round(Number(avesDescarteCant || 0))
        : existingProd?.descarteCantidad ?? 0;
      if (mort < 0 || sel < 0 || descCant < 0) {
        setAvesError('Los números de aves no pueden ser negativos.');
        return;
      }
      const bajas = mort + sel + (esProduccion ? descCant : 0);
      if (bajas > saldoPrevioAves) {
        setAvesError(
          `Las aves muertas y seleccionadas (${bajas}) superan las aves vivas disponibles (${formatInteger(
            saldoPrevioAves
          )}).`
        );
        return;
      }

      setSavingAves(true);
      try {
        const nowISO = new Date().toISOString();
        const hlc = nextHlc(dispositivoId);
        const autor = `${activeUser.nombre} (${activeUser.rol})`;
        const peso = avesPeso === '' ? null : Number(avesPeso);
        const unif = avesUnif === '' ? null : Number(avesUnif);

        if (esProduccion) {
          const rec: RegistroDiarioProduccion = {
            id: existingProd ? existingProd.id : generateUUID(),
            granjaId,
            dispositivoId,
            creadoEn: existingProd ? existingProd.creadoEn : nowISO,
            actualizadoEn: hlc,
            eliminadoEn: null,
            autor,
            loteId: lote.id,
            fecha,
            mortalidad: mort,
            seleccion: sel,
            avesVendidasTrasladadas: existingProd?.avesVendidasTrasladadas ?? 0,
            litrosAgua: existingProd?.litrosAgua ?? 0,
            documentoEntradaAlimento: existingProd?.documentoEntradaAlimento ?? '',
            valorPorBulto: existingProd?.valorPorBulto ?? 0,
            bultosEntran: existingProd?.bultosEntran ?? 0,
            productoConcentradoId: existingProd?.productoConcentradoId,
            consumoModo: existingProd?.consumoModo ?? 'bultos',
            consumoCantidad: existingProd?.consumoCantidad ?? 0,
            bultosTrasladados: existingProd?.bultosTrasladados ?? 0,
            huevosProducidos: existingProd?.huevosProducidos ?? 0,
            descarteCantidad: descCant,
            descartePrecioPromedio: isAdmin
              ? Math.round(Number(avesDescartePrecio || 0))
              : existingProd?.descartePrecioPromedio ?? 0,
            descarteComprador: isAdmin
              ? avesDescarteComprador.trim()
              : existingProd?.descarteComprador ?? '',
            pesoPromedioG: peso,
            uniformidadPct: unif,
            observaciones: avesObs.trim(),
          };
          await onSaveProduccion(rec, false);
      } else {
        const existingLev = allLevanteRaw.find(
          (l) => !l.eliminadoEn && l.loteId === lote.id && l.fecha === fecha
        );
        const rec: RegistroDiarioLevante = {
          id: existingLev ? existingLev.id : generateUUID(),
          granjaId,
          dispositivoId,
          creadoEn: existingLev ? existingLev.creadoEn : nowISO,
          actualizadoEn: hlc,
          eliminadoEn: null,
          autor,
          loteId: lote.id,
          fecha,
          mortalidad: mort,
          seleccion: sel,
          avesVendidasTrasladadas: existingLev?.avesVendidasTrasladadas ?? 0,
          litrosAgua: existingLev?.litrosAgua ?? 0,
          documentoEntradaAlimento: existingLev?.documentoEntradaAlimento ?? '',
          valorPorBulto: existingLev?.valorPorBulto ?? 0,
          bultosEntran: existingLev?.bultosEntran ?? 0,
          productoConcentradoId: existingLev?.productoConcentradoId,
          consumoModo: existingLev?.consumoModo ?? 'bultos',
          consumoCantidad: existingLev?.consumoCantidad ?? 0,
          bultosTrasladados: existingLev?.bultosTrasladados ?? 0,
          pesoPromedioG: peso,
          uniformidadPct: unif,
          observaciones: avesObs.trim(),
        };
        await onSaveLevante(rec, false);
      }
      setAvesSavedAt(currentHHMM());
    } finally {
      setSavingAves(false);
    }
  };

  const changeDay = (delta: number) => {
    const next = addDaysISO(fecha, delta);
    if (next < lote.fechaNacimiento || next > hoy) return;
    setFecha(next);
  };

  const alimCantNum = Number(alimCantidad || 0);
  const alimKgPreview =
    alimCantidad === '' ? 0 : alimModo === 'kg' ? alimCantNum : alimCantNum * kgPorBulto;
  const alimBultosDisplay =
    existingAlimentoDia && kgPorBulto > 0
      ? existingAlimentoDia.consumoModo === 'bultos'
        ? existingAlimentoDia.consumoCantidad
        : existingAlimentoDia.consumoCantidad / kgPorBulto
      : 0;
  const alimKgDisplay = existingAlimentoDia
    ? existingAlimentoDia.consumoModo === 'kg'
      ? existingAlimentoDia.consumoCantidad
      : existingAlimentoDia.consumoCantidad * kgPorBulto
    : 0;

  const guiaProd = esProduccion
    ? getGuiaProduccionForWeek(semana, guiasCustom, lote.lineaGenetica)
    : null;
  const guiaLev = !esProduccion
    ? getGuiaLevanteForWeek(semana, guiasCustom, lote.lineaGenetica)
    : null;
  const gAveDiaHoy =
    avesVivasDia > 0 && alimKgDisplay > 0 ? (alimKgDisplay * 1000) / avesVivasDia : null;

  const faltaAlimentoHoy = !existingAlimentoDia;
  const bannerDismissKey = `${lote.id}_${fecha}`;
  const showAlimentoBanner =
    faltaAlimentoHoy &&
    activeSubTab !== 'alimento' &&
    !sessionDismissedAlimBanners.has(bannerDismissKey);

  const huevosBodegaPanalesText =
    huevosEnBodegaTotalHuevos % huevosPorPanal === 0
      ? formatInteger(huevosEnBodegaTotalHuevos / huevosPorPanal)
      : formatNumber(huevosEnBodegaTotalHuevos / huevosPorPanal, 1);

  const ventasResumenLinea = useMemo(() => {
    const parts: string[] = [];
    if (ventasDelDia.length > 0) {
      const panales = totalHuevosVendidosDia / Math.max(1, huevosPorPanal);
      const panalesTxt =
        totalHuevosVendidosDia % Math.max(1, huevosPorPanal) === 0
          ? formatInteger(panales)
          : formatNumber(panales, 1);
      parts.push(
        `${ventasDelDia.length} ${ventasDelDia.length === 1 ? 'venta' : 'ventas'} · ${panalesTxt} ${
          panales === 1 ? 'panal' : 'panales'
        }`
      );
    }
    if (otrasDelDia.length > 0) {
      parts.push(
        `${otrasDelDia.length} ${otrasDelDia.length === 1 ? 'otra salida' : 'otras salidas'}`
      );
    }
    return parts.join(' · ');
  }, [ventasDelDia.length, otrasDelDia.length, totalHuevosVendidosDia, huevosPorPanal]);

  const mortalidadDiaTotal = existingAvesDia
    ? (existingAvesDia.mortalidad || 0) + (existingAvesDia.seleccion || 0)
    : null;
  const mortalidadDiaPct =
    mortalidadDiaTotal !== null && saldoPrevioAves > 0
      ? (mortalidadDiaTotal / saldoPrevioAves) * 100
      : null;

  const subTabs: {
    id: RegistrarSubTab;
    label: string;
    done: boolean;
    pending: boolean;
  }[] = [
    {
      id: 'huevos',
      label: 'Huevos',
      done: esProduccion ? recogidasDia.length > 0 : false,
      pending: esProduccion && recogidasDia.length === 0,
    },
    {
      id: 'alimento',
      label: 'Alimento',
      done: Boolean(existingAlimentoDia),
      pending: !existingAlimentoDia,
    },
    {
      id: 'aves',
      label: 'Aves',
      done: Boolean(existingAvesDia),
      pending: !existingAvesDia,
    },
    {
      id: 'resumen',
      label: 'Resumen',
      done: false,
      pending: false,
    },
  ];

  const concentradoBajo =
    concentradoEstadoHoy.alertaFarmPocosDias ||
    concentradoEstadoHoy.totalSaldoBultos <= 0 ||
    concentradoEstadoHoy.alertaStockMinimoCount > 0;
  const concentradoCritico =
    concentradoEstadoHoy.alertaFarmPocosDias || concentradoEstadoHoy.totalSaldoBultos <= 0;

  return (
    <div>
      {/* Barra de 4 pestañas fija justo debajo de la fila 1 del encabezado (56 px) */}
      <div className="sticky top-[56px] z-20 -mx-3 border-b border-[#E8D9B8] bg-[#FFFDF7] px-1.5 py-2 dark:border-[#4A3625] dark:bg-[#261B12] sm:-mx-6 sm:px-6">
        <div role="tablist" aria-label="Secciones de registro" className="mx-auto grid max-w-6xl grid-cols-4 gap-0.5 sm:gap-1.5">
          {subTabs.map((t) => {
            const active = activeSubTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => selectSubTab(t.id)}
                className={`flex h-[44px] min-h-[44px] w-full min-w-0 items-center justify-center gap-0.5 rounded-[12px] px-0.5 text-[14px] font-bold tracking-[-0.015em] whitespace-nowrap transition-colors sm:gap-1 sm:px-2 sm:tracking-normal ${
                  active
                    ? 'bg-[#1F4A2A] text-white dark:bg-[#2B6A3B]'
                    : 'bg-transparent text-[#5E4630] hover:bg-[#FFF8EC] dark:text-[#DFCEB4] dark:hover:bg-[#312317]'
                }`}
              >
                <span>{t.label}</span>
                {t.done && (
                  <Check
                    className={`h-3 w-3 shrink-0 sm:h-3.5 sm:w-3.5 ${
                      active ? 'text-[#A8E6AC]' : 'text-[#2E7D32] dark:text-[#7CD481]'
                    }`}
                    strokeWidth={2.5}
                    aria-label="Registrado"
                  />
                )}
                {!t.done && t.pending && (
                  <span
                    className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#F2A81D] sm:h-2 sm:w-2"
                    aria-label="Pendiente"
                  />
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Contenido desplazable directamente sobre fondo crema #FFF8EC */}
      <div className="space-y-3 pt-3">
        {offlineBanner}

        {/* Selector de lote desplazable dentro del contenido */}
        {lotes.length > 0 && (
          <div className="relative w-full">
            <select
              aria-label="Lote activo"
              value={lote.id}
              onChange={(e) => void onSelectLote(e.target.value)}
              className="min-h-[48px] w-full appearance-none truncate rounded-[14px] border border-[#E8D9B8] bg-[#FFFFFF] py-2 pl-3.5 pr-10 text-sm font-bold text-[#2B1D10] shadow-[0_2px_10px_rgba(43,29,16,0.04)] focus:border-[#1F4A2A] dark:border-[#4A3625] dark:bg-[#261B12] dark:text-[#FFF8EC]"
            >
              {lotes.map((l) => {
                const sem = Math.max(1, getSemanaVida(getDiaVida(l.fechaNacimiento, hoy)));
                return (
                  <option key={l.id} value={l.id}>
                    {l.numeroLote} · Galpón {l.numeroGalpon} · Sem. {sem}
                  </option>
                );
              })}
            </select>
            <ChevronDown
              className="pointer-events-none absolute right-3 top-1/2 h-5 w-5 -translate-y-1/2 text-[#5E4630] dark:text-[#DFCEB4]"
              strokeWidth={2}
              aria-hidden="true"
            />
          </div>
        )}

        {/* Fila de fecha centrada con flechas < > directamente sobre fondo crema */}
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => changeDay(-1)}
            disabled={fecha <= lote.fechaNacimiento}
            className="flex h-11 w-11 min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-full border border-[#E8D9B8] bg-[#FFFFFF] text-[#2B1D10] shadow-[0_2px_8px_rgba(43,29,16,0.04)] transition-colors hover:bg-[#FFFDF7] disabled:opacity-35 dark:border-[#4A3625] dark:bg-[#261B12] dark:text-[#FFF8EC]"
            aria-label="Día anterior"
          >
            <ChevronLeft className="h-5 w-5" strokeWidth={2} />
          </button>

          <div className="relative flex min-w-0 flex-1 items-center justify-center">
            <button
              type="button"
              onClick={() => {
                const el = dateInputRef.current;
                if (!el) return;
                if (typeof el.showPicker === 'function') {
                  try {
                    el.showPicker();
                    return;
                  } catch {
                    // Fallback al foco
                  }
                }
                el.focus();
                el.click();
              }}
              className="inline-flex min-h-[44px] max-w-full items-center gap-2 rounded-[14px] border border-[#E8D9B8] bg-[#FFFFFF] px-4 py-1.5 text-center shadow-[0_2px_8px_rgba(43,29,16,0.04)] transition-colors hover:bg-[#FFFDF7] dark:border-[#4A3625] dark:bg-[#261B12]"
              aria-label={`Cambiar fecha, seleccionada: ${formatFechaAmigable(fecha, hoy)}`}
            >
              <Calendar className="h-4 w-4 shrink-0 text-[#1F4A2A] dark:text-[#7CD481]" strokeWidth={2} />
              <span className="truncate font-display text-base font-extrabold text-[#2B1D10] dark:text-[#FFF8EC]">
                {formatFechaAmigable(fecha, hoy)}
              </span>
            </button>
            <input
              ref={dateInputRef}
              type="date"
              aria-label="Seleccionar fecha exacta"
              min={lote.fechaNacimiento}
              max={hoy}
              value={fecha}
              onChange={(e) => e.target.value && setFecha(e.target.value)}
              className="sr-only"
              tabIndex={-1}
            />
          </div>

          <button
            type="button"
            onClick={() => changeDay(1)}
            disabled={fecha >= hoy}
            className="flex h-11 w-11 min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-full border border-[#E8D9B8] bg-[#FFFFFF] text-[#2B1D10] shadow-[0_2px_8px_rgba(43,29,16,0.04)] transition-colors hover:bg-[#FFFDF7] disabled:opacity-35 dark:border-[#4A3625] dark:bg-[#261B12] dark:text-[#FFF8EC]"
            aria-label="Día siguiente"
          >
            <ChevronRight className="h-5 w-5" strokeWidth={2} />
          </button>
        </div>

        {/* Grilla de 2 columnas de igual ancho para bodegas (sin desplazamiento horizontal desde 320 px) */}
        <div className="grid grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={() =>
              onOpenBodegaConcentrado
                ? onOpenBodegaConcentrado()
                : onOpenNuevaEntradaConcentrado(selectedProducto?.id)
            }
            className={`flex min-h-[56px] w-full flex-col justify-center rounded-[14px] border px-3 py-2 text-left transition-colors ${
              concentradoCritico
                ? 'border-[#B3261E] bg-[#FDECEB] text-[#2B1D10] dark:border-[#F27C74] dark:bg-[#4A1D19] dark:text-[#FFF8EC]'
                : concentradoBajo
                ? 'border-[#E5B85C] bg-[#FFF1D6] text-[#2B1D10] dark:border-[#F5B536] dark:bg-[#3D290D] dark:text-[#FFF8EC]'
                : 'border-[#2E7D32] bg-[#EAF5EB] text-[#2B1D10] dark:border-[#7CD481] dark:bg-[#1B341E] dark:text-[#FFF8EC]'
            }`}
          >
            <span className="flex items-center gap-1.5 text-[12px] font-bold leading-tight">
              {concentradoBajo ? (
                <AlertTriangle
                  className={`h-3.5 w-3.5 shrink-0 ${
                    concentradoCritico
                      ? 'text-[#B3261E] dark:text-[#F27C74]'
                      : 'text-[#8A5300] dark:text-[#FFD27D]'
                  }`}
                  strokeWidth={2}
                />
              ) : (
                <Package className="h-3.5 w-3.5 shrink-0 text-[#1F4A2A] dark:text-[#7CD481]" strokeWidth={2} />
              )}
              <span>{concentradoBajo ? 'Poco concentrado' : 'Concentrado'}</span>
            </span>
            <span className="mt-0.5 break-words text-[18px] font-extrabold leading-tight tabular-nums">
              {formatNumber(concentradoEstadoHoy.totalSaldoBultos, 1)} bultos
            </span>
          </button>

          <button
            type="button"
            onClick={() => onOpenBodegaHuevo?.()}
            className="flex min-h-[56px] w-full flex-col justify-center rounded-[14px] border border-[#E5B85C] bg-[#FFF1D6] px-3 py-2 text-left text-[#2B1D10] transition-colors hover:bg-[#FCE8BC] dark:border-[#F5B536] dark:bg-[#3D290D] dark:text-[#FFF8EC]"
          >
            <span className="flex items-center gap-1.5 text-[12px] font-bold leading-tight">
              <Egg className="h-3.5 w-3.5 shrink-0 text-[#8A5300] dark:text-[#F5B536]" strokeWidth={2} />
              <span>Huevos en bodega</span>
            </span>
            <span className="mt-0.5 break-words text-[18px] font-extrabold leading-tight tabular-nums">
              {huevosBodegaPanalesText} panales
            </span>
          </button>
        </div>

        {/* Recordatorio delgado de 40 px y descartable por sesión si falta alimento */}
        {showAlimentoBanner && (
          <div className="flex min-h-[40px] items-center justify-between gap-2 rounded-[12px] border border-[#E5B85C] bg-[#FFF1D6] px-2.5 py-1 text-[#8A5300] dark:border-[#F5B536]/70 dark:bg-[#3D290D] dark:text-[#FFD27D]">
            <div className="flex min-w-0 flex-1 items-center gap-1.5 text-[14px] font-semibold">
              <span className="h-2 w-2 shrink-0 rounded-full bg-[#F2A81D]" aria-hidden="true" />
              <span className="leading-tight [text-wrap:balance]">
                Falta alimento {fecha === hoy ? 'hoy' : formatDateCO(fecha)}
              </span>
            </div>
            <div className="flex shrink-0 items-center gap-1">
              <button
                type="button"
                onClick={() => selectSubTab('alimento')}
                className="inline-flex min-h-[32px] items-center rounded-[10px] border border-[#1F4A2A] bg-[#FFFFFF] px-2.5 py-1 text-[13px] font-bold text-[#1F4A2A] whitespace-nowrap transition-colors hover:bg-[#EAF5EB] dark:border-[#7CD481] dark:bg-[#261B12] dark:text-[#7CD481]"
              >
                Ir a Alimento
              </button>
              <button
                type="button"
                onClick={() => {
                  sessionDismissedAlimBanners.add(bannerDismissKey);
                  setDismissRevision((n) => n + 1);
                }}
                className="flex h-8 w-8 min-h-[32px] min-w-[32px] items-center justify-center rounded-[10px] text-[#5E4630] hover:bg-[#E8D9B8]/40 dark:text-[#DFCEB4]"
                aria-label="Ocultar aviso"
              >
                <X className="h-4 w-4" strokeWidth={2} />
              </button>
            </div>
          </div>
        )}

      {/* ========================================================================
          PESTAÑA 1: HUEVOS (SIN TARJETA CONTENEDORA ENVOLVENTE)
      ======================================================================== */}
      {activeSubTab === 'huevos' && (
        <div className="space-y-3 pt-1">
          {/* Alertas tras guardar recogida (> 100 % aves vivas) */}
          {(recAlertBanner?.red || diaPorVerificar) && (
            <div className={`${FARM_UI.alertDanger} p-4 text-sm`}>
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="flex items-start gap-2.5">
                  <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" strokeWidth={2} />
                  <div>
                    <p className="font-extrabold">
                      {recAlertBanner?.red ??
                        `Los huevos del día (${formatInteger(
                          totalHuevosDia
                        )}) superan las aves vivas (${formatInteger(avesVivasDia)}). Verifica el conteo`}
                    </p>
                    <p className="mt-1 text-[13px] [text-wrap:balance]">
                      Marcado como &ldquo;Por verificar&rdquo;. Se excluye de los promedios hasta
                      corregir la cantidad o confirmar con una nota.
                    </p>
                  </div>
                </div>
                {diaPorVerificar && (
                  <button
                    type="button"
                    onClick={() => setShowVerificarForm((v) => !v)}
                    className={`${FARM_UI.btnDanger} px-4 text-[13px]`}
                  >
                    Confirmar conteo
                  </button>
                )}
              </div>
              {showVerificarForm && (
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    if (!verificarNota.trim()) return;
                    await onConfirmarPorVerificar(lote.id, fecha, verificarNota.trim());
                    setShowVerificarForm(false);
                    setVerificarNota('');
                    setRecAlertBanner(null);
                  }}
                  className="mt-3 flex flex-wrap gap-2"
                >
                  <input
                    type="text"
                    required
                    value={verificarNota}
                    onChange={(e) => setVerificarNota(e.target.value)}
                    placeholder="Nota de verificación (ej. Doble postura / conteo revisado)"
                    className={`${FARM_UI.input} flex-1`}
                  />
                  <button
                    type="submit"
                    disabled={!verificarNota.trim()}
                    className={`${FARM_UI.btnPrimary} px-4`}
                  >
                    <Check className="h-4 w-4" strokeWidth={2} />
                    Guardar confirmación
                  </button>
                </form>
              )}
            </div>
          )}

          {recAlertBanner?.yellow && (
            <div className={`${FARM_UI.alertWarning} flex items-start gap-2 px-4 py-3 text-[13px] font-bold`}>
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" strokeWidth={2} />
              <span className="[text-wrap:balance]">{recAlertBanner.yellow}</span>
            </div>
          )}

          {esProduccion ? (
            <div className="space-y-3">
              {/* Título de sección directo sobre fondo crema */}
              <div className="flex flex-wrap items-center justify-between gap-2 px-0.5">
                <div>
                  <h2 className="font-display text-lg font-extrabold text-[#2B1D10] dark:text-[#FFF8EC]">
                    Recogidas de huevo
                  </h2>
                  <p className={FARM_UI.helperText}>
                    Día {diaVida} · Sem. {semana} (Producción)
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  {diaPorVerificar && (
                    <span className="rounded-[10px] bg-[#FDECEB] px-2.5 py-1 text-[13px] font-bold text-[#B3261E] dark:bg-[#4A1D19] dark:text-[#FFDAD6]">
                      Por verificar
                    </span>
                  )}
                  <span
                    className={`rounded-[10px] px-2.5 py-1 text-[13px] font-bold ${
                      diaCerrado
                        ? 'bg-[#EAF5EB] text-[#1F4A2A] dark:bg-[#1B341E] dark:text-[#A8E6AC]'
                        : 'bg-[#FFF1D6] text-[#8A5300] dark:bg-[#3D290D] dark:text-[#FFD27D]'
                    }`}
                  >
                    {diaCerrado ? 'Cerrado' : 'En curso'}
                  </span>
                </div>
              </div>

              {/* Botón grande amarillo yema Anotar recogida (56 px) */}
              <button
                type="button"
                onClick={openNewRecogidaModal}
                className={`${FARM_UI.btnYolk} min-h-[56px] w-full`}
              >
                <Egg className="h-6 w-6 shrink-0" strokeWidth={2} />
                <span>Anotar recogida</span>
              </button>

              {/* 2 mosaicos blancos de igual alto y estructura: Huevos hoy + % de postura */}
              <div className="grid grid-cols-2 items-stretch gap-3">
                <div className={`${FARM_UI.card} flex h-full flex-col justify-between p-3.5`}>
                  <p className="text-[14px] font-bold text-[#5E4630] dark:text-[#DFCEB4]">
                    Huevos hoy
                  </p>
                  <p
                    className={`font-display mt-1 font-extrabold leading-tight tabular-nums ${
                      totalHuevosDia > 0
                        ? 'text-[26px] text-[#2B1D10] dark:text-[#FFF8EC] sm:text-[28px]'
                        : 'whitespace-nowrap text-[15px] text-[#5E4630] dark:text-[#DFCEB4] sm:text-[18px]'
                    }`}
                  >
                    {totalHuevosDia > 0 ? formatInteger(totalHuevosDia) : 'Sin datos aún'}
                  </p>
                  <p className="mt-1 text-[13px] font-medium text-[#5E4630] [text-wrap:balance] tabular-nums dark:text-[#DFCEB4]">
                    {totalHuevosDia > 0
                      ? formatPanalesYHuevos(totalHuevosDia, huevosPorPanal, 'panales', false)
                      : 'Sin recogidas aún'}
                  </p>
                </div>

                <div className={`${FARM_UI.card} flex h-full flex-col justify-between p-3.5`}>
                  <p className="text-[14px] font-bold text-[#5E4630] dark:text-[#DFCEB4]">
                    % de postura
                  </p>
                  <p
                    className={`font-display mt-1 font-extrabold leading-tight tabular-nums ${
                      pctProduccionDia !== null
                        ? 'text-[26px] text-[#1F4A2A] dark:text-[#7CD481] sm:text-[28px]'
                        : 'whitespace-nowrap text-[15px] text-[#5E4630] dark:text-[#DFCEB4] sm:text-[18px]'
                    }`}
                  >
                    {pctProduccionDia !== null ? formatPercent(pctProduccionDia, 1) : 'Sin datos aún'}
                  </p>
                  <p className="mt-1 text-[13px] font-medium text-[#5E4630] [text-wrap:balance] tabular-nums dark:text-[#DFCEB4]">
                    {guiaProd
                      ? `Guía ${formatPercent(guiaProd.pctProduccion, 1)}`
                      : 'Sin guía esta semana'}
                  </p>
                </div>
              </div>

              {/* Resumen de recogidas del día en una línea */}
              <div className="space-y-2 pt-1">
                <div className="flex flex-wrap items-center justify-between gap-2 px-0.5">
                  <p className="text-[14px] font-bold text-[#2B1D10] dark:text-[#FFF8EC]">
                    Recogidas del día
                  </p>
                  <p className="text-[13px] font-bold text-[#5E4630] tabular-nums dark:text-[#DFCEB4]">
                    {recogidasDia.length} {recogidasDia.length === 1 ? 'recogida' : 'recogidas'} ·{' '}
                    {formatInteger(totalHuevosDia)} huevos
                  </p>
                </div>
                {recogidasDia.length === 0 ? (
                  <div className={`${FARM_UI.card} px-4 py-5 text-center`}>
                    <p className="text-[13px] font-medium text-[#5E4630] [text-wrap:balance] dark:text-[#DFCEB4]">
                      Aún no hay recogidas el {formatDateCO(fecha)}. Toca &ldquo;Anotar recogida&rdquo;
                      para anotar la primera.
                    </p>
                  </div>
                ) : (
                  <div className={`${FARM_UI.card} divide-y divide-[#E8D9B8] dark:divide-[#4A3625]`}>
                    {recogidasDia.map((r, idx) => {
                      const editable = canUserEditDeleteRecogida(r, activeUser, hoy);
                      const inlineClasTotal = r.clasificacion
                        ? TODAS_CATEGORIAS_HUEVO.reduce(
                            (s, c) => s + Math.max(0, Math.round(r.clasificacion?.[c.key] || 0)),
                            0
                          )
                        : 0;
                      return (
                        <div
                          key={r.id}
                          className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-3"
                        >
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="inline-flex items-center gap-1 text-[14px] font-extrabold text-[#2B1D10] tabular-nums dark:text-[#FFF8EC]">
                                <Clock className="h-4 w-4 text-[#8A5300] dark:text-[#F5B536]" strokeWidth={2} />
                                {r.hora}
                              </span>
                              <span className="font-display text-base font-extrabold text-[#1F4A2A] tabular-nums dark:text-[#7CD481]">
                                {formatInteger(r.cantidad)} huevos
                              </span>
                              <span className="text-[13px] font-medium text-[#5E4630] tabular-nums dark:text-[#DFCEB4]">
                                ({formatPanalesYHuevos(r.cantidad, huevosPorPanal, 'panales', false)})
                              </span>
                              {r.porVerificar && (
                                <span className="rounded-[10px] bg-[#FDECEB] px-2 py-0.5 text-[13px] font-extrabold text-[#B3261E] dark:bg-[#4A1D19] dark:text-[#FFDAD6]">
                                  Por verificar
                                </span>
                              )}
                              {r.esMigrada && (
                                <span className="rounded-[10px] bg-[#FFF1D6] px-2 py-0.5 text-[13px] font-bold text-[#8A5300] dark:bg-[#3D290D] dark:text-[#FFD27D]">
                                  Recogida {idx + 1} (migrada)
                                </span>
                              )}
                            </div>
                            <p className="mt-1 text-[13px] text-[#5E4630] dark:text-[#DFCEB4]">
                              {formatRegistroAutoria(r, historialPorRegistro?.[r.id]) || r.autor} ·{' '}
                              {inlineClasTotal > 0
                                ? `Clasificada (${formatInteger(inlineClasTotal)} huevos)`
                                : 'Sin clasificar'}
                              {r.verificadoNota ? ` · Confirmada: ${r.verificadoNota}` : ''}
                            </p>
                          </div>

                          {editable && (
                            <div className="flex shrink-0 items-center gap-2">
                              <button
                                type="button"
                                onClick={() => openEditRecogidaModal(r)}
                                className="flex h-11 w-11 min-h-[44px] min-w-[44px] items-center justify-center rounded-full border border-[#E8D9B8] bg-[#FFFFFF] text-[#2B1D10] hover:bg-[#FFF8EC] dark:border-[#4A3625] dark:bg-[#261B12] dark:text-[#FFF8EC]"
                                aria-label="Editar recogida"
                              >
                                <Edit3 className="h-4 w-4" strokeWidth={2} />
                              </button>
                              <button
                                type="button"
                                onClick={() => setDeleteRecogidaTarget(r)}
                                className="flex h-11 w-11 min-h-[44px] min-w-[44px] items-center justify-center rounded-full border border-[#B3261E]/40 bg-[#FFFFFF] text-[#B3261E] hover:bg-[#FDECEB] dark:border-[#F27C74]/40 dark:bg-[#261B12] dark:text-[#FFDAD6]"
                                aria-label="Eliminar recogida"
                              >
                                <Trash2 className="h-4 w-4" strokeWidth={2} />
                              </button>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Clasificación posterior de huevos sin clasificar del día */}
              {totalHuevosDia > 0 && (
                <div className={`${FARM_UI.card} p-3.5`}>
                  <button
                    type="button"
                    onClick={() => setShowClasificacion((v) => !v)}
                    className="flex min-h-[48px] w-full items-center justify-between gap-2 text-left text-[15px] font-bold text-[#2B1D10] dark:text-[#FFF8EC]"
                  >
                    <span>
                      Clasificar huevos del día
                      <span className="ml-2 text-[13px] font-semibold text-[#5E4630] dark:text-[#DFCEB4]">
                        · Sin clasificar:{' '}
                        {formatInteger(Math.max(0, clasifPreview.sinClasificar ?? totalHuevosDia))} huevos
                      </span>
                    </span>
                    {showClasificacion ? (
                      <ChevronUp className="h-5 w-5 shrink-0" strokeWidth={2} />
                    ) : (
                      <ChevronDown className="h-5 w-5 shrink-0" strokeWidth={2} />
                    )}
                  </button>

                  {showClasificacion && (
                    <form
                      onSubmit={handleSaveClasificacionDia}
                      className="mt-3 space-y-4 border-t border-[#E8D9B8] pt-3 dark:border-[#4A3625]"
                    >
                      {/* Recuadro amarillo yema con barra de avance */}
                      <div
                        className="rounded-[16px] border-2 border-[#F2A81D] bg-[#FFF1D6] p-3.5 text-[#2B1D10] dark:border-[#F5B536] dark:bg-[#3D290D] dark:text-[#FFF8EC]"
                        aria-live="polite"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <p className="text-[15px] font-extrabold tabular-nums">
                            Clasificados {formatInteger(clasifAvance.totalClasificado)} de{' '}
                            {formatInteger(clasifAvance.totalRecogido)} huevos
                          </p>
                          <span className="text-[13px] font-bold text-[#8A5300] tabular-nums dark:text-[#FFD27D]">
                            {clasifAvance.porcentaje} %
                          </span>
                        </div>

                        <div
                          className="mt-2 h-3 w-full overflow-hidden rounded-full border border-[#E5B85C] bg-[#FFFFFF] dark:border-[#6B4A1B] dark:bg-[#1A120B]"
                          role="progressbar"
                          aria-valuenow={clasifAvance.porcentaje}
                          aria-valuemin={0}
                          aria-valuemax={100}
                        >
                          <div
                            className={`h-full rounded-full ${
                              clasifAvance.excedido
                                ? 'bg-[#B3261E] dark:bg-[#F27C74]'
                                : clasifAvance.todoClasificado
                                ? 'bg-[#2E7D32] dark:bg-[#7CD481]'
                                : 'bg-[#F2A81D] dark:bg-[#F5B536]'
                            }`}
                            style={{ width: `${clasifAvance.porcentaje}%` }}
                          />
                        </div>

                        {clasifAvance.excedido ? (
                          <div className="mt-2.5 flex items-center gap-2 rounded-[12px] border border-[#B3261E]/50 bg-[#FDECEB] px-3 py-2 text-[14px] font-bold text-[#8E1C16] dark:border-[#F27C74]/50 dark:bg-[#4A1D19] dark:text-[#FFDAD6]">
                            <AlertTriangle className="h-4 w-4 shrink-0" strokeWidth={2} />
                            <span>
                              Te pasaste por {formatInteger(clasifAvance.excedenteHuevos)}{' '}
                              {clasifAvance.excedenteHuevos === 1 ? 'huevo' : 'huevos'}
                            </span>
                          </div>
                        ) : clasifAvance.todoClasificado ? (
                          <div className="mt-2.5 flex items-center gap-2 rounded-[12px] border border-[#2E7D32]/50 bg-[#EAF5EB] px-3 py-2 text-[14px] font-bold text-[#1F4A2A] dark:border-[#7CD481]/50 dark:bg-[#1B341E] dark:text-[#A8E6AC]">
                            <CheckCircle2 className="h-4 w-4 shrink-0" strokeWidth={2} />
                            <span>Todo clasificado</span>
                          </div>
                        ) : (
                          <p className="mt-2 text-[14px] font-bold text-[#8A5300] tabular-nums dark:text-[#FFD27D]">
                            Faltan {formatInteger(clasifAvance.faltantesHuevos)}{' '}
                            {clasifAvance.faltantesHuevos === 1 ? 'huevo' : 'huevos'} (
                            {formatInteger(clasifAvance.faltantesPanales)}{' '}
                            {clasifAvance.faltantesPanales === 1 ? 'panal' : 'panales'} y{' '}
                            {formatInteger(clasifAvance.faltantesSueltos)}{' '}
                            {clasifAvance.faltantesSueltos === 1 ? 'suelto' : 'sueltos'})
                          </p>
                        )}
                      </div>

                      {effectiveClasMergedDay && inlineClasifSumDia > 0 && (
                        <p className={FARM_UI.helperText}>
                          Incluye {formatInteger(inlineClasifSumDia)} huevos clasificados dentro de
                          las recogidas. Los campos de abajo suman a ese conteo.
                        </p>
                      )}

                      {[
                        {
                          titulo: 'Clasificado por tamaño',
                          categorias: CATEGORIAS_CLASIFICADO,
                        },
                        {
                          titulo: 'Revoltura y No conforme',
                          categorias: [...CATEGORIAS_REVOLTURA, ...CATEGORIAS_NO_CONFORME],
                        },
                      ].map((grupo) => (
                        <div key={grupo.titulo}>
                          <p className="text-[14px] font-bold text-[#2B1D10] dark:text-[#FFF8EC]">
                            {grupo.titulo}
                          </p>
                          <div className="mt-2 overflow-hidden rounded-[14px] border border-[#E8D9B8] bg-[#FFFDF7] dark:border-[#4A3625] dark:bg-[#1A120B]">
                            <div className="grid grid-cols-[minmax(84px,1fr)_64px_64px_56px] items-center gap-2 border-b border-[#E8D9B8] bg-[#FFF8EC] px-2.5 py-2 text-[12px] font-bold text-[#5E4630] sm:grid-cols-[minmax(130px,1fr)_96px_96px_84px] sm:px-3 dark:border-[#4A3625] dark:bg-[#261B12] dark:text-[#DFCEB4]">
                              <span>Tipo</span>
                              <span className="text-center">Panales</span>
                              <span className="text-center">Sueltos</span>
                              <span className="text-right">Total</span>
                            </div>
                            <div className="divide-y divide-[#E8D9B8] dark:divide-[#4A3625]">
                              {grupo.categorias.map((cat) => {
                                const isRedRow =
                                  cat.key === 'problemaColor' ||
                                  cat.key === 'vencido' ||
                                  cat.key === 'roto';
                                const item = clasifDraft[cat.key];
                                const totalFila = clasifDraftEggCounts[cat.key];
                                return (
                                  <div
                                    key={cat.key}
                                    className={`grid grid-cols-[minmax(84px,1fr)_64px_64px_56px] items-center gap-2 px-2.5 py-2 sm:grid-cols-[minmax(130px,1fr)_96px_96px_84px] sm:px-3 ${
                                      isRedRow ? 'bg-[#FDECEB]/65 dark:bg-[#4A1D19]/35' : ''
                                    }`}
                                  >
                                    <div className="min-w-0">
                                      <QualityEggChip calidad={cat.key} compact />
                                    </div>
                                    <input
                                      type="text"
                                      inputMode="numeric"
                                      pattern="[0-9]*"
                                      aria-label={`${cat.label} panales`}
                                      value={item.panales}
                                      onFocus={(e) => e.currentTarget.select()}
                                      onChange={(e) =>
                                        handleClasifPanalesChange(cat.key, e.target.value)
                                      }
                                      onBlur={() => handleClasifBlur(cat.key)}
                                      className="min-h-[44px] w-full rounded-[12px] border border-[#E8D9B8] bg-[#FFFFFF] px-1.5 text-center text-base font-bold text-[#2B1D10] tabular-nums focus:border-[#1F4A2A] dark:border-[#4A3625] dark:bg-[#261B12] dark:text-[#FFF8EC] dark:focus:border-[#F2A81D]"
                                    />
                                    <input
                                      type="text"
                                      inputMode="numeric"
                                      pattern="[0-9]*"
                                      aria-label={`${cat.label} sueltos`}
                                      value={item.sueltos}
                                      onFocus={(e) => e.currentTarget.select()}
                                      onChange={(e) =>
                                        handleClasifSueltosChange(cat.key, e.target.value)
                                      }
                                      onBlur={() => handleClasifBlur(cat.key)}
                                      className="min-h-[44px] w-full rounded-[12px] border border-[#E8D9B8] bg-[#FFFFFF] px-1.5 text-center text-base font-bold text-[#2B1D10] tabular-nums focus:border-[#1F4A2A] dark:border-[#4A3625] dark:bg-[#261B12] dark:text-[#FFF8EC] dark:focus:border-[#F2A81D]"
                                    />
                                    <span className="text-right text-[14px] font-normal text-[#2B1D10] tabular-nums dark:text-[#FFF8EC]">
                                      {formatInteger(totalFila)}
                                    </span>
                                  </div>
                                );
                              })}
                            </div>
                          </div>
                        </div>
                      ))}

                      <button
                        type="submit"
                        disabled={savingClasif || clasifAvance.excedido}
                        className={`${FARM_UI.btnPrimary} min-h-[56px] w-full`}
                      >
                        {savingClasif ? (
                          <>
                            <Loader2 className="h-5 w-5 animate-spin" strokeWidth={2} />
                            Guardando...
                          </>
                        ) : clasifSavedAt ? (
                          <>
                            <Check className="h-5 w-5" strokeWidth={2} />
                            Guardado ✓ {clasifSavedAt}
                          </>
                        ) : (
                          <>
                            <Check className="h-5 w-5" strokeWidth={2} />
                            Guardar clasificación del día
                          </>
                        )}
                      </button>
                    </form>
                  )}
                </div>
              )}

              {/* Cierre de recogidas del día (mantiene estado desactivado y texto balanceado) */}
              <div className="pt-1">
                {diaCerrado ? (
                  <div className={`${FARM_UI.alertSuccess} flex items-center gap-2 p-3.5 text-[14px] font-bold`}>
                    <CheckCircle2 className="h-5 w-5 shrink-0" strokeWidth={2} />
                    <span className="[text-wrap:balance]">
                      {cierreManualDia
                        ? `Recogidas cerradas a las ${cierreManualDia.cerradoHora} · ${cierreManualDia.cerradoPor}`
                        : `Recogidas cerradas automáticamente (${alertasConfig.horaCierreRecogidas})`}
                    </span>
                  </div>
                ) : (
                  <div className="space-y-1.5">
                    <button
                      type="button"
                      disabled={recogidasDia.length === 0}
                      onClick={() => void onCerrarRecogidasDia(lote.id, fecha)}
                      className={`${FARM_UI.btnPrimary} min-h-[56px] w-full`}
                    >
                      <Lock className="h-5 w-5" strokeWidth={2} />
                      Terminar recogidas del día
                    </button>
                    {recogidasDia.length === 0 && (
                      <p className="text-center text-[13px] font-medium text-[#5E4630] [text-wrap:balance] dark:text-[#DFCEB4]">
                        Registra al menos una recogida para terminar el día
                      </p>
                    )}
                  </div>
                )}
              </div>
              {/* Salidas de huevo (debajo de Recogidas de huevo, solo Admin) */}
              {isAdmin && (
                <div className="space-y-3 pt-3">
                  <div className="px-0.5">
                    <h2 className="font-display text-lg font-extrabold text-[#2B1D10] dark:text-[#FFF8EC]">
                      Salidas de huevo
                    </h2>
                    <p className={FARM_UI.helperText}>
                      Ventas y salidas sin cobro de la bodega de granja
                    </p>
                  </div>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <button
                      type="button"
                      onClick={onOpenNuevaVenta}
                      className={`${FARM_UI.btnMoney} min-h-[52px] w-full`}
                    >
                      <Banknote className="h-6 w-6 shrink-0" strokeWidth={2} />
                      <span>Vender huevos</span>
                    </button>

                    <button
                      type="button"
                      onClick={onOpenOtraSalida}
                      className={`${FARM_UI.btnMoneyOutline} min-h-[52px] w-full`}
                    >
                      <ArrowUpRight className="h-6 w-6 shrink-0" strokeWidth={2} />
                      <span>Salida sin venta</span>
                    </button>
                  </div>

                  {ventasResumenLinea && (
                    <button
                      type="button"
                      onClick={() => setShowVentasDiaModal(true)}
                      className={`${FARM_UI.card} flex min-h-[48px] w-full items-center justify-between gap-2 px-3.5 py-2 text-left text-[13px] font-bold text-[#2B1D10] transition-colors hover:bg-[#FFFDF7] dark:text-[#FFF8EC]`}
                    >
                      <span className="flex items-center gap-2">
                        <Banknote className="h-5 w-5 shrink-0 text-[#1E5A78] dark:text-[#7CC2E4]" strokeWidth={2} />
                        <span>{ventasResumenLinea}</span>
                      </span>
                      <span className="flex shrink-0 items-center gap-1 text-[#1E5A78] dark:text-[#7CC2E4]">
                        Ver detalle
                        <ChevronRight className="h-4 w-4" strokeWidth={2} />
                      </span>
                    </button>
                  )}
                </div>
              )}
            </div>
          ) : (
            <div className="space-y-3">
              <section className={`${FARM_UI.card} p-5`}>
                <h2 className="font-display text-lg font-extrabold text-[#2B1D10] dark:text-[#FFF8EC]">
                  Lote en etapa de Levante (Semana {semana})
                </h2>
                <p className="mt-1.5 text-[14px] text-[#5E4630] [text-wrap:balance] dark:text-[#DFCEB4]">
                  Las recogidas de huevo se habilitan automáticamente desde la semana 19. Mientras
                  tanto, usa las pestañas <strong>Alimento</strong> y <strong>Aves</strong> para el
                  control diario del galpón.
                </p>
              </section>

              {/* Salidas de huevo de bodega también accesibles sin salir de Huevos (solo Admin) */}
              {isAdmin && (
                <div className="space-y-3 pt-2">
                  <div className="px-0.5">
                    <h2 className="font-display text-lg font-extrabold text-[#2B1D10] dark:text-[#FFF8EC]">
                      Salidas de huevo
                    </h2>
                    <p className={FARM_UI.helperText}>
                      Ventas y salidas sin cobro de la bodega de granja
                    </p>
                  </div>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <button
                      type="button"
                      onClick={onOpenNuevaVenta}
                      className={`${FARM_UI.btnMoney} min-h-[52px] w-full`}
                    >
                      <Banknote className="h-6 w-6 shrink-0" strokeWidth={2} />
                      <span>Vender huevos</span>
                    </button>

                    <button
                      type="button"
                      onClick={onOpenOtraSalida}
                      className={`${FARM_UI.btnMoneyOutline} min-h-[52px] w-full`}
                    >
                      <ArrowUpRight className="h-6 w-6 shrink-0" strokeWidth={2} />
                      <span>Salida sin venta</span>
                    </button>
                  </div>

                  {ventasResumenLinea && (
                    <button
                      type="button"
                      onClick={() => setShowVentasDiaModal(true)}
                      className={`${FARM_UI.card} flex min-h-[48px] w-full items-center justify-between gap-2 px-3.5 py-2 text-left text-[13px] font-bold text-[#2B1D10] transition-colors hover:bg-[#FFFDF7] dark:text-[#FFF8EC]`}
                    >
                      <span className="flex items-center gap-2">
                        <Banknote className="h-5 w-5 shrink-0 text-[#1E5A78] dark:text-[#7CC2E4]" strokeWidth={2} />
                        <span>{ventasResumenLinea}</span>
                      </span>
                      <span className="flex shrink-0 items-center gap-1 text-[#1E5A78] dark:text-[#7CC2E4]">
                        Ver detalle
                        <ChevronRight className="h-4 w-4" strokeWidth={2} />
                      </span>
                    </button>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* ========================================================================
          PESTAÑA 2: ALIMENTO Y AGUA DEL DÍA (SIN TARJETA ENVOLVENTE)
      ======================================================================== */}
      {activeSubTab === 'alimento' && (
        <form onSubmit={handleSubmitAlimento} className="space-y-3 pb-28 pt-1">
          <div className="flex flex-wrap items-center justify-between gap-2 px-0.5">
            <div>
              <h2 className="font-display text-lg font-extrabold text-[#2B1D10] dark:text-[#FFF8EC]">
                Alimento y agua del día
              </h2>
              <p className={FARM_UI.helperText}>
                Un solo registro diario por lote; editar ajusta el saldo sin duplicar.
              </p>
            </div>

            {isAdmin && existingAlimentoDia && onDeleteAlimentoDia && (
              <button
                type="button"
                onClick={() => setDeleteAlimConfirm(true)}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-[14px] border border-[#B3261E]/40 bg-[#FFFFFF] px-3.5 text-[13px] font-bold text-[#B3261E] hover:bg-[#FDECEB] dark:border-[#F27C74]/40 dark:bg-[#261B12] dark:text-[#FFDAD6] dark:hover:bg-[#4A1D19]"
                aria-label="Eliminar registro de alimento y agua"
              >
                <Trash2 className="h-4 w-4" strokeWidth={2} />
                Borrar
              </button>
            )}
          </div>

          {existingAlimentoDia && (
            <div className={`${FARM_UI.alertSuccess} flex items-start gap-2.5 p-3.5 text-[13px] font-bold`}>
              <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0" strokeWidth={2} />
              <div>
                <p>
                  Registrado hoy: {formatNumber(alimBultosDisplay, 2)} bultos (
                  {formatNumber(alimKgDisplay, 1)} kg) · Agua:{' '}
                  {formatNumber(existingAlimentoDia.litrosAgua, 0)} L
                </p>
                <p className="mt-0.5 font-medium [text-wrap:balance]">
                  {formatRegistroAutoria(
                    existingAlimentoDia,
                    historialPorRegistro?.[existingAlimentoDia.id]
                  ) ||
                    `Guardado a las ${existingAlimentoDia.hora} por ${existingAlimentoDia.autor}`}
                  . Puedes ajustar los valores abajo y volver a guardar.
                </p>
              </div>
            </div>
          )}

          <div className={`${FARM_UI.card} space-y-4 p-4`}>
            {/* Toggle segmentado Bultos / Kilos (48 px) */}
            <div>
              <span className="block text-[16px] font-semibold text-[#2B1D10] dark:text-[#FFF8EC]">
                Unidad de registro
              </span>
              <div
                role="radiogroup"
                aria-label="Unidad de alimento"
                className="mt-2 grid grid-cols-2 rounded-[16px] border border-[#E8D9B8] bg-[#FFFFFF] p-1 dark:border-[#4A3625] dark:bg-[#1A120B]"
              >
                <button
                  type="button"
                  role="radio"
                  aria-checked={alimModo === 'bultos'}
                  onClick={() => {
                    alimBaselineRef.current.dirty = true;
                    setAlimModo('bultos');
                  }}
                  className={`min-h-[48px] rounded-[12px] text-[15px] font-bold transition-colors ${
                    alimModo === 'bultos'
                      ? 'bg-[#1F4A2A] text-white dark:bg-[#2B6A3B]'
                      : 'text-[#5E4630] dark:text-[#DFCEB4]'
                  }`}
                >
                  Bultos
                </button>
                <button
                  type="button"
                  role="radio"
                  aria-checked={alimModo === 'kg'}
                  onClick={() => {
                    alimBaselineRef.current.dirty = true;
                    setAlimModo('kg');
                  }}
                  className={`min-h-[48px] rounded-[12px] text-[15px] font-bold transition-colors ${
                    alimModo === 'kg'
                      ? 'bg-[#1F4A2A] text-white dark:bg-[#2B6A3B]'
                      : 'text-[#5E4630] dark:text-[#DFCEB4]'
                  }`}
                >
                  Kilos
                </button>
              </div>
            </div>

            {/* Selector completo de producto sin recorte */}
            <div>
              <span className="block text-[16px] font-semibold text-[#2B1D10] dark:text-[#FFF8EC]">
                Producto de concentrado
              </span>
              {activeConcentradoProducts.length > 0 && selectedProducto ? (
                <button
                  type="button"
                  onClick={() => setShowProductoPicker(true)}
                  className="mt-2 flex min-h-[60px] w-full items-center justify-between gap-3 rounded-[16px] border border-[#D4C098] bg-[#FFFFFF] px-4 py-3 text-left transition-colors hover:bg-[#FFFDF7] dark:border-[#5C4531] dark:bg-[#1A120B] dark:hover:bg-[#312317]"
                >
                  <div className="min-w-0 flex-1">
                    <p className="text-[16px] font-bold leading-snug text-[#2B1D10] dark:text-[#FFF8EC]">
                      {selectedProducto.nombre}
                    </p>
                    <p className="mt-0.5 text-[13px] font-medium text-[#5E4630] dark:text-[#DFCEB4]">
                      {FASE_CONCENTRADO_LABELS[selectedProducto.fase]} ·{' '}
                      {selectedProducto.kgPorBulto} kg/bulto
                    </p>
                  </div>
                  <ChevronDown className="h-5 w-5 shrink-0 text-[#5E4630] dark:text-[#DFCEB4]" strokeWidth={2} />
                </button>
              ) : (
                <div className={`${FARM_UI.alertDanger} mt-2 flex flex-wrap items-center justify-between gap-2 p-3.5 text-[13px]`}>
                  <span className="font-bold">No hay productos en la Bodega de concentrado.</span>
                  <button
                    type="button"
                    onClick={() => onOpenNuevaEntradaConcentrado(null)}
                    className={`${FARM_UI.btnGreenOutline} min-h-[52px]`}
                  >
                    <PackagePlus className="h-6 w-6 shrink-0" strokeWidth={2} />
                    <span>Recibir concentrado</span>
                  </button>
                </div>
              )}

              {/* Saldo en bodega en texto claro o alerta roja si agotado */}
              {selectedProductoEstado && (
                <p
                  className={`mt-2 text-[14px] font-bold tabular-nums ${
                    selectedProductoEstado.saldoBultos <= 0
                      ? 'text-[#B3261E] dark:text-[#F27C74]'
                      : 'text-[#1F4A2A] dark:text-[#7CD481]'
                  }`}
                >
                  En bodega: {formatNumber(selectedProductoEstado.saldoBultos, 1)} bultos (
                  {formatInteger(selectedProductoEstado.saldoKg)} kg)
                </p>
              )}
            </div>

            {/* Consumo */}
            <StepperNumberInput
              label={`Consumo (${alimModo === 'bultos' ? 'bultos' : 'kilos'})`}
              value={alimCantidad}
              onChange={(v) => {
                alimBaselineRef.current.dirty = true;
                setAlimCantidad(v);
                setAlimError(null);
                setBlockedConcentradoProdId(null);
              }}
              step={alimModo === 'bultos' ? 0.5 : 5}
              allowDecimal
              helperText={`Equivalente: ${formatNumber(alimKgPreview, 1)} kg (${kgPorBulto} kg/bulto)`}
              errorText={alimError}
            />

            {alimError && blockedConcentradoProdId && (
              <button
                type="button"
                onClick={() => onOpenNuevaEntradaConcentrado(blockedConcentradoProdId)}
                className={`${FARM_UI.btnGreenOutline} min-h-[52px] w-full`}
              >
                <PackagePlus className="h-6 w-6 shrink-0" strokeWidth={2} />
                <span>Recibir concentrado</span>
              </button>
            )}

            {/* Agua bebida */}
            <StepperNumberInput
              label="Agua bebida (litros)"
              value={alimAgua}
              onChange={(v) => {
                alimBaselineRef.current.dirty = true;
                setAlimAgua(v);
                setAlimError(null);
              }}
              step={10}
              allowDecimal
              helperText="Total de litros consumidos hoy por el galpón"
            />

            {/* Novedades */}
            <div>
              <label
                htmlFor="alim-obs"
                className="block text-[16px] font-semibold text-[#2B1D10] dark:text-[#FFF8EC]"
              >
                Novedades (opcional)
              </label>
              <input
                id="alim-obs"
                type="text"
                value={alimObs}
                onChange={(e) => {
                  alimBaselineRef.current.dirty = true;
                  setAlimObs(e.target.value);
                }}
                placeholder="Ej. Cambio de bache o revisión de bebederos"
                className={`${FARM_UI.input} mt-1.5`}
              />
            </div>
          </div>

          {/* Sección Bodega de concentrado (solo en pestaña Alimento) */}
          <div className="space-y-3 pt-2">
            <div className="px-0.5">
              <h2 className="font-display text-lg font-extrabold text-[#2B1D10] dark:text-[#FFF8EC]">
                Bodega de concentrado
              </h2>
              <p className={FARM_UI.helperText}>
                Registra los bultos de concentrado que llegan a la finca
              </p>
            </div>
            <button
              type="button"
              onClick={() => onOpenNuevaEntradaConcentrado(selectedProducto?.id)}
              className={`${FARM_UI.btnGreenOutline} min-h-[52px] w-full`}
            >
              <PackagePlus className="h-6 w-6 shrink-0" strokeWidth={2} />
              <span>Recibir concentrado</span>
            </button>
          </div>

          {/* Botón Guardar fijo encima de la barra inferior */}
          <div className="fixed inset-x-0 bottom-[calc(64px+env(safe-area-inset-bottom,0px))] z-20 border-t border-[#E8D9B8] bg-[#FFFDF7] px-3 py-2.5 dark:border-[#4A3625] dark:bg-[#261B12] lg:sticky lg:bottom-4 lg:rounded-[16px] lg:border lg:bg-[#FFFFFF] lg:px-4 lg:shadow-lg dark:lg:bg-[#261B12]">
            <div className="mx-auto max-w-6xl">
              <button
                type="submit"
                disabled={savingAlim}
                className={`${FARM_UI.btnPrimary} min-h-[56px] w-full text-base`}
              >
                {savingAlim ? (
                  <>
                    <Loader2 className="h-5 w-5 animate-spin" strokeWidth={2} />
                    Guardando...
                  </>
                ) : alimSavedAt ? (
                  <>
                    <Check className="h-5 w-5" strokeWidth={2} />
                    Guardado ✓ {alimSavedAt}
                  </>
                ) : (
                  <>
                    <Check className="h-5 w-5" strokeWidth={2} />
                    {existingAlimentoDia ? 'Guardar cambios de alimento' : 'Guardar alimento y agua'}
                  </>
                )}
              </button>
            </div>
          </div>
        </form>
      )}

      {/* ========================================================================
          PESTAÑA 3: AVES (SIN TARJETA CONTENEDORA ENVOLVENTE)
      ======================================================================== */}
      {activeSubTab === 'aves' && (
        <form onSubmit={handleSubmitAves} className="space-y-3 pb-28 pt-1">
          <div className="flex flex-wrap items-center justify-between gap-2 px-0.5">
            <div>
              <h2 className="font-display text-lg font-extrabold text-[#2B1D10] dark:text-[#FFF8EC]">
                Aves del día
              </h2>
              <p className={`${FARM_UI.helperText} tabular-nums`}>
                Aves disponibles al iniciar el día: {formatInteger(saldoPrevioAves)}
              </p>
              {existingAvesDia &&
                formatRegistroAutoria(
                  existingAvesDia,
                  historialPorRegistro?.[existingAvesDia.id]
                ) && (
                  <p className={FARM_UI.helperText}>
                    {formatRegistroAutoria(
                      existingAvesDia,
                      historialPorRegistro?.[existingAvesDia.id]
                    )}
                  </p>
                )}
            </div>

            {isAdmin && existingAvesDia && onDeleteAvesDia && (
              <button
                type="button"
                onClick={() => setDeleteAvesConfirm(true)}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-[14px] border border-[#B3261E]/40 bg-[#FFFFFF] px-3.5 text-[13px] font-bold text-[#B3261E] hover:bg-[#FDECEB] dark:border-[#F27C74]/40 dark:bg-[#261B12] dark:text-[#FFDAD6] dark:hover:bg-[#4A1D19]"
                aria-label="Eliminar registro de aves del día"
              >
                <Trash2 className="h-4 w-4" strokeWidth={2} />
                Borrar
              </button>
            )}
          </div>

          <div className={`${FARM_UI.card} space-y-4 p-4`}>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <StepperNumberInput
                label="Mortalidad"
                value={avesMort}
                onChange={(v) => {
                  setAvesMort(v);
                  setAvesError(null);
                }}
                step={1}
                helperText="Aves muertas hoy"
              />
              <StepperNumberInput
                label="Selección / descarte"
                value={avesSel}
                onChange={(v) => {
                  setAvesSel(v);
                  setAvesError(null);
                }}
                step={1}
                helperText="Aves retiradas por selección"
              />
            </div>

            {/* Acordeón 1: Pesaje semanal (separado por línea fina sin caja interna durazno) */}
            <div className="border-t border-[#E8D9B8] pt-2 dark:border-[#4A3625]">
              <button
                type="button"
                onClick={() => setShowPesajeAccordion((v) => !v)}
                className="flex min-h-[48px] w-full items-center justify-between text-left text-[15px] font-bold text-[#2B1D10] dark:text-[#FFF8EC]"
              >
                <span>Pesaje semanal</span>
                {showPesajeAccordion ? (
                  <ChevronUp className="h-5 w-5 shrink-0 text-[#5E4630] dark:text-[#DFCEB4]" strokeWidth={2} />
                ) : (
                  <ChevronDown className="h-5 w-5 shrink-0 text-[#5E4630] dark:text-[#DFCEB4]" strokeWidth={2} />
                )}
              </button>

              {showPesajeAccordion && (
                <div className="grid grid-cols-1 gap-3 pb-2 pt-2 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="aves-peso"
                      className="block text-[15px] font-semibold text-[#2B1D10] dark:text-[#FFF8EC]"
                    >
                      Peso muestra ave (g)
                    </label>
                    <input
                      id="aves-peso"
                      type="number"
                      inputMode="decimal"
                      min={0}
                      value={avesPeso}
                      onFocus={(e) => e.currentTarget.select()}
                      onChange={(e) => setAvesPeso(e.target.value)}
                      placeholder="0"
                      className={`${FARM_UI.input} mt-1.5 h-[56px] text-center text-[24px] font-bold tabular-nums`}
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="aves-unif"
                      className="block text-[15px] font-semibold text-[#2B1D10] dark:text-[#FFF8EC]"
                    >
                      Uniformidad (%)
                    </label>
                    <input
                      id="aves-unif"
                      type="number"
                      inputMode="decimal"
                      min={0}
                      max={100}
                      value={avesUnif}
                      onFocus={(e) => e.currentTarget.select()}
                      onChange={(e) => setAvesUnif(e.target.value)}
                      placeholder="0"
                      className={`${FARM_UI.input} mt-1.5 h-[56px] text-center text-[24px] font-bold tabular-nums`}
                    />
                  </div>
                </div>
              )}
            </div>

            {/* Acordeón 2: Venta de gallina de descarte (etapa de Producción, solo Admin) */}
            {isAdmin && esProduccion && (
              <div className="border-t border-[#E8D9B8] pt-2 dark:border-[#4A3625]">
                <button
                  type="button"
                  onClick={() => setShowDescarteAccordion((v) => !v)}
                  className="flex min-h-[48px] w-full items-center justify-between text-left text-[15px] font-bold text-[#2B1D10] dark:text-[#FFF8EC]"
                >
                  <span>Venta de gallina de descarte</span>
                  {showDescarteAccordion ? (
                    <ChevronUp className="h-5 w-5 shrink-0 text-[#5E4630] dark:text-[#DFCEB4]" strokeWidth={2} />
                  ) : (
                    <ChevronDown className="h-5 w-5 shrink-0 text-[#5E4630] dark:text-[#DFCEB4]" strokeWidth={2} />
                  )}
                </button>

                {showDescarteAccordion && (
                  <div className="space-y-3 pb-2 pt-2">
                    <StepperNumberInput
                      label="Descarte vendidas"
                      value={avesDescarteCant}
                      onChange={setAvesDescarteCant}
                      step={1}
                    />
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <div>
                        <label
                          htmlFor="aves-descarte-precio"
                          className="block text-[15px] font-semibold text-[#2B1D10] dark:text-[#FFF8EC]"
                        >
                          Precio c/u (COP)
                        </label>
                        <input
                          id="aves-descarte-precio"
                          type="number"
                          inputMode="numeric"
                          min={0}
                          value={avesDescartePrecio}
                          onFocus={(e) => e.currentTarget.select()}
                          onChange={(e) => setAvesDescartePrecio(e.target.value)}
                          placeholder="0"
                          className={`${FARM_UI.input} mt-1.5 h-[56px] text-center text-[24px] font-bold tabular-nums`}
                        />
                      </div>
                      <div>
                        <label
                          htmlFor="aves-descarte-comprador"
                          className="block text-[15px] font-semibold text-[#2B1D10] dark:text-[#FFF8EC]"
                        >
                          Comprador
                        </label>
                        <input
                          id="aves-descarte-comprador"
                          type="text"
                          value={avesDescarteComprador}
                          onChange={(e) => setAvesDescarteComprador(e.target.value)}
                          placeholder="Nombre del comprador"
                          className={`${FARM_UI.input} mt-1.5 h-[56px]`}
                        />
                      </div>
                    </div>
                  </div>
                )}
              </div>
            )}

            <div className="border-t border-[#E8D9B8] pt-3 dark:border-[#4A3625]">
              <label
                htmlFor="aves-obs"
                className="block text-[16px] font-semibold text-[#2B1D10] dark:text-[#FFF8EC]"
              >
                Novedades (opcional)
              </label>
              <input
                id="aves-obs"
                type="text"
                value={avesObs}
                onChange={(e) => setAvesObs(e.target.value)}
                placeholder="Novedades de mortalidad o manejo"
                className={`${FARM_UI.input} mt-1.5`}
              />
            </div>

            {avesError && (
              <div className={`${FARM_UI.alertDanger} flex items-start gap-2 p-3.5 text-[13px] font-bold`}>
                <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" strokeWidth={2} />
                <span>{avesError}</span>
              </div>
            )}
          </div>

          {/* Botón Guardar fijo encima de la barra inferior */}
          <div className="fixed inset-x-0 bottom-[calc(64px+env(safe-area-inset-bottom,0px))] z-20 border-t border-[#E8D9B8] bg-[#FFFDF7] px-3 py-2.5 dark:border-[#4A3625] dark:bg-[#261B12] lg:sticky lg:bottom-4 lg:rounded-[16px] lg:border lg:bg-[#FFFFFF] lg:px-4 lg:shadow-lg dark:lg:bg-[#261B12]">
            <div className="mx-auto max-w-6xl">
              <button
                type="submit"
                disabled={savingAves}
                className={`${FARM_UI.btnPrimary} min-h-[56px] w-full text-base`}
              >
                {savingAves ? (
                  <>
                    <Loader2 className="h-5 w-5 animate-spin" strokeWidth={2} />
                    Guardando...
                  </>
                ) : avesSavedAt ? (
                  <>
                    <Check className="h-5 w-5" strokeWidth={2} />
                    Guardado ✓ {avesSavedAt}
                  </>
                ) : (
                  <>
                    <Check className="h-5 w-5" strokeWidth={2} />
                    Guardar aves
                  </>
                )}
              </button>
            </div>
          </div>
        </form>
      )}

      {/* ========================================================================
          PESTAÑA 4: RESUMEN DEL DÍA (CUADRÍCULA DE 2 COLUMNAS)
      ======================================================================== */}
      {activeSubTab === 'resumen' && (
        <section className="space-y-3 pt-1">
          <div className="grid grid-cols-2 items-stretch gap-3">
            <MetricCard
              title="% de postura"
              value={
                !esProduccion
                  ? 'Levante'
                  : pctProduccionDia !== null
                  ? formatPercent(pctProduccionDia, 1)
                  : 'Sin datos aún'
              }
              guideLine={
                esProduccion
                  ? guiaProd
                    ? `Guía ${formatPercent(guiaProd.pctProduccion, 1)}`
                    : 'Sin guía esta semana'
                  : `Semana ${semana}`
              }
              hasGuide={Boolean(esProduccion ? guiaProd : guiaLev)}
              semaforo={
                esProduccion
                  ? evaluateTrafficLight(pctProduccionDia, guiaProd?.pctProduccion ?? null, false)
                  : undefined
              }
            />

            <MetricCard
              title="Alimento por ave"
              value={gAveDiaHoy !== null ? `${formatNumber(gAveDiaHoy, 1)} g` : 'Sin datos aún'}
              guideLine={
                (esProduccion ? guiaProd?.consumoGAveDia : guiaLev?.consumoGAveDia) !== undefined
                  ? `Guía ${formatNumber(
                      (esProduccion ? guiaProd?.consumoGAveDia : guiaLev?.consumoGAveDia) ?? 0,
                      1
                    )} g`
                  : 'Sin guía esta semana'
              }
              hasGuide={(esProduccion ? guiaProd?.consumoGAveDia : guiaLev?.consumoGAveDia) !== undefined}
              semaforo={evaluateTrafficLight(
                gAveDiaHoy,
                (esProduccion ? guiaProd?.consumoGAveDia : guiaLev?.consumoGAveDia) ?? null,
                false
              )}
            />

            <MetricCard
              title="Saldo de aves"
              value={formatInteger(avesVivasDia)}
              subtitle="Aves vivas del lote"
              guideLine={`Inicio del día ${formatInteger(saldoPrevioAves)}`}
            />

            <MetricCard
              title="Mortalidad del día"
              value={
                mortalidadDiaTotal !== null ? formatInteger(mortalidadDiaTotal) : 'Sin datos aún'
              }
              subtitle={
                mortalidadDiaPct !== null
                  ? `${formatNumber(mortalidadDiaPct, 2)} % del día`
                  : 'Sin registros hoy'
              }
              guideLine={
                (esProduccion ? guiaProd?.mortalidadAcumPct : guiaLev?.mortalidadAcumPct) !== undefined
                  ? `Guía sem. ${formatPercent(
                      esProduccion ? guiaProd?.mortalidadAcumPct : guiaLev?.mortalidadAcumPct,
                      2
                    )}`
                  : 'Sin guía esta semana'
              }
            />
          </div>

          <div className={`${FARM_UI.card} flex items-center justify-between gap-3 p-4`}>
            <div className="flex items-start gap-2.5">
              <HelpCircle className="mt-0.5 h-5 w-5 shrink-0 text-[#1F4A2A] dark:text-[#7CD481]" strokeWidth={2} />
              <div>
                <p className="text-[14px] font-bold text-[#2B1D10] dark:text-[#FFF8EC]">
                  {lote.numeroLote} · Galpón {lote.numeroGalpon}
                </p>
                <p className={FARM_UI.helperText}>
                  Día {diaVida} · Semana {semana} ({esProduccion ? 'Producción' : 'Levante'})
                </p>
              </div>
            </div>
          </div>
        </section>
      )}
      </div>

      {/* ========================================================================
          MODAL SELECTOR DE PRODUCTO DE CONCENTRADO (2 LÍNEAS COMPLETAS)
      ======================================================================== */}
      {showProductoPicker && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-[#1A120B]/65 p-0 backdrop-blur-[2px] sm:items-center sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Seleccionar concentrado"
        >
          <div className="max-h-[85vh] w-full max-w-lg overflow-y-auto rounded-t-[24px] border border-[#E8D9B8] bg-[#FFFFFF] p-5 shadow-xl sm:rounded-[24px] dark:border-[#4A3625] dark:bg-[#261B12]">
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-display text-lg font-extrabold text-[#2B1D10] dark:text-[#FFF8EC]">
                Elegir concentrado
              </h3>
              <button
                type="button"
                onClick={() => setShowProductoPicker(false)}
                className="flex h-12 w-12 min-h-[48px] min-w-[48px] items-center justify-center rounded-full text-[#5E4630] hover:bg-[#FFF8EC] dark:text-[#DFCEB4]"
                aria-label="Cerrar selector"
              >
                <X className="h-5 w-5" strokeWidth={2} />
              </button>
            </div>
            <div className="mt-3 space-y-2">
              {activeConcentradoProducts.map((p) => {
                const st = concentradoEstadoHoy.productos.find((x) => x.producto.id === p.id);
                const selected = p.id === selectedProducto?.id;
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => {
                      setAlimProdId(p.id);
                      setBlockedConcentradoProdId(null);
                      setAlimError(null);
                      setShowProductoPicker(false);
                    }}
                    className={`flex min-h-[64px] w-full items-center justify-between gap-3 rounded-[16px] border p-3.5 text-left transition-colors ${
                      selected
                        ? 'border-2 border-[#1F4A2A] bg-[#EAF5EB] dark:border-[#7CD481] dark:bg-[#1B341E]'
                        : 'border-[#E8D9B8] bg-[#FFF8EC] hover:bg-[#F5EBD6] dark:border-[#4A3625] dark:bg-[#1A120B]'
                    }`}
                  >
                    <div className="min-w-0 flex-1">
                      <p className="text-[16px] font-bold leading-snug text-[#2B1D10] dark:text-[#FFF8EC]">
                        {p.nombre}
                      </p>
                      <p className="mt-0.5 text-[13px] font-medium text-[#5E4630] dark:text-[#DFCEB4]">
                        {FASE_CONCENTRADO_LABELS[p.fase]} · {p.kgPorBulto} kg/bulto
                      </p>
                    </div>
                    <span
                      className={`shrink-0 rounded-[10px] px-2.5 py-1 text-[13px] font-bold tabular-nums ${
                        (st?.saldoBultos ?? 0) <= 0
                          ? 'bg-[#FDECEB] text-[#B3261E] dark:bg-[#4A1D19] dark:text-[#FFDAD6]'
                          : 'bg-[#FFFFFF] text-[#1F4A2A] dark:bg-[#261B12] dark:text-[#7CD481]'
                      }`}
                    >
                      {formatNumber(st?.saldoBultos ?? 0, 1)} bultos
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================
          MODAL DETALLE DE VENTAS Y SALIDAS DEL DÍA
      ======================================================================== */}
      {isAdmin && showVentasDiaModal && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-[#1A120B]/65 p-0 backdrop-blur-[2px] sm:items-center sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Ventas y salidas del día"
        >
          <div className="max-h-[85vh] w-full max-w-lg overflow-y-auto rounded-t-[24px] border border-[#E8D9B8] bg-[#FFFFFF] p-5 shadow-xl sm:rounded-[24px] dark:border-[#4A3625] dark:bg-[#261B12]">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h3 className="font-display text-lg font-extrabold text-[#2B1D10] dark:text-[#FFF8EC]">
                  Ventas y salidas ({formatDateCO(fecha)})
                </h3>
                <p className={FARM_UI.helperText}>Huevos en bodega de toda la granja</p>
              </div>
              <button
                type="button"
                onClick={() => setShowVentasDiaModal(false)}
                className="flex h-12 w-12 min-h-[48px] min-w-[48px] items-center justify-center rounded-full text-[#5E4630] hover:bg-[#FFF8EC] dark:text-[#DFCEB4]"
                aria-label="Cerrar"
              >
                <X className="h-5 w-5" strokeWidth={2} />
              </button>
            </div>

            <div className="mt-3 divide-y divide-[#E8D9B8] dark:divide-[#4A3625]">
              {ventasDelDia.map((v) => (
                <div key={v.id} className="flex items-center justify-between gap-2 py-3 text-[14px]">
                  <div className="min-w-0">
                    <p className="font-bold text-[#2B1D10] dark:text-[#FFF8EC]">
                      Venta · {v.clienteNombre} {v.numeroFactura ? `(${v.numeroFactura})` : ''}
                    </p>
                    <p className="text-[13px] text-[#5E4630] dark:text-[#DFCEB4]">
                      {v.items
                        .map(
                          (it) =>
                            `${getCalidadLabel(it.calidad)}: ${formatInteger(it.cantidadHuevos)} huevos`
                        )
                        .join(' · ')}
                    </p>
                    {formatRegistroAutoria(v, isAdmin ? historialPorRegistro?.[v.id] : undefined) && (
                      <p className={FARM_UI.helperText}>
                        {formatRegistroAutoria(
                          v,
                          isAdmin ? historialPorRegistro?.[v.id] : undefined
                        )}
                      </p>
                    )}
                  </div>
                  <div className="shrink-0 text-right">
                    <p className="font-bold tabular-nums">{formatInteger(v.totalHuevos)} huevos</p>
                    {isAdmin && (
                      <p className="font-bold text-[#1F4A2A] tabular-nums dark:text-[#7CD481]">
                        {formatCOP(v.totalCobrarCOP)}
                      </p>
                    )}
                  </div>
                </div>
              ))}

              {otrasDelDia.map((o) => (
                <div key={o.id} className="flex items-center justify-between gap-2 py-3 text-[14px]">
                  <div className="min-w-0">
                    <span>
                      Salida sin venta ({o.motivo}) · {getCalidadLabel(o.calidad)}
                    </span>
                    {formatRegistroAutoria(o, historialPorRegistro?.[o.id]) && (
                      <p className={FARM_UI.helperText}>
                        {formatRegistroAutoria(o, historialPorRegistro?.[o.id])}
                      </p>
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="font-bold tabular-nums">
                      {formatInteger(o.cantidadHuevos)} huevos
                    </span>
                    {isAdmin && onDeleteOtraSalida && (
                      <button
                        type="button"
                        onClick={() => setDeleteOtraSalidaTarget(o)}
                        className="inline-flex h-11 w-11 min-h-[44px] min-w-[44px] items-center justify-center rounded-full text-[#B3261E] hover:bg-[#FDECEB] dark:text-[#FFDAD6] dark:hover:bg-[#4A1D19]"
                        aria-label="Eliminar salida sin venta"
                      >
                        <Trash2 className="h-4 w-4" strokeWidth={2} />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================
          MODAL ANOTAR RECOGIDA (sin alimento nunca dentro)
      ======================================================================== */}
      {showRecogidaModal && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-[#1A120B]/65 p-0 backdrop-blur-[2px] sm:items-center sm:p-4"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleSubmitRecogida}
            className="max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-t-[24px] border border-[#E8D9B8] bg-[#FFFFFF] p-5 shadow-xl sm:rounded-[24px] dark:border-[#4A3625] dark:bg-[#261B12]"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[#F2A81D] text-[#2B1D10]">
                  <Egg className="h-6 w-6" strokeWidth={2} />
                </div>
                <div>
                  <h3 className="font-display text-lg font-extrabold text-[#2B1D10] dark:text-[#FFF8EC]">
                    {editingRecogida ? 'Editar recogida' : 'Anotar recogida de huevo'}
                  </h3>
                  <p className={FARM_UI.helperText}>
                    {formatDateCO(fecha)} · Registra: {activeUser.nombre}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowRecogidaModal(false)}
                className="flex h-12 w-12 min-h-[48px] min-w-[48px] items-center justify-center rounded-full text-[#5E4630] hover:bg-[#FFF8EC] dark:text-[#DFCEB4]"
                aria-label="Cerrar"
              >
                <X className="h-5 w-5" strokeWidth={2} />
              </button>
            </div>

            <div className="mt-4 space-y-4">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-[14px] font-semibold text-[#2B1D10] dark:text-[#FFF8EC]">
                    Lote (Galpón)
                  </label>
                  <select
                    value={recLoteId}
                    onChange={(e) => setRecLoteId(e.target.value)}
                    disabled={Boolean(editingRecogida)}
                    className={`${FARM_UI.input} mt-1.5 font-bold disabled:opacity-70`}
                  >
                    {lotes.map((l) => (
                      <option key={l.id} value={l.id}>
                        {l.numeroLote} · Galpón {l.numeroGalpon}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[14px] font-semibold text-[#2B1D10] dark:text-[#FFF8EC]">
                    Hora de recogida
                  </label>
                  <input
                    type="time"
                    value={recHora}
                    onChange={(e) => setRecHora(e.target.value)}
                    className={`${FARM_UI.input} mt-1.5 font-bold tabular-nums`}
                  />
                </div>
              </div>

              <div className="space-y-3">
                <StepperNumberInput
                  id="recogida-panales"
                  label="Panales"
                  value={recHuevosParts.panales}
                  onChange={handleRecPanalesChange}
                  onBlurSave={handleRecPanalesBlur}
                  step={1}
                  min={0}
                  allowDecimal={false}
                  helperText="1 panal = 30 huevos"
                />

                <StepperNumberInput
                  id="recogida-sueltos"
                  label="Huevos sueltos"
                  value={recHuevosParts.sueltos}
                  onChange={handleRecSueltosChange}
                  onBlurSave={handleRecSueltosBlur}
                  step={1}
                  min={0}
                  allowDecimal={false}
                  helperText="Los que no completan un panal"
                />

                <div
                  className="rounded-[16px] border-2 border-[#F2A81D] bg-[#FFF1D6] px-4 py-3 text-center shadow-sm dark:border-[#F5B536] dark:bg-[#3D290D]"
                  aria-live="polite"
                >
                  <p className="text-[14px] font-bold text-[#5E4630] tabular-nums dark:text-[#FFD27D]">
                    {formatInteger(recNormalized.panales)}{' '}
                    {recNormalized.panales === 1 ? 'panal' : 'panales'} +{' '}
                    {formatInteger(recNormalized.sueltos)}{' '}
                    {recNormalized.sueltos === 1 ? 'huevo' : 'huevos'} =
                  </p>
                  <p className="font-display mt-0.5 text-[28px] font-extrabold leading-tight text-[#2B1D10] tabular-nums dark:text-[#FFF8EC]">
                    {formatInteger(recTotalHuevos)} {recTotalHuevos === 1 ? 'huevo' : 'huevos'}
                  </p>
                </div>

                <p className="text-[13px] font-semibold text-[#5E4630] tabular-nums dark:text-[#DFCEB4]">
                  Aves vivas del galpón: {formatInteger(recModalAvesVivas)}
                </p>
              </div>

              {/* Aviso preventivo en vivo si supera 100 % de aves vivas */}
              {recTotalHuevos > recModalAvesVivas && recModalAvesVivas > 0 && (
                <div className={`${FARM_UI.alertWarning} flex items-start gap-2 p-3 text-[13px] font-bold`}>
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" strokeWidth={2} />
                  <span>
                    Aviso: esta recogida supera las aves vivas ({formatInteger(recModalAvesVivas)}).
                    Si guardas así, quedará marcada &ldquo;Por verificar&rdquo;.
                  </span>
                </div>
              )}

              {/* Clasificación opcional dentro de la recogida */}
              <div className="rounded-[16px] border border-[#E8D9B8] bg-[#FFFDF7] p-3 dark:border-[#4A3625] dark:bg-[#1A120B]">
                <button
                  type="button"
                  onClick={() => setRecShowClasif((v) => !v)}
                  className="flex min-h-[48px] w-full items-center justify-between text-left text-[15px] font-bold text-[#2B1D10] dark:text-[#FFF8EC]"
                >
                  <span>Clasificación por calidad ahora (opcional)</span>
                  {recShowClasif ? (
                    <ChevronUp className="h-5 w-5" strokeWidth={2} />
                  ) : (
                    <ChevronDown className="h-5 w-5" strokeWidth={2} />
                  )}
                </button>
                {!recShowClasif ? (
                  <p className={`mt-1 ${FARM_UI.helperText}`}>
                    Si no clasificas aquí, estos huevos entran como &ldquo;Sin clasificar&rdquo; para
                    clasificarlos después.
                  </p>
                ) : (
                  <div className="mt-2.5 space-y-3">
                    <p className="text-[13px] font-bold text-[#5E4630] tabular-nums dark:text-[#DFCEB4]">
                      Clasificados aquí: {formatInteger(recModalTotalClasif)} /{' '}
                      {formatInteger(recTotalHuevos)} huevos
                    </p>
                    <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                      {TODAS_CATEGORIAS_HUEVO.map((cat) => (
                        <div key={cat.key} className="space-y-1">
                          <QualityEggChip calidad={cat.key} compact />
                          <input
                            type="number"
                            inputMode="numeric"
                            min={0}
                            placeholder="0"
                            value={recClasif[cat.key]}
                            onFocus={(e) => e.currentTarget.select()}
                            onChange={(e) =>
                              setRecClasif((p) => ({ ...p, [cat.key]: e.target.value }))
                            }
                            className={`${FARM_UI.input} h-[48px] text-center font-bold tabular-nums`}
                          />
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {recError && (
                <div className={`${FARM_UI.alertDanger} flex items-start gap-2 p-3 text-[13px] font-bold`}>
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" strokeWidth={2} />
                  <span>{recError}</span>
                </div>
              )}

              <button
                type="submit"
                disabled={savingRecogida || recTotalHuevos <= 0}
                className={`${FARM_UI.btnPrimary} min-h-[56px] w-full text-base`}
              >
                {savingRecogida ? (
                  <>
                    <Loader2 className="h-5 w-5 animate-spin" strokeWidth={2} />
                    Guardando...
                  </>
                ) : (
                  <>
                    <Check className="h-5 w-5" strokeWidth={2} />
                    {editingRecogida ? 'Guardar cambios de recogida' : 'Guardar recogida'}
                  </>
                )}
              </button>
            </div>
          </form>
        </div>
      )}

      <ConfirmModal
        open={Boolean(deleteRecogidaTarget)}
        title="Eliminar recogida"
        description={
          deleteRecogidaTarget
            ? `¿Eliminar la recogida de las ${deleteRecogidaTarget.hora} (${formatInteger(
                deleteRecogidaTarget.cantidad
              )} huevos)? Podrás deshacerlo justo después.`
            : ''
        }
        confirmLabel="Sí, eliminar"
        tone="danger"
        onConfirm={async () => {
          if (deleteRecogidaTarget) {
            await onDeleteRecogida(deleteRecogidaTarget.id);
          }
          setDeleteRecogidaTarget(null);
        }}
        onCancel={() => setDeleteRecogidaTarget(null)}
      />

      <ConfirmModal
        open={deleteAlimConfirm && Boolean(existingAlimentoDia)}
        title="Eliminar alimento y agua del día"
        description={`¿Eliminar el registro de alimento y agua del ${formatDateCO(
          fecha
        )} de ${lote.numeroLote}? Se devolverá el consumo a la bodega de concentrado. Tendrás 10 segundos para deshacer.`}
        confirmLabel="Sí, eliminar"
        tone="danger"
        onConfirm={async () => {
          if (existingAlimentoDia && onDeleteAlimentoDia) {
            await onDeleteAlimentoDia(existingAlimentoDia.id);
          }
          setDeleteAlimConfirm(false);
        }}
        onCancel={() => setDeleteAlimConfirm(false)}
      />

      <ConfirmModal
        open={deleteAvesConfirm && Boolean(existingAvesDia)}
        title="Eliminar registro de aves del día"
        description={`¿Eliminar el registro de mortalidad/selección del ${formatDateCO(
          fecha
        )} de ${lote.numeroLote}? Se recalculará el saldo de aves vivas y los costos del lote. Tendrás 10 segundos para deshacer.`}
        confirmLabel="Sí, eliminar"
        tone="danger"
        onConfirm={async () => {
          if (existingAvesDia && onDeleteAvesDia) {
            await onDeleteAvesDia(esProduccion ? 'produccion' : 'levante', existingAvesDia.id);
          }
          setDeleteAvesConfirm(false);
        }}
        onCancel={() => setDeleteAvesConfirm(false)}
      />

      <ConfirmModal
        open={Boolean(deleteOtraSalidaTarget)}
        title="Eliminar salida sin venta"
        description={
          deleteOtraSalidaTarget
            ? `¿Eliminar esta salida de ${formatInteger(
                deleteOtraSalidaTarget.cantidadHuevos
              )} huevos? Esos huevos regresarán a la bodega. Tendrás 10 segundos para deshacer.`
            : ''
        }
        confirmLabel="Sí, eliminar"
        tone="danger"
        onConfirm={async () => {
          if (deleteOtraSalidaTarget && onDeleteOtraSalida) {
            await onDeleteOtraSalida(deleteOtraSalidaTarget.id);
          }
          setDeleteOtraSalidaTarget(null);
        }}
        onCancel={() => setDeleteOtraSalidaTarget(null)}
      />
    </div>
  );
};
