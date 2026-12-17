import { ConsultaPedidos, EstadoAvance, PaginaConflictos, PaginaPedidos, Pedido } from '../dominio/pedido';

/**
 * Puerto hacia la API de pedidos (docs/contrato-api/pedidos.md), vista del Vendedor. Los errores
 * llegan como `ErrorApi` (compartido/aplicacion/error-api.ts).
 */
export abstract class ApiPedidos {
  /** GET /pedidos: del más nuevo al más viejo, con `cliente`. Filtros `estado` y `enRevision`. */
  abstract listar(consulta: ConsultaPedidos): Promise<PaginaPedidos>;

  /** GET /pedidos/{id}: 404 `PEDIDO_NO_ENCONTRADO`. */
  abstract obtener(id: string): Promise<Pedido>;

  /** POST /pedidos/{id}/cancelar (PA-04, CA-22): 409 `TRANSICION_NO_PERMITIDA`. Idempotente por `idCambio`. */
  abstract cancelar(id: string, idCambio: string, motivo: string | null): Promise<Pedido>;

  /** POST /pedidos/{id}/revision (RF-PED-08): 409 `PEDIDO_SIN_REVISION`. */
  abstract resolverRevision(id: string, nota: string): Promise<Pedido>;

  /** POST /pedidos/{id}/avanzar (RF-PED-06, CA-21): Confirmado → Preparado → Entregado. */
  abstract avanzar(id: string, estado: EstadoAvance): Promise<Pedido>;

  /** GET /pedidos/conflictos (RF-SIN-06, RN-12). */
  abstract conflictos(resueltos: boolean, pagina: number, tamanio: number): Promise<PaginaConflictos>;
}

/** Genera el UUID de cada cambio (RNF-07): reenviar el mismo no repite la acción. */
export abstract class GeneradorIdCambio {
  abstract generar(): string;
}
