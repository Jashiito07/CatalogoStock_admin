import { ErrorApi } from '../../compartido/aplicacion/error-api';

export const MENSAJE_SIN_PERMISO = 'No tienes permiso para esta acción.';
export const MENSAJE_PEDIDO_NO_ENCONTRADO =
  'No encontramos este pedido. Actualiza la lista e inténtalo de nuevo.';
export const MENSAJE_TRANSICION_NO_PERMITIDA =
  'Este pedido ya no se puede cancelar: está entregado o ya fue cancelado. Actualiza la lista.';
export const MENSAJE_SIN_REVISION =
  'Este pedido ya no está en revisión. Actualiza la lista para ver su estado.';
export const MENSAJE_LINEA_NO_ENCONTRADA = 'Ese producto ya no está en el pedido. Cierra y vuelve a abrirlo.';
export const MENSAJE_DATOS_INVALIDOS = 'Revisa los datos e inténtalo de nuevo.';
export const MENSAJE_ERROR_INESPERADO = 'Ocurrió un error inesperado. Inténtalo de nuevo.';

/**
 * Mensaje claro para un error de pedidos (400, 403, 404, 409), sin detalles técnicos. Sin
 * respuesta del servidor usa el mensaje de conexión del interceptor.
 */
export function mensajeDeErrorDePedidos(error: unknown): string {
  if (!(error instanceof ErrorApi)) {
    return MENSAJE_ERROR_INESPERADO;
  }
  if (error.esSinConexion) {
    return error.mensaje;
  }
  switch (error.codigo) {
    case 'PEDIDO_NO_ENCONTRADO':
      return MENSAJE_PEDIDO_NO_ENCONTRADO;
    case 'TRANSICION_NO_PERMITIDA':
      return MENSAJE_TRANSICION_NO_PERMITIDA;
    case 'PEDIDO_SIN_REVISION':
      return MENSAJE_SIN_REVISION;
    case 'LINEA_NO_ENCONTRADA':
      return MENSAJE_LINEA_NO_ENCONTRADA;
    default:
      break;
  }
  switch (error.estado) {
    case 400:
      return MENSAJE_DATOS_INVALIDOS;
    case 403:
      return MENSAJE_SIN_PERMISO;
    case 404:
      return MENSAJE_PEDIDO_NO_ENCONTRADO;
    default:
      return error.mensaje || MENSAJE_ERROR_INESPERADO;
  }
}
