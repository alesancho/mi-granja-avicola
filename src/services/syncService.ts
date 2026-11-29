// Servicio de sincronización P2P entre teléfonos de la misma granja:
// Opción A: Archivos .granja comprimidos (gzip) y cifrados con AES-GCM (Web Crypto API) usando el código de granja.
// Opción B: Intercambio directo por WebRTC DataChannel usando códigos QR para señalización sin servidor.

import { db } from '../db/dexieDb';
import {
  AppSettings,
  LinkedDevice,
  SyncConflict,
  SyncMeta,
  SyncPackagePayload,
  SyncTableName,
} from '../types/farm';
import {
  computeBodegaEstado,
  computeConcentradoEstado,
  detectFacturacionConflicts,
  mergeSyncCollection,
} from '../utils/calculations';
import { formatCOP, formatNumber, formatPanalesYHuevos, todayISO } from '../utils/formatters';
import { nextHlc } from '../utils/hlc';

export const SYNC_TABLES: SyncTableName[] = [
  'lotes',
  'manejosSanitarios',
  'registrosLevante',
  'registrosProduccion',
  'clasificacionesHuevo',
  'salidasHuevo',
  'movimientosInventario',
  'costosLevante',
  'costosProduccion',
  'ventasSemanales',
  'guiasGeneticas',
  'clientesHuevo',
  'preciosCalidad',
  'ventasHuevo',
  'cobrosAbono',
  'otrasSalidasHuevo',
  'ajustesBodega',
  'cierresDia',
  'pedidosHuevo',
  'productosConcentrado',
  'movimientosConcentrado',
  'gastosGenerales',
  'gastosRecurrentes',
  'recogidasHuevo',
  'cierresRecogida',
  'registrosAlimentoDia',
  'alertasProductivas',
];

async function deriveAesKey(granjaCode: string, salt: Uint8Array): Promise<CryptoKey> {
  const enc = new TextEncoder();
  const baseKey = await crypto.subtle.importKey(
    'raw',
    enc.encode(granjaCode.trim().toUpperCase()),
    'PBKDF2',
    false,
    ['deriveKey']
  );
  return crypto.subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt: salt as BufferSource,
      iterations: 60000,
      hash: 'SHA-256',
    },
    baseKey,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );
}

async function compressString(text: string): Promise<Uint8Array> {
  const bytes = new TextEncoder().encode(text);
  if (typeof CompressionStream !== 'undefined') {
    const cs = new CompressionStream('gzip');
    const writer = cs.writable.getWriter();
    await writer.write(bytes as BufferSource);
    await writer.close();
    const buf = await new Response(cs.readable).arrayBuffer();
    return new Uint8Array(buf);
  }
  return bytes;
}

async function decompressToString(bytes: Uint8Array): Promise<string> {
  // Detectar cabecera gzip (0x1f 0x8b)
  if (bytes.length >= 2 && bytes[0] === 0x1f && bytes[1] === 0x8b && typeof DecompressionStream !== 'undefined') {
    const ds = new DecompressionStream('gzip');
    const writer = ds.writable.getWriter();
    await writer.write(bytes as BufferSource);
    await writer.close();
    const buf = await new Response(ds.readable).arrayBuffer();
    return new TextDecoder().decode(buf);
  }
  return new TextDecoder().decode(bytes);
}

/**
 * Empaqueta cambios desde `sinceHlc`, los comprime y los cifra con AES-GCM.
 */
