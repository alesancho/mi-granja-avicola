// Utilidades puras para UUID v4, código de granja y Reloj Lógico Híbrido (HLC)

export function generateUUID(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  // Respaldo estándar RFC 4122 v4
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

export function generateFarmCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = '';
  for (let i = 0; i < 8; i++) {
    out += chars[Math.floor(Math.random() * chars.length)];
  }
  return out;
}

let lastPhysicalMs = 0;
let logicalCounter = 0;

/**
 * Genera una marca de Reloj Lógico Híbrido (HLC) ordenable lexicográficamente:
 * <13 dígitos epoch ms>-<4 dígitos contador>-<dispositivoId>
 */
export function nextHlc(dispositivoId: string, remoteMaxHlc?: string): string {
  const nowMs = Date.now();
  let remoteMs = 0;
  let remoteCounter = 0;

  if (remoteMaxHlc) {
    const parts = remoteMaxHlc.split('-');
    remoteMs = Number(parts[0]) || 0;
    remoteCounter = Number(parts[1]) || 0;
  }

  const maxMs = Math.max(nowMs, lastPhysicalMs, remoteMs);

  if (maxMs === lastPhysicalMs && maxMs === remoteMs) {
    logicalCounter = Math.max(logicalCounter, remoteCounter) + 1;
  } else if (maxMs === lastPhysicalMs) {
    logicalCounter += 1;
  } else if (maxMs === remoteMs) {
    logicalCounter = remoteCounter + 1;
  } else {
    logicalCounter = 0;
  }

  lastPhysicalMs = maxMs;

  const msStr = String(maxMs).padStart(13, '0');
  const cntStr = String(logicalCounter).padStart(4, '0');
  return `${msStr}-${cntStr}-${dispositivoId}`;
}

export function extractEpochFromHlc(hlc: string): number {
  const ms = Number(hlc.split('-')[0]);
  return Number.isFinite(ms) ? ms : 0;
}
