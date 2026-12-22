import { Dinero } from '../../compartido/dominio/dinero';

/**
 * Índice de códigos del PDF de una campaña para el pedido por encargo (D-91 a D-93;
 * docs/contrato-api/catalogos.md, «Índice de códigos»). El servidor lee el PDF al publicarlo;
 * el Vendedor revisa aquí lo que salió dudoso y completa los precios que faltan.
 * TypeScript puro: sin Angular ni PrimeNG.
 */

/** Cómo va la lectura del PDF de un catálogo. */
export type EstadoLectura = 'PENDIENTE' | 'PROCESANDO' | 'LISTA' | 'FALLIDA';

export interface LecturaCatalogo {
  readonly estado: EstadoLectura;
  /** Códigos del índice. */
  readonly codigos: number;
  /** Códigos que todavía no se pueden pedir porque no tienen precio. */
  readonly sinPrecio: number;
}

/** Un código como lo ve el Vendedor. */
export interface CodigoCatalogo {
  readonly id: string;
  readonly codigo: string;
  readonly nombre: string;
  /** D-153: descripción breve que ve el Cliente (del catálogo o escrita por el Vendedor). */
  readonly descripcion?: string | null;
  /** Precio que paga el Cliente (el de oferta si hay, D-93); `null` si no se pudo leer. */
  readonly precio: string | null;
  /** Precio normal, solo de referencia; `null` si no hay oferta. */
  readonly precioNormal: string | null;
  readonly pagina: number;
  readonly advertencias: readonly string[];
  /** Ya lo revisó o corrigió el Vendedor. */
  readonly corregido: boolean;
  /** D-111: parte 1 o 2 de un SET de combinación; `null` si es un producto normal. */
  readonly combinacion?: { readonly grupo: string; readonly parte: 1 | 2 } | null;
  /** D-119: dónde está impreso en su página, en % (botón «Pedir» de la revista); `null` sin zona. */
  readonly zona?: ZonaCodigo | null;
  /** D-139: el recuadro de la foto del producto en su página; ahí pone la app el botón «Pedir». */
  readonly recorte?: ZonaCodigo | null;
  /** D-138: otras páginas donde aparece, con su zona y recorte (la app pone botón en todas). */
  readonly ubicaciones?: readonly UbicacionCodigo[];
  /** D-167: el Vendedor movió el botón a mano: se queda donde lo dejó. */
  readonly botonFijo?: boolean;
  /** D-187: ruta pública de la foto que subió el Vendedor; `null` = la app usa el recorte de la página. */
  readonly foto?: string | null;
}

/** D-138: otra página donde aparece un código. */
export interface UbicacionCodigo {
  readonly pagina: number;
  readonly zona: ZonaCodigo | null;
  readonly recorte: ZonaCodigo | null;
  /** D-169: el Vendedor movió el botón en esta página; ausente si no. */
  readonly botonFijo?: boolean;
}

/** Rectángulo en porcentaje de la página (0 a 100), con el origen arriba a la izquierda. */
export interface ZonaCodigo {
  readonly x: number;
  readonly y: number;
  readonly ancho: number;
  readonly alto: number;
}

export interface IndiceCodigos {
  readonly catalogo: { readonly id: string; readonly marcaId: string; readonly estadoLectura: EstadoLectura };
  readonly elementos: readonly CodigoCatalogo[];
}

/** Cuerpo parcial del PATCH: `precioNormal: null` quita la oferta; vacío marca como revisado. */
export interface CambiosCodigo {
  readonly nombre?: string;
  readonly precio?: string;
  readonly precioNormal?: string | null;
  /** D-153: `null` la quita. */
  readonly descripcion?: string | null;
}

// ── Lectura ─────────────────────────────────────────────────────────────────────────────

/** `true` mientras el servidor no terminó de leer el PDF. */
export function lecturaEnCurso(lectura: LecturaCatalogo | undefined): boolean {
  return lectura?.estado === 'PENDIENTE' || lectura?.estado === 'PROCESANDO';
}

/** Texto corto para la tabla de catálogos. */
export function textoLectura(lectura: LecturaCatalogo | undefined): string {
  switch (lectura?.estado) {
    case undefined:
      return 'Sin lectura';
    case 'PENDIENTE':
    case 'PROCESANDO':
      return 'Leyendo códigos…';
    case 'FALLIDA':
      return 'No se pudieron leer los códigos';
    case 'LISTA':
      return lectura.sinPrecio === 0
        ? `${lectura.codigos} códigos`
        : `${lectura.codigos} códigos · ${lectura.sinPrecio} sin precio`;
  }
}

// ── Avisos ──────────────────────────────────────────────────────────────────────────────

