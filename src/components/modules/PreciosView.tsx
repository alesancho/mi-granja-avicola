import React, { useMemo, useState } from 'react';
import { CalendarClock, Check, Edit3, History, Layers, Tag, Trash2, Users } from 'lucide-react';
import { FARM_UI } from '../../theme/farmTheme';
import {
  ClienteHuevo,
  ClientePrecioEspecial,
  PrecioCalidadHuevo,
  TipoSalidaHuevo,
  UnidadVentaHuevo,
  UserProfile,
} from '../../types/farm';
import {
  CALIDADES_VENTA_HUEVO,
  buildPreciosPorUnidades,
  convertirPrecioEntreUnidades,
  getCalidadLabel,
  getPrecioPorUnidadDesdeVigente,
  getPrecioVigentePorCalidad,
  getPreciosProgramadosFuturos,
} from '../../utils/calculations';
import { formatCOP, formatDateCO, todayISO } from '../../utils/formatters';
import { generateUUID, nextHlc } from '../../utils/hlc';
import { ConfirmModal } from '../ui/ConfirmModal';
import { QualityEggChip } from '../ui/FarmIllustrations';
import { HelpButton } from '../ui/TutorialModal';

interface PreciosViewProps {
  granjaId: string;
  dispositivoId: string;
  activeUser: UserProfile;
  preciosCalidad: PrecioCalidadHuevo[];
  clientesHuevo?: ClienteHuevo[];
  huevosPorPanal?: number;
  onSavePrecio: (rec: PrecioCalidadHuevo) => Promise<void>;
  onSavePreciosBulk?: (recs: PrecioCalidadHuevo[]) => Promise<void>;
  onSaveCliente?: (cli: ClienteHuevo) => Promise<void>;
  onDeletePrecio: (id: string) => Promise<void>;
}

const getUnidadLabels = (huevosPorPanal: number): Record<UnidadVentaHuevo, string> => ({
  huevos: 'Por huevo',
  bandejas_30: `Panal (${huevosPorPanal})`,
  docenas: 'Docena (12)',
});

