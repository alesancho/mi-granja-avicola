// Base de datos local en IndexedDB usando Dexie (100 % sin conexión)
import Dexie, { Table } from 'dexie';
import {
  AjusteBodegaHuevo,
  AlertaProductiva,
  AppSettings,
  BitacoraBorrado,
  CierreDiaBodega,
  CierreRecogidaLote,
  ClasificacionHuevoDiaria,
  ClienteHuevo,
  CobroAbono,
  CostoLevanteSemana,
  CostoProduccionSemana,
  DEFAULT_ALERTAS_CONFIG,
  DEFAULT_CATEGORIAS_GASTO,
  DEFAULT_COSTOS_PARAMETROS,
  DEFAULT_FACTURACION_CONFIG,
  DEFAULT_INVENTARIO_CONFIG,
  FarmMember,
  GastoGeneral,
  GastoRecurrente,
  GuiaGeneticaCustom,
  HistorialCambio,
  LinkedDevice,
  Lote,
  ManejoSanitario,
  MovimientoConcentrado,
  MovimientoInventario,
  OtraSalidaHuevo,
  PedidoHuevo,
  PrecioCalidadHuevo,
  ProductoConcentrado,
  RecogidaHuevo,
  RegistroAlimentoDia,
  RegistroDiarioLevante,
  RegistroDiarioProduccion,
  ResumenSemanaDoc,
  SalidaHuevo,
  SyncConflict,
  SyncOutboxItem,
  SyncTableName,
  UserProfile,
  VentaHuevo,
  VentaSemanal,
} from '../types/farm';
import {
  buildMigratedConcentradoData,
  CALIDADES_VENTA_HUEVO,
  DEFAULT_PRECIOS_HUEVO_COP,
  getHistorialRetentionCutoffISO,
  verifyBodegaMigrationParity,
} from '../utils/calculations';
import { todayISO } from '../utils/formatters';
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
  recogidasHuevo!: Table<RecogidaHuevo, string>;
  cierresRecogida!: Table<CierreRecogidaLote, string>;
  registrosAlimentoDia!: Table<RegistroAlimentoDia, string>;
  alertasProductivas!: Table<AlertaProductiva, string>;
  syncOutbox!: Table<SyncOutboxItem, string>;
  resumenesSemana!: Table<ResumenSemanaDoc, string>;
  farmMembers!: Table<FarmMember, string>;
  bitacoraBorrados!: Table<BitacoraBorrado, string>;
  historialCambios!: Table<HistorialCambio, string>;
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

    this.version(5).stores({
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
      recogidasHuevo: 'id, granjaId, loteId, fecha, [loteId+fecha], porVerificar, actualizadoEn, eliminadoEn',
      cierresRecogida: 'id, granjaId, loteId, fecha, [loteId+fecha], cerrado, actualizadoEn, eliminadoEn',
      registrosAlimentoDia: 'id, granjaId, loteId, fecha, [loteId+fecha], actualizadoEn, eliminadoEn',
      alertasProductivas: 'id, granjaId, loteId, fecha, tipo, nivel, estado, [loteId+fecha], actualizadoEn, eliminadoEn',
      conflictos: 'id, tabla, registroId, resueltoEn',
      dispositivosVinculados: 'id, granjaId, ultimaSincronizacionHlc',
      usuarios: 'id, nombre, rol',
      appMeta: 'key',
    });

    this.version(6).stores({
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
      recogidasHuevo: 'id, granjaId, loteId, fecha, [loteId+fecha], porVerificar, actualizadoEn, eliminadoEn',
      cierresRecogida: 'id, granjaId, loteId, fecha, [loteId+fecha], cerrado, actualizadoEn, eliminadoEn',
      registrosAlimentoDia: 'id, granjaId, loteId, fecha, [loteId+fecha], actualizadoEn, eliminadoEn',
      alertasProductivas: 'id, granjaId, loteId, fecha, tipo, nivel, estado, [loteId+fecha], actualizadoEn, eliminadoEn',
      syncOutbox: 'id, tableName, docId, queuedAt',
      resumenesSemana: 'id, granjaId, loteId, etapa, semana, actualizadoEn',
      farmMembers: 'id, granjaId, email, rol, activo',
      bitacoraBorrados: 'id, granjaId, creadoEn',
      conflictos: 'id, tabla, registroId, resueltoEn',
      dispositivosVinculados: 'id, granjaId, ultimaSincronizacionHlc',
      usuarios: 'id, nombre, rol',
      appMeta: 'key',
    });

    this.version(7).stores({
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
      recogidasHuevo: 'id, granjaId, loteId, fecha, [loteId+fecha], porVerificar, actualizadoEn, eliminadoEn',
      cierresRecogida: 'id, granjaId, loteId, fecha, [loteId+fecha], cerrado, actualizadoEn, eliminadoEn',
      registrosAlimentoDia: 'id, granjaId, loteId, fecha, [loteId+fecha], actualizadoEn, eliminadoEn',
      alertasProductivas: 'id, granjaId, loteId, fecha, tipo, nivel, estado, [loteId+fecha], actualizadoEn, eliminadoEn',
      syncOutbox: 'id, tableName, docId, queuedAt',
      resumenesSemana: 'id, granjaId, loteId, etapa, semana, actualizadoEn',
      farmMembers: 'id, granjaId, email, rol, activo',
      bitacoraBorrados: 'id, granjaId, creadoEn',
      conflictos: 'id, tabla, registroId, resueltoEn',
      dispositivosVinculados: 'id, granjaId, ultimaSincronizacionHlc',
      usuarios: 'id, nombre, rol',
      appMeta: 'key',
    });

    this.version(8).stores({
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
      recogidasHuevo: 'id, granjaId, loteId, fecha, [loteId+fecha], porVerificar, actualizadoEn, eliminadoEn',
      cierresRecogida: 'id, granjaId, loteId, fecha, [loteId+fecha], cerrado, actualizadoEn, eliminadoEn',
      registrosAlimentoDia: 'id, granjaId, loteId, fecha, [loteId+fecha], actualizadoEn, eliminadoEn',
      alertasProductivas: 'id, granjaId, loteId, fecha, tipo, nivel, estado, [loteId+fecha], actualizadoEn, eliminadoEn',
      syncOutbox: 'id, tableName, docId, queuedAt',
      resumenesSemana: 'id, granjaId, loteId, etapa, semana, actualizadoEn',
      farmMembers: 'id, granjaId, email, rol, activo',
      bitacoraBorrados: 'id, granjaId, creadoEn',
      historialCambios: 'id, granjaId, fecha, fechaHoraISO, autorUid, tipoDato, actualizadoEn, eliminadoEn',
      conflictos: 'id, tabla, registroId, resueltoEn',
      dispositivosVinculados: 'id, granjaId, ultimaSincronizacionHlc',
      usuarios: 'id, nombre, rol',
      appMeta: 'key',
    });
  }
}

