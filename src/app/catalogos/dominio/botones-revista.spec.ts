import { codigoPrueba } from '../pruebas/dobles-catalogos';
import {
  botonesDePagina,
  cambiosParaMover,
  cambiosParaQuitar,
  codigosSinBoton,
  desplazamientoPermitido,
  esZonaCodigo,
  nombreDelProducto,
} from './botones-revista';

const zona = (x: number, y: number, ancho = 8, alto = 2.5) => ({ x, y, ancho, alto });

// Página 5: dos tonos de una base, un perfume, uno sin precio y uno sin zona.
const tono1 = codigoPrueba({ id: 'a1', codigo: '6232', nombre: 'Base en Polvo – Tono 1', precio: '19.50', precioNormal: '39.00', pagina: 5, zona: zona(30, 90) });
const tono2 = codigoPrueba({ id: 'a2', codigo: '6233', nombre: 'Base en Polvo – Tono 2', precio: '19.50', precioNormal: '39.00', pagina: 5, zona: zona(10, 90) });
const perfume = codigoPrueba({ id: 'a3', codigo: '2037', nombre: 'Ohm Now', precio: '39.00', precioNormal: null, pagina: 5, zona: zona(50, 20) });
const sinPrecio = codigoPrueba({ id: 'a4', codigo: '5054', nombre: 'Esmalte', precio: null, precioNormal: null, pagina: 5, zona: zona(70, 20) });
const sinZona = codigoPrueba({ id: 'a5', codigo: '7777', nombre: 'Crema', precio: '10.00', precioNormal: null, pagina: 5, zona: null });
const CODIGOS = [tono1, tono2, perfume, sinPrecio, sinZona];

describe('Botones de la revista en el panel (D-119, parte F)', () => {
  it('agrupa como la app: los tonos del mismo producto y precio en un botón; sin precio o sin zona, no', () => {
    const botones = botonesDePagina(CODIGOS, 5);
    expect(botones.map((b) => [b.nombre, b.codigos.map((c) => c.codigo)])).toEqual([
      ['Ohm Now', ['2037']],
      ['Base en Polvo', ['6233', '6232']],
    ]);
    expect(botones[1].zona).toEqual({ x: 10, y: 90, ancho: 28, alto: 2.5 });
    expect(botones[1].id).toBe('5:6233');
    expect(botonesDePagina(CODIGOS, 6)).toEqual([]);
    expect(codigosSinBoton(CODIGOS, 5).map((c) => c.codigo)).toEqual(['7777']);
  });

  it('las partes de un SET y la oferta 2x1 no se mezclan con el producto normal', () => {
    const set = codigoPrueba({ ...perfume, id: 'b1', codigo: '9001', combinacion: { grupo: 'g', parte: 1 } });
    const dosPorUno = codigoPrueba({ ...perfume, id: 'b2', codigo: '9002', advertencias: ['OFERTA_DOS_POR_UNO'] });
    expect(botonesDePagina([perfume, set, dosPorUno], 5)).toHaveLength(3);
  });

  it('mover desplaza todos los códigos del botón lo mismo, sin salir de la página', () => {
    const [, base] = botonesDePagina(CODIGOS, 5);
    expect(cambiosParaMover(base, 5, -40)).toEqual([
      { idCodigo: 'a2', zona: { x: 15, y: 50, ancho: 8, alto: 2.5 } },
      { idCodigo: 'a1', zona: { x: 35, y: 50, ancho: 8, alto: 2.5 } },
    ]);
    // A la derecha solo cabe hasta que el botón toca el borde (x 10 + 28 de ancho → 72 % más).
    const tope = cambiosParaMover(base, 500, 500);
    expect(tope.map((c) => c.zona)).toEqual([
      { x: 72, y: 97.5, ancho: 8, alto: 2.5 },
      { x: 92, y: 97.5, ancho: 8, alto: 2.5 },
    ]);
    expect(desplazamientoPermitido(base.zona, Number.NaN, -1000)).toEqual({ dx: 0, dy: -90 });
  });

  it('quitar deja sin zona a todos los códigos del botón', () => {
    const [, base] = botonesDePagina(CODIGOS, 5);
    expect(cambiosParaQuitar(base)).toEqual([
      { idCodigo: 'a2', zona: null },
      { idCodigo: 'a1', zona: null },
    ]);
  });

  it('separa el nombre del producto y valida zonas', () => {
    expect(nombreDelProducto('Brasier · Copa B · Talla M')).toBe('Brasier');
    expect(nombreDelProducto('Ohm Now')).toBe('Ohm Now');
    expect(esZonaCodigo(zona(1, 1))).toBe(true);
    expect(esZonaCodigo(zona(95, 1))).toBe(false);
    expect(esZonaCodigo({ x: '1', y: 1, ancho: 1, alto: 1 })).toBe(false);
    expect(esZonaCodigo(null)).toBe(false);
  });
});
