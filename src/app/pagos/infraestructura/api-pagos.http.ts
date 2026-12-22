import { HttpClient } from '@angular/common/http';
import { EnvironmentProviders, inject, Injectable, makeEnvironmentProviders } from '@angular/core';
import { firstValueFrom } from 'rxjs';

import { URL_API } from '../../compartido/infraestructura/http/url-api';
import { ApiPagos, PedidoConPago } from '../aplicacion/puertos';
import { CuentaBancaria, DatosCuenta, DevolucionPendiente, Pago, ResultadoDevolucion } from '../dominio/pago';

/** Adaptador HTTP de `ApiPagos` (docs/contrato-api/pagos.md). */
@Injectable()
export class ApiPagosHttp extends ApiPagos {
  private readonly http = inject(HttpClient);
  private readonly urlApi = inject(URL_API);

  private ruta(...partes: string[]): string {
    return `${this.urlApi}/${partes.map((p, i) => (i % 2 === 1 ? encodeURIComponent(p) : p)).join('/')}`;
  }

  async listarCuentas(): Promise<readonly CuentaBancaria[]> {
    const cuerpo = await firstValueFrom(
      this.http.get<{ elementos: CuentaBancaria[] }>(`${this.urlApi}/vendedor/cuentas-bancarias`),
    );
    return cuerpo.elementos;
  }

  async guardarCuentas(cuentas: readonly DatosCuenta[]): Promise<readonly CuentaBancaria[]> {
    const cuerpo = await firstValueFrom(
      this.http.put<{ elementos: CuentaBancaria[] }>(`${this.urlApi}/vendedor/cuentas-bancarias`, { cuentas }),
    );
    return cuerpo.elementos;
  }

  async pagosDelPedido(idPedido: string): Promise<readonly Pago[]> {
    const cuerpo = await firstValueFrom(this.http.get<{ elementos: Pago[] }>(`${this.ruta('pedidos', idPedido)}/pagos`));
    return cuerpo.elementos;
  }

  comprobante(idPago: string): Promise<Blob> {
    return firstValueFrom(this.http.get(`${this.ruta('pagos', idPago)}/comprobante`, { responseType: 'blob' }));
  }

  confirmar(idPago: string): Promise<PedidoConPago> {
    return firstValueFrom(this.http.post<PedidoConPago>(`${this.ruta('pagos', idPago)}/confirmar`, { verificado: true }));
  }

  rechazar(idPago: string, motivo: string): Promise<PedidoConPago> {
    return firstValueFrom(this.http.post<PedidoConPago>(`${this.ruta('pagos', idPago)}/rechazar`, { motivo }));
  }

  aceptarEfectivo(idPago: string): Promise<PedidoConPago> {
    return firstValueFrom(this.http.post<PedidoConPago>(`${this.ruta('pagos', idPago)}/aceptar-efectivo`, {}));
  }

  cobrarEfectivo(idPago: string): Promise<PedidoConPago> {
    return firstValueFrom(this.http.post<PedidoConPago>(`${this.ruta('pagos', idPago)}/cobrar-efectivo`, {}));
  }

  async devoluciones(): Promise<readonly DevolucionPendiente[]> {
    const cuerpo = await firstValueFrom(
      this.http.get<{ elementos: DevolucionPendiente[] }>(`${this.urlApi}/vendedor/devoluciones`),
    );
    return cuerpo.elementos;
  }

  resolverDevolucion(idPago: string, resultado: ResultadoDevolucion): Promise<PedidoConPago> {
    return firstValueFrom(this.http.post<PedidoConPago>(`${this.ruta('pagos', idPago)}/devolucion`, { resultado }));
  }
}

/** Adaptadores del módulo `pagos`. */
export function proveerPagos(): EnvironmentProviders {
  return makeEnvironmentProviders([{ provide: ApiPagos, useClass: ApiPagosHttp }]);
}