export const db = new GranjaContableDB();

let dexieMemoryFallback = false;
let inMemorySettingsFallback: AppSettings | null = null;
const inMemoryMetaFallback = new Map<string, unknown>();

export function isDexieMemoryFallback(): boolean {
  return dexieMemoryFallback;
}

export function getInMemoryMeta(key: string): unknown {
  return inMemoryMetaFallback.get(key);
}

export function setInMemoryMeta(key: string, value: unknown): void {
  inMemoryMetaFallback.set(key, value);
}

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
    alertasConfig: { ...DEFAULT_ALERTAS_CONFIG },
    migradoConcentradoV1: false,
    migradoRecogidasAlimentoV1: false,
    categoriasGastoConfig: DEFAULT_CATEGORIAS_GASTO.map((c) => ({ ...c })),
    sugerenciasGastoOtro: [],
    facturarSinInternet: false,
    pinLockEnabled: false,
    pinLockCode: '1234',
    cachedAuthEmail: null,
    cachedAuthUid: null,
    cachedAuthRole: null,
    cachedAuthName: null,
    cloudHistoryLoaded: false,
    cleanupVersion: 1,
    lastCleanupAt: null,
  };
}

export async function loadSettings(): Promise<AppSettings> {
  const defaults = createDefaultSettings();
  if (dexieMemoryFallback && inMemorySettingsFallback) {
    return inMemorySettingsFallback;
  }
  try {
    const row = await db.appMeta.get('settings');
    if (row && row.value) {
      const partial = row.value as Partial<AppSettings>;
      const merged: AppSettings = {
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
        alertasConfig: {
          ...DEFAULT_ALERTAS_CONFIG,
          ...(partial.alertasConfig ?? {}),
        },
      };
      inMemorySettingsFallback = merged;
      return merged;
    }
    await db.appMeta.put({ key: 'settings', value: defaults });
    inMemorySettingsFallback = defaults;
    return defaults;
  } catch {
    dexieMemoryFallback = true;
    if (!inMemorySettingsFallback) {
      inMemorySettingsFallback = defaults;
    }
    return inMemorySettingsFallback;
  }
}

