import React, { useEffect, useMemo, useState } from 'react';
import { ArrowUpRight, Banknote, FileSpreadsheet, Lock } from 'lucide-react';
import { FARM_UI } from '../../theme/farmTheme';
import {
  CategoriaGastoConfig,
  ClienteHuevo,
  CobroAbono,
  CostoLevanteSemana,
  CostoProduccionSemana,
  CostosParametros,
  GastoGeneral,
  GastoRecurrente,
  HistorialCambio,
  Lote,
  MetodoCosteoHuevo,
  OtraSalidaHuevo,
  PrecioCalidadHuevo,
  RegistroDiarioLevante,
  RegistroDiarioProduccion,
  UserProfile,
  VentaHuevo,
  VentaLoteAsignacion,
  VentaSemanal,
} from '../../types/farm';
import {
  CarteraClienteResumen,
  CostoLevanteCalculado,
  CostoProduccionCalculado,
  formatRegistroAutoria,
  getCalidadLabel,
  ProduccionDiaCalculado,
  RUBROS_PRODUCCION_KEYS,
  RUBROS_PRODUCCION_LABELS,
  VentaHuevoCalculada,
  VentaSemanaResumen,
} from '../../utils/calculations';
import { formatCOP, formatDateCO, formatInteger, formatNumber, formatPercent } from '../../utils/formatters';
import { nextHlc } from '../../utils/hlc';
import { HenNestIllustration } from '../ui/FarmIllustrations';
import { HorizontalScrollTable } from '../ui/HorizontalScrollTable';
import { HelpButton } from '../ui/TutorialModal';
import { CobrosView } from './CobrosView';
import { GastosView } from './GastosView';
import { PreciosView } from './PreciosView';
import { VentasResumenView } from './VentasResumenView';

interface MoneyViewProps {
  lote: Lote;
  lotes: Lote[];
  granjaId: string;
  dispositivoId: string;
  activeUser: UserProfile;
  costosLevanteCalculados: CostoLevanteCalculado[];
  costosLevanteManual: CostoLevanteSemana[];
  valorPollonaCOP: number;
  costosProduccionCalculados: CostoProduccionCalculado[];
  costosProduccionManual: CostoProduccionSemana[];
  ventasYBalance: VentaSemanaResumen[];
  produccionDias: ProduccionDiaCalculado[];
  allLevanteRaw: RegistroDiarioLevante[];
  allProduccionRaw: RegistroDiarioProduccion[];
  costosParametros: CostosParametros;
  ventasHuevo: VentaHuevo[];
  cobrosAbono: CobroAbono[];
  clientesHuevo: ClienteHuevo[];
  preciosCalidad: PrecioCalidadHuevo[];
  otrasSalidasHuevo: OtraSalidaHuevo[];
  diasAlertaCobro: number;
  huevosPorPanal?: number;
  metodoCosteoHuevo?: MetodoCosteoHuevo;
  farmWeightedAvgCostCOP?: number | null;
  asignacionesPorVentaId?: Record<string, VentaLoteAsignacion[]>;
  nextReciboPreview?: string;
  serieDispositivo?: string;
  gastosGenerales: GastoGeneral[];
  gastosRecurrentes: GastoRecurrente[];
  categoriasGastoConfig: CategoriaGastoConfig[];
  historialPorRegistro?: Record<string, HistorialCambio[]>;
  initialTab?:
    | 'ventas'
    | 'cobros'
    | 'precios'
    | 'gastos'
    | 'costos_prod'
    | 'costos_lev'
    | 'parametros';
  onSaveCostoLevante: (rec: CostoLevanteSemana) => void;
  onSaveCostoProduccion: (rec: CostoProduccionSemana) => void;
  onSaveVentaSemanal: (rec: VentaSemanal) => void;
  onUpdateCostosParametros: (next: CostosParametros) => void;
  onUpdateDiasAlertaCobro: (dias: number) => void;
  onSavePrecioCalidad: (rec: PrecioCalidadHuevo) => Promise<void>;
  onSavePreciosBulk: (recs: PrecioCalidadHuevo[]) => Promise<void>;
  onSaveCliente: (cli: ClienteHuevo) => Promise<void>;
  onDeletePrecioCalidad: (id: string) => Promise<void>;
  onSaveAbono: (abono: CobroAbono, ventaCalc?: VentaHuevoCalculada) => Promise<void>;
  onDeleteAbono: (id: string) => Promise<void>;
  onOpenFactura: (ventaId: string) => void;
  onShareFacturaPng: (vc: VentaHuevoCalculada) => void;
  onShareAbonoPng: (vc: VentaHuevoCalculada, abono: CobroAbono) => void;
  onShareEstadoCuenta: (cli: CarteraClienteResumen) => void;
  onReabrirFactura: (ventaId: string, motivo: string) => Promise<void>;
  onOpenNuevoGasto: (editing?: GastoGeneral | null, fromRecurrente?: GastoRecurrente | null) => void;
  onDeleteGasto: (id: string) => void;
  onAprobarGasto: (gasto: GastoGeneral) => Promise<void>;
  onToggleRecurrente: (rec: GastoRecurrente) => Promise<void>;
  onDeleteRecurrente: (id: string) => void;
  onOpenNuevaVenta: () => void;
  onOpenOtraSalida: () => void;
  onDownloadExcel: () => void;
  onCompletarValorVenta?: (venta: VentaHuevo) => void;
  onDeleteOtraSalida?: (id: string) => void;
  onOpenUserSwitch?: () => void;
}

