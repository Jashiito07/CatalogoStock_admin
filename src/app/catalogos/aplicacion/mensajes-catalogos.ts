import { ErrorApi } from '../../compartido/aplicacion/error-api';
import { MAX_MB_PDF } from '../dominio/catalogo';
import { PestanaBloqueada } from './puertos';

export const MENSAJE_SIN_PERMISO = 'No tienes permiso para esta acción.';
export const MENSAJE_CATALOGO_NO_ENCONTRADO =
  'No encontramos este catálogo. Puede haber sido eliminado; actualiza la lista.';
export const MENSAJE_MARCA_NO_ENCONTRADA =
  'La marca elegida ya no existe. Actualiza la lista de marcas e inténtalo de nuevo.';
export const MENSAJE_DATOS_INVALIDOS =
  'Revisa la marca, el nombre y el archivo del catálogo e inténtalo de nuevo.';
export const MENSAJE_ARCHIVO_GRANDE = `El PDF pesa más de ${MAX_MB_PDF} MB. Usa una versión más liviana del catálogo.`;
export const MENSAJE_TIPO_NO_ADMITIDO =
  'El archivo no es un PDF válido. Elige el catálogo en formato PDF.';
export const MENSAJE_LIMITE_INTENTOS =
  'Llegaste al límite de intentos (10 subidas por hora). Espera un momento e inténtalo de nuevo.';
export const MENSAJE_PESTANA_BLOQUEADA =
  'El navegador bloqueó la pestaña nueva. Permite las ventanas emergentes para este sitio e inténtalo de nuevo.';
export const MENSAJE_CODIGO_NO_ENCONTRADO =
  'No encontramos este código. El catálogo pudo volver a leerse; actualiza la lista.';
export const MENSAJE_ERROR_INESPERADO = 'Ocurrió un error inesperado. Inténtalo de nuevo.';

/**
 * Mensaje claro para un error de catálogos (400, 403, 404, 413, 415, 429), sin detalles técnicos.
 * Sin respuesta del servidor usa el mensaje de conexión del interceptor. Al descargar un PDF el
 * cuerpo del error llega como `Blob`, por eso también se decide por el código HTTP.
 */
export function mensajeDeErrorDeCatalogo(
  error: unknown,
  opciones: { readonly alPublicar?: boolean } = {},
): string {
  if (error instanceof PestanaBloqueada) {
    return MENSAJE_PESTANA_BLOQUEADA;
  }
  if (!(error instanceof ErrorApi)) {
    return MENSAJE_ERROR_INESPERADO;
  }
  if (error.esSinConexion) {
    return error.mensaje;
  }
  switch (error.codigo) {
    case 'ARCHIVO_DEMASIADO_GRANDE':
      return MENSAJE_ARCHIVO_GRANDE;
    case 'TIPO_NO_ADMITIDO':
      return MENSAJE_TIPO_NO_ADMITIDO;
    case 'MARCA_NO_ENCONTRADA':
      return MENSAJE_MARCA_NO_ENCONTRADA;
    case 'CATALOGO_NO_ENCONTRADO':
      return MENSAJE_CATALOGO_NO_ENCONTRADO;
    case 'CODIGO_NO_ENCONTRADO':
      return MENSAJE_CODIGO_NO_ENCONTRADO;
    case 'DATOS_INVALIDOS':
      return MENSAJE_DATOS_INVALIDOS;
    default:
      break;
  }
  switch (error.estado) {
    case 400:
      return MENSAJE_DATOS_INVALIDOS;
    case 403:
      return MENSAJE_SIN_PERMISO;
    case 404:
      // En POST /catalogos el 404 significa que `marcaId` no existe (contrato).
      return opciones.alPublicar ? MENSAJE_MARCA_NO_ENCONTRADA : MENSAJE_CATALOGO_NO_ENCONTRADO;
    case 413:
      return MENSAJE_ARCHIVO_GRANDE;
    case 415:
      return MENSAJE_TIPO_NO_ADMITIDO;
    case 429:
      return MENSAJE_LIMITE_INTENTOS;
    default:
      return error.mensaje;
  }
}

export const MENSAJE_FOTO_NO_ADMITIDA = 'Elige una foto JPG, PNG o WebP de hasta 2 MB que no esté dañada.';

/** D-187: errores al subir la foto de un producto; los demás, como en el resto de catálogos. */
export function mensajeDeErrorDeFoto(error: unknown): string {
  return error instanceof ErrorApi && [413, 415, 422].includes(error.estado)
    ? MENSAJE_FOTO_NO_ADMITIDA
    : mensajeDeErrorDeCatalogo(error);
}
