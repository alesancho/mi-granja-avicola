import { describe, expect, it } from 'vitest';
import {
  inspectRawLocalRecordForIssues,
  normalizeDatePreservingOriginal,
  normalizeFormaPagoVenta,
  repairOutgoingPayloadForCloud,
  validatePayloadAgainstFirestoreRules,
} from './cloudRuleValidator';

const FARM_ID = 'VC8XQQQZ';
const UID = 'uid-admin-123';

function makeValidBase(id = '4918b1a0-87f5-4b77-898e-12422e624a37') {
  return {
    id,
    granjaId: FARM_ID,
    dispositivoId: 'tel-admin-1',
    creadoEn: '2025-10-12T10:00:00.000Z',
    actualizadoEn: '1760263200000-0001-tel-admin-1',
    eliminadoEn: null,
    autor: 'Alejandro (Administrador)',
    autorUid: UID,
    serverUpdatedAt: { _methodName: 'serverTimestamp' },
  };
}

describe('cloudRuleValidator — fechas y forma de pago', () => {
  it('conserva fechas originales en ISO completo, barras o DD/MM/YYYY', () => {
    expect(normalizeDatePreservingOriginal('2025-11-04T15:30:00.000Z')).toBe('2025-11-04');
    expect(normalizeDatePreservingOriginal('2025/11/04')).toBe('2025-11-04');
    expect(normalizeDatePreservingOriginal('04/11/2025')).toBe('2025-11-04');
    expect(normalizeDatePreservingOriginal('2025-02-28')).toBe('2025-02-28');
    expect(normalizeDatePreservingOriginal('', '2026-01-01')).toBe('2026-01-01');
  });

  it('normaliza formas de pago antiguas al catálogo de firestore.rules', () => {
    expect(normalizeFormaPagoVenta('Transferencia Bancaria')).toBe('transferencia');
    expect(normalizeFormaPagoVenta('Crédito')).toBe('credito');
    expect(normalizeFormaPagoVenta('Contado')).toBe('efectivo');
  });
});

describe('cloudRuleValidator — movimientos_huevo contra firestore.rules', () => {
  it('acepta un movimiento_huevo válido con todas las condiciones de creación', () => {
    const payload = {
      ...makeValidBase(),
      tipoMovimiento: 'clasificacion',
      loteId: 'lote-1',
      fecha: '2025-10-12',
      AA: 900,
      A: 300,
      observaciones: 'Clasificación normal',
    };
    const res = validatePayloadAgainstFirestoreRules({
      path: 'movimientos_huevo/4918b1a0-87f5-4b77-898e-12422e624a37',
      payload,
      farmId: FARM_ID,
      autorUid: UID,
      rol: 'Administrador',
    });
    expect(res.valid).toBe(true);
    expect(res.issues).toHaveLength(0);
  });

  it('detecta observaciones > 500, notas null, fecha no YYYY-MM-DD y campo fantasma', () => {
    const payload = {
      ...makeValidBase(),
      tipoMovimiento: 'otra_salida',
      fecha: '12/10/2025',
      notas: null,
      observaciones: 'x'.repeat(620),
      campoExtraProhibido: 123,
    };
    const res = validatePayloadAgainstFirestoreRules({
      path: 'movimientos_huevo/4918b1a0-87f5-4b77-898e-12422e624a37',
      payload,
      farmId: FARM_ID,
      autorUid: UID,
      rol: 'Administrador',
    });
    expect(res.valid).toBe(false);
    expect(res.issues.map((i) => i.field)).toEqual(
      expect.arrayContaining(['fecha', 'notas', 'observaciones', 'campoExtraProhibido'])
    );
  });

  it('detecta fallo isImmutableOnUpdate cuando creadoEn difiere del documento en la nube y lo repara conservando cantidades y fecha', () => {
    const payload = {
      ...makeValidBase(),
      creadoEn: '2026-12-16T01:00:00.000Z',
      tipoMovimiento: 'clasificacion',
      loteId: 'lote-1',
      fecha: '2025-09-14T11:20:00.000Z',
      AAA: 450,
      AA: 1200,
      observaciones: 'O'.repeat(550),
    };
    const cloudExisting = {
      ...makeValidBase(),
      creadoEn: '2025-09-14T11:20:00.000Z',
      granjaId: FARM_ID,
    };

    const pre = validatePayloadAgainstFirestoreRules({
      path: 'movimientos_huevo/4918b1a0-87f5-4b77-898e-12422e624a37',
      payload,
      farmId: FARM_ID,
      autorUid: UID,
      rol: 'Administrador',
      existingCloudDoc: cloudExisting,
    });
    expect(pre.valid).toBe(false);
    expect(pre.issues.some((i) => i.field === 'creadoEn')).toBe(true);

    const repaired = repairOutgoingPayloadForCloud({
      path: 'movimientos_huevo/4918b1a0-87f5-4b77-898e-12422e624a37',
      payload,
      farmId: FARM_ID,
      autorUid: UID,
      rol: 'Administrador',
      existingCloudDoc: cloudExisting,
    });
    expect(repaired.wasRepaired).toBe(true);
    expect(repaired.payload.migrado).toBe(true);
    expect(repaired.payload.creadoEn).toBe('2025-09-14T11:20:00.000Z');
    expect(repaired.payload.fecha).toBe('2025-09-14');
    expect(repaired.payload.AAA).toBe(450);
    expect(repaired.payload.AA).toBe(1200);
    expect((repaired.payload.observaciones as string).length).toBe(500);

    const post = validatePayloadAgainstFirestoreRules({
      path: 'movimientos_huevo/4918b1a0-87f5-4b77-898e-12422e624a37',
      payload: repaired.payload,
      farmId: FARM_ID,
      autorUid: UID,
      rol: 'Administrador',
      existingCloudDoc: cloudExisting,
    });
    expect(post.valid).toBe(true);
  });

  it('bloquea ajuste de bodega si el usuario es Operario', () => {
    const res = validatePayloadAgainstFirestoreRules({
      path: 'movimientos_huevo/aj-1',
      payload: {
        ...makeValidBase('aj-1'),
        tipoMovimiento: 'ajuste',
        fecha: '2025-10-12',
      },
      farmId: FARM_ID,
      autorUid: UID,
      rol: 'Operario',
    });
    expect(res.valid).toBe(false);
    expect(res.blockedByRole).toBe(true);
  });
});

