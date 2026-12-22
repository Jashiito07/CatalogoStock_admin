import { CambioZona, IndicePaginas } from '../dominio/botones-revista';
import { Catalogo } from '../dominio/catalogo';
import { CambiosCodigo, CodigoCatalogo, IndiceCodigos } from '../dominio/codigo-catalogo';

/** Datos para publicar un catálogo: `multipart/form-data` con `archivo`, `marcaId` y `nombre`. */
export interface NuevoCatalogo {
  readonly marcaId: string;
  readonly nombre: string;
  readonly archivo: File;
}

/**
 * Puerto hacia la API de catálogos (docs/contrato-api/catalogos.md, «Endpoints»). Los errores
 * llegan como `ErrorApi` (compartido/aplicacion/error-api.ts).
 */
export abstract class ApiCatalogos {
  /** GET /catalogos: el Vendedor recibe todos los suyos, VIGENTE y ARCHIVADO. */
  abstract listar(): Promise<readonly Catalogo[]>;

  /**
   * POST /catalogos. 400 `DATOS_INVALIDOS`, 404 `MARCA_NO_ENCONTRADA`, 413
   * `ARCHIVO_DEMASIADO_GRANDE`, 415 `TIPO_NO_ADMITIDO` y 429 (10 subidas por hora). `alProgreso`
   * recibe el porcentaje real de subida (0 a 100).
   */
  abstract publicar(
    datos: NuevoCatalogo,
    alProgreso?: (porcentaje: number) => void,
  ): Promise<Catalogo>;

  /** GET /catalogos/{id}/archivo con el token: el PDF como `Blob`. 404 si no existe. */
  abstract descargar(id: string): Promise<Blob>;

  /** DELETE /catalogos/{id}. 204; 404 si no existe. */
  abstract eliminar(id: string): Promise<void>;

  /** GET /catalogos/{id}/codigos: el índice completo (D-91). 404 `CATALOGO_NO_ENCONTRADO`. */
  abstract listarCodigos(idCatalogo: string): Promise<IndiceCodigos>;

  /**
   * PATCH /catalogos/{id}/codigos/{idCodigo}. 400 `DATOS_INVALIDOS`, 404
   * `CATALOGO_NO_ENCONTRADO` o `CODIGO_NO_ENCONTRADO`.
   */
  abstract corregirCodigo(
    idCatalogo: string,
    idCodigo: string,
    cambios: CambiosCodigo,
  ): Promise<CodigoCatalogo>;

  /** D-119: GET /catalogos/{id}/paginas, las páginas de la revista. */
  abstract listarPaginas(idCatalogo: string): Promise<IndicePaginas>;

  /**
   * D-119: la imagen WebP de una página, con el token. `url` es la ruta del índice
   * (`/api/v1/catalogos/<id>/paginas/<n>`); solo se pide al mismo servidor de la API.
   */
  abstract imagenPagina(url: string): Promise<Blob>;

  /**
   * D-119, parte F: PATCH /catalogos/{id}/zonas, mueve o quita botones «Pedir» (todo o nada).
   * 400 `DATOS_INVALIDOS`, 404 `CATALOGO_NO_ENCONTRADO` o `CODIGO_NO_ENCONTRADO`.
   */
  abstract ajustarZonas(
    idCatalogo: string,
    cambios: readonly CambioZona[],
  ): Promise<readonly CodigoCatalogo[]>;

  /**
   * D-187: POST /catalogos/{id}/fotos (multipart `archivo` y `codigos`), la foto del producto que ve
   * el Cliente al tocar «Pedir». 413, 415 y 422 si la imagen no sirve; 404 como `ajustarZonas`.
   */
  abstract ponerFoto(idCatalogo: string, idsCodigos: readonly string[], archivo: File): Promise<readonly CodigoCatalogo[]>;

  /** D-187: DELETE /catalogos/{id}/fotos: el Cliente vuelve a ver el recorte de la página. */
  abstract quitarFoto(idCatalogo: string, idsCodigos: readonly string[]): Promise<readonly CodigoCatalogo[]>;

  /** D-187: dirección completa de una foto pública (`/api/v1/imagenes/<uuid>.webp`). */
  abstract urlFoto(ruta: string): string;

  /** D-174: GET /catalogos/replica, si los ajustes ya llegaron a producción. */
  abstract estadoReplica(): Promise<EstadoReplica>;
}

/** D-174: el envío de los ajustes de la revista de Pruebas a producción. */
export interface EstadoReplica {
  /** `false` en producción: allí no se envía nada. */
  readonly activa: boolean;
  /** Códigos ajustados que todavía no llegan. */
  readonly pendientes: number;
  readonly ultimoEnvio: string | null;
  /** Por qué no llega, listo para mostrar; `null` si todo va bien. */
  readonly problema: string | null;
}

/** Muestra un PDF descargado al Vendedor (en el navegador, en una pestaña nueva). */
export abstract class VisorPdf {
  /**
   * Abre el PDF que entrega `descargar`. Debe llamarse dentro del clic del Vendedor: la pestaña
   * se abre antes de la descarga para que el navegador no la bloquee.
   */
  abstract abrir(descargar: () => Promise<Blob>): Promise<void>;
}

/** El navegador no dejó abrir la pestaña nueva (bloqueo de ventanas emergentes). */
export class PestanaBloqueada extends Error {
  constructor() {
    super('Pestaña bloqueada');
    this.name = 'PestanaBloqueada';
  }
}
