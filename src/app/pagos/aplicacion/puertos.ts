import { CuentaBancaria, DatosCuenta, DevolucionPendiente, Pago, ResultadoDevolucion } from '../dominio/pago';
import { Pedido } from '../../pedidos/dominio/pedido';

export interface PedidoConPago {
  readonly pedido: Pedido;
  readonly pago: Pago;
}

/**
 * Puerto hacia la API de pagos (docs/contrato-api/pagos.md), vista del Vendedor. Los errores
 * llegan como `ErrorApi` (compartido/aplicacion/error-api.ts).
 */
export abstract class ApiPagos {
  /** GET /vendedor/cuentas-bancarias (D-120). */
  abstract listarCuentas(): Promise<readonly CuentaBancaria[]>;
  /** PUT /vendedor/cuentas-bancarias: reemplaza la lista (0 a 3). */
  abstract guardarCuentas(cuentas: readonly DatosCuenta[]): Promise<readonly CuentaBancaria[]>;
  /** GET /pedidos/{id}/pagos: del más nuevo al más viejo (PA-05). */
  abstract pagosDelPedido(idPedido: string): Promise<readonly Pago[]>;
  /** GET /pagos/{id}/comprobante (RNF-04): el archivo, con sesión. */
  abstract comprobante(idPago: string): Promise<Blob>;
  /** POST /pagos/{id}/confirmar con `verificado: true` (RN-02, CA-26). */
  abstract confirmar(idPago: string): Promise<PedidoConPago>;
  /** POST /pagos/{id}/rechazar con el motivo (CA-26). */
  abstract rechazar(idPago: string, motivo: string): Promise<PedidoConPago>;
  /** POST /pagos/{id}/aceptar-efectivo (D-191): el pedido queda Confirmado, por cobrar. */
  abstract aceptarEfectivo(idPago: string): Promise<PedidoConPago>;
  /** POST /pagos/{id}/cobrar-efectivo (D-191): el Vendedor ya tiene el dinero. */
  abstract cobrarEfectivo(idPago: string): Promise<PedidoConPago>;
  /** GET /vendedor/devoluciones (D-189): pedidos cancelados con dinero por resolver. */
  abstract devoluciones(): Promise<readonly DevolucionPendiente[]>;
  /** POST /pagos/{id}/devolucion (D-189). */
  abstract resolverDevolucion(idPago: string, resultado: ResultadoDevolucion): Promise<PedidoConPago>;
}