const ETIQUETAS_ADVERTENCIA: Readonly<Record<string, string>> = {
  SIN_PRECIO: 'Sin precio',
  SIN_CODIGO: 'Sin código',
  PRECIO_HEREDADO: 'Precio tomado del producto vecino',
  PRECIO_COMPARTIDO: 'Precio compartido de la oferta',
  OFERTA_DOS_POR_UNO: 'Producto en oferta 2x1 (cualquier combinación es posible)',
  SET_COMBINACION: 'Parte de un SET de combinación: se pide junto con la otra parte',
  NOMBRE_DUDOSO: 'Nombre dudoso',
  CODIGO_REPETIDO: 'Código repetido en el PDF',
  VARIAS_REFERENCIAS: 'Varias referencias (van en la descripción)',
};

/**
 * Avisos informativos que no piden revisar nada: la oferta, el código repetido (el mismo
 * producto suele salir en el índice y en su página) y el precio compartido de una oferta
 * «c/u» o de la única oferta de la página (D-104, D-105: se puede pedir de inmediato).
 */
const INFORMATIVAS: ReadonlySet<string> = new Set([
  'PRECIO_EN_OFERTA',
  'CODIGO_REPETIDO',
  // D-159: igual que en el backend, solo avisa que el producto tiene varias referencias (Leonisa).
  'VARIAS_REFERENCIAS',
  'PRECIO_COMPARTIDO',
  'OFERTA_DOS_POR_UNO',
  'SET_COMBINACION',
]);

/** Avisos informativos que igual se muestran en la tabla, para que el Vendedor los vea. */
const VISIBLES: ReadonlySet<string> = new Set([
  'VARIAS_REFERENCIAS',
  'PRECIO_COMPARTIDO',
  'OFERTA_DOS_POR_UNO',
  'SET_COMBINACION',
]);

/** Avisos informativos visibles (no piden revisión), con su texto en español. */
export function notasDe(codigo: CodigoCatalogo): readonly string[] {
  return codigo.advertencias
    .filter((a) => VISIBLES.has(a))
    .map((a) => ETIQUETAS_ADVERTENCIA[a] ?? a);
}

/** «Set: A + B + C» (D-103): las partes del set, para mostrarlas en lista; vacío si no es set. */
export function partesDelSet(nombre: string): readonly string[] {
  return nombre.startsWith('Set: ')
    ? nombre.slice('Set: '.length).split(' + ').map((p) => p.trim()).filter((p) => p !== '')
    : [];
}

/** Avisos que piden revisar el código, con su texto en español (los informativos no salen). */
export function avisosDe(codigo: CodigoCatalogo): readonly string[] {
  return codigo.advertencias
    .filter((a) => !INFORMATIVAS.has(a))
    .map((a) => ETIQUETAS_ADVERTENCIA[a] ?? a);
}

/** Pide revisión: no tiene precio, o tiene avisos y el Vendedor todavía no lo revisó. */
export function porRevisar(codigo: CodigoCatalogo): boolean {
  return codigo.precio === null || (!codigo.corregido && avisosDe(codigo).length > 0);
}

export type FiltroCodigos = 'POR_REVISAR' | 'SIN_PRECIO' | 'TODOS';

export const OPCIONES_FILTRO: readonly { readonly valor: FiltroCodigos; readonly etiqueta: string }[] = [
  { valor: 'POR_REVISAR', etiqueta: 'Por revisar' },
  { valor: 'SIN_PRECIO', etiqueta: 'Sin precio' },
  { valor: 'TODOS', etiqueta: 'Todos' },
];

/** Sin tildes ni mayúsculas, para buscar por nombre. */
function plano(texto: string): string {
  return texto.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();
}

/** Aplica el filtro y la búsqueda por código o nombre. */
export function filtrarCodigos(
  codigos: readonly CodigoCatalogo[],
  filtro: FiltroCodigos,
  busqueda: string,
): CodigoCatalogo[] {
  const texto = plano(busqueda.trim());
  const textoCodigo = busqueda.replace(/\s+/g, '').toUpperCase();
  return codigos.filter((c) => {
    if (filtro === 'POR_REVISAR' && !porRevisar(c)) {
      return false;
    }
    if (filtro === 'SIN_PRECIO' && c.precio !== null) {
      return false;
    }
    return texto === '' || c.codigo.includes(textoCodigo) || plano(c.nombre).includes(texto);
  });
}

export interface ResumenCodigos {
  readonly total: number;
  readonly sinPrecio: number;
  readonly porRevisar: number;
}

export function resumirCodigos(codigos: readonly CodigoCatalogo[]): ResumenCodigos {
  return {
    total: codigos.length,
    sinPrecio: codigos.filter((c) => c.precio === null).length,
    porRevisar: codigos.filter(porRevisar).length,
  };
}

