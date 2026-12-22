import { CodigoCatalogo, ZonaCodigo } from './codigo-catalogo';

/**
 * Botones «Pedir» de la revista (D-119, parte F; D-160). El Vendedor ve cada página **igual** que el
 * Cliente en la app: el botón va sobre la foto del producto (D-139), junta los tonos y las familias
 * de un producto, aparece en todas las páginas donde está el código (D-138) y nunca queda encima de
 * otro. Mismas reglas que `pedir-revista.ts` de la app. TypeScript puro: sin Angular ni PrimeNG.
 */

export type EstadoPaginas = 'PENDIENTE' | 'PROCESANDO' | 'LISTA' | 'FALLIDA';

/** Una página de `GET /catalogos/{id}/paginas`. */
export interface PaginaRevista {
  readonly numero: number;
  readonly url: string;
  readonly urlMiniatura: string;
}

export interface IndicePaginas {
  readonly estado: EstadoPaginas;
  readonly total: number | null;
  readonly paginas: readonly PaginaRevista[];
}

/** Un botón «Pedir» de una página con los códigos que reúne. */
export interface BotonRevista {
  /** `<página>:<primer código>`. */
  readonly id: string;
  readonly pagina: number;
  /** Lo que ocupan juntas las zonas de sus códigos, en % de la página. */
  readonly zona: ZonaCodigo;
  /** Nombre del producto sin el tono («Base en Polvo» de «Base en Polvo – Tono 1»). */
  readonly nombre: string;
  /**
   * Los códigos de esta página, con la zona y el recorte de esta página. D-169: también los que se
   * repiten aquí (su página principal es otra): su botón se mueve y se fija en cada página.
   */
  readonly codigos: readonly CodigoCatalogo[];
}

/** Un botón con el lugar (centro, en % de la página) donde lo dibuja la app. */
export interface BotonColocado {
  readonly boton: BotonRevista;
  readonly x: number;
  readonly y: number;
}

/** Un cambio de `PATCH /catalogos/{id}/zonas`: `zona: null` quita el botón; `recorte` mueve la foto. */
export interface CambioZona {
  readonly idCodigo: string;
  /** D-169: la página del botón (la principal del código u otra donde se repite). */
  readonly pagina: number;
  readonly zona?: ZonaCodigo | null;
  readonly recorte?: ZonaCodigo;
}

/** Igual que la app: «Labial – Rosa» (Yanbal) o «Brasier · Copa B · Talla M» (Leonisa). */
const SEPARADOR_OPCION = /\s+[–—-]\s+|\s+·\s+/;

function partesDelNombre(nombre: string): { producto: string; opcion: string | null } {
  const separador = SEPARADOR_OPCION.exec(nombre);
  if (separador === null || separador.index === 0) return { producto: nombre, opcion: null };
  const opcion = nombre.slice(separador.index + separador[0].length).trim();
  return opcion === '' ? { producto: nombre, opcion: null } : { producto: nombre.slice(0, separador.index).trim(), opcion };
}

export function nombreDelProducto(nombre: string): string {
  return partesDelNombre(nombre).producto;
}

/** Comprueba la zona que llega del servidor (las cuatro medidas dentro de la página). */
export function esZonaCodigo(valor: unknown): valor is ZonaCodigo {
  if (typeof valor !== 'object' || valor === null) return false;
  const z = valor as Record<string, unknown>;
  const medidas = [z['x'], z['y'], z['ancho'], z['alto']];
  if (!medidas.every((m) => typeof m === 'number' && Number.isFinite(m))) return false;
  const [x, y, ancho, alto] = medidas as number[];
  return x >= 0 && y >= 0 && ancho > 0 && alto > 0 && x + ancho <= 100.01 && y + alto <= 100.01;
}

const zonaDe = (codigo: CodigoCatalogo): ZonaCodigo | null => (esZonaCodigo(codigo.zona) ? codigo.zona : null);
const recorteDe = (codigo: CodigoCatalogo): ZonaCodigo | null => (esZonaCodigo(codigo.recorte) ? codigo.recorte : null);

/**
 * D-138: el código tal como está en `pagina`: el mismo si es su página principal; si aparece en
 * otra, con la zona y el recorte de esa página. `null` si no sale en ella.
 */
