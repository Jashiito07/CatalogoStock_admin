import { CODIGOS_ERROR_LOCALES, ErrorApi } from '../../compartido/aplicacion/error-api';
import {
  MENSAJE_ERROR_INESPERADO,
  MENSAJE_PRODUCTO_NO_ENCONTRADO,
  MENSAJE_SIN_PERMISO,
  MENSAJE_STOCK_SIN_REGISTRAR,
  mensajeDeErrorDeInventario,
} from './mensajes-inventario';

describe('mensajeDeErrorDeInventario', () => {
  it('traduce 403, 404 y 409 STOCK_SIN_REGISTRAR sin detalles técnicos', () => {
    expect(mensajeDeErrorDeInventario(new ErrorApi('NO_AUTORIZADO', 'x', 403))).toBe(MENSAJE_SIN_PERMISO);
    expect(mensajeDeErrorDeInventario(new ErrorApi('NO_ENCONTRADO', 'x', 404))).toBe(
      MENSAJE_PRODUCTO_NO_ENCONTRADO,
    );
    expect(mensajeDeErrorDeInventario(new ErrorApi('STOCK_SIN_REGISTRAR', 'x', 409))).toBe(
      MENSAJE_STOCK_SIN_REGISTRAR,
    );
  });

  it('en un 400 muestra el primer mensaje del campo que envía el servidor', () => {
    const error = new ErrorApi('DATOS_INVALIDOS', 'Datos inválidos', 400, {
      errores: [{ campo: 'nota', errores: ['Con el motivo «Otro», escribe una nota.'] }],
    });
    expect(mensajeDeErrorDeInventario(error)).toBe('Con el motivo «Otro», escribe una nota.');
  });

  it('sin conexión usa el mensaje del interceptor; un error desconocido, el genérico', () => {
    const sinConexion = new ErrorApi(CODIGOS_ERROR_LOCALES.sinConexion, 'Sin conexión', 0);
    expect(mensajeDeErrorDeInventario(sinConexion)).toBe('Sin conexión');
    expect(mensajeDeErrorDeInventario(new Error('x'))).toBe(MENSAJE_ERROR_INESPERADO);
  });
});
