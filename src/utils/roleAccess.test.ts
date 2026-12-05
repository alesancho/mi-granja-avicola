import { describe, expect, it } from 'vitest';
import {
  OPERARIO_EXCLUDED_CLOUD_COLLECTIONS,
  RESTRICTED_MONEY_SECTION_MESSAGE,
  detectDirectRouteFromLocation,
  filterConflictsForRole,
  getVisibleNavTabs,
  isAdminRole,
} from './roleAccess';
import { computeBodegaEstado } from './calculations';
import {
  ClasificacionHuevoDiaria,
  DEFAULT_EGG_WEIGHTS,
  Lote,
  OtraSalidaHuevo,
  VentaHuevo,
} from '../types/farm';

describe('roleAccess & Operario money hiding', () => {
  it('shows 4 nav tabs without dinero for Operario and 5 tabs for Administrador', () => {
    const opTabs = getVisibleNavTabs('Operario');
    expect(opTabs).toEqual(['inicio', 'semana', 'registrar', 'mas']);
    expect(opTabs).not.toContain('dinero');

    const adminTabs = getVisibleNavTabs('Administrador');
    expect(adminTabs).toEqual(['inicio', 'semana', 'registrar', 'dinero', 'mas']);
    expect(adminTabs).toContain('dinero');
  });

  it('recognizes Administrador vs Operario strictly', () => {
    expect(isAdminRole('Administrador')).toBe(true);
    expect(isAdminRole('Operario')).toBe(false);
    expect(isAdminRole(undefined)).toBe(false);
  });

  it('detects direct links to money sections across hash, query, and pathname', () => {
    expect(detectDirectRouteFromLocation({ hash: '#dinero' })).toEqual({
      isMoneyRoute: true,
      tab: 'dinero',
      moneySubTab: undefined,
    });
    expect(detectDirectRouteFromLocation({ hash: '#/ventas' })).toEqual({
      isMoneyRoute: true,
      tab: 'dinero',
      moneySubTab: 'ventas',
    });
    expect(detectDirectRouteFromLocation({ search: '?tab=cobros' })).toEqual({
      isMoneyRoute: true,
      tab: 'dinero',
      moneySubTab: 'cobros',
    });
    expect(detectDirectRouteFromLocation({ search: '?vista=precios' })).toEqual({
      isMoneyRoute: true,
      tab: 'dinero',
      moneySubTab: 'precios',
    });
    expect(detectDirectRouteFromLocation({ pathname: '/gastos' })).toEqual({
      isMoneyRoute: true,
      tab: 'dinero',
      moneySubTab: 'gastos',
    });
    expect(detectDirectRouteFromLocation({ hash: '#semana' })).toEqual({
      isMoneyRoute: false,
      tab: 'semana',
    });
    expect(RESTRICTED_MONEY_SECTION_MESSAGE).toBe('Esta sección es solo para el administrador');
  });

  it('excludes all money and admin audit collections from Operario cloud sync', () => {
    expect(OPERARIO_EXCLUDED_CLOUD_COLLECTIONS).toEqual([
      'ventas_valores',
      'abonos',
      'precios',
      'gastos',
      'bitacora_borrados',
      'historial_cambios_admin',
    ]);
  });

  it('filters billing and money conflicts for Operario while preserving warehouse conflicts', () => {
    const conflicts = [
      { id: 'factura-duplicada::F-001', tabla: 'ventasHuevo' as const },
      { id: 'recibo-duplicado::R-001', tabla: 'cobrosAbono' as const },
      { id: 'abono-excedido::v1', tabla: 'cobrosAbono' as const },
      { id: 'bodega-negativo::AA', tabla: 'ajustesBodega' as const },
      { id: 'recogida-1', tabla: 'recogidasHuevo' as const },
    ];

    expect(filterConflictsForRole(conflicts, 'Operario').map((c) => c.id)).toEqual([
      'bodega-negativo::AA',
      'recogida-1',
    ]);
    expect(filterConflictsForRole(conflicts, 'Administrador')).toHaveLength(5);
  });

  it('keeps egg warehouse panales stock updated for Operario when Admin records sales without money values', () => {
    const lote: Lote = {
      id: 'lote-1',
      granjaId: 'farm-1',
      dispositivoId: 'dev-1',
      creadoEn: '2026-01-01T00:00:00.000Z',
      actualizadoEn: '2026-01-01T00:00:00.000Z',
      eliminadoEn: null,
      autor: 'Admin',
      razonSocial: 'Ecohuevos',
      lineaGenetica: 'Isa Brown',
      numeroLote: 'LOTE-1',
      fechaNacimiento: '2025-07-01',
      pollitasRecibidas: 1000,
      directorProduccion: 'Admin',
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

    const clasificacion: ClasificacionHuevoDiaria = {
      id: 'c1',
      granjaId: 'farm-1',
      dispositivoId: 'dev-1',
      creadoEn: '2026-02-01T10:00:00.000Z',
      actualizadoEn: '2026-02-01T10:00:00.000Z',
      eliminadoEn: null,
      autor: 'Operario',
      loteId: 'lote-1',
      fecha: '2026-02-01',
      AAAA: 0,
      AAA: 0,
      AA: 120,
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

    // Operario receives venta with 0 COP (because ventas_valores is Admin-only),
    // but items & totalHuevos are preserved in farms/{farmId}/ventas.
    const ventaSinValoresParaOperario: VentaHuevo = {
      id: 'v1',
      granjaId: 'farm-1',
      dispositivoId: 'dev-admin',
      creadoEn: '2026-02-01T12:00:00.000Z',
      actualizadoEn: '2026-02-01T12:00:00.000Z',
      eliminadoEn: null,
      autor: 'Admin',
      fecha: '2026-02-01',
      clienteId: '',
      clienteNombre: '',
      numeroFactura: '',
      formaPago: 'efectivo',
      subtotalVentaCOP: 0,
      descuentoCOP: 0,
      totalCobrarCOP: 0,
      valorPagadoInicialCOP: 0,
      items: [
        {
          calidad: 'AA',
          cantidad: 2,
          unidad: 'bandejas_30',
          cantidadHuevos: 60,
          precioPorUnidadCOP: 0,
          subtotalCOP: 0,
        },
      ],
      totalHuevos: 60,
      valorPendiente: false,
      notas: '',
      estado: 'pagada_cerrada',
    };

    const otraSalida: OtraSalidaHuevo = {
      id: 'o1',
      granjaId: 'farm-1',
      dispositivoId: 'dev-admin',
      creadoEn: '2026-02-01T13:00:00.000Z',
      actualizadoEn: '2026-02-01T13:00:00.000Z',
      eliminadoEn: null,
      autor: 'Admin',
      fecha: '2026-02-01',
      calidad: 'AA',
      cantidad: 1,
      unidad: 'bandejas_30',
      cantidadHuevos: 30,
      motivo: 'consumo_propio',
      notas: '',
    };

    const bodegaOperario = computeBodegaEstado(
      [lote],
      [clasificacion],
      [ventaSinValoresParaOperario],
      [otraSalida],
      [],
      [],
      '2026-02-01'
    );

    // 120 eggs classified - 60 sold by Admin - 30 other output = 30 eggs (1 panal) left!
    expect(bodegaOperario.totalSaldoActualHuevos).toBe(30);
    expect(bodegaOperario.diaSeleccionado.totalVendido).toBe(60);
    const aaRow = bodegaOperario.diaSeleccionado.porCalidad.find((r) => r.calidad === 'AA');
    expect(aaRow?.saldoFinal).toBe(30);
  });
});
