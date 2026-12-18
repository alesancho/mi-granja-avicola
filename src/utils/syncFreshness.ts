import {
  AjusteBodegaHuevo,
  CierreDiaBodega,
  ClasificacionHuevoDiaria,
  ClienteHuevo,
  CobroAbono,
  GastoGeneral,
  Lote,
  MovimientoConcentrado,
  OtraSalidaHuevo,
  PrecioCalidadHuevo,
  ProductoConcentrado,
  RecogidaHuevo,
  RegistroAlimentoDia,
  RegistroDiarioLevante,
  RegistroDiarioProduccion,
  SyncMeta,
  SyncTableName,
  VentaHuevo,
} from '../types/farm';
import { formatCOP, formatDateTimeCO, formatInteger, formatNumber } from './formatters';
import { extractEpochFromHlc } from './hlc';

export const STALE_ONLINE_MINUTES = 10;
export const STALE_OFFLINE_MINUTES = 60;
export const STALE_ONLINE_MS = STALE_ONLINE_MINUTES * 60 * 1000;
export const STALE_OFFLINE_MS = STALE_OFFLINE_MINUTES * 60 * 1000;
export const TWELVE_HOURS_MS = 12 * 60 * 60 * 1000;

export interface SyncFreshnessStatus {
  minutesAgo: number | null;
  elapsedMs: number | null;
  isStaleOnline: boolean;
  isStaleOffline: boolean;
  isStale: boolean;
  labelText: string;
}

export function evaluateSyncFreshness(params: {
  lastSyncedAt: string | null | undefined;
  isOnline: boolean;
  nowMs?: number;
}): SyncFreshnessStatus {
  const now = params.nowMs ?? Date.now();
  const raw = params.lastSyncedAt;
  const parsed = raw ? Date.parse(raw) : NaN;

  if (!raw || !Number.isFinite(parsed)) {
    return {
      minutesAgo: null,
      elapsedMs: null,
      isStaleOnline: params.isOnline,
      isStaleOffline: false,
      isStale: params.isOnline,
      labelText: 'Actualizado hace — min',
    };
  }

  const elapsedMs = Math.max(0, now - parsed);
  const minutesAgo = Math.floor(elapsedMs / 60_000);
  const isStaleOnline = params.isOnline && elapsedMs > STALE_ONLINE_MS;
  const isStaleOffline = !params.isOnline && elapsedMs > STALE_OFFLINE_MS;

  const labelText =
    minutesAgo < 60
      ? `Actualizado hace ${minutesAgo} min`
      : `Actualizado hace ${Math.floor(minutesAgo / 60)} h (${minutesAgo} min)`;

  return {
    minutesAgo,
    elapsedMs,
    isStaleOnline,
    isStaleOffline,
    isStale: isStaleOnline || isStaleOffline,
    labelText,
  };
}

export function needsTwelveHourFullDownload(
  lastFullDownloadAt: string | null | undefined,
  nowMs: number = Date.now()
): boolean {
  if (!lastFullDownloadAt) return true;
  const parsed = Date.parse(lastFullDownloadAt);
  if (!Number.isFinite(parsed)) return true;
  return nowMs - parsed > TWELVE_HOURS_MS;
}

export function parseSyncTimestampMs(value?: string | null): number {
  if (!value) return 0;
  const epoch = extractEpochFromHlc(value);
  if (epoch > 1_000_000_000_000) return epoch;
  const iso = Date.parse(value);
  return Number.isFinite(iso) ? iso : 0;
}

export function compareHlcValues(a?: string | null, b?: string | null): number {
  const sa = String(a || '');
  const sb = String(b || '');
  if (!sa && !sb) return 0;
  if (!sa) return -1;
  if (!sb) return 1;
  const ea = extractEpochFromHlc(sa);
  const eb = extractEpochFromHlc(sb);
  if (ea !== eb && ea > 0 && eb > 0) return ea > eb ? 1 : -1;
  const pa = Number(sa.split('-')[1] || 0);
  const pb = Number(sb.split('-')[1] || 0);
  if (pa !== pb && ea === eb) return pa > pb ? 1 : -1;
  return sa.localeCompare(sb);
}

export function cleanAuthorDisplayName(author?: string | null): string {
  return String(author || '')
    .replace(/\s*\([^)]*\)\s*$/g, '')
    .trim()
    .toLowerCase();
}

