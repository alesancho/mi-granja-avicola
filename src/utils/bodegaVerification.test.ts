import { describe, expect, it } from 'vitest';
import {
  AjusteBodegaHuevo,
  ClasificacionHuevoDiaria,
  DEFAULT_EGG_WEIGHTS,
  Lote,
  OtraSalidaHuevo,
  RecogidaHuevo,
  VentaHuevo,
} from '../types/farm';
import {
  compareLocalAndServerBodega,
  computePhysicalCountDifferences,
} from './bodegaVerification';
import { computeBodegaEstado } from './calculations';

const baseMeta = (id: string) => ({
  id,
  granjaId: 'FARM1234',
  dispositivoId: 'dev-1',
  creadoEn: '2026-01-01T10:00:00.000Z',
  actualizadoEn: '1700000000000-0001-dev-1',
  eliminadoEn: null,
  autor: 'Admin (Administrador)',
});

function makeLote(id = 'lote-1'): Lote {
  return {
    ...baseMeta(id),
    razonSocial: 'Ecohuevos',
    lineaGenetica: 'Isa Brown',
    numeroLote: 'Lote 1',
    fechaNacimiento: '2025-06-01',
    pollitasRecibidas: 2000,
    directorProduccion: 'Admin',
    granjaLevante: 'Granja',
    granjaProduccion: 'Granja',
    localizacion: 'Colombia',
    altitud: '1.001-1.400',
    numeroGalpon: '1',
    tipoAlojamiento: 'Piso',
    programaLuz: '16h',
    equipoComederosBebederos: 'Automático',
    marcaAlimento: 'Italcol',
    presentacionAlimento: 'bulto_40',
    semanaTrasladoProduccion: 18,
    servicioTecnico: 'Tech',
    pesosHuevoConfig: DEFAULT_EGG_WEIGHTS,
  };
}

function makeRecogida(
  id: string,
  fecha: string,
  cantidad: number,
  aaClasificados = 0
): RecogidaHuevo {
  return {
    ...baseMeta(id),
    loteId: 'lote-1',
    fecha,
    hora: '08:00',
    cantidad,
    observaciones: '',
    clasificacion: aaClasificados > 0 ? { AA: aaClasificados } : undefined,
  };
}

