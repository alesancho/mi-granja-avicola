import React, { useState } from 'react';
import { Check, Edit3, Plus, Trash2 } from 'lucide-react';
import {
  DEFAULT_EGG_WEIGHTS,
  HistorialCambio,
  LINEAS_GENETICAS,
  LineaGenetica,
  Lote,
  PresentacionAlimento,
  RangoAltitud,
  UserProfile,
} from '../../types/farm';
import {
  formatRegistroAutoria,
  getDiaVida,
  getFechaInicioSemana19,
  getSemanaVida,
} from '../../utils/calculations';
import {
  formatDateCO,
  formatDateTimeCO,
  formatInteger,
  getClimaFromAltitud,
  getPresentacionLabel,
  todayISO,
} from '../../utils/formatters';
import { generateUUID, nextHlc } from '../../utils/hlc';
import { FARM_UI } from '../../theme/farmTheme';
import { ConfirmModal } from '../ui/ConfirmModal';
import { HenNestIllustration } from '../ui/FarmIllustrations';
import { HelpButton } from '../ui/TutorialModal';

interface LotsViewProps {
  lotes: Lote[];
  activeLoteId: string | null;
  granjaId: string;
  dispositivoId: string;
  activeUser: UserProfile;
  avesEncasetadasByLote: Record<string, number>;
  historialPorRegistro?: Record<string, HistorialCambio[]>;
  onSelectLote: (loteId: string) => void;
  onSaveLote: (lote: Lote, isNew: boolean) => void;
  onDeleteLote: (loteId: string) => void;
}

type LoteFormState = Omit<
  Lote,
  'id' | 'granjaId' | 'dispositivoId' | 'creadoEn' | 'actualizadoEn' | 'eliminadoEn' | 'autor'
>;

const emptyLoteForm = (): LoteFormState => ({
  razonSocial: '',
  lineaGenetica: 'Isa Brown',
  numeroLote: '',
  fechaNacimiento: todayISO(),
  pollitasRecibidas: 1000,
  avesEncasetadasManual: null,
  directorProduccion: '',
  granjaLevante: '',
  granjaProduccion: '',
  localizacion: '',
  altitud: '1.001-1.400',
  numeroGalpon: '1',
  tipoAlojamiento: 'Piso de tierra',
  programaLuz: '',
  equipoComederosBebederos: '',
  marcaAlimento: '',
  presentacionAlimento: 'bulto_40',
  semanaTrasladoProduccion: 18,
  servicioTecnico: '',
  pesosHuevoConfig: { ...DEFAULT_EGG_WEIGHTS },
});

