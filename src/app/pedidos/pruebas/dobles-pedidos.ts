import { Mock } from 'vitest';

import { ApiPedidos, GeneradorIdCambio } from '../aplicacion/puertos';
import {
  Conflicto,
  ConsultaPedidos,
  EstadoAvance,
  LineaPedido,
  PaginaConflictos,
  PaginaPedidos,
  Pedido,
} from '../dominio/pedido';

export const ID_PEDIDO = 'c0a10000-0000-4000-8000-000000000001';
export const ID_CAMBIO = 'd0a10000-0000-4000-8000-000000000001';

export function lineaPrueba(parcial: Partial<LineaPedido> = {}): LineaPedido {
  return {
    id: 'l1',
    tipo: 'INMEDIATA',
    productoId: 'p1',
    catalogoId: null,
    codigos: [],
    nombre: 'Crema hidratante',
    precioUnitario: '12.50',
    cantidad: 2,
    total: '25.00',
    cantidadReservada: 2,
    senal: null,
    precioAnterior: null,
    ...parcial,
  };
}

export function pedidoPrueba(parcial: Partial<Pedido> = {}): Pedido {
  return {
    id: ID_PEDIDO,
    numero: 'P-000123',
    estado: 'RECIBIDO',
    enRevision: false,
    nota: null,
    notaRevision: null,
    subtotalInmediata: '25.00',
    subtotalEncargo: '0.00',
    total: '25.00',
    creadoEnDispositivo: '2026-12-07T15:30:00.000Z',
    creadoEn: '2026-12-07T15:31:00.000Z',
    actualizadoEn: '2026-12-07T15:31:00.000Z',
    cancelacion: null,
    lineas: [lineaPrueba()],
    cliente: { id: 'u1', nombre: 'Ana Pérez' },
    ...parcial,
  };
}

export function paginaPrueba(elementos: readonly Pedido[] = [pedidoPrueba()]): PaginaPedidos {
  return { elementos, pagina: 1, tamanio: 20, total: elementos.length };
}

export function conflictoPrueba(parcial: Partial<Conflicto> = {}): Conflicto {
  return {
    id: 'k1',
    pedidoId: ID_PEDIDO,
    numero: 'P-000123',
    tipo: 'STOCK',
    detalle: { productoId: 'p1', solicitada: 3, reservada: 1 },
    creadoEn: '2026-12-07T15:31:00.000Z',
    resueltoEn: null,
    ...parcial,
  };
}

/** Doble de `ApiPedidos` con funciones de Vitest para comprobar las llamadas. */
export interface ApiPedidosFalsa extends ApiPedidos {
  listar: Mock<(consulta: ConsultaPedidos) => Promise<PaginaPedidos>>;
  obtener: Mock<(id: string) => Promise<Pedido>>;
  cancelar: Mock<(id: string, idCambio: string, motivo: string | null) => Promise<Pedido>>;
  resolverRevision: Mock<(id: string, nota: string) => Promise<Pedido>>;
  conflictos: Mock<(resueltos: boolean, pagina: number, tamanio: number) => Promise<PaginaConflictos>>;
  consultarCambioLinea: Mock<(id: string, idLinea: string, codigos: readonly string[]) => Promise<LineaPedido>>;
  cambiarLinea: Mock<(id: string, idLinea: string, codigos: readonly string[]) => Promise<Pedido>>;
  quitarLinea: Mock<(id: string, idLinea: string) => Promise<Pedido>>;
  anotarCostoEncomienda: Mock<(id: string, costo: string | null) => Promise<Pedido>>;
  avanzar: Mock<(id: string, estado: EstadoAvance) => Promise<Pedido>>;
}

export function crearApiPedidosFalsa(): ApiPedidosFalsa {
  return {
    listar: vi.fn().mockResolvedValue(paginaPrueba()),
    obtener: vi.fn().mockResolvedValue(pedidoPrueba()),
    cancelar: vi.fn().mockResolvedValue(pedidoPrueba({ estado: 'CANCELADO', cliente: undefined })),
    resolverRevision: vi.fn().mockResolvedValue(pedidoPrueba()),
    avanzar: vi.fn().mockResolvedValue(pedidoPrueba({ estado: 'CONFIRMADO', cliente: undefined })),
    consultarCambioLinea: vi.fn().mockResolvedValue(lineaPrueba()),
    cambiarLinea: vi.fn().mockResolvedValue(pedidoPrueba({ cliente: undefined })),
    quitarLinea: vi.fn().mockResolvedValue(pedidoPrueba({ cliente: undefined })),
    anotarCostoEncomienda: vi.fn().mockResolvedValue(pedidoPrueba({ cliente: undefined })),
    conflictos: vi.fn().mockResolvedValue({ elementos: [conflictoPrueba()], pagina: 1, tamanio: 20, total: 1 }),
  } as unknown as ApiPedidosFalsa;
}

export function crearGeneradorFalso(): GeneradorIdCambio {
  return { generar: vi.fn().mockReturnValue(ID_CAMBIO) };
}