function makeClasificacion(
  id: string,
  fecha: string,
  AA: number,
  AAA = 0
): ClasificacionHuevoDiaria {
  return {
    ...baseMeta(id),
    loteId: 'lote-1',
    fecha,
    AAAA: 0,
    AAA,
    AA,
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
}

function makeVenta(
  id: string,
  fecha: string,
  calidad: 'AA' | 'AAA',
  cantidadHuevos: number,
  estado: 'pagada_cerrada' | 'anulada' = 'pagada_cerrada'
): VentaHuevo {
  return {
    ...baseMeta(id),
    fecha,
    clienteId: 'cli-1',
    clienteNombre: 'Cliente 1',
    numeroFactura: '001',
    items: [
      {
        calidad,
        cantidad: cantidadHuevos,
        unidad: 'huevos',
        cantidadHuevos,
        precioPorUnidadCOP: 500,
        subtotalCOP: cantidadHuevos * 500,
      },
    ],
    totalHuevos: cantidadHuevos,
    subtotalVentaCOP: cantidadHuevos * 500,
    descuentoCOP: 0,
    totalCobrarCOP: cantidadHuevos * 500,
    formaPago: 'efectivo',
    valorPagadoInicialCOP: cantidadHuevos * 500,
    estado,
    notas: '',
  };
}

describe('bodegaVerification — PROMPT 27 consistency & verification', () => {
  it('produces identical per-quality balances across two phones when full history is synced', () => {
    const lotes = [makeLote()];
    // Old inline-classified recogidas (>14 days before 2026-03-30) + recent clasificacion + sales
    const recogidas = [
      makeRecogida('rec-old-1', '2026-02-10', 9500, 9116), // 303 panales + 26 huevos = 9116
      makeRecogida('rec-new-1', '2026-03-28', 1200, 900),
    ];
    const clasificaciones = [makeClasificacion('clas-1', '2026-03-29', 600, 300)];
    const ventas = [
      makeVenta('v-old', '2026-02-15', 'AA', 9116), // sold all 9116 AA from Feb
      makeVenta('v-new', '2026-03-29', 'AA', 300),
    ];
    const otrasSalidas: OtraSalidaHuevo[] = [];
    const ajustes: AjusteBodegaHuevo[] = [];

    const phoneA = computeBodegaEstado(
      lotes,
      clasificaciones,
      ventas,
      otrasSalidas,
      ajustes,
      [],
      '2026-03-30',
      7,
      [],
      recogidas
    );
    const phoneB = computeBodegaEstado(
      lotes,
      clasificaciones,
      ventas,
      otrasSalidas,
      ajustes,
      [],
      '2026-03-30',
      7,
      [],
      recogidas
    );

    expect(phoneA.calidadesNegativas).toHaveLength(0);
    expect(phoneA.saldoActualPorCalidad).toEqual(phoneB.saldoActualPorCalidad);

    const report = compareLocalAndServerBodega({
      local: {
        lotes,
        recogidas,
        clasificaciones,
        otrasSalidas,
        ajustes,
        legacySalidas: [],
        ventas,
      },
      server: {
        lotes,
        recogidas,
        clasificaciones,
        otrasSalidas,
        ajustes,
        legacySalidas: [],
        ventas,
      },
      fechaReferencia: '2026-03-30',
    });

    expect(report.allMatch).toBe(true);
    expect(report.rows.every((r) => r.matches && r.probableCause === null)).toBe(true);
  });

  it('diagnoses missing older recogidas/clasificaciones that caused huge negative AA balance (-303 panales + 26 eggs)', () => {
    const lotes = [makeLote()];
    const fullRecogidas = [
      makeRecogida('rec-old-1', '2026-02-10', 9116, 9116), // 303 panales y 26 huevos
      makeRecogida('rec-new-1', '2026-03-28', 600, 600),
    ];
    const fullVentas = [
      makeVenta('v-old', '2026-02-15', 'AA', 9116),
      makeVenta('v-new', '2026-03-29', 'AA', 300),
    ];

    // Simulate broken 14-day window on recogidas while keeping all clasificaciones/ventas
    const truncatedLocalRecogidas = fullRecogidas.filter((r) => r.fecha >= '2026-03-16');

    const brokenLocal = computeBodegaEstado(
      lotes,
      [],
      fullVentas,
      [],
      [],
      [],
      '2026-03-30',
      7,
      [],
      truncatedLocalRecogidas
    );
    const aaBroken = brokenLocal.saldoActualPorCalidad.find((s) => s.calidad === 'AA')?.saldo;
    // 600 - (9116 + 300) = -8816 huevos
    expect(aaBroken).toBe(-8816);

    const report = compareLocalAndServerBodega({
      local: {
        lotes,
        recogidas: truncatedLocalRecogidas,
        clasificaciones: [],
        otrasSalidas: [],
        ajustes: [],
        legacySalidas: [],
        ventas: fullVentas,
      },
      server: {
        lotes,
        recogidas: fullRecogidas,
        clasificaciones: [],
        otrasSalidas: [],
        ajustes: [],
        legacySalidas: [],
        ventas: fullVentas,
      },
      fechaReferencia: '2026-03-30',
    });

    expect(report.allMatch).toBe(false);
    const aaRow = report.rows.find((r) => r.calidad === 'AA');
    expect(aaRow).toBeDefined();
    expect(aaRow?.matches).toBe(false);
    expect(aaRow?.localSaldo).toBe(-8816);
    expect(aaRow?.serverSaldo).toBe(300);
    expect(aaRow?.probableCause).toContain('Faltan clasificaciones de fechas anteriores');
  });

  it('diagnoses missing older sales and cloud-annulled sales still active locally', () => {
    const lotes = [makeLote()];
    const clasificaciones = [makeClasificacion('clas-old', '2026-02-05', 1500, 600)];
    const serverVentas = [
      makeVenta('v-old', '2026-02-10', 'AA', 900, 'pagada_cerrada'),
      makeVenta('v-annulled', '2026-03-25', 'AAA', 300, 'anulada'),
    ];
    const localVentas = [
      // missing v-old because of 14-day window, and v-annulled not updated yet
      makeVenta('v-annulled', '2026-03-25', 'AAA', 300, 'pagada_cerrada'),
    ];

    const report = compareLocalAndServerBodega({
      local: {
        lotes,
        recogidas: [],
        clasificaciones,
        otrasSalidas: [],
        ajustes: [],
        legacySalidas: [],
        ventas: localVentas,
      },
      server: {
        lotes,
        recogidas: [],
        clasificaciones,
        otrasSalidas: [],
        ajustes: [],
        legacySalidas: [],
        ventas: serverVentas,
      },
      fechaReferencia: '2026-03-30',
    });

    expect(report.allMatch).toBe(false);
    const aaRow = report.rows.find((r) => r.calidad === 'AA');
    const aaaRow = report.rows.find((r) => r.calidad === 'AAA');
    expect(aaRow?.probableCause).toContain('Faltan ventas de fechas anteriores');
    expect(aaaRow?.probableCause).toContain('anuladas o eliminadas en la nube');
  });

  it('computes audited physical count adjustment differences only for changed qualities', () => {
    const diffs = computePhysicalCountDifferences(
      [
        { calidad: 'AA', panales: 10, sueltos: 5, saldoSistemaHuevos: 300 }, // 305 - 300 = +5
        { calidad: 'AAA', panales: 4, sueltos: 0, saldoSistemaHuevos: 120 }, // 120 - 120 = 0 (skip)
        { calidad: 'A', panales: 0, sueltos: 0, saldoSistemaHuevos: -150 }, // 0 - (-150) = +150
        { calidad: 'B', panales: 2, sueltos: 0, saldoSistemaHuevos: 90 }, // 60 - 90 = -30
      ],
      30
    );

    expect(diffs).toEqual([
      { calidad: 'AA', saldoSistemaHuevos: 300, conteoFisicoHuevos: 305, diferenciaHuevos: 5 },
      { calidad: 'A', saldoSistemaHuevos: -150, conteoFisicoHuevos: 0, diferenciaHuevos: 150 },
      { calidad: 'B', saldoSistemaHuevos: 90, conteoFisicoHuevos: 60, diferenciaHuevos: -30 },
    ]);
  });
});
