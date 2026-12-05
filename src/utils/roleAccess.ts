import { NavTabPrincipal, RolUsuario, SyncConflict } from '../types/farm';

export const RESTRICTED_MONEY_SECTION_MESSAGE =
  'Esta sección es solo para el administrador';

export const OPERARIO_EXCLUDED_CLOUD_COLLECTIONS = [
  'ventas_valores',
  'abonos',
  'precios',
  'gastos',
  'bitacora_borrados',
  'historial_cambios_admin',
] as const;

export type MoneySubTab =
  | 'ventas'
  | 'cobros'
  | 'precios'
  | 'gastos'
  | 'costos_prod'
  | 'costos_lev'
  | 'parametros';

const MONEY_TABLES = new Set([
  'ventasHuevo',
  'cobrosAbono',
  'preciosCalidad',
  'gastosGenerales',
  'gastosRecurrentes',
  'costosLevante',
  'costosProduccion',
  'ventasSemanales',
  'clientesHuevo',
]);

const MONEY_SLUGS: Record<string, MoneySubTab | undefined> = {
  dinero: undefined,
  money: undefined,
  ventas: 'ventas',
  facturas: 'ventas',
  comprobantes: 'ventas',
  'nueva-venta': 'ventas',
  cobros: 'cobros',
  abonos: 'cobros',
  cartera: 'cobros',
  precios: 'precios',
  gastos: 'gastos',
  costos: 'costos_prod',
  costos_prod: 'costos_prod',
  'costos-produccion': 'costos_prod',
  costos_lev: 'costos_lev',
  'costos-levante': 'costos_lev',
  parametros: 'parametros',
};

const VALID_NON_MONEY_TABS = new Set<NavTabPrincipal>([
  'inicio',
  'semana',
  'registrar',
  'mas',
]);

export function isAdminRole(rol: RolUsuario | string | null | undefined): boolean {
  return rol === 'Administrador';
}

export function getVisibleNavTabs(rol: RolUsuario): NavTabPrincipal[] {
  return isAdminRole(rol)
    ? ['inicio', 'semana', 'registrar', 'dinero', 'mas']
    : ['inicio', 'semana', 'registrar', 'mas'];
}

export function isMoneyConflict(c: Pick<SyncConflict, 'id' | 'tabla'>): boolean {
  if (
    c.id.startsWith('factura-duplicada::') ||
    c.id.startsWith('recibo-duplicado::') ||
    c.id.startsWith('abono-excedido::')
  ) {
    return true;
  }
  return MONEY_TABLES.has(c.tabla);
}

export function filterConflictsForRole<T extends Pick<SyncConflict, 'id' | 'tabla'>>(
  conflicts: T[],
  rol: RolUsuario
): T[] {
  if (isAdminRole(rol)) return conflicts;
  return conflicts.filter((c) => !isMoneyConflict(c));
}

function normalizeRouteToken(raw: string): string {
  return raw.trim().toLowerCase().replace(/^#+\/?/, '').replace(/^\/+|\/+$/g, '');
}

export function detectDirectRouteFromLocation(loc: {
  pathname?: string;
  search?: string;
  hash?: string;
}): {
  isMoneyRoute: boolean;
  tab: NavTabPrincipal | null;
  moneySubTab?: MoneySubTab;
} {
  const candidates: string[] = [];

  if (loc.hash) {
    const cleanHash = normalizeRouteToken(loc.hash);
    if (cleanHash) {
      const [hashPath, hashQuery] = cleanHash.split('?');
      if (hashPath) {
        for (const seg of hashPath.split('/')) {
          if (seg) candidates.push(seg);
        }
      }
      if (hashQuery) {
        const hp = new URLSearchParams(hashQuery);
        for (const key of ['tab', 'vista', 'seccion', 'section', 'module']) {
          const val = hp.get(key);
          if (val) candidates.push(normalizeRouteToken(val));
        }
      }
    }
  }

  if (loc.search) {
    const sp = new URLSearchParams(loc.search.startsWith('?') ? loc.search : `?${loc.search}`);
    for (const key of ['tab', 'vista', 'seccion', 'section', 'module']) {
      const val = sp.get(key);
      if (val) candidates.push(normalizeRouteToken(val));
    }
  }

  if (loc.pathname) {
    const cleanPath = normalizeRouteToken(loc.pathname);
    if (cleanPath) {
      for (const seg of cleanPath.split('/')) {
        if (seg && seg !== 'index.html') candidates.push(seg);
      }
    }
  }

  for (const token of candidates) {
    if (Object.prototype.hasOwnProperty.call(MONEY_SLUGS, token)) {
      return {
        isMoneyRoute: true,
        tab: 'dinero',
        moneySubTab: MONEY_SLUGS[token],
      };
    }
  }

  for (const token of candidates) {
    if (VALID_NON_MONEY_TABS.has(token as NavTabPrincipal)) {
      return {
        isMoneyRoute: false,
        tab: token as NavTabPrincipal,
      };
    }
  }

  return {
    isMoneyRoute: false,
    tab: null,
  };
}
