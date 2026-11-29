import React, { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, CheckCircle2, Plus, Tag, Trash2, UserPlus, X } from 'lucide-react';
import { FARM_UI } from '../../theme/farmTheme';
import {
  ClienteHuevo,
  FormaPagoVenta,
  Lote,
  PrecioCalidadHuevo,
  TipoSalidaHuevo,
  UnidadVentaHuevo,
  UserProfile,
  VentaHuevo,
  VentaHuevoDetalle,
} from '../../types/farm';
import {
  CALIDADES_VENTA_HUEVO,
  PENDIENTE_NUMERO_LABEL,
  SaldoHuevoCalidad,
  buildPreciosPorUnidades,
  calcularLineaVenta,
  calcularTotalesVenta,
  convertirPrecioEntreUnidades,
  convertirUnidadAHuevos,
  getCalidadLabel,
  getPrecioPorUnidadDesdeVigente,
  getPrecioVigentePorCalidad,
} from '../../utils/calculations';
import {
  formatCOP,
  formatDateCO,
  formatInteger,
  formatPanalesYHuevos,
  todayISO,
} from '../../utils/formatters';
import { generateUUID, nextHlc } from '../../utils/hlc';
import { QualityEggChip } from '../ui/FarmIllustrations';

interface NuevaVentaModalProps {
  open: boolean;
  lote?: Lote | null;
  granjaId: string;
  dispositivoId: string;
  activeUser: UserProfile;
  clientes: ClienteHuevo[];
  preciosCalidad: PrecioCalidadHuevo[];
  saldoPorCalidad: SaldoHuevoCalidad[];
  huevosPorPanal?: number;
  nextNumeroFacturaPreview?: string;
  serieDispositivo?: string;
  facturarSinInternet?: boolean;
  editingVenta?: VentaHuevo | null;
  onClose: () => void;
  onSaveCliente: (cli: ClienteHuevo) => Promise<void>;
  onSaveVenta: (
    venta: VentaHuevo,
    preciosNuevos?: PrecioCalidadHuevo[],
    clienteActualizado?: ClienteHuevo | null
  ) => Promise<void>;
}

interface DraftRow {
  calidad: TipoSalidaHuevo;
  cantidad: string;
  unidad: UnidadVentaHuevo;
  precioPorUnidad: string;
  precioEditadoManual: boolean;
}

const getUnidadLabels = (huevosPorPanal: number): Record<UnidadVentaHuevo, string> => ({
  huevos: 'Huevos',
  bandejas_30: `Panales (${huevosPorPanal})`,
  docenas: 'Docenas (12)',
});

