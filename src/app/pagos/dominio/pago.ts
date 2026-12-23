/**
 * Pagos por transferencia o en efectivo (D-191) vistos por el Vendedor (F7; contrato pagos.md; D-120 a D-124).
 * Capa de dominio: sin dependencias de frameworks. El servidor vuelve a validar todo.
 */
import { Dinero } from '../../compartido/dominio/dinero';

export type TipoCuenta = 'AHORROS' | 'CORRIENTE';
export type EstadoPago = 'EN_REVISION' | 'CONFIRMADO' | 'RECHAZADO';
/** D-189: qué pasó con el dinero de un pedido cancelado. */
export type ResultadoDevolucion = 'DEVUELTO' | 'SIN_DINERO';
export type Devolucion = 'PENDIENTE' | ResultadoDevolucion;
export type Severidad = 'success' | 'info' | 'warn' | 'danger' | 'secondary';

export interface DatosCuenta {
  readonly banco: string;
  readonly tipo: TipoCuenta;
  readonly numero: string;
  readonly titular: string;
  readonly identificacion: string;
}

export interface CuentaBancaria extends DatosCuenta {
  readonly id: string;
}

export interface Pago {
  readonly id: string;
  readonly pedidoId: string;
  /** D-196: `MIXTO` es una parte por transferencia (`monto`) y el resto en efectivo (`montoEfectivo`). */
  readonly metodo: 'TRANSFERENCIA' | 'EFECTIVO' | 'MIXTO';
  readonly estado: EstadoPago;
  readonly monto: string;
  /** Solo en un pago mixto. */
  readonly montoEfectivo: string | null;
  /** D-196: lo que hay que devolver si se cancela. */
  readonly montoRecibido: string;
  readonly totalPedido: string;
  readonly montoCoincide: boolean;
  readonly fecha: string;
  /** D-193: `null` si el cliente no la escribió, o en efectivo. */
  readonly referencia: string | null;
  /** `null` en efectivo. */
  readonly comprobante: { readonly tipo: string; readonly tamanioBytes: number } | null;
  /** D-194: qué parece la imagen; solo avisa. `null` en efectivo o en pagos anteriores. */
  readonly lectura: 'PARECE' | 'NO_PARECE' | 'SIN_LEER' | null;
  /** D-194: número de otro pedido donde ya se usó la misma imagen. */
  readonly repetidoEn: string | null;
  /** D-191: el Vendedor aceptó el efectivo y aún no lo recibe. */
  readonly porCobrar: boolean;
  readonly cobradoEn: string | null;
  readonly motivoRechazo: string | null;
  readonly creadoEn: string;
  readonly revisadoEn: string | null;
  /** D-189: `null` si el pedido no se canceló con este pago. */
  readonly devolucion: Devolucion | null;
}

/** D-189: un pedido cancelado con dinero por resolver. */
export interface DevolucionPendiente {
  readonly pagoId: string;
  readonly pedidoId: string;
  readonly numero: string;
  readonly monto: string;
}

/** D-120: hasta 3 cuentas. */
export const MAXIMO_CUENTAS = 3;
export const LARGO_MINIMO_MOTIVO = 3;
export const LARGO_MAXIMO_MOTIVO = 300;

export const OPCIONES_TIPO_CUENTA: readonly { readonly valor: TipoCuenta; readonly etiqueta: string }[] = [
  { valor: 'AHORROS', etiqueta: 'Ahorros' },
  { valor: 'CORRIENTE', etiqueta: 'Corriente' },
];

export type CampoCuenta = keyof DatosCuenta;

export const MENSAJES_CUENTA: Readonly<Record<CampoCuenta, string>> = {
  banco: 'Escribe el nombre del banco (2 a 60 caracteres).',
  tipo: 'Elige el tipo de cuenta.',
  numero: 'El número de cuenta debe tener de 5 a 20 dígitos.',
  titular: 'Escribe el nombre del titular (3 a 80 caracteres).',
  identificacion: 'La identificación debe ser una cédula de 10 dígitos o un RUC de 13.',
};
export const MENSAJE_CUENTA_REPETIDA = 'Esa cuenta ya está en la lista.';

function limpiar(texto: string): string {
  return texto.replace(/\s+/g, ' ').trim();
}

function soloDigitos(texto: string): string {
  return texto.replace(/[\s-]/g, '');
}

/** Igual que el servidor: limpia espacios y guiones. */
export function normalizarCuenta(datos: DatosCuenta): DatosCuenta {
  return {
    banco: limpiar(datos.banco),
    tipo: datos.tipo,
    numero: soloDigitos(datos.numero),
    titular: limpiar(datos.titular),
    identificacion: soloDigitos(datos.identificacion),
  };
}

