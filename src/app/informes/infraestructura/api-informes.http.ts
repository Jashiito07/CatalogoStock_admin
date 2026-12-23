import { DOCUMENT } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { EnvironmentProviders, inject, Injectable, makeEnvironmentProviders } from '@angular/core';
import { firstValueFrom } from 'rxjs';

import { URL_API } from '../../compartido/infraestructura/http/url-api';
import { ApiInformes, DescargadorArchivos } from '../aplicacion/puertos';
import { InformeVentas } from '../dominio/informe-ventas';

/** Adaptador HTTP de `ApiInformes` (docs/contrato-api/informes.md). */
@Injectable()
export class ApiInformesHttp extends ApiInformes {
  private readonly http = inject(HttpClient);
  private readonly urlApi = inject(URL_API);

  ventas(mes?: string): Promise<InformeVentas> {
    const params = mes === undefined ? undefined : { mes };
    return firstValueFrom(this.http.get<InformeVentas>(`${this.urlApi}/informes/ventas`, { params }));
  }
}

/** Safari empieza la descarga un poco después del clic: la dirección no se puede liberar enseguida. */
const ESPERA_LIBERAR_MS = 60_000;

/**
 * Tipo genérico a propósito: con el de Excel, el iPhone ofrece «Ver» y reemplaza el panel por un
 * visor que falla al recargar. Así solo descarga; el programa se elige por la extensión.
 */
const TIPO_DESCARGA = 'application/octet-stream';

@Injectable()
export class DescargadorNavegador extends DescargadorArchivos {
  private readonly documento = inject(DOCUMENT);

  descargar(nombre: string, contenido: Uint8Array<ArrayBuffer>): void {
    const url = URL.createObjectURL(new Blob([contenido], { type: TIPO_DESCARGA }));
    const enlace = this.documento.createElement('a');
    enlace.href = url;
    enlace.download = nombre;
    this.documento.body.append(enlace);
    enlace.click();
    enlace.remove();
    setTimeout(() => URL.revokeObjectURL(url), ESPERA_LIBERAR_MS);
  }
}

/** Adaptadores del módulo `informes`. */
export function proveerInformes(): EnvironmentProviders {
  return makeEnvironmentProviders([
    { provide: ApiInformes, useClass: ApiInformesHttp },
    { provide: DescargadorArchivos, useClass: DescargadorNavegador },
  ]);
}
