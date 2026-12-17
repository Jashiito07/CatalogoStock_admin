import { CODIGOS_ERROR_LOCALES, ErrorApi } from '../../compartido/aplicacion/error-api';
import {
  MENSAJE_ARCHIVO_GRANDE,
  MENSAJE_CATALOGO_NO_ENCONTRADO,
  MENSAJE_DATOS_INVALIDOS,
  MENSAJE_ERROR_INESPERADO,
  MENSAJE_LIMITE_INTENTOS,
  MENSAJE_MARCA_NO_ENCONTRADA,
  MENSAJE_PESTANA_BLOQUEADA,
  MENSAJE_SIN_PERMISO,
  MENSAJE_TIPO_NO_ADMITIDO,
  mensajeDeErrorDeCatalogo,
} from './mensajes-catalogos';
import { PestanaBloqueada } from './puertos';

describe('mensajeDeErrorDeCatalogo (contrato catalogos.md)', () => {
  it('413 ARCHIVO_DEMASIADO_GRANDE y 415 TIPO_NO_ADMITIDO, por código o solo por estado', () => {
    expect(mensajeDeErrorDeCatalogo(new ErrorApi('ARCHIVO_DEMASIADO_GRANDE', 'x', 413))).toBe(
      MENSAJE_ARCHIVO_GRANDE,
    );
    expect(mensajeDeErrorDeCatalogo(new ErrorApi('ERROR_DESCONOCIDO', 'x', 413))).toBe(
      MENSAJE_ARCHIVO_GRANDE,
    );
    expect(mensajeDeErrorDeCatalogo(new ErrorApi('TIPO_NO_ADMITIDO', 'x', 415))).toBe(
      MENSAJE_TIPO_NO_ADMITIDO,
    );
    expect(mensajeDeErrorDeCatalogo(new ErrorApi('ERROR_DESCONOCIDO', 'x', 415))).toBe(
      MENSAJE_TIPO_NO_ADMITIDO,
    );
  });

  it('404: al publicar es la marca; si no, el catálogo (también con cuerpo Blob sin código)', () => {
    expect(
      mensajeDeErrorDeCatalogo(new ErrorApi('MARCA_NO_ENCONTRADA', 'x', 404), { alPublicar: true }),
    ).toBe(MENSAJE_MARCA_NO_ENCONTRADA);
    expect(
      mensajeDeErrorDeCatalogo(new ErrorApi('NO_ENCONTRADO', 'x', 404), { alPublicar: true }),
    ).toBe(MENSAJE_MARCA_NO_ENCONTRADA);
    expect(mensajeDeErrorDeCatalogo(new ErrorApi('CATALOGO_NO_ENCONTRADO', 'x', 404))).toBe(
      MENSAJE_CATALOGO_NO_ENCONTRADO,
    );
    expect(mensajeDeErrorDeCatalogo(new ErrorApi('ERROR_DESCONOCIDO', 'x', 404))).toBe(
      MENSAJE_CATALOGO_NO_ENCONTRADO,
    );
  });

  it('429 límite de intentos, 400 datos inválidos y 403 sin permiso', () => {
    expect(mensajeDeErrorDeCatalogo(new ErrorApi('DEMASIADOS_INTENTOS', 'x', 429))).toBe(
      MENSAJE_LIMITE_INTENTOS,
    );
    expect(mensajeDeErrorDeCatalogo(new ErrorApi('DATOS_INVALIDOS', 'x', 400))).toBe(
      MENSAJE_DATOS_INVALIDOS,
    );
    expect(mensajeDeErrorDeCatalogo(new ErrorApi('PROHIBIDO', 'x', 403))).toBe(MENSAJE_SIN_PERMISO);
  });

  it('sin conexión usa el mensaje del interceptor; pestaña bloqueada y errores ajenos tienen el suyo', () => {
    expect(
      mensajeDeErrorDeCatalogo(new ErrorApi(CODIGOS_ERROR_LOCALES.sinConexion, 'Sin conexión.', 0)),
    ).toBe('Sin conexión.');
    expect(mensajeDeErrorDeCatalogo(new PestanaBloqueada())).toBe(MENSAJE_PESTANA_BLOQUEADA);
    expect(mensajeDeErrorDeCatalogo(new Error('x'))).toBe(MENSAJE_ERROR_INESPERADO);
  });
});