// ── Formulario de corrección ────────────────────────────────────────────────────────────

export const NOMBRE_CODIGO_MINIMO = 2;
export const NOMBRE_CODIGO_MAXIMO = 160;
const PATRON_PRECIO = /^\d{1,5}(\.\d{1,2})?$/;

/** Sin espacios y con punto decimal (en Ecuador se suele escribir `12,50`). */
export function normalizarPrecioCodigo(texto: string): string {
  return texto.trim().replace(',', '.');
}

export function validarNombreCodigo(nombre: string): string | null {
  const largo = nombre.trim().replace(/\s+/g, ' ').length;
  if (largo < NOMBRE_CODIGO_MINIMO || largo > NOMBRE_CODIGO_MAXIMO) {
    return `El nombre debe tener de ${NOMBRE_CODIGO_MINIMO} a ${NOMBRE_CODIGO_MAXIMO} caracteres.`;
  }
  return null;
}

/** `null` si es un precio válido (0.01 a 99999.99, hasta 2 decimales). */
export function validarPrecioCodigo(texto: string): string | null {
  const precio = normalizarPrecioCodigo(texto);
  if (precio === '') {
    return 'Escribe el precio que paga tu cliente.';
  }
  if (!PATRON_PRECIO.test(precio)) {
    return 'El precio debe ser un monto con hasta 2 decimales, por ejemplo 12.50.';
  }
  return Dinero.desdeTexto(precio).esCero() ? 'El precio debe ser mayor que cero.' : null;
}

/** Precio normal opcional: vacío = sin oferta; si se escribe, debe ser mayor que el precio. */
export function validarPrecioNormal(texto: string, precio: string): string | null {
  const normal = normalizarPrecioCodigo(texto);
  if (normal === '') {
    return null;
  }
  const error = validarPrecioCodigo(normal);
  if (error !== null) {
    return error.replace('el precio que paga tu cliente', 'el precio normal');
  }
  if (validarPrecioCodigo(precio) !== null) {
    return null;
  }
  const centavosNormal = Dinero.desdeTexto(normal).centavos;
  const centavosPrecio = Dinero.desdeTexto(normalizarPrecioCodigo(precio)).centavos;
  return centavosNormal > centavosPrecio
    ? null
    : 'El precio normal debe ser mayor que el precio de oferta. Déjalo vacío si no hay oferta.';
}

/** Texto exacto con 2 decimales para la API (`"12,5"` → `"12.50"`). */
export function precioCodigoParaApi(texto: string): string {
  return Dinero.desdeTexto(normalizarPrecioCodigo(texto)).aTexto();
}

/** D-153: largo máximo de la descripción breve (igual que en el servidor). */
export const DESCRIPCION_CODIGO_MAXIMA = 300;

/** D-153: la descripción no puede pasar de 300 caracteres; vacía está bien (se quita). */
export function validarDescripcionCodigo(texto: string): string | null {
  return [...texto.trim()].length > DESCRIPCION_CODIGO_MAXIMA
    ? `La descripción debe tener como máximo ${DESCRIPCION_CODIGO_MAXIMA} caracteres.`
    : null;
}

/** Solo los campos que cambiaron; un cuerpo vacío marca el código como revisado. */
export function cambiosDeCodigo(
  actual: CodigoCatalogo,
  formulario: {
    readonly nombre: string;
    readonly precio: string;
    readonly precioNormal: string;
    readonly descripcion?: string;
  },
): CambiosCodigo {
  const cambios: {
    nombre?: string;
    precio?: string;
    precioNormal?: string | null;
    descripcion?: string | null;
  } = {};
  if (formulario.descripcion !== undefined) {
    const texto = formulario.descripcion.trim().replace(/\s+/g, ' ');
    const descripcion = texto === '' ? null : texto;
    if (descripcion !== (actual.descripcion ?? null)) {
      cambios.descripcion = descripcion;
    }
  }
  const nombre = formulario.nombre.trim().replace(/\s+/g, ' ');
  if (nombre !== actual.nombre) {
    cambios.nombre = nombre;
  }
  const precio = precioCodigoParaApi(formulario.precio);
  if (precio !== actual.precio) {
    cambios.precio = precio;
  }
  const normal =
    normalizarPrecioCodigo(formulario.precioNormal) === ''
      ? null
      : precioCodigoParaApi(formulario.precioNormal);
  if (normal !== actual.precioNormal) {
    cambios.precioNormal = normal;
  }
  return cambios;
}

/** Precio para mostrar (`"39.00"` → `$39.00`); sin precio, una raya. */
export function formatearPrecioCodigo(precio: string | null): string {
  return precio === null ? '—' : `$${Dinero.desdeTexto(precio).aTexto()}`;
}
