import { TestBed } from '@angular/core/testing';

import { crearApiPedidosFalsa } from '../pruebas/dobles-pedidos';
import { EstadoPendientes } from './estado-pendientes';
import { ApiPedidos } from './puertos';

describe('EstadoPendientes (PAN-02)', () => {
  const totales: Record<string, number> = {
    'PAGO_EN_REVISION:': 2,
    ':true': 5,
    // Cancelados que conservan la marca: no esperan nada del Vendedor.
    'CANCELADO:true': 2,
    'CONFIRMADO:': 4,
    'PAGO_EN_REVISION:true': 1,
    'CONFIRMADO:true': 0,
  };

  function preparar() {
    const api = crearApiPedidosFalsa();
    api.listar.mockImplementation(async (c) => ({
      elementos: [],
      pagina: 1,
      tamanio: 1,
      total: totales[`${c.estado ?? ''}:${c.enRevision ?? ''}`] ?? 99,
    }));
    TestBed.configureTestingModule({ providers: [EstadoPendientes, { provide: ApiPedidos, useValue: api }] });
    return { api, estado: TestBed.inject(EstadoPendientes) };
  }

  it('cuenta cada grupo y no repite en el total un pedido que está en dos', async () => {
    const { estado } = preparar();
    await estado.cargar();
    expect(estado.seccion()).toEqual({
      estado: 'listo',
      datos: { pagosPorRevisar: 2, enRevision: 3, porPreparar: 4, total: 8 },
    });
  });

  it('si falla la primera vez lo dice; si falla después conserva lo último', async () => {
    const { api, estado } = preparar();
    api.listar.mockRejectedValueOnce(new Error('sin red'));
    await estado.cargar();
    expect(estado.seccion().estado).toBe('error');
    await estado.cargar();
    api.listar.mockRejectedValueOnce(new Error('sin red'));
    await estado.cargar();
    expect(estado.seccion().estado).toBe('listo');
  });
});
