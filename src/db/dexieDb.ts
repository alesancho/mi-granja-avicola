// Base de datos local en IndexedDB usando Dexie (100 % sin conexión)
import Dexie, { Table } from 'dexie';
import {
  AjusteBodegaHuevo,
  AppSettings,
  CierreDiaBodega,
  ClasificacionHuevoDiaria,
  ClienteHuevo,
  CobroAbono,
  CostoLevanteSemana,
  CostoProduccionSemana,
  DEFAULT_CATEGORIAS_GASTO,
  DEFAULT_COSTOS_PARAMETROS,
  DEFAULT_FACTURACION_CONFIG,
  DEFAULT_INVENTARIO_CONFIG,
  GastoGeneral,
  GastoRecurrente,
  GuiaGeneticaCustom,
  LinkedDevice,
  Lote,
  ManejoSanitario,
  MovimientoConcentrado,
  MovimientoInventario,
  OtraSalidaHuevo,
  PedidoHuevo,
  PrecioCalidadHuevo,
  ProductoConcentrado,
  RegistroDiarioLevante,
  RegistroDiarioProduccion,
  SalidaHuevo,
  SyncConflict,
  UserProfile,
  VentaHuevo,
  VentaSemanal,
} from '../types/farm';
import {
  buildMigratedConcentradoData,
  CALIDADES_VENTA_HUEVO,
  DEFAULT_PRECIOS_HUEVO_COP,
  verifyBodegaMigrationParity,
} from '../utils/calculations';
import { generateFarmCode, generateUUID, nextHlc } from '../utils/hlc';

export interface AppMetaEntry {
  key: string;
  value: unknown;
}

export class GranjaContableDB extends Dexie {
  lotes!: Table<Lote, string>;
  manejosSanitarios!: Table<ManejoSanitario, string>;
  registrosLevante!: Table<RegistroDiarioLevante, string>;
  registrosProduccion!: Table<RegistroDiarioProduccion, string>;
  clasificacionesHuevo!: Table<ClasificacionHuevoDiaria, string>;
  salidasHuevo!: Table<SalidaHuevo, string>;
  movimientosInventario!: Table<MovimientoInventario, string>;
  costosLevante!: Table<CostoLevanteSemana, string>;
  costosProduccion!: Table<CostoProduccionSemana, string>;
  ventasSemanales!: Table<VentaSemanal, string>;
  guiasGeneticas!: Table<GuiaGeneticaCustom, string>;
  clientesHuevo!: Table<ClienteHuevo, string>;
  preciosCalidad!: Table<PrecioCalidadHuevo, string>;
  ventasHuevo!: Table<VentaHuevo, string>;
  cobrosAbono!: Table<CobroAbono, string>;
  otrasSalidasHuevo!: Table<OtraSalidaHuevo, string>;
  ajustesBodega!: Table<AjusteBodegaHuevo, string>;
  cierresDia!: Table<CierreDiaBodega, string>;
  pedidosHuevo!: Table<PedidoHuevo, string>;
  productosConcentrado!: Table<ProductoConcentrado, string>;
  movimientosConcentrado!: Table<MovimientoConcentrado, string>;
  gastosGenerales!: Table<GastoGeneral, string>;
  gastosRecurrentes!: Table<GastoRecurrente, string>;
  conflictos!: Table<SyncConflict, string>;
  dispositivosVinculados!: Table<LinkedDevice, string>;
  usuarios!: Table<UserProfile, string>;
  appMeta!: Table<AppMetaEntry, string>;

