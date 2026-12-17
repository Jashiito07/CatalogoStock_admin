import {
  cuentasRepetidas,
  erroresDeCuenta,
  esPdf,
  etiquetaEstadoPago,
  fechaCorta,
  formatearMonto,
  MENSAJES_CUENTA,
  motivoValido,
  normalizarCuenta,
  severidadEstadoPago,
} from './pago';
import { CUENTA, pagoPrueba } from '../pruebas/dobles-pagos';

describe('Pagos en el panel (F7, D-120)', () => {
  it('limpia la cuenta igual que el servidor y la valida campo por campo', () => {
    expect(normalizarCuenta({ ...CUENTA, banco: '  Banco  Pichincha ', numero: '2200-123 456' })).toMatchObject({
      banco: 'Banco Pichincha',
      numero: '2200123456',
    });
    expect(erroresDeCuenta(CUENTA)).toEqual({});
    expect(erroresDeCuenta({ ...CUENTA, banco: 'B', numero: '12', titular: 'Al', identificacion: '123' })).toEqual({
      banco: MENSAJES_CUENTA.banco,
      numero: MENSAJES_CUENTA.numero,
      titular: MENSAJES_CUENTA.titular,
      identificacion: MENSAJES_CUENTA.identificacion,
    });
    expect(erroresDeCuenta({ ...CUENTA, identificacion: '1312345678001' })).toEqual({});
  });

  it('detecta la misma cuenta repetida (mismo banco y número)', () => {
    expect(cuentasRepetidas([CUENTA, { ...CUENTA, banco: 'banco pichincha' }, { ...CUENTA, numero: '99999' }])).toEqual([1]);
  });

  it('etiquetas, montos, fechas y tipo de comprobante', () => {
    expect(etiquetaEstadoPago('EN_REVISION')).toBe('Por revisar');
    expect(severidadEstadoPago('RECHAZADO')).toBe('danger');
    expect(formatearMonto('25.00')).toContain('25,00');
    expect(fechaCorta('2026-12-08')).toBe('08/12/2026');
    expect(esPdf(pagoPrueba({ comprobante: { tipo: 'application/pdf', tamanioBytes: 10 } }))).toBe(true);
    expect(esPdf(pagoPrueba())).toBe(false);
  });

  it('el motivo del rechazo lleva de 3 a 300 caracteres', () => {
    expect(motivoValido(' no ')).toBe(false);
    expect(motivoValido('No llegó a mi cuenta')).toBe(true);
    expect(motivoValido('x'.repeat(301))).toBe(false);
  });
});