export async function buildEncryptedSyncFile(
  settings: AppSettings,
  sinceHlc = ''
): Promise<{ blob: Blob; filename: string; recordCount: number; maxHlc: string }> {
  const records: Partial<Record<SyncTableName, (SyncMeta & Record<string, unknown>)[]>> = {};
  let recordCount = 0;
  let maxHlc = sinceHlc;

  for (const tableName of SYNC_TABLES) {
    const allRows = (await db.table(tableName).toArray()) as (SyncMeta & Record<string, unknown>)[];
    const delta = allRows.filter(
      (r) => r.granjaId === settings.granjaId && (!sinceHlc || r.actualizadoEn > sinceHlc)
    );
    if (delta.length > 0) {
      records[tableName] = delta;
      recordCount += delta.length;
      for (const r of delta) {
        if (r.actualizadoEn > maxHlc) maxHlc = r.actualizadoEn;
      }
    }
  }

  const payload: SyncPackagePayload = {
    format: 'granja-contable-sync-v1',
    granjaId: settings.granjaId,
    emisorDispositivoId: settings.dispositivoId,
    emisorNombre: settings.dispositivoNombre,
    generadoEn: new Date().toISOString(),
    maxHlc,
    records,
  };

  const compressed = await compressString(JSON.stringify(payload));
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await deriveAesKey(settings.granjaId, salt);
  const encrypted = new Uint8Array(
    await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, compressed as BufferSource)
  );

  // Formato binario: "GRNJ" (4) + salt (16) + iv (12) + ciphertext
  const magic = new TextEncoder().encode('GRNJ');
  const out = new Uint8Array(magic.length + salt.length + iv.length + encrypted.length);
  out.set(magic, 0);
  out.set(salt, 4);
  out.set(iv, 20);
  out.set(encrypted, 32);

  const fecha = new Date().toISOString().slice(0, 10);
  const filename = `cambios-${settings.granjaId}-${fecha}.granja`;
  return {
    blob: new Blob([out], { type: 'application/octet-stream' }),
    filename,
    recordCount,
    maxHlc,
  };
}

export async function decryptSyncFile(
  fileBuffer: ArrayBuffer,
  granjaCode: string
): Promise<SyncPackagePayload> {
  const bytes = new Uint8Array(fileBuffer);
  if (bytes.length < 36) {
    throw new Error('El archivo .granja está incompleto o dañado.');
  }
  const magic = new TextDecoder().decode(bytes.slice(0, 4));
  if (magic !== 'GRNJ') {
    throw new Error('Este archivo no es un paquete válido de Granja Contable (.granja).');
  }

  const salt = bytes.slice(4, 20);
  const iv = bytes.slice(20, 32);
  const ciphertext = bytes.slice(32);

  try {
    const key = await deriveAesKey(granjaCode, salt);
    const decrypted = new Uint8Array(
      await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, key, ciphertext)
    );
    const jsonText = await decompressToString(decrypted);
    const payload = JSON.parse(jsonText) as SyncPackagePayload;
    if (payload.format !== 'granja-contable-sync-v1') {
      throw new Error('Versión de archivo no compatible.');
    }
    if (payload.granjaId.toUpperCase() !== granjaCode.trim().toUpperCase()) {
      throw new Error('El código de granja del archivo no coincide con este teléfono.');
    }
    return payload;
  } catch (err) {
    if (err instanceof Error && err.message.includes('código de granja')) {
      throw err;
    }
    throw new Error(
      'No se pudo abrir el archivo. Verifica que ambos teléfonos tengan el mismo código de granja.'
    );
  }
}

export interface SyncApplySummary {
  emisorNombre: string;
  nuevos: number;
  actualizados: number;
  conflictos: number;
}

/**
 * Aplica un paquete de sincronización en IndexedDB, actualiza el reloj HLC y registra conflictos.
 */
