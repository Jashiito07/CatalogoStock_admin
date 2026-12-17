/**
 * Programa de fidelidad del Vendedor (FID, D-102, D-128; contrato fidelidad.md): encender o apagar.
 * Los errores llegan como `ErrorApi`.
 */
export abstract class ApiFidelidad {
  /** GET /fidelidad/programa. */
  abstract programaActivo(): Promise<boolean>;
  /** PATCH /fidelidad/programa: devuelve el estado guardado. */
  abstract cambiarPrograma(activo: boolean): Promise<boolean>;
}
