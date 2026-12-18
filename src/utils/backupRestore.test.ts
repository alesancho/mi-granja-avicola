import { describe, expect, it } from 'vitest';
import {
  buildFailedRecordsDownloadPayload,
  buildRecogidaClassificationPatchPayload,
  compareBackupWithCloudSnapshot,
  compareBodegaBalanceAgainstExpected,
  computeMaxConsecutivesFromBackupAndCloud,
  parseJsonBackupPayload,
  reconcileBackupCarteraVsCurrent,
} from './backupRestore';
import { computeBodegaEstado } from './calculations';
import { selectConfirmedCloudIdsToPrune } from '../services/firebaseSync';
import {
  buildExcelWorkbook,
  parseFullExcelBackupFromWorkbook,
} from '../services/excelService';
import {
  ClienteHuevo,
  CobroAbono,
  DEFAULT_ALERTAS_CONFIG,
  DEFAULT_CATEGORIAS_GASTO,
  DEFAULT_COSTOS_PARAMETROS,
  DEFAULT_EGG_WEIGHTS,
  DEFAULT_INVENTARIO_CONFIG,
  Lote,
  PrecioCalidadHuevo,
  RecogidaHuevo,
  VentaHuevo,
} from '../types/farm';

const FARM_ID = 'VC8XQQQZ';

function makeLote(id = 'lote-1', numeroLote = 'Lote 1'): Lote {
  return {
    id,
    granjaId: FARM_ID,
    dispositivoId: 'tel-1',
    creadoEn: '2026-01-01T10:00:00.000Z',
    actualizadoEn: '1000-0001-tel-1',
    eliminadoEn: null,
    autor: 'Admin',
    razonSocial: 'Ecohuevos',
    lineaGenetica: 'Isa Brown',
    numeroLote,
    fechaNacimiento: '2025-10-01',
    pollitasRecibidas: 1000,
    avesEncasetadasManual: 1000,
    directorProduccion: 'Alejandro',
    granjaLevante: 'Granja A',
    granjaProduccion: 'Granja A',
    localizacion: 'Quindío',
    altitud: '1.001-1.400',
    numeroGalpon: '1',
    tipoAlojamiento: 'Piso',
    programaLuz: '16h',
    equipoComederosBebederos: 'Automático',
    marcaAlimento: 'Solla',
    presentacionAlimento: 'bulto_40',
    semanaTrasladoProduccion: 18,
    servicioTecnico: 'Equipo',
    pesosHuevoConfig: { ...DEFAULT_EGG_WEIGHTS },
  };
}

