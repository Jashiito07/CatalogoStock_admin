import { codigoPrueba } from '../pruebas/dobles-catalogos';
import {
  ALTO_PILDORA,
  ANCHO_PILDORA,
  botonesDePagina,
  cambiosParaMover,
  cambiosParaQuitar,
  codigosSinBoton,
  colocarBotones,
  puntoDelBoton,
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

  it('D-160: un código que también sale en esta página (D-138) tiene su botón, pero se ajusta en la suya', () => {
    const caja = codigoPrueba({
      id: 'c1',
      codigo: '60124',
      nombre: 'Caja Especial para 3 Jabones',
      precio: '1.00',
      precioNormal: null,
      pagina: 29,
      zona: zona(60, 40),
      ubicaciones: [{ pagina: 3, zona: zona(55, 60), recorte: zona(50, 50, 20, 20) }],
    });
    const [boton] = botonesDePagina([caja], 3);
    expect(boton).toMatchObject({ nombre: 'Caja Especial para 3 Jabones', editable: false, paginaPrincipal: 29 });
    expect(boton.codigos[0].zona).toEqual(zona(55, 60));
    expect(cambiosParaMover(boton, 5, 5)).toEqual([]);
    expect(cambiosParaQuitar(boton)).toEqual([]);
    expect(botonesDePagina([caja], 29)[0].editable).toBe(true);
  });

  it('D-160: el botón va sobre la foto del producto (como la app) y al moverlo se mueve la foto', () => {
    const conFoto = codigoPrueba({ ...perfume, recorte: zona(40, 10, 20, 30) });
    const [boton] = botonesDePagina([conFoto], 5);
    expect(puntoDelBoton(boton)).toEqual({ x: 50, y: 10 + 30 * 0.42 });
    expect(cambiosParaMover(boton, -5, 2)).toEqual([{ idCodigo: 'a3', recorte: zona(35, 12, 20, 30) }]);
  });

  it('D-160: dos botones nunca quedan uno encima del otro', () => {
    const a = codigoPrueba({ ...perfume, id: 'd1', codigo: '1', nombre: 'Uno', recorte: zona(40, 40, 20, 20) });
    const b = codigoPrueba({ ...perfume, id: 'd2', codigo: '2', nombre: 'Otro distinto', recorte: zona(41, 40, 20, 20) });
    const [p, q] = colocarBotones(botonesDePagina([a, b], 5));
    expect(Math.abs(p.x - q.x) >= ANCHO_PILDORA || Math.abs(p.y - q.y) >= ALTO_PILDORA).toBe(true);
  });
});