  constructor() {
    super('GranjaContableDB');
    // Índices optimizados para 18+ meses de registros diarios por lote y fecha
    this.version(1).stores({
      lotes: 'id, granjaId, numeroLote, actualizadoEn, eliminadoEn',
      manejosSanitarios: 'id, granjaId, loteId, diaVida, [loteId+diaVida], actualizadoEn, eliminadoEn',
      registrosLevante: 'id, granjaId, loteId, fecha, [loteId+fecha], actualizadoEn, eliminadoEn',
      registrosProduccion: 'id, granjaId, loteId, fecha, [loteId+fecha], actualizadoEn, eliminadoEn',
      clasificacionesHuevo: 'id, granjaId, loteId, fecha, [loteId+fecha], actualizadoEn, eliminadoEn',
      salidasHuevo: 'id, granjaId, loteId, fecha, [loteId+fecha], actualizadoEn, eliminadoEn',
      movimientosInventario: 'id, granjaId, loteId, fecha, categoria, [loteId+fecha], actualizadoEn, eliminadoEn',
      costosLevante: 'id, granjaId, loteId, semana, [loteId+semana], actualizadoEn, eliminadoEn',
      costosProduccion: 'id, granjaId, loteId, semana, [loteId+semana], actualizadoEn, eliminadoEn',
      ventasSemanales: 'id, granjaId, loteId, semana, [loteId+semana], actualizadoEn, eliminadoEn',
      guiasGeneticas: 'id, granjaId, lineaGenetica, etapa, semana, [lineaGenetica+etapa+semana], actualizadoEn, eliminadoEn',
      conflictos: 'id, tabla, registroId, resueltoEn',
      dispositivosVinculados: 'id, granjaId, ultimaSincronizacionHlc',
      usuarios: 'id, nombre, rol',
      appMeta: 'key',
    });

    this.version(2).stores({
      lotes: 'id, granjaId, numeroLote, actualizadoEn, eliminadoEn',
      manejosSanitarios: 'id, granjaId, loteId, diaVida, [loteId+diaVida], actualizadoEn, eliminadoEn',
      registrosLevante: 'id, granjaId, loteId, fecha, [loteId+fecha], actualizadoEn, eliminadoEn',
      registrosProduccion: 'id, granjaId, loteId, fecha, [loteId+fecha], actualizadoEn, eliminadoEn',
      clasificacionesHuevo: 'id, granjaId, loteId, fecha, [loteId+fecha], actualizadoEn, eliminadoEn',
      salidasHuevo: 'id, granjaId, loteId, fecha, [loteId+fecha], actualizadoEn, eliminadoEn',
      movimientosInventario: 'id, granjaId, loteId, fecha, categoria, [loteId+fecha], actualizadoEn, eliminadoEn',
      costosLevante: 'id, granjaId, loteId, semana, [loteId+semana], actualizadoEn, eliminadoEn',
      costosProduccion: 'id, granjaId, loteId, semana, [loteId+semana], actualizadoEn, eliminadoEn',
      ventasSemanales: 'id, granjaId, loteId, semana, [loteId+semana], actualizadoEn, eliminadoEn',
      guiasGeneticas: 'id, granjaId, lineaGenetica, etapa, semana, [lineaGenetica+etapa+semana], actualizadoEn, eliminadoEn',
      clientesHuevo: 'id, granjaId, nombre, actualizadoEn, eliminadoEn',
      preciosCalidad: 'id, granjaId, calidad, fechaVigencia, actualizadoEn, eliminadoEn',
      ventasHuevo: 'id, granjaId, loteId, fecha, clienteId, [loteId+fecha], actualizadoEn, eliminadoEn',
      cobrosAbono: 'id, granjaId, ventaId, clienteId, loteId, fecha, actualizadoEn, eliminadoEn',
      otrasSalidasHuevo: 'id, granjaId, loteId, fecha, calidad, [loteId+fecha], actualizadoEn, eliminadoEn',
      conflictos: 'id, tabla, registroId, resueltoEn',
      dispositivosVinculados: 'id, granjaId, ultimaSincronizacionHlc',
      usuarios: 'id, nombre, rol',
      appMeta: 'key',
    });

    this.version(3).stores({
      lotes: 'id, granjaId, numeroLote, actualizadoEn, eliminadoEn',
      manejosSanitarios: 'id, granjaId, loteId, diaVida, [loteId+diaVida], actualizadoEn, eliminadoEn',
      registrosLevante: 'id, granjaId, loteId, fecha, [loteId+fecha], actualizadoEn, eliminadoEn',
      registrosProduccion: 'id, granjaId, loteId, fecha, [loteId+fecha], actualizadoEn, eliminadoEn',
      clasificacionesHuevo: 'id, granjaId, loteId, fecha, [loteId+fecha], actualizadoEn, eliminadoEn',
      salidasHuevo: 'id, granjaId, loteId, fecha, [loteId+fecha], actualizadoEn, eliminadoEn',
      movimientosInventario: 'id, granjaId, loteId, fecha, categoria, [loteId+fecha], actualizadoEn, eliminadoEn',
      costosLevante: 'id, granjaId, loteId, semana, [loteId+semana], actualizadoEn, eliminadoEn',
      costosProduccion: 'id, granjaId, loteId, semana, [loteId+semana], actualizadoEn, eliminadoEn',
      ventasSemanales: 'id, granjaId, loteId, semana, [loteId+semana], actualizadoEn, eliminadoEn',
      guiasGeneticas: 'id, granjaId, lineaGenetica, etapa, semana, [lineaGenetica+etapa+semana], actualizadoEn, eliminadoEn',
      clientesHuevo: 'id, granjaId, nombre, actualizadoEn, eliminadoEn',
      preciosCalidad: 'id, granjaId, calidad, fechaVigencia, actualizadoEn, eliminadoEn',
      ventasHuevo: 'id, granjaId, loteId, fecha, clienteId, [loteId+fecha], actualizadoEn, eliminadoEn',
      cobrosAbono: 'id, granjaId, ventaId, clienteId, loteId, fecha, actualizadoEn, eliminadoEn',
      otrasSalidasHuevo: 'id, granjaId, loteId, fecha, calidad, [loteId+fecha], actualizadoEn, eliminadoEn',
      ajustesBodega: 'id, granjaId, fecha, calidad, actualizadoEn, eliminadoEn',
      cierresDia: 'id, granjaId, fecha, confirmado, actualizadoEn, eliminadoEn',
      pedidosHuevo: 'id, granjaId, fechaEntrega, clienteId, estado, actualizadoEn, eliminadoEn',
      conflictos: 'id, tabla, registroId, resueltoEn',
      dispositivosVinculados: 'id, granjaId, ultimaSincronizacionHlc',
      usuarios: 'id, nombre, rol',
      appMeta: 'key',
    });

    this.version(4).stores({
      lotes: 'id, granjaId, numeroLote, actualizadoEn, eliminadoEn',
      manejosSanitarios: 'id, granjaId, loteId, diaVida, [loteId+diaVida], actualizadoEn, eliminadoEn',
      registrosLevante: 'id, granjaId, loteId, fecha, [loteId+fecha], actualizadoEn, eliminadoEn',
      registrosProduccion: 'id, granjaId, loteId, fecha, [loteId+fecha], actualizadoEn, eliminadoEn',
      clasificacionesHuevo: 'id, granjaId, loteId, fecha, [loteId+fecha], actualizadoEn, eliminadoEn',
      salidasHuevo: 'id, granjaId, loteId, fecha, [loteId+fecha], actualizadoEn, eliminadoEn',
      movimientosInventario: 'id, granjaId, loteId, fecha, categoria, [loteId+fecha], actualizadoEn, eliminadoEn',
      costosLevante: 'id, granjaId, loteId, semana, [loteId+semana], actualizadoEn, eliminadoEn',
      costosProduccion: 'id, granjaId, loteId, semana, [loteId+semana], actualizadoEn, eliminadoEn',
      ventasSemanales: 'id, granjaId, loteId, semana, [loteId+semana], actualizadoEn, eliminadoEn',
      guiasGeneticas: 'id, granjaId, lineaGenetica, etapa, semana, [lineaGenetica+etapa+semana], actualizadoEn, eliminadoEn',
      clientesHuevo: 'id, granjaId, nombre, actualizadoEn, eliminadoEn',
      preciosCalidad: 'id, granjaId, calidad, fechaVigencia, actualizadoEn, eliminadoEn',
      ventasHuevo: 'id, granjaId, loteId, fecha, clienteId, [loteId+fecha], actualizadoEn, eliminadoEn',
      cobrosAbono: 'id, granjaId, ventaId, clienteId, loteId, fecha, actualizadoEn, eliminadoEn',
      otrasSalidasHuevo: 'id, granjaId, loteId, fecha, calidad, [loteId+fecha], actualizadoEn, eliminadoEn',
      ajustesBodega: 'id, granjaId, fecha, calidad, actualizadoEn, eliminadoEn',
      cierresDia: 'id, granjaId, fecha, confirmado, actualizadoEn, eliminadoEn',
      pedidosHuevo: 'id, granjaId, fechaEntrega, clienteId, estado, actualizadoEn, eliminadoEn',
      productosConcentrado: 'id, granjaId, fase, activo, actualizadoEn, eliminadoEn',
      movimientosConcentrado: 'id, granjaId, productoId, fecha, tipo, actualizadoEn, eliminadoEn',
      gastosGenerales: 'id, granjaId, fecha, categoriaId, revisadoPorAdmin, actualizadoEn, eliminadoEn',
      gastosRecurrentes: 'id, granjaId, proximoVencimiento, activo, actualizadoEn, eliminadoEn',
      conflictos: 'id, tabla, registroId, resueltoEn',
      dispositivosVinculados: 'id, granjaId, ultimaSincronizacionHlc',
      usuarios: 'id, nombre, rol',
      appMeta: 'key',
    });
  }
}

