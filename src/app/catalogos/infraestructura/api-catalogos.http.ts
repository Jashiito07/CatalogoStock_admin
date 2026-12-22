import { HttpClient, HttpEventType, HttpResponse } from '@angular/common/http';
import { EnvironmentProviders, inject, Injectable, makeEnvironmentProviders } from '@angular/core';
import { filter, firstValueFrom, map, tap } from 'rxjs';

import { URL_API } from '../../compartido/infraestructura/http/url-api';
import { EstadoCatalogos } from '../aplicacion/estado-catalogos';
import { ApiCatalogos, EstadoReplica, NuevoCatalogo, VisorPdf } from '../aplicacion/puertos';
import { CambioZona, IndicePaginas } from '../dominio/botones-revista';
import { Catalogo, porcentajeDeSubida } from '../dominio/catalogo';
import { CambiosCodigo, CodigoCatalogo, IndiceCodigos } from '../dominio/codigo-catalogo';
import { VisorPdfNavegador } from './visor-pdf.navegador';

export const RUTA_CATALOGOS = '/catalogos';

interface ListaApi<T> {
  readonly elementos: readonly T[];
}

/**
 * URL de una ruta del contrato (`/api/v1/...`) con la **misma base que `URL_API`** (relativa en la
 * versión publicada, absoluta en desarrollo), para que el interceptor le ponga el token. Solo del
 * mismo servidor y dentro de la API: la imagen lleva la sesión y no debe ir a otro lado (S-14).
 */
export function resolverRutaApi(urlApi: string, ruta: string): string {
  const base = new URL(urlApi, 'http://panel.local');
  const completa = new URL(ruta, base);
  const prefijo = base.pathname.replace(/\/$/, '');
  if (completa.origin !== base.origin || !completa.pathname.startsWith(`${prefijo}/`)) {
    throw new Error('La imagen no es de la API.');
  }
  return `${urlApi.replace(/\/$/, '')}${completa.pathname.slice(prefijo.length)}${completa.search}`;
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

  listarPaginas(idCatalogo: string): Promise<IndicePaginas> {
    return firstValueFrom(this.http.get<IndicePaginas>(`${this.ruta(idCatalogo)}/paginas`));
  }

  async imagenPagina(url: string): Promise<Blob> {
    return firstValueFrom(this.http.get(resolverRutaApi(this.urlApi, url), { responseType: 'blob' }));
  }

  ajustarZonas(idCatalogo: string, cambios: readonly CambioZona[]): Promise<readonly CodigoCatalogo[]> {
    return firstValueFrom(
      this.http
        .patch<ListaApi<CodigoCatalogo>>(`${this.ruta(idCatalogo)}/zonas`, { cambios })
        .pipe(map((r) => r.elementos)),
    );
  }

  ponerFoto(idCatalogo: string, idsCodigos: readonly string[], archivo: File): Promise<readonly CodigoCatalogo[]> {
    const cuerpo = new FormData();
    cuerpo.append('codigos', idsCodigos.join(','));
    cuerpo.append('archivo', archivo, archivo.name);
    return firstValueFrom(
      this.http
        .post<ListaApi<CodigoCatalogo>>(`${this.ruta(idCatalogo)}/fotos`, cuerpo)
        .pipe(map((r) => r.elementos)),
    );
  }

  quitarFoto(idCatalogo: string, idsCodigos: readonly string[]): Promise<readonly CodigoCatalogo[]> {
    return firstValueFrom(
      this.http
        .delete<ListaApi<CodigoCatalogo>>(`${this.ruta(idCatalogo)}/fotos`, {
          params: { codigos: idsCodigos.join(',') },
        })
        .pipe(map((r) => r.elementos)),
    );
  }

  urlFoto(ruta: string): string {
    return resolverRutaApi(this.urlApi, ruta);
  }

  estadoReplica(): Promise<EstadoReplica> {
    return firstValueFrom(this.http.get<EstadoReplica>(`${this.base}/replica`));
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
