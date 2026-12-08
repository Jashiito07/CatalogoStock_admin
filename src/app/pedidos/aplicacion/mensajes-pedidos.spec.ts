import { ErrorApi } from '../../compartido/aplicacion/error-api';
import {
  MENSAJE_DATOS_INVALIDOS,
  MENSAJE_ERROR_INESPERADO,
  MENSAJE_PEDIDO_NO_ENCONTRADO,
  MENSAJE_SIN_PERMISO,
  MENSAJE_SIN_REVISION,
  MENSAJE_TRANSICION_NO_PERMITIDA,
  mensajeDeErrorDePedidos,
} from './mensajes-pedidos';

describe('mensajeDeErrorDePedidos', () => {
  it('traduce los códigos del contrato a mensajes claros', () => {
    expect(mensajeDeErrorDePedidos(new ErrorApi('TRANSICION_NO_PERMITIDA', 'x', 409))).toBe(
      MENSAJE_TRANSICION_NO_PERMITIDA,
    );
    expect(mensajeDeErrorDePedidos(new ErrorApi('PEDIDO_SIN_REVISION', 'x', 409))).toBe(MENSAJE_SIN_REVISION);
    expect(mensajeDeErrorDePedidos(new ErrorApi('PEDIDO_NO_ENCONTRADO', 'x', 404))).toBe(
      MENSAJE_PEDIDO_NO_ENCONTRADO,
    );
  });

  it('usa el estado HTTP cuando el código no es propio', () => {
    expect(mensajeDeErrorDePedidos(new ErrorApi('DATOS_INVALIDOS', 'x', 400))).toBe(MENSAJE_DATOS_INVALIDOS);
    expect(mensajeDeErrorDePedidos(new ErrorApi('PROHIBIDO', 'x', 403))).toBe(MENSAJE_SIN_PERMISO);
    expect(mensajeDeErrorDePedidos(new ErrorApi('OTRO', 'Servidor ocupado', 500))).toBe('Servidor ocupado');
  });

  it('sin conexión usa el mensaje del interceptor; un error ajeno, el genérico', () => {
    expect(mensajeDeErrorDePedidos(new ErrorApi('SIN_CONEXION', 'Sin conexión con el servidor', 0))).toBe(
      'Sin conexión con el servidor',
    );
    expect(mensajeDeErrorDePedidos(new Error('x'))).toBe(MENSAJE_ERROR_INESPERADO);
  });
});
