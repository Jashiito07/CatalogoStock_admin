import { HttpClient } from '@angular/common/http';
import { EnvironmentProviders, inject, Injectable, makeEnvironmentProviders } from '@angular/core';
import { firstValueFrom } from 'rxjs';

import { URL_API } from '../../compartido/infraestructura/http/url-api';
import { ApiFidelidad } from '../aplicacion/puertos';

interface RespuestaPrograma {
  readonly activo: boolean;
}

/** Adaptador HTTP del programa de fidelidad (contrato fidelidad.md). El token lo agrega el interceptor. */
@Injectable()
export class ApiFidelidadHttp extends ApiFidelidad {
  private readonly http = inject(HttpClient);
  private readonly urlApi = inject(URL_API);

  private get ruta(): string {
    return `${this.urlApi}/fidelidad/programa`;
  }

  async programaActivo(): Promise<boolean> {
    return (await firstValueFrom(this.http.get<RespuestaPrograma>(this.ruta))).activo === true;
  }

  async cambiarPrograma(activo: boolean): Promise<boolean> {
    return (await firstValueFrom(this.http.patch<RespuestaPrograma>(this.ruta, { activo }))).activo === true;
  }
}

export function proveerFidelidad(): EnvironmentProviders {
  return makeEnvironmentProviders([{ provide: ApiFidelidad, useClass: ApiFidelidadHttp }]);
}
