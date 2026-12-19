import { codigoPrueba } from '../pruebas/dobles-catalogos';
import {
  avisosDe,
  cambiosDeCodigo,
  validarDescripcionCodigo,
  filtrarCodigos,
  formatearPrecioCodigo,
  notasDe,
  partesDelSet,
  lecturaEnCurso,
  porRevisar,
  precioCodigoParaApi,
  resumirCodigos,
  textoLectura,
  validarNombreCodigo,
  validarPrecioCodigo,
  validarPrecioNormal,
} from './codigo-catalogo';

describe('Códigos del PDF para el pedido por encargo (D-91 a D-93)', () => {
  const ohm = codigoPrueba();
  const sinPrecio = codigoPrueba({
    id: 'k2',
    codigo: '51234',
    nombre: 'Labial Hidra Color',
    precio: null,
    precioNormal: null,
    advertencias: ['SIN_PRECIO'],
  });
  const dudoso = codigoPrueba({ id: 'k3', codigo: '777', nombre: 'Crème Éclat', advertencias: ['NOMBRE_DUDOSO'] });
  const revisado = codigoPrueba({ id: 'k4', codigo: '888', advertencias: [], corregido: true });

  it('describe la lectura del PDF para la tabla de catálogos', () => {
    expect(textoLectura({ estado: 'LISTA', codigos: 406, sinPrecio: 125 })).toBe('406 códigos · 125 sin precio');
    expect(textoLectura({ estado: 'LISTA', codigos: 10, sinPrecio: 0 })).toBe('10 códigos');
    expect(textoLectura({ estado: 'PROCESANDO', codigos: 0, sinPrecio: 0 })).toBe('Leyendo códigos…');
    expect(textoLectura({ estado: 'FALLIDA', codigos: 0, sinPrecio: 0 })).toBe('No se pudieron leer los códigos');
    expect(lecturaEnCurso({ estado: 'PENDIENTE', codigos: 0, sinPrecio: 0 })).toBe(true);
    expect(lecturaEnCurso({ estado: 'LISTA', codigos: 1, sinPrecio: 0 })).toBe(false);
    expect(lecturaEnCurso(undefined)).toBe(false);
  });

  it('traduce los avisos y no muestra los informativos (oferta, código repetido)', () => {
    expect(avisosDe(ohm)).toEqual([]);
    expect(avisosDe(dudoso)).toEqual(['Nombre dudoso']);
    expect(avisosDe(codigoPrueba({ advertencias: ['CODIGO_REPETIDO', 'PRECIO_HEREDADO', 'OTRO'] }))).toEqual([
      'Precio tomado del producto vecino',
      'OTRO',
    ]);
  });

  it('pide revisión si no tiene precio o tiene avisos sin revisar', () => {
    expect(porRevisar(ohm)).toBe(false);
    expect(porRevisar(sinPrecio)).toBe(true);
    expect(porRevisar(dudoso)).toBe(true);
    expect(porRevisar(codigoPrueba({ advertencias: ['NOMBRE_DUDOSO'], corregido: true }))).toBe(false);
    // Aunque esté revisado, sin precio no se puede pedir.
    expect(porRevisar(codigoPrueba({ precio: null, precioNormal: null, corregido: true }))).toBe(true);
  });

  it('D-159: «varias referencias» (Leonisa) es informativo: se ve como nota, no pide revisión', () => {
    const conReferencias = codigoPrueba({ advertencias: ['VARIAS_REFERENCIAS'] });
    expect(porRevisar(conReferencias)).toBe(false);
    expect(avisosDe(conReferencias)).toEqual([]);
    expect(notasDe(conReferencias)).toEqual(['Varias referencias (van en la descripción)']);
  });

  it('filtra por revisar, sin precio o todos, y busca por código o nombre sin tildes', () => {
    const todos = [ohm, sinPrecio, dudoso, revisado];
    expect(filtrarCodigos(todos, 'POR_REVISAR', '').map((c) => c.codigo)).toEqual(['51234', '777']);
    expect(filtrarCodigos(todos, 'SIN_PRECIO', '').map((c) => c.codigo)).toEqual(['51234']);
    expect(filtrarCodigos(todos, 'TODOS', '20 37').map((c) => c.codigo)).toEqual(['2037']);
    expect(filtrarCodigos(todos, 'TODOS', 'creme eclat').map((c) => c.codigo)).toEqual(['777']);
    expect(resumirCodigos(todos)).toEqual({ total: 4, sinPrecio: 1, porRevisar: 2 });
  });

  it('valida el formulario: nombre, precio exacto y precio normal mayor que la oferta', () => {
    expect(validarNombreCodigo(' ')).toContain('de 2 a 160');
    expect(validarNombreCodigo('Ohm Now')).toBeNull();
    expect(validarPrecioCodigo('')).toContain('Escribe el precio');
    expect(validarPrecioCodigo('12,5')).toBeNull();
    expect(validarPrecioCodigo('12.505')).toContain('hasta 2 decimales');
    expect(validarPrecioCodigo('0')).toContain('mayor que cero');
    expect(validarPrecioNormal('', '39')).toBeNull();
    expect(validarPrecioNormal('78', '39')).toBeNull();
    expect(validarPrecioNormal('39', '39')).toContain('mayor que el precio de oferta');
    expect(validarPrecioNormal('abc', '39')).toContain('hasta 2 decimales');
    expect(precioCodigoParaApi('12,5')).toBe('12.50');
    expect(formatearPrecioCodigo('39.00')).toBe('$39.00');
    expect(formatearPrecioCodigo(null)).toBe('—');
  });

  it('envía solo lo que cambió; vacío en precio normal quita la oferta', () => {
    expect(cambiosDeCodigo(ohm, { nombre: 'Ohm Now Parfum', precio: '39', precioNormal: '78.00' })).toEqual({});
    expect(cambiosDeCodigo(ohm, { nombre: ' Ohm  Now ', precio: '35', precioNormal: '' })).toEqual({
      nombre: 'Ohm Now',
      precio: '35.00',
      precioNormal: null,
    });
    expect(cambiosDeCodigo(sinPrecio, { nombre: sinPrecio.nombre, precio: '4,9', precioNormal: '' })).toEqual({
      precio: '4.90',
    });
  });

  it('D-153: la descripción se envía solo si cambió; vacía la quita y no pasa de 300', () => {
    const base = { nombre: 'Ohm Now Parfum', precio: '39', precioNormal: '78.00' };
    expect(cambiosDeCodigo(ohm, { ...base, descripcion: '' })).toEqual({});
    expect(cambiosDeCodigo(ohm, { ...base, descripcion: ' Perfume  floral. ' })).toEqual({
      descripcion: 'Perfume floral.',
    });
    const conDescripcion = { ...ohm, descripcion: 'Perfume floral.' };
    expect(cambiosDeCodigo(conDescripcion, { ...base, descripcion: 'Perfume floral.' })).toEqual({});
    expect(cambiosDeCodigo(conDescripcion, { ...base, descripcion: '  ' })).toEqual({ descripcion: null });
    expect(validarDescripcionCodigo('x'.repeat(300))).toBeNull();
    expect(validarDescripcionCodigo('x'.repeat(301))).toContain('300');
  });

  it('D-105: el precio compartido de la oferta es una nota visible, no un pendiente', () => {
    const gaia = codigoPrueba({ codigo: '230', advertencias: ['PRECIO_COMPARTIDO', 'PRECIO_EN_OFERTA'] });
    expect(porRevisar(gaia)).toBe(false);
    expect(avisosDe(gaia)).toEqual([]);
    expect(notasDe(gaia)).toEqual(['Precio compartido de la oferta']);
  });

  it('D-109: la oferta «2 X 1» es una nota visible, no un pendiente', () => {
    const labial = codigoPrueba({ codigo: '4082', advertencias: ['OFERTA_DOS_POR_UNO'] });
    expect(porRevisar(labial)).toBe(false);
    expect(avisosDe(labial)).toEqual([]);
    expect(notasDe(labial)).toEqual(['Producto en oferta 2x1 (cualquier combinación es posible)']);
  });

  it('D-111: la parte de un SET de combinación es una nota visible, no un pendiente', () => {
    const rimel = codigoPrueba({ codigo: '4683', advertencias: ['SET_COMBINACION'] });
    expect(porRevisar(rimel)).toBe(false);
    expect(avisosDe(rimel)).toEqual([]);
    expect(notasDe(rimel)).toEqual(['Parte de un SET de combinación: se pide junto con la otra parte']);
  });

  it('D-103: separa las partes de un set; un producto normal no tiene partes', () => {
    expect(
      partesDelSet('Set: Ccori Parfum 50 ml + Loción Perfumada 200 ml + Desodorante Perfumado 50 g'),
    ).toEqual(['Ccori Parfum 50 ml', 'Loción Perfumada 200 ml', 'Desodorante Perfumado 50 g']);
    expect(partesDelSet('Ohm Now Parfum')).toEqual([]);
  });
});
