import { describe, expect, it } from 'vitest';
import {
  INCOMPATIBLE_BROWSER_MESSAGE,
  canRoleQueueOutboxTable,
  checkBrowserCompatibility,
  formatDiagnosticReport,
  summarizeUserAgent,
} from './browserCompat';

describe('browserCompat — Compatibilidad de navegador, permisos de operario y diagnóstico', () => {
  it('devuelve compatible=true cuando IndexedDB, Service Worker y APIs modernas están disponibles', () => {
    const res = checkBrowserCompatibility({
      hasIndexedDB: true,
      hasServiceWorker: true,
      hasPromise: true,
      hasFetch: true,
      hasTextEncoder: true,
      hasCryptoRandom: true,
      hasModernObjectArray: true,
      indexedDbFailed: false,
    });
    expect(res.compatible).toBe(true);
    expect(res.message).toBeNull();
    expect(res.reasons).toHaveLength(0);
  });

  it('muestra el aviso exacto si falta IndexedDB, Service Worker o falla IDB', () => {
    const missingIdb = checkBrowserCompatibility({
      hasIndexedDB: false,
      hasServiceWorker: true,
      hasPromise: true,
      hasFetch: true,
      hasTextEncoder: true,
      hasCryptoRandom: true,
      hasModernObjectArray: true,
    });
    expect(missingIdb.compatible).toBe(false);
    expect(missingIdb.message).toBe(INCOMPATIBLE_BROWSER_MESSAGE);

    const missingSw = checkBrowserCompatibility({
      hasIndexedDB: true,
      hasServiceWorker: false,
      hasPromise: true,
      hasFetch: true,
      hasTextEncoder: true,
      hasCryptoRandom: true,
      hasModernObjectArray: true,
    });
    expect(missingSw.compatible).toBe(false);
    expect(missingSw.message).toBe(
      'Este navegador es muy antiguo. Actualiza Chrome desde Play Store o abre la app en Firefox/Edge.'
    );

    const failedIdb = checkBrowserCompatibility({
      hasIndexedDB: true,
      hasServiceWorker: true,
      hasPromise: true,
      hasFetch: true,
      hasTextEncoder: true,
      hasCryptoRandom: true,
      hasModernObjectArray: true,
      indexedDbFailed: true,
    });
    expect(failedIdb.compatible).toBe(false);
    expect(failedIdb.message).toBe(INCOMPATIBLE_BROWSER_MESSAGE);
  });

  it('resume correctamente el user agent de Android Chrome, WebView, Firefox y Desktop', () => {
    expect(
      summarizeUserAgent(
        'Mozilla/5.0 (Linux; Android 8.1.0; Moto G) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/109.0.0.0 Mobile Safari/537.36'
      )
    ).toBe('Chrome 109 · Android 8.1.0');

    expect(
      summarizeUserAgent(
        'Mozilla/5.0 (Linux; Android 9; SM-J400M; wv) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/96.0.4664.45 Mobile Safari/537.36'
      )
    ).toBe('Chrome 96 (WebView) · Android 9');

    expect(
      summarizeUserAgent(
        'Mozilla/5.0 (Android 12; Mobile; rv:125.0) Gecko/125.0 Firefox/125.0'
      )
    ).toBe('Firefox 125 · Android 12');
  });

  it('impide que un Operario encole tablas administrativas o de lotes hacia la nube', () => {
    // Tablas prohibidas para no-dueños (nunca suben datos vacíos ni pisan la nube)
    expect(canRoleQueueOutboxTable('Operario', 'lotes')).toBe(false);
    expect(canRoleQueueOutboxTable('Operario', 'config')).toBe(false);
    expect(canRoleQueueOutboxTable('Operario', 'members')).toBe(false);
    expect(canRoleQueueOutboxTable('Operario', 'preciosCalidad')).toBe(false);
    expect(canRoleQueueOutboxTable('Operario', 'cobrosAbono')).toBe(false);
    expect(canRoleQueueOutboxTable('Operario', 'gastosGenerales')).toBe(false);
    expect(canRoleQueueOutboxTable('Operario', 'cierresDia')).toBe(false);

    // Tablas operativas permitidas para Operario
    expect(canRoleQueueOutboxTable('Operario', 'recogidasHuevo')).toBe(true);
    expect(canRoleQueueOutboxTable('Operario', 'registrosAlimentoDia')).toBe(true);
    expect(canRoleQueueOutboxTable('Operario', 'ventasHuevo')).toBe(true);
    expect(canRoleQueueOutboxTable('Operario', 'historialCambios')).toBe(true);

    // Administrador conserva acceso total a todas las tablas
    expect(canRoleQueueOutboxTable('Administrador', 'lotes')).toBe(true);
    expect(canRoleQueueOutboxTable('Administrador', 'config')).toBe(true);
    expect(canRoleQueueOutboxTable('Administrador', 'preciosCalidad')).toBe(true);
  });

  it('formatea el reporte diagnóstico legible para WhatsApp', () => {
    const text = formatDiagnosticReport({
      email: 'operario@granja.com',
      rol: 'Operario',
      granjaNombre: 'Granja El Sol',
      farmId: 'GR-1234',
      isConnected: true,
      lastSyncedLabel: '02/12/2026 10:30',
      pendingCount: 0,
      localLotesCount: 3,
      cloudLotesLabel: '3',
      lastErrorText: 'Ningún error técnico registrado',
      browserSummary: 'Chrome 120 · Android 11',
      memoryModeLabel: 'Memoria local persistente (IndexedDB)',
      compatWarning: null,
    });

    expect(text).toContain('operario@granja.com');
    expect(text).toContain('Operario');
    expect(text).toContain('GR-1234');
    expect(text).toContain('Lotes en este teléfono: 3');
    expect(text).toContain('Lotes en la nube: 3');
    expect(text).toContain('Chrome 120 · Android 11');
  });
});
