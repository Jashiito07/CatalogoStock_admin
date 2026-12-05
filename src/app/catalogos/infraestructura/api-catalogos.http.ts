import { HttpClient, HttpEventType, HttpResponse } from '@angular/common/http';
import { EnvironmentProviders, inject, Injectable, makeEnvironmentProviders } from '@angular/core';
import { filter, firstValueFrom, map, tap } from 'rxjs';

import { URL_API } from '../../compartido/infraestructura/http/url-api';
import { EstadoCatalogos } from '../aplicacion/estado-catalogos';
import { ApiCatalogos, NuevoCatalogo, VisorPdf } from '../aplicacion/puertos';
import { Catalogo, porcentajeDeSubida } from '../dominio/catalogo';
import { CambiosCodigo, CodigoCatalogo, IndiceCodigos } from '../dominio/codigo-catalogo';
import { VisorPdfNavegador } from './visor-pdf.navegador';

export const RUTA_CATALOGOS = '/catalogos';

interface ListaApi<T> {
  readonly elementos: readonly T[];
}

/**
 * Adaptador HTTP de `ApiCatalogos` (docs/contrato-api/catalogos.md). La publicación es
 * `multipart/form-data` con los campos `marcaId`, `nombre` y `archivo`; el navegador pone el
 * `Content-Type` con su límite, por eso no se fija a mano. El token lo agrega el interceptor de
 * autenticación también en la descarga del PDF.
 */
@Injectable()
export class ApiCatalogosHttp extends ApiCatalogos {
  private readonly http = inject(HttpClient);
  private readonly urlApi = inject(URL_API);

  private get base(): string {
    return `${this.urlApi}${RUTA_CATALOGOS}`;
  }

  private ruta(id: string): string {
    return `${this.base}/${encodeURIComponent(id)}`;
  }

  listar(): Promise<readonly Catalogo[]> {
    return firstValueFrom(
      this.http.get<ListaApi<Catalogo>>(this.base).pipe(map((r) => r.elementos)),
    );
  }

  /** POST multipart con el avance real de la subida; la respuesta llega al final como evento. */
  publicar(datos: NuevoCatalogo, alProgreso?: (porcentaje: number) => void): Promise<Catalogo> {
    const cuerpo = new FormData();
    cuerpo.append('marcaId', datos.marcaId);
    cuerpo.append('nombre', datos.nombre);
    cuerpo.append('archivo', datos.archivo, datos.archivo.name);
    const respuesta = this.http
      .post<Catalogo>(this.base, cuerpo, { observe: 'events', reportProgress: true })
      .pipe(
        tap((evento) => {
          if (evento.type === HttpEventType.UploadProgress) {
            alProgreso?.(porcentajeDeSubida(evento.loaded, evento.total));
          }
        }),
        filter((evento): evento is HttpResponse<Catalogo> => evento.type === HttpEventType.Response),
        map((evento) => evento.body as Catalogo),
      );
    return firstValueFrom(respuesta);
  }

  descargar(id: string): Promise<Blob> {
    return firstValueFrom(this.http.get(`${this.ruta(id)}/archivo`, { responseType: 'blob' }));
  }

  eliminar(id: string): Promise<void> {
    return firstValueFrom(this.http.delete<void>(this.ruta(id)));
  }

  listarCodigos(idCatalogo: string): Promise<IndiceCodigos> {
    return firstValueFrom(this.http.get<IndiceCodigos>(`${this.ruta(idCatalogo)}/codigos`));
  }

  corregirCodigo(
    idCatalogo: string,
    idCodigo: string,
    cambios: CambiosCodigo,
  ): Promise<CodigoCatalogo> {
    return firstValueFrom(
      this.http.patch<CodigoCatalogo>(
        `${this.ruta(idCatalogo)}/codigos/${encodeURIComponent(idCodigo)}`,
        cambios,
      ),
    );
  }
}

/** Adaptadores y estado del módulo `catalogos`. */
export function proveerCatalogos(): EnvironmentProviders {
  return makeEnvironmentProviders([
    { provide: ApiCatalogos, useClass: ApiCatalogosHttp },
    { provide: VisorPdf, useClass: VisorPdfNavegador },
    EstadoCatalogos,
  ]);
}
