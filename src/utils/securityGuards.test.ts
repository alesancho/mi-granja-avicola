import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  canUserEditDeleteRecogida,
  coalesceOutboxMutations,
  getNextFacturaNumber,
  validateFarmMemberChange,
} from './calculations';
import { validatePayloadAgainstFirestoreRules } from './cloudRuleValidator';
import { filterConflictsForRole, getVisibleNavTabs, isAdminRole } from './roleAccess';
import {
  DEFAULT_FACTURACION_CONFIG,
  FacturacionConfig,
  FarmMember,
  RecogidaHuevo,
  SyncOutboxItem,
  UserProfile,
  VentaHuevo,
} from '../types/farm';

const ROOT = path.resolve(__dirname, '../..');
const FARM_ID = 'VC8XQQQZ';
const ADMIN_UID = 'uid-admin-1';
const OPERARIO_UID = 'uid-op-1';

function makeBase(id: string, autorUid: string, autor: string) {
  return {
    id,
    granjaId: FARM_ID,
    dispositivoId: 'tel-test-1',
    creadoEn: '2026-04-10T08:00:00.000Z',
    actualizadoEn: '1775808000000-0001-tel-test-1',
    eliminadoEn: null,
    autor,
    autorUid,
    serverUpdatedAt: { _methodName: 'serverTimestamp' },
  };
}

