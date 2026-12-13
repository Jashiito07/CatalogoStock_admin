import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { URL_API } from '../../compartido/infraestructura/http/url-api';
import { ApiFidelidadHttp } from './api-fidelidad.http';

const API = 'http://api.prueba/api/v1';

describe('ApiFidelidadHttp (contrato fidelidad.md)', () => {
  let api: ApiFidelidadHttp;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), { provide: URL_API, useValue: API }, ApiFidelidadHttp],
    });
    api = TestBed.inject(ApiFidelidadHttp);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('GET y PATCH /fidelidad/programa', async () => {
    const consulta = api.programaActivo();
    const get = http.expectOne(`${API}/fidelidad/programa`);
    expect(get.request.method).toBe('GET');
    get.flush({ activo: true });
    expect(await consulta).toBe(true);

    const cambio = api.cambiarPrograma(false);
    const patch = http.expectOne(`${API}/fidelidad/programa`);
    expect(patch.request.method).toBe('PATCH');
    expect(patch.request.body).toEqual({ activo: false });
    patch.flush({ activo: false });
    expect(await cambio).toBe(false);
  });
});