/** Errores de una cuenta, campo por campo (vacío si es válida). */
export function erroresDeCuenta(datos: DatosCuenta): Partial<Record<CampoCuenta, string>> {
  const c = normalizarCuenta(datos);
  const errores: Partial<Record<CampoCuenta, string>> = {};
  if (c.banco.length < 2 || c.banco.length > 60) errores.banco = MENSAJES_CUENTA.banco;
  if (c.tipo !== 'AHORROS' && c.tipo !== 'CORRIENTE') errores.tipo = MENSAJES_CUENTA.tipo;
  if (!/^\d{5,20}$/.test(c.numero)) errores.numero = MENSAJES_CUENTA.numero;
  if (c.titular.length < 3 || c.titular.length > 80) errores.titular = MENSAJES_CUENTA.titular;
  if (!/^(\d{10}|\d{13})$/.test(c.identificacion)) errores.identificacion = MENSAJES_CUENTA.identificacion;
  return errores;
}

/** Índices de las cuentas repetidas (mismo banco y número), sin contar la primera. */
export function cuentasRepetidas(cuentas: readonly DatosCuenta[]): number[] {
  const vistas = new Set<string>();
  const repetidas: number[] = [];
  cuentas.map(normalizarCuenta).forEach((c, i) => {
    const clave = `${c.banco.toLowerCase()}|${c.numero}`;
    if (vistas.has(clave)) repetidas.push(i);
    vistas.add(clave);
  });
  return repetidas;
}

export function etiquetaTipoCuenta(tipo: TipoCuenta): string {
  return tipo === 'AHORROS' ? 'Ahorros' : 'Corriente';
}

const ETIQUETAS_ESTADO: Readonly<Record<EstadoPago, string>> = {
  EN_REVISION: 'Por revisar',
  CONFIRMADO: 'Confirmado',
  RECHAZADO: 'Rechazado',
};

export function etiquetaEstadoPago(estado: EstadoPago): string {
  return ETIQUETAS_ESTADO[estado] ?? estado;
}

export function severidadEstadoPago(estado: EstadoPago): Severidad {
  return estado === 'CONFIRMADO' ? 'success' : estado === 'RECHAZADO' ? 'danger' : 'warn';
}

const ETIQUETAS_DEVOLUCION: Readonly<Record<Devolucion, string>> = {
  PENDIENTE: 'Devolución por resolver',
  DEVUELTO: 'Dinero devuelto',
  SIN_DINERO: 'No llegó el dinero',
};

/** Lo que se cobra en efectivo: todo, o el resto de un pago mixto (D-196). */
export function montoACobrar(pago: Pago): string {
  return pago.montoEfectivo ?? pago.monto;
}

/** «$25.00», o «$6.00 + $4.00 en efectivo». */
export function montosPago(pago: Pago): string {
  const monto = formatearMonto(pago.monto);
  return pago.montoEfectivo ? `${monto} + ${formatearMonto(pago.montoEfectivo)} en efectivo` : monto;
}

/** «Transferencia del 08/12/2026 · Ref. 123», «… · Sin referencia» o «En efectivo al recibir». */
export function descripcionPago(pago: Pago): string {
  if (pago.metodo === 'EFECTIVO') return 'En efectivo al recibir';
  const referencia = pago.referencia === null ? 'Sin referencia' : `Ref. ${pago.referencia}`;
  return `Transferencia del ${fechaCorta(pago.fecha)} · ${referencia}`;
}

/** Tras cancelar el pedido importa la devolución, no la revisión del pago. */
export function etiquetaPago(pago: Pago): string {
  if (pago.devolucion) return ETIQUETAS_DEVOLUCION[pago.devolucion];
  if (pago.porCobrar) return `Por cobrar ${formatearMonto(montoACobrar(pago))}`;
  if (pago.metodo === 'EFECTIVO') {
    if (pago.estado === 'CONFIRMADO') return 'Cobrado';
    if (pago.estado === 'EN_REVISION') return 'Por aceptar';
  }
  return etiquetaEstadoPago(pago.estado);
}

export function severidadPago(pago: Pago): Severidad {
  if (!pago.devolucion) return pago.porCobrar ? 'warn' : severidadEstadoPago(pago.estado);
  return pago.devolucion === 'PENDIENTE' ? 'warn' : pago.devolucion === 'DEVUELTO' ? 'success' : 'secondary';
}

export function formatearMonto(texto: string): string {
  return Dinero.esTextoValido(texto) ? Dinero.desdeTexto(texto).formatear() : texto;
}

/** «2026-12-08» → «08/12/2026» (fecha de calendario, sin zona horaria). */
export function fechaCorta(fecha: string): string {
  const [anio, mes, dia] = fecha.split('-');
  return anio && mes && dia ? `${dia}/${mes}/${anio}` : fecha;
}

export function esPdf(pago: Pago): boolean {
  return pago.comprobante?.tipo === 'application/pdf';
}

export function motivoValido(motivo: string): boolean {
  const limpio = limpiar(motivo);
  return limpio.length >= LARGO_MINIMO_MOTIVO && limpio.length <= LARGO_MAXIMO_MOTIVO;
}
