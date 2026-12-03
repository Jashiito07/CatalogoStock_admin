import {
  AjusteStock,
  ConsultaInventario,
  Existencia,
  PaginaInventario,
  PaginaMovimientos,
  Reposicion,
} from '../dominio/inventario';

/**
 * Puerto hacia la API de inventario (docs/contrato-api/inventario.md). Todas las rutas son
 * solo del Vendedor. Los errores llegan como `ErrorApi` (compartido/aplicacion/error-api.ts).
 */
export abstract class ApiInventario {
  /** GET /inventario: página con el resumen por estado. */
  abstract listar(consulta: ConsultaInventario): Promise<PaginaInventario>;

  /** PUT /inventario/{idProducto}: 400 `DATOS_INVALIDOS`, 404. */
  abstract ajustar(idProducto: string, ajuste: AjusteStock): Promise<Existencia>;

  /** PATCH /inventario/{idProducto}/reposicion: 400, 404, 409 `STOCK_SIN_REGISTRAR`. */
  abstract programarReposicion(idProducto: string, reposicion: Reposicion): Promise<Existencia>;

  /** GET /inventario/{idProducto}/movimientos: del más reciente al más antiguo. */
  abstract movimientos(idProducto: string, pagina: number, tamanio: number): Promise<PaginaMovimientos>;
}