export const LotsView: React.FC<LotsViewProps> = ({
  lotes,
  activeLoteId,
  granjaId,
  dispositivoId,
  activeUser,
  avesEncasetadasByLote,
  historialPorRegistro,
  onSelectLote,
  onSaveLote,
  onDeleteLote,
}) => {
  const isAdmin = activeUser.rol === 'Administrador';
  const [editingId, setEditingId] = useState<string | null>(null);
  const [isCreating, setIsCreating] = useState(false);
  const [form, setForm] = useState<LoteFormState>(emptyLoteForm());
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Lote | null>(null);

  const startCreate = () => {
    setForm(emptyLoteForm());
    setEditingId(null);
    setIsCreating(true);
    setErrorMsg(null);
  };

  const startEdit = (lote: Lote) => {
    setForm({
      razonSocial: lote.razonSocial,
      lineaGenetica: lote.lineaGenetica,
      numeroLote: lote.numeroLote,
      fechaNacimiento: lote.fechaNacimiento,
      pollitasRecibidas: lote.pollitasRecibidas,
      avesEncasetadasManual: lote.avesEncasetadasManual ?? null,
      directorProduccion: lote.directorProduccion,
      granjaLevante: lote.granjaLevante,
      granjaProduccion: lote.granjaProduccion,
      localizacion: lote.localizacion,
      altitud: lote.altitud,
      numeroGalpon: lote.numeroGalpon,
      tipoAlojamiento: lote.tipoAlojamiento,
      programaLuz: lote.programaLuz,
      equipoComederosBebederos: lote.equipoComederosBebederos,
      marcaAlimento: lote.marcaAlimento,
      presentacionAlimento: lote.presentacionAlimento,
      semanaTrasladoProduccion: lote.semanaTrasladoProduccion,
      servicioTecnico: lote.servicioTecnico,
      pesosHuevoConfig: { ...lote.pesosHuevoConfig },
    });
    setEditingId(lote.id);
    setIsCreating(true);
    setErrorMsg(null);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.razonSocial.trim() || !form.numeroLote.trim()) {
      setErrorMsg('Ingresa la razón social y el número de lote.');
      return;
    }
    if (!form.fechaNacimiento) {
      setErrorMsg('Selecciona la fecha de nacimiento (primer día de vida).');
      return;
    }
    if (form.fechaNacimiento > todayISO()) {
      setErrorMsg('La fecha de nacimiento no puede ser una fecha futura.');
      return;
    }
    if (form.pollitasRecibidas <= 0) {
      setErrorMsg('Las pollitas recibidas deben ser mayores a 0.');
      return;
    }

    const now = new Date().toISOString();
    const existing = editingId ? lotes.find((l) => l.id === editingId) : null;
    const saved: Lote = {
      ...form,
      id: existing ? existing.id : generateUUID(),
      granjaId: existing ? existing.granjaId : granjaId,
      dispositivoId,
      creadoEn: existing ? existing.creadoEn : now,
      actualizadoEn: nextHlc(dispositivoId),
      eliminadoEn: null,
      autor: `${activeUser.nombre} (${activeUser.rol})`,
    };
    onSaveLote(saved, !existing);
    setIsCreating(false);
    setEditingId(null);
    setErrorMsg(null);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className={`text-xl sm:text-2xl ${FARM_UI.headingText}`}>
            Lotes y Ficha Técnica
          </h1>
          <p className={`mt-0.5 text-sm ${FARM_UI.mutedText}`}>
            Administra los lotes de ponedoras, galpón y presentación del alimento.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <HelpButton
            title="Ficha del lote"
            body="Cada lote tiene su fecha de nacimiento (día 1 de vida), número de pollitas recibidas y presentación del alimento (bulto de 40 kg, 50 kg o kilos). La app calcula automáticamente cuándo inicia la semana 19."
          />
          {isAdmin && (
            <button
              type="button"
              onClick={startCreate}
              className={FARM_UI.btnPrimary}
            >
              <Plus className="h-5 w-5" strokeWidth={2} />
              Agregar lote
            </button>
          )}
        </div>
      </div>

      {isCreating && isAdmin && (
        <form
          onSubmit={handleSubmit}
          className={`p-5 ${FARM_UI.card}`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E8D9B8] pb-3 dark:border-[#4A3625]">
            <h2 className={`text-base ${FARM_UI.headingText}`}>
              {editingId ? 'Editar ficha del lote' : 'Registrar nuevo lote'}
            </h2>
            <span className={FARM_UI.helperText}>
              Semana 19:{' '}
              <strong className="text-[#2B1D10] tabular-nums dark:text-[#FFF8EC]">
                {form.fechaNacimiento
                  ? formatDateCO(getFechaInicioSemana19(form.fechaNacimiento))
                  : '-'}
              </strong>
            </span>
          </div>

          {errorMsg && (
            <div className={`${FARM_UI.alertDanger} mt-3 px-3.5 py-2.5 text-sm font-medium`}>
              {errorMsg}
            </div>
          )}

          <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <div>
              <label className="block text-[13px] font-semibold text-[#5E4630] dark:text-[#DFCEB4]">
                Razón social / Granja *
              </label>
              <input
                type="text"
                value={form.razonSocial}
                onChange={(e) => setForm({ ...form, razonSocial: e.target.value })}
                placeholder="Ej. Granja Eco Huevos"
                className={`mt-1 ${FARM_UI.input}`}
                required
              />
            </div>

            <div>
              <label className="block text-[13px] font-semibold text-[#5E4630] dark:text-[#DFCEB4]">
                Número de lote *
              </label>
              <input
                type="text"
                value={form.numeroLote}
                onChange={(e) => setForm({ ...form, numeroLote: e.target.value })}
                placeholder="Ej. Lote 3"
                className={`mt-1 ${FARM_UI.input}`}
                required
              />
            </div>

            <div>
              <label className="block text-[13px] font-semibold text-[#5E4630] dark:text-[#DFCEB4]">
                Línea genética *
              </label>
              <select
                value={form.lineaGenetica}
                onChange={(e) =>
                  setForm({ ...form, lineaGenetica: e.target.value as LineaGenetica })
                }
                className={`mt-1 ${FARM_UI.input}`}
              >
                {LINEAS_GENETICAS.map((lin) => (
                  <option key={lin} value={lin}>
                    {lin}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[13px] font-semibold text-[#5E4630] dark:text-[#DFCEB4]">
                Fecha nacimiento (Día 1) *
              </label>
              <input
                type="date"
                max={todayISO()}
                value={form.fechaNacimiento}
                onChange={(e) => setForm({ ...form, fechaNacimiento: e.target.value })}
                className={`mt-1 ${FARM_UI.input} tabular-nums`}
                required
              />
            </div>

            <div>
              <label className="block text-[13px] font-semibold text-[#5E4630] dark:text-[#DFCEB4]">
                Pollitas recibidas *
              </label>
              <input
                type="number"
                inputMode="numeric"
                min={1}
                value={form.pollitasRecibidas}
                onChange={(e) =>
                  setForm({ ...form, pollitasRecibidas: Math.max(0, Number(e.target.value)) })
                }
                className={`mt-1 ${FARM_UI.input} tabular-nums`}
                required
              />
            </div>

            <div>
              <label className="block text-[13px] font-semibold text-[#5E4630] dark:text-[#DFCEB4]">
                Aves encasetadas manual (opcional)
              </label>
              <input
                type="number"
                inputMode="numeric"
                min={0}
                value={form.avesEncasetadasManual ?? ''}
                onChange={(e) =>
                  setForm({
                    ...form,
                    avesEncasetadasManual:
                      e.target.value === '' ? null : Math.max(0, Number(e.target.value)),
                  })
                }
                placeholder="Automático al cerrar levante"
                className={`mt-1 ${FARM_UI.input} tabular-nums`}
              />
            </div>

            <div>
              <label className="block text-[13px] font-semibold text-[#5E4630] dark:text-[#DFCEB4]">
                Galpón
              </label>
              <input
                type="text"
                value={form.numeroGalpon}
                onChange={(e) => setForm({ ...form, numeroGalpon: e.target.value })}
                className={`mt-1 ${FARM_UI.input}`}
              />
            </div>

            <div>
              <label className="block text-[13px] font-semibold text-[#5E4630] dark:text-[#DFCEB4]">
                Localización
              </label>
              <input
                type="text"
                value={form.localizacion}
                onChange={(e) => setForm({ ...form, localizacion: e.target.value })}
                placeholder="Ej. Arauca, Quimbaya"
                className={`mt-1 ${FARM_UI.input}`}
              />
            </div>

            <div>
              <label className="block text-[13px] font-semibold text-[#5E4630] dark:text-[#DFCEB4]">
                Altitud · Clima: {getClimaFromAltitud(form.altitud)}
              </label>
              <select
                value={form.altitud}
                onChange={(e) => setForm({ ...form, altitud: e.target.value as RangoAltitud })}
                className={`mt-1 ${FARM_UI.input}`}
              >
                <option value="0-1.000">0 - 1.000 m (Cálido)</option>
                <option value="1.001-1.400">1.001 - 1.400 m (Templado)</option>
                <option value=">1.400">&gt; 1.400 m (Frío)</option>
              </select>
            </div>

            <div>
              <label className="block text-[13px] font-semibold text-[#5E4630] dark:text-[#DFCEB4]">
                Presentación alimento
              </label>
              <select
                value={form.presentacionAlimento}
                onChange={(e) =>
                  setForm({
                    ...form,
                    presentacionAlimento: e.target.value as PresentacionAlimento,
                  })
                }
                className={`mt-1 ${FARM_UI.input}`}
              >
                <option value="bulto_40">Bulto de 40 kg</option>
                <option value="bulto_50">Bulto de 50 kg</option>
                <option value="kilos">Kilos a granel</option>
              </select>
            </div>

            <div>
              <label className="block text-[13px] font-semibold text-[#5E4630] dark:text-[#DFCEB4]">
                Alojamiento
              </label>
              <input
                type="text"
                value={form.tipoAlojamiento}
                onChange={(e) => setForm({ ...form, tipoAlojamiento: e.target.value })}
                className={`mt-1 ${FARM_UI.input}`}
              />
            </div>

            <div>
              <label className="block text-[13px] font-semibold text-[#5E4630] dark:text-[#DFCEB4]">
                Comederos y bebederos
              </label>
              <input
                type="text"
                value={form.equipoComederosBebederos}
                onChange={(e) =>
                  setForm({ ...form, equipoComederosBebederos: e.target.value })
                }
                className={`mt-1 ${FARM_UI.input}`}
              />
            </div>

            <div>
              <label className="block text-[13px] font-semibold text-[#5E4630] dark:text-[#DFCEB4]">
                Marca de alimento
              </label>
              <input
                type="text"
                value={form.marcaAlimento}
                onChange={(e) => setForm({ ...form, marcaAlimento: e.target.value })}
                className={`mt-1 ${FARM_UI.input}`}
              />
            </div>

            <div>
              <label className="block text-[13px] font-semibold text-[#5E4630] dark:text-[#DFCEB4]">
                Director de producción
              </label>
              <input
                type="text"
                value={form.directorProduccion}
                onChange={(e) => setForm({ ...form, directorProduccion: e.target.value })}
                className={`mt-1 ${FARM_UI.input}`}
              />
            </div>

            <div>
              <label className="block text-[13px] font-semibold text-[#5E4630] dark:text-[#DFCEB4]">
                Servicio técnico
              </label>
              <input
                type="text"
                value={form.servicioTecnico}
                onChange={(e) => setForm({ ...form, servicioTecnico: e.target.value })}
                className={`mt-1 ${FARM_UI.input}`}
              />
            </div>
          </div>

          <div className="mt-5 flex flex-wrap justify-end gap-3">
            <button
              type="button"
              onClick={() => {
                setIsCreating(false);
                setEditingId(null);
              }}
              className={FARM_UI.btnSecondary}
            >
              Cancelar
            </button>
            <button
              type="submit"
              className={FARM_UI.btnPrimary}
            >
              {editingId ? 'Guardar cambios' : 'Crear lote'}
            </button>
          </div>
        </form>
      )}

      {lotes.length === 0 ? (
        <div className={`p-8 text-center ${FARM_UI.card}`}>
          <HenNestIllustration className="mx-auto mb-3 h-28 w-36" />
          <h2 className={`text-lg ${FARM_UI.headingText}`}>
            No hay lotes registrados
          </h2>
          <p className={`mx-auto mt-2 max-w-md text-sm ${FARM_UI.mutedText}`}>
            {isAdmin
              ? 'Crea tu primer lote real de ponedoras para comenzar a registrar recogidas, alimento y ventas.'
              : 'Pide al Administrador de la granja que cree el primer lote para comenzar a registrar.'}
          </p>
          {isAdmin && (
            <div className="mt-5 flex flex-wrap justify-center gap-3">
              <button
                type="button"
                onClick={startCreate}
                className={FARM_UI.btnPrimary}
              >
                <Plus className="h-5 w-5" strokeWidth={2} />
                Crear primer lote
              </button>
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-4">
          {lotes.map((lote) => {
            const isActive = lote.id === activeLoteId;
            const fechaSem19 = getFechaInicioSemana19(lote.fechaNacimiento);
            const diaHoy = Math.max(1, getDiaVida(lote.fechaNacimiento, todayISO()));
            const semHoy = getSemanaVida(diaHoy);
            const encasetadas = avesEncasetadasByLote[lote.id] ?? lote.pollitasRecibidas;

            return (
              <div
                key={lote.id}
                className={`p-5 transition-colors ${FARM_UI.card} ${
                  isActive
                    ? '!border-2 !border-[#1F4A2A] dark:!border-[#7CD481]'
                    : ''
                }`}
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className={`text-[13px] font-semibold ${FARM_UI.mutedText}`}>
                      {lote.razonSocial} · {lote.lineaGenetica} · Galpón {lote.numeroGalpon || '-'}
                    </p>
                    <h3 className={`mt-1 text-lg ${FARM_UI.headingText}`}>
                      {lote.numeroLote}
                    </h3>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => onSelectLote(lote.id)}
                      className={
                        isActive
                          ? `${FARM_UI.btnSuccess} !px-4 text-[13px]`
                          : `${FARM_UI.btnSecondary} !px-4 text-[13px]`
                      }
                    >
                      {isActive && <Check className="h-4 w-4" strokeWidth={2} />}
                      {isActive ? 'Lote activo' : 'Usar este lote'}
                    </button>
                    {isAdmin && (
                      <>
                        <button
                          type="button"
                          onClick={() => startEdit(lote)}
                          className="flex min-h-[48px] min-w-[48px] items-center justify-center rounded-full border-2 border-[#E8D9B8] text-[#2B1D10] hover:bg-[#FFF8EC] dark:border-[#4A3625] dark:text-[#FFF8EC] dark:hover:bg-[#312317]"
                          aria-label="Editar lote"
                        >
                          <Edit3 className="h-4 w-4" strokeWidth={2} />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(lote)}
                          className="flex min-h-[48px] min-w-[48px] items-center justify-center rounded-full border-2 border-[#B3261E]/40 text-[#B3261E] hover:bg-[#FDECEB] dark:border-[#F27C74]/50 dark:text-[#F27C74] dark:hover:bg-[#4A1D19]"
                          aria-label="Eliminar lote"
                        >
                          <Trash2 className="h-4 w-4" strokeWidth={2} />
                        </button>
                      </>
                    )}
                  </div>
                </div>

                <div className="mt-4 grid grid-cols-2 gap-3 border-t border-[#E8D9B8] pt-4 text-[13px] sm:grid-cols-3 lg:grid-cols-6 dark:border-[#4A3625]">
                  <div>
                    <span className={FARM_UI.mutedText}>Nacimiento</span>
                    <p className="mt-0.5 font-semibold text-[#2B1D10] tabular-nums dark:text-[#FFF8EC]">
                      {formatDateCO(lote.fechaNacimiento)}
                    </p>
                  </div>
                  <div>
                    <span className={FARM_UI.mutedText}>Inicio S19</span>
                    <p className="mt-0.5 font-semibold text-[#2B1D10] tabular-nums dark:text-[#FFF8EC]">
                      {formatDateCO(fechaSem19)}
                    </p>
                  </div>
                  <div>
                    <span className={FARM_UI.mutedText}>Edad hoy</span>
                    <p className="mt-0.5 font-semibold text-[#2B1D10] tabular-nums dark:text-[#FFF8EC]">
                      Sem. {semHoy} ({formatInteger(diaHoy)} d)
                    </p>
                  </div>
                  <div>
                    <span className={FARM_UI.mutedText}>Recibidas</span>
                    <p className="mt-0.5 font-semibold text-[#2B1D10] tabular-nums dark:text-[#FFF8EC]">
                      {formatInteger(lote.pollitasRecibidas)}
                    </p>
                  </div>
                  <div>
                    <span className={FARM_UI.mutedText}>Encasetadas</span>
                    <p className="mt-0.5 font-semibold text-[#2B1D10] tabular-nums dark:text-[#FFF8EC]">
                      {formatInteger(encasetadas)}
                    </p>
                  </div>
                  <div>
                    <span className={FARM_UI.mutedText}>Alimento</span>
                    <p className="mt-0.5 font-semibold text-[#2B1D10] dark:text-[#FFF8EC]">
                      {getPresentacionLabel(lote.presentacionAlimento)}
                    </p>
                  </div>
                </div>

                <p className={`mt-3 ${FARM_UI.helperText}`}>
                  {formatRegistroAutoria(lote, historialPorRegistro?.[lote.id]) ||
                    `Último cambio por ${lote.autor} · ${formatDateTimeCO(lote.creadoEn)}`}
                </p>
              </div>
            );
          })}
        </div>
      )}

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title={`Eliminar ${deleteTarget?.numeroLote ?? ''}`}
        description="Se ocultará este lote y podrás usar Deshacer justo después si te equivocaste."
        confirmLabel="Eliminar lote"
        tone="danger"
        onConfirm={() => {
          if (deleteTarget) onDeleteLote(deleteTarget.id);
          setDeleteTarget(null);
        }}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
};