describe('PROMPT 24 — Seguridad, último administrador, SW, legado y respaldos', () => {
  it('impide desactivar, eliminar o degradar al último Administrador activo y exige mensaje exacto', () => {
    const members: FarmMember[] = [
      {
        id: 'admin@granja.com',
        granjaId: FARM_ID,
        dispositivoId: 'd1',
        creadoEn: '2026-01-01T00:00:00.000Z',
        actualizadoEn: '1',
        eliminadoEn: null,
        autor: 'Admin',
        email: 'admin@granja.com',
        nombre: 'Admin Principal',
        rol: 'Administrador',
        uid: ADMIN_UID,
        activo: true,
      },
      {
        id: 'op@granja.com',
        granjaId: FARM_ID,
        dispositivoId: 'd2',
        creadoEn: '2026-01-02T00:00:00.000Z',
        actualizadoEn: '2',
        eliminadoEn: null,
        autor: 'Admin',
        email: 'op@granja.com',
        nombre: 'Operario Campo',
        rol: 'Operario',
        uid: OPERARIO_UID,
        activo: true,
      },
    ];

    expect(
      validateFarmMemberChange({
        members,
        targetEmail: 'admin@granja.com',
        nextRol: 'Administrador',
        nextActivo: false,
        currentUserEmail: 'admin@granja.com',
      })
    ).toEqual({
      ok: false,
      error: 'La granja debe tener al menos un administrador.',
    });

    expect(
      validateFarmMemberChange({
        members,
        targetEmail: 'admin@granja.com',
        nextRol: 'Operario',
        nextActivo: true,
        currentUserEmail: 'admin@granja.com',
      })
    ).toEqual({
      ok: false,
      error: 'La granja debe tener al menos un administrador.',
    });

    const twoAdmins: FarmMember[] = [
      ...members,
      {
        id: 'admin2@granja.com',
        granjaId: FARM_ID,
        dispositivoId: 'd3',
        creadoEn: '2026-01-03T00:00:00.000Z',
        actualizadoEn: '3',
        eliminadoEn: null,
        autor: 'Admin',
        email: 'admin2@granja.com',
        nombre: 'Segundo Admin',
        rol: 'Administrador',
        uid: 'uid-admin-2',
        activo: true,
      },
    ];

    expect(
      validateFarmMemberChange({
        members: twoAdmins,
        targetEmail: 'admin@granja.com',
        nextRol: 'Operario',
        nextActivo: true,
        currentUserEmail: 'admin2@granja.com',
      })
    ).toEqual({ ok: true });
  });

  it('verifica en firestore.rules la protección del último Administrador con getAfter/existsAfter', () => {
    const rules = fs.readFileSync(path.join(ROOT, 'firestore.rules'), 'utf8');
    expect(rules).toContain('primaryAdminEmail');
    expect(rules).toContain(
      'getAfter(/databases/$(database)/documents/farms/$(farmId)).data.primaryAdminEmail != memberId'
    );
    expect(rules).toContain('existsAfter(memberPath(farmId,');
    expect(rules).not.toMatch(/allow\s+write\s*:\s*if\s+true/);
  });

  it('confirma que el Service Worker solo cachea estáticos y excluye Firestore, tokens y Google Auth', () => {
    const viteCfg = fs.readFileSync(path.join(ROOT, 'vite.config.ts'), 'utf8');
    expect(viteCfg).toContain("globPatterns: ['**/*.{js,css,html,ico,png,svg,csv,woff,woff2}']");
    expect(viteCfg).toContain('firestore\\.googleapis\\.com');
    expect(viteCfg).toContain('identitytoolkit|securetoken|firebaseinstallations');
    expect(viteCfg).toContain("handler: 'NetworkOnly'");
  });

  it('confirma la eliminación total de canales viejos (.granja, WebRTC, QR) en módulos y UI', () => {
    const syncView = fs.readFileSync(path.join(ROOT, 'src/components/modules/SyncView.tsx'), 'utf8');
    const moreHub = fs.readFileSync(path.join(ROOT, 'src/components/modules/MoreHubView.tsx'), 'utf8');
    const appTsx = fs.readFileSync(path.join(ROOT, 'src/App.tsx'), 'utf8');

    expect(fs.existsSync(path.join(ROOT, 'src/components/ui/QrScannerModal.tsx'))).toBe(false);
    expect(syncView).not.toMatch(/WebRTC|QrScanner|\.granja\b|buildEncryptedSyncFile/i);
    expect(moreHub).not.toMatch(/\.granja\b|WebRTC/i);
    expect(appTsx).not.toMatch(/countUnsyncedChanges|handleJoinFarmCode|onSyncExported/);
  });

  it('restringe respaldo, exportación con dinero y recordatorio de 7 días al Administrador', () => {
    expect(isAdminRole('Administrador')).toBe(true);
    expect(isAdminRole('Operario')).toBe(false);
    expect(getVisibleNavTabs('Operario')).not.toContain('dinero');
    expect(getVisibleNavTabs('Administrador')).toContain('dinero');

    const dashboardSrc = fs.readFileSync(
      path.join(ROOT, 'src/components/modules/DashboardView.tsx'),
      'utf8'
    );
    const moreHubSrc = fs.readFileSync(
      path.join(ROOT, 'src/components/modules/MoreHubView.tsx'),
      'utf8'
    );
    const excelModalSrc = fs.readFileSync(
      path.join(ROOT, 'src/components/modules/ExcelExportModal.tsx'),
      'utf8'
    );
    const appSrc = fs.readFileSync(path.join(ROOT, 'src/App.tsx'), 'utf8');

    expect(dashboardSrc).toContain('isAdmin && backupDue');
    expect(dashboardSrc).toContain('Hace 7 días que no descargas un respaldo');
    expect(moreHubSrc).toContain("{isAdmin ? (\n          <>");
    expect(moreHubSrc).toContain('Hace 7 días que no descargas un respaldo');
    expect(moreHubSrc).toContain('Este archivo contiene dinero, guárdalo en un lugar privado');
    expect(excelModalSrc).toContain('Este archivo contiene dinero, guárdalo en un lugar privado');
    expect(appSrc).toContain('Este archivo contiene dinero, guárdalo en un lugar privado');
    expect(appSrc).toContain("if (!isAdminRole(activeUser.rol)) {\n      showToast('Solo el Administrador puede descargar respaldos.');");
  });

  it('protege registros sin subir antes de cerrar sesión o revocar acceso en App.tsx y firebaseSync.ts', () => {
    const appSrc = fs.readFileSync(path.join(ROOT, 'src/App.tsx'), 'utf8');
    const syncSrc = fs.readFileSync(path.join(ROOT, 'src/services/firebaseSync.ts'), 'utf8');

    expect(appSrc).toContain('registros sin subir. Si cierras sesión se perderán.');
    expect(appSrc).toContain('Intentar subir ahora');
    expect(appSrc).toContain('Cerrar de todos modos');
    expect(syncSrc).toContain('confirmFarmMemberAccessFromServer');
    expect(syncSrc).toContain("status: 'unverified'");
    expect(appSrc).toContain('executeConfirmedAccessRevocationCleanup');
  });
});