export function codigoEnPagina(codigo: CodigoCatalogo, pagina: number): CodigoCatalogo | null {
  if (codigo.pagina === pagina) return codigo;
  const otra = codigo.ubicaciones?.find((u) => u.pagina === pagina);
  // D-169: en cada página el botón tiene su propio lugar y queda fijo si el Vendedor lo movió allí.
  return otra ? { ...codigo, zona: otra.zona, recorte: otra.recorte, botonFijo: otra.botonFijo === true } : null;
}

/**
 * Mismos grupos que la app: mismo producto, precio, precio normal, oferta 2x1 y parte del SET.
 * Solo los códigos con precio tienen botón (el Cliente no recibe los demás, D-91).
 */
function claveDeProducto(codigo: CodigoCatalogo): string {
  return [
    nombreDelProducto(codigo.nombre),
    codigo.precio ?? '',
    codigo.precioNormal ?? '',
    codigo.advertencias.includes('OFERTA_DOS_POR_UNO') ? '2x1' : '',
    codigo.combinacion ? `${codigo.combinacion.grupo}/${codigo.combinacion.parte}` : '',
  ].join('|');
}

export function unirZonas(zonas: readonly ZonaCodigo[]): ZonaCodigo {
  const x = Math.min(...zonas.map((z) => z.x));
  const y = Math.min(...zonas.map((z) => z.y));
  const derecha = Math.max(...zonas.map((z) => z.x + z.ancho));
  const abajo = Math.max(...zonas.map((z) => z.y + z.alto));
  return { x, y, ancho: derecha - x, alto: abajo - y };
}

interface Grupo {
  nombre: string;
  codigos: CodigoCatalogo[];
}

/** Los botones de una página, de arriba abajo y de izquierda a derecha. */
export function botonesDePagina(codigos: readonly CodigoCatalogo[], pagina: number): BotonRevista[] {
  const grupos = new Map<string, Grupo>();
  for (const original of codigos) {
    if (original.precio === null) continue;
    const codigo = codigoEnPagina(original, pagina);
    if (codigo === null || zonaDe(codigo) === null) continue;
    const clave = claveDeProducto(codigo);
    const grupo = grupos.get(clave);
    if (grupo) grupo.codigos.push(codigo);
    else grupos.set(clave, { nombre: nombreDelProducto(codigo.nombre), codigos: [codigo] });
  }
  // D-164: un botón por producto distinto; solo los tonos, colores y tallas van juntos (D-156).
  return [...grupos.values()]
    .map((grupo): BotonRevista => {
      const ordenados = [...grupo.codigos].sort((a, b) => {
        const za = zonaDe(a) as ZonaCodigo;
        const zb = zonaDe(b) as ZonaCodigo;
        return za.y - zb.y || za.x - zb.x || a.codigo.localeCompare(b.codigo);
      });
      return {
        id: `${pagina}:${ordenados[0].codigo}`,
        pagina,
        zona: unirZonas(ordenados.map((c) => zonaDe(c) as ZonaCodigo)),
        nombre: grupo.nombre,
        codigos: ordenados,
      };
    })
    .sort((a, b) => a.zona.y - b.zona.y || a.zona.x - b.zona.x);
}

/** Códigos con precio de la página que no tienen botón (se piden escribiendo el código). */
export function codigosSinBoton(codigos: readonly CodigoCatalogo[], pagina: number): CodigoCatalogo[] {
  return codigos.filter((c) => c.pagina === pagina && c.precio !== null && zonaDe(c) === null);
}

/** Márgenes (en %) para que el botón no se salga de la página (los de la app). */
const MARGEN_X = 6;
const MARGEN_Y = 3;
/** D-139: el botón va un poco arriba del centro de la foto, sobre el producto (como la app). */
const ALTURA_EN_FOTO = 0.42;
/** Lo que ocupa la píldora en la página, en %: dos botones nunca se tapan (como la app). */
export const ANCHO_PILDORA = 13;
export const ALTO_PILDORA = 4.5;

const limitar = (valor: number, minimo: number, maximo: number) => Math.min(maximo, Math.max(minimo, valor));

/** Centro de una zona en % de la página, sin pegarse al borde. */
export function centroDelBoton(zona: ZonaCodigo): { readonly x: number; readonly y: number } {
  return {
    x: limitar(zona.x + zona.ancho / 2, MARGEN_X, 100 - MARGEN_X),
    y: limitar(zona.y + zona.alto / 2, MARGEN_Y, 100 - MARGEN_Y),
  };
}

