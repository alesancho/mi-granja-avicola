import React, { useEffect, useMemo, useState } from 'react';
import { FileSpreadsheet, Lock, Receipt, ShoppingBag } from 'lucide-react';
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
  onOpenUserSwitch: () => void;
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
  onOpenUserSwitch,
}) => {
  const [tab, setTab] = useState<
    'ventas' | 'cobros' | 'precios' | 'gastos' | 'costos_prod' | 'costos_lev' | 'parametros'
  >(initialTab ?? 'ventas');
  const [operarioSubTab, setOperarioSubTab] = useState<'despachos' | 'gastos'>(
    initialTab === 'gastos' ? 'gastos' : 'despachos'
  );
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
      if (initialTab === 'gastos') setOperarioSubTab('gastos');
    }
  }, [initialTab]);

  const pendientesRevisionGastos = useMemo(
    () => gastosGenerales.filter((g) => !g.eliminadoEn && !g.revisadoPorAdmin).length,
    [gastosGenerales]
  );

  // Permisos: Operario puede registrar venta/otra salida o gastos simples SIN ver precios, cobros, costos ni totales de dinero
  if (activeUser.rol !== 'Administrador') {
    const despachosOperario = ventasHuevo
      .filter((v) => !v.eliminadoEn && v.estado !== 'anulada')
      .sort((a, b) => b.fecha.localeCompare(a.fecha))
      .slice(0, 15);

    return (
      <div className="space-y-4">
        <div className="inline-flex rounded-full border border-[#DCC3A1] bg-[#FFFDF7] p-1 dark:border-[#5C402D] dark:bg-[#33231A]">
          <button
            type="button"
            onClick={() => setOperarioSubTab('despachos')}
            className={`inline-flex min-h-[42px] items-center gap-1.5 rounded-full px-4 text-xs font-bold transition-colors ${
              operarioSubTab === 'despachos'
                ? 'bg-[#C8372D] text-white'
                : 'text-[#6B4A2E] dark:text-[#DFC5A6]'
            }`}
          >
            <ShoppingBag className="h-4 w-4" strokeWidth={2.25} />
            Despachos
          </button>
          <button
            type="button"
            onClick={() => setOperarioSubTab('gastos')}
            className={`inline-flex min-h-[42px] items-center gap-1.5 rounded-full px-4 text-xs font-bold transition-colors ${
              operarioSubTab === 'gastos'
                ? 'bg-[#C8372D] text-white'
                : 'text-[#6B4A2E] dark:text-[#DFC5A6]'
            }`}
          >
            <Receipt className="h-4 w-4" strokeWidth={2.25} />
            Gastos
          </button>
        </div>

        {operarioSubTab === 'gastos' ? (
          <GastosView
            activeUser={activeUser}
            lotes={lotes}
            registrosLevante={allLevanteRaw}
            registrosProduccion={allProduccionRaw}
            gastos={gastosGenerales}
            gastosRecurrentes={gastosRecurrentes}
            ventasHuevo={ventasHuevo}
            categoriasConfig={categoriasGastoConfig}
            onOpenNuevoGasto={onOpenNuevoGasto}
            onDeleteGasto={onDeleteGasto}
            onAprobarGasto={onAprobarGasto}
            onToggleRecurrente={onToggleRecurrente}
            onDeleteRecurrente={onDeleteRecurrente}
          />
        ) : (
          <>
            <div className={`${FARM_UI.card} p-5`}>
              <h1 className="font-display text-lg font-extrabold text-[#3B2314] dark:text-[#FFF4E2]">
                Despachos y salidas de huevo
              </h1>
              <p className="mt-1 text-xs text-[#6B4A2E] dark:text-[#DFC5A6]">
                Registra entregas a clientes usando los precios vigentes de la granja o salidas sin venta.
              </p>
              <div className="mt-4 flex flex-wrap gap-2.5">
                <button
                  type="button"
                  onClick={onOpenNuevaVenta}
                  className={`${FARM_UI.btnPrimary} min-h-[52px] flex-1 text-base`}
                >
                  <ShoppingBag className="h-5 w-5" strokeWidth={2.25} />
                  Nueva venta
                </button>
                <button
                  type="button"
                  onClick={onOpenOtraSalida}
                  className={`${FARM_UI.btnSecondary} min-h-[52px]`}
                >
                  Otra salida
                </button>
              </div>
            </div>

            <div className={FARM_UI.card}>
              <div className="border-b border-[#DCC3A1] px-4 py-3 text-sm font-bold dark:border-[#5C402D]">
                Últimos despachos de la granja ({despachosOperario.length})
              </div>
              {despachosOperario.length === 0 ? (
                <div className="flex flex-col items-center p-6 text-center text-xs text-[#6B4A2E] dark:text-[#DFC5A6]">
                  <HenNestIllustration className="h-24 w-32" />
                  <p className="mt-2 font-semibold">Aún no hay entregas registradas.</p>
                </div>
              ) : (
                <div className="divide-y divide-[#E8D6BC] px-4 dark:divide-[#5C402D]">
                  {despachosOperario.map((v) => (
                    <div key={v.id} className="flex items-center justify-between gap-2 py-3 text-xs">
                      <div className="min-w-0">
                        <p className="font-bold text-[#3B2314] dark:text-[#FFF4E2]">
                          {formatDateCO(v.fecha)} · {v.clienteNombre}
                        </p>
                        <p className="text-[#6B4A2E] dark:text-[#DFC5A6]">
                          {v.items
                            .map((it) => `${getCalidadLabel(it.calidad)}: ${formatInteger(it.cantidadHuevos)} h.`)
                            .join(' · ')}
                        </p>
                      </div>
                      <span className="shrink-0 font-bold tabular-nums-mono">
                        {formatInteger(v.totalHuevos)} h.
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </>
        )}

        <div className={`${FARM_UI.card} p-6 text-center`}>
          <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-full bg-[#F7EBD5] text-[#6B4A2E] dark:bg-[#241710] dark:text-[#F7BC46]">
            <Lock className="h-5 w-5" strokeWidth={2.25} />
          </div>
          <p className="mt-3 text-sm font-bold text-[#3B2314] dark:text-[#FFF4E2]">
            Precios, cobros, costos y balances son exclusivos del Administrador
          </p>
          <button
            type="button"
            onClick={onOpenUserSwitch}
            className={`${FARM_UI.btnSecondary} mt-3 min-h-[44px] px-4 text-xs`}
          >
            Cambiar a Administrador con PIN
          </button>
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
          <h1 className="font-display text-xl font-extrabold text-[#3B2314] dark:text-[#FFF4E2]">
            Dinero: Costos, Ventas y Balance
          </h1>
          <p className="text-xs text-[#6B4A2E] dark:text-[#DFC5A6]">
            Valor de la pollona (S18):{' '}
            <strong className="tabular-nums-mono text-[#3B2314] dark:text-[#FFF4E2]">
              {formatCOP(valorPollonaCOP)}
            </strong>{' '}
            · Balance acumulado postura:{' '}
            <strong
              className={`tabular-nums-mono ${
                balanceAcumLote >= 0 ? 'text-[#3F6B23] dark:text-[#82B95C]' : 'text-[#C8372D] dark:text-[#E66358]'
              }`}
            >
              {formatCOP(balanceAcumLote)}
            </strong>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onOpenNuevaVenta}
            className={FARM_UI.btnPrimary}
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
            onClick={onDownloadExcel}
            className={FARM_UI.btnSecondary}
          >
            <FileSpreadsheet className="h-4 w-4 text-[#3F6B23] dark:text-[#82B95C]" strokeWidth={2.25} />
            Excel
          </button>
          <HelpButton
            title="Dinero, Ventas y Costos"
            body="Registra ventas por calidad en segundos usando precios preestablecidos, controla la cartera de cobros, programa precios futuros y revisa tus costos y balances semanales."
          />
        </div>
      </div>

      {savedMsg && (
        <div className="rounded-2xl border border-[#82B95C] bg-[#5B8C3A]/10 px-4 py-3 text-sm font-bold text-[#3F6B23] dark:border-[#5B8C3A] dark:bg-[#5B8C3A]/20 dark:text-[#B9E29C]">
          {savedMsg}
        </div>
      )}

      <div className="inline-flex flex-wrap gap-1 rounded-full border border-[#DCC3A1] bg-[#FFFDF7] p-1 dark:border-[#5C402D] dark:bg-[#33231A]">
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
            className={`inline-flex min-h-[42px] items-center gap-1.5 rounded-full px-3.5 text-xs font-bold whitespace-nowrap transition-colors ${
              tab === id
                ? 'bg-[#C8372D] text-white'
                : 'text-[#6B4A2E] hover:bg-[#F7EBD5]/70 dark:text-[#DFC5A6] dark:hover:bg-[#3F2B20]'
            }`}
          >
            {label}
            {id === 'gastos' && pendientesRevisionGastos > 0 && (
              <span
                className={`rounded-full px-1.5 py-0.5 text-[10px] font-extrabold ${
                  tab === 'gastos'
                    ? 'bg-white text-[#C8372D]'
                    : 'bg-[#F2A81D] text-[#3B2314]'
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
          onOpenFactura={onOpenFactura}
          onShareFacturaPng={onShareFacturaPng}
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
                <p className="text-xs font-medium text-[#6B4A2E] dark:text-[#DFC5A6]">Costo total S{currentProdCalc.semana}</p>
                <p className="mt-1 tabular-nums-mono text-lg font-extrabold">{formatCOP(currentProdCalc.costoTotalSemanaCOP)}</p>
              </div>
              <div className={`${FARM_UI.card} p-3.5`}>
                <p className="text-xs font-medium text-[#6B4A2E] dark:text-[#DFC5A6]">Costo por huevo</p>
                <p className="mt-1 tabular-nums-mono text-lg font-extrabold text-[#3F6B23] dark:text-[#82B95C]">
                  {formatCOP(currentProdCalc.costoPorHuevoCOP)}
                </p>
              </div>
              <div className={`${FARM_UI.card} p-3.5`}>
                <p className="text-xs font-medium text-[#6B4A2E] dark:text-[#DFC5A6]">Costo por docena</p>
                <p className="mt-1 tabular-nums-mono text-lg font-extrabold">{formatCOP(currentProdCalc.costoPorDocenaCOP)}</p>
              </div>
              <div className={`${FARM_UI.card} p-3.5`}>
                <p className="text-xs font-medium text-[#6B4A2E] dark:text-[#DFC5A6]">
                  Costo por panal ({huevosPorPanal})
                </p>
                <p className="mt-1 tabular-nums-mono text-lg font-extrabold">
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
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#DCC3A1] pb-3 dark:border-[#5C402D]">
              <div className="flex items-center gap-2">
                <label className="text-sm font-bold">Semana:</label>
                <select
                  value={selectedWeekProd}
                  onChange={(e) => {
                    setSelectedWeekProd(Number(e.target.value));
                    setProdDraft({});
                  }}
                  className={`${FARM_UI.input} w-auto px-3 text-sm tabular-nums-mono`}
                >
                  {Array.from({ length: 72 }, (_, i) => i + 19).map((w) => (
                    <option key={w} value={w}>
                      Semana {w}
                    </option>
                  ))}
                </select>
              </div>
              <label className="inline-flex min-h-[44px] cursor-pointer items-center gap-2 text-xs font-semibold text-[#6B4A2E] dark:text-[#DFC5A6]">
                <input
                  type="checkbox"
                  checked={activeProdForm.esMensual}
                  onChange={(e) => setProdDraft({ ...prodDraft, esMensual: e.target.checked })}
                  className="h-5 w-5 accent-[#C8372D]"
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
                  <label className="block text-xs font-semibold text-[#6B4A2E] dark:text-[#DFC5A6]">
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
                    className={`${FARM_UI.input} mt-1 tabular-nums-mono`}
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
              <div className="border-b border-[#DCC3A1] px-4 py-3 text-sm font-bold dark:border-[#5C402D]">
                Desglose por cuenta — Semana {currentProdCalc.semana}
              </div>
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-b border-[#DCC3A1] bg-[#FFF8EC] text-[#6B4A2E] dark:border-[#5C402D] dark:bg-[#241710] dark:text-[#DFC5A6]">
                      <th className="px-3 py-2.5 font-semibold">Rubro</th>
                      <th className="px-3 py-2.5 text-right font-semibold">Total COP</th>
                      <th className="px-3 py-2.5 text-right font-semibold">$/huevo</th>
                      <th className="px-3 py-2.5 text-right font-semibold">% Part.</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E8D6BC] dark:divide-[#5C402D]">
                    {RUBROS_PRODUCCION_KEYS.map((k) => (
                      <tr key={k}>
                        <td className="px-3 py-2">{RUBROS_PRODUCCION_LABELS[k]}</td>
                        <td className="px-3 py-2 text-right tabular-nums-mono">
                          {formatCOP(currentProdCalc.rubrosCOP[k])}
                        </td>
                        <td className="px-3 py-2 text-right tabular-nums-mono">
                          {formatNumber(currentProdCalc.costoPorHuevoRubroCOP[k], 1)}
                        </td>
                        <td className="px-3 py-2 text-right tabular-nums-mono">
                          {formatPercent(currentProdCalc.participacionPct[k], 1)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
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
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#DCC3A1] pb-3 dark:border-[#5C402D]">
              <div className="flex items-center gap-2">
                <label className="text-sm font-bold">Semana levante:</label>
                <select
                  value={selectedWeekLev}
                  onChange={(e) => {
                    setSelectedWeekLev(Number(e.target.value));
                    setLevDraft({});
                  }}
                  className={`${FARM_UI.input} w-auto px-3 text-sm tabular-nums-mono`}
                >
                  {Array.from({ length: 18 }, (_, i) => i + 1).map((w) => (
                    <option key={w} value={w}>
                      Semana {w}
                    </option>
                  ))}
                </select>
              </div>
              <span className="text-xs text-[#6B4A2E] dark:text-[#DFC5A6]">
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
                  <label className="block text-xs font-semibold text-[#6B4A2E] dark:text-[#DFC5A6]">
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
                    className={`${FARM_UI.input} mt-1 tabular-nums-mono`}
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
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-[#DCC3A1] bg-[#FFF8EC] text-[#6B4A2E] dark:border-[#5C402D] dark:bg-[#241710] dark:text-[#DFC5A6]">
                    <th className="px-3 py-3 font-semibold">Sem</th>
                    <th className="px-3 py-3 text-right font-semibold">Alimento</th>
                    <th className="px-3 py-3 text-right font-semibold">Vacunas</th>
                    <th className="px-3 py-3 text-right font-semibold">Total sem.</th>
                    <th className="px-3 py-3 text-right font-semibold">Valor/ave</th>
                    <th className="px-3 py-3 text-right font-semibold">Acum./ave</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E8D6BC] dark:divide-[#5C402D]">
                  {costosLevanteCalculados.map((c) => (
                    <tr key={c.semana}>
                      <td className="px-3 py-2.5 font-bold tabular-nums-mono">S{c.semana}</td>
                      <td className="px-3 py-2.5 text-right tabular-nums-mono">
                        {formatCOP(c.alimentoAutoCOP)}
                      </td>
                      <td className="px-3 py-2.5 text-right tabular-nums-mono">
                        {formatCOP(c.vacunasAutoCOP)}
                      </td>
                      <td className="px-3 py-2.5 text-right font-medium tabular-nums-mono">
                        {formatCOP(c.totalSemanaCOP)}
                      </td>
                      <td className="px-3 py-2.5 text-right tabular-nums-mono">
                        {formatCOP(c.valorPorAveSemanaCOP)}
                      </td>
                      <td className="px-3 py-2.5 text-right font-bold tabular-nums-mono">
                        {formatCOP(c.valorAcumuladoPorAveCOP)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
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
          <h2 className="font-display text-base font-extrabold text-[#3B2314] dark:text-[#FFF4E2]">
            Parámetros de amortización y costos automáticos
          </h2>
          <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-sm font-semibold text-[#6B4A2E] dark:text-[#DFC5A6]">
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
                className={`${FARM_UI.input} mt-1.5 tabular-nums-mono`}
              />
            </div>
            <div>
              <label className="block text-sm font-semibold text-[#6B4A2E] dark:text-[#DFC5A6]">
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
                className={`${FARM_UI.input} mt-1.5 tabular-nums-mono`}
              />
            </div>
            <div>
              <label className="block text-sm font-semibold text-[#6B4A2E] dark:text-[#DFC5A6]">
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
                className={`${FARM_UI.input} mt-1.5 tabular-nums-mono`}
              />
            </div>
            <div>
              <label className="block text-sm font-semibold text-[#6B4A2E] dark:text-[#DFC5A6]">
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
                className={`${FARM_UI.input} mt-1.5 tabular-nums-mono`}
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
