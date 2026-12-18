import { describe, expect, it } from 'vitest';
import {
  STALE_OFFLINE_MS,
  STALE_ONLINE_MS,
  TWELVE_HOURS_MS,
  buildConflictChangeLines,
  compareHlcValues,
  computeLastModifiersByDataType,
  evaluateSyncFreshness,
  isModifiedByAnotherPerson,
  needsTwelveHourFullDownload,
} from './syncFreshness';
import { shouldAutoUpdateOnOpen } from '../services/appUpdate';
import { ClasificacionHuevoDiaria, Lote, DEFAULT_EGG_WEIGHTS, VentaHuevo } from '../types/farm';

const BASE_LOTE: Lote = {
  id: 'lote-1',
  granjaId: 'farm-1',
  dispositivoId: 'dev-1',
  creadoEn: '2026-01-01T00:00:00.000Z',
  actualizadoEn: '1770000000000-0001-dev1',
  eliminadoEn: null,
  autor: 'Carlos (Administrador)',
  razonSocial: 'Ecohuevos',
  lineaGenetica: 'Isa Brown',
  numeroLote: 'LOTE-1',
  fechaNacimiento: '2025-07-01',
  pollitasRecibidas: 1000,
  directorProduccion: 'Carlos',
  granjaLevante: 'Granja 1',
  granjaProduccion: 'Granja 1',
  localizacion: 'Vereda',
  altitud: '0-1.000',
  numeroGalpon: 'G1',
  tipoAlojamiento: 'Piso',
  programaLuz: '16h',
  equipoComederosBebederos: 'Automático',
  marcaAlimento: 'Marca',
  presentacionAlimento: 'bulto_40',
  semanaTrasladoProduccion: 18,
  servicioTecnico: 'Técnico',
  pesosHuevoConfig: DEFAULT_EGG_WEIGHTS,
};

