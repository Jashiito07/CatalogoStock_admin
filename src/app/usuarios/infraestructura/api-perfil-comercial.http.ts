import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { firstValueFrom } from 'rxjs';

import { URL_API } from '../../compartido/infraestructura/http/url-api';
import { ApiPerfilComercial } from '../aplicacion/perfil-comercial.puerto';
import { DatosPerfilComercial, PerfilComercial } from '../dominio/perfil-comercial';

export const RUTA_PERFIL_VENDEDOR = '/vendedor/perfil';

/**
 * `GET` y `PUT /vendedor/perfil` (contrato cuenta-y-politicas, §3; RF-USU-08). Solo el
 * Vendedor. Los errores llegan como `ErrorApi` por el interceptor de errores.
 */
@Injectable()
export class ApiPerfilComercialHttp extends ApiPerfilComercial {
  private readonly http = inject(HttpClient);
  private readonly urlApi = inject(URL_API);

  obtener(): Promise<PerfilComercial> {
    return firstValueFrom(this.http.get<PerfilComercial>(`${this.urlApi}${RUTA_PERFIL_VENDEDOR}`));
  }

  guardar(datos: DatosPerfilComercial): Promise<PerfilComercial> {
    return firstValueFrom(
      this.http.put<PerfilComercial>(`${this.urlApi}${RUTA_PERFIL_VENDEDOR}`, datos),
    );
  }
}