export function isModifiedByAnotherPerson(params: {
  remoteAutor?: string | null;
  remoteAutorUid?: string | null;
  currentAuthorName?: string | null;
  currentUid?: string | null;
}): boolean {
  const rUid = String(params.remoteAutorUid || '').trim();
  const cUid = String(params.currentUid || '').trim();
  const rName = cleanAuthorDisplayName(params.remoteAutor);
  const cName = cleanAuthorDisplayName(params.currentAuthorName);

  if (rUid && cUid) {
    if (rUid !== cUid) return true;
    if (rName && cName && rName !== cName) return true;
    return false;
  }

  if (rName && cName) {
    return rName !== cName;
  }
  return false;
}

export interface ConflictChangeLine {
  campo: string;
  tuCambio: string;
  enLaNube: string;
}

function sumClasifHuevos(rec: Record<string, unknown>): number {
  const keys = [
    'AAAA',
    'AAA',
    'AA',
    'A',
    'B',
    'C',
    'Congolo',
    'revolturaGrande',
    'revolturaMediana',
    'revolturaPequena',
    'problemaColor',
    'problemaCascara',
    'vencido',
    'roto',
  ];
  return keys.reduce((acc, k) => acc + Math.max(0, Number(rec[k] || 0)), 0);
}

export function buildConflictChangeLines(params: {
  tableName: SyncTableName;
  localRecord: Record<string, unknown>;
  remoteRecord: Record<string, unknown>;
  isAdmin: boolean;
}): ConflictChangeLine[] {
  const { tableName, localRecord, remoteRecord, isAdmin } = params;
  const lines: ConflictChangeLine[] = [];

  const pushIfChanged = (campo: string, localVal: string, remoteVal: string) => {
    if (localVal !== remoteVal) {
      lines.push({ campo, tuCambio: localVal, enLaNube: remoteVal });
    }
  };

  if (tableName === 'ventasHuevo') {
    pushIfChanged('Fecha', String(localRecord.fecha || '—'), String(remoteRecord.fecha || '—'));
    pushIfChanged(
      'Cliente',
      String(localRecord.clienteNombre || '—'),
      String(remoteRecord.clienteNombre || '—')
    );
    pushIfChanged(
      'Total huevos',
      formatInteger(Number(localRecord.totalHuevos || 0)),
      formatInteger(Number(remoteRecord.totalHuevos || 0))
    );
    pushIfChanged(
      'Estado',
      String(localRecord.estado || 'pendiente'),
      String(remoteRecord.estado || 'pendiente')
    );
    if (isAdmin) {
      pushIfChanged(
        'Total venta',
        formatCOP(Number(localRecord.totalVentaCOP || 0)),
        formatCOP(Number(remoteRecord.totalVentaCOP || 0))
      );
    }
  } else if (tableName === 'clasificacionesHuevo') {
    pushIfChanged('Fecha', String(localRecord.fecha || '—'), String(remoteRecord.fecha || '—'));
    const calKeys: Array<[string, string]> = [
      ['AAAA', 'AAAA'],
      ['AAA', 'AAA'],
      ['AA', 'AA'],
      ['A', 'A'],
      ['B', 'B'],
      ['C', 'C'],
      ['Congolo', 'Cóngolo'],
      ['roto', 'Rotos'],
    ];
    for (const [k, label] of calKeys) {
      pushIfChanged(
        `Huevos ${label}`,
        formatInteger(Number(localRecord[k] || 0)),
        formatInteger(Number(remoteRecord[k] || 0))
      );
    }
    pushIfChanged(
      'Total clasificados',
      formatInteger(sumClasifHuevos(localRecord)),
      formatInteger(sumClasifHuevos(remoteRecord))
    );
  } else if (tableName === 'registrosAlimentoDia') {
    pushIfChanged('Fecha', String(localRecord.fecha || '—'), String(remoteRecord.fecha || '—'));
    pushIfChanged(
      'Alimento',
      `${formatNumber(Number(localRecord.consumoCantidad || 0), 1)} ${String(
        localRecord.consumoModo || 'bultos'
      )}`,
      `${formatNumber(Number(remoteRecord.consumoCantidad || 0), 1)} ${String(
        remoteRecord.consumoModo || 'bultos'
      )}`
    );
    pushIfChanged(
      'Agua (L)',
      formatNumber(Number(localRecord.litrosAgua || 0), 1),
      formatNumber(Number(remoteRecord.litrosAgua || 0), 1)
    );
    pushIfChanged(
      'Observaciones',
      String(localRecord.observaciones || 'Sin nota'),
      String(remoteRecord.observaciones || 'Sin nota')
    );
  } else if (tableName === 'cobrosAbono') {
    pushIfChanged('Fecha', String(localRecord.fecha || '—'), String(remoteRecord.fecha || '—'));
    if (isAdmin) {
      pushIfChanged(
        'Monto abono',
        formatCOP(Number(localRecord.montoCOP || 0)),
        formatCOP(Number(remoteRecord.montoCOP || 0))
      );
    }
    pushIfChanged(
      'Forma de pago',
      String(localRecord.formaPago || '—'),
      String(remoteRecord.formaPago || '—')
    );
    pushIfChanged(
      'Eliminado',
      localRecord.eliminadoEn ? 'Sí' : 'No',
      remoteRecord.eliminadoEn ? 'Sí' : 'No'
    );
  } else if (tableName === 'otrasSalidasHuevo') {
    pushIfChanged('Fecha', String(localRecord.fecha || '—'), String(remoteRecord.fecha || '—'));
    pushIfChanged(
      'Motivo',
      String(localRecord.motivo || '—'),
      String(remoteRecord.motivo || '—')
    );
    pushIfChanged(
      'Total huevos',
      formatInteger(Number(localRecord.totalHuevos || 0)),
      formatInteger(Number(remoteRecord.totalHuevos || 0))
    );
  } else if (tableName === 'ajustesBodega') {
    pushIfChanged('Fecha', String(localRecord.fecha || '—'), String(remoteRecord.fecha || '—'));
    pushIfChanged(
      'Calidad',
      String(localRecord.calidad || '—'),
      String(remoteRecord.calidad || '—')
    );
    pushIfChanged(
      'Diferencia huevos',
      formatInteger(Number(localRecord.diferenciaHuevos || 0)),
      formatInteger(Number(remoteRecord.diferenciaHuevos || 0))
    );
    pushIfChanged(
      'Motivo',
      String(localRecord.motivo || '—'),
      String(remoteRecord.motivo || '—')
    );
  } else if (tableName === 'cierresDia') {
    pushIfChanged('Fecha', String(localRecord.fecha || '—'), String(remoteRecord.fecha || '—'));
    pushIfChanged(
      'Recogidos',
      formatInteger(Number(localRecord.huevosRecogidos || 0)),
      formatInteger(Number(remoteRecord.huevosRecogidos || 0))
    );
    pushIfChanged(
      'Clasificados',
      formatInteger(Number(localRecord.huevosClasificados || 0)),
      formatInteger(Number(remoteRecord.huevosClasificados || 0))
    );
    pushIfChanged(
      'Vendidos',
      formatInteger(Number(localRecord.huevosVendidos || 0)),
      formatInteger(Number(remoteRecord.huevosVendidos || 0))
    );
    pushIfChanged(
      'Notas',
      String(localRecord.notas || 'Sin nota'),
      String(remoteRecord.notas || 'Sin nota')
    );
  } else if (tableName === 'movimientosConcentrado') {
    pushIfChanged('Fecha', String(localRecord.fecha || '—'), String(remoteRecord.fecha || '—'));
    pushIfChanged('Tipo', String(localRecord.tipo || '—'), String(remoteRecord.tipo || '—'));
    pushIfChanged(
      'Bultos',
      formatNumber(Number(localRecord.cantidadBultos || 0), 1),
      formatNumber(Number(remoteRecord.cantidadBultos || 0), 1)
    );
    pushIfChanged(
      'Observaciones',
      String(localRecord.observaciones || 'Sin nota'),
      String(remoteRecord.observaciones || 'Sin nota')
    );
  } else if (tableName === 'productosConcentrado') {
    pushIfChanged('Nombre', String(localRecord.nombre || '—'), String(remoteRecord.nombre || '—'));
    pushIfChanged('Marca', String(localRecord.marca || '—'), String(remoteRecord.marca || '—'));
    pushIfChanged(
      'Kg por bulto',
      formatNumber(Number(localRecord.kgPorBulto || 0), 1),
      formatNumber(Number(remoteRecord.kgPorBulto || 0), 1)
    );
  }

  if (lines.length === 0) {
    const rMod = parseSyncTimestampMs(String(remoteRecord.actualizadoEn || ''));
    lines.push({
      campo: 'Última edición en la nube',
      tuCambio: 'Editado desde tu teléfono',
      enLaNube: rMod > 0 ? formatDateTimeCO(new Date(rMod).toISOString()) : 'Versión más reciente',
    });
  }

  return lines;
}