describe('PROMPT 24 — Verificación completa de 6 flujos (Administrador y Operario)', () => {
  it('1. Crear, editar y eliminar recogida de huevo (Admin y Operario)', () => {
    const operarioProfile: UserProfile = {
      id: 'op-1',
      nombre: 'Operario',
      rol: 'Operario',
      pin: '1234',
    };
    const recDexie: RecogidaHuevo = {
      id: 'rec-op-1',
      granjaId: FARM_ID,
      dispositivoId: 'tel-test-1',
      creadoEn: '2026-04-10T08:00:00.000Z',
      actualizadoEn: '1775808000000-0001-tel-test-1',
      eliminadoEn: null,
      autor: 'Operario (Operario)',
      loteId: 'lote-1',
      fecha: '2026-04-10',
      hora: '08:15',
      cantidad: 305,
      porVerificar: false,
      supera100Individual: false,
      verificadoConfirmado: false,
      observaciones: 'Recogida mañana',
    };

    const recCloud = {
      ...makeBase('rec-op-1', OPERARIO_UID, 'Operario (Operario)'),
      loteId: 'lote-1',
      fecha: '2026-04-10',
      hora: '08:15',
      cantidad: 305,
      clasificacion: { AAAA: 0, AAA: 0, AA: 0, A: 0, B: 0, roto: 0 },
      porVerificar: false,
      supera100Individual: false,
      verificadoConfirmado: false,
      observaciones: 'Recogida mañana',
    };

    expect(
      validatePayloadAgainstFirestoreRules({
        path: 'recogidas/rec-op-1',
        payload: recCloud,
        farmId: FARM_ID,
        autorUid: OPERARIO_UID,
        rol: 'Operario',
      }).valid
    ).toBe(true);

    // Operario puede editar/eliminar su propia recogida del día
    expect(canUserEditDeleteRecogida(recDexie, operarioProfile, '2026-04-10')).toBe(true);

    const recOpEditedAndDeleted = {
      ...recCloud,
      cantidad: 310,
      eliminadoEn: '2026-04-10T09:00:00.000Z',
      actualizadoEn: '1775811600000-0002-tel-test-1',
    };
    expect(
      validatePayloadAgainstFirestoreRules({
        path: 'recogidas/rec-op-1',
        payload: recOpEditedAndDeleted,
        farmId: FARM_ID,
        autorUid: OPERARIO_UID,
        rol: 'Operario',
        existingCloudDoc: recCloud,
      }).valid
    ).toBe(true);

    // Admin puede editar/eliminar recogidas de cualquiera
    expect(
      validatePayloadAgainstFirestoreRules({
        path: 'recogidas/rec-op-1',
        payload: { ...recOpEditedAndDeleted, autor: 'Admin (Administrador)', autorUid: ADMIN_UID },
        farmId: FARM_ID,
        autorUid: ADMIN_UID,
        rol: 'Administrador',
        existingCloudDoc: recCloud,
      }).valid
    ).toBe(true);
  });

  it('2. Registro de alimento y movimientos de concentrado (Admin y Operario)', () => {
    const alimentoOp = {
      ...makeBase('lote-1_2026-04-10', OPERARIO_UID, 'Operario (Operario)'),
      loteId: 'lote-1',
      fecha: '2026-04-10',
      hora: '07:30',
      etapa: 'produccion',
      productoConcentradoId: 'prod-1',
      consumoModo: 'bultos',
      consumoCantidad: 4,
      litrosAgua: 200,
      observaciones: 'Ración normal',
    };
    expect(
      validatePayloadAgainstFirestoreRules({
        path: 'alimento_dia/lote-1_2026-04-10',
        payload: alimentoOp,
        farmId: FARM_ID,
        autorUid: OPERARIO_UID,
        rol: 'Operario',
      }).valid
    ).toBe(true);

    // Operario registra entrada de concentrado sin precio (precioPendiente = true)
    const entradaOp = {
      ...makeBase('movc-op-1', OPERARIO_UID, 'Operario (Operario)'),
      tipoRegistro: 'movimiento',
      productoId: 'prod-1',
      fecha: '2026-04-10',
      tipo: 'entrada',
      cantidadBultos: 20,
      cantidadKg: 800,
      proveedor: 'Italcol',
      numeroFactura: 'REM-101',
      precioPendiente: true,
      notas: 'Llegó camión concentrado',
    };
    expect(
      validatePayloadAgainstFirestoreRules({
        path: 'movimientos_concentrado/movc-op-1',
        payload: entradaOp,
        farmId: FARM_ID,
        autorUid: OPERARIO_UID,
        rol: 'Operario',
      }).valid
    ).toBe(true);

    // Operario NO puede registrar entrada sin precioPendiente=true ni valores de dinero en gastos
    const entradaNoPendienteOp = {
      ...entradaOp,
      id: 'movc-op-2',
      precioPendiente: false,
    };
    expect(
      validatePayloadAgainstFirestoreRules({
        path: 'movimientos_concentrado/movc-op-2',
        payload: entradaNoPendienteOp,
        farmId: FARM_ID,
        autorUid: OPERARIO_UID,
        rol: 'Operario',
      }).blockedByRole
    ).toBe(true);

    // Admin sí puede registrar entrada y su valor monetario en gastos
    expect(
      validatePayloadAgainstFirestoreRules({
        path: 'movimientos_concentrado/movc-admin-1',
        payload: {
          ...entradaNoPendienteOp,
          id: 'movc-admin-1',
          autor: 'Admin (Administrador)',
          autorUid: ADMIN_UID,
        },
        farmId: FARM_ID,
        autorUid: ADMIN_UID,
        rol: 'Administrador',
      }).valid
    ).toBe(true);
  });

  it('3. Clasificación de huevos (Admin y Operario)', () => {
    const movClasif = {
      ...makeBase('clasif-1', OPERARIO_UID, 'Operario (Operario)'),
      tipoMovimiento: 'clasificacion',
      loteId: 'lote-1',
      fecha: '2026-04-10',
      AAAA: 30,
      AAA: 60,
      AA: 120,
      A: 90,
      B: 5,
      roto: 2,
      observaciones: 'Clasificación tarde',
    };
    expect(
      validatePayloadAgainstFirestoreRules({
        path: 'movimientos_huevo/clasif-1',
        payload: movClasif,
        farmId: FARM_ID,
        autorUid: OPERARIO_UID,
        rol: 'Operario',
      }).valid
    ).toBe(true);

    expect(
      validatePayloadAgainstFirestoreRules({
        path: 'movimientos_huevo/clasif-2',
        payload: { ...movClasif, id: 'clasif-2', autor: 'Admin (Administrador)', autorUid: ADMIN_UID },
        farmId: FARM_ID,
        autorUid: ADMIN_UID,
        rol: 'Administrador',
      }).valid
    ).toBe(true);
  });

  it('4. Venta, abono y número de factura consecutivo (Admin completo / Operario sin dinero)', () => {
    const factConfig: FacturacionConfig = {
      ...DEFAULT_FACTURACION_CONFIG,
      prefijo: 'FV-',
      numeroInicial: 1,
      seriesPorDispositivo: {},
    };
    const existingVentas: VentaHuevo[] = [
      {
        id: 'v-1',
        granjaId: FARM_ID,
        dispositivoId: 'tel-admin-1',
        creadoEn: '2026-04-09T08:00:00.000Z',
        actualizadoEn: '1',
        eliminadoEn: null,
        autor: 'Admin',
        numeroFactura: 'FV-0001',
        serieDispositivo: '',
        fecha: '2026-04-09',
        horaCreacion: '08:00',
        clienteId: 'cli-1',
        clienteNombre: 'Tienda Central',
        items: [],
        totalHuevos: 300,
        subtotalVentaCOP: 200000,
        descuentoCOP: 0,
        totalCobrarCOP: 200000,
        formaPago: 'efectivo',
        valorPagadoInicialCOP: 200000,
        valorPendiente: false,
        estado: 'pagada_cerrada',
        notas: '',
      },
    ];
    expect(getNextFacturaNumber(existingVentas, factConfig, '')).toEqual({
      numeroFactura: 'FV-02',
      secuencia: 2,
      serieDispositivo: '',
    });

    // Admin crea venta + venta_valor + abono
    const ventaAdmin = {
      ...makeBase('v-2', ADMIN_UID, 'Admin (Administrador)'),
      numeroFactura: 'FV-0002',
      serieDispositivo: '',
      numeroPendiente: false,
      fecha: '2026-04-10',
      horaCreacion: '10:00',
      clienteId: 'cli-1',
      clienteNombre: 'Tienda Central',
      items: [
        {
          calidad: 'AA',
          unidad: 'panal',
          cantidadUnidades: 10,
          huevosEquivalentes: 300,
        },
      ],
      totalHuevos: 300,
      valorPendiente: false,
      estado: 'pendiente',
      notas: '',
    };
    expect(
      validatePayloadAgainstFirestoreRules({
        path: 'ventas/v-2',
        payload: ventaAdmin,
        farmId: FARM_ID,
        autorUid: ADMIN_UID,
        rol: 'Administrador',
      }).valid
    ).toBe(true);

    expect(
      validatePayloadAgainstFirestoreRules({
        path: 'ventas_valores/v-2',
        payload: {
          ...makeBase('v-2', ADMIN_UID, 'Admin (Administrador)'),
          itemsPrecios: [{ calidad: 'AA', precioUnitarioCOP: 21000, subtotalCOP: 210000 }],
          subtotalVentaCOP: 210000,
          descuentoCOP: 0,
          totalCobrarCOP: 210000,
          valorPagadoInicialCOP: 50000,
          formaPago: 'credito',
          estado: 'pendiente',
        },
        farmId: FARM_ID,
        autorUid: ADMIN_UID,
        rol: 'Administrador',
      }).valid
    ).toBe(true);

    expect(
      validatePayloadAgainstFirestoreRules({
        path: 'abonos/ab-1',
        payload: {
          ...makeBase('ab-1', ADMIN_UID, 'Admin (Administrador)'),
          numeroRecibo: 'RC-0001',
          serieDispositivo: '',
          numeroPendiente: false,
          ventaId: 'v-2',
          clienteId: 'cli-1',
          fecha: '2026-04-10',
          montoCOP: 50000,
          formaPago: 'efectivo',
          notas: 'Abono inicial',
        },
        farmId: FARM_ID,
        autorUid: ADMIN_UID,
        rol: 'Administrador',
      }).valid
    ).toBe(true);

    // Operario puede crear salida/venta con valorPendiente: true pero NO leer/escribir abonos/valores
    expect(
      validatePayloadAgainstFirestoreRules({
        path: 'ventas/v-op-1',
        payload: {
          ...ventaAdmin,
          id: 'v-op-1',
          autor: 'Operario (Operario)',
          autorUid: OPERARIO_UID,
          valorPendiente: true,
        },
        farmId: FARM_ID,
        autorUid: OPERARIO_UID,
        rol: 'Operario',
      }).valid
    ).toBe(true);

    expect(
      validatePayloadAgainstFirestoreRules({
        path: 'abonos/ab-op-1',
        payload: {
          ...makeBase('ab-op-1', OPERARIO_UID, 'Operario (Operario)'),
          ventaId: 'v-2',
          clienteId: 'cli-1',
          fecha: '2026-04-10',
          montoCOP: 50000,
          formaPago: 'efectivo',
          notas: '',
        },
        farmId: FARM_ID,
        autorUid: OPERARIO_UID,
        rol: 'Operario',
      }).blockedByRole
    ).toBe(true);
  });

  it('5. Historial de cambios y cierre del día (Admin y Operario)', () => {
    const histOp = {
      ...makeBase('hist-1', OPERARIO_UID, 'Operario (Operario)'),
      fecha: '2026-04-10',
      hora: '14:00',
      fechaHoraISO: '2026-04-10T14:00:00.000Z',
      autorNombre: 'Operario',
      autorRol: 'Operario',
      accion: 'edito',
      tipoDato: 'recogida',
      registroId: 'rec-op-1',
      resumenCorto: 'Editó recogida #1',
      detalleCompleto: 'Cantidad ajustada de 300 a 305 huevos.',
      contieneDinero: false,
    };
    expect(
      validatePayloadAgainstFirestoreRules({
        path: 'historial_cambios/hist-1',
        payload: histOp,
        farmId: FARM_ID,
        autorUid: OPERARIO_UID,
        rol: 'Operario',
      }).valid
    ).toBe(true);

    // Operario puede cerrar recogida del lote, NO cierre de bodega del día
    expect(
      validatePayloadAgainstFirestoreRules({
        path: 'cierres_dia/2026-04-10__lote-1',
        payload: {
          ...makeBase('2026-04-10__lote-1', OPERARIO_UID, 'Operario (Operario)'),
          tipoCierre: 'recogida_lote',
          fecha: '2026-04-10',
          loteId: 'lote-1',
          cerrado: true,
        },
        farmId: FARM_ID,
        autorUid: OPERARIO_UID,
        rol: 'Operario',
      }).valid
    ).toBe(true);

    expect(
      validatePayloadAgainstFirestoreRules({
        path: 'cierres_dia/2026-04-10',
        payload: {
          ...makeBase('2026-04-10', OPERARIO_UID, 'Operario (Operario)'),
          tipoCierre: 'bodega',
          fecha: '2026-04-10',
          confirmado: true,
        },
        farmId: FARM_ID,
        autorUid: OPERARIO_UID,
        rol: 'Operario',
      }).blockedByRole
    ).toBe(true);

    // Admin sí puede realizar cierre de bodega del día
    expect(
      validatePayloadAgainstFirestoreRules({
        path: 'cierres_dia/2026-04-10',
        payload: {
          ...makeBase('2026-04-10', ADMIN_UID, 'Admin (Administrador)'),
          tipoCierre: 'bodega',
          fecha: '2026-04-10',
          confirmado: true,
        },
        farmId: FARM_ID,
        autorUid: ADMIN_UID,
        rol: 'Administrador',
      }).valid
    ).toBe(true);

    const filteredOps = filterConflictsForRole(
      [
        {
          id: 'c1',
          tabla: 'ventasHuevo',
          registroId: 'v-1',
          campo: 'precio',
          valorLocal: '100',
          valorRemoto: '200',
          resueltoEn: null,
        },
        {
          id: 'c2',
          tabla: 'recogidasHuevo',
          registroId: 'rec-1',
          campo: 'panales',
          valorLocal: '5',
          valorRemoto: '6',
          resueltoEn: null,
        },
      ],
      'Operario'
    );
    expect(filteredOps.map((c) => c.id)).toEqual(['c2']);
  });

  it('6. Entrar sin internet, registrar en cola offline y consolidar subida al reconectar', () => {
    const outbox: SyncOutboxItem[] = [
      {
        id: 'recogidasHuevo::rec-offline-1',
        tableName: 'recogidasHuevo',
        docId: 'rec-offline-1',
        granjaId: FARM_ID,
        action: 'upsert',
        queuedAt: '2026-04-10T10:00:00.000Z',
        attempts: 0,
        lastError: null,
      },
      {
        id: 'recogidasHuevo::rec-offline-1',
        tableName: 'recogidasHuevo',
        docId: 'rec-offline-1',
        granjaId: FARM_ID,
        action: 'upsert',
        queuedAt: '2026-04-10T10:02:00.000Z',
        attempts: 1,
        lastError: 'unavailable',
      },
      {
        id: 'movimientosConcentrado::mov-offline-1',
        tableName: 'movimientosConcentrado',
        docId: 'mov-offline-1',
        granjaId: FARM_ID,
        action: 'upsert',
        queuedAt: '2026-04-10T10:03:00.000Z',
        attempts: 0,
        lastError: null,
      },
    ];
    const coalesced = coalesceOutboxMutations(outbox);
    expect(coalesced).toHaveLength(2);
    expect(coalesced.map((c) => c.docId)).toEqual(['rec-offline-1', 'mov-offline-1']);
  });
});
