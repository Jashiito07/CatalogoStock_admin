import { ErrorApi } from '../../compartido/aplicacion/error-api';
import {
  MENSAJE_ERROR_INESPERADO,
  MENSAJE_PAGO_YA_REVISADO,
  MENSAJE_SIN_PERMISO,
  MENSAJE_TRANSICION,
  mensajeDeErrorDePagos,
} from './mensajes-pagos';

describe('mensajeDeErrorDePagos', () => {
  it('traduce los códigos del contrato', () => {
    expect(mensajeDeErrorDePagos(new ErrorApi('PAGO_YA_REVISADO', 'x', 409))).toBe(MENSAJE_PAGO_YA_REVISADO);
    expect(mensajeDeErrorDePagos(new ErrorApi('TRANSICION_NO_PERMITIDA', 'x', 409))).toBe(MENSAJE_TRANSICION);
    expect(mensajeDeErrorDePagos(new ErrorApi('PEDIDO_EN_REVISION', 'Primero resuelve la revisión del pedido.', 409))).toBe(
      'Primero resuelve la revisión del pedido.',
    );
    expect(mensajeDeErrorDePagos(new ErrorApi('PROHIBIDO', 'x', 403))).toBe(MENSAJE_SIN_PERMISO);
  });

  it('en un 400 usa el mensaje del campo; un error ajeno da el genérico', () => {
    expect(
      mensajeDeErrorDePagos(
        new ErrorApi('DATOS_INVALIDOS', 'x', 400, { errores: [{ campo: 'cuentas[0].numero', errores: ['Número mal.'] }] }),
      ),
    ).toBe('Número mal.');
    expect(mensajeDeErrorDePagos(new Error('x'))).toBe(MENSAJE_ERROR_INESPERADO);
  });
});