export const db = new GranjaContableDB();

export function createDefaultSettings(): AppSettings {
  const dispositivoId = `tel-${generateUUID().slice(0, 8)}`;
  return {
    granjaId: generateFarmCode(),
    granjaNombre: 'Mi Granja Avícola',
    dispositivoId,
    dispositivoNombre: 'Teléfono Principal',
    activeLoteId: null,
    activeUserId: 'u-admin',
    theme: 'light',
    fontSize: 'normal',
    tutorialVisto: false,
    ultimoRespaldoAt: null,
    lastExportedSyncHlc: '',
    diasAlertaCobro: 15,
    horaRecordatorioCierre: '16:00',
    diasAlertaVejezHuevo: 7,
    metodoCosteoHuevo: 'peps_lote',
    metodoProyeccionManana: 'guia',
    modoVistaBodega: 'panales',
    inventarioConfig: { ...DEFAULT_INVENTARIO_CONFIG },
    costosParametros: { ...DEFAULT_COSTOS_PARAMETROS },
    facturacionConfig: {
      ...DEFAULT_FACTURACION_CONFIG,
      adminDispositivoId: dispositivoId,
      seriesPorDispositivo: {},
    },
    migradoConcentradoV1: false,
    categoriasGastoConfig: DEFAULT_CATEGORIAS_GASTO.map((c) => ({ ...c })),
    sugerenciasGastoOtro: [],
  };
}

