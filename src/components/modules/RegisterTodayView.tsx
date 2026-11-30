import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Clock,
  Edit3,
  Egg,
  Lock,
  PackagePlus,
  Plus,
  Save,
  ShoppingBag,
  Trash2,
  Wheat,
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
  computeClasificacionDia,
  computeConcentradoEstado,
  getCalidadLabel,
  getDefaultProductoConcentradoForLote,
  getDiaVida,
  getSemanaVida,
  isDiaRecogidaCerrado,
  LevanteDiaCalculado,
  mergeClasificacionesConRecogidas,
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
  onSelectLote: (loteId: string) => Promise<void>;
  onSaveRecogida: (
    rec: RecogidaHuevo
  ) => Promise<{ alertaRojaMsg: string | null; alertaAmarillaMsg: string | null }>;
  onDeleteRecogida: (id: string) => Promise<void>;
  onConfirmarPorVerificar: (loteId: string, fecha: string, nota: string) => Promise<void>;
  onCerrarRecogidasDia: (loteId: string, fecha: string) => Promise<void>;
  onSaveAlimentoDia: (rec: RegistroAlimentoDia) => Promise<void>;
  onDeleteAlimentoDia?: (id: string) => Promise<void>;
  onSaveLevante: (rec: RegistroDiarioLevante, silent?: boolean) => Promise<void>;
  onSaveProduccion: (rec: RegistroDiarioProduccion, silent?: boolean) => Promise<void>;
  onDeleteAvesDia?: (tipo: 'levante' | 'produccion', id: string) => Promise<void>;
  onSaveClasificacion: (rec: ClasificacionHuevoDiaria, silent?: boolean) => Promise<void>;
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
  const diaVida = getDiaVida(lote.fechaNacimiento, fecha);
  const semana = getSemanaVida(diaVida);
  const esProduccion = diaVida >= 127;

  // Estado Parte A: Recogidas de huevo
  const [showRecogidaModal, setShowRecogidaModal] = useState(false);
  const [editingRecogida, setEditingRecogida] = useState<RecogidaHuevo | null>(null);
  const [recLoteId, setRecLoteId] = useState(lote.id);
  const [recHora, setRecHora] = useState(currentHHMM);
  const [recCantidad, setRecCantidad] = useState('');
  const [recShowClasif, setRecShowClasif] = useState(false);
  const [recClasif, setRecClasif] = useState<Record<keyof EggWeightConfig, string>>(emptyClasif);
  const [recError, setRecError] = useState<string | null>(null);
  const [recAlertBanner, setRecAlertBanner] = useState<{
    red?: string | null;
    yellow?: string | null;
  } | null>(null);
  const [deleteRecogidaTarget, setDeleteRecogidaTarget] = useState<RecogidaHuevo | null>(null);

  // Confirmación de huevos > 100 % ("Por verificar")
  const [showVerificarForm, setShowVerificarForm] = useState(false);
  const [verificarNota, setVerificarNota] = useState('');

  // Clasificación adicional del día (para huevos sin clasificar)
  const [showClasificacion, setShowClasificacion] = useState(false);
  const [clasifDraft, setClasifDraft] = useState<Record<keyof EggWeightConfig, string>>(emptyClasif);
  const [clasifSavedMsg, setClasifSavedMsg] = useState<string | null>(null);

  // Estado Parte B: Alimento y agua del día
  const [editingAlimento, setEditingAlimento] = useState(false);
  const [alimProdId, setAlimProdId] = useState('');
  const [alimModo, setAlimModo] = useState<ConsumoModo>(
    lote.presentacionAlimento === 'kilos' ? 'kg' : 'bultos'
  );
  const [alimCantidad, setAlimCantidad] = useState('');
  const [alimAgua, setAlimAgua] = useState('');
  const [alimObs, setAlimObs] = useState('');
  const [alimError, setAlimError] = useState<string | null>(null);
  const [blockedConcentradoProdId, setBlockedConcentradoProdId] = useState<string | null>(null);
  const [alimSavedMsg, setAlimSavedMsg] = useState<string | null>(null);
  const [deleteAlimConfirm, setDeleteAlimConfirm] = useState(false);
  const [deleteAvesConfirm, setDeleteAvesConfirm] = useState(false);
  const [deleteOtraSalidaTarget, setDeleteOtraSalidaTarget] = useState<OtraSalidaHuevo | null>(null);

  // Estado Parte C: Aves (mortalidad, selección, descarte, pesaje)
  const [avesMort, setAvesMort] = useState('0');
  const [avesSel, setAvesSel] = useState('0');
  const [avesDescarteCant, setAvesDescarteCant] = useState('0');
  const [avesDescartePrecio, setAvesDescartePrecio] = useState('0');
  const [avesDescarteComprador, setAvesDescarteComprador] = useState('');
  const [avesPeso, setAvesPeso] = useState('');
  const [avesUnif, setAvesUnif] = useState('');
  const [avesObs, setAvesObs] = useState('');
  const [showExtrasAves, setShowExtrasAves] = useState(false);
  const [avesError, setAvesError] = useState<string | null>(null);
  const [avesSavedMsg, setAvesSavedMsg] = useState<string | null>(null);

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

  // Sincronizar formularios B y C y clasificación al cambiar lote o fecha
  useEffect(() => {
    setRecAlertBanner(null);
    setShowVerificarForm(false);
    setVerificarNota('');
    setAlimError(null);
    setBlockedConcentradoProdId(null);
    setAlimSavedMsg(null);
    setAvesError(null);
    setAvesSavedMsg(null);
    setClasifSavedMsg(null);

    const existingProd = allProduccionRaw.find(
      (p) => !p.eliminadoEn && p.loteId === lote.id && p.fecha === fecha
    );
    const existingLev = allLevanteRaw.find(
      (l) => !l.eliminadoEn && l.loteId === lote.id && l.fecha === fecha
    );
    const existingClas = clasificacionRecords.find(
      (c) => !c.eliminadoEn && c.loteId === lote.id && c.fecha === fecha
    );

    // Parte B (Alimento y agua)
    if (existingAlimentoDia) {
      setEditingAlimento(false);
      setAlimProdId(existingAlimentoDia.productoConcentradoId || defaultProdForDay?.id || '');
      setAlimModo(existingAlimentoDia.consumoModo);
      setAlimCantidad(String(existingAlimentoDia.consumoCantidad));
      setAlimAgua(String(existingAlimentoDia.litrosAgua));
      setAlimObs(existingAlimentoDia.observaciones || '');
    } else {
      setEditingAlimento(false);
      setAlimProdId(defaultProdForDay?.id || activeConcentradoProducts[0]?.id || '');
      setAlimModo(lote.presentacionAlimento === 'kilos' ? 'kg' : 'bultos');
      setAlimCantidad('');
      setAlimAgua('');
      setAlimObs('');
    }

    // Parte C (Aves)
    const avesSrc = esProduccion ? existingProd : existingLev;
    setAvesMort(avesSrc ? String(avesSrc.mortalidad) : '0');
    setAvesSel(avesSrc ? String(avesSrc.seleccion) : '0');
    setAvesDescarteCant(existingProd ? String(existingProd.descarteCantidad) : '0');
    setAvesDescartePrecio(existingProd ? String(existingProd.descartePrecioPromedio) : '0');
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

    // Clasificación adicional
    setClasifDraft(
      existingClas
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
        : emptyClasif()
    );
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
      AAAA: Math.round(Number(clasifDraft.AAAA || 0)) +
        recogidasDia.reduce((s, r) => s + (r.clasificacion?.AAAA || 0), 0),
      AAA: Math.round(Number(clasifDraft.AAA || 0)) +
        recogidasDia.reduce((s, r) => s + (r.clasificacion?.AAA || 0), 0),
      AA: Math.round(Number(clasifDraft.AA || 0)) +
        recogidasDia.reduce((s, r) => s + (r.clasificacion?.AA || 0), 0),
      A: Math.round(Number(clasifDraft.A || 0)) +
        recogidasDia.reduce((s, r) => s + (r.clasificacion?.A || 0), 0),
      B: Math.round(Number(clasifDraft.B || 0)) +
        recogidasDia.reduce((s, r) => s + (r.clasificacion?.B || 0), 0),
      C: Math.round(Number(clasifDraft.C || 0)) +
        recogidasDia.reduce((s, r) => s + (r.clasificacion?.C || 0), 0),
      Congolo: Math.round(Number(clasifDraft.Congolo || 0)) +
        recogidasDia.reduce((s, r) => s + (r.clasificacion?.Congolo || 0), 0),
      revolturaGrande: Math.round(Number(clasifDraft.revolturaGrande || 0)) +
        recogidasDia.reduce((s, r) => s + (r.clasificacion?.revolturaGrande || 0), 0),
      revolturaMediana: Math.round(Number(clasifDraft.revolturaMediana || 0)) +
        recogidasDia.reduce((s, r) => s + (r.clasificacion?.revolturaMediana || 0), 0),
      revolturaPequena: Math.round(Number(clasifDraft.revolturaPequena || 0)) +
        recogidasDia.reduce((s, r) => s + (r.clasificacion?.revolturaPequena || 0), 0),
      problemaColor: Math.round(Number(clasifDraft.problemaColor || 0)) +
        recogidasDia.reduce((s, r) => s + (r.clasificacion?.problemaColor || 0), 0),
      problemaCascara: Math.round(Number(clasifDraft.problemaCascara || 0)) +
        recogidasDia.reduce((s, r) => s + (r.clasificacion?.problemaCascara || 0), 0),
      vencido: Math.round(Number(clasifDraft.vencido || 0)) +
        recogidasDia.reduce((s, r) => s + (r.clasificacion?.vencido || 0), 0),
      roto: Math.round(Number(clasifDraft.roto || 0)) +
        recogidasDia.reduce((s, r) => s + (r.clasificacion?.roto || 0), 0),
      observaciones: '',
    };
    return computeClasificacionDia(mock, lote, totalHuevosDia > 0 ? totalHuevosDia : null);
  }, [clasifDraft, recogidasDia, lote, fecha, granjaId, dispositivoId, totalHuevosDia]);

  // Modal + Nueva recogida / Editar recogida
  const openNewRecogidaModal = () => {
    setEditingRecogida(null);
    setRecLoteId(lote.id);
    setRecHora(currentHHMM());
    setRecCantidad('');
    setRecShowClasif(false);
    setRecClasif(emptyClasif());
    setRecError(null);
    setShowRecogidaModal(true);
  };

  const openEditRecogidaModal = (rec: RecogidaHuevo) => {
    setEditingRecogida(rec);
    setRecLoteId(rec.loteId);
    setRecHora(rec.hora);
    setRecCantidad(String(rec.cantidad));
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
    const pDays = allProduccionRaw.filter((p) => !p.eliminadoEn && p.loteId === recLoteId && p.fecha <= fecha);
    const lDays = allLevanteRaw.filter((l) => !l.eliminadoEn && l.loteId === recLoteId && l.fecha <= fecha);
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
    const cant = Math.round(Number(recCantidad || 0));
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

    const res = await onSaveRecogida(rec);
    if (recLoteId !== lote.id) {
      await onSelectLote(recLoteId);
    }
    setShowRecogidaModal(false);
    setRecAlertBanner({
      red: res.alertaRojaMsg,
      yellow: res.alertaAmarillaMsg,
    });
  };

  // Guardar clasificación adicional (sin clasificar del día)
  const handleSaveClasificacionDia = async (e: React.FormEvent) => {
    e.preventDefault();
    setClasifSavedMsg(null);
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
      AAAA: Math.round(Number(clasifDraft.AAAA || 0)),
      AAA: Math.round(Number(clasifDraft.AAA || 0)),
      AA: Math.round(Number(clasifDraft.AA || 0)),
      A: Math.round(Number(clasifDraft.A || 0)),
      B: Math.round(Number(clasifDraft.B || 0)),
      C: Math.round(Number(clasifDraft.C || 0)),
      Congolo: Math.round(Number(clasifDraft.Congolo || 0)),
      revolturaGrande: Math.round(Number(clasifDraft.revolturaGrande || 0)),
      revolturaMediana: Math.round(Number(clasifDraft.revolturaMediana || 0)),
      revolturaPequena: Math.round(Number(clasifDraft.revolturaPequena || 0)),
      problemaColor: Math.round(Number(clasifDraft.problemaColor || 0)),
      problemaCascara: Math.round(Number(clasifDraft.problemaCascara || 0)),
      vencido: Math.round(Number(clasifDraft.vencido || 0)),
      roto: Math.round(Number(clasifDraft.roto || 0)),
      observaciones: '',
    };
    await onSaveClasificacion(clasRec, false);
    setClasifSavedMsg('Clasificación del día guardada en Bodega.');
  };

  // Parte B: Guardar alimento y agua del día (único por lote y día)
  const handleSubmitAlimento = async (e: React.FormEvent) => {
    e.preventDefault();
    setAlimError(null);
    setAlimSavedMsg(null);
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
        setAlimError(
          valStock.message ??
            'No hay suficiente concentrado en bodega. Registra primero la entrada de concentrado.'
        );
        return;
      }
    }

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

    await onSaveAlimentoDia(rec);
    setEditingAlimento(false);
    setAlimSavedMsg('Alimento y agua del día guardados.');
  };

  // Parte C: Guardar aves (mortalidad, selección, descarte, peso)
  const handleSubmitAves = async (e: React.FormEvent) => {
    e.preventDefault();
    setAvesError(null);
    setAvesSavedMsg(null);

    if (fecha > hoy) {
      setAvesError('No puedes registrar una fecha futura.');
      return;
    }
    if (fecha < lote.fechaNacimiento) {
      setAvesError(`Fecha anterior al nacimiento (${formatDateCO(lote.fechaNacimiento)}).`);
      return;
    }
    const mort = Math.round(Number(avesMort || 0));
    const sel = Math.round(Number(avesSel || 0));
    const descCant = Math.round(Number(avesDescarteCant || 0));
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

    const nowISO = new Date().toISOString();
    const hlc = nextHlc(dispositivoId);
    const autor = `${activeUser.nombre} (${activeUser.rol})`;
    const peso = avesPeso === '' ? null : Number(avesPeso);
    const unif = avesUnif === '' ? null : Number(avesUnif);

    if (esProduccion) {
      const existingProd = allProduccionRaw.find(
        (p) => !p.eliminadoEn && p.loteId === lote.id && p.fecha === fecha
      );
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
        descartePrecioPromedio: Math.round(Number(avesDescartePrecio || 0)),
        descarteComprador: avesDescarteComprador.trim(),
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
    setAvesSavedMsg('Registro de aves guardado.');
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

  return (
    <div className="space-y-4">
      {/* Cabecera y selector de fecha */}
      <div className={`${FARM_UI.card} p-4`}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h1 className="font-display text-lg font-extrabold text-[#3B2314] dark:text-[#FFF4E2]">
              Recogidas y registro del día
            </h1>
            <p className="text-xs font-medium text-[#6B4A2E] dark:text-[#DFC5A6]">
              {lote.numeroLote} · Galpón {lote.numeroGalpon} · Día {diaVida} · Sem. {semana} (
              {esProduccion ? 'Producción' : 'Levante'})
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
              title="Registro en 3 partes independientes"
              body="1) Registra cada recogida de huevo del día por separado. 2) Registra el alimento y agua una sola vez al día. 3) Registra mortalidad, selección o pesaje de aves cuando ocurran. Cada parte se guarda por separado."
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
            onChange={(e) => e.target.value && setFecha(e.target.value)}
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

        <div className="mt-3 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={onOpenNuevaVenta}
            className={`${FARM_UI.btnYolk} min-h-[42px] px-4 text-xs`}
          >
            <ShoppingBag className="h-4 w-4" strokeWidth={2.25} />
            Nueva venta
          </button>
          <button
            type="button"
            onClick={onOpenOtraSalida}
            className={`${FARM_UI.btnSecondary} min-h-[42px] px-4 text-xs`}
          >
            Otra salida
          </button>
          <button
            type="button"
            onClick={() => onOpenNuevaEntradaConcentrado(selectedProducto?.id)}
            className={`${FARM_UI.btnSecondary} min-h-[42px] px-4 text-xs`}
          >
            <PackagePlus className="h-4 w-4 text-[#3F6B23] dark:text-[#82B95C]" strokeWidth={2.25} />
            Entrada concentrado
          </button>
        </div>
      </div>

      {/* Recordatorio discreto de alimento faltante (no bloquea recogidas) */}
      {faltaAlimentoHoy && (
        <div className="flex items-center justify-between gap-2 rounded-2xl border border-[#DCC3A1] bg-[#FFFDF7] px-3.5 py-2.5 text-xs text-[#6B4A2E] dark:border-[#5C402D] dark:bg-[#33231A] dark:text-[#DFC5A6]">
          <span className="flex items-center gap-2 font-semibold">
            <Wheat className="h-4 w-4 shrink-0 text-[#B87B0C] dark:text-[#F7BC46]" />
            Falta registrar el alimento de {fecha === hoy ? 'hoy' : formatDateCO(fecha)}
          </span>
          <a
            href="#alimento-dia"
            className="shrink-0 font-extrabold text-[#C8372D] hover:underline dark:text-[#F7BC46]"
          >
            Ir a Alimento
          </a>
        </div>
      )}

      {/* Alertas tras guardar recogida (> 100 % aves vivas) */}
      {(recAlertBanner?.red || diaPorVerificar) && (
        <div className="rounded-[20px] border-2 border-[#C8372D] bg-[#FDECEA] p-4 text-sm text-[#6A1B16] dark:border-[#E66358] dark:bg-[#49201C] dark:text-[#FFDAD6]">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="flex items-start gap-2.5">
              <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-[#C8372D] dark:text-[#E66358]" />
              <div>
                <p className="font-extrabold">
                  {recAlertBanner?.red ??
                    `Los huevos del día (${formatInteger(
                      totalHuevosDia
                    )}) superan las aves vivas (${formatInteger(avesVivasDia)}). Verifica el conteo`}
                </p>
                <p className="mt-0.5 text-xs">
                  Marcado como &ldquo;Por verificar&rdquo;. Se excluye de los promedios de alerta
                  hasta corregir la cantidad o confirmar con una nota.
                </p>
              </div>
            </div>
            {diaPorVerificar && (
              <button
                type="button"
                onClick={() => setShowVerificarForm((v) => !v)}
                className="rounded-full bg-[#C8372D] px-3.5 py-2 text-xs font-extrabold text-white"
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
                className={`${FARM_UI.input} flex-1 !min-h-[42px] !text-xs`}
              />
              <button
                type="submit"
                disabled={!verificarNota.trim()}
                className={`${FARM_UI.btnSuccess} !min-h-[42px] px-4 text-xs`}
              >
                Guardar confirmación
              </button>
            </form>
          )}
        </div>
      )}

      {recAlertBanner?.yellow && (
        <div className="flex items-start gap-2 rounded-2xl border border-[#F2A81D] bg-[#FEF4DA] px-4 py-3 text-xs font-bold text-[#6B4200] dark:border-[#F7BC46] dark:bg-[#473317] dark:text-[#FCE09A]">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{recAlertBanner.yellow}</span>
        </div>
      )}

      {/* ========================================================================
          PARTE A: RECOGIDAS DE HUEVO DEL DÍA
      ======================================================================== */}
      <section className={`${FARM_UI.card} p-4`}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-base font-extrabold text-[#3B2314] dark:text-[#FFF4E2]">
              A. Recogidas de hoy ({formatDateCO(fecha)})
            </h2>
            <p className="text-xs text-[#6B4A2E] dark:text-[#DFC5A6]">
              Cada recogida suma al total del lote y entra a Bodega el mismo día
            </p>
          </div>
          {esProduccion && (
            <div className="flex items-center gap-2">
              {diaPorVerificar && (
                <span className="rounded-full bg-[#FCE8E6] px-2.5 py-1 text-[11px] font-extrabold text-[#8E211A] dark:bg-[#4A221F] dark:text-[#FFDAD6]">
                  Por verificar
                </span>
              )}
              <span
                className={`rounded-full px-2.5 py-1 text-[11px] font-extrabold ${
                  diaCerrado
                    ? 'bg-[#EDF5E6] text-[#3F6B23] dark:bg-[#233818] dark:text-[#B9E29A]'
                    : 'bg-[#FEF4DA] text-[#6B4200] dark:bg-[#473317] dark:text-[#FCE09A]'
                }`}
              >
                {diaCerrado ? 'Recogidas cerradas' : 'Parcial'}
              </span>
            </div>
          )}
        </div>

        {esProduccion ? (
          <>
            {/* Botón grande + Nueva recogida */}
            <button
              type="button"
              onClick={openNewRecogidaModal}
              className={`${FARM_UI.btnYolk} mt-3 min-h-[54px] w-full text-base`}
            >
              <Plus className="h-5 w-5" strokeWidth={2.5} />
              Nueva recogida
            </button>

            {/* Total acumulado del día + % de producción */}
            <div className="mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-3">
              <div className={`${FARM_UI.cardSoft} p-3`}>
                <p className="text-[11px] font-bold text-[#6B4A2E] dark:text-[#DFC5A6]">
                  Total acumulado hoy
                </p>
                <p className="font-display mt-0.5 text-xl font-extrabold text-[#3B2314] tabular-nums-mono dark:text-[#FFF4E2]">
                  {formatInteger(totalHuevosDia)} h.
                </p>
                <p className="text-[11px] text-[#6B4A2E] tabular-nums-mono dark:text-[#DFC5A6]">
                  {formatPanalesYHuevos(totalHuevosDia, huevosPorPanal, 'panales', false)}
                </p>
              </div>

              <div className={`${FARM_UI.cardSoft} p-3`}>
                <p className="text-[11px] font-bold text-[#6B4A2E] dark:text-[#DFC5A6]">
                  % Producción {diaCerrado ? 'del día' : '(parcial)'}
                </p>
                <p className="font-display mt-0.5 text-xl font-extrabold text-[#3F6B23] tabular-nums-mono dark:text-[#82B95C]">
                  {formatPercent(pctProduccionDia, 1)}
                </p>
                <p className="text-[11px] text-[#6B4A2E] tabular-nums-mono dark:text-[#DFC5A6]">
                  Guía: {formatPercent(guiaProd?.pctProduccion ?? null, 1)}
                </p>
              </div>

              <div className="col-span-2 flex flex-col justify-between rounded-2xl border border-[#DCC3A1] bg-[#FFF8EC] p-3 sm:col-span-1 dark:border-[#5C402D] dark:bg-[#241710]">
                <p className="text-[11px] font-bold text-[#6B4A2E] dark:text-[#DFC5A6]">
                  Cierre de recogidas ({lote.numeroLote})
                </p>
                {diaCerrado ? (
                  <p className="mt-1 flex items-center gap-1.5 text-xs font-extrabold text-[#3F6B23] dark:text-[#82B95C]">
                    <CheckCircle2 className="h-4 w-4 shrink-0" />
                    {cierreManualDia
                      ? `Cerrado ${cierreManualDia.cerradoHora} · ${cierreManualDia.cerradoPor}`
                      : `Cerrado automáticamente (hora ${alertasConfig.horaCierreRecogidas})`}
                  </p>
                ) : (
                  <button
                    type="button"
                    disabled={recogidasDia.length === 0}
                    onClick={() => void onCerrarRecogidasDia(lote.id, fecha)}
                    className={`${FARM_UI.btnSuccess} mt-1.5 min-h-[42px] w-full px-3 text-xs disabled:opacity-45`}
                  >
                    <Lock className="h-3.5 w-3.5" />
                    Terminar recogidas del día
                  </button>
                )}
              </div>
            </div>

            {/* Lista de recogidas del día */}
            <div className="mt-3">
              <p className="text-xs font-extrabold text-[#6B4A2E] dark:text-[#DFC5A6]">
                Recogidas registradas ({recogidasDia.length})
              </p>
              {recogidasDia.length === 0 ? (
                <p className="mt-2 rounded-2xl border border-dashed border-[#DCC3A1] px-4 py-4 text-center text-xs text-[#6B4A2E] dark:border-[#5C402D] dark:text-[#DFC5A6]">
                  Aún no hay recogidas en {formatDateCO(fecha)}. Toca &ldquo;+ Nueva recogida&rdquo;
                  para anotar la primera.
                </p>
              ) : (
                <div className="mt-2 divide-y divide-[#E5D1B3] rounded-2xl border border-[#E5D1B3] bg-[#FFF8EC]/70 dark:divide-[#5C402D] dark:border-[#5C402D] dark:bg-[#241710]">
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
                        className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5"
                      >
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="inline-flex items-center gap-1 text-xs font-extrabold text-[#3B2314] tabular-nums-mono dark:text-[#FFF4E2]">
                              <Clock className="h-3.5 w-3.5 text-[#B87B0C] dark:text-[#F7BC46]" />
                              {r.hora}
                            </span>
                            <span className="font-display text-sm font-extrabold text-[#3F6B23] tabular-nums-mono dark:text-[#82B95C]">
                              {formatInteger(r.cantidad)} h.
                            </span>
                            <span className="text-[11px] text-[#6B4A2E] tabular-nums-mono dark:text-[#DFC5A6]">
                              ({formatPanalesYHuevos(r.cantidad, huevosPorPanal, 'panales', false)})
                            </span>
                            {r.porVerificar && (
                              <span className="rounded-full bg-[#FCE8E6] px-2 py-0.5 text-[10px] font-extrabold text-[#8E211A] dark:bg-[#4A221F] dark:text-[#FFDAD6]">
                                Por verificar
                              </span>
                            )}
                            {r.esMigrada && (
                              <span className="rounded-full bg-[#F7EBD5] px-2 py-0.5 text-[10px] font-bold text-[#6B4A2E] dark:bg-[#3F2B20] dark:text-[#DFC5A6]">
                                Recogida {idx + 1} (migrada)
                              </span>
                            )}
                          </div>
                          <p className="mt-0.5 text-[11px] text-[#6B4A2E] dark:text-[#DFC5A6]">
                            {r.autor} ·{' '}
                            {inlineClasTotal > 0
                              ? `Clasificada (${formatInteger(inlineClasTotal)} h.)`
                              : 'Sin clasificar'}
                            {r.verificadoNota
                              ? ` · Confirmada: ${r.verificadoNota}`
                              : ''}
                          </p>
                        </div>

                        {editable && (
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => openEditRecogidaModal(r)}
                              className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-full border border-[#DCC3A1] bg-[#FFFDF7] text-[#3B2314] hover:bg-[#F7EBD5] dark:border-[#5C402D] dark:bg-[#33231A] dark:text-[#FFF4E2]"
                              aria-label="Editar recogida"
                            >
                              <Edit3 className="h-4 w-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setDeleteRecogidaTarget(r)}
                              className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-full border border-[#C8372D]/35 bg-[#FFFDF7] text-[#C8372D] hover:bg-[#FCE8E6] dark:border-[#E66358]/40 dark:bg-[#33231A] dark:text-[#E66358]"
                              aria-label="Eliminar recogida"
                            >
                              <Trash2 className="h-4 w-4" />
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
            <div className="mt-3 border-t border-[#E8D6BC] pt-3 dark:border-[#5C402D]">
              <button
                type="button"
                onClick={() => setShowClasificacion((v) => !v)}
                className="flex min-h-[44px] w-full items-center justify-between text-left text-sm font-bold text-[#3B2314] dark:text-[#FFF4E2]"
              >
                <span>
                  Clasificar huevos del día (AAAA a Congolo, revoltura)
                  {totalHuevosDia > 0 && (
                    <span className="ml-2 text-xs font-semibold text-[#6B4A2E] dark:text-[#DFC5A6]">
                      · Sin clasificar:{' '}
                      {formatInteger(
                        Math.max(0, clasifPreview.sinClasificar ?? totalHuevosDia)
                      )}{' '}
                      h.
                    </span>
                  )}
                </span>
                {showClasificacion ? (
                  <ChevronUp className="h-5 w-5" strokeWidth={2.25} />
                ) : (
                  <ChevronDown className="h-5 w-5" strokeWidth={2.25} />
                )}
              </button>

              {showClasificacion && (
                <form onSubmit={handleSaveClasificacionDia} className="mt-3 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-[#FFF8EC] px-3 py-2 text-xs dark:bg-[#241710]">
                    <span>
                      Total clasificado:{' '}
                      <strong className="tabular-nums-mono">
                        {formatInteger(clasifPreview.totalProcesado)} h.
                      </strong>
                      {inlineClasifSumDia > 0 && (
                        <span className="ml-1 text-[#6B4A2E] dark:text-[#DFC5A6]">
                          (incluye {formatInteger(inlineClasifSumDia)} en recogidas)
                        </span>
                      )}
                    </span>
                    <span>
                      Sin clasificar:{' '}
                      <strong className="tabular-nums-mono">
                        {clasifPreview.sinClasificar !== null
                          ? `${formatInteger(clasifPreview.sinClasificar)} h.`
                          : '-'}
                      </strong>
                    </span>
                    <span>
                      Peso prom.:{' '}
                      <strong className="tabular-nums-mono">
                        {clasifPreview.pesoPromedioHuevoG !== null
                          ? `${formatNumber(clasifPreview.pesoPromedioHuevoG, 2)} g`
                          : '-'}
                      </strong>
                    </span>
                  </div>

                  {clasifPreview.alertaNegativo && (
                    <div className="flex items-start gap-2 rounded-2xl border border-[#C8372D] bg-[#FDECEA] p-3 text-xs font-bold text-[#6A1B16] dark:border-[#E66358] dark:bg-[#49201C] dark:text-[#FFDAD6]">
                      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                      <span>
                        Alerta: el total clasificado supera los huevos recogidos del día.
                      </span>
                    </div>
                  )}

                  {effectiveClasMergedDay && inlineClasifSumDia > 0 && (
                    <p className="text-[11px] text-[#6B4A2E] dark:text-[#DFC5A6]">
                      Los campos de abajo suman a lo ya clasificado dentro de las recogidas.
                    </p>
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
                            value={clasifDraft[cat.key]}
                            onChange={(e) =>
                              setClasifDraft((p) => ({ ...p, [cat.key]: e.target.value }))
                            }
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
                            value={clasifDraft[cat.key]}
                            onChange={(e) =>
                              setClasifDraft((p) => ({ ...p, [cat.key]: e.target.value }))
                            }
                            className={`${FARM_UI.input} font-bold tabular-nums-mono`}
                          />
                        </div>
                      ))}
                    </div>
                  </div>

                  {clasifSavedMsg && (
                    <p className="text-xs font-bold text-[#3F6B23] dark:text-[#82B95C]">
                      {clasifSavedMsg}
                    </p>
                  )}

                  <button type="submit" className={`${FARM_UI.btnPrimary} min-h-[48px] w-full text-sm`}>
                    <Save className="h-4 w-4" />
                    Guardar clasificación del día
                  </button>
                </form>
              )}
            </div>
          </>
        ) : (
          <p className="mt-2 text-sm text-[#6B4A2E] dark:text-[#DFC5A6]">
            El lote está en etapa de Levante (Semana {semana}). Las recogidas de huevo se habilitan
            desde la semana 19.
          </p>
        )}
      </section>

      {/* ========================================================================
          PARTE B: ALIMENTO Y AGUA DEL DÍA (UNA SOLA VEZ POR LOTE Y DÍA)
      ======================================================================== */}
      <section id="alimento-dia" className={`${FARM_UI.card} p-4`}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-base font-extrabold text-[#3B2314] dark:text-[#FFF4E2]">
              B. Alimento y agua del día
            </h2>
            <p className="text-xs text-[#6B4A2E] dark:text-[#DFC5A6]">
              Un solo registro diario por lote; editar actualiza el saldo sin duplicar el descuento
            </p>
          </div>
          {(!existingAlimentoDia || editingAlimento) && (
            <div className="inline-flex rounded-full border border-[#DCC3A1] bg-[#FFF8EC] p-1 dark:border-[#5C402D] dark:bg-[#241710]">
              <button
                type="button"
                onClick={() => setAlimModo('bultos')}
                className={`min-h-[38px] rounded-full px-3.5 text-xs font-bold ${
                  alimModo === 'bultos'
                    ? 'bg-[#C8372D] text-white'
                    : 'text-[#6B4A2E] dark:text-[#DFC5A6]'
                }`}
              >
                Bultos
              </button>
              <button
                type="button"
                onClick={() => setAlimModo('kg')}
                className={`min-h-[38px] rounded-full px-3.5 text-xs font-bold ${
                  alimModo === 'kg'
                    ? 'bg-[#C8372D] text-white'
                    : 'text-[#6B4A2E] dark:text-[#DFC5A6]'
                }`}
              >
                Kilos
              </button>
            </div>
          )}
        </div>

        {existingAlimentoDia && !editingAlimento ? (
          <div className="mt-3 rounded-2xl border border-[#5B8C3A]/50 bg-[#EDF5E6] p-4 dark:border-[#82B95C]/45 dark:bg-[#233818]">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="flex items-center gap-1.5 text-sm font-extrabold text-[#2A4B16] dark:text-[#B9E29A]">
                  <CheckCircle2 className="h-4 w-4 shrink-0" />
                  Alimento de hoy registrado: {formatNumber(alimBultosDisplay, 2)} bultos (
                  {existingAlimentoDia.hora}, {existingAlimentoDia.autor})
                </p>
                <p className="mt-1 text-xs text-[#3B2314] tabular-nums-mono dark:text-[#FFF4E2]">
                  {selectedProducto ? `${selectedProducto.nombre} · ` : ''}
                  {formatNumber(alimKgDisplay, 1)} kg · Agua:{' '}
                  {formatNumber(existingAlimentoDia.litrosAgua, 0)} L
                </p>
                {existingAlimentoDia.observaciones && (
                  <p className="mt-1 text-xs text-[#6B4A2E] dark:text-[#DFC5A6]">
                    Obs.: {existingAlimentoDia.observaciones}
                  </p>
                )}
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setEditingAlimento(true)}
                  className={`${FARM_UI.btnSecondary} !min-h-[42px] px-4 text-xs`}
                >
                  <Edit3 className="h-3.5 w-3.5" />
                  Editar
                </button>
                {isAdmin && onDeleteAlimentoDia && (
                  <button
                    type="button"
                    onClick={() => setDeleteAlimConfirm(true)}
                    className="inline-flex min-h-[42px] min-w-[42px] items-center justify-center rounded-full border border-[#C8372D]/40 text-[#C8372D] hover:bg-[#FCE8E6] dark:border-[#E66358]/40 dark:text-[#FF8A80] dark:hover:bg-[#4A221F]"
                    aria-label="Eliminar registro de alimento y agua"
                  >
                    <Trash2 className="h-4 w-4" strokeWidth={2.25} />
                  </button>
                )}
              </div>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmitAlimento} className="mt-3 space-y-3">
            {/* Selector de producto y saldo disponible */}
            <div className="rounded-2xl border border-[#DCC3A1] bg-[#FFF8EC] p-3 dark:border-[#5C402D] dark:bg-[#241710]">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="text-xs font-bold text-[#6B4A2E] dark:text-[#DFC5A6]">
                  Concentrado de Bodega:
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
                    setAlimProdId(e.target.value);
                    setBlockedConcentradoProdId(null);
                    setAlimError(null);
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
                  <span className="font-bold">No hay productos en la Bodega de concentrado.</span>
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

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <StepperNumberInput
                label={`Consumo (${alimModo === 'bultos' ? 'bultos' : 'kg'})`}
                value={alimCantidad}
                onChange={(v) => {
                  setAlimCantidad(v);
                  setAlimError(null);
                }}
                step={alimModo === 'bultos' ? 0.5 : 5}
                allowDecimal
                helperText={`Equivalente: ${formatNumber(alimKgPreview, 1)} kg (${kgPorBulto} kg/bulto)`}
              />

              <StepperNumberInput
                label="Agua bebida (litros)"
                value={alimAgua}
                onChange={setAlimAgua}
                step={10}
                allowDecimal
              />
            </div>

            <input
              type="text"
              value={alimObs}
              onChange={(e) => setAlimObs(e.target.value)}
              placeholder="Observaciones de alimento o agua (opcional)"
              className={`${FARM_UI.input} !text-sm`}
            />

            {alimError && (
              <div className="space-y-2 rounded-2xl border border-[#C8372D] bg-[#FDECEA] p-3 text-xs font-bold text-[#6A1B16] dark:border-[#E66358] dark:bg-[#49201C] dark:text-[#FFDAD6]">
                <div className="flex items-start gap-2">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{alimError}</span>
                </div>
                {blockedConcentradoProdId && (
                  <button
                    type="button"
                    onClick={() => onOpenNuevaEntradaConcentrado(blockedConcentradoProdId)}
                    className="inline-flex min-h-[38px] items-center gap-1.5 rounded-full bg-[#3F6B23] px-3.5 text-xs font-bold text-white"
                  >
                    <PackagePlus className="h-3.5 w-3.5" />
                    Registrar entrada de concentrado ahora
                  </button>
                )}
              </div>
            )}

            {alimSavedMsg && (
              <p className="text-xs font-bold text-[#3F6B23] dark:text-[#82B95C]">{alimSavedMsg}</p>
            )}

            <div className="flex flex-wrap gap-2">
              <button
                type="submit"
                className={`${FARM_UI.btnPrimary} min-h-[48px] flex-1 text-sm`}
              >
                <Save className="h-4 w-4" />
                {existingAlimentoDia ? 'Guardar cambios de alimento' : 'Guardar alimento y agua'}
              </button>
              {existingAlimentoDia && (
                <button
                  type="button"
                  onClick={() => setEditingAlimento(false)}
                  className={`${FARM_UI.btnSecondary} min-h-[48px] px-4 text-sm`}
                >
                  Cancelar
                </button>
              )}
            </div>
          </form>
        )}
      </section>

      {/* ========================================================================
          PARTE C: AVES (MORTALIDAD, SELECCIÓN Y PESAJE)
      ======================================================================== */}
      <section className={`${FARM_UI.card} p-4`}>
        <form onSubmit={handleSubmitAves} className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-base font-extrabold text-[#3B2314] dark:text-[#FFF4E2]">
                C. Aves (mortalidad y selección)
              </h2>
              <p className="text-xs text-[#6B4A2E] dark:text-[#DFC5A6]">
                Aves disponibles al inicio del día: {formatInteger(saldoPrevioAves)}
              </p>
            </div>
            {isAdmin && existingAvesDia && onDeleteAvesDia && (
              <button
                type="button"
                onClick={() => setDeleteAvesConfirm(true)}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full border border-[#C8372D]/40 px-3 text-xs font-bold text-[#C8372D] hover:bg-[#FCE8E6] dark:border-[#E66358]/40 dark:text-[#FF8A80] dark:hover:bg-[#4A221F]"
                aria-label="Eliminar registro de aves del día"
              >
                <Trash2 className="h-3.5 w-3.5" strokeWidth={2.25} />
                Borrar
              </button>
            )}
          </div>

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

          <div className="border-t border-[#E8D6BC] pt-3 dark:border-[#5C402D]">
            <button
              type="button"
              onClick={() => setShowExtrasAves((v) => !v)}
              className="flex min-h-[44px] w-full items-center justify-between text-left text-sm font-semibold text-[#6B4A2E] dark:text-[#DFC5A6]"
            >
              <span>Pesaje semanal o venta de gallina de descarte (opcional)</span>
              {showExtrasAves ? (
                <ChevronUp className="h-4 w-4" strokeWidth={2.25} />
              ) : (
                <ChevronDown className="h-4 w-4" strokeWidth={2.25} />
              )}
            </button>

            {showExtrasAves && (
              <div className="mt-3 space-y-3">
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="block text-sm font-bold text-[#3B2314] dark:text-[#FFF4E2]">
                      Peso muestra ave (g)
                    </label>
                    <input
                      type="number"
                      inputMode="decimal"
                      min={0}
                      value={avesPeso}
                      onChange={(e) => setAvesPeso(e.target.value)}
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
                      value={avesUnif}
                      onChange={(e) => setAvesUnif(e.target.value)}
                      placeholder="Opcional"
                      className={`${FARM_UI.input} mt-1.5 tabular-nums-mono`}
                    />
                  </div>
                </div>

                {esProduccion && (
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                    <StepperNumberInput
                      label="Descarte vendidas"
                      value={avesDescarteCant}
                      onChange={setAvesDescarteCant}
                      step={1}
                    />
                    <div>
                      <label className="block text-sm font-bold text-[#3B2314] dark:text-[#FFF4E2]">
                        Precio c/u (COP)
                      </label>
                      <input
                        type="number"
                        inputMode="numeric"
                        min={0}
                        value={avesDescartePrecio}
                        onChange={(e) => setAvesDescartePrecio(e.target.value)}
                        className={`${FARM_UI.input} mt-1.5 tabular-nums-mono`}
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-bold text-[#3B2314] dark:text-[#FFF4E2]">
                        Comprador
                      </label>
                      <input
                        type="text"
                        value={avesDescarteComprador}
                        onChange={(e) => setAvesDescarteComprador(e.target.value)}
                        placeholder="Opcional"
                        className={`${FARM_UI.input} mt-1.5`}
                      />
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>

          <input
            type="text"
            value={avesObs}
            onChange={(e) => setAvesObs(e.target.value)}
            placeholder="Novedades de mortalidad o manejo de aves (opcional)"
            className={`${FARM_UI.input} !text-sm`}
          />

          {avesError && (
            <div className="flex items-start gap-2 rounded-2xl border border-[#C8372D] bg-[#FDECEA] p-3 text-xs font-bold text-[#6A1B16] dark:border-[#E66358] dark:bg-[#49201C] dark:text-[#FFDAD6]">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{avesError}</span>
            </div>
          )}

          {avesSavedMsg && (
            <p className="text-xs font-bold text-[#3F6B23] dark:text-[#82B95C]">{avesSavedMsg}</p>
          )}

          <button type="submit" className={`${FARM_UI.btnPrimary} min-h-[48px] w-full text-sm`}>
            <Save className="h-4 w-4" />
            Guardar aves
          </button>
        </form>
      </section>

      {/* Ventas y otras salidas del día */}
      {(() => {
        const ventasDelDia = ventasHuevo.filter(
          (v) => !v.eliminadoEn && v.estado !== 'anulada' && v.fecha === fecha
        );
        const otrasDelDia = otrasSalidasHuevo.filter((o) => !o.eliminadoEn && o.fecha === fecha);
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
                  <div key={o.id} className="flex items-center justify-between gap-2 py-2.5">
                    <span>
                      Otra salida ({o.motivo}) · {getCalidadLabel(o.calidad)}
                    </span>
                    <div className="flex items-center gap-2">
                      <span className="font-bold tabular-nums-mono">
                        {formatInteger(o.cantidadHuevos)} huevos
                      </span>
                      {isAdmin && onDeleteOtraSalida && (
                        <button
                          type="button"
                          onClick={() => setDeleteOtraSalidaTarget(o)}
                          className="inline-flex min-h-[34px] min-w-[34px] items-center justify-center rounded-full text-[#C8372D] hover:bg-[#FCE8E6] dark:text-[#E66358] dark:hover:bg-[#4A221F]"
                          aria-label="Eliminar otra salida"
                        >
                          <Trash2 className="h-3.5 w-3.5" strokeWidth={2.25} />
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        );
      })()}

      {/* Indicadores instantáneos del día */}
      <section className={`${FARM_UI.cardSoft} p-4`}>
        <h3 className="font-display text-sm font-extrabold text-[#3B2314] dark:text-[#FFF4E2]">
          Resumen en vivo ({formatDateCO(fecha)})
        </h3>
        <div className="mt-2.5 grid grid-cols-1 gap-2.5 sm:grid-cols-3">
          <div className="rounded-2xl border border-[#DCC3A1] bg-[#FFFDF7] p-3 dark:border-[#5C402D] dark:bg-[#33231A]">
            <p className="text-xs font-semibold text-[#6B4A2E] dark:text-[#DFC5A6]">
              % Producción {esProduccion && !diaCerrado ? '(parcial)' : ''}
            </p>
            <p className="font-display mt-1 tabular-nums-mono text-xl font-extrabold text-[#3B2314] dark:text-[#FFF4E2]">
              {esProduccion ? formatPercent(pctProduccionDia, 1) : 'Levante'}
            </p>
            {esProduccion && (
              <div className="mt-1 flex items-center justify-between text-xs">
                <span className="text-[#6B4A2E] dark:text-[#DFC5A6]">
                  Guía: {formatPercent(guiaProd?.pctProduccion ?? null, 1)}
                </span>
                <TrafficBadge
                  {...evaluateTrafficLight(pctProduccionDia, guiaProd?.pctProduccion ?? null, false)}
                  compact
                />
              </div>
            )}
          </div>

          <div className="rounded-2xl border border-[#DCC3A1] bg-[#FFFDF7] p-3 dark:border-[#5C402D] dark:bg-[#33231A]">
            <p className="text-xs font-semibold text-[#6B4A2E] dark:text-[#DFC5A6]">
              Alimento por ave
            </p>
            <p className="font-display mt-1 tabular-nums-mono text-xl font-extrabold text-[#3B2314] dark:text-[#FFF4E2]">
              {gAveDiaHoy !== null ? `${formatNumber(gAveDiaHoy, 1)} g` : '-'}
            </p>
            <div className="mt-1 flex items-center justify-between text-xs">
              <span className="text-[#6B4A2E] dark:text-[#DFC5A6]">
                Guía:{' '}
                {(esProduccion ? guiaProd?.consumoGAveDia : guiaLev?.consumoGAveDia) !== undefined
                  ? `${formatNumber(
                      (esProduccion ? guiaProd?.consumoGAveDia : guiaLev?.consumoGAveDia) ?? 0,
                      1
                    )} g`
                  : '-'}
              </span>
              <TrafficBadge
                {...evaluateTrafficLight(
                  gAveDiaHoy,
                  (esProduccion ? guiaProd?.consumoGAveDia : guiaLev?.consumoGAveDia) ?? null,
                  false
                )}
                compact
              />
            </div>
          </div>

          <div className="rounded-2xl border border-[#DCC3A1] bg-[#FFFDF7] p-3 dark:border-[#5C402D] dark:bg-[#33231A]">
            <p className="text-xs font-semibold text-[#6B4A2E] dark:text-[#DFC5A6]">
              Saldo de aves
            </p>
            <p className="font-display mt-1 tabular-nums-mono text-xl font-extrabold text-[#3B2314] dark:text-[#FFF4E2]">
              {formatInteger(avesVivasDia)}
            </p>
            <p className="mt-1 text-xs text-[#6B4A2E] dark:text-[#DFC5A6]">
              Aves vivas del lote
            </p>
          </div>
        </div>
      </section>

      {/* ========================================================================
          MODAL + NUEVA RECOGIDA (sin alimento nunca dentro)
      ======================================================================== */}
      {showRecogidaModal && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-[#241710]/65 p-0 backdrop-blur-[2px] sm:items-center sm:p-4"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleSubmitRecogida}
            className="max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-t-[28px] border border-[#DCC3A1] bg-[#FFFDF7] p-5 shadow-xl sm:rounded-[28px] dark:border-[#5C402D] dark:bg-[#33231A]"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[#F2A81D] text-[#3B2314]">
                  <Egg className="h-5 w-5" strokeWidth={2.25} />
                </div>
                <div>
                  <h3 className="font-display text-base font-extrabold text-[#3B2314] dark:text-[#FFF4E2]">
                    {editingRecogida ? 'Editar recogida' : 'Nueva recogida de huevo'}
                  </h3>
                  <p className="text-[11px] text-[#6B4A2E] dark:text-[#DFC5A6]">
                    {formatDateCO(fecha)} · Registra: {activeUser.nombre}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowRecogidaModal(false)}
                className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full text-[#6B4A2E] hover:bg-[#F7EBD5] dark:text-[#DFC5A6] dark:hover:bg-[#3F2B20]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-4 space-y-3.5">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-bold text-[#6B4A2E] dark:text-[#DFC5A6]">
                    Lote (Galpón)
                  </label>
                  <select
                    value={recLoteId}
                    onChange={(e) => setRecLoteId(e.target.value)}
                    disabled={Boolean(editingRecogida)}
                    className={`${FARM_UI.input} mt-1 !min-h-[46px] !text-sm font-bold disabled:opacity-70`}
                  >
                    {lotes.map((l) => (
                      <option key={l.id} value={l.id}>
                        {l.numeroLote} · Galpón {l.numeroGalpon}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-[#6B4A2E] dark:text-[#DFC5A6]">
                    Hora de recogida
                  </label>
                  <input
                    type="time"
                    value={recHora}
                    onChange={(e) => setRecHora(e.target.value)}
                    className={`${FARM_UI.input} mt-1 !min-h-[46px] !text-sm font-bold tabular-nums-mono`}
                  />
                </div>
              </div>

              <StepperNumberInput
                label="Huevos recogidos en esta tanda"
                value={recCantidad}
                onChange={(v) => {
                  setRecCantidad(v);
                  setRecError(null);
                }}
                step={30}
                helperText={`Aves vivas del galpón: ${formatInteger(recModalAvesVivas)}`}
              />

              {/* Aviso preventivo en vivo si supera 100 % de aves vivas */}
              {Number(recCantidad || 0) > recModalAvesVivas && recModalAvesVivas > 0 && (
                <div className="flex items-start gap-2 rounded-2xl border border-[#F2A81D] bg-[#FEF4DA] p-3 text-xs font-bold text-[#6B4200] dark:border-[#F7BC46] dark:bg-[#473317] dark:text-[#FCE09A]">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>
                    Aviso: esta recogida supera las aves vivas ({formatInteger(recModalAvesVivas)}).
                    Si guardas así, quedará marcada &ldquo;Por verificar&rdquo;.
                  </span>
                </div>
              )}

              {/* Clasificación opcional dentro de la recogida */}
              <div className="rounded-2xl border border-[#E5D1B3] bg-[#FFF8EC]/70 p-3 dark:border-[#5C402D] dark:bg-[#241710]">
                <button
                  type="button"
                  onClick={() => setRecShowClasif((v) => !v)}
                  className="flex min-h-[40px] w-full items-center justify-between text-left text-xs font-extrabold text-[#3B2314] dark:text-[#FFF4E2]"
                >
                  <span>Clasificación por calidad ahora (opcional)</span>
                  {recShowClasif ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
                </button>
                {!recShowClasif ? (
                  <p className="mt-1 text-[11px] text-[#6B4A2E] dark:text-[#DFC5A6]">
                    Si no clasificas aquí, estos huevos entran a Bodega hoy como &ldquo;Sin clasificar&rdquo; para clasificarlos después.
                  </p>
                ) : (
                  <div className="mt-2.5 space-y-3">
                    <p className="text-[11px] font-bold text-[#6B4A2E] dark:text-[#DFC5A6]">
                      Clasificados aquí: {formatInteger(recModalTotalClasif)} /{' '}
                      {formatInteger(Number(recCantidad || 0))} h.
                    </p>
                    <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                      {TODAS_CATEGORIAS_HUEVO.map((cat) => (
                        <div key={cat.key} className="space-y-1">
                          <QualityEggChip calidad={cat.key} compact />
                          <input
                            type="number"
                            inputMode="numeric"
                            min={0}
                            value={recClasif[cat.key]}
                            onChange={(e) =>
                              setRecClasif((p) => ({ ...p, [cat.key]: e.target.value }))
                            }
                            className={`${FARM_UI.input} !min-h-[40px] !text-xs font-bold tabular-nums-mono`}
                          />
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {recError && (
                <div className="flex items-start gap-2 rounded-2xl border border-[#C8372D] bg-[#FDECEA] p-3 text-xs font-bold text-[#6A1B16] dark:border-[#E66358] dark:bg-[#49201C] dark:text-[#FFDAD6]">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{recError}</span>
                </div>
              )}

              <button type="submit" className={`${FARM_UI.btnPrimary} min-h-[50px] w-full text-sm`}>
                <Save className="h-4 w-4" />
                {editingRecogida ? 'Guardar cambios de recogida' : 'Guardar recogida'}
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
        title="Eliminar otra salida"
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