export const MoneyView: React.FC<MoneyViewProps> = ({
  lote,
  lotes,
  granjaId,
  dispositivoId,
  activeUser,
  costosLevanteCalculados,
  costosLevanteManual,
  valorPollonaCOP,
  costosProduccionCalculados,
  costosProduccionManual,
  ventasYBalance,
  produccionDias,
  allLevanteRaw,
  allProduccionRaw,
  costosParametros,
  ventasHuevo,
  cobrosAbono,
  clientesHuevo,
  preciosCalidad,
  otrasSalidasHuevo,
  diasAlertaCobro,
  huevosPorPanal = 30,
  metodoCosteoHuevo = 'peps_lote',
  farmWeightedAvgCostCOP = null,
  asignacionesPorVentaId,
  nextReciboPreview = '01',
  serieDispositivo = '',
  gastosGenerales,
  gastosRecurrentes,
  categoriasGastoConfig,
  historialPorRegistro,
  initialTab,
  onSaveCostoLevante,
  onSaveCostoProduccion,
  onUpdateCostosParametros,
  onUpdateDiasAlertaCobro,
  onSavePrecioCalidad,
  onSavePreciosBulk,
  onSaveCliente,
  onDeletePrecioCalidad,
  onSaveAbono,
  onDeleteAbono,
  onOpenFactura,
  onShareFacturaPng,
  onShareAbonoPng,
  onShareEstadoCuenta,
  onReabrirFactura,
  onOpenNuevoGasto,
  onDeleteGasto,
  onAprobarGasto,
  onToggleRecurrente,
  onDeleteRecurrente,
  onOpenNuevaVenta,
  onOpenOtraSalida,
  onDownloadExcel,
  onCompletarValorVenta,
  onDeleteOtraSalida,
}) => {
  const [tab, setTab] = useState<
    'ventas' | 'cobros' | 'precios' | 'gastos' | 'costos_prod' | 'costos_lev' | 'parametros'
  >(initialTab ?? 'ventas');
  const [selectedWeekProd, setSelectedWeekProd] = useState<number>(
    costosProduccionCalculados.length > 0
      ? costosProduccionCalculados[costosProduccionCalculados.length - 1].semana
      : 19
  );
  const [selectedWeekLev, setSelectedWeekLev] = useState<number>(1);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);

  useEffect(() => {
    if (initialTab) {
      setTab(initialTab);
    }
  }, [initialTab]);

  const pendientesRevisionGastos = useMemo(
    () => gastosGenerales.filter((g) => !g.eliminadoEn && !g.revisadoPorAdmin).length,
    [gastosGenerales]
  );

  // Permisos: Operario solo registra despachos (cantidades) y salidas SIN ver precios, gastos, cobros, costos ni totales de dinero
  if (activeUser.rol !== 'Administrador') {
    const despachosOperario = ventasHuevo
      .filter((v) => !v.eliminadoEn && v.estado !== 'anulada')
      .sort((a, b) => b.fecha.localeCompare(a.fecha))
      .slice(0, 15);

    return (
      <div className="space-y-4">
        <div className={`${FARM_UI.card} p-5`}>
          <h1 className="font-display text-lg font-extrabold text-[#2B1D10] dark:text-[#FFF8EC]">
            Despachos y salidas de huevo
          </h1>
          <p className="mt-1 text-[13px] text-[#5E4630] dark:text-[#DFCEB4]">
            Registra entregas a clientes por cantidad y calidad, o salidas sin venta. El Administrador completará los valores.
          </p>
          <div className="mt-4 flex flex-wrap gap-3">
            <button
              type="button"
              onClick={onOpenNuevaVenta}
              className={`${FARM_UI.btnMoney} min-h-[52px] flex-1`}
            >
              <Banknote className="h-6 w-6 shrink-0" strokeWidth={2} />
              <span>Vender huevos</span>
            </button>
            <button
              type="button"
              onClick={onOpenOtraSalida}
              className={`${FARM_UI.btnMoneyOutline} min-h-[52px] flex-1`}
            >
              <ArrowUpRight className="h-6 w-6 shrink-0" strokeWidth={2} />
              <span>Salida sin venta</span>
            </button>
          </div>
        </div>

        <div className={FARM_UI.card}>
          <div className="border-b border-[#E8D9B8] px-4 py-3 text-sm font-bold dark:border-[#4A3625]">
            Últimos despachos de la granja ({despachosOperario.length})
          </div>
          {despachosOperario.length === 0 ? (
            <div className="flex flex-col items-center p-6 text-center text-[13px] text-[#5E4630] dark:text-[#DFCEB4]">
              <HenNestIllustration className="h-24 w-32" />
              <p className="mt-2 font-semibold">Aún no hay entregas registradas.</p>
            </div>
          ) : (
            <div className="divide-y divide-[#E8D9B8] px-4 dark:divide-[#4A3625]">
              {despachosOperario.map((v) => (
                <div key={v.id} className="flex items-center justify-between gap-2 py-3 text-[13px]">
                  <div className="min-w-0">
                    <p className="font-bold text-[#2B1D10] dark:text-[#FFF8EC]">
                      {formatDateCO(v.fecha)} · {v.clienteNombre}
                    </p>
                    <p className="text-[#5E4630] dark:text-[#DFCEB4]">
                      {v.items
                        .map((it) => `${getCalidadLabel(it.calidad)}: ${formatInteger(it.cantidadHuevos)} huevos`)
                        .join(' · ')}
                    </p>
                    {formatRegistroAutoria(v) && (
                      <p className={FARM_UI.helperText}>{formatRegistroAutoria(v)}</p>
                    )}
                  </div>
                  <span className="shrink-0 font-bold tabular-nums">
                    {formatInteger(v.totalHuevos)} huevos
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className={`${FARM_UI.card} p-6 text-center`}>
          <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-full bg-[#FFF1D6] text-[#8A5300] dark:bg-[#3D290D] dark:text-[#FFD27D]">
            <Lock className="h-5 w-5" strokeWidth={2} />
          </div>
          <p className="mt-3 text-sm font-bold text-[#2B1D10] dark:text-[#FFF8EC]">
            Precios, gastos, cobros, costos y balances son exclusivos del Administrador
          </p>
          <p className={`mt-1 text-[13px] ${FARM_UI.mutedText}`}>
            Los permisos se asignan según tu cuenta de Google en Más → Personas.
          </p>
        </div>
      </div>
    );
  }

  const currentProdCalc =
    costosProduccionCalculados.find((c) => c.semana === selectedWeekProd) ??
    costosProduccionCalculados[costosProduccionCalculados.length - 1] ??
    null;

  const existingProdManual = costosProduccionManual.find(
    (c) => !c.eliminadoEn && c.loteId === lote.id && c.semana === selectedWeekProd
  );

  const [prodDraft, setProdDraft] = useState<Partial<CostoProduccionSemana>>({});
  const activeProdForm = useMemo(() => {
    const base = existingProdManual;
    return {
      esMensual: prodDraft.esMensual ?? base?.esMensual ?? false,
      materiaPrima: prodDraft.materiaPrima ?? base?.materiaPrima ?? 0,
      gastosPersonal: prodDraft.gastosPersonal ?? base?.gastosPersonal ?? 0,
      honorarios: prodDraft.honorarios ?? base?.honorarios ?? 0,
      impuestos: prodDraft.impuestos ?? base?.impuestos ?? 0,
      arrendamientos: prodDraft.arrendamientos ?? base?.arrendamientos ?? 0,
      serviciosPublicos: prodDraft.serviciosPublicos ?? base?.serviciosPublicos ?? 0,
      gastosLegales: prodDraft.gastosLegales ?? base?.gastosLegales ?? 0,
      mantenimientoReparaciones:
        prodDraft.mantenimientoReparaciones ?? base?.mantenimientoReparaciones ?? 0,
      adecuacionInstalaciones:
        prodDraft.adecuacionInstalaciones ?? base?.adecuacionInstalaciones ?? 0,
      gastosViaje: prodDraft.gastosViaje ?? base?.gastosViaje ?? 0,
      depreciaciones: prodDraft.depreciaciones ?? base?.depreciaciones ?? 0,
      vacunasMedicamentos: prodDraft.vacunasMedicamentos ?? base?.vacunasMedicamentos ?? 0,
      diversos: prodDraft.diversos ?? base?.diversos ?? 0,
      observaciones: prodDraft.observaciones ?? base?.observaciones ?? '',
    };
  }, [existingProdManual, prodDraft]);

  const existingLevManual = costosLevanteManual.find(
    (c) => !c.eliminadoEn && c.loteId === lote.id && c.semana === selectedWeekLev
  );
  const [levDraft, setLevDraft] = useState<Partial<CostoLevanteSemana>>({});
  const activeLevForm = useMemo(() => {
    const base = existingLevManual;
    return {
      alistamiento: levDraft.alistamiento ?? base?.alistamiento ?? 0,
      pollitas: levDraft.pollitas ?? base?.pollitas ?? 0,
      tratamientos: levDraft.tratamientos ?? base?.tratamientos ?? 0,
      fumigacionDesinfeccion: levDraft.fumigacionDesinfeccion ?? base?.fumigacionDesinfeccion ?? 0,
      laboratorioControlInmune:
        levDraft.laboratorioControlInmune ?? base?.laboratorioControlInmune ?? 0,
      manoObraNomina: levDraft.manoObraNomina ?? base?.manoObraNomina ?? 0,
      horasExtras: levDraft.horasExtras ?? base?.horasExtras ?? 0,
      manoObraTemporal: levDraft.manoObraTemporal ?? base?.manoObraTemporal ?? 0,
      canonArriendoDepreciacion:
        levDraft.canonArriendoDepreciacion ?? base?.canonArriendoDepreciacion ?? 0,
      gasCalefaccion: levDraft.gasCalefaccion ?? base?.gasCalefaccion ?? 0,
      gastosComunes: levDraft.gastosComunes ?? base?.gastosComunes ?? 0,
      agua: levDraft.agua ?? base?.agua ?? 0,
      electricidad: levDraft.electricidad ?? base?.electricidad ?? 0,
      telefonoInternet: levDraft.telefonoInternet ?? base?.telefonoInternet ?? 0,
      varios: levDraft.varios ?? base?.varios ?? 0,
      observaciones: levDraft.observaciones ?? base?.observaciones ?? '',
    };
  }, [existingLevManual, levDraft]);

  const [paramDraft, setParamDraft] = useState<CostosParametros>({ ...costosParametros });

  const handleSaveProd = (e: React.FormEvent) => {
    e.preventDefault();
    const nowISO = new Date().toISOString();
    onSaveCostoProduccion({
      id: existingProdManual ? existingProdManual.id : crypto.randomUUID(),
      granjaId,
      dispositivoId,
      creadoEn: existingProdManual ? existingProdManual.creadoEn : nowISO,
      actualizadoEn: nextHlc(dispositivoId),
      eliminadoEn: null,
      autor: `${activeUser.nombre} (${activeUser.rol})`,
      loteId: lote.id,
      semana: selectedWeekProd,
      ...activeProdForm,
    });
    setProdDraft({});
    setSavedMsg(`Costos de producción semana ${selectedWeekProd} guardados.`);
  };

  const handleSaveLev = (e: React.FormEvent) => {
    e.preventDefault();
    const nowISO = new Date().toISOString();
    onSaveCostoLevante({
      id: existingLevManual ? existingLevManual.id : crypto.randomUUID(),
      granjaId,
      dispositivoId,
      creadoEn: existingLevManual ? existingLevManual.creadoEn : nowISO,
      actualizadoEn: nextHlc(dispositivoId),
      eliminadoEn: null,
      autor: `${activeUser.nombre} (${activeUser.rol})`,
      loteId: lote.id,
      semana: selectedWeekLev,
      ...activeLevForm,
    });
    setLevDraft({});
    setSavedMsg(`Costos de levante semana ${selectedWeekLev} guardados.`);
  };

  const totalIngresosLote = ventasYBalance.reduce((a, v) => a + v.ingresoTotalCOP, 0);
  const totalCostosProdLote = ventasYBalance.reduce((a, v) => a + v.costoProduccionCOP, 0);
  const balanceAcumLote = totalIngresosLote - totalCostosProdLote;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-xl font-extrabold text-[#2B1D10] dark:text-[#FFF8EC]">
            Dinero: Costos, Ventas y Balance
          </h1>
          <p className="text-[13px] text-[#5E4630] dark:text-[#DFCEB4]">
            Valor de la pollona (S18):{' '}
            <strong className="tabular-nums text-[#2B1D10] dark:text-[#FFF8EC]">
              {formatCOP(valorPollonaCOP)}
            </strong>{' '}
            · Balance acumulado postura:{' '}
            <strong
              className={`tabular-nums ${
                balanceAcumLote >= 0 ? 'text-[#2E7D32] dark:text-[#7CD481]' : 'text-[#B3261E] dark:text-[#F27C74]'
              }`}
            >
              {formatCOP(balanceAcumLote)}
            </strong>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={onOpenNuevaVenta}
            className={FARM_UI.btnMoney}
          >
            <Banknote className="h-6 w-6 shrink-0" strokeWidth={2} />
            <span>Vender huevos</span>
          </button>
          <button
            type="button"
            onClick={onOpenOtraSalida}
            className={FARM_UI.btnMoneyOutline}
          >
            <ArrowUpRight className="h-6 w-6 shrink-0" strokeWidth={2} />
            <span>Salida sin venta</span>
          </button>
          <button
            type="button"
            onClick={onDownloadExcel}
            className={FARM_UI.btnSecondary}
          >
            <FileSpreadsheet className="h-5 w-5 text-[#1F4A2A] dark:text-[#7CD481]" strokeWidth={2} />
            Excel
          </button>
          <HelpButton
            title="Dinero, Ventas y Costos"
            body="Registra ventas por calidad en segundos usando precios preestablecidos, controla la cartera de cobros, programa precios futuros y revisa tus costos y balances semanales."
          />
        </div>
      </div>

      {savedMsg && (
        <div className={`${FARM_UI.alertSuccess} px-4 py-3 text-sm font-bold`}>
          {savedMsg}
        </div>
      )}

      <div className="inline-flex max-w-full flex-wrap gap-1 rounded-[16px] border border-[#E8D9B8] bg-[#FFFFFF] p-1 dark:border-[#4A3625] dark:bg-[#261B12]">
        {(
          [
            ['ventas', 'Ventas'],
            ['cobros', 'Cobros'],
            ['precios', 'Precios'],
            ['gastos', 'Gastos'],
            ['costos_prod', 'Costos prod.'],
            ['costos_lev', 'Costos lev.'],
            ['parametros', 'Parámetros'],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => {
              setTab(id);
              setSavedMsg(null);
            }}
            className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-[12px] px-3.5 text-[13px] font-bold whitespace-nowrap transition-colors ${
              tab === id
                ? 'bg-[#1F4A2A] text-white dark:bg-[#2B6A3B]'
                : 'text-[#5E4630] hover:bg-[#FFF8EC] dark:text-[#DFCEB4] dark:hover:bg-[#312317]'
            }`}
          >
            {label}
            {id === 'gastos' && pendientesRevisionGastos > 0 && (
              <span
                className={`rounded-full px-2 py-0.5 text-[13px] font-extrabold ${
                  tab === 'gastos'
                    ? 'bg-white text-[#1F4A2A]'
                    : 'bg-[#F2A81D] text-[#2B1D10]'
                }`}
              >
                {pendientesRevisionGastos}
              </span>
            )}
          </button>
        ))}
      </div>

      {/* TAB 1: VENTAS Y BALANCE */}
      {tab === 'ventas' && (
        <VentasResumenView
          activeLote={lote}
          lotes={lotes}
          ventas={ventasHuevo}
          abonos={cobrosAbono}
          clientes={clientesHuevo}
          otrasSalidas={otrasSalidasHuevo}
          produccionDias={produccionDias}
          costosProduccionCalculados={costosProduccionCalculados}
          ventasYBalance={ventasYBalance}
          allProduccionRaw={allProduccionRaw}
          diasAlertaCobro={diasAlertaCobro}
          metodoCosteoHuevo={metodoCosteoHuevo}
          farmWeightedAvgCostCOP={farmWeightedAvgCostCOP}
          asignacionesPorVentaId={asignacionesPorVentaId}
          isAdmin={activeUser.rol === 'Administrador'}
          historialPorRegistro={historialPorRegistro}
          onOpenFactura={onOpenFactura}
          onShareFacturaPng={onShareFacturaPng}
          onCompletarValorVenta={onCompletarValorVenta}
          onDeleteOtraSalida={onDeleteOtraSalida}
        />
      )}

      {/* TAB 2: COBROS */}
      {tab === 'cobros' && (
        <CobrosView
          granjaId={granjaId}
          dispositivoId={dispositivoId}
          activeUser={activeUser}
          ventas={ventasHuevo}
          abonos={cobrosAbono}
          clientes={clientesHuevo}
          diasAlertaCobro={diasAlertaCobro}
          nextReciboPreview={nextReciboPreview}
          serieDispositivo={serieDispositivo}
          historialPorRegistro={historialPorRegistro}
          onUpdateDiasAlerta={onUpdateDiasAlertaCobro}
          onSaveAbono={onSaveAbono}
          onDeleteAbono={onDeleteAbono}
          onOpenFactura={onOpenFactura}
          onShareAbonoPng={onShareAbonoPng}
          onShareEstadoCuenta={onShareEstadoCuenta}
          onReabrirFactura={onReabrirFactura}
        />
      )}

      {/* TAB 3: PRECIOS */}
      {tab === 'precios' && (
        <PreciosView
          granjaId={granjaId}
          dispositivoId={dispositivoId}
          activeUser={activeUser}
          preciosCalidad={preciosCalidad}
          clientesHuevo={clientesHuevo}
          huevosPorPanal={huevosPorPanal}
          historialPorRegistro={historialPorRegistro}
          onSavePrecio={onSavePrecioCalidad}
          onSavePreciosBulk={onSavePreciosBulk}
          onSaveCliente={onSaveCliente}
          onDeletePrecio={onDeletePrecioCalidad}
        />
      )}

      {/* TAB GASTOS GENERALES */}
      {tab === 'gastos' && (
        <GastosView
          activeUser={activeUser}
          lotes={lotes}
          registrosLevante={allLevanteRaw}
          registrosProduccion={allProduccionRaw}
          gastos={gastosGenerales}
          gastosRecurrentes={gastosRecurrentes}
          ventasHuevo={ventasHuevo}
          categoriasConfig={categoriasGastoConfig}
          historialPorRegistro={historialPorRegistro}
          onOpenNuevoGasto={onOpenNuevoGasto}
          onDeleteGasto={onDeleteGasto}
          onAprobarGasto={onAprobarGasto}
          onToggleRecurrente={onToggleRecurrente}
          onDeleteRecurrente={onDeleteRecurrente}
        />
      )}

      {/* TAB 4: COSTOS PRODUCCIÓN */}
      {tab === 'costos_prod' && (
        <div className="space-y-4">
          {currentProdCalc && (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <div className={`${FARM_UI.card} p-3.5`}>
                <p className="text-[13px] font-medium text-[#5E4630] dark:text-[#DFCEB4]">Costo total S{currentProdCalc.semana}</p>
                <p className="mt-1 tabular-nums text-lg font-extrabold">{formatCOP(currentProdCalc.costoTotalSemanaCOP)}</p>
              </div>
              <div className={`${FARM_UI.card} p-3.5`}>
                <p className="text-[13px] font-medium text-[#5E4630] dark:text-[#DFCEB4]">Costo por huevo</p>
                <p className="mt-1 tabular-nums text-lg font-extrabold text-[#1F4A2A] dark:text-[#7CD481]">
                  {formatCOP(currentProdCalc.costoPorHuevoCOP)}
                </p>
              </div>
              <div className={`${FARM_UI.card} p-3.5`}>
                <p className="text-[13px] font-medium text-[#5E4630] dark:text-[#DFCEB4]">Costo por docena</p>
                <p className="mt-1 tabular-nums text-lg font-extrabold">{formatCOP(currentProdCalc.costoPorDocenaCOP)}</p>
              </div>
              <div className={`${FARM_UI.card} p-3.5`}>
                <p className="text-[13px] font-medium text-[#5E4630] dark:text-[#DFCEB4]">
                  Costo por panal ({huevosPorPanal})
                </p>
                <p className="mt-1 tabular-nums text-lg font-extrabold">
                  {formatCOP(
                    huevosPorPanal === 30
                      ? currentProdCalc.costoPorBandejaCOP
                      : currentProdCalc.costoPorHuevoCOP !== null
                      ? Math.round(currentProdCalc.costoPorHuevoCOP * huevosPorPanal)
                      : null
                  )}
                </p>
              </div>
            </div>
          )}

          <form
            onSubmit={handleSaveProd}
            className={`${FARM_UI.card} p-4`}
          >
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E8D9B8] pb-3 dark:border-[#4A3625]">
              <div className="flex items-center gap-2">
                <label className="text-sm font-bold">Semana:</label>
                <select
                  value={selectedWeekProd}
                  onChange={(e) => {
                    setSelectedWeekProd(Number(e.target.value));
                    setProdDraft({});
                  }}
                  className={`${FARM_UI.input} w-auto px-3 text-sm tabular-nums`}
                >
                  {Array.from({ length: 72 }, (_, i) => i + 19).map((w) => (
                    <option key={w} value={w}>
                      Semana {w}
                    </option>
                  ))}
                </select>
              </div>
              <label className="inline-flex min-h-[48px] cursor-pointer items-center gap-2 text-[13px] font-semibold text-[#5E4630] dark:text-[#DFCEB4]">
                <input
                  type="checkbox"
                  checked={activeProdForm.esMensual}
                  onChange={(e) => setProdDraft({ ...prodDraft, esMensual: e.target.checked })}
                  className="h-5 w-5 accent-[#1F4A2A]"
                />
                Digitar valores mensuales (convierte × 12/52)
              </label>
            </div>

            <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {(
                [
                  ['gastosPersonal', 'Gastos de personal'],
                  ['honorarios', 'Honorarios'],
                  ['impuestos', 'Impuestos'],
                  ['arrendamientos', 'Arrendamientos'],
                  ['serviciosPublicos', 'Servicios públicos'],
                  ['gastosLegales', 'Gastos legales'],
                  ['mantenimientoReparaciones', 'Mantenimiento y rep.'],
                  ['adecuacionInstalaciones', 'Adecuación instal.'],
                  ['gastosViaje', 'Gastos de viaje'],
                  ['depreciaciones', 'Depreciaciones'],
                  ['vacunasMedicamentos', 'Vacunas y medicam.'],
                  ['materiaPrima', 'Materia prima'],
                  ['diversos', 'Diversos'],
                ] as const
              ).map(([key, label]) => (
                <div key={key}>
                  <label className="block text-[13px] font-semibold text-[#5E4630] dark:text-[#DFCEB4]">
                    {label} (COP)
                  </label>
                  <input
                    type="number"
                    inputMode="numeric"
                    min={0}
                    value={activeProdForm[key]}
                    onChange={(e) =>
                      setProdDraft({ ...prodDraft, [key]: Math.max(0, Number(e.target.value)) })
                    }
                    className={`${FARM_UI.input} mt-1 tabular-nums`}
                  />
                </div>
              ))}
            </div>

            <div className="mt-4 flex justify-end">
              <button
                type="submit"
                className={FARM_UI.btnPrimary}
              >
                Guardar costos S{selectedWeekProd}
              </button>
            </div>
          </form>

          {currentProdCalc && (
            <div className={FARM_UI.card}>
              <div className="border-b border-[#E8D9B8] px-4 py-3 text-sm font-bold dark:border-[#4A3625]">
                Desglose por cuenta — Semana {currentProdCalc.semana}
              </div>
              <HorizontalScrollTable className="pt-2">
                <table className="w-full border-collapse text-left text-[13px]">
                  <thead>
                    <tr className="border-b border-[#E8D9B8] bg-[#FFFDF7] text-[#5E4630] dark:border-[#4A3625] dark:bg-[#1A120B] dark:text-[#DFCEB4]">
                      <th className="px-3 py-2.5 font-semibold">Rubro</th>
                      <th className="px-3 py-2.5 text-right font-semibold">Total COP</th>
                      <th className="px-3 py-2.5 text-right font-semibold">$/huevo</th>
                      <th className="px-3 py-2.5 text-right font-semibold">% Part.</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E8D9B8] dark:divide-[#4A3625]">
                    {RUBROS_PRODUCCION_KEYS.map((k) => (
                      <tr key={k}>
                        <td className="px-3 py-2">{RUBROS_PRODUCCION_LABELS[k]}</td>
                        <td className="px-3 py-2 text-right tabular-nums">
                          {formatCOP(currentProdCalc.rubrosCOP[k])}
                        </td>
                        <td className="px-3 py-2 text-right tabular-nums">
                          {formatNumber(currentProdCalc.costoPorHuevoRubroCOP[k], 1)}
                        </td>
                        <td className="px-3 py-2 text-right tabular-nums">
                          {formatPercent(currentProdCalc.participacionPct[k], 1)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </HorizontalScrollTable>
            </div>
          )}
        </div>
      )}

      {/* TAB 5: COSTOS LEVANTE */}
      {tab === 'costos_lev' && (
        <div className="space-y-4">
          <form
            onSubmit={handleSaveLev}
            className={`${FARM_UI.card} p-4`}
          >
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E8D9B8] pb-3 dark:border-[#4A3625]">
              <div className="flex items-center gap-2">
                <label className="text-sm font-bold">Semana levante:</label>
                <select
                  value={selectedWeekLev}
                  onChange={(e) => {
                    setSelectedWeekLev(Number(e.target.value));
                    setLevDraft({});
                  }}
                  className={`${FARM_UI.input} w-auto px-3 text-sm tabular-nums`}
                >
                  {Array.from({ length: 18 }, (_, i) => i + 1).map((w) => (
                    <option key={w} value={w}>
                      Semana {w}
                    </option>
                  ))}
                </select>
              </div>
              <span className="text-[13px] text-[#5E4630] dark:text-[#DFCEB4]">
                Alimento y vacunas se toman solos del registro diario y calendario
              </span>
            </div>

            <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {(
                [
                  ['alistamiento', 'Alistamiento'],
                  ['pollitas', 'Pollitas'],
                  ['tratamientos', 'Tratamientos'],
                  ['fumigacionDesinfeccion', 'Fumigación y desinf.'],
                  ['laboratorioControlInmune', 'Lab. y control inmune'],
                  ['manoObraNomina', 'Mano de obra nómina'],
                  ['horasExtras', 'Horas extras'],
                  ['manoObraTemporal', 'Mano de obra temporal'],
                  ['canonArriendoDepreciacion', 'Arriendo / Depreciación'],
                  ['gasCalefaccion', 'Gas / Calefacción'],
                  ['gastosComunes', 'Gastos comunes'],
                  ['agua', 'Agua'],
                  ['electricidad', 'Electricidad'],
                  ['telefonoInternet', 'Teléfono / Internet'],
                  ['varios', 'Varios'],
                ] as const
              ).map(([key, label]) => (
                <div key={key}>
                  <label className="block text-[13px] font-semibold text-[#5E4630] dark:text-[#DFCEB4]">
                    {label} (COP)
                  </label>
                  <input
                    type="number"
                    inputMode="numeric"
                    min={0}
                    value={activeLevForm[key]}
                    onChange={(e) =>
                      setLevDraft({ ...levDraft, [key]: Math.max(0, Number(e.target.value)) })
                    }
                    className={`${FARM_UI.input} mt-1 tabular-nums`}
                  />
                </div>
              ))}
            </div>

            <div className="mt-4 flex justify-end">
              <button
                type="submit"
                className={FARM_UI.btnPrimary}
              >
                Guardar levante S{selectedWeekLev}
              </button>
            </div>
          </form>

          <div className={FARM_UI.card}>
            <HorizontalScrollTable className="pt-2">
              <table className="w-full border-collapse text-left text-[13px]">
                <thead>
                  <tr className="border-b border-[#E8D9B8] bg-[#FFFDF7] text-[#5E4630] dark:border-[#4A3625] dark:bg-[#1A120B] dark:text-[#DFCEB4]">
                    <th className="px-3 py-3 font-semibold">Sem</th>
                    <th className="px-3 py-3 text-right font-semibold">Alimento</th>
                    <th className="px-3 py-3 text-right font-semibold">Vacunas</th>
                    <th className="px-3 py-3 text-right font-semibold">Total sem.</th>
                    <th className="px-3 py-3 text-right font-semibold">Valor/ave</th>
                    <th className="px-3 py-3 text-right font-semibold">Acum./ave</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E8D9B8] dark:divide-[#4A3625]">
                  {costosLevanteCalculados.map((c) => (
                    <tr key={c.semana}>
                      <td className="px-3 py-2.5 font-bold tabular-nums">S{c.semana}</td>
                      <td className="px-3 py-2.5 text-right tabular-nums">
                        {formatCOP(c.alimentoAutoCOP)}
                      </td>
                      <td className="px-3 py-2.5 text-right tabular-nums">
                        {formatCOP(c.vacunasAutoCOP)}
                      </td>
                      <td className="px-3 py-2.5 text-right font-medium tabular-nums">
                        {formatCOP(c.totalSemanaCOP)}
                      </td>
                      <td className="px-3 py-2.5 text-right tabular-nums">
                        {formatCOP(c.valorPorAveSemanaCOP)}
                      </td>
                      <td className="px-3 py-2.5 text-right font-bold tabular-nums">
                        {formatCOP(c.valorAcumuladoPorAveCOP)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </HorizontalScrollTable>
          </div>
        </div>
      )}

      {/* TAB 6: PARÁMETROS DE AMORTIZACIÓN */}
      {tab === 'parametros' && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            onUpdateCostosParametros(paramDraft);
            setSavedMsg('Parámetros de costos guardados.');
          }}
          className={`${FARM_UI.card} p-5`}
        >
          <h2 className="font-display text-base font-extrabold text-[#2B1D10] dark:text-[#FFF8EC]">
            Parámetros de amortización y costos automáticos
          </h2>
          <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-sm font-semibold text-[#5E4630] dark:text-[#DFCEB4]">
                Valor residual de la gallina (%)
              </label>
              <input
                type="number"
                inputMode="decimal"
                min={0}
                max={95}
                value={paramDraft.valorResidualPct}
                onChange={(e) =>
                  setParamDraft({ ...paramDraft, valorResidualPct: Number(e.target.value) })
                }
                className={`${FARM_UI.input} mt-1.5 tabular-nums`}
              />
            </div>
            <div>
              <label className="block text-sm font-semibold text-[#5E4630] dark:text-[#DFCEB4]">
                Semanas de amortización (vida productiva)
              </label>
              <input
                type="number"
                inputMode="numeric"
                min={10}
                max={120}
                value={paramDraft.semanasAmortizacion}
                onChange={(e) =>
                  setParamDraft({ ...paramDraft, semanasAmortizacion: Number(e.target.value) })
                }
                className={`${FARM_UI.input} mt-1.5 tabular-nums`}
              />
            </div>
            <div>
              <label className="block text-sm font-semibold text-[#5E4630] dark:text-[#DFCEB4]">
                Precio unitario de bandeja (COP)
              </label>
              <input
                type="number"
                inputMode="numeric"
                min={0}
                value={paramDraft.precioBandejaCOP}
                onChange={(e) =>
                  setParamDraft({ ...paramDraft, precioBandejaCOP: Number(e.target.value) })
                }
                className={`${FARM_UI.input} mt-1.5 tabular-nums`}
              />
            </div>
            <div>
              <label className="block text-sm font-semibold text-[#5E4630] dark:text-[#DFCEB4]">
                Precio por kg alimento por defecto (COP)
              </label>
              <input
                type="number"
                inputMode="numeric"
                min={0}
                value={paramDraft.precioKgAlimentoDefectoCOP}
                onChange={(e) =>
                  setParamDraft({
                    ...paramDraft,
                    precioKgAlimentoDefectoCOP: Number(e.target.value),
                  })
                }
                className={`${FARM_UI.input} mt-1.5 tabular-nums`}
              />
            </div>
          </div>
          <div className="mt-5 flex justify-end">
            <button type="submit" className={FARM_UI.btnPrimary}>
              Guardar parámetros
            </button>
          </div>
        </form>
      )}
    </div>
  );
};