/** Lo que se mueve al arrastrar: la foto del producto (recorte) o, si no tiene, donde está impreso. */
export function cajaDelBoton(boton: BotonRevista): ZonaCodigo {
  const fotos = boton.codigos.map(recorteDe).filter((r): r is ZonaCodigo => r !== null);
  return fotos.length > 0 ? fotos[0] : boton.zona;
}

/** D-139: dónde dibuja la app el botón: sobre la foto, o en medio de donde está impreso. */
export function puntoDelBoton(boton: BotonRevista, dx = 0, dy = 0): { readonly x: number; readonly y: number } {
  const foto = boton.codigos.map(recorteDe).find((r) => r !== null);
  if (!foto) return centroDelBoton({ ...boton.zona, x: boton.zona.x + dx, y: boton.zona.y + dy });
  return centroDelBoton({ x: foto.x + dx, y: foto.y + dy + foto.alto * ALTURA_EN_FOTO, ancho: foto.ancho, alto: 0 });
}

const chocan = (a: { x: number; y: number }, b: { x: number; y: number }) =>
  Math.abs(a.x - b.x) < ANCHO_PILDORA && Math.abs(a.y - b.y) < ALTO_PILDORA;

/** D-167: el Vendedor dejó este botón a mano. */
export const esBotonFijo = (boton: BotonRevista): boolean => boton.codigos.some((c) => c.botonFijo === true);

/**
 * Igual que la app: cada botón empieza sobre su foto y, si choca con uno ya puesto, prueba más
 * abajo, más arriba y a los lados hasta encontrar un sitio libre. D-167: los botones fijos (y el que
 * se está arrastrando) van primero, justo en su punto; los demás los esquivan.
 */
export function colocarBotones(
  botones: readonly BotonRevista[],
  arrastre: { readonly id: string; readonly dx: number; readonly dy: number } | null = null,
): BotonColocado[] {
  const puestos: BotonColocado[] = [];
  const movido = (boton: BotonRevista) => arrastre !== null && arrastre.id === boton.id;
  for (const boton of botones.filter((b) => movido(b) || esBotonFijo(b))) {
    // El que se está arrastrando va justo donde está el puntero.
    const punto = movido(boton) && arrastre !== null ? puntoDelBoton(boton, arrastre.dx, arrastre.dy) : puntoDelBoton(boton);
    puestos.push({ boton, ...punto });
  }
  for (const boton of botones.filter((b) => !movido(b) && !esBotonFijo(b))) {
    const base = puntoDelBoton(boton);
    const intentos: { x: number; y: number }[] = [base];
    for (let paso = 1; paso <= 12; paso++) {
      const dyPaso = paso * ALTO_PILDORA;
      const dxPaso = paso * (ANCHO_PILDORA / 2);
      intentos.push(
        { x: base.x, y: base.y + dyPaso },
        { x: base.x, y: base.y - dyPaso },
        { x: base.x + dxPaso, y: base.y },
        { x: base.x - dxPaso, y: base.y },
      );
    }
    const libre =
      intentos
        .map((p) => ({
          x: limitar(p.x, ANCHO_PILDORA / 2, 100 - ANCHO_PILDORA / 2),
          y: limitar(p.y, ALTO_PILDORA / 2, 100 - ALTO_PILDORA / 2),
        }))
        .find((p) => puestos.every((q) => !chocan(p, q))) ?? base;
    puestos.push({ boton, ...libre });
  }
  // En el orden de la página, como antes.
  return botones.map((boton) => puestos.find((p) => p.boton === boton) as BotonColocado);
}

const redondear = (valor: number) => Math.round(valor * 100) / 100;

/**
 * Cuánto se puede mover el botón sin salirse de la página: el desplazamiento pedido, recortado
 * para que su caja (foto o zona) quede dentro.
 */
export function desplazamientoPermitido(
  zona: ZonaCodigo,
  dx: number,
  dy: number,
): { readonly dx: number; readonly dy: number } {
  const seguro = (valor: number) => (Number.isFinite(valor) ? valor : 0);
  return {
    dx: limitar(seguro(dx), -zona.x, 100 - (zona.x + zona.ancho)),
    dy: limitar(seguro(dy), -zona.y, 100 - (zona.y + zona.alto)),
  };
}

function moverZona(zona: ZonaCodigo, dx: number, dy: number): ZonaCodigo {
  const x = Math.max(0, redondear(zona.x + dx));
  const y = Math.max(0, redondear(zona.y + dy));
  // Se recorta el último centésimo que el redondeo pudiera sacar de la página.
  return { x, y, ancho: Math.min(zona.ancho, redondear(100 - x)), alto: Math.min(zona.alto, redondear(100 - y)) };
}

