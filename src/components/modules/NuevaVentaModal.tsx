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
  isOnline?: boolean;
  isStaleOnline?: boolean;
  onSyncBeforeSave?: () => Promise<SaldoHuevoCalidad[] | null>;
  onClose: () => void;
  onSaveCliente: (cli: ClienteHuevo) => Promise<void>;
  onSaveVenta: (
    venta: VentaHuevo,
    preciosNuevos?: PrecioCalidadHuevo[],
    clienteActualizado?: ClienteHuevo | null,
    baselineActualizadoEn?: string | null
  ) => Promise<boolean | void>;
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
  isOnline = true,
  isStaleOnline = false,
  onSyncBeforeSave,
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
  const [syncingBeforeSave, setSyncingBeforeSave] = useState(false);
  const [editingBaselineHlc, setEditingBaselineHlc] = useState<string | null>(
    editingVenta?.actualizadoEn ?? null
  );

  useEffect(() => {
    if (!open) return;
    setErrorMsg(null);
    setConfirmStockOverride(false);
    setSyncingBeforeSave(false);
    setEditingBaselineHlc(editingVenta?.actualizadoEn ?? null);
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

    let effectiveSaldoMap = saldoMap;
    if (isOnline && isStaleOnline && onSyncBeforeSave) {
      setSyncingBeforeSave(true);
      setSaving(true);
      try {
        const freshSaldoList = await onSyncBeforeSave();
        if (freshSaldoList) {
          const nextMap = new Map<TipoSalidaHuevo, number>();
          for (const s of freshSaldoList) nextMap.set(s.calidad, s.saldo);
          effectiveSaldoMap = nextMap;
        }
      } finally {
        setSyncingBeforeSave(false);
      }
    }

    const effectiveExceeded = computedItems
      .map((it) => {
        const prevEditedQty = isEditingValor
          ? editingVenta?.items
              .filter((oldIt) => oldIt.calidad === it.calidad)
              .reduce((acc, oldIt) => acc + oldIt.cantidadHuevos, 0) ?? 0
          : 0;
        const saldoDisp = (effectiveSaldoMap.get(it.calidad) ?? 0) + prevEditedQty;
        return {
          calidad: it.calidad,
          label: getCalidadLabel(it.calidad),
          solicitado: it.cantidadHuevos,
          disponible: saldoDisp,
        };
      })
      .filter((x) => x.solicitado > x.disponible);

    if (effectiveExceeded.length > 0) {
      const detalleStock = effectiveExceeded
        .map(
          (x) =>
            `${x.label}: pides ${formatPanalesYHuevos(x.solicitado, huevosPorPanal)}, en bodega hay ${formatPanalesYHuevos(x.disponible, huevosPorPanal)}`
        )
        .join(' · ');
      if (!isAdmin) {
        setSaving(false);
        setErrorMsg(
          `Saldo insuficiente en bodega (${detalleStock}). Pide al Administrador que autorice esta venta.`
        );
        return;
      }
      if (!confirmStockOverride) {
        setSaving(false);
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

      const saved = await onSaveVenta(
        venta,
        preciosNuevos,
        clienteActualizado,
        isEditingValor ? editingBaselineHlc : null
      );
      if (saved !== false) {
        onClose();
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-[#1A120B]/70 p-0 sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="nueva-venta-title"
    >
      <form
        onSubmit={handleSubmit}
        className="flex max-h-[94vh] w-full max-w-3xl flex-col overflow-hidden rounded-t-[20px] border border-[#E8D9B8] bg-[#FFFFFF] shadow-2xl dark:border-[#4A3625] dark:bg-[#261B12] sm:rounded-[20px]"
      >
        {/* Cabecera */}
        <div className="flex items-center justify-between border-b border-[#E8D9B8] bg-[#FFF8EC] px-4 py-3.5 dark:border-[#4A3625] dark:bg-[#312317] sm:px-6">
          <div>
            <h2
              id="nueva-venta-title"
              className={`text-lg ${FARM_UI.headingText}`}
            >
              {isEditingValor ? 'Completar valor de venta' : 'Vender huevos'}
            </h2>
            <p className={FARM_UI.helperText}>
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
            className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full text-[#5E4630] hover:bg-[#FFF8EC] dark:text-[#DFCEB4] dark:hover:bg-[#261B12]"
            aria-label="Cerrar"
          >
            <X className="h-5 w-5" strokeWidth={2} />
          </button>
        </div>

        {/* Contenido con scroll */}
        <div className="flex-1 space-y-4 overflow-y-auto p-4 sm:p-6">
          {!isOnline && (
            <div className={`${FARM_UI.alertWarning} flex items-start gap-2 p-3 text-sm font-bold`}>
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" strokeWidth={2} />
              <span>Estás sin conexión; el inventario puede no estar al día</span>
            </div>
          )}

          {syncingBeforeSave && (
            <div className="rounded-[14px] border border-[#0B5D73]/40 bg-[#E6F4F7] p-3 text-sm font-bold text-[#0B5D73] dark:border-[#66C7E0]/40 dark:bg-[#0D323C] dark:text-[#A5E3F2]">
              Actualizando… un momento
            </div>
          )}

          {errorMsg && (
            <div className={`${FARM_UI.alertDanger} flex items-start gap-2 p-3 text-sm font-semibold`}>
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" strokeWidth={2} />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* Fecha, Cliente, Factura */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label className={`block text-[13px] font-bold ${FARM_UI.mutedText}`}>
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
                className={`mt-1 tabular-nums ${FARM_UI.input}`}
              />
            </div>

            <div>
              <div className="flex items-center justify-between gap-2">
                <label className={`block text-[13px] font-bold ${FARM_UI.mutedText}`}>
                  Cliente
                </label>
                <button
                  type="button"
                  onClick={() => setShowNewClient((v) => !v)}
                  className="inline-flex min-h-[44px] items-center gap-1 px-1 text-[13px] font-extrabold text-[#1F4A2A] hover:underline dark:text-[#7CD481]"
                >
                  <UserPlus className="h-4 w-4" strokeWidth={2} />
                  {showNewClient ? 'Usar lista' : 'Agregar cliente'}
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
                  className={FARM_UI.input}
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
              <label className={`block text-[13px] font-bold ${FARM_UI.mutedText}`}>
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
                      className={`mt-1 cursor-default bg-[#FFF8EC] font-extrabold text-[#2B1D10] tabular-nums dark:bg-[#312317] dark:text-[#F5B536] ${FARM_UI.input}`}
                    />
                    <p className={`mt-1 ${FARM_UI.helperText}`}>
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
            <div className={`${FARM_UI.cardSoft} p-3.5`}>
              <p className="text-[13px] font-bold text-[#2B1D10] dark:text-[#FFF8EC]">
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
              <h3 className={`text-sm ${FARM_UI.headingText}`}>
                Calidades vendidas
              </h3>
              {remainingQualities.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setQualityToAdd(remainingQualities[0].key);
                    setShowAddQualityPicker((v) => !v);
                  }}
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full border border-[#C9B38C] px-4 text-[13px] font-bold text-[#2B1D10] hover:bg-[#FFF8EC] dark:border-[#5C4531] dark:text-[#FFF8EC] dark:hover:bg-[#312317]"
                >
                  <Plus className="h-4 w-4" strokeWidth={2} />+ calidad
                </button>
              )}
            </div>

            {showAddQualityPicker && remainingQualities.length > 0 && (
              <div className={`${FARM_UI.cardSoft} flex flex-wrap items-center gap-2 p-3`}>
                <select
                  value={qualityToAdd}
                  onChange={(e) => setQualityToAdd(e.target.value as TipoSalidaHuevo)}
                  className={`flex-1 ${FARM_UI.input}`}
                >
                  {remainingQualities.map((c) => (
                    <option key={c.key} value={c.key}>
                      {c.label} (bodega:{' '}
                      {formatPanalesYHuevos(saldoMap.get(c.key) ?? 0, huevosPorPanal, 'panales', false)} ·{' '}
                      {formatInteger(saldoMap.get(c.key) ?? 0)} huevos)
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() => handleAddQuality(qualityToAdd)}
                  className={`${FARM_UI.btnMoneyOutline} !min-h-[48px]`}
                >
                  Agregar fila
                </button>
              </div>
            )}

            <div className="divide-y divide-[#E8D9B8] rounded-[16px] border border-[#E8D9B8] bg-[#FFFFFF] dark:divide-[#4A3625] dark:border-[#4A3625] dark:bg-[#312317]">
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
                          className={`text-[13px] tabular-nums ${
                            superaSaldo
                              ? 'font-bold text-[#B3261E] dark:text-[#F27C74]'
                              : FARM_UI.mutedText
                          }`}
                        >
                          En bodega: {formatPanalesYHuevos(saldoDisp, huevosPorPanal)}
                        </span>
                        {isAdmin && vigente.esPrecioCliente && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-[#F2A81D] px-2.5 py-0.5 text-[13px] font-extrabold text-[#2B1D10]">
                            <Tag className="h-3.5 w-3.5" strokeWidth={2} />
                            Precio de cliente
                          </span>
                        )}
                      </div>
                      {rows.length > 1 && (
                        <button
                          type="button"
                          onClick={() => setRows((prev) => prev.filter((_, i) => i !== idx))}
                          className="inline-flex min-h-[44px] items-center gap-1 rounded-full px-3 text-[13px] font-semibold text-[#B3261E] hover:bg-[#FDECEB] dark:text-[#F27C74] dark:hover:bg-[#4A1D19]"
                          aria-label={`Quitar ${getCalidadLabel(row.calidad)}`}
                        >
                          <Trash2 className="h-4 w-4" strokeWidth={2} />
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
                        <label className={`block text-[13px] font-bold ${FARM_UI.mutedText}`}>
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
                          className={`mt-1 font-bold tabular-nums ${FARM_UI.input}`}
                        />
                      </div>

                      <div>
                        <label className={`block text-[13px] font-bold ${FARM_UI.mutedText}`}>
                          Unidad ({formatInteger(huevosConv)} huevos)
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
                            <label className={`block text-[13px] font-bold ${FARM_UI.mutedText}`}>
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
                              className={`mt-1 font-semibold tabular-nums ${FARM_UI.input} ${
                                fueModificado
                                  ? 'border-2 border-[#F2A81D] dark:border-[#F5B536]'
                                  : ''
                              }`}
                            />
                            <p className={`mt-1 leading-tight ${FARM_UI.helperText}`}>
                              {vigente.fechaVigencia
                                ? `Precio vigente desde ${formatDateCO(vigente.fechaVigencia)}`
                                : 'Precio vigente preestablecido'}
                            </p>
                          </div>

                          <div className="flex flex-col justify-start">
                            <span className={`text-[13px] font-bold ${FARM_UI.mutedText}`}>
                              Subtotal
                            </span>
                            <div className="mt-1 flex min-h-[48px] items-center justify-end rounded-[16px] border border-[#E8D9B8] bg-[#FFF8EC] px-3 text-sm font-extrabold text-[#2B1D10] tabular-nums dark:border-[#4A3625] dark:bg-[#261B12] dark:text-[#FFF8EC]">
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
            <div className={`${FARM_UI.alertWarning} border-2 p-3.5 text-[13px]`}>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="font-extrabold text-[#2B1D10] dark:text-[#FFF8EC]">
                    {soloParaEstaVenta
                      ? 'Cambio aplicado solo a esta venta'
                      : 'Al guardar, se actualizará el precio vigente'}
                  </p>
                  <p className={`mt-0.5 ${FARM_UI.helperText}`}>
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

                <label className="inline-flex min-h-[44px] cursor-pointer items-center gap-2.5 rounded-full border border-[#C9B38C] bg-[#FFFFFF] px-4 py-1.5 font-bold text-[#2B1D10] dark:border-[#5C4531] dark:bg-[#261B12] dark:text-[#FFF8EC]">
                  <input
                    type="checkbox"
                    checked={soloParaEstaVenta}
                    onChange={(e) => setSoloParaEstaVenta(e.target.checked)}
                    className="h-5 w-5 rounded accent-[#1F4A2A]"
                  />
                  <span>Solo para esta venta</span>
                </label>
              </div>
            </div>
          )}

          {/* Alerta de saldo excedido */}
          {exceededQualities.length > 0 && (
            <div className={`${FARM_UI.alertWarning} border-2 p-3.5 text-[13px]`}>
              <p className="flex items-center gap-1.5 font-extrabold text-[#8A5300] dark:text-[#FFD27D]">
                <AlertTriangle className="h-4 w-4 shrink-0 text-[#B3261E] dark:text-[#F27C74]" strokeWidth={2} />
                Cantidad superior al saldo disponible en granja
              </p>
              <ul className="mt-1 list-disc pl-5 text-[#2B1D10] dark:text-[#FFF8EC]">
                {exceededQualities.map((x) => (
                  <li key={x.calidad}>
                    {x.label}: vendes {formatPanalesYHuevos(x.solicitado, huevosPorPanal)}, en bodega solo hay{' '}
                    {formatPanalesYHuevos(x.disponible, huevosPorPanal)}.
                  </li>
                ))}
              </ul>
              {isAdmin ? (
                <label className="mt-2.5 flex min-h-[44px] cursor-pointer items-center gap-2 font-bold text-[#2B1D10] dark:text-[#FFF8EC]">
                  <input
                    type="checkbox"
                    checked={confirmStockOverride}
                    onChange={(e) => setConfirmStockOverride(e.target.checked)}
                    className="h-5 w-5 accent-[#1F4A2A]"
                  />
                  Confirmo como Administrador registrar esta venta aunque supere el saldo
                </label>
              ) : (
                <p className="mt-2 font-bold text-[#B3261E] dark:text-[#F27C74]">
                  Solo el Administrador puede confirmar una venta que supera el saldo.
                </p>
              )}
            </div>
          )}

          {/* Totales y Pago (solo Administrador ve dinero) */}
          <div className={`${FARM_UI.cardSoft} p-4`}>
            <div className="flex items-center justify-between text-sm">
              <span className={`font-bold ${FARM_UI.mutedText}`}>
                Total huevos vendidos
              </span>
              <span className="text-base font-extrabold text-[#2B1D10] tabular-nums dark:text-[#FFF8EC]">
                {formatInteger(totales.totalHuevos)} huevos
              </span>
            </div>

            {isAdmin && (
              <>
                <div className="mt-2 flex items-center justify-between text-sm">
                  <span className={FARM_UI.mutedText}>Total de la venta</span>
                  <span className="font-bold tabular-nums text-[#2B1D10] dark:text-[#FFF8EC]">
                    {formatCOP(totales.subtotalVentaCOP)}
                  </span>
                </div>

                <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <div>
                    <label className={`block text-[13px] font-bold ${FARM_UI.mutedText}`}>
                      Descuento opcional (COP)
                    </label>
                    <input
                      type="number"
                      inputMode="numeric"
                      min={0}
                      value={descuento}
                      onChange={(e) => setDescuento(e.target.value)}
                      className={`mt-1 tabular-nums ${FARM_UI.input}`}
                    />
                  </div>

                  <div>
                    <label className={`block text-[13px] font-bold ${FARM_UI.mutedText}`}>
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
                    <label className={`block text-[13px] font-bold ${FARM_UI.mutedText}`}>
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
                      className={`mt-1 font-bold tabular-nums ${FARM_UI.input}`}
                    />
                  </div>
                </div>

                {(formaPago === 'credito' || totales.saldoPorCobrarCOP > 0) && (
                  <div className="mt-3 rounded-[16px] border border-[#E8D9B8] bg-[#FFFFFF] p-3 dark:border-[#4A3625] dark:bg-[#261B12]">
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 sm:items-center">
                      <div>
                        <label className={`block text-[13px] font-bold ${FARM_UI.mutedText}`}>
                          Fecha límite de pago (opcional)
                        </label>
                        <p className={FARM_UI.helperText}>
                          La venta queda en Cartera como pendiente hasta completar el pago.
                        </p>
                      </div>
                      <input
                        type="date"
                        min={fecha}
                        value={fechaLimitePago}
                        onChange={(e) => setFechaLimitePago(e.target.value)}
                        className={`tabular-nums ${FARM_UI.input}`}
                      />
                    </div>
                  </div>
                )}

                <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[#E8D9B8] pt-3 dark:border-[#4A3625]">
                  <div>
                    <span className={`text-[13px] ${FARM_UI.mutedText}`}>
                      Total a cobrar:{' '}
                    </span>
                    <strong className="text-lg font-extrabold text-[#2B1D10] tabular-nums dark:text-[#FFF8EC]">
                      {formatCOP(totales.totalCobrarCOP)}
                    </strong>
                  </div>
                  <div>
                    <span className={`text-[13px] ${FARM_UI.mutedText}`}>
                      Saldo por cobrar:{' '}
                    </span>
                    <strong
                      className={`text-lg font-extrabold tabular-nums ${
                        totales.saldoPorCobrarCOP > 0
                          ? 'text-[#8A5300] dark:text-[#F5B536]'
                          : 'text-[#2E7D32] dark:text-[#7CD481]'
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
            <label className={`block text-[13px] font-bold ${FARM_UI.mutedText}`}>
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
        <div className="flex flex-wrap items-center justify-end gap-2.5 border-t border-[#E8D9B8] bg-[#FFF8EC] px-4 py-3 dark:border-[#4A3625] dark:bg-[#312317] sm:px-6">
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
            <CheckCircle2 className="h-5 w-5" strokeWidth={2} />
            {syncingBeforeSave
              ? 'Actualizando… un momento'
              : saving
              ? 'Guardando...'
              : isEditingValor
              ? 'Guardar valores'
              : isAdmin
              ? 'Guardar venta'
              : 'Guardar despacho'}
          </button>
        </div>
      </form>
    </div>
  );
};
