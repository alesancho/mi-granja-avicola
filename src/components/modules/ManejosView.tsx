import React, { useMemo, useState } from 'react';
import { AlertTriangle, Calendar, Check, CheckCircle2, Clock, Edit3, Plus, Trash2 } from 'lucide-react';
import { Lote, ManejoSanitario, UserProfile, ViaAplicacion } from '../../types/farm';
import { EstadoManejo, ManejoSanitarioCalculado } from '../../utils/calculations';
import { addDaysISO, formatCOP, formatDateCO, formatInteger, todayISO } from '../../utils/formatters';
import { generateUUID, nextHlc } from '../../utils/hlc';
import { FARM_UI } from '../../theme/farmTheme';
import { ConfirmModal } from '../ui/ConfirmModal';
import { HenNestIllustration } from '../ui/FarmIllustrations';
import { HelpButton } from '../ui/TutorialModal';

interface ManejosViewProps {
  lote: Lote;
  granjaId: string;
  dispositivoId: string;
  activeUser: UserProfile;
  manejosCalculados: ManejoSanitarioCalculado[];
  onSaveManejo: (rec: ManejoSanitario) => void;
  onDeleteManejo: (id: string) => void;
}

const VIAS: { value: ViaAplicacion; label: string }[] = [
  { value: 'agua', label: 'Agua de bebida' },
  { value: 'ocular', label: 'Ocular' },
  { value: 'pico', label: 'Pico' },
  { value: 'inyectada', label: 'Inyectada' },
  { value: 'spray', label: 'Spray / Aspersión' },
];

const BADGE_BY_ESTADO: Record<EstadoManejo, { label: string; cls: string }> = {
  ejecutada: {
    label: 'Ejecutada',
    cls: 'border-[#2E7D32]/40 bg-[#EAF5EB] text-[#1F4A2A] dark:border-[#7CD481]/40 dark:bg-[#1B341E] dark:text-[#A8E6AC]',
  },
  vencida: {
    label: 'Vencida',
    cls: 'border-[#B3261E]/40 bg-[#FDECEB] text-[#B3261E] dark:border-[#F27C74]/50 dark:bg-[#4A1D19] dark:text-[#FFDAD6]',
  },
  alerta_2dias: {
    label: 'En 2 días o menos',
    cls: 'border-[#E5B85C] bg-[#FFF1D6] text-[#8A5300] dark:border-[#F5B536]/50 dark:bg-[#3D290D] dark:text-[#FFD27D]',
  },
  pendiente: {
    label: 'Pendiente',
    cls: 'border-[#E8D9B8] bg-[#FFF8EC] text-[#5E4630] dark:border-[#4A3625] dark:bg-[#312317] dark:text-[#DFCEB4]',
  },
};

