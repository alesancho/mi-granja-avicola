import { RolUsuario, SyncTableName } from '../types/farm';

export const INCOMPATIBLE_BROWSER_MESSAGE =
  'Este navegador es muy antiguo. Actualiza Chrome desde Play Store o abre la app en Firefox/Edge.';

export interface BrowserCompatibilityResult {
  compatible: boolean;
  reasons: string[];
  message: string | null;
  hasIndexedDB: boolean;
  hasServiceWorker: boolean;
  hasModernApis: boolean;
  indexedDbFailed: boolean;
}

export interface BrowserCompatProbeInput {
  hasIndexedDB?: boolean;
  hasServiceWorker?: boolean;
  hasPromise?: boolean;
  hasFetch?: boolean;
  hasTextEncoder?: boolean;
  hasCryptoRandom?: boolean;
  hasModernObjectArray?: boolean;
  indexedDbFailed?: boolean;
}

export function checkBrowserCompatibility(
  override?: BrowserCompatProbeInput
): BrowserCompatibilityResult {
  const hasIndexedDB =
    override?.hasIndexedDB ??
    (typeof indexedDB !== 'undefined' && indexedDB !== null);
  const hasServiceWorker =
    override?.hasServiceWorker ??
    (typeof navigator !== 'undefined' && 'serviceWorker' in navigator);
  const hasPromise = override?.hasPromise ?? typeof Promise !== 'undefined';
  const hasFetch = override?.hasFetch ?? typeof fetch === 'function';
  const hasTextEncoder = override?.hasTextEncoder ?? typeof TextEncoder !== 'undefined';
  const hasCryptoRandom =
    override?.hasCryptoRandom ??
    (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function');
  const hasModernObjectArray =
    override?.hasModernObjectArray ??
    (typeof Object.fromEntries === 'function' &&
      typeof Array.prototype.flat === 'function');
  const indexedDbFailed = override?.indexedDbFailed ?? false;

  const hasModernApis =
    hasPromise && hasFetch && hasTextEncoder && hasCryptoRandom && hasModernObjectArray;

  const reasons: string[] = [];
  if (!hasIndexedDB || indexedDbFailed) {
    reasons.push('IndexedDB no disponible o bloqueado');
  }
  if (!hasServiceWorker) {
    reasons.push('Service Worker no soportado');
  }
  if (!hasModernApis) {
    reasons.push('Funciones modernas del navegador no disponibles');
  }

  const compatible = reasons.length === 0;
  return {
    compatible,
    reasons,
    message: compatible ? null : INCOMPATIBLE_BROWSER_MESSAGE,
    hasIndexedDB,
    hasServiceWorker,
    hasModernApis,
    indexedDbFailed,
  };
}

export async function probeIndexedDBSupport(timeoutMs = 2500): Promise<boolean> {
  if (typeof indexedDB === 'undefined' || !indexedDB) return false;
  return new Promise<boolean>((resolve) => {
    let settled = false;
    const finish = (ok: boolean) => {
      if (settled) return;
      settled = true;
      resolve(ok);
    };

    const timer = setTimeout(() => finish(false), timeoutMs);
    try {
      const req = indexedDB.open('ecohuevos_compat_probe', 1);
      req.onupgradeneeded = () => {
        // Solo verificar que IndexedDB abre correctamente
      };
      req.onsuccess = () => {
        clearTimeout(timer);
        try {
          req.result.close();
          indexedDB.deleteDatabase('ecohuevos_compat_probe');
        } catch {
          // Ignorar errores al limpiar la sonda
        }
        finish(true);
      };
      req.onerror = () => {
        clearTimeout(timer);
        finish(false);
      };
      req.onblocked = () => {
        clearTimeout(timer);
        finish(true);
      };
    } catch {
      clearTimeout(timer);
      finish(false);
    }
  });
}

export function summarizeUserAgent(rawUa?: string): string {
  const ua =
    rawUa ??
    (typeof navigator !== 'undefined' && navigator.userAgent ? navigator.userAgent : '');
  if (!ua.trim()) return 'Navegador desconocido';

  let os = 'Sistema desconocido';
  const androidMatch = ua.match(/Android\s+([\d.]+)/i);
  const iosMatch = ua.match(/(?:iPhone|iPad|iPod).*?OS\s+([\d_]+)/i);
  if (androidMatch) {
    os = `Android ${androidMatch[1]}`;
  } else if (iosMatch) {
    os = `iOS ${iosMatch[1].replace(/_/g, '.')}`;
  } else if (/Windows NT 10\.0/i.test(ua)) {
    os = 'Windows 10/11';
  } else if (/Windows/i.test(ua)) {
    os = 'Windows';
  } else if (/Mac OS X/i.test(ua)) {
    os = 'macOS';
  } else if (/Linux/i.test(ua)) {
    os = 'Linux';
  }

  let browser = 'Navegador web';
  const edgeMatch = ua.match(/Edg(?:A|iOS)?\/([\d.]+)/i);
  const samsungMatch = ua.match(/SamsungBrowser\/([\d.]+)/i);
  const operaMatch = ua.match(/(?:OPR|Opera)\/([\d.]+)/i);
  const firefoxMatch = ua.match(/(?:Firefox|FxiOS)\/([\d.]+)/i);
  const chromeMatch = ua.match(/(?:Chrome|CriOS)\/([\d.]+)/i);
  const safariMatch = ua.match(/Version\/([\d.]+).*Safari/i);

  if (edgeMatch) {
    browser = `Edge ${edgeMatch[1].split('.')[0]}`;
  } else if (samsungMatch) {
    browser = `Samsung Internet ${samsungMatch[1].split('.')[0]}`;
  } else if (operaMatch) {
    browser = `Opera ${operaMatch[1].split('.')[0]}`;
  } else if (firefoxMatch) {
    browser = `Firefox ${firefoxMatch[1].split('.')[0]}`;
  } else if (chromeMatch) {
    browser = `Chrome ${chromeMatch[1].split('.')[0]}`;
  } else if (safariMatch) {
    browser = `Safari ${safariMatch[1].split('.')[0]}`;
  }

  if (/; wv\)/i.test(ua)) {
    browser = `${browser} (WebView)`;
  }

  return `${browser} · ${os}`;
}