/** Lado mínimo (en %) del recuadro de la foto cuando se achica junto a un borde. */
const LADO_MINIMO_FOTO = 8;

/**
 * D-163: hasta dónde llega el centro del botón al arrastrarlo: a cualquier lugar de la página
 * (sin salirse del margen), sin que lo frene el tamaño de la foto.
 */
export function destinoDelBoton(boton: BotonRevista, dx: number, dy: number): { readonly x: number; readonly y: number } {
  const seguro = (valor: number) => (Number.isFinite(valor) ? valor : 0);
  const base = puntoDelBoton(boton);
  return {
    x: limitar(base.x + seguro(dx), MARGEN_X, 100 - MARGEN_X),
    y: limitar(base.y + seguro(dy), MARGEN_Y, 100 - MARGEN_Y),
  };
}

/**
 * D-163: la foto que deja el botón justo en `destino`: del mismo tamaño si cabe; junto a un borde se
 * achica lo necesario (nunca se sale de la página). El botón va al centro y a 42 % del alto.
 */
export function fotoParaPunto(foto: ZonaCodigo, destino: { x: number; y: number }): ZonaCodigo {
  const ancho = Math.max(LADO_MINIMO_FOTO, Math.min(foto.ancho, 2 * destino.x, 2 * (100 - destino.x)));
  const alto = Math.max(
    LADO_MINIMO_FOTO,
    Math.min(foto.alto, destino.y / ALTURA_EN_FOTO, (100 - destino.y) / (1 - ALTURA_EN_FOTO)),
  );
  const x = limitar(destino.x - ancho / 2, 0, 100 - ancho);
  const y = limitar(destino.y - alto * ALTURA_EN_FOTO, 0, 100 - alto);
  return { x: redondear(x), y: redondear(y), ancho: redondear(ancho), alto: redondear(alto) };
}

/**
 * D-160/D-163: cambios para mover el botón a donde lo soltó el Vendedor. Como la app lo pone sobre
 * la foto, se mueve la foto (el recorte) de cada código para que el botón quede ahí; si un código no
 * tiene foto, se desplaza su zona.
 */
export function cambiosParaMover(boton: BotonRevista, dx: number, dy: number): CambioZona[] {
  const base = puntoDelBoton(boton);
  const destino = destinoDelBoton(boton, dx, dy);
  const permitido = desplazamientoPermitido(boton.zona, destino.x - base.x, destino.y - base.y);
  return boton.codigos.map((codigo) => {
    const recorte = recorteDe(codigo);
    const pagina = boton.pagina;
    if (recorte) return { idCodigo: codigo.id, pagina, recorte: fotoParaPunto(recorte, destino) };
    return { idCodigo: codigo.id, pagina, zona: moverZona(zonaDe(codigo) as ZonaCodigo, permitido.dx, permitido.dy) };
  });
}

/** D-181: la otra página de la revista abierta (2-3, 4-5…); `null` si va sola (portada o última). */
export function paginaDeEnfrente(pagina: number, total: number): number | null {
  const otra = pagina % 2 === 0 ? pagina + 1 : pagina - 1;
  return otra >= 1 && otra <= total ? otra : null;
}

/** D-181: ¿alguno de estos códigos ya tiene botón en esa página? (repetirlo lo movería de su sitio). */
export function tieneBotonEn(codigos: readonly CodigoCatalogo[], pagina: number): boolean {
  return botonesDePagina(codigos, pagina).length > 0;
}

/** D-181: donde aparece el botón recién puesto en la otra página, listo para arrastrarlo a su producto. */
const LUGAR_INICIAL: ZonaCodigo = { x: 35, y: 33.2, ancho: 30, alto: 40 };

/** D-181: cambios para poner el mismo botón también en la página de enfrente. */
export function cambiosParaRepetir(boton: BotonRevista, pagina: number): CambioZona[] {
  return boton.codigos.map((codigo) => ({ idCodigo: codigo.id, pagina, zona: LUGAR_INICIAL, recorte: LUGAR_INICIAL }));
}

/** Cambios para quitar el botón: sus códigos se quedan sin zona. */
export function cambiosParaQuitar(boton: BotonRevista): CambioZona[] {
  return boton.codigos.map((codigo) => ({ idCodigo: codigo.id, pagina: boton.pagina, zona: null }));
}
