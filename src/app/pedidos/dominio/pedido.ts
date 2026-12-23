/**
 * Pedidos vistos por el Vendedor (F6: RF-PED-02, RF-PED-05, RF-PED-08, RF-SIN-06; D-113 a D-118).
 * Forma de docs/contrato-api/pedidos.md. Capa de dominio: sin dependencias de frameworks.
 */
import { Dinero } from '../../compartido/dominio/dinero';

/** Los diez estados del DERCA (sección 6). `PENDIENTE_SINCRONIZACION` solo existe en el celular. */
export type EstadoPedido =
  | 'PENDIENTE_SINCRONIZACION'
  | 'RECIBIDO'
  | 'PENDIENTE_PAGO'
  | 'PAGO_EN_REVISION'
  | 'PAGO_CONFIRMADO'
  | 'PAGO_RECHAZADO'
  | 'CONFIRMADO'
  | 'PREPARADO'
  | 'ENTREGADO'
  | 'CANCELADO';

export type TipoLinea = 'INMEDIATA' | 'ENCARGO';
export type SenalLinea = 'SIN_STOCK' | 'CODIGO_NO_VIGENTE';
export type TipoConflicto = 'STOCK' | 'PRECIO' | 'CODIGO';
export type Severidad = 'success' | 'info' | 'warn' | 'danger' | 'secondary' | 'contrast';

export interface LineaPedido {
  readonly id: string;
  readonly tipo: TipoLinea;
  readonly productoId: string | null;
  readonly catalogoId: string | null;
  readonly codigos: readonly string[];
  readonly nombre: string;
  /** D-182: lo que trae gratis según la revista (uno por unidad). Opcional: servidor anterior. */
  readonly regalo?: string | null;
  readonly precioUnitario: string | null;
  readonly cantidad: number;
  readonly total: string;
  readonly cantidadReservada: number | null;
  readonly senal: SenalLinea | null;
  readonly precioAnterior: string | null;
}

export interface Cancelacion {
  readonly por: string;
  readonly motivo: string | null;
  readonly en: string;
}

export type TipoEntrega = 'RETIRO' | 'DELIVERY' | 'ENCOMIENDA';

/** D-195: cómo lo recibe el Cliente. */
export interface Entrega {
  readonly tipo: TipoEntrega;
  readonly direccion: string | null;
  readonly ubicacionPorWhatsapp: boolean;
  readonly destino: string | null;
  readonly transporte: string | null;
  /** D-197: lo anota el Vendedor; se paga aparte y no entra en el total. */
  readonly costoEncomienda: string | null;
}

export interface Pedido {
  readonly id: string;
  readonly numero: string;
  readonly estado: EstadoPedido;
  readonly enRevision: boolean;
  readonly nota: string | null;
  /** D-184: quién recibe en Ecuador, si es para otra persona. Opcional: servidor anterior. */
  readonly destinatario?: { readonly nombre: string; readonly telefono: string; readonly ciudad: string } | null;
  /** D-195: `null` en pedidos anteriores. Opcional: servidor anterior. */
  readonly entrega?: Entrega | null;
  /** D-195: delivery, ya incluido en el total. */
  readonly costoEnvio?: string;
  readonly notaRevision: string | null;
  readonly subtotalInmediata: string;
  readonly subtotalEncargo: string;
  /** FID (D-102): el pedido usó el premio de fidelidad del Cliente. Opcional: servidor anterior. */
  readonly premioFidelidad?: boolean;
  /** FID (D-100): descuento del premio («0.00» si no hay). */
  readonly descuentoFidelidad?: string;
  /**
   * D-173: promoción por productos iguales (stock 10 %, revista 5 %, revista 2x1 o SET 2 %, solo en la
   * 2.ª unidad). Opcional: servidor anterior.
   */
  readonly descuentoPromociones?: string;
  /** Lo que paga el Cliente (ya con la promoción, el descuento de fidelidad y el delivery). */
  readonly total: string;
  readonly creadoEnDispositivo: string;
  readonly creadoEn: string;
  readonly actualizadoEn: string;
  readonly cancelacion: Cancelacion | null;
  readonly lineas: readonly LineaPedido[];
  /** `telefono` (E.164) solo llega en el detalle (F9, D-144). */
  readonly cliente?: { readonly id: string; readonly nombre: string | null; readonly telefono?: string | null };
}

/** «Lo retira el cliente», «Delivery a Calle Olmedo 12», «Encomienda a Loja, por…». */
export function descripcionEntrega(e: Entrega): string {
  if (e.tipo === 'RETIRO') return 'Lo retira el cliente';
  if (e.tipo === 'DELIVERY') {
    return e.direccion === null ? 'Delivery: el cliente te envía su ubicación por WhatsApp' : `Delivery a ${e.direccion}`;
  }
  return `Encomienda a ${e.destino ?? 'otra ciudad'}, por ${e.transporte ?? 'cualquier transporte que llegue'}`;
}

