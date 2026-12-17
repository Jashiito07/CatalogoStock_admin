import { HttpClient, HttpParams } from '@angular/common/http';
import { EnvironmentProviders, inject, Injectable, makeEnvironmentProviders } from '@angular/core';
import { firstValueFrom } from 'rxjs';

import { URL_API } from '../../compartido/infraestructura/http/url-api';
import { ApiInventario } from '../aplicacion/puertos';
import {
  AjusteStock,
  ConsultaInventario,
  Existencia,
  PaginaInventario,
  PaginaMovimientos,
  Reposicion,
} from '../dominio/inventario';

export const RUTA_INVENTARIO = '/inventario';

/** Adaptador HTTP de `ApiInventario` (docs/contrato-api/inventario.md). */
@Injectable()
export class ApiInventarioHttp extends ApiInventario {
  private readonly http = inject(HttpClient);
  private readonly urlApi = inject(URL_API);

  private get base(): string {
    return `${this.urlApi}${RUTA_INVENTARIO}`;
  }

  private ruta(idProducto: string): string {
    return `${this.base}/${encodeURIComponent(idProducto)}`;
  }

  listar(consulta: ConsultaInventario): Promise<PaginaInventario> {
    let params = new HttpParams()
      .set('pagina', String(consulta.pagina))
      .set('tamanio', String(consulta.tamanio));
    if (consulta.busqueda) {
      params = params.set('busqueda', consulta.busqueda);
    }
    if (consulta.marcaId) {
      params = params.set('marcaId', consulta.marcaId);
    }
    if (consulta.estado) {
      params = params.set('estado', consulta.estado);
    }
    return firstValueFrom(this.http.get<PaginaInventario>(this.base, { params }));
  }

  ajustar(idProducto: string, ajuste: AjusteStock): Promise<Existencia> {
    return firstValueFrom(this.http.put<Existencia>(this.ruta(idProducto), ajuste));
  }

  programarReposicion(idProducto: string, reposicion: Reposicion): Promise<Existencia> {
    return firstValueFrom(
      this.http.patch<Existencia>(`${this.ruta(idProducto)}/reposicion`, reposicion),
    );
  }

  movimientos(idProducto: string, pagina: number, tamanio: number): Promise<PaginaMovimientos> {
    const params = new HttpParams().set('pagina', String(pagina)).set('tamanio', String(tamanio));
    return firstValueFrom(
      this.http.get<PaginaMovimientos>(`${this.ruta(idProducto)}/movimientos`, { params }),
    );
  }
}

/** Adaptadores del módulo `inventario`. */
export function proveerInventario(): EnvironmentProviders {
  return makeEnvironmentProviders([{ provide: ApiInventario, useClass: ApiInventarioHttp }]);
}
