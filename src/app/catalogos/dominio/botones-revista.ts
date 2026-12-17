import { CodigoCatalogo, ZonaCodigo } from './codigo-catalogo';

/**
 * Botones «Pedir» de la revista (D-119, parte F). La app del Cliente pone un botón sobre cada
 * producto, en la zona donde el servidor leyó su código, y junta los tonos de un mismo producto.
 * Aquí se agrupan igual para que el Vendedor vea lo mismo que el Cliente y pueda mover o quitar un
 * botón mal puesto. TypeScript puro: sin Angular ni PrimeNG.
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
  readonly codigos: readonly CodigoCatalogo[];
}

/** Un cambio de `PATCH /catalogos/{id}/zonas`: `zona: null` quita el botón. */
export interface CambioZona {
  readonly idCodigo: string;
  readonly zona: ZonaCodigo | null;
}

/** Igual que la app: «Labial – Rosa» (Yanbal) o «Brasier · Copa B · Talla M» (Leonisa). */
const SEPARADOR_OPCION = /\s+[–—-]\s+|\s+·\s+/;

export function nombreDelProducto(nombre: string): string {
  const separador = SEPARADOR_OPCION.exec(nombre);
  if (separador === null || separador.index === 0) return nombre;
  const opcion = nombre.slice(separador.index + separador[0].length).trim();
  return opcion === '' ? nombre : nombre.slice(0, separador.index).trim();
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

function zonaDe(codigo: CodigoCatalogo): ZonaCodigo | null {
  return esZonaCodigo(codigo.zona) ? codigo.zona : null;
}

export function unirZonas(zonas: readonly ZonaCodigo[]): ZonaCodigo {
  const x = Math.min(...zonas.map((z) => z.x));
  const y = Math.min(...zonas.map((z) => z.y));
  const derecha = Math.max(...zonas.map((z) => z.x + z.ancho));
  const abajo = Math.max(...zonas.map((z) => z.y + z.alto));
  return { x, y, ancho: derecha - x, alto: abajo - y };
}

/** Los botones de una página, de arriba abajo y de izquierda a derecha. */
export function botonesDePagina(codigos: readonly CodigoCatalogo[], pagina: number): BotonRevista[] {
  const grupos = new Map<string, CodigoCatalogo[]>();
  for (const codigo of codigos) {
    if (codigo.pagina !== pagina || codigo.precio === null || zonaDe(codigo) === null) continue;
    const clave = claveDeProducto(codigo);
    const grupo = grupos.get(clave);
    if (grupo) grupo.push(codigo);
    else grupos.set(clave, [codigo]);
  }
  return [...grupos.values()]
    .map((grupo) => {
      const ordenados = [...grupo].sort((a, b) => {
        const za = zonaDe(a) as ZonaCodigo;
        const zb = zonaDe(b) as ZonaCodigo;
        return za.y - zb.y || za.x - zb.x || a.codigo.localeCompare(b.codigo);
      });
      const [primero] = ordenados;
      return {
        id: `${pagina}:${primero.codigo}`,
        pagina,
        zona: unirZonas(ordenados.map((c) => zonaDe(c) as ZonaCodigo)),
        nombre: nombreDelProducto(primero.nombre),
        codigos: ordenados,
      };
    })
    .sort((a, b) => a.zona.y - b.zona.y || a.zona.x - b.zona.x);
}

/** Códigos con precio de la página que no tienen botón (se piden escribiendo el código). */
export function codigosSinBoton(codigos: readonly CodigoCatalogo[], pagina: number): CodigoCatalogo[] {
  return codigos.filter((c) => c.pagina === pagina && c.precio !== null && zonaDe(c) === null);
}

const redondear = (valor: number) => Math.round(valor * 100) / 100;

/**
 * Cuánto se puede mover el botón sin salirse de la página: el desplazamiento pedido, recortado
 * para que la zona de todos sus códigos quede dentro.
 */
export function desplazamientoPermitido(
  zona: ZonaCodigo,
  dx: number,
  dy: number,
): { readonly dx: number; readonly dy: number } {
  const limitar = (valor: number, minimo: number, maximo: number) =>
    Math.min(maximo, Math.max(minimo, Number.isFinite(valor) ? valor : 0));
  return {
    dx: limitar(dx, -zona.x, 100 - (zona.x + zona.ancho)),
    dy: limitar(dy, -zona.y, 100 - (zona.y + zona.alto)),
  };
}

/** Cambios para mover el botón: cada código se desplaza lo mismo y conserva su tamaño. */
export function cambiosParaMover(boton: BotonRevista, dx: number, dy: number): CambioZona[] {
  const permitido = desplazamientoPermitido(boton.zona, dx, dy);
  return boton.codigos.map((codigo) => {
    const zona = zonaDe(codigo) as ZonaCodigo;
    const x = Math.max(0, redondear(zona.x + permitido.dx));
    const y = Math.max(0, redondear(zona.y + permitido.dy));
    return {
      idCodigo: codigo.id,
      // Se recorta el último centésimo que el redondeo pudiera sacar de la página.
      zona: { x, y, ancho: Math.min(zona.ancho, redondear(100 - x)), alto: Math.min(zona.alto, redondear(100 - y)) },
    };
  });
}

/** Cambios para quitar el botón: sus códigos se quedan sin zona. */
export function cambiosParaQuitar(boton: BotonRevista): CambioZona[] {
  return boton.codigos.map((codigo) => ({ idCodigo: codigo.id, zona: null }));
}

/** Centro del botón en % de la página (como en la app: sin pegarse al borde). */
export function centroDelBoton(zona: ZonaCodigo): { readonly x: number; readonly y: number } {
  const limitar = (valor: number, margen: number) => Math.min(100 - margen, Math.max(margen, valor));
  return { x: limitar(zona.x + zona.ancho / 2, 6), y: limitar(zona.y + zona.alto / 2, 3) };
}
