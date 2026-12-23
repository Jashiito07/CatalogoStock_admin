import { ErrorApi } from '../../compartido/aplicacion/error-api';

export const MENSAJE_SIN_PERMISO = 'No tienes permiso para esta acción.';
export const MENSAJE_PRODUCTO_NO_ENCONTRADO =
  'No encontramos este producto. Puede haber sido eliminado; actualiza la lista.';
export const MENSAJE_STOCK_SIN_REGISTRAR =
  'Primero registra cuántas unidades tienes de este producto.';
export const MENSAJE_DATOS_INVALIDOS = 'Revisa los datos e inténtalo de nuevo.';
export const MENSAJE_ERROR_INESPERADO = 'Ocurrió un error inesperado. Inténtalo de nuevo.';

/**
 * Mensaje claro para un error de inventario (400, 403, 404, 409), sin detalles técnicos. Sin
 * respuesta del servidor usa el mensaje de conexión del interceptor. En un 400 se muestra el
 * mensaje del servidor, que ya viene en español y dice qué campo corregir.
 */
export function mensajeDeErrorDeInventario(error: unknown): string {
  if (!(error instanceof ErrorApi)) {
    return MENSAJE_ERROR_INESPERADO;
  }
  if (error.esSinConexion) {
    return error.mensaje;
  }
  if (error.codigo === 'STOCK_SIN_REGISTRAR') {
    return MENSAJE_STOCK_SIN_REGISTRAR;
  }
  switch (error.estado) {
    case 400:
      return primerMensajeDeCampo(error) ?? MENSAJE_DATOS_INVALIDOS;
    case 403:
      return MENSAJE_SIN_PERMISO;
    case 404:
      return MENSAJE_PRODUCTO_NO_ENCONTRADO;
    default:
      return error.mensaje || MENSAJE_ERROR_INESPERADO;
  }
}

/**
 * PAN-01: el stock cambió mientras se ajustaba. Devuelve la cantidad actual (`null`: sin
 * registrar), o `undefined` si el error es otro.
 */
export function cantidadTrasCambio(error: unknown): number | null | undefined {
  if (!(error instanceof ErrorApi) || error.codigo !== 'STOCK_CAMBIADO') {
    return undefined;
  }
  const actual = error.detalles?.['cantidadActual'];
  return typeof actual === 'number' || actual === null ? actual : undefined;
}

/** El primer mensaje de `detalles.errores[].errores[]`, si viene. */
function primerMensajeDeCampo(error: ErrorApi): string | null {
  const errores = error.detalles?.['errores'];
  if (!Array.isArray(errores)) {
    return null;
  }
  for (const campo of errores) {
    const mensajes = (campo as { errores?: unknown }).errores;
    if (Array.isArray(mensajes) && typeof mensajes[0] === 'string') {
      return mensajes[0];
    }
  }
  return null;
}
