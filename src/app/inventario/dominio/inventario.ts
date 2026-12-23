/**
 * Inventario del Vendedor (F3: RF-INV-01 a RF-INV-05, D-74 a D-76;
 * docs/contrato-api/inventario.md). Capa de dominio: TypeScript puro, sin Angular.
 */

export type Disponibilidad = 'DISPONIBLE' | 'AGOTADO' | 'PENDIENTE_REPOSICION';

/** Estado de la lista: `SIN_REGISTRAR` es un producto sin stock registrado (D-74). */
export type EstadoInventario = 'SIN_REGISTRAR' | Disponibilidad;

/** Motivos de un ajuste (D-76). */
export type MotivoAjuste = 'REPOSICION' | 'CORRECCION_CONTEO' | 'DANADO_VENCIDO' | 'OTRO';
/** F6 / D-118: movimientos que deja un pedido (no se eligen a mano). */
export type MotivoMovimiento = MotivoAjuste | 'RESERVA_PEDIDO' | 'LIBERACION_PEDIDO';

export interface MarcaInventario {
  readonly id: string;
  readonly nombre: string;
  readonly color: string;
}

export interface Existencia {
  readonly producto: {
    readonly id: string;
    readonly codigo: string | null;
    readonly nombre: string;
    readonly marca: MarcaInventario;
  };
  /** `null`: «sin registrar». */
  readonly cantidad: number | null;
  readonly pendienteReposicion: boolean;
  /** `AAAA-MM-DD` o `null`. */
  readonly fechaReposicion: string | null;
  readonly disponibilidad: Disponibilidad;
  /** `true` desde que se registró el stock: la disponibilidad se calcula sola. */
  readonly automatica: boolean;
  readonly actualizadoEn: string | null;
}

export interface ResumenInventario {
  readonly sinRegistrar: number;
  readonly disponibles: number;
  readonly agotados: number;
  readonly pendientes: number;
}

export interface PaginaInventario {
  readonly elementos: readonly Existencia[];
  readonly pagina: number;
  readonly tamanio: number;
  readonly total: number;
  readonly resumen: ResumenInventario;
}

export interface ConsultaInventario {
  readonly pagina: number;
  readonly tamanio: number;
  readonly busqueda?: string;
  readonly marcaId?: string;
  readonly estado?: EstadoInventario;
}

export interface Movimiento {
  readonly id: string;
  readonly cantidadAnterior: number | null;
  readonly cantidadNueva: number;
  readonly motivo: MotivoMovimiento;
  readonly nota: string | null;
  readonly usuario: { readonly id: string; readonly nombre: string };
  readonly creadoEn: string;
}

export interface PaginaMovimientos {
  readonly elementos: readonly Movimiento[];
  readonly pagina: number;
  readonly tamanio: number;
  readonly total: number;
}

/** Cuerpo de `PUT /inventario/{idProducto}`. */
export interface AjusteStock {
  readonly cantidad: number;
  /** La que se veía al ajustar (`null`: sin registrar); si cambió, el servidor avisa (PAN-01). */
  readonly cantidadVista: number | null;
  readonly motivo: MotivoAjuste;
  readonly nota?: string;
}

/** Cuerpo de `PATCH /inventario/{idProducto}/reposicion`. */
export interface Reposicion {
  readonly pendiente: boolean;
  readonly fecha?: string | null;
}

export const TAMANIO_PAGINA_INVENTARIO = 20;
export const TAMANIO_PAGINA_MOVIMIENTOS = 10;
export const BUSQUEDA_MAXIMA = 100;
export const CANTIDAD_MAXIMA = 99_999;
export const NOTA_MINIMA = 3;
export const NOTA_MAXIMA = 200;

// ── Etiquetas ─────────────────────────────────────────────────────────────────────────

export interface Opcion<T> {
  readonly valor: T;
  readonly etiqueta: string;
}

export const OPCIONES_ESTADO: readonly Opcion<EstadoInventario | 'TODOS'>[] = [
  { valor: 'TODOS', etiqueta: 'Todos' },
  { valor: 'SIN_REGISTRAR', etiqueta: 'Sin registrar' },
  { valor: 'DISPONIBLE', etiqueta: 'Disponible' },
  { valor: 'AGOTADO', etiqueta: 'Agotado' },
  { valor: 'PENDIENTE_REPOSICION', etiqueta: 'Pendiente de reposición' },
];