export async function saveSettings(settings: AppSettings): Promise<void> {
  inMemorySettingsFallback = settings;
  if (dexieMemoryFallback) return;
  try {
    await db.appMeta.put({ key: 'settings', value: settings });
  } catch {
    dexieMemoryFallback = true;
  }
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
    autor: 'Migración automática Ecohuevos',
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
      autor: 'Lista base Ecohuevos',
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

/**
 * Migra los datos diarios existentes sin perder nada:
 * 1) `registrosProduccion.huevosProducidos > 0` pasa a una `"Recogida 1 (migrada)"` en `recogidasHuevo`.
 * 2) Consumo de alimento y agua diario de `registrosLevante` y `registrosProduccion` pasa a `registrosAlimentoDia`.
 * Es idempotente y conserva los identificadores HLC originales para evitar falsos conflictos en sincronización.
 */
export async function migrateRegistrosDiariosSeparados(
  settings: AppSettings,
  forceCheck = false
): Promise<boolean> {
  if (!forceCheck) {
    const existingMeta = await db.appMeta.get('recogidas_alimento_migrated_v1');
    if (existingMeta?.value) return false;
  }

  const [levante, produccion, recogidasExistentes, alimentoExistente, cierresExistentes] =
    await Promise.all([
      db.registrosLevante.toArray(),
      db.registrosProduccion.toArray(),
      db.recogidasHuevo.toArray(),
      db.registrosAlimentoDia.toArray(),
      db.cierresRecogida.toArray(),
    ]);

  const recogidaDayKeys = new Set(
    recogidasExistentes.filter((r) => !r.eliminadoEn).map((r) => `${r.loteId}::${r.fecha}`)
  );
  const alimentoDayKeys = new Set(
    alimentoExistente.filter((a) => !a.eliminadoEn).map((a) => `${a.loteId}::${a.fecha}`)
  );
  const cierreDayKeys = new Set(
    cierresExistentes.filter((c) => !c.eliminadoEn).map((c) => `${c.loteId}::${c.fecha}`)
  );

  const hoy = todayISO();
  const recogidasToPut: RecogidaHuevo[] = [];
  const cierresToPut: CierreRecogidaLote[] = [];
  const alimentoToPut: RegistroAlimentoDia[] = [];

  for (const r of produccion) {
    if (r.eliminadoEn) continue;
    const key = `${r.loteId}::${r.fecha}`;

    if (r.huevosProducidos > 0 && !recogidaDayKeys.has(key)) {
      recogidasToPut.push({
        id: `mig-rec-${r.id}`,
        granjaId: r.granjaId || settings.granjaId,
        dispositivoId: r.dispositivoId || settings.dispositivoId,
        creadoEn: r.creadoEn,
        actualizadoEn: r.actualizadoEn,
        eliminadoEn: null,
        autor: r.autor || 'Migración',
        loteId: r.loteId,
        fecha: r.fecha,
        hora: '12:00',
        cantidad: Math.round(r.huevosProducidos),
        esMigrada: true,
        observaciones: 'Recogida 1 (migrada)',
      });
      recogidaDayKeys.add(key);

      if (r.fecha < hoy && !cierreDayKeys.has(key)) {
        cierresToPut.push({
          id: `mig-cie-${r.id}`,
          granjaId: r.granjaId || settings.granjaId,
          dispositivoId: r.dispositivoId || settings.dispositivoId,
          creadoEn: r.creadoEn,
          actualizadoEn: r.actualizadoEn,
          eliminadoEn: null,
          autor: r.autor || 'Migración',
          loteId: r.loteId,
          fecha: r.fecha,
          cerrado: true,
          cerradoHora: '17:00',
          cerradoPor: 'Migración',
          cerradoEn: r.creadoEn,
        });
        cierreDayKeys.add(key);
      }
    }

    if ((r.consumoCantidad > 0 || r.litrosAgua > 0) && !alimentoDayKeys.has(key)) {
      alimentoToPut.push({
        id: `mig-ali-p-${r.id}`,
        granjaId: r.granjaId || settings.granjaId,
        dispositivoId: r.dispositivoId || settings.dispositivoId,
        creadoEn: r.creadoEn,
        actualizadoEn: r.actualizadoEn,
        eliminadoEn: null,
        autor: r.autor || 'Migración',
        loteId: r.loteId,
        fecha: r.fecha,
        hora: '07:00',
        etapa: 'produccion',
        productoConcentradoId: r.productoConcentradoId,
        consumoModo: r.consumoModo,
        consumoCantidad: r.consumoCantidad,
        litrosAgua: r.litrosAgua,
        observaciones: r.observaciones || '',
      });
      alimentoDayKeys.add(key);
    }
  }

  for (const r of levante) {
    if (r.eliminadoEn) continue;
    const key = `${r.loteId}::${r.fecha}`;
    if ((r.consumoCantidad > 0 || r.litrosAgua > 0) && !alimentoDayKeys.has(key)) {
      alimentoToPut.push({
        id: `mig-ali-l-${r.id}`,
        granjaId: r.granjaId || settings.granjaId,
        dispositivoId: r.dispositivoId || settings.dispositivoId,
        creadoEn: r.creadoEn,
        actualizadoEn: r.actualizadoEn,
        eliminadoEn: null,
        autor: r.autor || 'Migración',
        loteId: r.loteId,
        fecha: r.fecha,
        hora: '07:00',
        etapa: 'levante',
        productoConcentradoId: r.productoConcentradoId,
        consumoModo: r.consumoModo,
        consumoCantidad: r.consumoCantidad,
        litrosAgua: r.litrosAgua,
        observaciones: r.observaciones || '',
      });
      alimentoDayKeys.add(key);
    }
  }

  await db.transaction(
    'rw',
    [db.recogidasHuevo, db.cierresRecogida, db.registrosAlimentoDia, db.appMeta],
    async () => {
      if (recogidasToPut.length > 0) await db.recogidasHuevo.bulkPut(recogidasToPut);
      if (cierresToPut.length > 0) await db.cierresRecogida.bulkPut(cierresToPut);
      if (alimentoToPut.length > 0) await db.registrosAlimentoDia.bulkPut(alimentoToPut);
      await db.appMeta.put({
        key: 'recogidas_alimento_migrated_v1',
        value: {
          migratedAt: new Date().toISOString(),
          granjaId: settings.granjaId,
          recogidasMigradas: recogidasToPut.length,
          alimentoMigrado: alimentoToPut.length,
        },
      });
    }
  );

  return recogidasToPut.length > 0 || alimentoToPut.length > 0;
}

const SYNC_TABLE_MAP: Record<SyncTableName, Table<unknown, string>> = {
  lotes: db.lotes as unknown as Table<unknown, string>,
  manejosSanitarios: db.manejosSanitarios as unknown as Table<unknown, string>,
  registrosLevante: db.registrosLevante as unknown as Table<unknown, string>,
  registrosProduccion: db.registrosProduccion as unknown as Table<unknown, string>,
  clasificacionesHuevo: db.clasificacionesHuevo as unknown as Table<unknown, string>,
  salidasHuevo: db.salidasHuevo as unknown as Table<unknown, string>,
  movimientosInventario: db.movimientosInventario as unknown as Table<unknown, string>,
  costosLevante: db.costosLevante as unknown as Table<unknown, string>,
  costosProduccion: db.costosProduccion as unknown as Table<unknown, string>,
  ventasSemanales: db.ventasSemanales as unknown as Table<unknown, string>,
  guiasGeneticas: db.guiasGeneticas as unknown as Table<unknown, string>,
  clientesHuevo: db.clientesHuevo as unknown as Table<unknown, string>,
  preciosCalidad: db.preciosCalidad as unknown as Table<unknown, string>,
  ventasHuevo: db.ventasHuevo as unknown as Table<unknown, string>,
  cobrosAbono: db.cobrosAbono as unknown as Table<unknown, string>,
  otrasSalidasHuevo: db.otrasSalidasHuevo as unknown as Table<unknown, string>,
  ajustesBodega: db.ajustesBodega as unknown as Table<unknown, string>,
  cierresDia: db.cierresDia as unknown as Table<unknown, string>,
  pedidosHuevo: db.pedidosHuevo as unknown as Table<unknown, string>,
  productosConcentrado: db.productosConcentrado as unknown as Table<unknown, string>,
  movimientosConcentrado: db.movimientosConcentrado as unknown as Table<unknown, string>,
  gastosGenerales: db.gastosGenerales as unknown as Table<unknown, string>,
  gastosRecurrentes: db.gastosRecurrentes as unknown as Table<unknown, string>,
  recogidasHuevo: db.recogidasHuevo as unknown as Table<unknown, string>,
  cierresRecogida: db.cierresRecogida as unknown as Table<unknown, string>,
  registrosAlimentoDia: db.registrosAlimentoDia as unknown as Table<unknown, string>,
  alertasProductivas: db.alertasProductivas as unknown as Table<unknown, string>,
  resumenesSemana: db.resumenesSemana as unknown as Table<unknown, string>,
  historialCambios: db.historialCambios as unknown as Table<unknown, string>,
};

export async function purgeExpiredHistorialLocal(
  granjaId?: string,
  hoy = todayISO()
): Promise<HistorialCambio[]> {
  try {
    const cutoff = getHistorialRetentionCutoffISO(hoy);
    const all = granjaId
      ? await db.historialCambios.where('granjaId').equals(granjaId).toArray()
      : await db.historialCambios.toArray();
    const expired = all.filter((entry) => !entry.fecha || entry.fecha < cutoff);
    if (expired.length === 0) return [];
    const ids = expired.map((e) => e.id);
    await db.transaction('rw', [db.historialCambios, db.syncOutbox], async () => {
      await db.historialCambios.bulkDelete(ids);
      await db.syncOutbox.bulkDelete(ids.map((id) => `historialCambios::${id}`));
    });
    return expired;
  } catch {
    return [];
  }
}

export async function clearLocalDeletionIds(
  idsByTable: Partial<Record<SyncTableName, string[]>>,
  granjaId: string
): Promise<void> {
  const entries = (Object.entries(idsByTable) as [SyncTableName, string[] | undefined][]).filter(
    ([, ids]) => Array.isArray(ids) && ids.length > 0
  );
  if (entries.length === 0) return;

  const tablesToTouch = [...entries.map(([name]) => SYNC_TABLE_MAP[name]), db.syncOutbox];
  await db.transaction('rw', tablesToTouch, async () => {
    for (const [tableName, ids] of entries) {
      if (!ids || ids.length === 0) continue;
      await SYNC_TABLE_MAP[tableName].bulkDelete(ids);
      const outboxIds = ids.map((docId) => `${tableName}::${docId}`);
      await db.syncOutbox.bulkDelete(outboxIds);
    }
    if (entries.some(([name]) => name === 'lotes')) {
      const lotIds = idsByTable.lotes ?? [];
      const resumenes = await db.resumenesSemana.where('granjaId').equals(granjaId).toArray();
      const resToDel = resumenes.filter((r) => lotIds.includes(r.loteId)).map((r) => r.id);
      if (resToDel.length > 0) {
        await db.resumenesSemana.bulkDelete(resToDel);
      }
    }
  });
}

export async function purgeLocalOperationalTables(
  granjaId?: string,
  options?: { preservePendingOutbox?: boolean }
): Promise<void> {
  const preservePendingOutbox = options?.preservePendingOutbox !== false;
  const operationalEntries: Array<[SyncTableName, Table<unknown, string>]> = [
    ['lotes', db.lotes as unknown as Table<unknown, string>],
    ['manejosSanitarios', db.manejosSanitarios as unknown as Table<unknown, string>],
    ['registrosLevante', db.registrosLevante as unknown as Table<unknown, string>],
    ['registrosProduccion', db.registrosProduccion as unknown as Table<unknown, string>],
    ['clasificacionesHuevo', db.clasificacionesHuevo as unknown as Table<unknown, string>],
    ['salidasHuevo', db.salidasHuevo as unknown as Table<unknown, string>],
    ['movimientosInventario', db.movimientosInventario as unknown as Table<unknown, string>],
    ['costosLevante', db.costosLevante as unknown as Table<unknown, string>],
    ['costosProduccion', db.costosProduccion as unknown as Table<unknown, string>],
    ['ventasSemanales', db.ventasSemanales as unknown as Table<unknown, string>],
    ['clientesHuevo', db.clientesHuevo as unknown as Table<unknown, string>],
    ['ventasHuevo', db.ventasHuevo as unknown as Table<unknown, string>],
    ['cobrosAbono', db.cobrosAbono as unknown as Table<unknown, string>],
    ['otrasSalidasHuevo', db.otrasSalidasHuevo as unknown as Table<unknown, string>],
    ['ajustesBodega', db.ajustesBodega as unknown as Table<unknown, string>],
    ['cierresDia', db.cierresDia as unknown as Table<unknown, string>],
    ['pedidosHuevo', db.pedidosHuevo as unknown as Table<unknown, string>],
    ['movimientosConcentrado', db.movimientosConcentrado as unknown as Table<unknown, string>],
    ['gastosGenerales', db.gastosGenerales as unknown as Table<unknown, string>],
    ['gastosRecurrentes', db.gastosRecurrentes as unknown as Table<unknown, string>],
    ['recogidasHuevo', db.recogidasHuevo as unknown as Table<unknown, string>],
    ['cierresRecogida', db.cierresRecogida as unknown as Table<unknown, string>],
    ['registrosAlimentoDia', db.registrosAlimentoDia as unknown as Table<unknown, string>],
    ['alertasProductivas', db.alertasProductivas as unknown as Table<unknown, string>],
    ['resumenesSemana', db.resumenesSemana as unknown as Table<unknown, string>],
  ];

  const tablesToClear: Table<unknown, string>[] = [
    ...operationalEntries.map(([, tbl]) => tbl),
    db.syncOutbox as unknown as Table<unknown, string>,
  ];

  await db.transaction('rw', tablesToClear, async () => {
    if (!preservePendingOutbox) {
      if (!granjaId) {
        await Promise.all(tablesToClear.map((t) => t.clear()));
        return;
      }
      for (const [, tbl] of operationalEntries) {
        await tbl.where('granjaId').equals(granjaId).delete();
      }
      await db.syncOutbox.where('granjaId').equals(granjaId).delete();
      return;
    }

    const outboxAll = await db.syncOutbox.toArray();
    const pendingByTable = new Map<string, Set<string>>();
    for (const item of outboxAll) {
      if (granjaId && item.granjaId && item.granjaId !== granjaId) continue;
      const set = pendingByTable.get(item.tableName) ?? new Set<string>();
      set.add(item.docId);
      pendingByTable.set(item.tableName, set);
    }

    for (const [tableName, tbl] of operationalEntries) {
      const pendingIds = pendingByTable.get(tableName);
      if (!pendingIds || pendingIds.size === 0) {
        if (!granjaId) {
          await tbl.clear();
        } else {
          await tbl.where('granjaId').equals(granjaId).delete();
        }
        continue;
      }
      const rows = (
        granjaId ? await tbl.where('granjaId').equals(granjaId).toArray() : await tbl.toArray()
      ) as Array<{ id: string }>;
      const toDelete = rows.filter((r) => !pendingIds.has(r.id)).map((r) => r.id);
      if (toDelete.length > 0) {
        await tbl.bulkDelete(toDelete);
      }
    }
    // NUNCA borrar db.syncOutbox cuando preservePendingOutbox está activo
  });
}

export async function resetAndDeleteLocalDatabase(): Promise<void> {
  inMemorySettingsFallback = null;
  inMemoryMetaFallback.clear();
  try {
    await purgeLocalOperationalTables(undefined, { preservePendingOutbox: false });
    await Promise.all([
      db.guiasGeneticas.clear(),
      db.preciosCalidad.clear(),
      db.productosConcentrado.clear(),
      db.farmMembers.clear(),
      db.bitacoraBorrados.clear(),
      db.historialCambios.clear(),
      db.conflictos.clear(),
      db.dispositivosVinculados.clear(),
      db.appMeta.clear(),
    ]);
  } catch {
    // Si falla el borrado por tabla, intentar borrar toda la base local
  }
  try {
    db.close();
    await db.delete();
  } catch {
    // Ignorar si algún navegador bloquea delete() con pestañas abiertas
  }
}


