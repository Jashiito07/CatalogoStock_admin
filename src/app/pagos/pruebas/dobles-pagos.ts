import { Mock } from 'vitest';

import { pedidoPrueba } from '../../pedidos/pruebas/dobles-pedidos';
import { ApiPagos, PedidoConPago } from '../aplicacion/puertos';
import { CuentaBancaria, DatosCuenta, Pago } from '../dominio/pago';

export const CUENTA: CuentaBancaria = {
  id: 'k1',
  banco: 'Banco Pichincha',
  tipo: 'AHORROS',
  numero: '2200123456',
  titular: 'Carina Quintero',
  identificacion: '1312345678',
};

export function pagoPrueba(parcial: Partial<Pago> = {}): Pago {
  return {
    id: 'pago-1',
    pedidoId: 'c0a10000-0000-4000-8000-000000000001',
    metodo: 'TRANSFERENCIA',
    estado: 'EN_REVISION',
    monto: '25.00',
    totalPedido: '25.00',
    montoCoincide: true,
    fecha: '2026-12-08',
    referencia: 'REF-123',
    comprobante: { tipo: 'image/jpeg', tamanioBytes: 1200 },
    motivoRechazo: null,
    creadoEn: '2026-12-08T20:00:00.000Z',
    revisadoEn: null,
    ...parcial,
  };
}

export interface ApiPagosFalsa extends ApiPagos {
  listarCuentas: Mock<() => Promise<readonly CuentaBancaria[]>>;
  guardarCuentas: Mock<(cuentas: readonly DatosCuenta[]) => Promise<readonly CuentaBancaria[]>>;
  pagosDelPedido: Mock<(idPedido: string) => Promise<readonly Pago[]>>;
  comprobante: Mock<(idPago: string) => Promise<Blob>>;
  confirmar: Mock<(idPago: string) => Promise<PedidoConPago>>;
  rechazar: Mock<(idPago: string, motivo: string) => Promise<PedidoConPago>>;
}

export function crearApiPagosFalsa(): ApiPagosFalsa {
  return {
    listarCuentas: vi.fn().mockResolvedValue([CUENTA]),
    guardarCuentas: vi.fn().mockImplementation(async (cuentas: readonly DatosCuenta[]) =>
      cuentas.map((c, i) => ({ ...c, id: `k${i + 1}` })),
    ),
    pagosDelPedido: vi.fn().mockResolvedValue([pagoPrueba()]),
    comprobante: vi.fn().mockResolvedValue(new Blob(['x'], { type: 'image/jpeg' })),
    confirmar: vi.fn().mockResolvedValue({
      pedido: pedidoPrueba({ estado: 'PAGO_CONFIRMADO', cliente: undefined }),
      pago: pagoPrueba({ estado: 'CONFIRMADO', revisadoEn: '2026-12-08T21:00:00.000Z' }),
    }),
    rechazar: vi.fn().mockResolvedValue({
      pedido: pedidoPrueba({ estado: 'PAGO_RECHAZADO', cliente: undefined }),
      pago: pagoPrueba({ estado: 'RECHAZADO', motivoRechazo: 'No llegó' }),
    }),
  } as unknown as ApiPagosFalsa;
}