export const NuevaVentaModal: React.FC<NuevaVentaModalProps> = ({
  open,
  granjaId,
  dispositivoId,
  activeUser,
  clientes,
  preciosCalidad,
  saldoPorCalidad,
  huevosPorPanal = 30,
  nextNumeroFacturaPreview = '01',
  serieDispositivo = '',
  facturarSinInternet = false,
  editingVenta = null,
  onClose,
  onSaveCliente,
  onSaveVenta,
}) => {
  const UNIDAD_LABELS = getUnidadLabels(huevosPorPanal);
  const isAdmin = activeUser.rol === 'Administrador';
  const hoy = todayISO();
  const isEditingValor = Boolean(editingVenta && isAdmin);

  const activeClientes = useMemo(
    () =>
      clientes
        .filter((c) => !c.eliminadoEn)
        .sort((a, b) => a.nombre.localeCompare(b.nombre, 'es')),
    [clientes]
  );

  const saldoMap = useMemo(() => {
    const map = new Map<TipoSalidaHuevo, number>();
    for (const s of saldoPorCalidad) map.set(s.calidad, s.saldo);
    return map;
  }, [saldoPorCalidad]);

  const [fecha, setFecha] = useState(editingVenta?.fecha ?? hoy);
  const [clienteId, setClienteId] = useState<string>(
    editingVenta?.clienteId ?? activeClientes[0]?.id ?? ''
  );

  const selectedCliente = useMemo(
    () => activeClientes.find((c) => c.id === clienteId) ?? null,
    [activeClientes, clienteId]
  );

  const buildInitialRows = (cli: ClienteHuevo | null, refFecha: string): DraftRow[] => {
    if (editingVenta && editingVenta.items.length > 0) {
      return editingVenta.items.map((it) => {
        const vigente = getPrecioVigentePorCalidad(
          it.calidad,
          preciosCalidad,
          refFecha,
          cli,
          huevosPorPanal
        );
        const precioUnit =
          it.precioPorUnidadCOP > 0
            ? it.precioPorUnidadCOP
            : getPrecioPorUnidadDesdeVigente(vigente, it.unidad, huevosPorPanal);
        return {
          calidad: it.calidad,
          cantidad: String(it.cantidad),
          unidad: it.unidad,
          precioPorUnidad: String(precioUnit),
          precioEditadoManual: it.precioPorUnidadCOP > 0,
        };
      });
    }
    const conSaldo = saldoPorCalidad.filter((s) => s.saldo > 0);
    const baseList =
      conSaldo.length > 0
        ? conSaldo.map((s) => s.calidad)
        : (['AA', 'A'] as TipoSalidaHuevo[]);
    return baseList.map((calidad) => {
      const unidad: UnidadVentaHuevo = 'bandejas_30';
      const vigente = isAdmin
        ? getPrecioVigentePorCalidad(calidad, preciosCalidad, refFecha, cli, huevosPorPanal)
        : null;
      const precioUnit =
        isAdmin && vigente
          ? getPrecioPorUnidadDesdeVigente(vigente, unidad, huevosPorPanal)
          : 0;
      return {
        calidad,
        cantidad: '',
        unidad,
        precioPorUnidad: String(precioUnit),
        precioEditadoManual: false,
      };
    });
  };

  const [rows, setRows] = useState<DraftRow[]>(() =>
    buildInitialRows(
      activeClientes.find((c) => c.id === (editingVenta?.clienteId ?? activeClientes[0]?.id)) ??
        activeClientes[0] ??
        null,
      editingVenta?.fecha ?? hoy
    )
  );
  const [soloParaEstaVenta, setSoloParaEstaVenta] = useState(false);
  const [descuento, setDescuento] = useState(
    editingVenta ? String(editingVenta.descuentoCOP || 0) : '0'
  );
  const [formaPago, setFormaPago] = useState<FormaPagoVenta>(
    editingVenta?.formaPago ?? 'efectivo'
  );
  const [valorPagado, setValorPagado] = useState(
    editingVenta ? String(editingVenta.valorPagadoInicialCOP || 0) : ''
  );
  const [pagadoEditadoManual, setPagadoEditadoManual] = useState(false);
  const [fechaLimitePago, setFechaLimitePago] = useState(
    editingVenta?.fechaLimitePago ?? ''
  );
  const [notas, setNotas] = useState(editingVenta?.notas ?? '');

  // Alta rápida de cliente
  const [showNewClient, setShowNewClient] = useState(
    !editingVenta && activeClientes.length === 0
  );
  const [newCliNombre, setNewCliNombre] = useState('');
  const [newCliTelefono, setNewCliTelefono] = useState('');

  // Control de calidad adicional (+ calidad)
  const [showAddQualityPicker, setShowAddQualityPicker] = useState(false);
  const [qualityToAdd, setQualityToAdd] = useState<TipoSalidaHuevo>('AAA');

  // Confirmación cuando supera saldo
  const [confirmStockOverride, setConfirmStockOverride] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setErrorMsg(null);
    setConfirmStockOverride(false);
    if (editingVenta) {
      const cli = activeClientes.find((c) => c.id === editingVenta.clienteId) ?? null;
      setFecha(editingVenta.fecha);
      setClienteId(editingVenta.clienteId);
      setRows(buildInitialRows(cli, editingVenta.fecha));
      setDescuento(String(editingVenta.descuentoCOP || 0));
      setFormaPago(editingVenta.formaPago);
      setValorPagado(String(editingVenta.valorPagadoInicialCOP || 0));
      setPagadoEditadoManual(false);
      setFechaLimitePago(editingVenta.fechaLimitePago ?? '');
      setNotas(editingVenta.notas ?? '');
      setShowNewClient(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, editingVenta?.id]);

  if (!open) return null;

  const refreshUneditedRows = (nextCliente: ClienteHuevo | null, nextFecha: string) => {
    setRows((prev) =>
      prev.map((row) => {
        if (row.precioEditadoManual) return row;
        const vigente = getPrecioVigentePorCalidad(
          row.calidad,
          preciosCalidad,
          nextFecha,
          nextCliente,
          huevosPorPanal
        );
        return {
          ...row,
          precioPorUnidad: String(
            getPrecioPorUnidadDesdeVigente(vigente, row.unidad, huevosPorPanal)
          ),
        };
      })
    );
  };

  const usedQualities = new Set(rows.map((r) => r.calidad));
  const remainingQualities = CALIDADES_VENTA_HUEVO.filter((c) => !usedQualities.has(c.key));

  const computedItems: VentaHuevoDetalle[] = rows
    .filter((r) => Number(r.cantidad) > 0)
    .map((r) => {
      const qty = Math.max(0, Number(r.cantidad) || 0);
      const priceUnit = isAdmin ? Math.max(0, Number(r.precioPorUnidad) || 0) : 0;
      return calcularLineaVenta(r.calidad, qty, r.unidad, priceUnit, huevosPorPanal);
    });

  // Detectar qué calidades tienen un precio modificado respecto al vigente
  const changedPricesSummary = isAdmin
    ? rows
        .filter((r) => Number(r.cantidad) > 0)
        .map((r) => {
          const vigente = getPrecioVigentePorCalidad(
            r.calidad,
            preciosCalidad,
            fecha,
            selectedCliente,
            huevosPorPanal
          );
          const precioVigenteUnit = getPrecioPorUnidadDesdeVigente(
            vigente,
            r.unidad,
            huevosPorPanal
          );
          const precioIngresado = Math.max(0, Math.round(Number(r.precioPorUnidad) || 0));
          return {
            row: r,
            vigente,
            precioVigenteUnit,
            precioIngresado,
            cambio: precioIngresado !== precioVigenteUnit && precioIngresado > 0,
          };
        })
        .filter((x) => x.cambio)
    : [];

  const descuentoNum = isAdmin ? Math.max(0, Math.round(Number(descuento) || 0)) : 0;
  const previewSubtotal = computedItems.reduce((a, b) => a + b.subtotalCOP, 0);
  const previewTotalCobrar = Math.max(
    0,
    previewSubtotal - Math.min(previewSubtotal, descuentoNum)
  );

  const effectivePagado = !isAdmin
    ? 0
    : formaPago === 'credito'
    ? pagadoEditadoManual
      ? Math.max(0, Math.round(Number(valorPagado) || 0))
      : 0
    : pagadoEditadoManual
    ? Math.max(0, Math.round(Number(valorPagado) || 0))
    : previewTotalCobrar;

  const totales = calcularTotalesVenta(computedItems, descuentoNum, effectivePagado);

  const exceededQualities = computedItems
    .map((it) => {
      const prevEditedQty = isEditingValor
        ? editingVenta?.items
            .filter((oldIt) => oldIt.calidad === it.calidad)
            .reduce((acc, oldIt) => acc + oldIt.cantidadHuevos, 0) ?? 0
        : 0;
      const saldoDisp = (saldoMap.get(it.calidad) ?? 0) + prevEditedQty;
      return {
        calidad: it.calidad,
        label: getCalidadLabel(it.calidad),
        solicitado: it.cantidadHuevos,
        disponible: saldoDisp,
      };
    })
    .filter((x) => x.solicitado > x.disponible);

  const handleRowChange = (idx: number, patch: Partial<DraftRow>) => {
    setConfirmStockOverride(false);
    setRows((prev) =>
      prev.map((row, i) => {
        if (i !== idx) return row;
        const next = { ...row, ...patch };
        if (patch.unidad && patch.unidad !== row.unidad) {
          if (!row.precioEditadoManual) {
            const vigente = getPrecioVigentePorCalidad(
              next.calidad,
              preciosCalidad,
              fecha,
              selectedCliente,
              huevosPorPanal
            );
            next.precioPorUnidad = String(
              getPrecioPorUnidadDesdeVigente(vigente, patch.unidad, huevosPorPanal)
            );
          } else {
            const currentVal = Math.max(0, Number(row.precioPorUnidad) || 0);
            next.precioPorUnidad = String(
              convertirPrecioEntreUnidades(currentVal, row.unidad, patch.unidad, huevosPorPanal)
            );
          }
        }
        return next;
      })
    );
  };

  const handleAddQuality = (calidad: TipoSalidaHuevo) => {
    const unidad: UnidadVentaHuevo = 'bandejas_30';
    const vigente = getPrecioVigentePorCalidad(
      calidad,
      preciosCalidad,
      fecha,
      selectedCliente,
      huevosPorPanal
    );
    setRows((prev) => [
      ...prev,
      {
        calidad,
        cantidad: '',
        unidad,
        precioPorUnidad: String(getPrecioPorUnidadDesdeVigente(vigente, unidad, huevosPorPanal)),
        precioEditadoManual: false,
      },
    ]);
    setShowAddQualityPicker(false);
  };

  const handleCreateQuickClient = async () => {
    const nombre = newCliNombre.trim();
    if (!nombre) {
      setErrorMsg('Escribe el nombre del cliente para agregarlo.');
      return;
    }
    const now = new Date().toISOString();
    const nuevo: ClienteHuevo = {
      id: generateUUID(),
      granjaId,
      dispositivoId,
      creadoEn: now,
      actualizadoEn: nextHlc(dispositivoId),
      eliminadoEn: null,
      autor: `${activeUser.nombre} (${activeUser.rol})`,
      nombre,
      telefono: newCliTelefono.trim(),
      notas: '',
    };
    await onSaveCliente(nuevo);
    setClienteId(nuevo.id);
    refreshUneditedRows(nuevo, fecha);
    setNewCliNombre('');
    setNewCliTelefono('');
    setShowNewClient(false);
    setErrorMsg(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (fecha > hoy) {
      setErrorMsg('La fecha no puede ser futura.');
      return;
    }

    let resolvedClienteId = clienteId;
    let resolvedClienteNombre =
      activeClientes.find((c) => c.id === clienteId)?.nombre ?? '';
    let resolvedClienteObj = selectedCliente;

    if (showNewClient && newCliNombre.trim()) {
      const now = new Date().toISOString();
      const nuevo: ClienteHuevo = {
        id: generateUUID(),
        granjaId,
        dispositivoId,
        creadoEn: now,
        actualizadoEn: nextHlc(dispositivoId),
        eliminadoEn: null,
        autor: `${activeUser.nombre} (${activeUser.rol})`,
        nombre: newCliNombre.trim(),
        telefono: newCliTelefono.trim(),
        notas: '',
      };
      await onSaveCliente(nuevo);
      resolvedClienteId = nuevo.id;
      resolvedClienteNombre = nuevo.nombre;
      resolvedClienteObj = nuevo;
    }

    if (!resolvedClienteNombre) {
      setErrorMsg('Selecciona o crea un cliente para registrar la venta.');
      return;
    }

    if (computedItems.length === 0) {
      setErrorMsg('Digita la cantidad vendida en al menos una calidad de huevo.');
      return;
    }

    if (exceededQualities.length > 0) {
      const detalleStock = exceededQualities
        .map(
          (x) =>
            `${x.label}: pides ${formatPanalesYHuevos(x.solicitado, huevosPorPanal)}, en bodega hay ${formatPanalesYHuevos(x.disponible, huevosPorPanal)}`
        )
        .join(' · ');
      if (!isAdmin) {
        setErrorMsg(
          `Saldo insuficiente en bodega (${detalleStock}). Pide al Administrador que autorice esta venta.`
        );
        return;
      }
      if (!confirmStockOverride) {
        setErrorMsg(
          `Saldo insuficiente en bodega (${detalleStock}). Marca la confirmación de Administrador abajo para continuar.`
        );
        return;
      }
    }

    setSaving(true);
    try {
      const nowDate = new Date();
      const now = nowDate.toISOString();
      const horaCreacion = nowDate.toLocaleTimeString('es-CO', {
        hour: '2-digit',
        minute: '2-digit',
        hour12: true,
      });
      const autor = `${activeUser.nombre} (${activeUser.rol})`;
      const resolvedFormaPago: FormaPagoVenta = isAdmin ? formaPago : 'credito';
      const resolvedPagado = isAdmin
        ? Math.min(totales.totalCobrarCOP, effectivePagado)
        : 0;
      const saldoInicial = Math.max(0, totales.totalCobrarCOP - resolvedPagado);
      const esCreditoPendiente =
        !isAdmin || resolvedFormaPago === 'credito' || saldoInicial > 0;

      const venta: VentaHuevo = {
        id: isEditingValor && editingVenta ? editingVenta.id : generateUUID(),
        granjaId,
        dispositivoId,
        creadoEn: isEditingValor && editingVenta ? editingVenta.creadoEn : now,
        actualizadoEn: nextHlc(dispositivoId),
        eliminadoEn: null,
        autor,
        loteId: 'GRANJA',
        fecha,
        horaCreacion: isEditingValor && editingVenta ? editingVenta.horaCreacion : horaCreacion,
        clienteId: resolvedClienteId,
        clienteNombre: resolvedClienteNombre,
        numeroFactura:
          isEditingValor && editingVenta ? editingVenta.numeroFactura : nextNumeroFacturaPreview,
        serieDispositivo:
          isEditingValor && editingVenta ? editingVenta.serieDispositivo : serieDispositivo,
        numeroPendiente:
          isEditingValor && editingVenta ? editingVenta.numeroPendiente : undefined,
        valorPendiente: !isAdmin,
        estado: esCreditoPendiente ? 'pendiente' : 'pagada_cerrada',
        fechaLimitePago:
          isAdmin && esCreditoPendiente && fechaLimitePago ? fechaLimitePago : null,
        fechaCancelacion: esCreditoPendiente ? null : fecha,
        items: computedItems,
        totalHuevos: totales.totalHuevos,
        subtotalVentaCOP: isAdmin ? totales.subtotalVentaCOP : 0,
        descuentoCOP: isAdmin ? totales.descuentoCOP : 0,
        totalCobrarCOP: isAdmin ? totales.totalCobrarCOP : 0,
        formaPago: resolvedFormaPago,
        valorPagadoInicialCOP: resolvedPagado,
        notas: notas.trim(),
      };

      // Si el Administrador cambió el precio y NO marcó "Solo para esta venta", actualizar precio vigente
      const preciosNuevos: PrecioCalidadHuevo[] = [];
      let clienteActualizado: ClienteHuevo | null = null;

      if (isAdmin && !soloParaEstaVenta && changedPricesSummary.length > 0) {
        const nextEspeciales = { ...(resolvedClienteObj?.preciosEspeciales ?? {}) };
        let touchedClienteEspecial = false;

        for (const ch of changedPricesSummary) {
          const preciosUnidad = buildPreciosPorUnidades(
            ch.precioIngresado,
            ch.row.unidad,
            huevosPorPanal
          );
          if (ch.vigente.esPrecioCliente && resolvedClienteObj) {
            nextEspeciales[ch.row.calidad] = {
              ...preciosUnidad,
              fechaVigencia: fecha,
              actualizadoEn: nextHlc(dispositivoId),
            };
            touchedClienteEspecial = true;
          } else {
            preciosNuevos.push({
              id: generateUUID(),
              granjaId,
              dispositivoId,
              creadoEn: now,
              actualizadoEn: nextHlc(dispositivoId),
              eliminadoEn: null,
              autor,
              calidad: ch.row.calidad,
              precioPorHuevoCOP: preciosUnidad.precioPorHuevoCOP,
              precioBandejaCOP: preciosUnidad.precioBandejaCOP,
              precioDocenaCOP: preciosUnidad.precioDocenaCOP,
              precioAnteriorPorHuevoCOP: ch.vigente.precioPorHuevoCOP,
              fechaVigencia: fecha,
              origen: 'venta',
              notas: `Actualizado desde venta${venta.numeroFactura ? ` (${venta.numeroFactura})` : ''}`,
            });
          }
        }

        if (touchedClienteEspecial && resolvedClienteObj) {
          clienteActualizado = {
            ...resolvedClienteObj,
            actualizadoEn: nextHlc(dispositivoId),
            dispositivoId,
            autor,
            preciosEspeciales: nextEspeciales,
          };
        }
      }

      await onSaveVenta(venta, preciosNuevos, clienteActualizado);
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-[#241710]/65 p-0 sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="nueva-venta-title"
    >
      <form
        onSubmit={handleSubmit}
        className="flex max-h-[94vh] w-full max-w-3xl flex-col overflow-hidden rounded-t-[24px] border border-[#DCC3A1] bg-[#FFFDF7] shadow-2xl dark:border-[#5C402D] dark:bg-[#33231A] sm:rounded-[24px]"
      >
        {/* Cabecera */}
        <div className="flex items-center justify-between border-b border-[#E5D1B3] bg-[#FFF8EC] px-4 py-3.5 dark:border-[#5C402D] dark:bg-[#2C1D14] sm:px-6">
          <div>
            <h2
              id="nueva-venta-title"
              className="font-display text-lg font-extrabold text-[#3B2314] dark:text-[#FFF4E2]"
            >
              {isEditingValor ? 'Completar valor de venta' : isAdmin ? 'Nueva venta de huevo' : 'Nuevo despacho de huevo'}
            </h2>
            <p className="text-xs text-[#6B4A2E] dark:text-[#DFC5A6]">
              {isEditingValor
                ? 'Asigna precios y forma de pago al despacho registrado por el operario'
                : isAdmin
                ? 'Bodega única de la granja · Precios vigentes preestablecidos'
                : 'Registra cantidades por calidad · El Administrador asignará el valor'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full text-[#6B4A2E] hover:bg-[#F7EBD5] dark:text-[#DFC5A6] dark:hover:bg-[#3F2B20]"
            aria-label="Cerrar"
          >
            <X className="h-5 w-5" strokeWidth={2.25} />
          </button>
        </div>

        {/* Contenido con scroll */}
        <div className="flex-1 space-y-4 overflow-y-auto p-4 sm:p-6">
          {errorMsg && (
            <div className="flex items-start gap-2 rounded-2xl border border-[#C8372D] bg-[#FDECEA] p-3 text-sm font-semibold text-[#7A1B14] dark:border-[#E66358] dark:bg-[#4A1C18] dark:text-[#FFDAD6]">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" strokeWidth={2.25} />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* Fecha, Cliente, Factura */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label className="block text-xs font-bold text-[#6B4A2E] dark:text-[#DFC5A6]">
                Fecha
              </label>
              <input
                type="date"
                max={hoy}
                value={fecha}
                onChange={(e) => {
                  const f = e.target.value;
                  setFecha(f);
                  refreshUneditedRows(selectedCliente, f);
                }}
                required
                className={`mt-1 tabular-nums-mono ${FARM_UI.input}`}
              />
            </div>

            <div>
              <div className="flex items-center justify-between">
                <label className="block text-xs font-bold text-[#6B4A2E] dark:text-[#DFC5A6]">
                  Cliente
                </label>
                <button
                  type="button"
                  onClick={() => setShowNewClient((v) => !v)}
                  className="inline-flex items-center gap-1 text-xs font-extrabold text-[#C8372D] dark:text-[#F7BC46]"
                >
                  <UserPlus className="h-3.5 w-3.5" strokeWidth={2.25} />
                  {showNewClient ? 'Usar lista' : 'Nuevo cliente'}
                </button>
              </div>
              {!showNewClient && (
                <select
                  value={clienteId}
                  onChange={(e) => {
                    const nextId = e.target.value;
                    setClienteId(nextId);
                    const nextCli = activeClientes.find((c) => c.id === nextId) ?? null;
                    refreshUneditedRows(nextCli, fecha);
                  }}
                  className={`mt-1 ${FARM_UI.input}`}
                >
                  <option value="">Selecciona cliente...</option>
                  {activeClientes.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.nombre}
                      {c.preciosEspeciales && Object.keys(c.preciosEspeciales).length > 0
                        ? ' ★'
                        : ''}
                      {c.telefono ? ` (${c.telefono})` : ''}
                    </option>
                  ))}
                </select>
              )}
            </div>

            <div>
              <label className="block text-xs font-bold text-[#6B4A2E] dark:text-[#DFC5A6]">
                N° Factura consecutivo
              </label>
              {(() => {
                const isOfflineNoSeries =
                  !isEditingValor &&
                  !facturarSinInternet &&
                  typeof navigator !== 'undefined' &&
                  !navigator.onLine;
                const displayFolio = isEditingValor
                  ? editingVenta?.numeroFactura || nextNumeroFacturaPreview
                  : isOfflineNoSeries
                  ? PENDIENTE_NUMERO_LABEL
                  : nextNumeroFacturaPreview;
                return (
                  <>
                    <input
                      type="text"
                      readOnly
                      value={displayFolio}
                      aria-label="Número de factura consecutivo automático"
                      className={`mt-1 cursor-default bg-[#F7EBD5]/70 font-extrabold text-[#3B2314] tabular-nums-mono dark:bg-[#241710] dark:text-[#F7BC46] ${FARM_UI.input}`}
                    />
                    <p className="mt-1 text-[11px] text-[#6B4A2E] dark:text-[#DFC5A6]">
                      {isEditingValor
                        ? 'Conserva el consecutivo del despacho'
                        : isOfflineNoSeries
                        ? 'Sin internet: se asignará consecutivo único al conectar'
                        : 'Se asigna consecutivo en la nube al guardar'}
                    </p>
                  </>
                );
              })()}
            </div>
          </div>

          {/* Alta rápida de cliente */}
          {showNewClient && (
            <div className={FARM_UI.cardSoft + ' p-3.5'}>
              <p className="text-xs font-bold text-[#3B2314] dark:text-[#FFF4E2]">
                Alta rápida de cliente
              </p>
              <div className="mt-2 grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                <input
                  type="text"
                  value={newCliNombre}
                  onChange={(e) => setNewCliNombre(e.target.value)}
                  placeholder="Nombre del cliente *"
                  className={FARM_UI.input}
                />
                <input
                  type="tel"
                  inputMode="tel"
                  value={newCliTelefono}
                  onChange={(e) => setNewCliTelefono(e.target.value)}
                  placeholder="Teléfono / Celular"
                  className={FARM_UI.input}
                />
                <button
                  type="button"
                  onClick={handleCreateQuickClient}
                  className={FARM_UI.btnSuccess}
                >
                  Guardar y seleccionar
                </button>
              </div>
            </div>
          )}

          {/* Filas por calidad */}
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-display text-sm font-extrabold text-[#3B2314] dark:text-[#FFF4E2]">
                Calidades vendidas
              </h3>
              {remainingQualities.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setQualityToAdd(remainingQualities[0].key);
                    setShowAddQualityPicker((v) => !v);
                  }}
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full border-2 border-[#6B4A2E] px-3.5 text-xs font-bold text-[#3B2314] hover:bg-[#F7EBD5] dark:border-[#C9A682] dark:text-[#FFF4E2] dark:hover:bg-[#3F2B20]"
                >
                  <Plus className="h-4 w-4" strokeWidth={2.5} />+ calidad
                </button>
              )}
            </div>

            {showAddQualityPicker && remainingQualities.length > 0 && (
              <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-[#DCC3A1] bg-[#FFF8EC] p-3 dark:border-[#5C402D] dark:bg-[#2C1D14]">
                <select
                  value={qualityToAdd}
                  onChange={(e) => setQualityToAdd(e.target.value as TipoSalidaHuevo)}
                  className={`flex-1 ${FARM_UI.input}`}
                >
                  {remainingQualities.map((c) => (
                    <option key={c.key} value={c.key}>
                      {c.label} (bodega:{' '}
                      {formatPanalesYHuevos(saldoMap.get(c.key) ?? 0, huevosPorPanal, 'panales', false)} ·{' '}
                      {formatInteger(saldoMap.get(c.key) ?? 0)} h.)
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() => handleAddQuality(qualityToAdd)}
                  className={FARM_UI.btnYolk}
                >
                  Agregar fila
                </button>
              </div>
            )}

            <div className="divide-y divide-[#E5D1B3] rounded-[20px] border border-[#DCC3A1] bg-[#FFFDF7] dark:divide-[#5C402D] dark:border-[#5C402D] dark:bg-[#2C1D14]">
              {rows.map((row, idx) => {
                const saldoDisp = saldoMap.get(row.calidad) ?? 0;
                const qtyNum = Math.max(0, Number(row.cantidad) || 0);
                const huevosConv = convertirUnidadAHuevos(qtyNum, row.unidad, huevosPorPanal);
                const precioNum = Math.max(0, Number(row.precioPorUnidad) || 0);
                const subtotal = Math.round(qtyNum * precioNum);
                const superaSaldo = huevosConv > saldoDisp;
                const vigente = getPrecioVigentePorCalidad(
                  row.calidad,
                  preciosCalidad,
                  fecha,
                  selectedCliente,
                  huevosPorPanal
                );
                const precioVigenteUnit = getPrecioPorUnidadDesdeVigente(
                  vigente,
                  row.unidad,
                  huevosPorPanal
                );
                const fueModificado =
                  isAdmin && Math.round(precioNum) !== Math.round(precioVigenteUnit);

                return (
                  <div key={row.calidad} className="space-y-2.5 p-3.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <QualityEggChip calidad={row.calidad} />
                        <span
                          className={`text-xs tabular-nums-mono ${
                            superaSaldo
                              ? 'font-bold text-[#C8372D] dark:text-[#FF8C82]'
                              : 'text-[#6B4A2E] dark:text-[#DFC5A6]'
                          }`}
                        >
                          En bodega: {formatPanalesYHuevos(saldoDisp, huevosPorPanal)}
                        </span>
                        {isAdmin && vigente.esPrecioCliente && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-[#F2A81D] px-2.5 py-0.5 text-[11px] font-extrabold text-[#3B2314]">
                            <Tag className="h-3 w-3" strokeWidth={2.5} />
                            Precio de cliente
                          </span>
                        )}
                      </div>
                      {rows.length > 1 && (
                        <button
                          type="button"
                          onClick={() => setRows((prev) => prev.filter((_, i) => i !== idx))}
                          className="inline-flex min-h-[38px] items-center gap-1 rounded-full px-2.5 text-xs font-semibold text-[#C8372D] hover:bg-[#FDECEA] dark:text-[#FF8C82] dark:hover:bg-[#4A1C18]"
                          aria-label={`Quitar ${getCalidadLabel(row.calidad)}`}
                        >
                          <Trash2 className="h-4 w-4" strokeWidth={2.25} />
                          Quitar
                        </button>
                      )}
                    </div>

                    <div
                      className={`grid gap-2.5 ${
                        isAdmin ? 'grid-cols-2 sm:grid-cols-4' : 'grid-cols-2'
                      }`}
                    >
                      <div>
                        <label className="block text-xs font-bold text-[#6B4A2E] dark:text-[#DFC5A6]">
                          Cantidad
                        </label>
                        <input
                          type="number"
                          inputMode="decimal"
                          min={0}
                          step="any"
                          placeholder="0"
                          value={row.cantidad}
                          onChange={(e) => handleRowChange(idx, { cantidad: e.target.value })}
                          className={`mt-1 font-bold tabular-nums-mono ${FARM_UI.input}`}
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-bold text-[#6B4A2E] dark:text-[#DFC5A6]">
                          Unidad ({formatInteger(huevosConv)} h.)
                        </label>
                        <select
                          value={row.unidad}
                          onChange={(e) =>
                            handleRowChange(idx, { unidad: e.target.value as UnidadVentaHuevo })
                          }
                          className={`mt-1 ${FARM_UI.input}`}
                        >
                          {(['bandejas_30', 'huevos', 'docenas'] as UnidadVentaHuevo[]).map((u) => (
                            <option key={u} value={u}>
                              {UNIDAD_LABELS[u]}
                            </option>
                          ))}
                        </select>
                      </div>

                      {isAdmin && (
                        <>
                          <div>
                            <label className="block text-xs font-bold text-[#6B4A2E] dark:text-[#DFC5A6]">
                              Precio unid. (COP)
                            </label>
                            <input
                              type="number"
                              inputMode="numeric"
                              min={0}
                              value={row.precioPorUnidad}
                              onChange={(e) =>
                                handleRowChange(idx, {
                                  precioPorUnidad: e.target.value,
                                  precioEditadoManual: true,
                                })
                              }
                              className={`mt-1 font-semibold tabular-nums-mono ${FARM_UI.input} ${
                                fueModificado
                                  ? 'border-2 border-[#F2A81D] dark:border-[#F7BC46]'
                                  : ''
                              }`}
                            />
                            <p className="mt-1 text-[11px] leading-tight text-[#6B4A2E] dark:text-[#DFC5A6]">
                              {vigente.fechaVigencia
                                ? `Precio vigente desde ${formatDateCO(vigente.fechaVigencia)}`
                                : 'Precio vigente preestablecido'}
                            </p>
                          </div>

                          <div className="flex flex-col justify-start">
                            <span className="text-xs font-bold text-[#6B4A2E] dark:text-[#DFC5A6]">
                              Subtotal
                            </span>
                            <div className="mt-1 flex min-h-[48px] items-center justify-end rounded-2xl border border-[#E5D1B3] bg-[#FFF8EC] px-3 text-sm font-extrabold text-[#3B2314] tabular-nums-mono dark:border-[#5C402D] dark:bg-[#241710] dark:text-[#FFF4E2]">
                              {formatCOP(subtotal)}
                            </div>
                          </div>
                        </>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Interruptor "Solo para esta venta" cuando el Administrador cambia un precio */}
          {isAdmin && changedPricesSummary.length > 0 && (
            <div className="rounded-[20px] border-2 border-[#F2A81D] bg-[#FFF4D4] p-3.5 text-xs text-[#3B2314] dark:border-[#DDA014] dark:bg-[#423015] dark:text-[#FFF4E2]">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="font-extrabold">
                    {soloParaEstaVenta
                      ? 'Cambio aplicado solo a esta venta'
                      : 'Al guardar, se actualizará el precio vigente'}
                  </p>
                  <p className="mt-0.5 text-[11px] opacity-90">
                    {changedPricesSummary
                      .map(
                        (c) =>
                          `${getCalidadLabel(c.row.calidad)}: ${formatCOP(c.precioIngresado)} (${
                            UNIDAD_LABELS[c.row.unidad]
                          })`
                      )
                      .join(' · ')}
                  </p>
                </div>

                <label className="inline-flex min-h-[44px] cursor-pointer items-center gap-2.5 rounded-full border border-[#C0810F] bg-[#FFFDF7] px-3.5 py-1.5 font-bold text-[#3B2314] dark:bg-[#241710] dark:text-[#FFF4E2]">
                  <input
                    type="checkbox"
                    checked={soloParaEstaVenta}
                    onChange={(e) => setSoloParaEstaVenta(e.target.checked)}
                    className="h-5 w-5 rounded accent-[#C8372D]"
                  />
                  <span>Solo para esta venta</span>
                </label>
              </div>
            </div>
          )}

          {/* Alerta de saldo excedido */}
          {exceededQualities.length > 0 && (
            <div className="rounded-[20px] border-2 border-[#F2A81D] bg-[#FFF4D4] p-3.5 text-xs text-[#3B2314] dark:border-[#DDA014] dark:bg-[#423015] dark:text-[#FFF4E2]">
              <p className="flex items-center gap-1.5 font-extrabold">
                <AlertTriangle className="h-4 w-4 shrink-0 text-[#C8372D]" strokeWidth={2.25} />
                Cantidad superior al saldo disponible en granja
              </p>
              <ul className="mt-1 list-disc pl-5">
                {exceededQualities.map((x) => (
                  <li key={x.calidad}>
                    {x.label}: vendes {formatPanalesYHuevos(x.solicitado, huevosPorPanal)}, en bodega solo hay{' '}
                    {formatPanalesYHuevos(x.disponible, huevosPorPanal)}.
                  </li>
                ))}
              </ul>
              {isAdmin ? (
                <label className="mt-2.5 flex min-h-[40px] cursor-pointer items-center gap-2 font-bold">
                  <input
                    type="checkbox"
                    checked={confirmStockOverride}
                    onChange={(e) => setConfirmStockOverride(e.target.checked)}
                    className="h-5 w-5 accent-[#C8372D]"
                  />
                  Confirmo como Administrador registrar esta venta aunque supere el saldo
                </label>
              ) : (
                <p className="mt-2 font-bold text-[#C8372D] dark:text-[#FF8C82]">
                  Solo el Administrador puede confirmar una venta que supera el saldo.
                </p>
              )}
            </div>
          )}

          {/* Totales y Pago (solo Administrador ve dinero) */}
          <div className={FARM_UI.cardSoft + ' p-4'}>
            <div className="flex items-center justify-between text-sm">
              <span className="font-bold text-[#6B4A2E] dark:text-[#DFC5A6]">
                Total huevos vendidos
              </span>
              <span className="text-base font-extrabold text-[#3B2314] tabular-nums-mono dark:text-[#FFF4E2]">
                {formatInteger(totales.totalHuevos)} huevos
              </span>
            </div>

            {isAdmin && (
              <>
                <div className="mt-2 flex items-center justify-between text-sm">
                  <span className="text-[#6B4A2E] dark:text-[#DFC5A6]">Total de la venta</span>
                  <span className="font-bold tabular-nums-mono">
                    {formatCOP(totales.subtotalVentaCOP)}
                  </span>
                </div>

                <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <div>
                    <label className="block text-xs font-bold text-[#6B4A2E] dark:text-[#DFC5A6]">
                      Descuento opcional (COP)
                    </label>
                    <input
                      type="number"
                      inputMode="numeric"
                      min={0}
                      value={descuento}
                      onChange={(e) => setDescuento(e.target.value)}
                      className={`mt-1 tabular-nums-mono ${FARM_UI.input}`}
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-[#6B4A2E] dark:text-[#DFC5A6]">
                      Forma de pago
                    </label>
                    <select
                      value={formaPago}
                      onChange={(e) => {
                        const nextModo = e.target.value as FormaPagoVenta;
                        setFormaPago(nextModo);
                        setPagadoEditadoManual(false);
                        setValorPagado(nextModo === 'credito' ? '0' : String(previewTotalCobrar));
                      }}
                      className={`mt-1 ${FARM_UI.input}`}
                    >
                      <option value="efectivo">Efectivo</option>
                      <option value="transferencia">Transferencia</option>
                      <option value="credito">Crédito</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-[#6B4A2E] dark:text-[#DFC5A6]">
                      Valor pagado hoy (COP)
                    </label>
                    <input
                      type="number"
                      inputMode="numeric"
                      min={0}
                      max={totales.totalCobrarCOP}
                      value={pagadoEditadoManual ? valorPagado : String(effectivePagado)}
                      onChange={(e) => {
                        setPagadoEditadoManual(true);
                        setValorPagado(e.target.value);
                      }}
                      className={`mt-1 font-bold tabular-nums-mono ${FARM_UI.input}`}
                    />
                  </div>
                </div>

                {(formaPago === 'credito' || totales.saldoPorCobrarCOP > 0) && (
                  <div className="mt-3 rounded-2xl border border-[#DCC3A1] bg-[#FFFDF7] p-3 dark:border-[#5C402D] dark:bg-[#241710]">
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 sm:items-center">
                      <div>
                        <label className="block text-xs font-bold text-[#6B4A2E] dark:text-[#DFC5A6]">
                          Fecha límite de pago (opcional)
                        </label>
                        <p className="text-[11px] text-[#6B4A2E]/85 dark:text-[#DFC5A6]/85">
                          La venta queda en Cartera como pendiente hasta completar el pago.
                        </p>
                      </div>
                      <input
                        type="date"
                        min={fecha}
                        value={fechaLimitePago}
                        onChange={(e) => setFechaLimitePago(e.target.value)}
                        className={`tabular-nums-mono ${FARM_UI.input}`}
                      />
                    </div>
                  </div>
                )}

                <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[#E5D1B3] pt-3 dark:border-[#5C402D]">
                  <div>
                    <span className="text-xs text-[#6B4A2E] dark:text-[#DFC5A6]">
                      Total a cobrar:{' '}
                    </span>
                    <strong className="text-lg font-extrabold text-[#3B2314] tabular-nums-mono dark:text-[#FFF4E2]">
                      {formatCOP(totales.totalCobrarCOP)}
                    </strong>
                  </div>
                  <div>
                    <span className="text-xs text-[#6B4A2E] dark:text-[#DFC5A6]">
                      Saldo por cobrar:{' '}
                    </span>
                    <strong
                      className={`text-lg font-extrabold tabular-nums-mono ${
                        totales.saldoPorCobrarCOP > 0
                          ? 'text-[#B45309] dark:text-[#F7BC46]'
                          : 'text-[#3F6B23] dark:text-[#82B95C]'
                      }`}
                    >
                      {formatCOP(totales.saldoPorCobrarCOP)}
                    </strong>
                  </div>
                </div>
              </>
            )}
          </div>

          <div>
            <label className="block text-xs font-bold text-[#6B4A2E] dark:text-[#DFC5A6]">
              Notas opcionales
            </label>
            <input
              type="text"
              value={notas}
              onChange={(e) => setNotas(e.target.value)}
              placeholder="Ej. Entregado en bodega / pendiente transferencia"
              className={`mt-1 ${FARM_UI.input}`}
            />
          </div>
        </div>

        {/* Pie */}
        <div className="flex flex-wrap items-center justify-end gap-2.5 border-t border-[#E5D1B3] bg-[#FFF8EC] px-4 py-3 dark:border-[#5C402D] dark:bg-[#2C1D14] sm:px-6">
          <button
            type="button"
            onClick={onClose}
            className={FARM_UI.btnSecondary}
          >
            Cancelar
          </button>
          <button
            type="submit"
            disabled={saving || (exceededQualities.length > 0 && !isAdmin)}
            className={FARM_UI.btnPrimary}
          >
            <CheckCircle2 className="h-5 w-5" strokeWidth={2.25} />
            {saving ? 'Guardando...' : isEditingValor ? 'Guardar valores' : isAdmin ? 'Guardar venta' : 'Guardar despacho'}
          </button>
        </div>
      </form>
    </div>
  );
};
