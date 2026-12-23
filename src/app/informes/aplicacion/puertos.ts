import { InformeVentas } from '../dominio/informe-ventas';

/** Puerto hacia la API de informes (docs/contrato-api/informes.md). Los errores llegan como `ErrorApi`. */
export abstract class ApiInformes {
  /** GET /informes/ventas; sin mes, el actual. */
  abstract ventas(mes?: string): Promise<InformeVentas>;
}

/** Entrega un archivo creado en el panel para que el navegador lo guarde. */
export abstract class DescargadorArchivos {
  abstract descargar(nombre: string, contenido: Uint8Array<ArrayBuffer>, tipo: string): void;
}