export interface LastModifierSummary {
  key: string;
  tipo: string;
  autor: string;
  actualizadoEn: string;
  horaLabel: string;
}

function pickLatestRecord<T extends SyncMeta>(records: T[]): T | null {
  let latest: T | null = null;
  for (const r of records) {
    if (!latest) {
      latest = r;
      continue;
    }
    if (compareHlcValues(r.actualizadoEn, latest.actualizadoEn) > 0) {
      latest = r;
    }
  }
  return latest;
}

function formatRecordModifiedLabel(rec: SyncMeta): string {
  const epoch = parseSyncTimestampMs(rec.actualizadoEn || rec.creadoEn);
  if (epoch > 0) {
    return formatDateTimeCO(new Date(epoch).toISOString());
  }
  return 'Sin hora registrada';
}

export function computeLastModifiersByDataType(params: {
  isAdmin: boolean;
  lotes: Lote[];
  recogidasHuevo: RecogidaHuevo[];
  clasificacionesHuevo: ClasificacionHuevoDiaria[];
  registrosAlimentoDia: RegistroAlimentoDia[];
  registrosLevante: RegistroDiarioLevante[];
  registrosProduccion: RegistroDiarioProduccion[];
  otrasSalidasHuevo: OtraSalidaHuevo[];
  ajustesBodega: AjusteBodegaHuevo[];
  cierresDia: CierreDiaBodega[];
  productosConcentrado: ProductoConcentrado[];
  movimientosConcentrado: MovimientoConcentrado[];
  clientesHuevo: ClienteHuevo[];
  ventasHuevo: VentaHuevo[];
  cobrosAbono: CobroAbono[];
  preciosCalidad: PrecioCalidadHuevo[];
  gastosGenerales: GastoGeneral[];
}): LastModifierSummary[] {
  const groups: Array<{ key: string; tipo: string; rows: SyncMeta[] }> = [
    { key: 'recogidas', tipo: 'Recogidas de huevo', rows: params.recogidasHuevo },
    { key: 'clasificacion', tipo: 'Clasificación de huevo', rows: params.clasificacionesHuevo },
    { key: 'alimento', tipo: 'Alimento y agua', rows: params.registrosAlimentoDia },
    {
      key: 'aves',
      tipo: 'Aves y mortalidad',
      rows: [...params.registrosLevante, ...params.registrosProduccion],
    },
    {
      key: 'bodega_huevo',
      tipo: 'Bodega de huevo y cierres',
      rows: [...params.otrasSalidasHuevo, ...params.ajustesBodega, ...params.cierresDia],
    },
    {
      key: 'bodega_concentrado',
      tipo: 'Bodega de concentrado',
      rows: [...params.movimientosConcentrado, ...params.productosConcentrado],
    },
    { key: 'clientes', tipo: 'Clientes', rows: params.clientesHuevo },
    { key: 'lotes', tipo: 'Lotes y galpones', rows: params.lotes },
  ];

  if (params.isAdmin) {
    groups.push(
      { key: 'ventas', tipo: 'Ventas y facturas', rows: params.ventasHuevo },
      { key: 'abonos', tipo: 'Abonos y cobros', rows: params.cobrosAbono },
      { key: 'precios', tipo: 'Precios por calidad', rows: params.preciosCalidad },
      { key: 'gastos', tipo: 'Gastos generales', rows: params.gastosGenerales }
    );
  }

  return groups.map((g) => {
    const latest = pickLatestRecord(g.rows);
    if (!latest) {
      return {
        key: g.key,
        tipo: g.tipo,
        autor: 'Sin registros',
        actualizadoEn: '',
        horaLabel: '—',
      };
    }
    const actor = latest.editadoPor || latest.autor || latest.creadoPor || 'Sin autor';
    return {
      key: g.key,
      tipo: g.tipo,
      autor: actor,
      actualizadoEn: latest.actualizadoEn || latest.creadoEn,
      horaLabel: formatRecordModifiedLabel(latest),
    };
  });
}
