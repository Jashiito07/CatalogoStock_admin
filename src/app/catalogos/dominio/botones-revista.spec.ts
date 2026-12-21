import { codigoPrueba } from '../pruebas/dobles-catalogos';
import {
  ALTO_PILDORA,
  ANCHO_PILDORA,
  botonesDePagina,
  cambiosParaMover,
  cambiosParaQuitar,
  codigosSinBoton,
  colocarBotones,
  esBotonFijo,
  destinoDelBoton,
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
      { idCodigo: 'a2', pagina: 5, zona: { x: 15, y: 50, ancho: 8, alto: 2.5 } },
      { idCodigo: 'a1', pagina: 5, zona: { x: 35, y: 50, ancho: 8, alto: 2.5 } },
    ]);
    // A la derecha solo cabe hasta que el botón toca el borde (x 10 + 28 de ancho → 72 % más); abajo,
    // hasta el margen del botón (D-163: el centro no baja de 97 %).
    const tope = cambiosParaMover(base, 500, 500);
    expect(tope.map((c) => c.zona)).toEqual([
      { x: 72, y: 95.75, ancho: 8, alto: 2.5 },
      { x: 92, y: 95.75, ancho: 8, alto: 2.5 },
    ]);
    expect(desplazamientoPermitido(base.zona, Number.NaN, -1000)).toEqual({ dx: 0, dy: -90 });
  });

  it('quitar deja sin zona a todos los códigos del botón', () => {
    const [, base] = botonesDePagina(CODIGOS, 5);
    expect(cambiosParaQuitar(base)).toEqual([
      { idCodigo: 'a2', pagina: 5, zona: null },
      { idCodigo: 'a1', pagina: 5, zona: null },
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

  it('D-169: un código que se repite en esta página (D-138) tiene su botón y se mueve y se fija aquí', () => {
    const caja = codigoPrueba({
      id: 'c1',
      codigo: '60124',
      nombre: 'Caja Especial para 3 Jabones',
      precio: '1.00',
      precioNormal: null,
      pagina: 29,
      zona: zona(60, 40),
      botonFijo: true,
      ubicaciones: [{ pagina: 3, zona: zona(55, 60), recorte: null }],
    });
    const [boton] = botonesDePagina([caja], 3);
    expect(boton.nombre).toBe('Caja Especial para 3 Jabones');
    expect(boton.codigos[0].zona).toEqual(zona(55, 60));
    // El fijo de la página principal no cuenta en esta: aquí aún se acomoda solo.
    expect(esBotonFijo(boton)).toBe(false);
    expect(cambiosParaMover(boton, 5, 5)).toEqual([{ idCodigo: 'c1', pagina: 3, zona: zona(60, 65) }]);
    expect(cambiosParaQuitar(boton)).toEqual([{ idCodigo: 'c1', pagina: 3, zona: null }]);
    const fijada = codigoPrueba({ ...caja, ubicaciones: [{ pagina: 3, zona: zona(55, 60), recorte: null, botonFijo: true }] });
    expect(esBotonFijo(botonesDePagina([fijada], 3)[0])).toBe(true);
  });

  it('D-160: el botón va sobre la foto del producto (como la app) y al moverlo se mueve la foto', () => {
    const conFoto = codigoPrueba({ ...perfume, recorte: zona(40, 10, 20, 30) });
    const [boton] = botonesDePagina([conFoto], 5);
    expect(puntoDelBoton(boton)).toEqual({ x: 50, y: 10 + 30 * 0.42 });
    expect(cambiosParaMover(boton, -5, 2)).toEqual([{ idCodigo: 'a3', pagina: 5, recorte: zona(35, 12, 20, 30) }]);
  });

  it('D-163: el botón se mueve a cualquier lugar de la página aunque su foto sea grande o toque un borde', () => {
    // Foto ancha pegada al borde izquierdo (C13 p. 2): antes no se podía mover de lado.
    const pegada = codigoPrueba({ ...perfume, recorte: zona(0, 0, 60, 40) });
    const [boton] = botonesDePagina([pegada], 5);
    const base = puntoDelBoton(boton);
    const [cambio] = cambiosParaMover(boton, 50 - base.x + 30, 60);
    const destino = destinoDelBoton(boton, 50 - base.x + 30, 60);
    expect(destino.x).toBeCloseTo(80, 5);
    // La foto se achica junto al borde para que el botón quede donde se soltó, sin salirse de la página.
    const nueva = cambio.recorte!;
    expect(nueva.x + nueva.ancho).toBeLessThanOrEqual(100);
    expect(nueva.y + nueva.alto).toBeLessThanOrEqual(100);
    const [movido] = botonesDePagina([codigoPrueba({ ...pegada, recorte: nueva })], 5);
    expect(puntoDelBoton(movido).x).toBeCloseTo(destino.x, 1);
    expect(puntoDelBoton(movido).y).toBeCloseTo(destino.y, 1);
  });

  it('D-160: dos botones nunca quedan uno encima del otro', () => {
    const a = codigoPrueba({ ...perfume, id: 'd1', codigo: '1', nombre: 'Uno', recorte: zona(40, 40, 20, 20) });
    const b = codigoPrueba({ ...perfume, id: 'd2', codigo: '2', nombre: 'Otro distinto', recorte: zona(41, 40, 20, 20) });
    const [p, q] = colocarBotones(botonesDePagina([a, b], 5));
    expect(Math.abs(p.x - q.x) >= ANCHO_PILDORA || Math.abs(p.y - q.y) >= ALTO_PILDORA).toBe(true);
  });

  it('D-164: productos distintos llevan cada uno su botón aunque su nombre se parezca (Te Deseo)', () => {
    const felicidad = codigoPrueba({ ...perfume, id: 'e1', codigo: '907', nombre: 'Te Deseo Felicidad', precio: '11.50' });
    const ilusion = codigoPrueba({ ...perfume, id: 'e2', codigo: '905', nombre: 'Te Deseo Ilusión', precio: '11.50', zona: zona(70, 40) });
    const botones = botonesDePagina([felicidad, ilusion], 5);
    expect(botones.map((b) => [b.nombre, b.codigos.length])).toEqual([
      ['Te Deseo Felicidad', 1],
      ['Te Deseo Ilusión', 1],
    ]);
  });

  it('D-167: el botón fijo se queda donde lo dejó el Vendedor y el otro lo esquiva', () => {
    const aretes = codigoPrueba({ ...perfume, id: 'f1', codigo: '1', nombre: 'Aretes Brilia', precio: '20.00', zona: zona(46, 80) });
    const collar = codigoPrueba({ ...perfume, id: 'f2', codigo: '2', nombre: 'Collar Brilia', precio: '38.00', zona: zona(47, 81), botonFijo: true });
    const botones = botonesDePagina([aretes, collar], 5);
    const colocados = colocarBotones(botones);
    const fijo = colocados.find((c) => c.boton.nombre === 'Collar Brilia')!;
    const libre = colocados.find((c) => c.boton.nombre === 'Aretes Brilia')!;
    expect({ x: fijo.x, y: fijo.y }).toEqual(puntoDelBoton(fijo.boton));
    expect({ x: libre.x, y: libre.y }).not.toEqual(puntoDelBoton(libre.boton));
    expect(esBotonFijo(fijo.boton)).toBe(true);
  });
});