describe('backupRestore utilities (PROMPT 29)', () => {
  it('parseJsonBackupPayload valida formato, deduplica IDs y rechaza basura', () => {
    expect(() => parseJsonBackupPayload('{mal json')).toThrow();
    expect(() => parseJsonBackupPayload('{"foo": 123}')).toThrow();

    const raw = JSON.stringify({
      exportedAt: '2026-04-01T12:00:00.000Z',
      settings: { granjaId: FARM_ID },
      lotes: [makeLote('lote-1', 'Lote A'), makeLote('lote-1', 'Lote A Actualizado')],
      recogidasHuevo: [
        {
          id: 'rec-1',
          granjaId: FARM_ID,
          dispositivoId: 'tel-1',
          creadoEn: '2026-04-01T08:00:00.000Z',
          actualizadoEn: '200-01-tel',
          eliminadoEn: null,
          autor: 'Op',
          loteId: 'lote-1',
          fecha: '2026-04-01',
          hora: '08:00',
          cantidad: 420,
          clasificacion: null,
        },
      ],
    });

    const parsed = parseJsonBackupPayload(raw, 'copia.json');
    expect(parsed.sourceFarmId).toBe(FARM_ID);
    expect(parsed.collections.lotes).toHaveLength(1);
    expect(parsed.collections.lotes?.[0].numeroLote).toBe('Lote A Actualizado');
    expect(parsed.totalRecords).toBe(2);
  });

  it('compareBackupWithCloudSnapshot marca faltantes por defecto, omite iguales y deja conflictos para elegir (la nube manda)', () => {
    const parsed = parseJsonBackupPayload(
      JSON.stringify({
        lotes: [makeLote('lote-1', 'Lote 1')],
        recogidasHuevo: [
          {
            id: 'rec-igual',
            granjaId: 'OTRA-GRANJA',
            dispositivoId: 'tel-viejo',
            creadoEn: '2026-04-01T08:00:00.000Z',
            actualizadoEn: 'old-hlc',
            eliminadoEn: null,
            autor: 'Otro',
            loteId: 'lote-1',
            fecha: '2026-04-01',
            hora: '08:00',
            cantidad: 300,
          },
          {
            id: 'rec-distinto',
            granjaId: FARM_ID,
            loteId: 'lote-1',
            fecha: '2026-04-02',
            hora: '09:00',
            cantidad: 510,
          },
          {
            id: 'rec-falta',
            granjaId: FARM_ID,
            loteId: 'lote-1',
            fecha: '2026-04-03',
            hora: '10:00',
            cantidad: 450,
          },
        ],
      })
    );

    const cmp = compareBackupWithCloudSnapshot({
      parsedBackup: parsed,
      cloudCollections: {
        lotes: [makeLote('lote-1', 'Lote 1') as unknown as Record<string, unknown> & { id: string }],
        recogidasHuevo: [
          {
            id: 'rec-igual',
            granjaId: FARM_ID,
            dispositivoId: 'cloud',
            creadoEn: '2026-04-01T08:00:00.000Z',
            actualizadoEn: 'new-cloud-hlc',
            eliminadoEn: null,
            autor: 'Nube',
            migrado: true,
            loteId: 'lote-1',
            fecha: '2026-04-01',
            hora: '08:00',
            cantidad: 300,
          },
          {
            id: 'rec-distinto',
            granjaId: FARM_ID,
            loteId: 'lote-1',
            fecha: '2026-04-02',
            hora: '09:00',
            cantidad: 540,
          },
        ],
      },
    });

    expect(cmp.totals).toEqual({
      totalInBackup: 4,
      equalCount: 2,
      differentCount: 1,
      missingCount: 1,
      classificationRestorableCount: 0,
    });

    const igual = cmp.items.find((i) => i.id === 'rec-igual')!;
    const distinto = cmp.items.find((i) => i.id === 'rec-distinto')!;
    const falta = cmp.items.find((i) => i.id === 'rec-falta')!;

    expect(igual.status).toBe('equal_in_cloud');
    expect(igual.selectedToImport).toBe(false);

    expect(distinto.status).toBe('different_in_cloud');
    expect(distinto.conflictChoice).toBe('keep_cloud');
    expect(distinto.selectedToImport).toBe(false);
    expect(distinto.fieldDiffs.some((d) => d.field === 'cantidad')).toBe(true);

    expect(falta.status).toBe('missing_in_cloud');
    expect(falta.selectedToImport).toBe(true);
  });

  it('selectConfirmedCloudIdsToPrune nunca borra registros pendientes en syncOutbox ni unconfirmed locales', () => {
    const baseMeta = {
      granjaId: FARM_ID,
      dispositivoId: 'tel-1',
      creadoEn: '2026-04-01T10:00:00.000Z',
      actualizadoEn: '100-01-tel-1',
      eliminadoEn: null,
      autor: 'Admin',
    };

    const localRows = [
      { ...baseMeta, id: 'confirmed-deleted-in-cloud' },
      { ...baseMeta, id: 'still-in-cloud' },
      { ...baseMeta, id: 'pending-in-outbox', pendienteSubida: true },
      { ...baseMeta, id: 'marked-pendiente-only', pendienteSubida: true },
      { ...baseMeta, id: 'never-confirmed-offline-local' },
    ];

    const toPrune = selectConfirmedCloudIdsToPrune({
      tableName: 'recogidasHuevo',
      farmId: FARM_ID,
      localRows,
      serverIds: new Set(['still-in-cloud']),
      pendingOutboxIds: new Set(['pending-in-outbox']),
      confirmedCloudKeys: new Set([
        'recogidasHuevo::confirmed-deleted-in-cloud',
        'recogidasHuevo::still-in-cloud',
        'recogidasHuevo::pending-in-outbox', // incluso si estuvo antes, syncOutbox lo protege
      ]),
      confirmedTrackerInitialized: true,
    });

    expect(toPrune).toEqual(['confirmed-deleted-in-cloud']);
  });

  it('computeMaxConsecutivesFromBackupAndCloud toma el máximo + 1 sin retroceder la nube', () => {
    const res = computeMaxConsecutivesFromBackupAndCloud({
      backupVentas: [
        { numeroFactura: 'F-0045' },
        { numeroFactura: 'A-0120' },
        { numeroFactura: 'PENDIENTE DE ASIGNAR' },
      ],
      cloudVentas: [{ numeroFactura: 'F-0098' }],
      backupAbonos: [{ numeroRecibo: 'R-0033' }],
      cloudAbonos: [{ numeroRecibo: 'R-0010' }],
      currentCloudFacturaNext: 100,
      currentCloudReciboNext: 40, // ya está por encima de 33 + 1
    });

    expect(res.maxFacturaSeen).toBe(120);
    expect(res.maxReciboSeen).toBe(33);
    expect(res.recommendedNextFactura).toBe(121);
    expect(res.recommendedNextRecibo).toBe(40);
  });

  it('reconcileBackupCarteraVsCurrent verifica cuadre exacto y detecta diferencias de cartera por cliente', () => {
    const cli: ClienteHuevo = {
      id: 'cli-1',
      granjaId: FARM_ID,
      dispositivoId: 'tel',
      creadoEn: '2026-01-01T00:00:00Z',
      actualizadoEn: '1',
      eliminadoEn: null,
      autor: 'Admin',
      nombre: 'Tienda La Esquina',
      telefono: '3001234567',
      notas: '',
    };

    const venta: VentaHuevo = {
      id: 'v-1',
      granjaId: FARM_ID,
      dispositivoId: 'tel',
      creadoEn: '2026-04-01T00:00:00Z',
      actualizadoEn: '1',
      eliminadoEn: null,
      autor: 'Admin',
      fecha: '2026-04-01',
      clienteId: 'cli-1',
      clienteNombre: 'Tienda La Esquina',
      numeroFactura: 'F-10',
      serieDispositivo: '',
      numeroPendiente: false,
      items: [
        {
          calidad: 'AA',
          cantidad: 10,
          unidad: 'bandejas_30',
          cantidadHuevos: 300,
          precioPorUnidadCOP: 15000,
          subtotalCOP: 150000,
        },
      ],
      totalHuevos: 300,
      subtotalVentaCOP: 150000,
      descuentoCOP: 0,
      totalCobrarCOP: 150000,
      formaPago: 'credito',
      valorPagadoInicialCOP: 50000,
      fechaLimitePago: '2026-04-15',
      fechaCancelacion: null,
      estado: 'pendiente',
      valorPendiente: false,
      notas: '',
      asignacionesLote: [],
    };

    const abono: CobroAbono = {
      id: 'ab-1',
      granjaId: FARM_ID,
      dispositivoId: 'tel',
      creadoEn: '2026-04-05T00:00:00Z',
      actualizadoEn: '2',
      eliminadoEn: null,
      autor: 'Admin',
      fecha: '2026-04-05',
      ventaId: 'v-1',
      clienteId: 'cli-1',
      montoCOP: 30000,
      formaPago: 'efectivo',
      numeroRecibo: 'R-5',
      serieDispositivo: '',
      numeroPendiente: false,
      notas: '',
    };

    const matchReport = reconcileBackupCarteraVsCurrent({
      backupVentas: [venta],
      backupAbonos: [abono],
      backupClientes: [cli],
      currentVentas: [venta],
      currentAbonos: [abono],
      currentClientes: [cli],
      fechaReferencia: '2026-04-10',
    });

    expect(matchReport.hasSalesInBackup).toBe(true);
    expect(matchReport.backupTotalAdeudadoCOP).toBe(70000);
    expect(matchReport.currentTotalAdeudadoCOP).toBe(70000);
    expect(matchReport.allClientsMatch).toBe(true);

    const mismatchReport = reconcileBackupCarteraVsCurrent({
      backupVentas: [venta],
      backupAbonos: [abono],
      backupClientes: [cli],
      currentVentas: [venta],
      currentAbonos: [], // faltó el abono en actual
      currentClientes: [cli],
      fechaReferencia: '2026-04-10',
    });

    expect(mismatchReport.allClientsMatch).toBe(false);
    expect(mismatchReport.clients[0].diffCOP).toBe(30000);
  });

  it('buildFailedRecordsDownloadPayload empaqueta los registros fallidos con su motivo exacto', () => {
    const out = buildFailedRecordsDownloadPayload({
      farmId: FARM_ID,
      fileName: 'copia-abril.json',
      failures: [
        {
          tableName: 'movimientosConcentrado',
          docId: 'mc-1',
          path: 'movimientos_concentrado/mc-1',
          reason: 'permission-denied',
          record: { id: 'mc-1', cantidadBultos: 5 },
        },
      ],
    });
    expect(out.downloadFileName).toMatch(/^ecohuevos-registros-fallidos-\d{4}-\d{2}-\d{2}\.json$/);
    const parsed = JSON.parse(out.jsonText);
    expect(parsed.totalFallidos).toBe(1);
    expect(parsed.fallidos[0].motivoError).toBe('permission-denied');
    expect(parsed.fallidos[0].registroOriginal.id).toBe('mc-1');
  });

  it('buildExcelWorkbook + parseFullExcelBackupFromWorkbook reconstruye lotes, recogidas, clasificaciones, ventas, abonos y gastos sin duplicar IDs de la nube', () => {
    const lote = makeLote('lote-excel', 'Lote Excel');
    const cli: ClienteHuevo = {
      id: 'cli-excel',
      granjaId: FARM_ID,
      dispositivoId: 'tel',
      creadoEn: '2026-01-01T00:00:00Z',
      actualizadoEn: '1',
      eliminadoEn: null,
      autor: 'Admin',
      nombre: 'Panadería Central',
      telefono: '3110001111',
      notas: '',
    };
    const recogida: RecogidaHuevo = {
      id: 'rec-excel-1',
      granjaId: FARM_ID,
      dispositivoId: 'tel',
      creadoEn: '2026-04-01T09:00:00Z',
      actualizadoEn: '10',
      eliminadoEn: null,
      autor: 'Op',
      loteId: 'lote-excel',
      fecha: '2026-04-01',
      hora: '09:00',
      cantidad: 600,
      clasificacion: null,
    };
    const precio: PrecioCalidadHuevo = {
      id: 'pre-1',
      granjaId: FARM_ID,
      dispositivoId: 'tel',
      creadoEn: '2026-01-01T00:00:00Z',
      actualizadoEn: '1',
      eliminadoEn: null,
      autor: 'Admin',
      calidad: 'AA',
      precioPorHuevoCOP: 500,
      precioBandejaCOP: 15000,
      fechaVigencia: '2026-01-01',
      notas: '',
    };
    const venta: VentaHuevo = {
      id: 'venta-excel-1',
      granjaId: FARM_ID,
      dispositivoId: 'tel',
      creadoEn: '2026-04-02T10:00:00Z',
      actualizadoEn: '20',
      eliminadoEn: null,
      autor: 'Admin',
      fecha: '2026-04-02',
      clienteId: 'cli-excel',
      clienteNombre: 'Panadería Central',
      numeroFactura: 'F-077',
      serieDispositivo: '',
      numeroPendiente: false,
      items: [
        {
          calidad: 'AA',
          cantidad: 4,
          unidad: 'bandejas_30',
          cantidadHuevos: 120,
          precioPorUnidadCOP: 15000,
          subtotalCOP: 60000,
        },
      ],
      totalHuevos: 120,
      subtotalVentaCOP: 60000,
      descuentoCOP: 0,
      totalCobrarCOP: 60000,
      formaPago: 'credito',
      valorPagadoInicialCOP: 20000,
      fechaLimitePago: '2026-04-12',
      fechaCancelacion: null,
      estado: 'pendiente',
      valorPendiente: false,
      notas: 'Entrega mañana',
      asignacionesLote: [],
    };
    const abono: CobroAbono = {
      id: 'abono-excel-1',
      granjaId: FARM_ID,
      dispositivoId: 'tel',
      creadoEn: '2026-04-04T10:00:00Z',
      actualizadoEn: '25',
      eliminadoEn: null,
      autor: 'Admin',
      fecha: '2026-04-04',
      ventaId: 'venta-excel-1',
      clienteId: 'cli-excel',
      montoCOP: 15000,
      formaPago: 'transferencia',
      numeroRecibo: 'R-019',
      serieDispositivo: '',
      numeroPendiente: false,
      notas: 'Nequi',
    };

    const wb = buildExcelWorkbook(
      {
        lotes: [lote],
        manejosSanitarios: [],
        registrosLevante: [],
        registrosProduccion: [
          {
            id: 'prod-1',
            granjaId: FARM_ID,
            dispositivoId: 'tel',
            creadoEn: '2026-04-01T18:00:00Z',
            actualizadoEn: '12',
            eliminadoEn: null,
            autor: 'Admin',
            loteId: 'lote-excel',
            fecha: '2026-04-01',
            mortalidad: 1,
            seleccion: 0,
            avesVendidasTrasladadas: 0,
            litrosAgua: 180,
            documentoEntradaAlimento: '',
            valorPorBulto: 0,
            bultosEntran: 0,
            consumoModo: 'bultos',
            consumoCantidad: 2.5,
            bultosTrasladados: 0,
            huevosProducidos: 600,
            descarteCantidad: 0,
            descartePrecioPromedio: 0,
            descarteComprador: '',
            observaciones: '',
          },
        ],
        clasificacionesHuevo: [
          {
            id: 'clas-1',
            granjaId: FARM_ID,
            dispositivoId: 'tel',
            creadoEn: '2026-04-01T18:00:00Z',
            actualizadoEn: '12',
            eliminadoEn: null,
            autor: 'Admin',
            loteId: 'lote-excel',
            fecha: '2026-04-01',
            AAAA: 0,
            AAA: 120,
            AA: 360,
            A: 90,
            B: 20,
            C: 10,
            Congolo: 0,
            revolturaGrande: 0,
            revolturaMediana: 0,
            revolturaPequena: 0,
            problemaColor: 0,
            problemaCascara: 0,
            vencido: 0,
            roto: 0,
            observaciones: '',
          },
        ],
        salidasHuevo: [],
        movimientosInventario: [],
        costosLevante: [],
        costosProduccion: [],
        ventasSemanales: [],
        guiasGeneticas: [],
        inventarioConfig: DEFAULT_INVENTARIO_CONFIG,
        costosParametros: DEFAULT_COSTOS_PARAMETROS,
        clientesHuevo: [cli],
        preciosCalidad: [precio],
        ventasHuevo: [venta],
        cobrosAbono: [abono],
        otrasSalidasHuevo: [],
        ajustesBodega: [],
        cierresDia: [],
        pedidosHuevo: [],
        productosConcentrado: [],
        movimientosConcentrado: [],
        gastosGenerales: [],
        categoriasGastoConfig: DEFAULT_CATEGORIAS_GASTO,
        recogidasHuevo: [recogida],
        cierresRecogida: [],
        registrosAlimentoDia: [],
        alertasProductivas: [],
        alertasConfig: DEFAULT_ALERTAS_CONFIG,
      },
      { scope: 'todo' }
    );

    // Simular que la venta F-077 ya existía en la nube con su ID original: no debe duplicarla
    const parsed = parseFullExcelBackupFromWorkbook(wb, 'respaldo.xlsx', {
      farmId: FARM_ID,
      dispositivoId: 'tel',
      autor: 'Admin',
      cloudCollections: {
        lotes: [lote as unknown as Record<string, unknown> & { id: string }],
        clientesHuevo: [cli as unknown as Record<string, unknown> & { id: string }],
        ventasHuevo: [venta as unknown as Record<string, unknown> & { id: string }],
      },
    });

    expect(parsed.collections.lotes).toHaveLength(1);
    expect(parsed.collections.lotes?.[0].id).toBe('lote-excel');
    expect(parsed.collections.recogidasHuevo).toHaveLength(1);
    expect(parsed.collections.clasificacionesHuevo?.[0].AA).toBe(360);
    expect(parsed.collections.ventasHuevo).toHaveLength(1);
    expect(parsed.collections.ventasHuevo?.[0].id).toBe('venta-excel-1');
    expect(parsed.collections.ventasHuevo?.[0].numeroFactura).toBe('F-077');
    expect(parsed.collections.cobrosAbono).toHaveLength(1);
    expect(parsed.collections.cobrosAbono?.[0].montoCOP).toBe(15000);
    expect(parsed.collections.preciosCalidad?.some((p) => p.calidad === 'AA' && p.precioBandejaCOP === 15000)).toBe(true);
  });
});

