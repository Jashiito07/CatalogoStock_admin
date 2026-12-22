import { ErrorApi } from '../../compartido/aplicacion/error-api';

export const MENSAJE_PAGO_YA_REVISADO = 'Este pago ya fue revisado. Actualiza para ver su estado.';
export const MENSAJE_DEVOLUCION_RESUELTA = 'Esta devolución ya se resolvió. Actualiza para ver su estado.';
export const MENSAJE_PAGO_NO_ENCONTRADO = 'No encontramos este pago. Actualiza la lista.';
export const MENSAJE_TRANSICION = 'El estado del pedido cambió. Actualiza para ver lo nuevo.';
export const MENSAJE_SIN_PERMISO = 'No tienes permiso para esta acción.';
export const MENSAJE_ERROR_INESPERADO = 'Ocurrió un error inesperado. Inténtalo de nuevo.';

/** Mensaje claro para un error de pagos (400, 403, 404, 409), sin detalles técnicos. */
export function mensajeDeErrorDePagos(error: unknown): string {
  if (!(error instanceof ErrorApi)) return MENSAJE_ERROR_INESPERADO;
  if (error.esSinConexion) return error.mensaje;
  switch (error.codigo) {
    case 'PAGO_YA_REVISADO':
      return MENSAJE_PAGO_YA_REVISADO;
    case 'DEVOLUCION_NO_PENDIENTE':
      return MENSAJE_DEVOLUCION_RESUELTA;
    case 'PAGO_NO_ENCONTRADO':
    case 'PEDIDO_NO_ENCONTRADO':
      return MENSAJE_PAGO_NO_ENCONTRADO;
    case 'TRANSICION_NO_PERMITIDA':
      return MENSAJE_TRANSICION;
    case 'PEDIDO_EN_REVISION':
      return error.mensaje;
    default:
      break;
  }
  if (error.estado === 400) return primerMensajeDeCampo(error) ?? (error.mensaje || MENSAJE_ERROR_INESPERADO);
  if (error.estado === 403) return MENSAJE_SIN_PERMISO;
  return error.mensaje || MENSAJE_ERROR_INESPERADO;
}

function primerMensajeDeCampo(error: ErrorApi): string | null {
  const errores = error.detalles?.['errores'];
  if (!Array.isArray(errores)) return null;
  for (const campo of errores) {
    const mensajes = (campo as { errores?: unknown }).errores;
    if (Array.isArray(mensajes) && typeof mensajes[0] === 'string') return mensajes[0];
  }
  return null;
}