export async function applySyncPayload(
  payload: SyncPackagePayload,
  settings: AppSettings
): Promise<SyncApplySummary> {
  if (payload.granjaId.toUpperCase() !== settings.granjaId.toUpperCase()) {
    throw new Error('Solo se aceptan datos con el mismo código de granja.');
  }

  // Avanzar HLC local con el máximo remoto
  if (payload.maxHlc) {
    nextHlc(settings.dispositivoId, payload.maxHlc);
  }

  const peer = await db.dispositivosVinculados.get(payload.emisorDispositivoId);
  const lastPeerHlc = peer?.ultimaSincronizacionHlc ?? '';

  let totalNuevos = 0;
  let totalActualizados = 0;
  const allConflicts: SyncConflict[] = [];

  for (const tableName of SYNC_TABLES) {
    const incoming = payload.records[tableName] ?? [];
    if (incoming.length === 0) continue;

    const local = (await db.table(tableName).toArray()) as (SyncMeta & Record<string, unknown>)[];
    const result = mergeSyncCollection(tableName, local, incoming, lastPeerHlc);

    await db.table(tableName).bulkPut(result.merged);
    totalNuevos += result.nuevos;
    totalActualizados += result.actualizados;
    allConflicts.push(...result.conflictos);
  }

  // Verificar si tras sumar ventas concurrentes quedó alguna calidad de la bodega en saldo negativo
  const [lotesAll, clasAll, recogidasAll, ventasAll, otrasAll, ajustesAll, legacyAll] = await Promise.all([
    db.lotes.toArray(),
    db.clasificacionesHuevo.toArray(),
    db.recogidasHuevo.toArray(),
    db.ventasHuevo.toArray(),
    db.otrasSalidasHuevo.toArray(),
    db.ajustesBodega.toArray(),
    db.salidasHuevo.toArray(),
  ]);
  const bodegaPostSync = computeBodegaEstado(
    lotesAll,
    clasAll,
    ventasAll,
    otrasAll,
    ajustesAll,
    legacyAll,
    todayISO(),
    settings.diasAlertaVejezHuevo ?? 7,
    [],
    recogidasAll
  );
  const hpp = settings.inventarioConfig?.huevosPorBandejaNormal ?? 30;
  const negConflicts: SyncConflict[] = [];
  const negIds = new Set<string>();
  const nowIso = new Date().toISOString();

  for (const neg of bodegaPostSync.calidadesNegativas) {
    const cid = `bodega-negativo::${neg.calidad}`;
    negIds.add(cid);
    negConflicts.push({
      id: cid,
      tabla: 'ajustesBodega',
      registroId: neg.calidad,
      etiqueta: `Saldo negativo en bodega tras sincronizar · ${neg.label}`,
      detectadoEn: nowIso,
      resueltoEn: null,
      localRecord: {
        id: cid,
        granjaId: settings.granjaId,
        dispositivoId: settings.dispositivoId,
        creadoEn: nowIso,
        actualizadoEn: nextHlc(settings.dispositivoId),
        eliminadoEn: null,
        autor: payload.emisorNombre || 'Sincronización',
        calidad: neg.label,
        saldoResultante: formatPanalesYHuevos(neg.saldo, hpp),
        clasificadoTotalHuevos: neg.clasificado,
        vendidoTotalHuevos: neg.vendido,
      },
      remoteRecord: {
        id: cid,
        granjaId: settings.granjaId,
        dispositivoId: payload.emisorDispositivoId,
        creadoEn: nowIso,
        actualizadoEn: payload.maxHlc || nextHlc(settings.dispositivoId),
        eliminadoEn: null,
        autor: payload.emisorNombre || 'Otro teléfono',
        accionSugerida: 'Ir a Bodega de huevo y hacer conteo físico o revisar ventas repetidas',
        faltanteHuevos: Math.abs(neg.saldo),
      },
    });
  }

  // Verificar si tras sumar consumos/salidas concurrentes quedó algún concentrado en negativo
  const [levAll, prodAll, alimAll, prodsConcAll, movsConcAll] = await Promise.all([
    db.registrosLevante.toArray(),
    db.registrosProduccion.toArray(),
    db.registrosAlimentoDia.toArray(),
    db.productosConcentrado.toArray(),
    db.movimientosConcentrado.toArray(),
  ]);
  const concPostSync = computeConcentradoEstado(
    prodsConcAll,
    movsConcAll,
    levAll,
    prodAll,
    lotesAll,
    '9999-12-31',
    alimAll
  );
  const negConcIds = new Set<string>();
  for (const negConc of concPostSync.productosNegativos) {
    const cid = `concentrado-negativo::${negConc.producto.id}`;
    negConcIds.add(cid);
    const involvedFechas = concPostSync.ledger
      .filter((e) => e.productoId === negConc.producto.id && e.saldoDespuesKg < -0.001)
      .slice(0, 4)
      .map((e) => `${e.fecha}${e.loteNombre ? ` (${e.loteNombre})` : ''}`)
      .join(', ');
    negConflicts.push({
      id: cid,
      tabla: 'movimientosConcentrado',
      registroId: negConc.producto.id,
      etiqueta: `Saldo negativo en concentrado tras sincronizar · ${negConc.producto.nombre}`,
      detectadoEn: nowIso,
      resueltoEn: null,
      localRecord: {
        id: cid,
        granjaId: settings.granjaId,
        dispositivoId: settings.dispositivoId,
        creadoEn: nowIso,
        actualizadoEn: nextHlc(settings.dispositivoId),
        eliminadoEn: null,
        autor: payload.emisorNombre || 'Sincronización',
        producto: negConc.producto.nombre,
        saldoResultanteBultos: `${formatNumber(negConc.saldoBultos, 1)} bultos (${formatNumber(negConc.saldoKg, 1)} kg)`,
        detalle: `Al sumar movimientos de varios teléfonos, ${negConc.producto.nombre} quedó en negativo (${
          involvedFechas || negConc.fechaPrimerNegativo || 'revisar historial'
        }).`,
      },
      remoteRecord: {
        id: cid,
        granjaId: settings.granjaId,
        dispositivoId: payload.emisorDispositivoId,
        creadoEn: nowIso,
        actualizadoEn: payload.maxHlc || nextHlc(settings.dispositivoId),
        eliminadoEn: null,
        autor: payload.emisorNombre || 'Otro teléfono',
        accionSugerida: 'Ir a Bodega de concentrado y registrar entrada o ajuste físico',
      },
    });
  }

  // Verificar números de factura/recibo repetidos y abonos que exceden el total tras sincronizar
  const abonosAll = await db.cobrosAbono.toArray();
  const billingReport = detectFacturacionConflicts(ventasAll, abonosAll);
  const billingIds = new Set<string>();

  for (const dup of billingReport.facturasDuplicadas) {
    const cid = `factura-duplicada::${dup.numeroFactura}`;
    billingIds.add(cid);
    const resumenLista = dup.ventas
      .map((v) => `${v.clienteNombre} (${v.fecha} · ${formatCOP(v.totalCobrarCOP)} · ${v.autor})`)
      .join(' vs ');
    negConflicts.push({
      id: cid,
      tabla: 'ventasHuevo',
      registroId: dup.ventas[0]?.id ?? cid,
      etiqueta: `Número de factura repetido tras sincronizar · N° ${dup.numeroFactura}`,
      detectadoEn: nowIso,
      resueltoEn: null,
      localRecord: {
        id: cid,
        granjaId: settings.granjaId,
        dispositivoId: settings.dispositivoId,
        creadoEn: nowIso,
        actualizadoEn: nextHlc(settings.dispositivoId),
        eliminadoEn: null,
        autor: payload.emisorNombre || 'Sincronización',
        numeroFactura: dup.numeroFactura,
        cantidadDuplicadas: dup.ventas.length,
        detalle: `Se encontraron ${dup.ventas.length} facturas con el mismo número ${dup.numeroFactura}: ${resumenLista}. Ningún número fue cambiado automáticamente.`,
      },
      remoteRecord: {
        id: cid,
        granjaId: settings.granjaId,
        dispositivoId: payload.emisorDispositivoId,
        creadoEn: nowIso,
        actualizadoEn: payload.maxHlc || nextHlc(settings.dispositivoId),
        eliminadoEn: null,
        autor: payload.emisorNombre || 'Otro teléfono',
        accionSugerida:
          'Revisa las facturas duplicadas en Dinero → Ventas o configura una serie por teléfono en Ajustes.',
      },
    });
  }

  for (const dup of billingReport.recibosDuplicados) {
    const cid = `recibo-duplicado::${dup.numeroRecibo}`;
    billingIds.add(cid);
    const resumenLista = dup.abonos
      .map((a) => `${a.fecha} · ${formatCOP(a.montoCOP)} (${a.autor})`)
      .join(' vs ');
    negConflicts.push({
      id: cid,
      tabla: 'cobrosAbono',
      registroId: dup.abonos[0]?.id ?? cid,
      etiqueta: `Número de recibo de abono repetido · Recibo N° ${dup.numeroRecibo}`,
      detectadoEn: nowIso,
      resueltoEn: null,
      localRecord: {
        id: cid,
        granjaId: settings.granjaId,
        dispositivoId: settings.dispositivoId,
        creadoEn: nowIso,
        actualizadoEn: nextHlc(settings.dispositivoId),
        eliminadoEn: null,
        autor: payload.emisorNombre || 'Sincronización',
        numeroRecibo: dup.numeroRecibo,
        detalle: `Dos recibos comparten el número ${dup.numeroRecibo}: ${resumenLista}.`,
      },
      remoteRecord: {
        id: cid,
        granjaId: settings.granjaId,
        dispositivoId: payload.emisorDispositivoId,
        creadoEn: nowIso,
        actualizadoEn: payload.maxHlc || nextHlc(settings.dispositivoId),
        eliminadoEn: null,
        autor: payload.emisorNombre || 'Otro teléfono',
        accionSugerida: 'Revisa los recibos en Dinero → Cobros sin borrar abonos válidos.',
      },
    });
  }

  for (const ov of billingReport.facturasSobrepagadas) {
    const cid = `abono-excedido::${ov.ventaCalc.raw.id}`;
    billingIds.add(cid);
    negConflicts.push({
      id: cid,
      tabla: 'cobrosAbono',
      registroId: ov.ventaCalc.raw.id,
      etiqueta: `Abonos superan el total · Factura N° ${ov.ventaCalc.raw.numeroFactura}`,
      detectadoEn: nowIso,
      resueltoEn: null,
      localRecord: {
        id: cid,
        granjaId: settings.granjaId,
        dispositivoId: settings.dispositivoId,
        creadoEn: nowIso,
        actualizadoEn: nextHlc(settings.dispositivoId),
        eliminadoEn: null,
        autor: payload.emisorNombre || 'Sincronización',
        factura: ov.ventaCalc.raw.numeroFactura,
        cliente: ov.ventaCalc.raw.clienteNombre,
        totalFactura: formatCOP(ov.ventaCalc.raw.totalCobrarCOP),
        totalPagadoBruto: formatCOP(ov.ventaCalc.totalPagadoBrutoCOP),
        excedente: formatCOP(ov.excedenteCOP),
      },
      remoteRecord: {
        id: cid,
        granjaId: settings.granjaId,
        dispositivoId: payload.emisorDispositivoId,
        creadoEn: nowIso,
        actualizadoEn: payload.maxHlc || nextHlc(settings.dispositivoId),
        eliminadoEn: null,
        autor: payload.emisorNombre || 'Otro teléfono',
        accionSugerida:
          'Abre la factura en Dinero → Cobros / Ventas, reábrela si está cerrada y anula/corrige el abono repetido.',
      },
    });
  }

  // Resolver alertas previas de saldo negativo o facturación que ya fueron corregidas
  const existingAlerts = await db.conflictos
    .filter(
      (c) =>
        (c.id.startsWith('bodega-negativo::') ||
          c.id.startsWith('concentrado-negativo::') ||
          c.id.startsWith('factura-duplicada::') ||
          c.id.startsWith('recibo-duplicado::') ||
          c.id.startsWith('abono-excedido::')) &&
        !c.resueltoEn
    )
    .toArray();
  for (const prevAlert of existingAlerts) {
    if (!negIds.has(prevAlert.id) && !negConcIds.has(prevAlert.id) && !billingIds.has(prevAlert.id)) {
      await db.conflictos.update(prevAlert.id, { resueltoEn: nowIso });
    }
  }

  if (negConflicts.length > 0) {
    await db.conflictos.bulkPut(negConflicts);
    allConflicts.push(...negConflicts);
  }

  if (allConflicts.length > 0) {
    await db.conflictos.bulkPut(allConflicts);
  }

  const linked: LinkedDevice = {
    id: payload.emisorDispositivoId,
    granjaId: payload.granjaId,
    nombre: payload.emisorNombre || 'Otro teléfono',
    ultimaSincronizacionHlc: payload.maxHlc || lastPeerHlc,
    ultimaSincronizacionFecha: nowIso,
    totalRegistrosRecibidos: (peer?.totalRegistrosRecibidos ?? 0) + totalNuevos + totalActualizados,
  };
  await db.dispositivosVinculados.put(linked);

  return {
    emisorNombre: payload.emisorNombre,
    nuevos: totalNuevos,
    actualizados: totalActualizados,
    conflictos: allConflicts.length,
  };
}

export async function countUnsyncedChanges(settings: AppSettings): Promise<number> {
  let count = 0;
  const since = settings.lastExportedSyncHlc;
  for (const tableName of SYNC_TABLES) {
    const rows = (await db.table(tableName).toArray()) as SyncMeta[];
    count += rows.filter(
      (r) =>
        r.granjaId === settings.granjaId &&
        r.dispositivoId === settings.dispositivoId &&
        (!since || r.actualizadoEn > since)
    ).length;
  }
  return count;
}

export function isWebRTCSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof RTCPeerConnection !== 'undefined' &&
    typeof crypto !== 'undefined' &&
    typeof crypto.subtle !== 'undefined'
  );
}
