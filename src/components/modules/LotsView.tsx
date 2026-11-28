import React, { useState } from 'react';
import { Check, Edit3, Plus, Trash2 } from 'lucide-react';
import {
  DEFAULT_EGG_WEIGHTS,
  LINEAS_GENETICAS,
  LineaGenetica,
  Lote,
  PresentacionAlimento,
  RangoAltitud,
  UserProfile,
} from '../../types/farm';
import { getDiaVida, getFechaInicioSemana19, getSemanaVida } from '../../utils/calculations';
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
  onSelectLote: (loteId: string) => void;
  onSaveLote: (lote: Lote, isNew: boolean) => void;
  onDeleteLote: (loteId: string) => void;
  onLoadExample: () => void;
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
  onSelectLote,
  onSaveLote,
  onDeleteLote,
  onLoadExample,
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
            <>
              <button
                type="button"
                onClick={onLoadExample}
                className={FARM_UI.btnSecondary}
              >
                Cargar ejemplo
              </button>
              <button
                type="button"
                onClick={startCreate}
                className={FARM_UI.btnPrimary}
              >
                <Plus className="h-4 w-4" strokeWidth={2.25} />
                Nuevo lote
              </button>
            </>
          )}
        </div>
      </div>

      {isCreating && isAdmin && (
        <form
          onSubmit={handleSubmit}
          className={`p-5 ${FARM_UI.card}`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#DCC3A1] pb-3 dark:border-[#5C402D]">
            <h2 className={`text-base ${FARM_UI.headingText}`}>
              {editingId ? 'Editar ficha del lote' : 'Registrar nuevo lote'}
            </h2>
            <span className={`text-xs font-semibold ${FARM_UI.mutedText}`}>
              Semana 19:{' '}
              <strong className="text-[#3B2314] tabular-nums-mono dark:text-[#FFF4E2]">
                {form.fechaNacimiento
                  ? formatDateCO(getFechaInicioSemana19(form.fechaNacimiento))
                  : '-'}
              </strong>
            </span>
          </div>

          {errorMsg && (
            <div className="mt-3 rounded-2xl border border-[#C8372D]/40 bg-[#FCE8E6] px-3.5 py-2.5 text-sm font-medium text-[#731812] dark:border-[#E66358]/50 dark:bg-[#4A221F] dark:text-[#FFDAD6]">
              {errorMsg}
            </div>
          )}

          <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <div>
              <label className="block text-xs font-semibold text-[#6B4A2E] dark:text-[#DFC5A6]">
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
              <label className="block text-xs font-semibold text-[#6B4A2E] dark:text-[#DFC5A6]">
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
              <label className="block text-xs font-semibold text-[#6B4A2E] dark:text-[#DFC5A6]">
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
              <label className="block text-xs font-semibold text-[#6B4A2E] dark:text-[#DFC5A6]">
                Fecha nacimiento (Día 1) *
              </label>
              <input
                type="date"
                max={todayISO()}
                value={form.fechaNacimiento}
                onChange={(e) => setForm({ ...form, fechaNacimiento: e.target.value })}
                className={`mt-1 ${FARM_UI.input} tabular-nums-mono`}
                required
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#6B4A2E] dark:text-[#DFC5A6]">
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
                className={`mt-1 ${FARM_UI.input} tabular-nums-mono`}
                required
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#6B4A2E] dark:text-[#DFC5A6]">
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
                className={`mt-1 ${FARM_UI.input} tabular-nums-mono`}
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#6B4A2E] dark:text-[#DFC5A6]">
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
              <label className="block text-xs font-semibold text-[#6B4A2E] dark:text-[#DFC5A6]">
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
              <label className="block text-xs font-semibold text-[#6B4A2E] dark:text-[#DFC5A6]">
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
              <label className="block text-xs font-semibold text-[#6B4A2E] dark:text-[#DFC5A6]">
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
              <label className="block text-xs font-semibold text-[#6B4A2E] dark:text-[#DFC5A6]">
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
              <label className="block text-xs font-semibold text-[#6B4A2E] dark:text-[#DFC5A6]">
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
              <label className="block text-xs font-semibold text-[#6B4A2E] dark:text-[#DFC5A6]">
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
              <label className="block text-xs font-semibold text-[#6B4A2E] dark:text-[#DFC5A6]">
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
              <label className="block text-xs font-semibold text-[#6B4A2E] dark:text-[#DFC5A6]">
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
            Crea tu primer lote de ponedoras o carga el ejemplo de Granja Eco Huevos (Lote 3, Isa
            Brown) para probar todos los cálculos.
          </p>
          <div className="mt-5 flex flex-wrap justify-center gap-3">
            <button
              type="button"
              onClick={onLoadExample}
              className={FARM_UI.btnSecondary}
            >
              Cargar datos de ejemplo
            </button>
            {isAdmin && (
              <button
                type="button"
                onClick={startCreate}
                className={FARM_UI.btnPrimary}
              >
                Crear primer lote
              </button>
            )}
          </div>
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
                    ? '!border-2 !border-[#C8372D] dark:!border-[#E66358]'
                    : ''
                }`}
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className={`text-xs font-semibold ${FARM_UI.mutedText}`}>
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
                          ? `${FARM_UI.btnSuccess} !px-4 text-xs`
                          : `${FARM_UI.btnSecondary} !px-4 text-xs`
                      }
                    >
                      {isActive && <Check className="h-4 w-4" strokeWidth={2.5} />}
                      {isActive ? 'Lote activo' : 'Usar este lote'}
                    </button>
                    {isAdmin && (
                      <>
                        <button
                          type="button"
                          onClick={() => startEdit(lote)}
                          className="flex min-h-[48px] min-w-[48px] items-center justify-center rounded-full border-2 border-[#DCC3A1] text-[#3B2314] hover:bg-[#F7EBD5] dark:border-[#5C402D] dark:text-[#FFF4E2] dark:hover:bg-[#3F2B20]"
                          aria-label="Editar lote"
                        >
                          <Edit3 className="h-4 w-4" strokeWidth={2.25} />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(lote)}
                          className="flex min-h-[48px] min-w-[48px] items-center justify-center rounded-full border-2 border-[#C8372D]/40 text-[#C8372D] hover:bg-[#FCE8E6] dark:border-[#E66358]/50 dark:text-[#E66358] dark:hover:bg-[#4A221F]"
                          aria-label="Eliminar lote"
                        >
                          <Trash2 className="h-4 w-4" strokeWidth={2.25} />
                        </button>
                      </>
                    )}
                  </div>
                </div>

                <div className="mt-4 grid grid-cols-2 gap-3 border-t border-[#E5D1B3] pt-4 text-xs sm:grid-cols-3 lg:grid-cols-6 dark:border-[#5C402D]">
                  <div>
                    <span className={FARM_UI.mutedText}>Nacimiento</span>
                    <p className="mt-0.5 font-semibold text-[#3B2314] tabular-nums-mono dark:text-[#FFF4E2]">
                      {formatDateCO(lote.fechaNacimiento)}
                    </p>
                  </div>
                  <div>
                    <span className={FARM_UI.mutedText}>Inicio S19</span>
                    <p className="mt-0.5 font-semibold text-[#3B2314] tabular-nums-mono dark:text-[#FFF4E2]">
                      {formatDateCO(fechaSem19)}
                    </p>
                  </div>
                  <div>
                    <span className={FARM_UI.mutedText}>Edad hoy</span>
                    <p className="mt-0.5 font-semibold text-[#3B2314] tabular-nums-mono dark:text-[#FFF4E2]">
                      Sem. {semHoy} ({formatInteger(diaHoy)} d)
                    </p>
                  </div>
                  <div>
                    <span className={FARM_UI.mutedText}>Recibidas</span>
                    <p className="mt-0.5 font-semibold text-[#3B2314] tabular-nums-mono dark:text-[#FFF4E2]">
                      {formatInteger(lote.pollitasRecibidas)}
                    </p>
                  </div>
                  <div>
                    <span className={FARM_UI.mutedText}>Encasetadas</span>
                    <p className="mt-0.5 font-semibold text-[#3B2314] tabular-nums-mono dark:text-[#FFF4E2]">
                      {formatInteger(encasetadas)}
                    </p>
                  </div>
                  <div>
                    <span className={FARM_UI.mutedText}>Alimento</span>
                    <p className="mt-0.5 font-semibold text-[#3B2314] dark:text-[#FFF4E2]">
                      {getPresentacionLabel(lote.presentacionAlimento)}
                    </p>
                  </div>
                </div>

                <p className={`mt-3 text-[11px] ${FARM_UI.mutedText}`}>
                  Último cambio por {lote.autor} · {formatDateTimeCO(lote.creadoEn)}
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
