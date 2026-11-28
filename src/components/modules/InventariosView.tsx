import React, { useState } from 'react';
import { AlertTriangle, Boxes, Egg, Plus, Settings2, Trash2, Wheat } from 'lucide-react';
import { FARM_UI } from '../../theme/farmTheme';
import {
  CategoriaInventario,
  InventarioConfig,
  Lote,
  MovimientoConcentrado,
  MovimientoInventario,
  ProductoConcentrado,
  RegistroDiarioLevante,
  RegistroDiarioProduccion,
  UserProfile,
} from '../../types/farm';
import { InventarioResumen } from '../../utils/calculations';
import { formatDateCO, formatInteger, formatNumber, todayISO } from '../../utils/formatters';
import { generateUUID, nextHlc } from '../../utils/hlc';
import { ConfirmModal } from '../ui/ConfirmModal';
import { HenNestIllustration } from '../ui/FarmIllustrations';
import { HelpButton } from '../ui/TutorialModal';
import { BodegaConcentradoView } from './BodegaConcentradoView';
import { ConcentradoModalMode } from './ConcentradoMovModal';

interface InventariosViewProps {
  initialSection?: 'concentrado' | 'bandejas';
  lote: Lote;
  lotes: Lote[];
  granjaId: string;
  dispositivoId: string;
  activeUser: UserProfile;
  inventarioResumen: InventarioResumen;
  movimientos: MovimientoInventario[];
  config: InventarioConfig;
  productosConcentrado: ProductoConcentrado[];
  movimientosConcentrado: MovimientoConcentrado[];
  registrosLevante: RegistroDiarioLevante[];
  registrosProduccion: RegistroDiarioProduccion[];
  onSaveMovimiento: (rec: MovimientoInventario) => void;
  onDeleteMovimiento: (id: string) => void;
  onUpdateConfig: (next: InventarioConfig) => void;
  onSaveProductoConcentrado: (prod: ProductoConcentrado) => Promise<void>;
  onDeleteMovimientoConcentrado: (id: string) => void;
  onOpenConcentradoModal: (
    mode: ConcentradoModalMode,
    productoId?: string,
    editingMov?: MovimientoConcentrado | null
  ) => void;
  onOpenBodega?: () => void;
}

