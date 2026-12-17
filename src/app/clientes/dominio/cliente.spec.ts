import {
  declaroMayoriaDe,
  edadEnEcuador,
  textoEdad,
  construirConsultaClientes,
  esCodigoValido,
  formatearTelefono,
  paginaDesdeIndice,
  tieneCodigoVigente,
} from './cliente';

describe('clientes: dominio (RF-USU-05)', () => {
  describe('construirConsultaClientes', () => {
    it('sin búsqueda envía solo la paginación', () => {
      expect(construirConsultaClientes('', 1, 20)).toEqual({ pagina: 1, tamanio: 20 });
      expect(construirConsultaClientes('   ', 2, 50)).toEqual({ pagina: 2, tamanio: 50 });
      expect(construirConsultaClientes(null, 1, 20)).toEqual({ pagina: 1, tamanio: 20 });
    });

    it('recorta la búsqueda y la limita a 100 caracteres', () => {
      expect(construirConsultaClientes('  maría ', 1, 20)).toEqual({
        pagina: 1,
        tamanio: 20,
        busqueda: 'maría',
      });
      expect(construirConsultaClientes('a'.repeat(150), 1, 20).busqueda).toHaveLength(100);
    });

    it('corrige página y tamaño fuera del rango del contrato', () => {
      expect(construirConsultaClientes('', 0, 500)).toEqual({ pagina: 1, tamanio: 20 });
    });
  });

  it('paginaDesdeIndice', () => {
    expect(paginaDesdeIndice(0, 20)).toBe(1);
    expect(paginaDesdeIndice(40, 20)).toBe(3);
  });

  it('formatea el celular de Ecuador de forma legible', () => {
    expect(formatearTelefono('+593991234567')).toBe('099 123 4567');
    expect(formatearTelefono('otro')).toBe('otro');
  });

  it('el código está vigente solo si vence después de ahora', () => {
    const ahora = new Date('2026-11-09T15:00:00Z');
    expect(tieneCodigoVigente({ codigoRecuperacionVigenteHasta: null }, ahora)).toBe(false);
    expect(
      tieneCodigoVigente({ codigoRecuperacionVigenteHasta: '2026-11-09T15:10:00Z' }, ahora),
    ).toBe(true);
    expect(
      tieneCodigoVigente({ codigoRecuperacionVigenteHasta: '2026-11-09T14:59:00Z' }, ahora),
    ).toBe(false);
  });

  it('el código tiene exactamente 6 dígitos', () => {
    expect(esCodigoValido('482913')).toBe(true);
    expect(esCodigoValido('000000')).toBe(true);
    expect(esCodigoValido('48291')).toBe(false);
    expect(esCodigoValido('48291a')).toBe(false);
  });
});

describe('clientes: edad y mayoría de edad (D-85)', () => {
  // 5 de diciembre de 2026, 02:00 UTC = 4 de diciembre, 21:00 en Ecuador.
  const ahora = new Date('2026-12-05T02:00:00Z');

  it('calcula la edad con la fecha de Ecuador, no la de UTC', () => {
    expect(edadEnEcuador('1990-12-04', ahora)).toBe(36);
    // En UTC ya es 5 de diciembre, pero en Ecuador todavía no cumple.
    expect(edadEnEcuador('1990-12-05', ahora)).toBe(35);
  });

  it('sin fecha o con una fecha inválida devuelve null', () => {
    expect(edadEnEcuador(null, ahora)).toBeNull();
    expect(edadEnEcuador(undefined, ahora)).toBeNull();
    expect(edadEnEcuador('10/05/1990', ahora)).toBeNull();
    expect(edadEnEcuador('1990-02-30', ahora)).toBeNull();
    expect(edadEnEcuador('2030-01-01', ahora)).toBeNull();
  });

  it('textoEdad', () => {
    expect(textoEdad(36)).toBe('36 años');
    expect(textoEdad(1)).toBe('1 año');
    expect(textoEdad(null)).toBe('Sin fecha');
  });

  it('declaroMayoriaDe distingue declaró, no declaró y API antigua', () => {
    expect(declaroMayoriaDe({ mayoriaEdadDeclaradaEn: '2026-12-05T14:00:00Z' })).toBe(true);
    expect(declaroMayoriaDe({ mayoriaEdadDeclaradaEn: null })).toBe(false);
    expect(declaroMayoriaDe({})).toBeNull();
  });
});