export async function loadSettings(): Promise<AppSettings> {
  const defaults = createDefaultSettings();
  const row = await db.appMeta.get('settings');
  if (row && row.value) {
    const partial = row.value as Partial<AppSettings>;
    return {
      ...defaults,
      ...partial,
      facturacionConfig: {
        ...DEFAULT_FACTURACION_CONFIG,
        adminDispositivoId: partial.dispositivoId || defaults.dispositivoId,
        ...(partial.facturacionConfig ?? {}),
        seriesPorDispositivo: {
          ...(partial.facturacionConfig?.seriesPorDispositivo ?? {}),
        },
      },
    };
  }
  await db.appMeta.put({ key: 'settings', value: defaults });
  return defaults;
}

export async function saveSettings(settings: AppSettings): Promise<void> {
  await db.appMeta.put({ key: 'settings', value: settings });
}

export async function requestPersistentStorage(): Promise<boolean> {
  try {
    if (navigator.storage && typeof navigator.storage.persist === 'function') {
      return await navigator.storage.persist();
    }
  } catch {
    // Ignorar en navegadores sin soporte
  }
  return false;
}

/**
 * Migra los registros antiguos de `salidasHuevo` hacia `ventasHuevo` o `otrasSalidasHuevo`
 * sin perder datos y sin duplicar registros en reinicios futuros.
 */
