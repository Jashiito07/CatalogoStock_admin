import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { interceptorErrores } from '../../compartido/infraestructura/http/interceptor-errores';
import { URL_API } from '../../compartido/infraestructura/http/url-api';
import { pedidoPrueba } from '../../pedidos/pruebas/dobles-pedidos';
import { CUENTA, pagoPrueba } from '../pruebas/dobles-pagos';
import { ApiPagosHttp } from './api-pagos.http';

const API = 'http://api.prueba/api/v1';

describe('ApiPagosHttp (contrato pagos.md)', () => {
  let api: ApiPagosHttp;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([interceptorErrores])),
        provideHttpClientTesting(),
        { provide: URL_API, useValue: API },
        ApiPagosHttp,
      ],
    });
    api = TestBed.inject(ApiPagosHttp);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('GET y PUT /vendedor/cuentas-bancarias', async () => {
    const lista = api.listarCuentas();
    http.expectOne(`${API}/vendedor/cuentas-bancarias`).flush({ elementos: [CUENTA] });
    expect(await lista).toEqual([CUENTA]);

    const guardar = api.guardarCuentas([CUENTA]);
    const peticion = http.expectOne(`${API}/vendedor/cuentas-bancarias`);
    expect(peticion.request.method).toBe('PUT');
    expect(peticion.request.body).toEqual({ cuentas: [CUENTA] });
    peticion.flush({ elementos: [CUENTA] });
    await guardar;
  });

  it('GET /pedidos/{id}/pagos y el comprobante como archivo', async () => {
    const pagos = api.pagosDelPedido('p1');
    http.expectOne(`${API}/pedidos/p1/pagos`).flush({ elementos: [pagoPrueba()] });
    expect(await pagos).toHaveLength(1);

    const archivo = api.comprobante('pago-1');
    const peticion = http.expectOne(`${API}/pagos/pago-1/comprobante`);
    expect(peticion.request.responseType).toBe('blob');
    peticion.flush(new Blob(['x'], { type: 'image/jpeg' }));
    expect((await archivo).type).toBe('image/jpeg');
  });

  it('D-189: lista las devoluciones por resolver y envía el resultado', async () => {
    const lista = api.devoluciones();
    http.expectOne(`${API}/vendedor/devoluciones`).flush({ elementos: [] });
    expect(await lista).toEqual([]);

    const resolver = api.resolverDevolucion('pago-1', 'DEVUELTO');
    const peticion = http.expectOne(`${API}/pagos/pago-1/devolucion`);
    expect(peticion.request.body).toEqual({ resultado: 'DEVUELTO' });
    peticion.flush({ pedido: pedidoPrueba(), pago: pagoPrueba({ devolucion: 'DEVUELTO' }) });
    expect((await resolver).pago.devolucion).toBe('DEVUELTO');
  });

  it('D-191: aceptar y cobrar el efectivo', async () => {
    const aceptar = api.aceptarEfectivo('pago-1');
    http
      .expectOne({ method: 'POST', url: `${API}/pagos/pago-1/aceptar-efectivo` })
      .flush({ pedido: pedidoPrueba({ estado: 'CONFIRMADO' }), pago: pagoPrueba() });
    expect((await aceptar).pedido.estado).toBe('CONFIRMADO');
    const cobrar = api.cobrarEfectivo('pago-1');
    http
      .expectOne({ method: 'POST', url: `${API}/pagos/pago-1/cobrar-efectivo` })
      .flush({ pedido: pedidoPrueba(), pago: pagoPrueba() });
    await cobrar;
  });

  it('RN-02: confirmar envía verificado: true; rechazar envía el motivo', async () => {
    const confirmar = api.confirmar('pago-1');
    const c = http.expectOne(`${API}/pagos/pago-1/confirmar`);
    expect(c.request.body).toEqual({ verificado: true });
    c.flush({ pedido: pedidoPrueba({ estado: 'PAGO_CONFIRMADO' }), pago: pagoPrueba({ estado: 'CONFIRMADO' }) });
    expect((await confirmar).pedido.estado).toBe('PAGO_CONFIRMADO');

    const rechazar = api.rechazar('pago-1', 'No llegó');
    const r = http.expectOne(`${API}/pagos/pago-1/rechazar`);
    expect(r.request.body).toEqual({ motivo: 'No llegó' });
    r.flush({ pedido: pedidoPrueba({ estado: 'PAGO_RECHAZADO' }), pago: pagoPrueba({ estado: 'RECHAZADO' }) });
    await rechazar;
  });
});
