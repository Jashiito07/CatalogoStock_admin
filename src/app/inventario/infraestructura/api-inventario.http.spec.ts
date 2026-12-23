import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { ErrorApi } from '../../compartido/aplicacion/error-api';
import { interceptorErrores } from '../../compartido/infraestructura/http/interceptor-errores';
import { URL_API } from '../../compartido/infraestructura/http/url-api';
import { existenciaPrueba, ID_PRODUCTO, paginaPrueba } from '../pruebas/dobles-inventario';
import { ApiInventarioHttp } from './api-inventario.http';

const API = 'http://api.prueba/api/v1';
const BASE = `${API}/inventario`;

describe('ApiInventarioHttp (contrato inventario.md)', () => {
  let api: ApiInventarioHttp;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([interceptorErrores])),
        provideHttpClientTesting(),
        { provide: URL_API, useValue: API },
        ApiInventarioHttp,
      ],
    });
    api = TestBed.inject(ApiInventarioHttp);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('GET /inventario con paginación y solo los filtros presentes', async () => {
    const promesa = api.listar({ pagina: 2, tamanio: 10, busqueda: 'crema', estado: 'AGOTADO' });
    const peticion = http.expectOne((r) => r.url === BASE);
    expect(peticion.request.method).toBe('GET');
    expect(peticion.request.params.keys().sort()).toEqual(['busqueda', 'estado', 'pagina', 'tamanio']);
    expect(peticion.request.params.get('estado')).toBe('AGOTADO');
    peticion.flush(paginaPrueba());
    expect((await promesa).resumen.disponibles).toBe(1);
  });

  it('PUT /inventario/{id} con cantidad, motivo y nota', async () => {
    const promesa = api.ajustar(ID_PRODUCTO, { cantidad: 3, cantidadVista: 5, motivo: 'OTRO', nota: 'Regalo' });
    const peticion = http.expectOne(`${BASE}/${ID_PRODUCTO}`);
    expect(peticion.request.method).toBe('PUT');
    expect(peticion.request.body).toEqual({ cantidad: 3, cantidadVista: 5, motivo: 'OTRO', nota: 'Regalo' });
    peticion.flush(existenciaPrueba({ cantidad: 3 }));
    expect((await promesa).cantidad).toBe(3);
  });

  it('PATCH /inventario/{id}/reposicion', async () => {
    const promesa = api.programarReposicion(ID_PRODUCTO, { pendiente: true, fecha: '2026-12-20' });
    const peticion = http.expectOne(`${BASE}/${ID_PRODUCTO}/reposicion`);
    expect(peticion.request.method).toBe('PATCH');
    expect(peticion.request.body).toEqual({ pendiente: true, fecha: '2026-12-20' });
    peticion.flush(existenciaPrueba());
    await promesa;
  });

  it('GET /inventario/{id}/movimientos con página y tamaño', async () => {
    const promesa = api.movimientos(ID_PRODUCTO, 1, 10);
    const peticion = http.expectOne((r) => r.url === `${BASE}/${ID_PRODUCTO}/movimientos`);
    expect(peticion.request.params.get('pagina')).toBe('1');
    expect(peticion.request.params.get('tamanio')).toBe('10');
    peticion.flush({ elementos: [], pagina: 1, tamanio: 10, total: 0 });
    expect((await promesa).total).toBe(0);
  });

  it('un 409 llega como ErrorApi con su código', async () => {
    const promesa = api.programarReposicion(ID_PRODUCTO, { pendiente: true });
    http
      .expectOne(`${BASE}/${ID_PRODUCTO}/reposicion`)
      .flush(
        { codigo: 'STOCK_SIN_REGISTRAR', mensaje: 'Registra primero el stock.', detalles: {} },
        { status: 409, statusText: 'Conflict' },
      );
    await expect(promesa).rejects.toBeInstanceOf(ErrorApi);
    await expect(promesa).rejects.toMatchObject({ codigo: 'STOCK_SIN_REGISTRAR', estado: 409 });
  });
});