export async function migrateLegacySalidasHuevo(settings: AppSettings): Promise<void> {
  const legacyRows = await db.salidasHuevo.toArray();
  const activos = legacyRows.filter((s) => !s.eliminadoEn);
  if (activos.length === 0) return;

  const existingClientes = await db.clientesHuevo.toArray();
  const clientByName = new Map<string, ClienteHuevo>();
  for (const c of existingClientes) {
    if (!c.eliminadoEn) clientByName.set(c.nombre.trim().toLowerCase(), c);
  }

  const now = new Date().toISOString();
  const clientesToPut: ClienteHuevo[] = [];
  const ventasToPut: VentaHuevo[] = [];
  const otrasToPut: OtraSalidaHuevo[] = [];
  const legacyToSoftDelete: SalidaHuevo[] = [];

  for (const s of activos) {
    const hlc = nextHlc(settings.dispositivoId);
    if (s.precioTotal > 0) {
      const nombreCli = (s.destinoCliente || 'Cliente general').trim();
      const key = nombreCli.toLowerCase();
      let cli = clientByName.get(key);
      if (!cli) {
        cli = {
          id: generateUUID(),
          granjaId: s.granjaId || settings.granjaId,
          dispositivoId: s.dispositivoId || settings.dispositivoId,
          creadoEn: s.creadoEn || now,
          actualizadoEn: hlc,
          eliminadoEn: null,
          autor: s.autor,
          nombre: nombreCli,
          telefono: '',
          notas: 'Migrado de salidas anteriores',
        };
        clientByName.set(key, cli);
        clientesToPut.push(cli);
      }

      const precioUnit = s.cantidad > 0 ? Math.round(s.precioTotal / s.cantidad) : 0;
      ventasToPut.push({
        id: `mig-${s.id}`,
        granjaId: s.granjaId || settings.granjaId,
        dispositivoId: s.dispositivoId || settings.dispositivoId,
        creadoEn: s.creadoEn || now,
        actualizadoEn: nextHlc(settings.dispositivoId),
        eliminadoEn: null,
        autor: s.autor,
        loteId: s.loteId,
        fecha: s.fecha,
        clienteId: cli.id,
        clienteNombre: cli.nombre,
        numeroFactura: s.numeroDocumento,
        items: [
          {
            calidad: s.tipo,
            cantidad: s.cantidad,
            unidad: 'huevos',
            cantidadHuevos: s.cantidad,
            precioPorUnidadCOP: precioUnit,
            subtotalCOP: s.precioTotal,
          },
        ],
        totalHuevos: s.cantidad,
        subtotalVentaCOP: s.precioTotal,
        descuentoCOP: 0,
        totalCobrarCOP: s.precioTotal,
        formaPago: 'efectivo',
        valorPagadoInicialCOP: s.precioTotal,
        estado: 'pagada_cerrada',
        fechaCancelacion: s.fecha,
        notas: 'Migrado automáticamente del registro anterior',
      });
    } else {
      otrasToPut.push({
        id: `mig-${s.id}`,
        granjaId: s.granjaId || settings.granjaId,
        dispositivoId: s.dispositivoId || settings.dispositivoId,
        creadoEn: s.creadoEn || now,
        actualizadoEn: hlc,
        eliminadoEn: null,
        autor: s.autor,
        loteId: s.loteId,
        fecha: s.fecha,
        calidad: s.tipo,
        cantidad: s.cantidad,
        unidad: 'huevos',
        cantidadHuevos: s.cantidad,
        motivo: 'otro',
        notas: s.destinoCliente ? `Destino: ${s.destinoCliente}` : 'Migrado de salida sin valor',
      });
    }

    legacyToSoftDelete.push({
      ...s,
      eliminadoEn: now,
      actualizadoEn: nextHlc(settings.dispositivoId),
    });
  }

  await db.transaction(
    'rw',
    [db.clientesHuevo, db.ventasHuevo, db.otrasSalidasHuevo, db.salidasHuevo],
    async () => {
      if (clientesToPut.length > 0) await db.clientesHuevo.bulkPut(clientesToPut);
      if (ventasToPut.length > 0) await db.ventasHuevo.bulkPut(ventasToPut);
      if (otrasToPut.length > 0) await db.otrasSalidasHuevo.bulkPut(otrasToPut);
      if (legacyToSoftDelete.length > 0) await db.salidasHuevo.bulkPut(legacyToSoftDelete);
    }
  );
}

/**
 * Verifica la paridad exacta de huevos al pasar de inventarios por lote a Bodega Única
 * y deja registrada la verificación sin modificar ni perder ningún dato existente.
 */
export async function verifyAndMigrateBodegaUnica(settings: AppSettings): Promise<void> {
  const existingMeta = await db.appMeta.get('bodega_unica_migrated_v1');
  if (existingMeta?.value) return;

  const [lotes, clasificaciones, ventasHuevo, otrasSalidas, legacySalidas] = await Promise.all([
    db.lotes.toArray(),
    db.clasificacionesHuevo.toArray(),
    db.ventasHuevo.toArray(),
    db.otrasSalidasHuevo.toArray(),
    db.salidasHuevo.toArray(),
  ]);

  const parity = verifyBodegaMigrationParity(
    lotes,
    clasificaciones,
    ventasHuevo,
    otrasSalidas,
    legacySalidas
  );

  await db.appMeta.put({
    key: 'bodega_unica_migrated_v1',
    value: {
      verifiedAt: new Date().toISOString(),
      granjaId: settings.granjaId,
      preTotalHuevos: parity.preTotalHuevos,
      postTotalHuevos: parity.postTotalHuevos,
      parityOk: parity.parityOk,
    },
  });
}

/**
 * Migra entradas y salidas de alimento por lote hacia la Bodega Única de Concentrado
 * verificando paridad exacta antes y después sin perder datos existentes.
 */