/** D-197: «4,5» → «4.50»; `null` si no va de 0.01 a 999.99. */
export function costoEncomiendaEscrito(texto: string): string | null {
  const limpio = texto.trim().replace(',', '.');
  if (!/^\d{1,3}(\.\d{1,2})?$/.test(limpio) || /^[0.]+$/.test(limpio)) return null;
  const [enteros = '0', decimales = ''] = limpio.split('.');
  return `${Number(enteros)}.${decimales.padEnd(2, '0')}`;
}

/** D-185: un producto que ya no está en el catálogo no tiene precio: no se paga ni se entrega. */
export function lineasSinPrecio(pedido: Pedido): readonly LineaPedido[] {
  return pedido.lineas.filter((linea) => linea.precioUnitario === null);
}

/** D-185: se quita en cualquier estado menos Entregado y Cancelado, si no es el único producto. */
export function sePuedeQuitarLinea(pedido: Pedido, linea: LineaPedido): boolean {
  return linea.precioUnitario === null && pedido.lineas.length > 1 && sePuedeCancelar(pedido);
}

/** D-185: cambiarlo sube el total, así que solo antes de pagar; lo inmediato no viene de un catálogo. */
export function sePuedeCambiarLinea(pedido: Pedido, linea: LineaPedido): boolean {
  return (
    linea.precioUnitario === null &&
    linea.catalogoId !== null &&
    (pedido.estado === 'RECIBIDO' || pedido.estado === 'PENDIENTE_PAGO')
  );
}

/** Los códigos escritos, sin espacios y en mayúsculas; `null` si alguno no parece un código. */
export function codigosEscritos(primero: string, segundo: string): readonly string[] | null {
  const codigos = [primero, segundo].map((c) => c.replace(/\s+/g, '').toUpperCase());
  const usados = codigos[1] === '' ? codigos.slice(0, 1) : codigos;
  return usados.every((c) => /^[A-Z0-9]{1,20}$/.test(c)) ? usados : null;
}

export interface PaginaPedidos {
  readonly elementos: readonly Pedido[];
  readonly pagina: number;
  readonly tamanio: number;
  readonly total: number;
}

export interface ConsultaPedidos {
  readonly pagina: number;
  readonly tamanio: number;
  readonly estado?: EstadoPedido;
  readonly enRevision?: true;
}

export interface Conflicto {
  readonly id: string;
  readonly pedidoId: string;
  readonly numero: string;
  readonly tipo: TipoConflicto;
  readonly detalle: Readonly<Record<string, unknown>>;
  readonly creadoEn: string;
  readonly resueltoEn: string | null;
}

export interface PaginaConflictos {
  readonly elementos: readonly Conflicto[];
  readonly pagina: number;
  readonly tamanio: number;
  readonly total: number;
}

export const TAMANIO_PAGINA_PEDIDOS = 20;
export const TAMANIO_PAGINA_CONFLICTOS = 20;
/** Motivo de cancelación opcional y nota de revisión: hasta 300 caracteres (contrato). */
export const LARGO_MAXIMO_TEXTO = 300;
export const LARGO_MINIMO_NOTA_REVISION = 3;

const ETIQUETAS_ESTADO: Readonly<Record<EstadoPedido, string>> = {
  PENDIENTE_SINCRONIZACION: 'Pendiente de sincronización',
  RECIBIDO: 'Recibido',
  PENDIENTE_PAGO: 'Pendiente de pago',
  PAGO_EN_REVISION: 'Pago en revisión',
  PAGO_CONFIRMADO: 'Pago confirmado',
  PAGO_RECHAZADO: 'Pago rechazado',
  CONFIRMADO: 'Confirmado',
  PREPARADO: 'Preparado',
  ENTREGADO: 'Entregado',
  CANCELADO: 'Cancelado',
};

const SEVERIDADES_ESTADO: Readonly<Record<EstadoPedido, Severidad>> = {
  PENDIENTE_SINCRONIZACION: 'secondary',
  RECIBIDO: 'info',
  PENDIENTE_PAGO: 'warn',
  PAGO_EN_REVISION: 'warn',
  PAGO_CONFIRMADO: 'success',
  PAGO_RECHAZADO: 'danger',
  CONFIRMADO: 'success',
  PREPARADO: 'info',
  ENTREGADO: 'success',
  CANCELADO: 'secondary',
};

