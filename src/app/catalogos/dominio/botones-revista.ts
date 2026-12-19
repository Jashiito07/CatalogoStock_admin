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
  /** Los códigos de esta página, con la zona y el recorte de esta página. */
  readonly codigos: readonly CodigoCatalogo[];
  /**
   * D-160: se puede mover o quitar desde aquí: todos sus códigos tienen esta página como principal.
   * Un código que también sale en otra página (resumen de ofertas, D-138) se ajusta en la suya.
   */
  readonly editable: boolean;
  /** Si no es editable, la página principal donde se ajusta. */
  readonly paginaPrincipal: number | null;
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
  return otra ? { ...codigo, zona: otra.zona, recorte: otra.recorte } : null;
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

const PALABRAS_FAMILIA = 2;
const SIN_NOMBRE = /^sin nombre\b/i;

function prefijoComun(a: readonly string[], b: readonly string[]): number {
  let n = 0;
  while (n < a.length && n < b.length && a[n].toLocaleLowerCase('es') === b[n].toLocaleLowerCase('es')) n++;
  return n;
}

function esUnible(grupo: Grupo): boolean {
  return grupo.codigos.every(
    (c) =>
      partesDelNombre(c.nombre).opcion === null &&
      !c.combinacion &&
      !c.advertencias.includes('OFERTA_DOS_POR_UNO') &&
      !SIN_NOMBRE.test(c.nombre),
  );
}

/** Igual que la app: productos de la página con el mismo precio y nombre que empieza igual van juntos. */
function unirFamilias(grupos: readonly Grupo[]): Grupo[] {
  const resultado: Grupo[] = [];
  for (const grupo of grupos) {
    const familia = esUnible(grupo)
      ? resultado.find((f) => {
          if (!esUnible(f) || f.codigos[0].precio !== grupo.codigos[0].precio) return false;
          return prefijoComun(f.nombre.split(/\s+/), grupo.nombre.split(/\s+/)) >= PALABRAS_FAMILIA;
        })
      : undefined;
    if (familia) {
      const palabras = familia.nombre.split(/\s+/);
      familia.nombre = palabras.slice(0, prefijoComun(palabras, grupo.nombre.split(/\s+/))).join(' ');
      familia.codigos.push(...grupo.codigos);
    } else {
      resultado.push({ nombre: grupo.nombre, codigos: [...grupo.codigos] });
    }
  }
  return resultado;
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
  return unirFamilias([...grupos.values()])
    .map((grupo): BotonRevista => {
      const ordenados = [...grupo.codigos].sort((a, b) => {
        const za = zonaDe(a) as ZonaCodigo;
        const zb = zonaDe(b) as ZonaCodigo;
        return za.y - zb.y || za.x - zb.x || a.codigo.localeCompare(b.codigo);
      });
      const ajena = ordenados.find((c) => c.pagina !== pagina);
      return {
        id: `${pagina}:${ordenados[0].codigo}`,
        pagina,
        zona: unirZonas(ordenados.map((c) => zonaDe(c) as ZonaCodigo)),
        nombre: grupo.nombre,
        codigos: ordenados,
        editable: ajena === undefined,
        paginaPrincipal: ajena?.pagina ?? null,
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

/**
 * Igual que la app: cada botón empieza sobre su foto y, si choca con uno ya puesto, prueba más
 * abajo, más arriba y a los lados hasta encontrar un sitio libre.
 */
export function colocarBotones(
  botones: readonly BotonRevista[],
  arrastre: { readonly id: string; readonly dx: number; readonly dy: number } | null = null,
): BotonColocado[] {
  const puestos: BotonColocado[] = [];
  for (const boton of botones) {
    const movido = arrastre !== null && arrastre.id === boton.id;
    const base = movido ? puntoDelBoton(boton, arrastre.dx, arrastre.dy) : puntoDelBoton(boton);
    // El que se está arrastrando va justo donde está el puntero.
    if (movido) {
      puestos.push({ boton, ...base });
      continue;
    }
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
  return puestos;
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

/**
 * D-160: cambios para mover el botón. Como la app lo pone sobre la foto, se mueve la foto (el
 * recorte) de cada código; si un código no tiene foto, su zona. Todos se desplazan lo mismo.
 */
export function cambiosParaMover(boton: BotonRevista, dx: number, dy: number): CambioZona[] {
  if (!boton.editable) return [];
  const permitido = desplazamientoPermitido(cajaDelBoton(boton), dx, dy);
  return boton.codigos.map((codigo) => {
    const recorte = recorteDe(codigo);
    if (recorte) return { idCodigo: codigo.id, recorte: moverZona(recorte, permitido.dx, permitido.dy) };
    return { idCodigo: codigo.id, zona: moverZona(zonaDe(codigo) as ZonaCodigo, permitido.dx, permitido.dy) };
  });
}

/** Cambios para quitar el botón: sus códigos se quedan sin zona. */
export function cambiosParaQuitar(boton: BotonRevista): CambioZona[] {
  if (!boton.editable) return [];
  return boton.codigos.map((codigo) => ({ idCodigo: codigo.id, zona: null }));
}
