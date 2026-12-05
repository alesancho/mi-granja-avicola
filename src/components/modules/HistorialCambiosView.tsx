import React, { useMemo, useState } from 'react';
import {
  Calendar,
  Filter,
  History,
  Lock,
  Pencil,
  PlusCircle,
  ShieldCheck,
  Trash2,
  User,
  X,
} from 'lucide-react';
import {
  FarmMember,
  HistorialCambio,
  HistorialCambioAccion,
  HistorialCambioTipoDato,
  UserProfile,
} from '../../types/farm';
import { FARM_UI } from '../../theme/farmTheme';
import {
  cleanNombrePersona,
  filterHistorialCambiosForRole,
  HISTORIAL_TIPO_DATO_LABELS,
} from '../../utils/calculations';
import { formatDateCO, formatHora12CO, todayISO } from '../../utils/formatters';

interface HistorialCambiosViewProps {
  entries: HistorialCambio[];
  activeUser: UserProfile;
  actorUid?: string | null;
  farmMembers?: FarmMember[];
}

const ACCION_META: Record<
  HistorialCambioAccion,
  {
    label: string;
    verb: string;
    badgeCls: string;
    pillCls: string;
  }
> = {
  creo: {
    label: 'Creó',
    verb: 'Creación',
    badgeCls:
      'bg-[#EAF5EB] text-[#2E7D32] dark:bg-[#1B341E] dark:text-[#7CD481]',
    pillCls:
      'bg-[#EAF5EB] text-[#1F4A2A] dark:bg-[#1B341E] dark:text-[#A8E6AC]',
  },
  edito: {
    label: 'Editó',
    verb: 'Edición',
    badgeCls:
      'bg-[#E6F2F8] text-[#1E5A78] dark:bg-[#15313F] dark:text-[#7CC2E4]',
    pillCls:
      'bg-[#E6F2F8] text-[#1E5A78] dark:bg-[#15313F] dark:text-[#9FD5EE]',
  },
  elimino: {
    label: 'Eliminó',
    verb: 'Eliminación',
    badgeCls:
      'bg-[#FDECEB] text-[#B3261E] dark:bg-[#4A1D19] dark:text-[#FFDAD6]',
    pillCls:
      'bg-[#FDECEB] text-[#B3261E] dark:bg-[#4A1D19] dark:text-[#FFDAD6]',
  },
};

const MONEY_TIPOS = new Set<HistorialCambioTipoDato>(['abono', 'gasto', 'precio']);

const AccionIcon: React.FC<{ accion: HistorialCambioAccion; className?: string }> = ({
  accion,
  className = 'h-5 w-5',
}) => {
  if (accion === 'creo') return <PlusCircle className={className} strokeWidth={2.1} />;
  if (accion === 'edito') return <Pencil className={className} strokeWidth={2.1} />;
  return <Trash2 className={className} strokeWidth={2.1} />;
};