export function etiquetaEstado(estado: EstadoPedido): string {
  return ETIQUETAS_ESTADO[estado] ?? estado;
}

export function severidadEstado(estado: EstadoPedido): Severidad {
  return SEVERIDADES_ESTADO[estado] ?? 'secondary';
}

/** Estados que el Vendedor puede usar como filtro (el servidor nunca guarda «Pendiente de sincronización»). */
export const OPCIONES_ESTADO: readonly { readonly valor: EstadoPedido | 'TODOS'; readonly etiqueta: string }[] = [
  { valor: 'TODOS', etiqueta: 'Todos' },
  ...(Object.keys(ETIQUETAS_ESTADO) as EstadoPedido[])
    .filter((estado) => estado !== 'PENDIENTE_SINCRONIZACION')
    .map((valor) => ({ valor, etiqueta: ETIQUETAS_ESTADO[valor] })),
];

/** RF-PED-06 / CA-21: a qué estado avanza el Vendedor el pedido, en orden. */
export type EstadoAvance = 'CONFIRMADO' | 'PREPARADO' | 'ENTREGADO';

export interface Avance {
  readonly estado: EstadoAvance;
  readonly etiqueta: string;
  readonly icono: string;
  readonly pregunta: string;
  readonly ayuda: string;
}

const AVANCES: Partial<Record<EstadoPedido, Avance>> = {
  PAGO_CONFIRMADO: {
    estado: 'CONFIRMADO',
    etiqueta: 'Confirmar pedido',
    icono: 'pi pi-check',
    pregunta: '¿Confirmar el pedido?',
    ayuda: 'Confirma solo si ya verificaste que tienes todo disponible, también lo pedido por encargo (RN-17).',
  },
  CONFIRMADO: {
    estado: 'PREPARADO',
    etiqueta: 'Marcar como preparado',
    icono: 'pi pi-box',
    pregunta: '¿Marcar el pedido como preparado?',
    ayuda: 'El cliente verá que su pedido está listo para la entrega.',
  },
  PREPARADO: {
    estado: 'ENTREGADO',
    etiqueta: 'Marcar como entregado',
    icono: 'pi pi-flag',
    pregunta: '¿Marcar el pedido como entregado?',
    ayuda: 'Entregado es el último estado: después ya no se puede cancelar.',
  },
};

/** El siguiente paso del Vendedor, o `null` si no le toca avanzar (CA-21: sin saltar estados). */
export function siguienteAvance(pedido: Pedido): Avance | null {
  const avance = AVANCES[pedido.estado] ?? null;
  // RN-17: Confirmado exige la disponibilidad confirmada (sin revisión pendiente).
  if (avance?.estado === 'CONFIRMADO' && pedido.enRevision) return null;
  // D-185: primero se quita o se cambia lo que no tiene precio.
  if (lineasSinPrecio(pedido).length > 0) return null;
  return avance;
}

/** Estados en los que el pedido tiene pagos para revisar o consultar. */
export function tienePagos(pedido: Pedido): boolean {
  return !['PENDIENTE_SINCRONIZACION', 'RECIBIDO'].includes(pedido.estado);
}

/** PA-04: se cancela desde cualquier estado excepto Entregado y Cancelado. */
export function sePuedeCancelar(pedido: Pedido): boolean {
  return pedido.estado !== 'ENTREGADO' && pedido.estado !== 'CANCELADO';
}

/** PA-04: si ya hubo pago, la devolución se gestiona fuera de la app. */
export function huboPago(pedido: Pedido): boolean {
  return (
    pedido.estado === 'PAGO_CONFIRMADO' ||
    pedido.estado === 'CONFIRMADO' ||
    pedido.estado === 'PREPARADO'
  );
}

/** PAN-03: el Cliente ya envió un comprobante que nadie ha verificado; puede haber transferido. */
export function pagoSinVerificar(pedido: Pedido): boolean {
  return pedido.estado === 'PAGO_EN_REVISION';
}

export function etiquetaSenal(senal: SenalLinea): string {
  return senal === 'SIN_STOCK' ? 'Sin stock suficiente' : 'Código no vigente';
}

/** Explica la señal de una línea para que el Vendedor sepa qué resolver. */
export function explicacionSenal(linea: LineaPedido): string | null {
  if (linea.senal === 'SIN_STOCK') {
    const reservadas = linea.cantidadReservada ?? 0;
    return reservadas > 0
      ? `Se reservaron ${reservadas} de ${linea.cantidad}; faltan ${linea.cantidad - reservadas}.`
      : `No hay unidades para reservar (pidió ${linea.cantidad}).`;
  }
  if (linea.senal === 'CODIGO_NO_VIGENTE') {
    return 'El código ya no está en el catálogo vigente: no tiene precio ni suma al total.';
  }
  return null;
}