describe('recogida classification restore & Bodega audit (PROMPT 29b)', () => {
  it('detecta recogidas cuya única diferencia es la clasificación, normaliza banderas/ceros y auto-selecciona patch-only', () => {
    const parsed = parseJsonBackupPayload(
      JSON.stringify({
        lotes: [makeLote('lote-1', 'Lote 1')],
        recogidasHuevo: [
          {
            id: 'rec-restore-clasif',
            granjaId: FARM_ID,
            dispositivoId: 'tel-backup',
            creadoEn: '2025-12-05T08:00:00.000Z',
            actualizadoEn: '100-01-tel',
            eliminadoEn: null,
            autor: 'Operario Backup',
            loteId: 'lote-1',
            fecha: '2025-12-05',
            hora: '08:30',
            cantidad: 120,
            clasificacion: { AA: 70, A: 30, roto: 0 }, // 20 quedan Sin clasificar
          },
          {
            id: 'rec-ambas-sin-clasif',
            granjaId: FARM_ID,
            loteId: 'lote-1',
            fecha: '2025-12-06',
            hora: '09:00',
            cantidad: 90,
            clasificacion: { AA: 0, A: 0 }, // equivalente a null ("Sin clasificar")
          },
          {
            id: 'rec-difiere-cantidad',
            granjaId: FARM_ID,
            loteId: 'lote-1',
            fecha: '2025-12-07',
            hora: '10:00',
            cantidad: 100,
            clasificacion: { AA: 100 },
          },
        ],
      })
    );

    const cmp = compareBackupWithCloudSnapshot({
      parsedBackup: parsed,
      cloudCollections: {
        lotes: [makeLote('lote-1', 'Lote 1') as unknown as Record<string, unknown> & { id: string }],
        recogidasHuevo: [
          {
            id: 'rec-restore-clasif',
            granjaId: FARM_ID,
            dispositivoId: 'tel-cloud',
            creadoEn: '2025-12-05T08:05:00.000Z',
            actualizadoEn: '200-01-cloud',
            eliminadoEn: null,
            autor: 'Admin Nube',
            loteId: 'lote-1',
            fecha: '2025-12-05',
            hora: '08:30',
            cantidad: 120,
            clasificacion: null,
            esMigrada: false,
            porVerificar: false,
            supera100Individual: false,
            verificadoConfirmado: false,
            observaciones: '',
          },
          {
            id: 'rec-ambas-sin-clasif',
            granjaId: FARM_ID,
            loteId: 'lote-1',
            fecha: '2025-12-06',
            hora: '09:00',
            cantidad: 90,
            clasificacion: null,
            esMigrada: false,
            porVerificar: false,
          },
          {
            id: 'rec-difiere-cantidad',
            granjaId: FARM_ID,
            loteId: 'lote-1',
            fecha: '2025-12-07',
            hora: '10:00',
            cantidad: 110, // difiere cantidad en nube
            clasificacion: null,
          },
        ],
      },
    });

    expect(cmp.totals.classificationRestorableCount).toBe(1);

    const restoreItem = cmp.items.find((i) => i.id === 'rec-restore-clasif')!;
    expect(restoreItem.status).toBe('different_in_cloud');
    expect(restoreItem.isClassificationOnlyDiff).toBe(true);
    expect(restoreItem.classificationPatchOnly).toBe(true);
    expect(restoreItem.conflictChoice).toBe('use_backup');
    expect(restoreItem.selectedToImport).toBe(true);
    expect(restoreItem.fieldDiffs).toHaveLength(1);
    expect(restoreItem.fieldDiffs[0].field).toBe('clasificacion');
    expect(restoreItem.fieldDiffs[0].cloudValue).toContain('Sin clasificar (120 h.)');
    expect(restoreItem.fieldDiffs[0].backupValue).toContain('AA: 70, A: 30');
    expect(restoreItem.fieldDiffs[0].backupValue).toContain('Sin clasificar: 20');

    const equalSinClasif = cmp.items.find((i) => i.id === 'rec-ambas-sin-clasif')!;
    expect(equalSinClasif.status).toBe('equal_in_cloud');

    const diffCantidad = cmp.items.find((i) => i.id === 'rec-difiere-cantidad')!;
    expect(diffCantidad.status).toBe('different_in_cloud');
    expect(diffCantidad.isClassificationOnlyDiff).toBe(false);
    expect(diffCantidad.conflictChoice).toBe('keep_cloud');
    expect(diffCantidad.selectedToImport).toBe(false);
  });

  it('buildRecogidaClassificationPatchPayload conserva cantidad, hora, autor, creadoEn y granjaId de la nube y marca migrado', () => {
    const cloudRec = {
      id: 'rec-dec-10',
      granjaId: FARM_ID,
      dispositivoId: 'tel-nube',
      creadoEn: '2025-12-10T11:00:00.000Z',
      actualizadoEn: '100-nube',
      eliminadoEn: null,
      autor: 'Operario Nube',
      loteId: 'lote-1',
      fecha: '2025-12-10',
      hora: '11:15',
      cantidad: 250,
      clasificacion: null,
      observaciones: 'Nota nube',
    };
    const backupRec = {
      id: 'rec-dec-10',
      granjaId: 'OTRA-GRANJA',
      dispositivoId: 'tel-backup',
      creadoEn: '2025-12-10T07:00:00.000Z',
      actualizadoEn: '050-backup',
      eliminadoEn: null,
      autor: 'Operario Backup',
      loteId: 'lote-1',
      fecha: '2025-12-10',
      hora: '07:00',
      cantidad: 240,
      clasificacion: { AAAA: 10, AA: 200, B: 0 },
    };

    const res = buildRecogidaClassificationPatchPayload({
      cloudRec,
      backupRec,
      farmId: FARM_ID,
      autorUid: 'uid-admin',
      nextHlcValue: '999-hlc',
      nowIso: '2026-12-17T00:00:00.000Z',
    });

    expect(res.wirePatchFields).toEqual({
      clasificacion: { AAAA: 10, AA: 200 },
      migrado: true,
      migradoEn: '2026-12-17T00:00:00.000Z',
      actualizadoEn: '999-hlc',
      autorUid: 'uid-admin',
    });

    expect(res.mergedLocalRec.cantidad).toBe(250);
    expect(res.mergedLocalRec.hora).toBe('11:15');
    expect(res.mergedLocalRec.autor).toBe('Operario Nube');
    expect(res.mergedLocalRec.creadoEn).toBe('2025-12-10T11:00:00.000Z');
    expect(res.mergedLocalRec.granjaId).toBe(FARM_ID);
    expect(res.mergedLocalRec.observaciones).toBe('Nota nube');
    expect(res.mergedLocalRec.migrado).toBe(true);
    expect(res.mergedLocalRec.pendienteSubida).toBe(true);
  });

  it('compareBodegaBalanceAgainstExpected valida el saldo esperado exacto (1.578 huevos) y explica diferencias por calidad', () => {
    const lote = makeLote('lote-1', 'Lote 1');
    const recMatch: RecogidaHuevo = {
      id: 'rec-match',
      granjaId: FARM_ID,
      dispositivoId: 'tel',
      creadoEn: '2025-12-15T10:00:00.000Z',
      actualizadoEn: '1',
      eliminadoEn: null,
      autor: 'Admin',
      loteId: 'lote-1',
      fecha: '2025-12-15',
      hora: '10:00',
      cantidad: 1578,
      clasificacion: {
        AAAA: 41,
        AAA: 22,
        AA: 480,
        A: 897,
        B: 72,
        roto: 66,
      },
    };

    const bodegaMatch = computeBodegaEstado(
      [lote],
      [],
      [],
      [],
      [],
      [],
      '2025-12-16',
      7,
      [],
      [recMatch]
    );
    const reportMatch = compareBodegaBalanceAgainstExpected(bodegaMatch);
    expect(reportMatch.totalActualHuevos).toBe(1578);
    expect(reportMatch.allMatchExpected).toBe(true);
    expect(reportMatch.summaryReasons).toHaveLength(0);

    // Ahora simular que falta clasificar 60 huevos de AA
    const recMismatch: RecogidaHuevo = {
      ...recMatch,
      clasificacion: {
        AAAA: 41,
        AAA: 22,
        AA: 420,
        A: 897,
        B: 72,
        roto: 66,
      },
    };
    const bodegaMismatch = computeBodegaEstado(
      [lote],
      [],
      [],
      [],
      [],
      [],
      '2025-12-16',
      7,
      [],
      [recMismatch]
    );
    const reportMismatch = compareBodegaBalanceAgainstExpected(bodegaMismatch);
    expect(reportMismatch.allMatchExpected).toBe(false);
    const aaRow = reportMismatch.rows.find((r) => r.calidad === 'AA')!;
    const sinClasifRow = reportMismatch.rows.find((r) => r.calidad === 'Sin clasificar')!;
    expect(aaRow.diferenciaHuevos).toBe(-60);
    expect(aaRow.explanation).toContain('-60 huevos');
    expect(sinClasifRow.diferenciaHuevos).toBe(60);
    expect(sinClasifRow.explanation).toContain('recogidas sin clasificación');
  });
});