export const HistorialCambiosView: React.FC<HistorialCambiosViewProps> = ({
  entries,
  activeUser,
  actorUid = null,
  farmMembers = [],
}) => {
  const isAdmin = activeUser.rol === 'Administrador';
  const hoy = todayISO();

  const [filtroPersona, setFiltroPersona] = useState<string>('todos');
  const [filtroTipoDato, setFiltroTipoDato] = useState<HistorialCambioTipoDato | 'todos'>('todos');
  const [filtroFecha, setFiltroFecha] = useState<string>('');
  const [selectedEntry, setSelectedEntry] = useState<HistorialCambio | null>(null);

  const personasDisponibles = useMemo(() => {
    const map = new Map<string, string>();
    for (const m of farmMembers) {
      if (m.eliminadoEn) continue;
      const clean = cleanNombrePersona(m.nombre);
      if (clean) map.set(clean.toLowerCase(), clean);
    }
    for (const e of entries) {
      if (e.eliminadoEn) continue;
      const clean = cleanNombrePersona(e.autorNombre);
      if (clean && !map.has(clean.toLowerCase())) {
        map.set(clean.toLowerCase(), clean);
      }
    }
    return Array.from(map.values()).sort((a, b) => a.localeCompare(b, 'es'));
  }, [entries, farmMembers]);

  const tiposPermitidos = useMemo(() => {
    const allTipos = Object.keys(HISTORIAL_TIPO_DATO_LABELS) as HistorialCambioTipoDato[];
    if (isAdmin) return allTipos;
    return allTipos.filter((t) => !MONEY_TIPOS.has(t));
  }, [isAdmin]);

  const filteredEntries = useMemo(
    () =>
      filterHistorialCambiosForRole({
        entries,
        rol: activeUser.rol,
        actorUid: actorUid || activeUser.id,
        actorNombre: activeUser.nombre,
        hoy,
        filtroPersona: isAdmin ? filtroPersona : 'todos',
        filtroTipoDato,
        filtroFecha: isAdmin ? filtroFecha : '',
      }),
    [
      entries,
      activeUser.rol,
      activeUser.id,
      activeUser.nombre,
      actorUid,
      hoy,
      isAdmin,
      filtroPersona,
      filtroTipoDato,
      filtroFecha,
    ]
  );

  const hasActiveFilters =
    filtroTipoDato !== 'todos' || (isAdmin && (filtroPersona !== 'todos' || filtroFecha !== ''));

  const clearFilters = () => {
    setFiltroPersona('todos');
    setFiltroTipoDato('todos');
    setFiltroFecha('');
  };

  return (
    <div className="space-y-4">
      {/* Encabezado */}
      <div className={`p-4 sm:p-5 ${FARM_UI.card}`}>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#E6F2F8] text-[#1E5A78] dark:bg-[#15313F] dark:text-[#7CC2E4]">
              <History className="h-5 w-5" strokeWidth={2.1} />
            </div>
            <div>
              <h1 className={`text-lg ${FARM_UI.headingText}`}>Historial de cambios</h1>
              <p className={`mt-0.5 text-[13px] ${FARM_UI.mutedText}`}>
                {isAdmin
                  ? 'Registro automático de quién creó, editó o eliminó cada dato. Se conserva por 90 días.'
                  : 'Mostrando solo tus cambios de hoy (sin valores de dinero).'}
              </p>
            </div>
          </div>

          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#F7F1E3] px-3 py-1 text-[13px] font-bold text-[#5E4630] dark:bg-[#2F2116] dark:text-[#DFCEB4]">
            <Lock className="h-3.5 w-3.5" strokeWidth={2} />
            Solo lectura
          </span>
        </div>

        {!isAdmin && (
          <div className={`mt-3 flex items-center gap-2 rounded-2xl px-3.5 py-2.5 text-[13px] font-semibold ${FARM_UI.alertWarning}`}>
            <ShieldCheck className="h-4 w-4 shrink-0" strokeWidth={2} />
            <span>
              Mostrando solo tus cambios de hoy ({formatDateCO(hoy)}) sin montos de dinero.
            </span>
          </div>
        )}

        {/* Filtros */}
        <div className="mt-4 space-y-2.5 border-t border-[#E8D9B8] pt-3.5 dark:border-[#4A3625]">
          <div className="flex items-center justify-between gap-2">
            <span className={`inline-flex items-center gap-1.5 text-[13px] font-bold ${FARM_UI.mutedText}`}>
              <Filter className="h-3.5 w-3.5" strokeWidth={2} />
              Filtros
            </span>
            {hasActiveFilters && (
              <button
                type="button"
                onClick={clearFilters}
                className="text-[13px] font-bold text-[#1E5A78] underline underline-offset-2 dark:text-[#7CC2E4]"
              >
                Limpiar filtros
              </button>
            )}
          </div>

          <div
            className={`grid grid-cols-1 gap-2.5 ${
              isAdmin ? 'sm:grid-cols-3' : 'sm:grid-cols-1'
            }`}
          >
            {isAdmin && (
              <div>
                <label className={`block text-[13px] font-semibold ${FARM_UI.mutedText}`}>
                  Persona
                </label>
                <div className="relative mt-1">
                  <select
                    aria-label="Filtrar por persona"
                    value={filtroPersona}
                    onChange={(e) => setFiltroPersona(e.target.value)}
                    className={`${FARM_UI.input} !min-h-[46px] !text-sm`}
                  >
                    <option value="todos">Todas las personas</option>
                    {personasDisponibles.map((p) => (
                      <option key={p} value={p}>
                        {p}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            )}

            <div>
              <label className={`block text-[13px] font-semibold ${FARM_UI.mutedText}`}>
                Tipo de dato
              </label>
              <select
                aria-label="Filtrar por tipo de dato"
                value={filtroTipoDato}
                onChange={(e) =>
                  setFiltroTipoDato(e.target.value as HistorialCambioTipoDato | 'todos')
                }
                className={`mt-1 ${FARM_UI.input} !min-h-[46px] !text-sm`}
              >
                <option value="todos">Todos los tipos</option>
                {tiposPermitidos.map((t) => (
                  <option key={t} value={t}>
                    {HISTORIAL_TIPO_DATO_LABELS[t]}
                  </option>
                ))}
              </select>
            </div>

            {isAdmin && (
              <div>
                <label className={`block text-[13px] font-semibold ${FARM_UI.mutedText}`}>
                  Fecha
                </label>
                <input
                  type="date"
                  aria-label="Filtrar por fecha"
                  value={filtroFecha}
                  max={hoy}
                  onChange={(e) => setFiltroFecha(e.target.value)}
                  className={`mt-1 ${FARM_UI.input} !min-h-[46px] !text-sm`}
                />
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Lista de cambios */}
      {filteredEntries.length === 0 ? (
        <div className={`p-6 text-center ${FARM_UI.card}`}>
          <History className="mx-auto h-9 w-9 text-[#9C8668] dark:text-[#A38F73]" strokeWidth={1.8} />
          <p className={`mt-2 text-base ${FARM_UI.headingText}`}>
            No hay cambios para mostrar
          </p>
          <p className={`mt-1 text-[13px] ${FARM_UI.mutedText}`}>
            {hasActiveFilters
              ? 'Prueba quitando o cambiando los filtros.'
              : isAdmin
              ? 'Cuando tú o tu equipo creen, editen o eliminen registros, aparecerán aquí automáticamente.'
              : 'Hoy aún no has registrado o editado movimientos desde tu usuario.'}
          </p>
        </div>
      ) : (
        <div className="space-y-2.5">
          <p className={`px-1 text-[13px] font-semibold ${FARM_UI.mutedText}`}>
            {filteredEntries.length} {filteredEntries.length === 1 ? 'cambio registrado' : 'cambios registrados'}
          </p>

          {filteredEntries.map((item) => {
            const meta = ACCION_META[item.accion];
            const horaBonita = formatHora12CO(item.fechaHoraISO || item.hora);
            const tipoLabel = HISTORIAL_TIPO_DATO_LABELS[item.tipoDato] || item.tipoDato;

            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setSelectedEntry(item)}
                className={`flex w-full items-start gap-3 p-3.5 text-left transition-transform active:scale-[0.995] ${FARM_UI.card}`}
              >
                <div
                  className={`mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-full ${meta.badgeCls}`}
                >
                  <AccionIcon accion={item.accion} className="h-5 w-5" />
                </div>

                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[12px] font-extrabold ${meta.pillCls}`}
                    >
                      {meta.label}
                    </span>
                    <span className="rounded-full bg-[#F7F1E3] px-2.5 py-0.5 text-[12px] font-bold text-[#5E4630] dark:bg-[#2F2116] dark:text-[#DFCEB4]">
                      {tipoLabel}
                    </span>
                    {item.loteNombre && (
                      <span className="rounded-full bg-[#FFFDF7] px-2 py-0.5 text-[12px] font-semibold text-[#5E4630] ring-1 ring-[#E8D9B8] dark:bg-[#1A120B] dark:text-[#DFCEB4] dark:ring-[#4A3625]">
                        {item.loteNombre}
                      </span>
                    )}
                  </div>

                  <p className="mt-1.5 text-[15px] font-bold leading-snug text-[#2B1D10] dark:text-[#FFF8EC]">
                    {item.resumenCorto}
                  </p>

                  <div className={`mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px] ${FARM_UI.mutedText}`}>
                    <span className="inline-flex items-center gap-1 font-semibold text-[#2B1D10] dark:text-[#FFF8EC]">
                      <User className="h-3.5 w-3.5" strokeWidth={2} />
                      {item.autorNombre} ({item.autorRol})
                    </span>
                    <span className="inline-flex items-center gap-1 tabular-nums">
                      <Calendar className="h-3.5 w-3.5" strokeWidth={2} />
                      {formatDateCO(item.fecha)}
                      {horaBonita ? ` · ${horaBonita}` : ''}
                    </span>
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      )}

      {/* Modal detalle completo (solo lectura, sin editar ni borrar) */}
      {selectedEntry && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-0 sm:items-center sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Detalle del cambio"
          onClick={() => setSelectedEntry(null)}
        >
          <div
            className="w-full max-w-lg rounded-t-3xl border border-[#E8D9B8] bg-[#FFFDF7] p-5 shadow-xl dark:border-[#4A3625] dark:bg-[#241910] sm:rounded-3xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div
                  className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full ${ACCION_META[selectedEntry.accion].badgeCls}`}
                >
                  <AccionIcon accion={selectedEntry.accion} className="h-5 w-5" />
                </div>
                <div>
                  <h2 className={`text-base ${FARM_UI.headingText}`}>
                    {ACCION_META[selectedEntry.accion].verb} ·{' '}
                    {HISTORIAL_TIPO_DATO_LABELS[selectedEntry.tipoDato] || selectedEntry.tipoDato}
                  </h2>
                  <p className={`text-[13px] ${FARM_UI.mutedText}`}>
                    {formatDateCO(selectedEntry.fecha)} ·{' '}
                    {formatHora12CO(selectedEntry.fechaHoraISO || selectedEntry.hora)}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setSelectedEntry(null)}
                className="flex h-10 w-10 items-center justify-center rounded-full border border-[#E8D9B8] text-[#5E4630] hover:bg-[#F7F1E3] dark:border-[#4A3625] dark:text-[#DFCEB4] dark:hover:bg-[#312317]"
                aria-label="Cerrar detalle"
              >
                <X className="h-5 w-5" strokeWidth={2} />
              </button>
            </div>

            <div className="mt-4 space-y-3 text-sm">
              <div className="rounded-2xl border border-[#E8D9B8] bg-white p-3.5 dark:border-[#4A3625] dark:bg-[#1A120B]">
                <p className={`text-[12px] font-bold uppercase tracking-wide ${FARM_UI.mutedText}`}>
                  Resumen
                </p>
                <p className="mt-1 font-bold text-[#2B1D10] dark:text-[#FFF8EC]">
                  {selectedEntry.resumenCorto}
                </p>
                <p className={`mt-1.5 text-[13px] leading-relaxed ${FARM_UI.mutedText}`}>
                  {selectedEntry.detalleCompleto}
                </p>
              </div>

              {(selectedEntry.valorAnterior || selectedEntry.valorNuevo) && (
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  <div className="rounded-2xl border border-[#E8D9B8] bg-white p-3 dark:border-[#4A3625] dark:bg-[#1A120B]">
                    <p className={`text-[12px] font-bold uppercase tracking-wide ${FARM_UI.mutedText}`}>
                      Valor anterior
                    </p>
                    <p className="mt-1 font-bold text-[#2B1D10] dark:text-[#FFF8EC]">
                      {selectedEntry.valorAnterior || '— (registro nuevo)'}
                    </p>
                  </div>
                  <div className="rounded-2xl border border-[#E8D9B8] bg-white p-3 dark:border-[#4A3625] dark:bg-[#1A120B]">
                    <p className={`text-[12px] font-bold uppercase tracking-wide ${FARM_UI.mutedText}`}>
                      Valor nuevo
                    </p>
                    <p className="mt-1 font-bold text-[#1F4A2A] dark:text-[#7CD481]">
                      {selectedEntry.valorNuevo || '—'}
                    </p>
                  </div>
                </div>
              )}

              <div className="rounded-2xl border border-[#E8D9B8] bg-white p-3.5 dark:border-[#4A3625] dark:bg-[#1A120B]">
                <div className="flex flex-wrap items-center justify-between gap-2 text-[13px]">
                  <span className={FARM_UI.mutedText}>Realizado por</span>
                  <span className="font-bold text-[#2B1D10] dark:text-[#FFF8EC]">
                    {selectedEntry.autorNombre} ({selectedEntry.autorRol})
                  </span>
                </div>
                {selectedEntry.loteNombre && (
                  <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2 text-[13px]">
                    <span className={FARM_UI.mutedText}>Lote</span>
                    <span className="font-bold text-[#2B1D10] dark:text-[#FFF8EC]">
                      {selectedEntry.loteNombre}
                    </span>
                  </div>
                )}
              </div>

              <p className={`text-center text-[12px] ${FARM_UI.mutedText}`}>
                Este registro es inmutable y se conserva automáticamente durante 90 días.
              </p>
            </div>

            <button
              type="button"
              onClick={() => setSelectedEntry(null)}
              className={`mt-4 w-full ${FARM_UI.btnPrimary}`}
            >
              Cerrar
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
