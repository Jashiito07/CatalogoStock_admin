import { existenciaPrueba } from '../pruebas/dobles-inventario';
import {
  aTextoFecha,
  ayudaMotivo,
  construirAjuste,
  construirConsultaInventario,
  desdeTextoFecha,
  estadoDe,
  etiquetaEstado,
  etiquetaMotivo,
  fechaCorta,
  hoyEnEcuador,
  iconoEstado,
  maximoReposicion,
  paginaDesdeIndice,
  severidadEstado,
  textoManual,
  validarCantidad,
  validarFechaReposicion,
  validarNota,
} from './inventario';

/** 03-12-2026 a las 20:00 en Ecuador (04-12 01:00 UTC). */
const AHORA = new Date('2026-12-04T01:00:00Z');

describe('Inventario: estados y etiquetas (D-47, D-74)', () => {
  it('sin cantidad es «Sin registrar» aunque conserve una disponibilidad manual', () => {
    const fila = existenciaPrueba({ cantidad: null, automatica: false, disponibilidad: 'DISPONIBLE' });
    expect(estadoDe(fila)).toBe('SIN_REGISTRAR');
    expect(etiquetaEstado('SIN_REGISTRAR')).toBe('Sin registrar');
    expect(textoManual(fila)).toBe('Se muestra como «Disponible» (elegido a mano)');
  });

  it('con cantidad, el estado es su disponibilidad y no hay texto manual', () => {
    const fila = existenciaPrueba({ cantidad: 0, disponibilidad: 'AGOTADO' });
    expect(estadoDe(fila)).toBe('AGOTADO');
    expect(textoManual(fila)).toBeNull();
  });

  it('cada estado tiene severidad e ícono (nada solo con color)', () => {
    expect(severidadEstado('AGOTADO')).toBe('danger');
    expect(severidadEstado('PENDIENTE_REPOSICION')).toBe('warn');
    expect(iconoEstado('DISPONIBLE')).toBe('pi pi-check-circle');
    expect(etiquetaMotivo('DANADO_VENCIDO')).toBe('Se dañó o venció');
    // D-145: cada motivo explica en simple cuándo usarlo.
    expect(etiquetaMotivo('CORRECCION_CONTEO')).toBe('Conté y no cuadraba');
    expect(ayudaMotivo('REPOSICION')).toContain('Recibiste más unidades');
    expect(ayudaMotivo('OTRO')).toContain('nota');
    // F6 / D-118: movimientos que deja un pedido.
    expect(etiquetaMotivo('RESERVA_PEDIDO')).toBe('Reservado por un pedido');
    expect(etiquetaMotivo('LIBERACION_PEDIDO')).toBe('Devuelto por un pedido');
  });
});

describe('Consulta', () => {
  it('omite los filtros vacíos y recorta la búsqueda', () => {
    expect(construirConsultaInventario('  ', 1, 20, null, 'TODOS')).toEqual({ pagina: 1, tamanio: 20 });
    expect(construirConsultaInventario(' crema ', 2, 10, 'm1', 'AGOTADO')).toEqual({
      pagina: 2,
      tamanio: 10,
      busqueda: 'crema',
      marcaId: 'm1',
      estado: 'AGOTADO',
    });
    expect(paginaDesdeIndice(40, 20)).toBe(3);
  });
});

describe('Validaciones (las del servidor, RNF-03)', () => {
  it.each([
    [null, true],
    [-1, true],
    [1.5, true],
    [100_000, true],
    [0, false],
    [99_999, false],
  ])('cantidad %s → error %s', (cantidad, hayError) => {
    expect(validarCantidad(cantidad) !== null).toBe(hayError);
  });

  it('D-76: la nota es obligatoria con «Otro» y mide de 3 a 200 caracteres', () => {
    expect(validarNota('', 'OTRO')).toContain('Otro');
    expect(validarNota('', 'REPOSICION')).toBeNull();
    expect(validarNota('ab', 'REPOSICION')).not.toBeNull();
    expect(validarNota('x'.repeat(201), 'OTRO')).not.toBeNull();
    expect(validarNota('Regalo', 'OTRO')).toBeNull();
  });

  it('la nota solo viaja si tiene texto', () => {
    expect(construirAjuste(3, null, 'REPOSICION', '  ')).toEqual({ cantidad: 3, cantidadVista: null, motivo: 'REPOSICION' });
    expect(construirAjuste(3, 5, 'OTRO', ' Regalo ')).toEqual({ cantidad: 3, cantidadVista: 5, motivo: 'OTRO', nota: 'Regalo' });
  });
});

describe('Fechas de reposición (Ecuador)', () => {
  it('hoy es el día de Ecuador, no el de UTC; el máximo es un año después', () => {
    expect(aTextoFecha(hoyEnEcuador(AHORA))).toBe('2026-12-03');
    expect(aTextoFecha(maximoReposicion(AHORA))).toBe('2027-12-03');
  });

  it('acepta vacía, hoy y hasta un año; rechaza ayer y más de un año', () => {
    expect(validarFechaReposicion(null, AHORA)).toBeNull();
    expect(validarFechaReposicion(new Date(2026, 11, 3), AHORA)).toBeNull();
    expect(validarFechaReposicion(new Date(2027, 11, 3), AHORA)).toBeNull();
    expect(validarFechaReposicion(new Date(2026, 11, 2), AHORA)).not.toBeNull();
    expect(validarFechaReposicion(new Date(2027, 11, 4), AHORA)).not.toBeNull();
  });

  it('convierte entre AAAA-MM-DD, Date y dd/MM/aaaa', () => {
    expect(aTextoFecha(desdeTextoFecha('2026-12-20') as Date)).toBe('2026-12-20');
    expect(desdeTextoFecha('20/12/2026')).toBeNull();
    expect(fechaCorta('2026-12-20')).toBe('20/12/2026');
    expect(fechaCorta(null)).toBe('');
  });
});