export const PreciosView: React.FC<PreciosViewProps> = ({
  granjaId,
  dispositivoId,
  activeUser,
  preciosCalidad,
  clientesHuevo = [],
  huevosPorPanal = 30,
  onSavePrecio,
  onSavePreciosBulk,
  onSaveCliente,
  onDeletePrecio,
}) => {
  const UNIDAD_LABELS = getUnidadLabels(huevosPorPanal);
  const hoy = todayISO();
  const [editingCalidad, setEditingCalidad] = useState<TipoSalidaHuevo | null>(null);
  const [precioUnidadInput, setPrecioUnidadInput] = useState('');
  const [modoPrecio, setModoPrecio] = useState<UnidadVentaHuevo>('huevos');
  const [fechaVigencia, setFechaVigencia] = useState(hoy);
  const [notas, setNotas] = useState('');
  const [deleteId, setDeleteId] = useState<string | null>(null);

  // Edición masiva ("Editar todos a la vez")
  const [bulkMode, setBulkMode] = useState(false);
  const [bulkUnidad, setBulkUnidad] = useState<UnidadVentaHuevo>('bandejas_30');
  const [bulkFecha, setBulkFecha] = useState(hoy);
  const [bulkNotas, setBulkNotas] = useState('');
  const [bulkDrafts, setBulkDrafts] = useState<Record<string, string>>({});

  // Precios especiales por cliente
  const [selectedClientId, setSelectedClientId] = useState<string>('');
  const [clientDrafts, setClientDrafts] = useState<Record<string, string>>({});

  const activeClientes = useMemo(
    () =>
      clientesHuevo
        .filter((c) => !c.eliminadoEn)
        .sort((a, b) => a.nombre.localeCompare(b.nombre, 'es')),
    [clientesHuevo]
  );

  const selectedClient = useMemo(
    () => activeClientes.find((c) => c.id === selectedClientId) ?? null,
    [activeClientes, selectedClientId]
  );

  const programadosFuturos = useMemo(
    () => getPreciosProgramadosFuturos(preciosCalidad, hoy),
    [preciosCalidad, hoy]
  );

  const historialOrdenado = useMemo(
    () =>
      preciosCalidad
        .filter((p) => !p.eliminadoEn)
        .sort((a, b) => {
          const cmp = b.fechaVigencia.localeCompare(a.fechaVigencia);
          if (cmp !== 0) return cmp;
          return b.actualizadoEn.localeCompare(a.actualizadoEn);
        }),
    [preciosCalidad]
  );

  const startEdit = (calidad: TipoSalidaHuevo) => {
    const vigente = getPrecioVigentePorCalidad(calidad, preciosCalidad, hoy, null, huevosPorPanal);
    setBulkMode(false);
    setEditingCalidad(calidad);
    setModoPrecio('huevos');
    setPrecioUnidadInput(String(vigente.precioPorHuevoCOP));
    setFechaVigencia(hoy);
    setNotas('');
  };

  const openBulkEditor = () => {
    setEditingCalidad(null);
    const unidad: UnidadVentaHuevo = 'bandejas_30';
    setBulkUnidad(unidad);
    setBulkFecha(hoy);
    setBulkNotas('');
    const drafts: Record<string, string> = {};
    for (const cat of CALIDADES_VENTA_HUEVO) {
      const vig = getPrecioVigentePorCalidad(cat.key, preciosCalidad, hoy, null, huevosPorPanal);
      drafts[cat.key] = String(getPrecioPorUnidadDesdeVigente(vig, unidad, huevosPorPanal));
    }
    setBulkDrafts(drafts);
    setBulkMode(true);
  };

  const handleBulkSwitchUnidad = (nextUnidad: UnidadVentaHuevo) => {
    if (nextUnidad === bulkUnidad) return;
    setBulkDrafts((prev) => {
      const next: Record<string, string> = {};
      for (const cat of CALIDADES_VENTA_HUEVO) {
        const cur = Number(prev[cat.key] ?? 0);
        next[cat.key] = String(convertirPrecioEntreUnidades(cur, bulkUnidad, nextUnidad, huevosPorPanal));
      }
      return next;
    });
    setBulkUnidad(nextUnidad);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingCalidad) return;
    const rawVal = Math.max(0, Number(precioUnidadInput) || 0);
    const preciosUnit = buildPreciosPorUnidades(rawVal, modoPrecio, huevosPorPanal);
    const vigenteActual = getPrecioVigentePorCalidad(
      editingCalidad,
      preciosCalidad,
      hoy,
      null,
      huevosPorPanal
    );

    const rec: PrecioCalidadHuevo = {
      id: generateUUID(),
      granjaId,
      dispositivoId,
      creadoEn: new Date().toISOString(),
      actualizadoEn: nextHlc(dispositivoId),
      eliminadoEn: null,
      autor: `${activeUser.nombre} (${activeUser.rol})`,
      calidad: editingCalidad,
      precioPorHuevoCOP: preciosUnit.precioPorHuevoCOP,
      precioBandejaCOP: preciosUnit.precioBandejaCOP,
      precioDocenaCOP: preciosUnit.precioDocenaCOP,
      precioAnteriorPorHuevoCOP: vigenteActual.precioPorHuevoCOP,
      fechaVigencia,
      origen: 'manual',
      notas: notas.trim(),
    };
    await onSavePrecio(rec);
    setEditingCalidad(null);
  };

  const handleSaveBulk = async (e: React.FormEvent) => {
    e.preventDefault();
    const now = new Date().toISOString();
    const autor = `${activeUser.nombre} (${activeUser.rol})`;
    const toSave: PrecioCalidadHuevo[] = [];

    for (const cat of CALIDADES_VENTA_HUEVO) {
      const vig = getPrecioVigentePorCalidad(cat.key, preciosCalidad, hoy, null, huevosPorPanal);
      const currentUnitVal = getPrecioPorUnidadDesdeVigente(vig, bulkUnidad, huevosPorPanal);
      const enteredVal = Math.max(0, Math.round(Number(bulkDrafts[cat.key]) || 0));
      if (enteredVal !== currentUnitVal || bulkFecha > hoy) {
        if (enteredVal <= 0) continue;
        const unitSet = buildPreciosPorUnidades(enteredVal, bulkUnidad, huevosPorPanal);
        if (unitSet.precioPorHuevoCOP === vig.precioPorHuevoCOP && bulkFecha <= hoy) continue;
        toSave.push({
          id: generateUUID(),
          granjaId,
          dispositivoId,
          creadoEn: now,
          actualizadoEn: nextHlc(dispositivoId),
          eliminadoEn: null,
          autor,
          calidad: cat.key,
          precioPorHuevoCOP: unitSet.precioPorHuevoCOP,
          precioBandejaCOP: unitSet.precioBandejaCOP,
          precioDocenaCOP: unitSet.precioDocenaCOP,
          precioAnteriorPorHuevoCOP: vig.precioPorHuevoCOP,
          fechaVigencia: bulkFecha,
          origen: 'manual',
          notas: bulkNotas.trim() || (bulkFecha > hoy ? 'Precio programado' : 'Actualización masiva'),
        });
      }
    }

    if (toSave.length > 0) {
      if (onSavePreciosBulk) {
        await onSavePreciosBulk(toSave);
      } else {
        for (const r of toSave) await onSavePrecio(r);
      }
    }
    setBulkMode(false);
  };

  const handleSelectClient = (cliId: string) => {
    setSelectedClientId(cliId);
    const cli = activeClientes.find((c) => c.id === cliId) ?? null;
    if (!cli) {
      setClientDrafts({});
      return;
    }
    const nextDrafts: Record<string, string> = {};
    for (const cat of CALIDADES_VENTA_HUEVO) {
      const esp = cli.preciosEspeciales?.[cat.key];
      nextDrafts[cat.key] = esp
        ? String(
            huevosPorPanal === 30
              ? esp.precioBandejaCOP ?? Math.round(esp.precioPorHuevoCOP * 30)
              : Math.round(esp.precioPorHuevoCOP * huevosPorPanal)
          )
        : '';
    }
    setClientDrafts(nextDrafts);
  };

  const handleSaveClientSpecials = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedClient || !onSaveCliente) return;
    const nextEspeciales: Partial<Record<TipoSalidaHuevo, ClientePrecioEspecial>> = {};
    for (const cat of CALIDADES_VENTA_HUEVO) {
      const val = Math.round(Number(clientDrafts[cat.key]) || 0);
      if (val > 0) {
        const unitSet = buildPreciosPorUnidades(val, 'bandejas_30', huevosPorPanal);
        nextEspeciales[cat.key] = {
          ...unitSet,
          fechaVigencia: hoy,
          actualizadoEn: nextHlc(dispositivoId),
        };
      }
    }
    await onSaveCliente({
      ...selectedClient,
      preciosEspeciales: nextEspeciales,
      actualizadoEn: nextHlc(dispositivoId),
      dispositivoId,
      autor: `${activeUser.nombre} (${activeUser.rol})`,
    });
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-lg font-extrabold text-[#3B2314] dark:text-[#FFF4E2]">
            Precios por calidad
          </h2>
          <p className="text-xs text-[#6B4A2E] dark:text-[#DFC5A6]">
            Cada calidad guarda su precio por huevo, panal ({huevosPorPanal}) y docena (12)
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <HelpButton
            title="Precios por calidad"
            body="Puedes editar un precio individual o todos a la vez, programar un cambio con fecha futura de inicio y definir precios especiales por cliente."
          />
          <button
            type="button"
            onClick={() => (bulkMode ? setBulkMode(false) : openBulkEditor())}
            className={bulkMode ? FARM_UI.btnSecondary : FARM_UI.btnYolk}
          >
            <Layers className="h-4 w-4" strokeWidth={2.25} />
            {bulkMode ? 'Cerrar edición masiva' : 'Editar todos a la vez'}
          </button>
        </div>
      </div>

      {/* Edición masiva de todas las calidades + fecha futura */}
      {bulkMode && (
        <form onSubmit={handleSaveBulk} className={FARM_UI.card + ' border-2 border-[#F2A81D] p-4'}>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="font-display text-base font-extrabold text-[#3B2314] dark:text-[#FFF4E2]">
                Editar todos los precios de una vez
              </h3>
              <p className="text-xs text-[#6B4A2E] dark:text-[#DFC5A6]">
                Si pones una fecha futura, el precio quedará programado hasta ese día
              </p>
            </div>
            <div className="inline-flex rounded-full border border-[#DCC3A1] bg-[#FFF8EC] p-1 dark:border-[#5C402D] dark:bg-[#241710]">
              {(['huevos', 'bandejas_30', 'docenas'] as UnidadVentaHuevo[]).map((u) => (
                <button
                  key={u}
                  type="button"
                  onClick={() => handleBulkSwitchUnidad(u)}
                  className={`min-h-[36px] rounded-full px-3 text-xs font-bold transition-colors ${
                    bulkUnidad === u
                      ? 'bg-[#C8372D] text-white'
                      : 'text-[#6B4A2E] dark:text-[#DFC5A6]'
                  }`}
                >
                  {UNIDAD_LABELS[u]}
                </button>
              ))}
            </div>
          </div>

          <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-bold text-[#6B4A2E] dark:text-[#DFC5A6]">
                Vigente desde (permite fecha futura)
              </label>
              <input
                type="date"
                value={bulkFecha}
                onChange={(e) => setBulkFecha(e.target.value)}
                required
                className={`mt-1 tabular-nums-mono ${FARM_UI.input}`}
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-[#6B4A2E] dark:text-[#DFC5A6]">
                Motivo / Nota del cambio
              </label>
              <input
                type="text"
                value={bulkNotas}
                onChange={(e) => setBulkNotas(e.target.value)}
                placeholder="Ej. Lista nueva de semana"
                className={`mt-1 ${FARM_UI.input}`}
              />
            </div>
          </div>

          <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
            {CALIDADES_VENTA_HUEVO.map((cat) => {
              const rawVal = Math.max(0, Math.round(Number(bulkDrafts[cat.key]) || 0));
              const unitSet = buildPreciosPorUnidades(rawVal, bulkUnidad, huevosPorPanal);
              return (
                <div
                  key={cat.key}
                  className="rounded-2xl border border-[#E5D1B3] bg-[#FFF8EC] p-3 dark:border-[#5C402D] dark:bg-[#241710]"
                >
                  <div className="flex items-center justify-between gap-2">
                    <QualityEggChip calidad={cat.key} compact />
                    <span className="text-[11px] font-semibold text-[#6B4A2E] tabular-nums-mono dark:text-[#DFC5A6]">
                      1h: {formatCOP(unitSet.precioPorHuevoCOP)}
                    </span>
                  </div>
                  <input
                    type="number"
                    inputMode="numeric"
                    min={0}
                    value={bulkDrafts[cat.key] ?? ''}
                    onChange={(e) =>
                      setBulkDrafts((prev) => ({ ...prev, [cat.key]: e.target.value }))
                    }
                    className={`mt-2 font-bold tabular-nums-mono ${FARM_UI.input}`}
                    aria-label={`Precio ${cat.label}`}
                  />
                  <p className="mt-1 text-[11px] text-[#6B4A2E] tabular-nums-mono dark:text-[#DFC5A6]">
                    Band: {formatCOP(unitSet.precioBandejaCOP)} · Doc: {formatCOP(unitSet.precioDocenaCOP)}
                  </p>
                </div>
              );
            })}
          </div>

          <div className="mt-4 flex justify-end gap-2">
            <button type="button" onClick={() => setBulkMode(false)} className={FARM_UI.btnSecondary}>
              Cancelar
            </button>
            <button type="submit" className={FARM_UI.btnPrimary}>
              <Check className="h-4 w-4" strokeWidth={2.5} />
              {bulkFecha > hoy ? 'Programar precios' : 'Guardar cambios'}
            </button>
          </div>
        </form>
      )}

      {/* Formulario rápido de actualización individual */}
      {editingCalidad && (
        <form
          onSubmit={handleSave}
          className={FARM_UI.card + ' border-2 border-[#C8372D] p-4'}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <h3 className="font-display text-sm font-extrabold text-[#3B2314] dark:text-[#FFF4E2]">
                Actualizar precio:
              </h3>
              <QualityEggChip calidad={editingCalidad} />
            </div>
            <div className="inline-flex rounded-full border border-[#DCC3A1] bg-[#FFF8EC] p-1 dark:border-[#5C402D] dark:bg-[#241710]">
              {(['huevos', 'bandejas_30', 'docenas'] as UnidadVentaHuevo[]).map((u) => (
                <button
                  key={u}
                  type="button"
                  onClick={() => {
                    const v = Number(precioUnidadInput) || 0;
                    setPrecioUnidadInput(
                      String(convertirPrecioEntreUnidades(v, modoPrecio, u, huevosPorPanal))
                    );
                    setModoPrecio(u);
                  }}
                  className={`min-h-[36px] rounded-full px-3 text-xs font-bold ${
                    modoPrecio === u
                      ? 'bg-[#C8372D] text-white'
                      : 'text-[#6B4A2E] dark:text-[#DFC5A6]'
                  }`}
                >
                  {UNIDAD_LABELS[u]}
                </button>
              ))}
            </div>
          </div>

          <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label className="block text-xs font-bold text-[#6B4A2E] dark:text-[#DFC5A6]">
                Nuevo precio ({UNIDAD_LABELS[modoPrecio]}) (COP)
              </label>
              <input
                type="number"
                inputMode="numeric"
                min={0}
                value={precioUnidadInput}
                onChange={(e) => setPrecioUnidadInput(e.target.value)}
                required
                className={`mt-1 font-bold tabular-nums-mono ${FARM_UI.input}`}
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-[#6B4A2E] dark:text-[#DFC5A6]">
                Vigente desde (admite fecha futura)
              </label>
              <input
                type="date"
                value={fechaVigencia}
                onChange={(e) => setFechaVigencia(e.target.value)}
                required
                className={`mt-1 tabular-nums-mono ${FARM_UI.input}`}
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-[#6B4A2E] dark:text-[#DFC5A6]">
                Motivo / Nota
              </label>
              <input
                type="text"
                value={notas}
                onChange={(e) => setNotas(e.target.value)}
                placeholder="Ej. Ajuste semanal mercado"
                className={`mt-1 ${FARM_UI.input}`}
              />
            </div>
          </div>

          <div className="mt-3 flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setEditingCalidad(null)}
              className={FARM_UI.btnSecondary}
            >
              Cancelar
            </button>
            <button type="submit" className={FARM_UI.btnPrimary}>
              <Check className="h-4 w-4" strokeWidth={2.5} />
              {fechaVigencia > hoy ? 'Programar precio' : 'Guardar precio'}
            </button>
          </div>
        </form>
      )}

      {/* Precios programados a futuro */}
      {programadosFuturos.length > 0 && (
        <div className={FARM_UI.card + ' border-2 border-[#F2A81D] p-4'}>
          <div className="flex items-center gap-2">
            <CalendarClock className="h-5 w-5 text-[#B45309] dark:text-[#F7BC46]" strokeWidth={2.25} />
            <h3 className="font-display text-sm font-extrabold text-[#3B2314] dark:text-[#FFF4E2]">
              Precios programados a futuro ({programadosFuturos.length})
            </h3>
          </div>
          <div className="mt-3 divide-y divide-[#E5D1B3] dark:divide-[#5C402D]">
            {programadosFuturos.map((p) => (
              <div key={p.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-xs">
                <div className="flex flex-wrap items-center gap-2">
                  <QualityEggChip calidad={p.calidad} compact />
                  <span className="font-extrabold text-[#3B2314] tabular-nums-mono dark:text-[#FFF4E2]">
                    {formatCOP(p.precioPorHuevoCOP)}/h ·{' '}
                    {formatCOP(
                      huevosPorPanal === 30
                        ? p.precioBandejaCOP ?? p.precioPorHuevoCOP * 30
                        : Math.round(p.precioPorHuevoCOP * huevosPorPanal)
                    )}{' '}
                    panal
                  </span>
                  <span className="font-semibold text-[#B45309] dark:text-[#F7BC46]">
                    Inicia el {formatDateCO(p.fechaVigencia)}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setDeleteId(p.id)}
                  className="inline-flex min-h-[38px] items-center gap-1 rounded-full bg-[#C8372D] px-3 text-xs font-bold text-white"
                >
                  <Trash2 className="h-3.5 w-3.5" strokeWidth={2.25} />
                  Quitar
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Tabla de precios vigentes */}
      <div className={FARM_UI.card}>
        <div className="flex items-center gap-2 border-b border-[#E5D1B3] px-4 py-3 dark:border-[#5C402D]">
          <Tag className="h-4 w-4 text-[#C8372D] dark:text-[#F7BC46]" strokeWidth={2.25} />
          <h3 className="font-display text-sm font-extrabold text-[#3B2314] dark:text-[#FFF4E2]">
            Lista de precios vigente hoy
          </h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-[#E5D1B3] bg-[#FFF8EC] text-[#6B4A2E] dark:border-[#5C402D] dark:bg-[#241710] dark:text-[#DFC5A6]">
                <th className="px-3 py-3 font-bold">Calidad</th>
                <th className="px-3 py-3 text-right font-bold">Por huevo</th>
                <th className="px-3 py-3 text-right font-bold">Panal ({huevosPorPanal})</th>
                <th className="px-3 py-3 text-right font-bold">Docena (12)</th>
                <th className="px-3 py-3 font-bold">Desde</th>
                <th className="px-3 py-3 text-right font-bold">Cambiar</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E5D1B3] dark:divide-[#5C402D]">
              {CALIDADES_VENTA_HUEVO.map((cat) => {
                const vig = getPrecioVigentePorCalidad(cat.key, preciosCalidad, hoy, null, huevosPorPanal);
                return (
                  <tr key={cat.key}>
                    <td className="px-3 py-3">
                      <QualityEggChip calidad={cat.key} />
                    </td>
                    <td className="px-3 py-3 text-right font-extrabold text-[#3F6B23] tabular-nums-mono dark:text-[#82B95C]">
                      {formatCOP(vig.precioPorHuevoCOP)}
                    </td>
                    <td className="px-3 py-3 text-right font-semibold tabular-nums-mono">
                      {formatCOP(vig.precioBandejaCOP)}
                    </td>
                    <td className="px-3 py-3 text-right font-semibold tabular-nums-mono">
                      {formatCOP(vig.precioDocenaCOP)}
                    </td>
                    <td className="px-3 py-3 text-[#6B4A2E] tabular-nums-mono dark:text-[#DFC5A6]">
                      {vig.fechaVigencia ? formatDateCO(vig.fechaVigencia) : 'Base'}
                    </td>
                    <td className="px-3 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => startEdit(cat.key)}
                        className="inline-flex min-h-[38px] items-center gap-1 rounded-full border-2 border-[#6B4A2E] px-3 text-xs font-bold text-[#3B2314] hover:bg-[#F7EBD5] dark:border-[#C9A682] dark:text-[#FFF4E2] dark:hover:bg-[#3F2B20]"
                      >
                        <Edit3 className="h-3.5 w-3.5" strokeWidth={2.25} />
                        Editar
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Precios especiales por cliente (opcional) */}
      {activeClientes.length > 0 && onSaveCliente && (
        <div className={FARM_UI.card + ' p-4'}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Users className="h-4 w-4 text-[#C8372D] dark:text-[#F7BC46]" strokeWidth={2.25} />
              <h3 className="font-display text-sm font-extrabold text-[#3B2314] dark:text-[#FFF4E2]">
                Precios especiales por cliente (opcional)
              </h3>
            </div>
            <select
              value={selectedClientId}
              onChange={(e) => handleSelectClient(e.target.value)}
              className="min-h-[44px] rounded-2xl border border-[#C9A882] bg-[#FFFDF7] px-3 text-xs font-bold text-[#3B2314] dark:border-[#6B4A2E] dark:bg-[#241710] dark:text-[#FFF4E2]"
              aria-label="Seleccionar cliente para precios especiales"
            >
              <option value="">Elegir cliente para configurar...</option>
              {activeClientes.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.nombre}
                </option>
              ))}
            </select>
          </div>

          {selectedClient && (
            <form onSubmit={handleSaveClientSpecials} className="mt-3 space-y-3">
              <p className="text-xs text-[#6B4A2E] dark:text-[#DFC5A6]">
                Escribe el valor por <strong>panal de {huevosPorPanal}</strong> para {selectedClient.nombre}. Déjalo vacío para usar el precio general.
              </p>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
                {CALIDADES_VENTA_HUEVO.slice(0, 8).map((cat) => (
                  <div
                    key={cat.key}
                    className="rounded-2xl border border-[#E5D1B3] bg-[#FFF8EC] p-2.5 dark:border-[#5C402D] dark:bg-[#241710]"
                  >
                    <QualityEggChip calidad={cat.key} compact />
                    <input
                      type="number"
                      inputMode="numeric"
                      min={0}
                      placeholder="Precio general"
                      value={clientDrafts[cat.key] ?? ''}
                      onChange={(e) =>
                        setClientDrafts((prev) => ({ ...prev, [cat.key]: e.target.value }))
                      }
                      className={`mt-2 tabular-nums-mono ${FARM_UI.input}`}
                    />
                  </div>
                ))}
              </div>
              <div className="flex justify-end">
                <button type="submit" className={FARM_UI.btnPrimary}>
                  <Check className="h-4 w-4" strokeWidth={2.5} />
                  Guardar precios de cliente
                </button>
              </div>
            </form>
          )}
        </div>
      )}

      {/* Historial de cambios */}
      <div className={FARM_UI.card}>
        <div className="flex items-center gap-2 border-b border-[#E5D1B3] px-4 py-3 dark:border-[#5C402D]">
          <History className="h-4 w-4 text-[#6B4A2E] dark:text-[#DFC5A6]" strokeWidth={2.25} />
          <h3 className="font-display text-sm font-extrabold text-[#3B2314] dark:text-[#FFF4E2]">
            Historial de cambios de precio ({historialOrdenado.length})
          </h3>
        </div>
        {historialOrdenado.length === 0 ? (
          <div className="p-6 text-center text-sm text-[#6B4A2E] dark:text-[#DFC5A6]">
            Aún no se han registrado cambios manuales de precio.
          </div>
        ) : (
          <div className="divide-y divide-[#E5D1B3] dark:divide-[#5C402D]">
            {historialOrdenado.slice(0, 60).map((p) => {
              const bandeja =
                huevosPorPanal === 30
                  ? p.precioBandejaCOP ?? p.precioPorHuevoCOP * 30
                  : Math.round(p.precioPorHuevoCOP * huevosPorPanal);
              const esFuturo = p.fechaVigencia > hoy;
              return (
                <div
                  key={p.id}
                  className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-xs"
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <QualityEggChip calidad={p.calidad} compact />
                      {p.precioAnteriorPorHuevoCOP != null && (
                        <span className="text-[#6B4A2E] line-through tabular-nums-mono dark:text-[#DFC5A6]">
                          {formatCOP(p.precioAnteriorPorHuevoCOP)}/h
                        </span>
                      )}
                      <span className="font-extrabold text-[#3F6B23] tabular-nums-mono dark:text-[#82B95C]">
                        {formatCOP(p.precioPorHuevoCOP)}/huevo
                      </span>
                      <span className="text-[#6B4A2E] tabular-nums-mono dark:text-[#DFC5A6]">
                        ({formatCOP(bandeja)} panal)
                      </span>
                      {esFuturo && (
                        <span className="rounded-full bg-[#F2A81D] px-2 py-0.5 text-[10px] font-extrabold text-[#3B2314]">
                          Programado
                        </span>
                      )}
                    </div>
                    <p className="text-[#6B4A2E] dark:text-[#DFC5A6]">
                      Desde {formatDateCO(p.fechaVigencia)}
                      {p.notas ? ` · ${p.notas}` : ''}
                      {p.autor ? ` · ${p.autor}` : ''}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setDeleteId(p.id)}
                    className="inline-flex min-h-[38px] items-center gap-1 rounded-full bg-[#C8372D] px-3 text-xs font-bold text-white hover:bg-[#AE2C23]"
                    aria-label="Eliminar registro de precio"
                  >
                    <Trash2 className="h-3.5 w-3.5" strokeWidth={2.25} />
                    Borrar
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </div>

      <ConfirmModal
        open={Boolean(deleteId)}
        title="¿Eliminar cambio de precio?"
        description="Si eliminas este registro, la calidad volverá al precio anterior del historial."
        confirmLabel="Eliminar"
        tone="danger"
        onConfirm={() => {
          if (deleteId) void onDeletePrecio(deleteId);
          setDeleteId(null);
        }}
        onCancel={() => setDeleteId(null)}
      />
    </div>
  );
};