describe('syncFreshness & PROMPT 26 stale/conflict helpers', () => {
  it('evaluates online (>10 min) and offline (>1 hour) staleness thresholds accurately', () => {
    const nowMs = Date.parse('2026-03-01T12:00:00.000Z');

    const freshOnline = evaluateSyncFreshness({
      lastSyncedAt: new Date(nowMs - 4 * 60_000).toISOString(),
      isOnline: true,
      nowMs,
    });
    expect(freshOnline.minutesAgo).toBe(4);
    expect(freshOnline.isStaleOnline).toBe(false);
    expect(freshOnline.isStale).toBe(false);
    expect(freshOnline.labelText).toBe('Actualizado hace 4 min');

    const staleOnline = evaluateSyncFreshness({
      lastSyncedAt: new Date(nowMs - STALE_ONLINE_MS - 60_000).toISOString(),
      isOnline: true,
      nowMs,
    });
    expect(staleOnline.minutesAgo).toBe(11);
    expect(staleOnline.isStaleOnline).toBe(true);
    expect(staleOnline.isStale).toBe(true);
    expect(staleOnline.labelText).toBe('Actualizado hace 11 min');

    const okOffline45 = evaluateSyncFreshness({
      lastSyncedAt: new Date(nowMs - 45 * 60_000).toISOString(),
      isOnline: false,
      nowMs,
    });
    expect(okOffline45.isStaleOffline).toBe(false);
    expect(okOffline45.isStale).toBe(false);

    const staleOffline = evaluateSyncFreshness({
      lastSyncedAt: new Date(nowMs - STALE_OFFLINE_MS - 120_000).toISOString(),
      isOnline: false,
      nowMs,
    });
    expect(staleOffline.minutesAgo).toBe(62);
    expect(staleOffline.isStaleOffline).toBe(true);
    expect(staleOffline.isStale).toBe(true);
  });

  it('requires full server download when phone passed > 12 hours without full download', () => {
    const nowMs = Date.parse('2026-03-01T12:00:00.000Z');
    expect(needsTwelveHourFullDownload(null, nowMs)).toBe(true);
    expect(needsTwelveHourFullDownload(new Date(nowMs - 6 * 60 * 60_000).toISOString(), nowMs)).toBe(false);
    expect(
      needsTwelveHourFullDownload(new Date(nowMs - TWELVE_HOURS_MS - 1_000).toISOString(), nowMs)
    ).toBe(true);
  });

  it('compares HLC strings chronologically and identifies changes by another person', () => {
    expect(compareHlcValues('1770000005000-0001-dev2', '1770000001000-0001-dev1')).toBeGreaterThan(0);
    expect(compareHlcValues('1770000001000-0002-dev2', '1770000001000-0001-dev1')).toBeGreaterThan(0);

    expect(
      isModifiedByAnotherPerson({
        remoteAutor: 'María (Administrador)',
        remoteAutorUid: 'uid-maria',
        currentAuthorName: 'Carlos',
        currentUid: 'uid-carlos',
      })
    ).toBe(true);

    expect(
      isModifiedByAnotherPerson({
        remoteAutor: 'Carlos (Administrador)',
        remoteAutorUid: 'uid-carlos',
        currentAuthorName: 'Carlos',
        currentUid: 'uid-carlos',
      })
    ).toBe(false);
  });

  it('builds conflict diff lines and hides money fields when isAdmin is false', () => {
    const adminLines = buildConflictChangeLines({
      tableName: 'ventasHuevo',
      localRecord: {
        fecha: '2026-03-01',
        clienteNombre: 'Tienda A',
        totalHuevos: 60,
        estado: 'pendiente',
        totalVentaCOP: 40000,
      },
      remoteRecord: {
        fecha: '2026-03-01',
        clienteNombre: 'Tienda A',
        totalHuevos: 90,
        estado: 'pagada_cerrada',
        totalVentaCOP: 60000,
      },
      isAdmin: true,
    });
    expect(adminLines.some((l) => l.campo === 'Total venta')).toBe(true);
    expect(adminLines.some((l) => l.campo === 'Total huevos')).toBe(true);

    const operarioLines = buildConflictChangeLines({
      tableName: 'cobrosAbono',
      localRecord: { fecha: '2026-03-01', montoCOP: 10000, formaPago: 'efectivo' },
      remoteRecord: { fecha: '2026-03-01', montoCOP: 20000, formaPago: 'transferencia' },
      isAdmin: false,
    });
    expect(operarioLines.some((l) => l.campo === 'Monto abono')).toBe(false);
    expect(operarioLines.some((l) => l.campo === 'Forma de pago')).toBe(true);
  });

  it('computes last modifier per data type and hides financial types for Operario', () => {
    const clasif: ClasificacionHuevoDiaria = {
      id: 'c1',
      granjaId: 'farm-1',
      dispositivoId: 'dev-op',
      creadoEn: '2026-03-01T09:00:00.000Z',
      actualizadoEn: '1772355600000-0001-dev-op',
      eliminadoEn: null,
      autor: 'Juan (Operario)',
      editadoPor: 'Juan',
      loteId: 'lote-1',
      fecha: '2026-03-01',
      AAAA: 0,
      AAA: 30,
      AA: 60,
      A: 0,
      B: 0,
      C: 0,
      Congolo: 0,
      revolturaGrande: 0,
      revolturaMediana: 0,
      revolturaPequena: 0,
      problemaColor: 0,
      problemaCascara: 0,
      vencido: 0,
      roto: 0,
      observaciones: '',
    };

    const venta: VentaHuevo = {
      id: 'v1',
      granjaId: 'farm-1',
      dispositivoId: 'dev-admin',
      creadoEn: '2026-03-01T10:00:00.000Z',
      actualizadoEn: '1772359200000-0001-dev-admin',
      eliminadoEn: null,
      autor: 'María (Administrador)',
      fecha: '2026-03-01',
      clienteId: 'cli-1',
      clienteNombre: 'Cliente 1',
      numeroFactura: '0001',
      formaPago: 'efectivo',
      subtotalVentaCOP: 50000,
      descuentoCOP: 0,
      totalCobrarCOP: 50000,
      valorPagadoInicialCOP: 50000,
      items: [],
      totalHuevos: 90,
      valorPendiente: false,
      notas: '',
      estado: 'pagada_cerrada',
    };

    const adminList = computeLastModifiersByDataType({
      isAdmin: true,
      lotes: [BASE_LOTE],
      recogidasHuevo: [],
      clasificacionesHuevo: [clasif],
      registrosAlimentoDia: [],
      registrosLevante: [],
      registrosProduccion: [],
      otrasSalidasHuevo: [],
      ajustesBodega: [],
      cierresDia: [],
      productosConcentrado: [],
      movimientosConcentrado: [],
      clientesHuevo: [],
      ventasHuevo: [venta],
      cobrosAbono: [],
      preciosCalidad: [],
      gastosGenerales: [],
    });
    expect(adminList.find((x) => x.key === 'clasificacion')?.autor).toBe('Juan');
    expect(adminList.find((x) => x.key === 'ventas')?.autor).toBe('María (Administrador)');

    const operarioList = computeLastModifiersByDataType({
      isAdmin: false,
      lotes: [BASE_LOTE],
      recogidasHuevo: [],
      clasificacionesHuevo: [clasif],
      registrosAlimentoDia: [],
      registrosLevante: [],
      registrosProduccion: [],
      otrasSalidasHuevo: [],
      ajustesBodega: [],
      cierresDia: [],
      productosConcentrado: [],
      movimientosConcentrado: [],
      clientesHuevo: [],
      ventasHuevo: [venta],
      cobrosAbono: [],
      preciosCalidad: [],
      gastosGenerales: [],
    });
    expect(operarioList.some((x) => x.key === 'ventas')).toBe(false);
    expect(operarioList.some((x) => x.key === 'abonos')).toBe(false);
    expect(operarioList.some((x) => x.key === 'precios')).toBe(false);
    expect(operarioList.some((x) => x.key === 'gastos')).toBe(false);
  });

  it('auto-updates on app open only when no local uploads are pending', () => {
    expect(
      shouldAutoUpdateOnOpen({
        updateAvailable: true,
        pendingUploadCount: 0,
        remoteVersion: '1.27.0',
      })
    ).toBe(true);

    expect(
      shouldAutoUpdateOnOpen({
        updateAvailable: true,
        pendingUploadCount: 3,
        remoteVersion: '1.27.0',
      })
    ).toBe(false);

    expect(
      shouldAutoUpdateOnOpen({
        updateAvailable: false,
        pendingUploadCount: 0,
        remoteVersion: '1.27.0',
      })
    ).toBe(false);
  });
});