/** «Entrega inmediata» o «Por encargo» con los códigos del catálogo. */
export function descripcionLinea(linea: LineaPedido): string {
  if (linea.tipo === 'INMEDIATA') {
    return 'Entrega inmediata';
  }
  return linea.codigos.length > 0 ? `Por encargo · Cód. ${linea.codigos.join(' + ')}` : 'Por encargo';
}

export function formatearMonto(texto: string | null): string {
  if (texto === null) {
    return '—';
  }
  return Dinero.esTextoValido(texto) ? Dinero.desdeTexto(texto).formatear() : texto;
}

export function lineasDeTipo(pedido: Pedido, tipo: TipoLinea): readonly LineaPedido[] {
  return pedido.lineas.filter((linea) => linea.tipo === tipo);
}

/** Cuántas unidades suma el pedido (para la lista). */
export function unidades(pedido: Pedido): number {
  return pedido.lineas.reduce((suma, linea) => suma + linea.cantidad, 0);
}

export function quienCancelo(cancelacion: Cancelacion): string {
  switch (cancelacion.por) {
    case 'CLIENTE':
      return 'el cliente';
    case 'VENDEDOR':
      return 'ti';
    default:
      return cancelacion.por;
  }
}

const ETIQUETAS_CONFLICTO: Readonly<Record<TipoConflicto, string>> = {
  STOCK: 'Stock',
  PRECIO: 'Precio',
  CODIGO: 'Código',
};

export function etiquetaConflicto(tipo: TipoConflicto): string {
  return ETIQUETAS_CONFLICTO[tipo] ?? tipo;
}

export function severidadConflicto(tipo: TipoConflicto): Severidad {
  return tipo === 'PRECIO' ? 'info' : 'warn';
}

function texto(valor: unknown): string | null {
  if (typeof valor === 'string' && valor.trim() !== '') {
    return valor;
  }
  if (typeof valor === 'number') {
    return String(valor);
  }
  return null;
}

/** Describe el detalle del conflicto en palabras, sin mostrar JSON, empezando con mayúscula. */
export function descripcionConflicto(conflicto: Conflicto): string {
  const frase = describirConflicto(conflicto);
  return frase.charAt(0).toUpperCase() + frase.slice(1);
}

function describirConflicto(conflicto: Conflicto): string {
  const d = conflicto.detalle;
  const nombre = texto(d['nombre']);
  const prefijo = nombre ? `${nombre}: ` : '';
  switch (conflicto.tipo) {
    case 'STOCK': {
      const pedida = texto(d['solicitada']);
      const reservada = texto(d['reservada']);
      if (pedida !== null && reservada !== null) {
        return `${prefijo}pidió ${pedida} y solo se reservaron ${reservada}.`;
      }
      return `${prefijo}no alcanzó el stock.`;
    }
    case 'PRECIO': {
      const visto = texto(d['precioVisto']);
      const oficial = texto(d['precioServidor']);
      if (visto !== null && oficial !== null) {
        return `${prefijo}el cliente vio ${formatearMonto(visto)}; se cobra ${formatearMonto(oficial)}.`;
      }
      return `${prefijo}el precio cambió; prevalece el del servidor.`;
    }
    case 'CODIGO': {
      const codigos = Array.isArray(d['codigos'])
        ? (d['codigos'] as unknown[]).filter((c): c is string => typeof c === 'string')
        : [];
      return codigos.length > 0
        ? `${prefijo}el código ${codigos.join(' + ')} ya no está en el catálogo vigente.`
        : `${prefijo}el código ya no está en el catálogo vigente.`;
    }
    default:
      return 'Conflicto registrado.';
  }
}

export function paginaDesdeIndice(primero: number, tamanio: number): number {
  return Math.floor(primero / tamanio) + 1;
}

/** Arma la consulta sin filtros vacíos. */
export function construirConsultaPedidos(
  pagina: number,
  tamanio: number,
  estado: EstadoPedido | 'TODOS',
  soloEnRevision: boolean,
): ConsultaPedidos {
  return {
    pagina,
    tamanio,
    ...(estado !== 'TODOS' ? { estado } : {}),
    ...(soloEnRevision ? { enRevision: true as const } : {}),
  };
}

/** Recorta y valida la nota de revisión (3 a 300 caracteres). */
export function notaRevisionValida(nota: string): boolean {
  const limpia = nota.trim();
  return limpia.length >= LARGO_MINIMO_NOTA_REVISION && limpia.length <= LARGO_MAXIMO_TEXTO;
}
