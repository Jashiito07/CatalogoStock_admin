import { HttpClient, HttpParams } from '@angular/common/http';
import { EnvironmentProviders, inject, Injectable, makeEnvironmentProviders } from '@angular/core';
import { firstValueFrom } from 'rxjs';

import { URL_API } from '../../compartido/infraestructura/http/url-api';
import { ApiPedidos, GeneradorIdCambio } from '../aplicacion/puertos';
import { ConsultaPedidos, EstadoAvance, PaginaConflictos, LineaPedido, PaginaPedidos, Pedido } from '../dominio/pedido';
import { GeneradorIdCambioCrypto } from './generar-uuid';

export const RUTA_PEDIDOS = '/pedidos';

/** Adaptador HTTP de `ApiPedidos` (docs/contrato-api/pedidos.md). */
@Injectable()
export class ApiPedidosHttp extends ApiPedidos {
  private readonly http = inject(HttpClient);
  private readonly urlApi = inject(URL_API);

  private get base(): string {
    return `${this.urlApi}${RUTA_PEDIDOS}`;
  }

  private ruta(id: string): string {
    return `${this.base}/${encodeURIComponent(id)}`;
  }

  listar(consulta: ConsultaPedidos): Promise<PaginaPedidos> {
    let params = new HttpParams()
      .set('pagina', String(consulta.pagina))
      .set('tamanio', String(consulta.tamanio));
    if (consulta.estado) {
      params = params.set('estado', consulta.estado);
    }
    if (consulta.enRevision) {
      params = params.set('enRevision', 'true');
    }
    return firstValueFrom(this.http.get<PaginaPedidos>(this.base, { params }));
  }

  obtener(id: string): Promise<Pedido> {
    return firstValueFrom(this.http.get<Pedido>(this.ruta(id)));
  }

  cancelar(id: string, idCambio: string, motivo: string | null): Promise<Pedido> {
    const cuerpo = motivo ? { idCambio, motivo } : { idCambio };
    return firstValueFrom(this.http.post<Pedido>(`${this.ruta(id)}/cancelar`, cuerpo));
  }

  resolverRevision(id: string, nota: string): Promise<Pedido> {
    return firstValueFrom(this.http.post<Pedido>(`${this.ruta(id)}/revision`, { nota }));
  }

  avanzar(id: string, estado: EstadoAvance): Promise<Pedido> {
    return firstValueFrom(this.http.post<Pedido>(`${this.ruta(id)}/avanzar`, { estado }));
  }

  private rutaLinea(id: string, idLinea: string): string {
    return `${this.ruta(id)}/lineas/${encodeURIComponent(idLinea)}`;
  }

  consultarCambioLinea(id: string, idLinea: string, codigos: readonly string[]): Promise<LineaPedido> {
    return firstValueFrom(this.http.post<LineaPedido>(`${this.rutaLinea(id, idLinea)}/consulta`, { codigos }));
  }

  cambiarLinea(id: string, idLinea: string, codigos: readonly string[]): Promise<Pedido> {
    return firstValueFrom(this.http.put<Pedido>(this.rutaLinea(id, idLinea), { codigos }));
  }

  quitarLinea(id: string, idLinea: string): Promise<Pedido> {
    return firstValueFrom(this.http.delete<Pedido>(this.rutaLinea(id, idLinea)));
  }

  anotarCostoEncomienda(id: string, costo: string | null): Promise<Pedido> {
    return firstValueFrom(this.http.put<Pedido>(`${this.ruta(id)}/costo-encomienda`, { costo }));
  }

  conflictos(resueltos: boolean, pagina: number, tamanio: number): Promise<PaginaConflictos> {
    const params = new HttpParams()
      .set('resueltos', String(resueltos))
      .set('pagina', String(pagina))
      .set('tamanio', String(tamanio));
    return firstValueFrom(this.http.get<PaginaConflictos>(`${this.base}/conflictos`, { params }));
  }
}

/** Adaptadores del módulo `pedidos`. */
export function proveerPedidos(): EnvironmentProviders {
  return makeEnvironmentProviders([
    { provide: ApiPedidos, useClass: ApiPedidosHttp },
    { provide: GeneradorIdCambio, useClass: GeneradorIdCambioCrypto },
  ]);
}