export async function verifyAndMigrateBodegaConcentrado(settings: AppSettings): Promise<void> {
  const existingMeta = await db.appMeta.get('bodega_concentrado_migrated_v1');
  if (existingMeta?.value) return;

  const [lotes, levante, produccion, movInv, existingProds, existingMovConc] = await Promise.all([
    db.lotes.toArray(),
    db.registrosLevante.toArray(),
    db.registrosProduccion.toArray(),
    db.movimientosInventario.toArray(),
    db.productosConcentrado.toArray(),
    db.movimientosConcentrado.toArray(),
  ]);

  if (existingMovConc.length > 0) {
    await db.appMeta.put({
      key: 'bodega_concentrado_migrated_v1',
      value: { verifiedAt: new Date().toISOString(), granjaId: settings.granjaId, skippedExisting: true },
    });
    return;
  }

  const activeLotes = lotes.filter((l) => !l.eliminadoEn);
  if (activeLotes.length === 0 && levante.length === 0 && produccion.length === 0) {
    return;
  }

  const migration = buildMigratedConcentradoData({
    granjaId: settings.granjaId,
    dispositivoId: settings.dispositivoId,
    autor: 'Migración automática Granja Contable',
    lotes,
    registrosLevante: levante,
    registrosProduccion: produccion,
    movimientosInventario: movInv,
    existingProductos: existingProds,
  });

  const levToUpdate = levante
    .filter((r) => !r.eliminadoEn && !r.productoConcentradoId)
    .map((r) => ({
      ...r,
      productoConcentradoId:
        migration.loteToDefaultProductoId[r.loteId] ?? migration.productos[0]?.id,
    }));

  const prodToUpdate = produccion
    .filter((r) => !r.eliminadoEn && !r.productoConcentradoId)
    .map((r) => ({
      ...r,
      productoConcentradoId:
        migration.loteToDefaultProductoId[r.loteId] ?? migration.productos[0]?.id,
    }));

  await db.transaction(
    'rw',
    [
      db.productosConcentrado,
      db.movimientosConcentrado,
      db.registrosLevante,
      db.registrosProduccion,
      db.appMeta,
    ],
    async () => {
      if (migration.productos.length > 0) {
        await db.productosConcentrado.bulkPut(migration.productos);
      }
      if (migration.movimientos.length > 0) {
        await db.movimientosConcentrado.bulkPut(migration.movimientos);
      }
      if (levToUpdate.length > 0) {
        await db.registrosLevante.bulkPut(levToUpdate);
      }
      if (prodToUpdate.length > 0) {
        await db.registrosProduccion.bulkPut(prodToUpdate);
      }
      await db.appMeta.put({
        key: 'bodega_concentrado_migrated_v1',
        value: {
          verifiedAt: new Date().toISOString(),
          granjaId: settings.granjaId,
          preTotalKg: migration.preTotalKg,
          postTotalKg: migration.postTotalKg,
          diferenciaKg: migration.diferenciaKg,
          parityOk: migration.parityOk,
        },
      });
    }
  );
}

/**
 * Garantiza que cada calidad de huevo tenga guardado su precio vigente por unidad
 * (huevo, bandeja de 30 y docena) en la base local IndexedDB.
 */
export async function ensureBasePreciosCalidad(settings: AppSettings): Promise<void> {
  const existing = await db.preciosCalidad.toArray();
  const covered = new Set(existing.filter((p) => !p.eliminadoEn).map((p) => p.calidad));
  const missing = CALIDADES_VENTA_HUEVO.filter((c) => !covered.has(c.key));
  if (missing.length === 0) return;

  const now = new Date().toISOString();
  const baseRows: PrecioCalidadHuevo[] = missing.map((cat) => {
    const porHuevo = DEFAULT_PRECIOS_HUEVO_COP[cat.key] ?? 400;
    return {
      id: `base-precio-${settings.granjaId}-${cat.key}`,
      granjaId: settings.granjaId,
      dispositivoId: settings.dispositivoId,
      creadoEn: now,
      actualizadoEn: `0000000000001-0000-${settings.dispositivoId}`,
      eliminadoEn: null,
      autor: 'Lista base Granja Contable',
      calidad: cat.key,
      precioPorHuevoCOP: porHuevo,
      precioBandejaCOP: Math.round(porHuevo * 30),
      precioDocenaCOP: Math.round(porHuevo * 12),
      precioAnteriorPorHuevoCOP: null,
      fechaVigencia: '2025-01-01',
      origen: 'manual',
      notas: 'Precio base preestablecido',
    };
  });
  await db.preciosCalidad.bulkPut(baseRows);
}