/** Opción del combo «Motivo» con una línea de ayuda en palabras simples (D-145). */
export interface OpcionMotivo extends Opcion<MotivoAjuste> {
  readonly ayuda: string;
}

export const OPCIONES_MOTIVO: readonly OpcionMotivo[] = [
  {
    valor: 'REPOSICION',
    etiqueta: 'Llegó mercadería',
    ayuda: 'Recibiste más unidades. Si estaba «Pendiente de reposición», se quita.',
  },
  {
    valor: 'CORRECCION_CONTEO',
    etiqueta: 'Conté y no cuadraba',
    ayuda: 'Contaste lo que tienes y el número anterior estaba mal.',
  },
  {
    valor: 'DANADO_VENCIDO',
    etiqueta: 'Se dañó o venció',
    ayuda: 'Sacas unidades que ya no se pueden vender.',
  },
  {
    valor: 'OTRO',
    etiqueta: 'Otro motivo',
    ayuda: 'Cualquier otra razón. Escribe en la nota qué pasó.',
  },
];

const ETIQUETAS_MOTIVO: Readonly<Record<MotivoMovimiento, string>> = {
  REPOSICION: 'Llegó mercadería',
  CORRECCION_CONTEO: 'Conté y no cuadraba',
  DANADO_VENCIDO: 'Se dañó o venció',
  OTRO: 'Otro motivo',
  RESERVA_PEDIDO: 'Reservado por un pedido',
  LIBERACION_PEDIDO: 'Devuelto por un pedido',
};

/** Ayuda del motivo elegido, para mostrarla bajo el combo (D-145). */
export function ayudaMotivo(motivo: MotivoAjuste): string {
  return OPCIONES_MOTIVO.find((opcion) => opcion.valor === motivo)?.ayuda ?? '';
}

export function etiquetaMotivo(motivo: MotivoMovimiento): string {
  return ETIQUETAS_MOTIVO[motivo] ?? motivo;
}

const ETIQUETAS_ESTADO: Readonly<Record<EstadoInventario, string>> = {
  SIN_REGISTRAR: 'Sin registrar',
  DISPONIBLE: 'Disponible',
  AGOTADO: 'Agotado',
  PENDIENTE_REPOSICION: 'Pendiente de reposición',
};

export type SeveridadEstado = 'secondary' | 'success' | 'danger' | 'warn';

const SEVERIDADES_ESTADO: Readonly<Record<EstadoInventario, SeveridadEstado>> = {
  SIN_REGISTRAR: 'secondary',
  DISPONIBLE: 'success',
  AGOTADO: 'danger',
  PENDIENTE_REPOSICION: 'warn',
};

/** Ícono que acompaña al texto: nada se comunica solo con color. */
const ICONOS_ESTADO: Readonly<Record<EstadoInventario, string>> = {
  SIN_REGISTRAR: 'pi pi-minus-circle',
  DISPONIBLE: 'pi pi-check-circle',
  AGOTADO: 'pi pi-times-circle',
  PENDIENTE_REPOSICION: 'pi pi-clock',
};

/** Estado de una fila: sin cantidad registrada, «Sin registrar»; si no, su disponibilidad. */
export function estadoDe(existencia: Existencia): EstadoInventario {
  return existencia.cantidad === null ? 'SIN_REGISTRAR' : existencia.disponibilidad;
}

export function etiquetaEstado(estado: EstadoInventario): string {
  return ETIQUETAS_ESTADO[estado];
}

export function severidadEstado(estado: EstadoInventario): SeveridadEstado {
  return SEVERIDADES_ESTADO[estado];
}

export function iconoEstado(estado: EstadoInventario): string {
  return ICONOS_ESTADO[estado];
}

/** «Sin registrar · se muestra como Disponible»: la disponibilidad manual que conserva (D-74). */
export function textoManual(existencia: Existencia): string | null {
  return existencia.cantidad === null
    ? `Se muestra como «${ETIQUETAS_ESTADO[existencia.disponibilidad]}» (elegido a mano)`
    : null;
}

// ── Consulta ──────────────────────────────────────────────────────────────────────────

/** Página (desde 1) que corresponde al índice de la primera fila de la tabla. */
export function paginaDesdeIndice(primero: number, tamanio: number): number {
  return Math.floor(primero / tamanio) + 1;
}