describe('cloudRuleValidator — otras colecciones y restricciones RBAC', () => {
  it('marca lotes sin pesosHuevoConfig y los repara con DEFAULT_EGG_WEIGHTS', () => {
    const rawLote = {
      id: 'lote-1',
      granjaId: '',
      dispositivoId: '',
      creadoEn: '',
      actualizadoEn: 'hlc-1',
      eliminadoEn: null,
      autor: 'Admin',
      lineaGenetica: 'Isa Brown',
      numeroLote: 'Lote 1',
      fechaNacimiento: '2025-01-15',
      pollitasRecibidas: 2000,
    };
    const rawCheck = inspectRawLocalRecordForIssues({
      tableName: 'lotes',
      rawRecord: rawLote,
      farmId: FARM_ID,
    });
    expect(rawCheck.hasIssues).toBe(true);
    expect(rawCheck.issues.map((i) => i.field)).toEqual(
      expect.arrayContaining(['granjaId', 'dispositivoId', 'creadoEn', 'pesosHuevoConfig'])
    );

    const repaired = repairOutgoingPayloadForCloud({
      path: 'lotes/lote-1',
      payload: {
        ...makeValidBase('lote-1'),
        razonSocial: 'Ecohuevos',
        lineaGenetica: 'Isa Brown',
        numeroLote: 'Lote 1',
        fechaNacimiento: '2025-01-15',
        pollitasRecibidas: 2000,
        directorProduccion: '',
        granjaLevante: '',
        granjaProduccion: '',
        localizacion: '',
        altitud: '1.001-1.400',
        numeroGalpon: '1',
        tipoAlojamiento: '',
        programaLuz: '',
        equipoComederosBebederos: '',
        marcaAlimento: '',
        presentacionAlimento: 'bulto_40',
        semanaTrasladoProduccion: 18,
        servicioTecnico: '',
      },
      farmId: FARM_ID,
      autorUid: UID,
      rol: 'Administrador',
      rawIssues: rawCheck.issues,
    });
    expect(repaired.wasRepaired).toBe(true);
    expect(repaired.payload.migrado).toBe(true);
    expect(repaired.payload.pesosHuevoConfig).toBeTruthy();

    const check = validatePayloadAgainstFirestoreRules({
      path: 'lotes/lote-1',
      payload: repaired.payload,
      farmId: FARM_ID,
      autorUid: UID,
      rol: 'Administrador',
    });
    expect(check.valid).toBe(true);
  });

  it('detecta allow update: if false cuando un historial_cambios ya existe en la nube', () => {
    const payload = {
      ...makeValidBase('hist-1'),
      fecha: '2025-10-12',
      hora: '10:00',
      fechaHoraISO: '2025-10-12T10:00:00.000Z',
      autorNombre: 'Alejandro',
      autorRol: 'Administrador',
      accion: 'creo',
      tipoDato: 'bodega_huevo',
      registroTabla: 'clasificacionesHuevo',
      registroId: 'clas-1',
      resumenCorto: 'Clasificó',
      detalleCompleto: 'Clasificó huevos',
      contieneDinero: false,
    };
    const res = validatePayloadAgainstFirestoreRules({
      path: 'historial_cambios/hist-1',
      payload,
      farmId: FARM_ID,
      autorUid: UID,
      rol: 'Administrador',
      existingCloudDoc: payload,
    });
    expect(res.valid).toBe(false);
    expect(res.alreadyImmutableInCloud).toBe(true);
  });

  it('no agrega campo migrado cuando un Operario actualiza una recogida existente (affectedKeys)', () => {
    const existingRec = {
      ...makeValidBase('rec-1'),
      loteId: 'lote-1',
      fecha: '2025-10-12',
      hora: '09:00',
      cantidad: 150,
      observaciones: 'Ok',
    };
    const repaired = repairOutgoingPayloadForCloud({
      path: 'recogidas/rec-1',
      payload: {
        ...existingRec,
        observaciones: 'z'.repeat(450),
      },
      farmId: FARM_ID,
      autorUid: UID,
      rol: 'Operario',
      existingCloudDoc: existingRec,
    });
    expect(repaired.wasRepaired).toBe(true);
    expect(repaired.payload.migrado).toBeUndefined();
    expect((repaired.payload.observaciones as string).length).toBe(400);

    const check = validatePayloadAgainstFirestoreRules({
      path: 'recogidas/rec-1',
      payload: repaired.payload,
      farmId: FARM_ID,
      autorUid: UID,
      rol: 'Operario',
      existingCloudDoc: existingRec,
    });
    expect(check.valid).toBe(true);
  });
});