const OPERARIO_ALLOWED_OUTBOX_TABLES: ReadonlySet<SyncTableName | 'config' | 'members'> = new Set([
  'recogidasHuevo',
  'registrosAlimentoDia',
  'registrosLevante',
  'registrosProduccion',
  'manejosSanitarios',
  'movimientosInventario',
  'clasificacionesHuevo',
  'otrasSalidasHuevo',
  'movimientosConcentrado',
  'cierresRecogida',
  'ventasHuevo',
  'clientesHuevo',
  'alertasProductivas',
  'resumenesSemana',
  'historialCambios',
]);

export function canRoleQueueOutboxTable(
  rol: RolUsuario,
  tableName: SyncTableName | 'config' | 'members'
): boolean {
  if (rol === 'Administrador') return true;
  return OPERARIO_ALLOWED_OUTBOX_TABLES.has(tableName);
}

export interface DiagnosticReportInput {
  email: string | null;
  rol: RolUsuario;
  granjaNombre: string;
  farmId: string;
  isConnected: boolean;
  lastSyncedLabel: string;
  pendingCount: number;
  localLotesCount: number;
  cloudLotesLabel: string;
  lastErrorText: string;
  browserSummary: string;
  memoryModeLabel: string;
  compatWarning: string | null;
}

export function formatDiagnosticReport(input: DiagnosticReportInput): string {
  const lines = [
    '*Diagnóstico de sincronización — Ecohuevos*',
    `• Correo: ${input.email || 'Sin sesión'}`,
    `• Rol: ${input.rol}`,
    `• Granja: ${input.granjaNombre || 'Sin nombre'} (${input.farmId || 'Sin código'})`,
    `• Estado: ${input.isConnected ? 'Conectado' : 'Sin conexión'}`,
    `• Última sincronización exitosa: ${input.lastSyncedLabel}`,
    `• Cambios locales pendientes: ${input.pendingCount}`,
    `• Lotes en este teléfono: ${input.localLotesCount}`,
    `• Lotes en la nube: ${input.cloudLotesLabel}`,
    `• Último error técnico: ${input.lastErrorText || 'Ninguno'}`,
    `• Navegador y sistema: ${input.browserSummary}`,
    `• Almacenamiento local: ${input.memoryModeLabel}`,
  ];
  if (input.compatWarning) {
    lines.push(`• Aviso navegador: ${input.compatWarning}`);
  }
  return lines.join('\n');
}
