import { Mock } from 'vitest';

import { pedidoPrueba } from '../../pedidos/pruebas/dobles-pedidos';
import { ApiPagos, PedidoConPago } from '../aplicacion/puertos';
import { CuentaBancaria, DatosCuenta, DevolucionPendiente, Pago, ResultadoDevolucion } from '../dominio/pago';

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
    montoEfectivo: null,
    montoRecibido: '25.00',
    totalPedido: '25.00',
    montoCoincide: true,
    fecha: '2026-12-08',
    referencia: 'REF-123',
    comprobante: { tipo: 'image/jpeg', tamanioBytes: 1200 },
    lectura: 'PARECE',
    repetidoEn: null,
    porCobrar: false,
    cobradoEn: null,
    motivoRechazo: null,
    creadoEn: '2026-12-08T20:00:00.000Z',
    revisadoEn: null,
    devolucion: null,
    ...parcial,
  };
}

export function efectivoPrueba(parcial: Partial<Pago> = {}): Pago {
  return pagoPrueba({ metodo: 'EFECTIVO', referencia: null, comprobante: null, lectura: null, ...parcial });
}

export interface ApiPagosFalsa extends ApiPagos {
  listarCuentas: Mock<() => Promise<readonly CuentaBancaria[]>>;
  guardarCuentas: Mock<(cuentas: readonly DatosCuenta[]) => Promise<readonly CuentaBancaria[]>>;
  pagosDelPedido: Mock<(idPedido: string) => Promise<readonly Pago[]>>;
  comprobante: Mock<(idPago: string) => Promise<Blob>>;
  confirmar: Mock<(idPago: string) => Promise<PedidoConPago>>;
  rechazar: Mock<(idPago: string, motivo: string) => Promise<PedidoConPago>>;
  aceptarEfectivo: Mock<(idPago: string) => Promise<PedidoConPago>>;
  cobrarEfectivo: Mock<(idPago: string) => Promise<PedidoConPago>>;
  devoluciones: Mock<() => Promise<readonly DevolucionPendiente[]>>;
  resolverDevolucion: Mock<(idPago: string, resultado: ResultadoDevolucion) => Promise<PedidoConPago>>;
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
    aceptarEfectivo: vi.fn().mockResolvedValue({
      pedido: pedidoPrueba({ estado: 'CONFIRMADO', cliente: undefined }),
      pago: efectivoPrueba({ estado: 'CONFIRMADO', porCobrar: true }),
    }),
    cobrarEfectivo: vi.fn().mockResolvedValue({
      pedido: pedidoPrueba({ estado: 'PREPARADO', cliente: undefined }),
      pago: efectivoPrueba({ estado: 'CONFIRMADO', cobradoEn: '2026-12-08T22:00:00.000Z' }),
    }),
    devoluciones: vi.fn().mockResolvedValue([]),
    resolverDevolucion: vi.fn().mockImplementation(async (_id: string, devolucion: ResultadoDevolucion) => ({
      pedido: pedidoPrueba({ estado: 'CANCELADO', cliente: undefined }),
      pago: pagoPrueba({ estado: devolucion === 'DEVUELTO' ? 'CONFIRMADO' : 'RECHAZADO', devolucion }),
    })),
  } as unknown as ApiPagosFalsa;
}