export const InventariosView: React.FC<InventariosViewProps> = ({
  initialSection = 'concentrado',
  lote,
  lotes,
  granjaId,
  dispositivoId,
  activeUser,
  inventarioResumen,
  movimientos,
  config,
  productosConcentrado,
  movimientosConcentrado,
  registrosLevante,
  registrosProduccion,
  onSaveMovimiento,
  onDeleteMovimiento,
  onUpdateConfig,
  onSaveProductoConcentrado,
  onDeleteMovimientoConcentrado,
  onOpenConcentradoModal,
  onOpenBodega,
}) => {
  const isAdmin = activeUser.rol === 'Administrador';
  const [section, setSection] = useState<'concentrado' | 'bandejas'>(initialSection);
  const [showConfig, setShowConfig] = useState(false);
  const [fecha, setFecha] = useState(todayISO());
  const [categoria, setCategoria] = useState<CategoriaInventario>('bandeja_normal');
  const [tipoMovimiento, setTipoMovimiento] = useState<'entrada' | 'otros_ingresos' | 'salida'>(
    'entrada'
  );
  const [cantidad, setCantidad] = useState('');
  const [numeroDocumento, setNumeroDocumento] = useState('');
  const [observaciones, setObservaciones] = useState('');
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [cfgDraft, setCfgDraft] = useState<InventarioConfig>(config);

  const activosLote = movimientos
    .filter((m) => !m.eliminadoEn && m.loteId === lote.id && m.categoria !== 'alimento_sacos')
    .sort((a, b) => b.fecha.localeCompare(a.fecha));

  const categoriasInsumos = Object.values(inventarioResumen.porCategoria).filter(
    (c) => c.categoria !== 'alimento_sacos'
  );
  const alertasInsumos = inventarioResumen.alertas.filter(
    (a) => a.categoria !== 'alimento_sacos'
  );

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    const cantNum = Math.max(0, Number(cantidad) || 0);
    if (cantNum <= 0) return;

    const rec: MovimientoInventario = {
      id: generateUUID(),
      granjaId,
      dispositivoId,
      creadoEn: new Date().toISOString(),
      actualizadoEn: nextHlc(dispositivoId),
      eliminadoEn: null,
      autor: `${activeUser.nombre} (${activeUser.rol})`,
      loteId: lote.id,
      fecha,
      categoria,
      tipoMovimiento,
      cantidad: cantNum,
      numeroDocumento: numeroDocumento.trim(),
      valorVentaSacosCOP: 0,
      observaciones: observaciones.trim(),
    };
    onSaveMovimiento(rec);
    setCantidad('');
    setNumeroDocumento('');
    setObservaciones('');
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-xl font-extrabold text-[#3B2314] dark:text-[#FFF4E2]">
            Inventarios de granja
          </h1>
          <p className="text-sm text-[#6B4A2E] dark:text-[#DFC5A6]">
            Bodega de concentrado (toda la granja) y bandejas / insumos por separado
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {onOpenBodega && (
            <button
              type="button"
              onClick={onOpenBodega}
              className={`${FARM_UI.btnYolk} min-h-[42px] px-3.5 text-xs`}
            >
              <Egg className="h-4 w-4" strokeWidth={2.25} />
              Ir a Bodega de huevo
            </button>
          )}
          <HelpButton
            title="Inventarios separados"
            body="La Bodega de concentrado lleva el saldo único de alimento para toda la granja y está completamente separada de la Bodega de huevo. En la pestaña Bandejas e insumos administras tus panales (30 / jumbo) y los 5 insumos de galpón."
          />
        </div>
      </div>

      {/* Selector de sección separada */}
      <div className="inline-flex flex-wrap gap-1 rounded-full border border-[#DCC3A1] bg-[#FFFDF7] p-1 dark:border-[#5C402D] dark:bg-[#33231A]">
        <button
          type="button"
          onClick={() => setSection('concentrado')}
          className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-full px-4 text-xs font-bold transition-colors ${
            section === 'concentrado'
              ? 'bg-[#3F6B23] text-white'
              : 'text-[#6B4A2E] hover:bg-[#F7EBD5]/70 dark:text-[#DFC5A6] dark:hover:bg-[#3F2B20]'
          }`}
        >
          <Wheat className="h-4 w-4" strokeWidth={2.25} />
          Bodega de concentrado
        </button>
        <button
          type="button"
          onClick={() => setSection('bandejas')}
          className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-full px-4 text-xs font-bold transition-colors ${
            section === 'bandejas'
              ? 'bg-[#C8372D] text-white'
              : 'text-[#6B4A2E] hover:bg-[#F7EBD5]/70 dark:text-[#DFC5A6] dark:hover:bg-[#3F2B20]'
          }`}
        >
          <Boxes className="h-4 w-4" strokeWidth={2.25} />
          Bandejas e insumos
          {alertasInsumos.length > 0 && (
            <span className="rounded-full bg-[#F2A81D] px-2 py-0.5 text-[10px] font-extrabold text-[#3B2314]">
              {alertasInsumos.length}
            </span>
          )}
        </button>
      </div>

      {section === 'concentrado' ? (
        <BodegaConcentradoView
          granjaId={granjaId}
          dispositivoId={dispositivoId}
          activeUser={activeUser}
          lotes={lotes}
          productos={productosConcentrado}
          movimientos={movimientosConcentrado}
          registrosLevante={registrosLevante}
          registrosProduccion={registrosProduccion}
          onSaveProducto={onSaveProductoConcentrado}
          onDeleteMovimiento={onDeleteMovimientoConcentrado}
          onOpenMovModal={onOpenConcentradoModal}
        />
      ) : (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs font-semibold text-[#6B4A2E] dark:text-[#DFC5A6]">
              Mostrando bandejas e insumos de <strong>{lote.numeroLote}</strong>
            </p>
            <button
              type="button"
              onClick={() => {
                setCfgDraft(config);
                setShowConfig((v) => !v);
              }}
              className={`${FARM_UI.btnSecondary} !min-h-[40px] !px-3.5 text-xs`}
            >
              <Settings2 className="h-4 w-4" strokeWidth={2.25} />
              Configurar bandejas / insumos
            </button>
          </div>

          {alertasInsumos.length > 0 && (
            <div className="rounded-[20px] border border-[#F2A81D] bg-[#FEF4DA] p-4 dark:border-[#F7BC46] dark:bg-[#473317]">
              <div className="flex items-start gap-2.5 text-sm text-[#3B2314] dark:text-[#FFF4E2]">
                <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-[#B87B0C] dark:text-[#F7BC46]" strokeWidth={2.25} />
                <div>
                  <p className="font-bold">Stock mínimo alcanzado</p>
                  <p className="mt-0.5 text-xs">
                    {alertasInsumos
                      .map((a) => `${a.nombre}: ${formatInteger(a.saldo)} (mín. ${a.stockMinimo})`)
                      .join(' · ')}
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* Tarjetas resumen */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {categoriasInsumos.map((cat) => (
              <div
                key={cat.categoria}
                className={`rounded-[20px] border p-4 ${
                  cat.alertaMinimo
                    ? 'border-[#F2A81D] bg-[#FEF4DA]/70 dark:border-[#F7BC46] dark:bg-[#473317]'
                    : 'border-[#DCC3A1] bg-[#FFFDF7] dark:border-[#5C402D] dark:bg-[#33231A]'
                }`}
              >
                <p className="text-xs font-bold text-[#6B4A2E] dark:text-[#DFC5A6]">{cat.nombre}</p>
                <p className="font-display mt-1 text-2xl font-extrabold text-[#3B2314] tabular-nums-mono dark:text-[#FFF4E2]">
                  {formatInteger(cat.saldo)}
                </p>
                <p className="mt-1 text-xs text-[#6B4A2E] tabular-nums-mono dark:text-[#DFC5A6]">
                  Entradas: {formatInteger(cat.entradas + cat.otrosIngresos)} · Salidas:{' '}
                  {formatInteger(cat.salidas)}
                </p>
                {cat.categoria === 'bandeja_normal' && (
                  <p className="mt-1 text-xs font-bold text-[#3F6B23] dark:text-[#82B95C]">
                    Equiv. {formatNumber(inventarioResumen.arrumesNormalesEquivalentes, 1)} arrumes (
                    {config.bandejasPorArrumeNormal} band.)
                  </p>
                )}
                {cat.categoria === 'bandeja_jumbo' && (
                  <p className="mt-1 text-xs font-bold text-[#3F6B23] dark:text-[#82B95C]">
                    Sugerencia por clasif.: {formatInteger(inventarioResumen.salidaSugeridaBandejas30)}{' '}
                    band. (30)
                  </p>
                )}
              </div>
            ))}
          </div>

          {showConfig && (
            <div className={`${FARM_UI.card} p-5`}>
              <h2 className="font-display text-base font-extrabold text-[#3B2314] dark:text-[#FFF4E2]">
                Configuración de bandejas e insumos
              </h2>
              <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div>
                  <label className="block text-xs font-semibold text-[#6B4A2E] dark:text-[#DFC5A6]">
                    Huevos por panal / bandeja
                  </label>
                  <input
                    type="number"
                    inputMode="numeric"
                    min={6}
                    max={60}
                    value={cfgDraft.huevosPorBandejaNormal || 30}
                    onChange={(e) =>
                      setCfgDraft({
                        ...cfgDraft,
                        huevosPorBandejaNormal: Math.max(
                          6,
                          Math.min(60, Math.round(Number(e.target.value) || 30))
                        ),
                      })
                    }
                    className={`${FARM_UI.input} mt-1 tabular-nums-mono`}
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#6B4A2E] dark:text-[#DFC5A6]">
                    Bandejas por arrume normal (10+1=11)
                  </label>
                  <input
                    type="number"
                    inputMode="numeric"
                    value={cfgDraft.bandejasPorArrumeNormal}
                    onChange={(e) =>
                      setCfgDraft({
                        ...cfgDraft,
                        bandejasPorArrumeNormal: Number(e.target.value) || 11,
                      })
                    }
                    className={`${FARM_UI.input} mt-1 tabular-nums-mono`}
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#6B4A2E] dark:text-[#DFC5A6]">
                    Mínimo bandejas normales
                  </label>
                  <input
                    type="number"
                    inputMode="numeric"
                    value={cfgDraft.stockMinimoBandejaNormal}
                    onChange={(e) =>
                      setCfgDraft({
                        ...cfgDraft,
                        stockMinimoBandejaNormal: Number(e.target.value) || 0,
                      })
                    }
                    className={`${FARM_UI.input} mt-1 tabular-nums-mono`}
                  />
                </div>
              </div>

              <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
                {cfgDraft.insumosNombres.map((nom, idx) => (
                  <div
                    key={idx}
                    className="space-y-1.5 rounded-2xl border border-[#E8D6BC] bg-[#FFF8EC] p-3 dark:border-[#5C402D] dark:bg-[#241710]"
                  >
                    <label className="block text-xs font-semibold text-[#6B4A2E] dark:text-[#DFC5A6]">
                      Insumo {idx + 1}
                    </label>
                    <input
                      type="text"
                      value={nom}
                      onChange={(e) => {
                        const next = [...cfgDraft.insumosNombres] as InventarioConfig['insumosNombres'];
                        next[idx] = e.target.value;
                        setCfgDraft({ ...cfgDraft, insumosNombres: next });
                      }}
                      className="min-h-[44px] w-full rounded-xl border border-[#C9A882] bg-[#FFFDF7] px-2.5 text-sm dark:border-[#6B4A2E] dark:bg-[#33231A] dark:text-[#FFF4E2]"
                    />
                    <input
                      type="number"
                      inputMode="numeric"
                      value={cfgDraft.insumosStockMinimo[idx]}
                      onChange={(e) => {
                        const nextMin = [
                          ...cfgDraft.insumosStockMinimo,
                        ] as InventarioConfig['insumosStockMinimo'];
                        nextMin[idx] = Number(e.target.value) || 0;
                        setCfgDraft({ ...cfgDraft, insumosStockMinimo: nextMin });
                      }}
                      placeholder="Mínimo"
                      className="min-h-[40px] w-full rounded-xl border border-[#C9A882] bg-[#FFFDF7] px-2.5 text-xs tabular-nums-mono dark:border-[#6B4A2E] dark:bg-[#33231A] dark:text-[#FFF4E2]"
                    />
                  </div>
                ))}
              </div>

              <div className="mt-4 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowConfig(false)}
                  className={FARM_UI.btnSecondary}
                >
                  Cerrar
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onUpdateConfig(cfgDraft);
                    setShowConfig(false);
                  }}
                  className={FARM_UI.btnPrimary}
                >
                  Guardar configuración
                </button>
              </div>
            </div>
          )}

          {/* Nuevo movimiento de bandejas/insumos */}
          <form onSubmit={handleAdd} className={`${FARM_UI.card} p-5`}>
            <h2 className="font-display text-base font-extrabold text-[#3B2314] dark:text-[#FFF4E2]">
              Registrar movimiento de bandejas o insumos
            </h2>

            <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              <div>
                <label className="block text-xs font-semibold text-[#6B4A2E] dark:text-[#DFC5A6]">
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
                <label className="block text-xs font-semibold text-[#6B4A2E] dark:text-[#DFC5A6]">
                  Categoría
                </label>
                <select
                  value={categoria}
                  onChange={(e) => setCategoria(e.target.value as CategoriaInventario)}
                  className={`${FARM_UI.input} mt-1`}
                >
                  <option value="bandeja_normal">
                    Bandeja normal ({config.huevosPorBandejaNormal || 30} huevos)
                  </option>
                  <option value="bandeja_jumbo">Bandeja jumbo (150 huevos)</option>
                  <option value="insumo_1">{config.insumosNombres[0]}</option>
                  <option value="insumo_2">{config.insumosNombres[1]}</option>
                  <option value="insumo_3">{config.insumosNombres[2]}</option>
                  <option value="insumo_4">{config.insumosNombres[3]}</option>
                  <option value="insumo_5">{config.insumosNombres[4]}</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#6B4A2E] dark:text-[#DFC5A6]">
                  Tipo de movimiento
                </label>
                <select
                  value={tipoMovimiento}
                  onChange={(e) =>
                    setTipoMovimiento(e.target.value as 'entrada' | 'otros_ingresos' | 'salida')
                  }
                  className={`${FARM_UI.input} mt-1`}
                >
                  <option value="entrada">Entrada (compra)</option>
                  <option value="otros_ingresos">Otros ingresos</option>
                  <option value="salida">Salida / Consumo</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#6B4A2E] dark:text-[#DFC5A6]">
                  Cantidad
                </label>
                <input
                  type="number"
                  inputMode="numeric"
                  min={0}
                  value={cantidad}
                  onChange={(e) => setCantidad(e.target.value)}
                  placeholder="0"
                  className={`${FARM_UI.input} mt-1 tabular-nums-mono`}
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#6B4A2E] dark:text-[#DFC5A6]">
                  N° documento / factura
                </label>
                <input
                  type="text"
                  value={numeroDocumento}
                  onChange={(e) => setNumeroDocumento(e.target.value)}
                  className={`${FARM_UI.input} mt-1`}
                />
              </div>

              <div className="sm:col-span-2 lg:col-span-1">
                <label className="block text-xs font-semibold text-[#6B4A2E] dark:text-[#DFC5A6]">
                  Observaciones
                </label>
                <input
                  type="text"
                  value={observaciones}
                  onChange={(e) => setObservaciones(e.target.value)}
                  className={`${FARM_UI.input} mt-1`}
                />
              </div>
            </div>

            <button
              type="submit"
              className={`${FARM_UI.btnPrimary} mt-4 w-full sm:w-auto`}
            >
              <Plus className="h-4 w-4" strokeWidth={2.25} />
              Guardar movimiento
            </button>
          </form>

          {/* Historial */}
          <div className={FARM_UI.card}>
            <div className="border-b border-[#DCC3A1] px-4 py-3 dark:border-[#5C402D]">
              <h3 className="font-display text-sm font-extrabold text-[#3B2314] dark:text-[#FFF4E2]">
                Últimos movimientos ({activosLote.length})
              </h3>
            </div>
            {activosLote.length === 0 ? (
              <div className="flex flex-col items-center p-6 text-center text-sm text-[#6B4A2E] dark:text-[#DFC5A6]">
                <HenNestIllustration className="h-24 w-32" />
                <p className="mt-2 font-semibold">Sin movimientos de bandejas/insumos para este lote.</p>
              </div>
            ) : (
              <div className="divide-y divide-[#E8D6BC] dark:divide-[#5C402D]">
                {activosLote.slice(0, 40).map((m) => (
                  <div
                    key={m.id}
                    className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-sm"
                  >
                    <div>
                      <p className="font-bold text-[#3B2314] dark:text-[#FFF4E2]">
                        {inventarioResumen.porCategoria[m.categoria]?.nombre ?? m.categoria} ·{' '}
                        <span
                          className={
                            m.tipoMovimiento === 'salida'
                              ? 'text-[#C8372D] dark:text-[#E66358]'
                              : 'text-[#3F6B23] dark:text-[#82B95C]'
                          }
                        >
                          {m.tipoMovimiento === 'salida' ? '-' : '+'}
                          {formatInteger(m.cantidad)}
                        </span>
                      </p>
                      <p className="text-xs text-[#6B4A2E] dark:text-[#DFC5A6]">
                        {formatDateCO(m.fecha)}
                        {m.numeroDocumento ? ` · Doc: ${m.numeroDocumento}` : ''}
                      </p>
                    </div>
                    {isAdmin && (
                      <button
                        type="button"
                        onClick={() => setDeleteId(m.id)}
                        className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full text-[#C8372D] hover:bg-[#FDECEA] dark:text-[#E66358]"
                        aria-label="Eliminar movimiento"
                      >
                        <Trash2 className="h-4 w-4" strokeWidth={2.25} />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      <ConfirmModal
        open={Boolean(deleteId)}
        title="Eliminar movimiento de inventario"
        description="El movimiento se marcará como eliminado y podrás usar Deshacer."
        confirmLabel="Eliminar"
        tone="danger"
        onConfirm={() => {
          if (deleteId) onDeleteMovimiento(deleteId);
          setDeleteId(null);
        }}
        onCancel={() => setDeleteId(null)}
      />
    </div>
  );
};

