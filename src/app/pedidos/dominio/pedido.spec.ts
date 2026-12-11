import {
  construirConsultaPedidos,
  descripcionConflicto,
  descripcionLinea,
  etiquetaEstado,
  explicacionSenal,
  formatearMonto,
  huboPago,
  lineasDeTipo,
  notaRevisionValida,
  OPCIONES_ESTADO,
  quienCancelo,
  sePuedeCancelar,
  severidadEstado,
  siguienteAvance,
  tienePagos,
  unidades,
} from './pedido';
import { conflictoPrueba, lineaPrueba, pedidoPrueba } from '../pruebas/dobles-pedidos';

describe('Pedido en el panel (F6)', () => {
  it('etiqueta los diez estados del DERCA y el filtro no ofrece «Pendiente de sincronización»', () => {
    expect(etiquetaEstado('PAGO_EN_REVISION')).toBe('Pago en revisión');
    expect(etiquetaEstado('CANCELADO')).toBe('Cancelado');
    expect(severidadEstado('PAGO_RECHAZADO')).toBe('danger');
    expect(OPCIONES_ESTADO[0]).toEqual({ valor: 'TODOS', etiqueta: 'Todos' });
    expect(OPCIONES_ESTADO).toHaveLength(10);
    expect(OPCIONES_ESTADO.some((o) => o.valor === 'PENDIENTE_SINCRONIZACION')).toBe(false);
  });

  it('PA-04: se cancela desde cualquier estado excepto Entregado y Cancelado', () => {
    expect(sePuedeCancelar(pedidoPrueba({ estado: 'RECIBIDO' }))).toBe(true);
    expect(sePuedeCancelar(pedidoPrueba({ estado: 'PREPARADO' }))).toBe(true);
    expect(sePuedeCancelar(pedidoPrueba({ estado: 'ENTREGADO' }))).toBe(false);
    expect(sePuedeCancelar(pedidoPrueba({ estado: 'CANCELADO' }))).toBe(false);
  });

  it('CA-21 / RN-17: el siguiente paso del Vendedor, sin saltar estados', () => {
    expect(siguienteAvance(pedidoPrueba({ estado: 'PAGO_CONFIRMADO' }))?.estado).toBe('CONFIRMADO');
    expect(siguienteAvance(pedidoPrueba({ estado: 'PAGO_CONFIRMADO', enRevision: true }))).toBeNull();
    expect(siguienteAvance(pedidoPrueba({ estado: 'CONFIRMADO' }))?.estado).toBe('PREPARADO');
    expect(siguienteAvance(pedidoPrueba({ estado: 'PREPARADO' }))?.estado).toBe('ENTREGADO');
    for (const estado of ['RECIBIDO', 'PENDIENTE_PAGO', 'PAGO_EN_REVISION', 'ENTREGADO', 'CANCELADO'] as const) {
      expect(siguienteAvance(pedidoPrueba({ estado }))).toBeNull();
    }
    expect(tienePagos(pedidoPrueba({ estado: 'RECIBIDO' }))).toBe(false);
    expect(tienePagos(pedidoPrueba({ estado: 'PAGO_EN_REVISION' }))).toBe(true);
  });

  it('PA-04: avisa de la devolución cuando ya hubo pago', () => {
    expect(huboPago(pedidoPrueba({ estado: 'PAGO_CONFIRMADO' }))).toBe(true);
    expect(huboPago(pedidoPrueba({ estado: 'CONFIRMADO' }))).toBe(true);
    expect(huboPago(pedidoPrueba({ estado: 'PAGO_EN_REVISION' }))).toBe(false);
    expect(huboPago(pedidoPrueba({ estado: 'RECIBIDO' }))).toBe(false);
  });

  it('D-113 y D-114: explica las señales de cada línea', () => {
    expect(explicacionSenal(lineaPrueba({ senal: 'SIN_STOCK', cantidad: 3, cantidadReservada: 1 }))).toBe(
      'Se reservaron 1 de 3; faltan 2.',
    );
    expect(explicacionSenal(lineaPrueba({ senal: 'SIN_STOCK', cantidad: 2, cantidadReservada: 0 }))).toBe(
      'No hay unidades para reservar (pidió 2).',
    );
    expect(explicacionSenal(lineaPrueba({ senal: 'CODIGO_NO_VIGENTE' }))).toContain('ni suma al total');
    expect(explicacionSenal(lineaPrueba())).toBeNull();
  });

  it('describe la línea por su tipo y separa las secciones', () => {
    const encargo = lineaPrueba({ id: 'l2', tipo: 'ENCARGO', codigos: ['4683', '5104'], productoId: null });
    expect(descripcionLinea(lineaPrueba())).toBe('Entrega inmediata');
    expect(descripcionLinea(encargo)).toBe('Por encargo · Cód. 4683 + 5104');
    const pedido = pedidoPrueba({ lineas: [lineaPrueba(), encargo] });
    expect(lineasDeTipo(pedido, 'ENCARGO').map((l) => l.id)).toEqual(['l2']);
    expect(unidades(pedido)).toBe(4);
  });

  it('formatea montos exactos y muestra «—» sin precio', () => {
    expect(formatearMonto('25.00')).toContain('25,00');
    expect(formatearMonto(null)).toBe('—');
  });

  it('dice quién canceló', () => {
    expect(quienCancelo({ por: 'CLIENTE', motivo: null, en: '' })).toBe('el cliente');
    expect(quienCancelo({ por: 'VENDEDOR', motivo: null, en: '' })).toBe('ti');
  });

  it('RN-12: describe cada conflicto en palabras', () => {
    expect(descripcionConflicto(conflictoPrueba())).toBe('Pidió 3 y solo se reservaron 1.');
    expect(
      descripcionConflicto(
        conflictoPrueba({ tipo: 'PRECIO', detalle: { posicion: 0, precioVisto: '10.00', precioServidor: '12.50' } }),
      ),
    ).toMatch(/^El cliente vio .*10,00.*se cobra .*12,50/);
    expect(
      descripcionConflicto(conflictoPrueba({ tipo: 'CODIGO', detalle: { catalogoId: 'c1', codigos: ['4683'] } })),
    ).toBe('El código 4683 ya no está en el catálogo vigente.');
    expect(descripcionConflicto(conflictoPrueba({ detalle: {} }))).toBe('No alcanzó el stock.');
  });

  it('arma la consulta sin filtros vacíos', () => {
    expect(construirConsultaPedidos(1, 20, 'TODOS', false)).toEqual({ pagina: 1, tamanio: 20 });
    expect(construirConsultaPedidos(2, 10, 'RECIBIDO', true)).toEqual({
      pagina: 2,
      tamanio: 10,
      estado: 'RECIBIDO',
      enRevision: true,
    });
  });

  it('RF-PED-08: la nota de revisión lleva de 3 a 300 caracteres', () => {
    expect(notaRevisionValida('  ok ')).toBe(false);
    expect(notaRevisionValida('Te lo traigo el lunes')).toBe(true);
    expect(notaRevisionValida('x'.repeat(301))).toBe(false);
  });
});