/** Arma la consulta sin campos vacíos; la búsqueda se recorta a 100 caracteres. */
export function construirConsultaInventario(
  busqueda: string,
  pagina: number,
  tamanio: number,
  marcaId: string | null,
  estado: EstadoInventario | 'TODOS',
): ConsultaInventario {
  const texto = busqueda.trim().slice(0, BUSQUEDA_MAXIMA);
  return {
    pagina,
    tamanio,
    ...(texto ? { busqueda: texto } : {}),
    ...(marcaId ? { marcaId } : {}),
    ...(estado !== 'TODOS' ? { estado } : {}),
  };
}

// ── Validaciones (las mismas reglas que el servidor, RNF-03) ─────────────────────────────

/** `null` si la cantidad es un entero de 0 a 99 999; si no, el mensaje. */
export function validarCantidad(cantidad: number | null): string | null {
  if (cantidad === null || !Number.isInteger(cantidad)) {
    return 'Escribe la cantidad que tienes ahora (un número entero).';
  }
  if (cantidad < 0 || cantidad > CANTIDAD_MAXIMA) {
    return `La cantidad debe estar entre 0 y ${CANTIDAD_MAXIMA.toLocaleString('es-EC')}.`;
  }
  return null;
}

/** `null` si la nota es válida para el motivo (obligatoria con «Otro», D-76). */
export function validarNota(nota: string, motivo: MotivoAjuste): string | null {
  const limpia = nota.trim();
  if (limpia === '') {
    return motivo === 'OTRO' ? 'Con «Otro motivo», explica en la nota qué pasó.' : null;
  }
  if (limpia.length < NOTA_MINIMA || limpia.length > NOTA_MAXIMA) {
    return `La nota debe tener de ${NOTA_MINIMA} a ${NOTA_MAXIMA} caracteres.`;
  }
  return null;
}

/** Cuerpo del ajuste: la nota solo viaja si tiene texto. */
export function construirAjuste(
  cantidad: number,
  cantidadVista: number | null,
  motivo: MotivoAjuste,
  nota: string,
): AjusteStock {
  const limpia = nota.trim();
  return { cantidad, cantidadVista, motivo, ...(limpia ? { nota: limpia } : {}) };
}

// ── Fechas de reposición (fecha civil de Ecuador, UTC−5) ─────────────────────────────────

const DESFASE_ECUADOR_MS = -5 * 60 * 60 * 1000;

function dosDigitos(valor: number): string {
  return String(valor).padStart(2, '0');
}

/** Fecha de hoy en Ecuador como `Date` local a medianoche (para el mínimo del selector). */
export function hoyEnEcuador(ahora: Date = new Date()): Date {
  const local = new Date(ahora.getTime() + DESFASE_ECUADOR_MS);
  return new Date(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate());
}

/** Un año después de hoy en Ecuador (máximo que acepta el servidor). */
export function maximoReposicion(ahora: Date = new Date()): Date {
  const hoy = hoyEnEcuador(ahora);
  return new Date(hoy.getFullYear() + 1, hoy.getMonth(), hoy.getDate());
}

/** `Date` del selector (día local) → `AAAA-MM-DD`. */
export function aTextoFecha(fecha: Date): string {
  return `${fecha.getFullYear()}-${dosDigitos(fecha.getMonth() + 1)}-${dosDigitos(fecha.getDate())}`;
}

/** `AAAA-MM-DD` → `Date` local a medianoche; `null` si no es válido. */
export function desdeTextoFecha(texto: string | null): Date | null {
  const partes = texto ? /^(\d{4})-(\d{2})-(\d{2})$/.exec(texto) : null;
  if (partes === null) {
    return null;
  }
  return new Date(Number(partes[1]), Number(partes[2]) - 1, Number(partes[3]));
}

/** `AAAA-MM-DD` → `dd/MM/aaaa`; `''` si no es válido. */
export function fechaCorta(texto: string | null): string {
  const partes = texto ? /^(\d{4})-(\d{2})-(\d{2})$/.exec(texto) : null;
  return partes === null ? '' : `${partes[3]}/${partes[2]}/${partes[1]}`;
}

/** `null` si la fecha es válida (vacía, o de hoy hasta un año); si no, el mensaje. */
export function validarFechaReposicion(fecha: Date | null, ahora: Date = new Date()): string | null {
  if (fecha === null) {
    return null;
  }
  if (fecha < hoyEnEcuador(ahora) || fecha > maximoReposicion(ahora)) {
    return 'Elige una fecha desde hoy y hasta dentro de un año.';
  }
  return null;
}