export const ManejosView: React.FC<ManejosViewProps> = ({
  lote,
  granjaId,
  dispositivoId,
  activeUser,
  manejosCalculados,
  onSaveManejo,
  onDeleteManejo,
}) => {
  const isAdmin = activeUser.rol === 'Administrador';
  const [filtro, setFiltro] = useState<'todos' | 'pendientes' | 'ejecutadas'>('todos');
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<ManejoSanitario | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<ManejoSanitario | null>(null);

  const [diaVida, setDiaVida] = useState('8');
  const [descripcion, setDescripcion] = useState('');
  const [via, setVia] = useState<ViaAplicacion>('agua');
  const [dosisPedir, setDosisPedir] = useState('1.000 dosis');
  const [proveedorEjecutante, setProveedorEjecutante] = useState('');
  const [identificacionProducto, setIdentificacionProducto] = useState('');
  const [jornales, setJornales] = useState('1');
  const [costoLote, setCostoLote] = useState('0');
  const [fechaEjecutada, setFechaEjecutada] = useState('');
  const [observaciones, setObservaciones] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const resumen = useMemo(() => {
    const vencidas = manejosCalculados.filter((m) => m.estado === 'vencida').length;
    const alerta2 = manejosCalculados.filter((m) => m.estado === 'alerta_2dias').length;
    const pendientes = manejosCalculados.filter((m) => m.estado === 'pendiente').length;
    const ejecutadas = manejosCalculados.filter((m) => m.estado === 'ejecutada').length;
    const costoTotal = manejosCalculados.reduce((acc, m) => acc + (m.raw.costoLote || 0), 0);
    return { vencidas, alerta2, pendientes, ejecutadas, costoTotal };
  }, [manejosCalculados]);

  const listaFiltrada = useMemo(() => {
    if (filtro === 'ejecutadas') return manejosCalculados.filter((m) => m.estado === 'ejecutada');
    if (filtro === 'pendientes') return manejosCalculados.filter((m) => m.estado !== 'ejecutada');
    return manejosCalculados;
  }, [manejosCalculados, filtro]);

  const startNew = () => {
    setEditing(null);
    setDiaVida('8');
    setDescripcion('');
    setVia('agua');
    setDosisPedir(`${formatInteger(lote.pollitasRecibidas)} dosis`);
    setProveedorEjecutante(lote.servicioTecnico || '');
    setIdentificacionProducto('');
    setJornales('1');
    setCostoLote('0');
    setFechaEjecutada('');
    setObservaciones('');
    setErrorMsg(null);
    setShowForm(true);
  };

  const startEdit = (m: ManejoSanitario) => {
    setEditing(m);
    setDiaVida(String(m.diaVida));
    setDescripcion(m.descripcion);
    setVia(m.via);
    setDosisPedir(m.dosisPedir);
    setProveedorEjecutante(m.proveedorEjecutante);
    setIdentificacionProducto(m.identificacionProducto);
    setJornales(String(m.jornales));
    setCostoLote(String(m.costoLote));
    setFechaEjecutada(m.fechaEjecutada ?? '');
    setObservaciones(m.observaciones);
    setErrorMsg(null);
    setShowForm(true);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const diaNum = Math.max(1, Math.round(Number(diaVida) || 0));
    if (!descripcion.trim()) {
      setErrorMsg('Escribe el nombre de la vacuna o manejo.');
      return;
    }
    const nowIso = new Date().toISOString();
    const hlc = nextHlc(dispositivoId);
    const rec: ManejoSanitario = {
      id: editing ? editing.id : generateUUID(),
      granjaId,
      dispositivoId,
      creadoEn: editing ? editing.creadoEn : nowIso,
      actualizadoEn: hlc,
      eliminadoEn: null,
      autor: `${activeUser.nombre} (${activeUser.rol})`,
      loteId: lote.id,
      diaVida: diaNum,
      fechaEjecutada: fechaEjecutada.trim() ? fechaEjecutada : null,
      descripcion: descripcion.trim(),
      via,
      dosisPedir: dosisPedir.trim(),
      proveedorEjecutante: proveedorEjecutante.trim(),
      identificacionProducto: identificacionProducto.trim(),
      jornales: Math.max(0, Number(jornales) || 0),
      costoLote: isAdmin ? Math.max(0, Number(costoLote) || 0) : editing?.costoLote ?? 0,
      observaciones: observaciones.trim(),
    };
    onSaveManejo(rec);
    setShowForm(false);
    setEditing(null);
  };

  const toggleEjecutadaHoy = (m: ManejoSanitarioCalculado) => {
    const nowIso = new Date().toISOString();
    const updated: ManejoSanitario = {
      ...m.raw,
      dispositivoId,
      actualizadoEn: nextHlc(dispositivoId),
      autor: `${activeUser.nombre} (${activeUser.rol})`,
      fechaEjecutada: m.raw.fechaEjecutada ? null : todayISO(),
    };
    void nowIso;
    onSaveManejo(updated);
  };

  const diaNumPreview = Math.max(1, Math.round(Number(diaVida) || 1));
  const semanaPreview = Math.ceil(diaNumPreview / 7);
  const fechaProgramadaPreview = addDaysISO(lote.fechaNacimiento, diaNumPreview - 1);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className={`text-xl sm:text-2xl ${FARM_UI.headingText}`}>
            Calendario sanitario y manejos
          </h1>
          <p className={`text-sm ${FARM_UI.mutedText}`}>
            {lote.numeroLote} · Vacunas, despique, traslados y alertas 2 días antes
          </p>
        </div>
        <div className="flex items-center gap-2">
          <HelpButton
            title="Calendario sanitario"
            body="Escribe el día de vida y la app calcula automáticamente la semana y la fecha programada a partir del nacimiento del lote. Avisamos en color amarillo cuando faltan 2 días o menos, y en rojo si ya se venció."
          />
          <button
            type="button"
            onClick={startNew}
            className={FARM_UI.btnPrimary}
          >
            <Plus className="h-5 w-5" strokeWidth={2} />
            Agregar
          </button>
        </div>
      </div>

      {/* Resumen de estados */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className={`p-3.5 ${FARM_UI.alertDanger}`}>
          <p className="text-[13px] font-bold">Vencidas</p>
          <p className="mt-1 font-display text-2xl font-extrabold tabular-nums">
            {resumen.vencidas}
          </p>
        </div>
        <div className={`p-3.5 ${FARM_UI.alertWarning}`}>
          <p className="text-[13px] font-bold">En ≤ 2 días</p>
          <p className="mt-1 font-display text-2xl font-extrabold text-[#2B1D10] tabular-nums dark:text-[#FFF8EC]">
            {resumen.alerta2}
          </p>
        </div>
        <div className={`p-3.5 ${FARM_UI.alertSuccess}`}>
          <p className="text-[13px] font-bold">Ejecutadas</p>
          <p className="mt-1 font-display text-2xl font-extrabold tabular-nums">
            {resumen.ejecutadas}
          </p>
        </div>
        <div className={`p-3.5 ${FARM_UI.card}`}>
          <p className={`text-[13px] font-bold ${FARM_UI.mutedText}`}>
            {isAdmin ? 'Costo acumulado' : 'Pendientes'}
          </p>
          <p className={`mt-1 text-xl tabular-nums ${FARM_UI.headingText}`}>
            {isAdmin ? formatCOP(resumen.costoTotal) : resumen.pendientes}
          </p>
        </div>
      </div>

      {/* Formulario crear/editar */}
      {showForm && (
        <form
          onSubmit={handleSubmit}
          className={`p-5 ${FARM_UI.card}`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E8D9B8] pb-3 dark:border-[#4A3625]">
            <h2 className={`text-base ${FARM_UI.headingText}`}>
              {editing ? 'Editar manejo sanitario' : 'Agregar manejo o vacuna'}
            </h2>
            <span className="text-[13px] font-bold text-[#1F4A2A] tabular-nums dark:text-[#7CD481]">
              Sem. {semanaPreview} · Fecha prog: {formatDateCO(fechaProgramadaPreview)}
            </span>
          </div>

          {errorMsg && (
            <div className={`mt-3 px-3.5 py-2 text-sm font-medium ${FARM_UI.alertDanger}`}>
              {errorMsg}
            </div>
          )}

          <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <div>
              <label className={`block font-semibold ${FARM_UI.helperText}`}>
                Día de vida *
              </label>
              <input
                type="number"
                inputMode="numeric"
                min={1}
                value={diaVida}
                onChange={(e) => setDiaVida(e.target.value)}
                className={`mt-1 ${FARM_UI.input} tabular-nums`}
                required
              />
            </div>

            <div className="sm:col-span-2">
              <label className={`block font-semibold ${FARM_UI.helperText}`}>
                Vacuna o actividad *
              </label>
              <input
                type="text"
                value={descripcion}
                onChange={(e) => setDescripcion(e.target.value)}
                placeholder="Ej. Newcastle + Bronquitis"
                className={`mt-1 ${FARM_UI.input}`}
                required
              />
            </div>

            <div>
              <label className={`block font-semibold ${FARM_UI.helperText}`}>
                Vía de aplicación
              </label>
              <select
                value={via}
                onChange={(e) => setVia(e.target.value as ViaAplicacion)}
                className={`mt-1 ${FARM_UI.input}`}
              >
                {VIAS.map((v) => (
                  <option key={v.value} value={v.value}>
                    {v.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className={`block font-semibold ${FARM_UI.helperText}`}>
                Dosis a pedir
              </label>
              <input
                type="text"
                value={dosisPedir}
                onChange={(e) => setDosisPedir(e.target.value)}
                placeholder="Ej. 1.000 dosis"
                className={`mt-1 ${FARM_UI.input}`}
              />
            </div>

            <div>
              <label className={`block font-semibold ${FARM_UI.helperText}`}>
                Fecha ejecutada (si ya se aplicó)
              </label>
              <input
                type="date"
                value={fechaEjecutada}
                onChange={(e) => setFechaEjecutada(e.target.value)}
                className={`mt-1 ${FARM_UI.input} tabular-nums`}
              />
            </div>

            <div>
              <label className={`block font-semibold ${FARM_UI.helperText}`}>
                Proveedor / Ejecutante
              </label>
              <input
                type="text"
                value={proveedorEjecutante}
                onChange={(e) => setProveedorEjecutante(e.target.value)}
                className={`mt-1 ${FARM_UI.input}`}
              />
            </div>

            <div>
              <label className={`block font-semibold ${FARM_UI.helperText}`}>
                Marca y lote del producto
              </label>
              <input
                type="text"
                value={identificacionProducto}
                onChange={(e) => setIdentificacionProducto(e.target.value)}
                placeholder="Ej. Nobilis · Lote NB-44"
                className={`mt-1 ${FARM_UI.input}`}
              />
            </div>

            <div>
              <label className={`block font-semibold ${FARM_UI.helperText}`}>
                Jornales
              </label>
              <input
                type="number"
                inputMode="decimal"
                min={0}
                step="0.5"
                value={jornales}
                onChange={(e) => setJornales(e.target.value)}
                className={`mt-1 ${FARM_UI.input} tabular-nums`}
              />
            </div>

            {isAdmin && (
              <div>
                <label className={`block font-semibold ${FARM_UI.helperText}`}>
                  Costo del lote (COP)
                </label>
                <input
                  type="number"
                  inputMode="numeric"
                  min={0}
                  value={costoLote}
                  onChange={(e) => setCostoLote(e.target.value)}
                  className={`mt-1 ${FARM_UI.input} tabular-nums`}
                />
              </div>
            )}

            <div className="sm:col-span-2">
              <label className={`block font-semibold ${FARM_UI.helperText}`}>
                Observaciones
              </label>
              <input
                type="text"
                value={observaciones}
                onChange={(e) => setObservaciones(e.target.value)}
                className={`mt-1 ${FARM_UI.input}`}
              />
            </div>
          </div>

          <div className="mt-5 flex flex-wrap justify-end gap-3">
            <button
              type="button"
              onClick={() => setShowForm(false)}
              className={FARM_UI.btnSecondary}
            >
              Cancelar
            </button>
            <button
              type="submit"
              className={FARM_UI.btnPrimary}
            >
              Guardar manejo
            </button>
          </div>
        </form>
      )}

      {/* Filtros */}
      <div className="inline-flex rounded-full border border-[#E8D9B8] bg-[#FFFFFF] p-1 dark:border-[#4A3625] dark:bg-[#261B12]">
        {(['todos', 'pendientes', 'ejecutadas'] as const).map((f) => (
          <button
            key={f}
            type="button"
            onClick={() => setFiltro(f)}
            className={`min-h-[44px] rounded-full px-4 text-sm font-bold capitalize transition-colors ${
              filtro === f
                ? 'bg-[#1F4A2A] text-white dark:bg-[#2B6A3B]'
                : 'text-[#5E4630] dark:text-[#DFCEB4]'
            }`}
          >
            {f === 'todos' ? 'Todos' : f === 'pendientes' ? 'Por hacer' : 'Ejecutadas'}
          </button>
        ))}
      </div>

      {/* Lista de tarjetas móvil + tabla adaptable */}
      {listaFiltrada.length === 0 ? (
        <div className={`p-8 text-center ${FARM_UI.card}`}>
          <HenNestIllustration className="mx-auto mb-2 h-28 w-36" />
          <p className={`mt-2 text-base ${FARM_UI.headingText}`}>
            No hay manejos sanitarios en esta vista
          </p>
          <p className={`mt-1 text-sm ${FARM_UI.mutedText}`}>
            Agrega vacunas o actividades por día de vida para recibir alertas automáticas.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {listaFiltrada.map((m) => {
            const badge = BADGE_BY_ESTADO[m.estado];
            return (
              <div
                key={m.raw.id}
                className={`p-4 ${FARM_UI.card}`}
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded-full border border-[#E8D9B8] bg-[#FFF8EC] px-3 py-1 text-[13px] font-bold text-[#2B1D10] tabular-nums dark:border-[#4A3625] dark:bg-[#312317] dark:text-[#FFF8EC]">
                        Día {m.raw.diaVida} · Sem. {m.semana}
                      </span>
                      <span className={`inline-flex items-center gap-1 rounded-full border px-3 py-1 text-[13px] font-bold ${badge.cls}`}>
                        {m.estado === 'ejecutada' ? (
                          <CheckCircle2 className="h-3.5 w-3.5" strokeWidth={2} />
                        ) : m.estado === 'vencida' || m.estado === 'alerta_2dias' ? (
                          <AlertTriangle className="h-3.5 w-3.5" strokeWidth={2} />
                        ) : (
                          <Clock className="h-3.5 w-3.5" strokeWidth={2} />
                        )}
                        {badge.label}
                      </span>
                    </div>
                    <h3 className={`mt-2 text-base ${FARM_UI.headingText}`}>
                      {m.raw.descripcion}
                    </h3>
                    <p className={`mt-0.5 text-sm ${FARM_UI.mutedText}`}>
                      Prog: <strong className="tabular-nums">{formatDateCO(m.fechaProgramada)}</strong>
                      {' · '}Vía: <span className="capitalize">{m.raw.via}</span>
                      {m.raw.dosisPedir ? ` · ${m.raw.dosisPedir}` : ''}
                    </p>
                    {(m.raw.identificacionProducto || m.raw.proveedorEjecutante) && (
                      <p className={`mt-1 text-[13px] ${FARM_UI.mutedText}`}>
                        {m.raw.identificacionProducto}
                        {m.raw.identificacionProducto && m.raw.proveedorEjecutante ? ' · ' : ''}
                        {m.raw.proveedorEjecutante}
                      </p>
                    )}
                    {m.raw.fechaEjecutada && (
                      <p className="mt-1 text-[13px] font-bold text-[#2E7D32] dark:text-[#7CD481]">
                        Ejecutada el {formatDateCO(m.raw.fechaEjecutada)}
                      </p>
                    )}
                    {isAdmin && m.raw.costoLote > 0 && (
                      <p className="mt-1 text-[13px] font-bold text-[#2B1D10] tabular-nums dark:text-[#FFF8EC]">
                        Costo: {formatCOP(m.raw.costoLote)}
                      </p>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => toggleEjecutadaHoy(m)}
                      className={
                        m.raw.fechaEjecutada
                          ? `${FARM_UI.btnSecondary} !px-4 text-[13px]`
                          : `${FARM_UI.btnSuccess} !px-4 text-[13px]`
                      }
                    >
                      <Check className="h-4 w-4" strokeWidth={2} />
                      {m.raw.fechaEjecutada ? 'Desmarcar' : 'Marcar aplicada'}
                    </button>
                    <button
                      type="button"
                      onClick={() => startEdit(m.raw)}
                      className="flex min-h-[48px] min-w-[48px] items-center justify-center rounded-full border-2 border-[#E8D9B8] text-[#2B1D10] hover:bg-[#FFF8EC] dark:border-[#4A3625] dark:text-[#FFF8EC] dark:hover:bg-[#312317]"
                      aria-label="Editar manejo"
                    >
                      <Edit3 className="h-4 w-4" strokeWidth={2} />
                    </button>
                    {isAdmin && (
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(m.raw)}
                        className="flex min-h-[48px] min-w-[48px] items-center justify-center rounded-full border-2 border-[#B3261E]/40 text-[#B3261E] hover:bg-[#FDECEB] dark:border-[#F27C74]/50 dark:text-[#F27C74] dark:hover:bg-[#4A1D19]"
                        aria-label="Eliminar manejo"
                      >
                        <Trash2 className="h-4 w-4" strokeWidth={2} />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title={`Eliminar "${deleteTarget?.descripcion ?? ''}"`}
        description="Este registro quedará oculto y podrás usar Deshacer justo después."
        confirmLabel="Eliminar"
        tone="danger"
        onConfirm={() => {
          if (deleteTarget) onDeleteManejo(deleteTarget.id);
          setDeleteTarget(null);
        }}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
};
