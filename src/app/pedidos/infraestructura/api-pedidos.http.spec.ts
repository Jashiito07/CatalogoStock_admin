import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { ErrorApi } from '../../compartido/aplicacion/error-api';
import { interceptorErrores } from '../../compartido/infraestructura/http/interceptor-errores';
import { URL_API } from '../../compartido/infraestructura/http/url-api';
import { conflictoPrueba, ID_CAMBIO, ID_PEDIDO, paginaPrueba, pedidoPrueba } from '../pruebas/dobles-pedidos';
import { ApiPedidosHttp } from './api-pedidos.http';
import { generarUuid } from './generar-uuid';

const API = 'http://api.prueba/api/v1';
const BASE = `${API}/pedidos`;

describe('ApiPedidosHttp (contrato pedidos.md)', () => {
  let api: ApiPedidosHttp;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([interceptorErrores])),
        provideHttpClientTesting(),
        { provide: URL_API, useValue: API },
        ApiPedidosHttp,
      ],
    });
    api = TestBed.inject(ApiPedidosHttp);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('GET /pedidos con paginación y solo los filtros presentes', async () => {
    const promesa = api.listar({ pagina: 2, tamanio: 10, estado: 'RECIBIDO', enRevision: true });
    const peticion = http.expectOne((r) => r.url === BASE);
    expect(peticion.request.method).toBe('GET');
    expect(peticion.request.params.keys().sort()).toEqual(['enRevision', 'estado', 'pagina', 'tamanio']);
    expect(peticion.request.params.get('enRevision')).toBe('true');
    peticion.flush(paginaPrueba());
    expect((await promesa).total).toBe(1);

    const sinFiltros = api.listar({ pagina: 1, tamanio: 20 });
    const segunda = http.expectOne((r) => r.url === BASE);
    expect(segunda.request.params.keys().sort()).toEqual(['pagina', 'tamanio']);
    segunda.flush(paginaPrueba([]));
    await sinFiltros;
  });

  it('GET /pedidos/{id}', async () => {
    const promesa = api.obtener(ID_PEDIDO);
    http.expectOne(`${BASE}/${ID_PEDIDO}`).flush(pedidoPrueba());
    expect((await promesa).numero).toBe('P-000123');
  });

  it('POST /pedidos/{id}/cancelar con idCambio y, si hay, el motivo', async () => {
    const promesa = api.cancelar(ID_PEDIDO, ID_CAMBIO, 'Sin stock');
    const peticion = http.expectOne(`${BASE}/${ID_PEDIDO}/cancelar`);
    expect(peticion.request.method).toBe('POST');
    expect(peticion.request.body).toEqual({ idCambio: ID_CAMBIO, motivo: 'Sin stock' });
    peticion.flush(pedidoPrueba({ estado: 'CANCELADO' }));
    expect((await promesa).estado).toBe('CANCELADO');

    const sinMotivo = api.cancelar(ID_PEDIDO, ID_CAMBIO, null);
    const segunda = http.expectOne(`${BASE}/${ID_PEDIDO}/cancelar`);
    expect(segunda.request.body).toEqual({ idCambio: ID_CAMBIO });
    segunda.flush(pedidoPrueba({ estado: 'CANCELADO' }));
    await sinMotivo;
  });

  it('POST /pedidos/{id}/revision con la nota', async () => {
    const promesa = api.resolverRevision(ID_PEDIDO, 'Te lo traigo el lunes');
    const peticion = http.expectOne(`${BASE}/${ID_PEDIDO}/revision`);
    expect(peticion.request.body).toEqual({ nota: 'Te lo traigo el lunes' });
    peticion.flush(pedidoPrueba());
    await promesa;
  });

  it('D-185: consulta, cambia y quita un producto sin precio', async () => {
    const linea = `${BASE}/${ID_PEDIDO}/lineas/l2`;
    const consulta = api.consultarCambioLinea(ID_PEDIDO, 'l2', ['100']);
    const pregunta = http.expectOne(`${linea}/consulta`);
    expect(pregunta.request.method).toBe('POST');
    expect(pregunta.request.body).toEqual({ codigos: ['100'] });
    pregunta.flush(pedidoPrueba().lineas[0]);
    await consulta;

    const cambio = api.cambiarLinea(ID_PEDIDO, 'l2', ['100', '200']);
    const peticion = http.expectOne(linea);
    expect(peticion.request.method).toBe('PUT');
    expect(peticion.request.body).toEqual({ codigos: ['100', '200'] });
    peticion.flush(pedidoPrueba());
    await cambio;

    const quitar = api.quitarLinea(ID_PEDIDO, 'l2');
    const borrado = http.expectOne(linea);
    expect(borrado.request.method).toBe('DELETE');
    borrado.flush(pedidoPrueba());
    await quitar;
  });

  it('POST /pedidos/{id}/avanzar con el estado siguiente (RF-PED-06)', async () => {
    const promesa = api.avanzar(ID_PEDIDO, 'PREPARADO');
    const peticion = http.expectOne(`${BASE}/${ID_PEDIDO}/avanzar`);
    expect(peticion.request.body).toEqual({ estado: 'PREPARADO' });
    peticion.flush(pedidoPrueba({ estado: 'PREPARADO' }));
    expect((await promesa).estado).toBe('PREPARADO');
  });

  it('GET /pedidos/conflictos con resueltos y paginación', async () => {
    const promesa = api.conflictos(true, 1, 20);
    const peticion = http.expectOne((r) => r.url === `${BASE}/conflictos`);
    expect(peticion.request.params.get('resueltos')).toBe('true');
    expect(peticion.request.params.get('pagina')).toBe('1');
    peticion.flush({ elementos: [conflictoPrueba()], pagina: 1, tamanio: 20, total: 1 });
    expect((await promesa).elementos).toHaveLength(1);
  });

  it('un 409 llega como ErrorApi con su código', async () => {
    const promesa = api.cancelar(ID_PEDIDO, ID_CAMBIO, null);
    http
      .expectOne(`${BASE}/${ID_PEDIDO}/cancelar`)
      .flush(
        { codigo: 'TRANSICION_NO_PERMITIDA', mensaje: 'No se puede' },
        { status: 409, statusText: 'Conflict' },
      );
    await expect(promesa).rejects.toBeInstanceOf(ErrorApi);
    await expect(promesa).rejects.toMatchObject({ codigo: 'TRANSICION_NO_PERMITIDA', estado: 409 });
  });
});

describe('generarUuid (RNF-07)', () => {
  const FORMATO = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

  it('genera UUID v4 distintos', () => {
    expect(generarUuid()).toMatch(FORMATO);
    expect(generarUuid()).not.toBe(generarUuid());
  });

  it('sin contexto seguro (sin randomUUID) usa getRandomValues', () => {
    const original = crypto.randomUUID;
    Object.defineProperty(crypto, 'randomUUID', { value: undefined, configurable: true });
    try {
      expect(generarUuid()).toMatch(FORMATO);
    } finally {
      Object.defineProperty(crypto, 'randomUUID', { value: original, configurable: true });
    }
  });
});
