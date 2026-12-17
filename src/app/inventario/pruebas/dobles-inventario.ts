import { Mock } from 'vitest';

import { ApiInventario } from '../aplicacion/puertos';
import {
  AjusteStock,
  ConsultaInventario,
  Existencia,
  PaginaInventario,
  PaginaMovimientos,
  Reposicion,
} from '../dominio/inventario';

export const ID_PRODUCTO = 'b0a10000-0000-4000-8000-000000000001';

export function existenciaPrueba(parcial: Partial<Existencia> = {}): Existencia {
  return {
    producto: {
      id: ID_PRODUCTO,
      codigo: '43873',
      nombre: 'Crema hidratante',
      marca: { id: 'm1', nombre: 'Yanbal', color: '#FC5823' },
    },
    cantidad: 5,
    pendienteReposicion: false,
    fechaReposicion: null,
    disponibilidad: 'DISPONIBLE',
    automatica: true,
    actualizadoEn: '2026-12-03T15:00:00Z',
    ...parcial,
  };
}

export function paginaPrueba(
  elementos: readonly Existencia[] = [existenciaPrueba()],
): PaginaInventario {
  return {
    elementos,
    pagina: 1,
    tamanio: 20,
    total: elementos.length,
    resumen: { sinRegistrar: 0, disponibles: elementos.length, agotados: 0, pendientes: 0 },
  };
}

/** Doble de `ApiInventario` con funciones de Vitest para comprobar las llamadas. */
export interface ApiInventarioFalsa extends ApiInventario {
  listar: Mock<(consulta: ConsultaInventario) => Promise<PaginaInventario>>;
  ajustar: Mock<(idProducto: string, ajuste: AjusteStock) => Promise<Existencia>>;
  programarReposicion: Mock<(idProducto: string, reposicion: Reposicion) => Promise<Existencia>>;
  movimientos: Mock<(idProducto: string, pagina: number, tamanio: number) => Promise<PaginaMovimientos>>;
}

export function crearApiInventarioFalsa(): ApiInventarioFalsa {
  return {
    listar: vi.fn().mockResolvedValue(paginaPrueba()),
    ajustar: vi.fn().mockResolvedValue(existenciaPrueba()),
    programarReposicion: vi.fn().mockResolvedValue(existenciaPrueba()),
    movimientos: vi.fn().mockResolvedValue({ elementos: [], pagina: 1, tamanio: 10, total: 0 }),
  } as unknown as ApiInventarioFalsa;
}
