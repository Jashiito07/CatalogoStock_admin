import { HttpEventType, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { ErrorApi } from '../../compartido/aplicacion/error-api';
import { interceptorErrores } from '../../compartido/infraestructura/http/interceptor-errores';
import { URL_API } from '../../compartido/infraestructura/http/url-api';
import { catalogoPrueba, ID_CATALOGO, pdfPrueba } from '../pruebas/dobles-catalogos';
import { ApiCatalogosHttp } from './api-catalogos.http';

const API = 'http://api.prueba/api/v1';
const BASE = `${API}/catalogos`;
const ID_MARCA = '6f1c0000-0000-4000-8000-000000000001';

describe('ApiCatalogosHttp (contrato catalogos.md, «Endpoints»)', () => {
  let api: ApiCatalogosHttp;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([interceptorErrores])),
        provideHttpClientTesting(),
        { provide: URL_API, useValue: API },
        ApiCatalogosHttp,
      ],
    });
    api = TestBed.inject(ApiCatalogosHttp);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('GET /catalogos devuelve los elementos', async () => {
    const promesa = api.listar();
    const peticion = http.expectOne(BASE);
    expect(peticion.request.method).toBe('GET');
    peticion.flush({ elementos: [catalogoPrueba()] });
    expect((await promesa).map((c) => c.id)).toEqual([ID_CATALOGO]);
  });

  it('POST /catalogos en multipart con marcaId, nombre y archivo', async () => {
    const promesa = api.publicar({ marcaId: ID_MARCA, nombre: 'Campaña 12', archivo: pdfPrueba() });
    const peticion = http.expectOne(BASE);
    expect(peticion.request.method).toBe('POST');
    const cuerpo = peticion.request.body as FormData;
    expect(cuerpo).toBeInstanceOf(FormData);
    expect(cuerpo.get('marcaId')).toBe(ID_MARCA);
    expect(cuerpo.get('nombre')).toBe('Campaña 12');
    expect((cuerpo.get('archivo') as File).name).toBe('campania-12.pdf');
    // El navegador fija el Content-Type con su límite.
    expect(peticion.request.headers.has('Content-Type')).toBe(false);
    peticion.flush(catalogoPrueba(), { status: 201, statusText: 'Created' });
    expect((await promesa).id).toBe(ID_CATALOGO);
  });

  it('informa el porcentaje real de subida y devuelve el catálogo al terminar', async () => {
    const porcentajes: number[] = [];
    const promesa = api.publicar(
      { marcaId: ID_MARCA, nombre: 'Campaña 12', archivo: pdfPrueba() },
      (p) => porcentajes.push(p),
    );
    const peticion = http.expectOne(BASE);
    expect(peticion.request.reportProgress).toBe(true);
    peticion.event({ type: HttpEventType.UploadProgress, loaded: 25, total: 100 });
    peticion.event({ type: HttpEventType.UploadProgress, loaded: 100, total: 100 });
    expect(porcentajes).toEqual([25, 100]);
    peticion.flush(catalogoPrueba(), { status: 201, statusText: 'Created' });
    expect((await promesa).id).toBe(ID_CATALOGO);
  });

  it.each([
    [400, 'DATOS_INVALIDOS'],
    [404, 'MARCA_NO_ENCONTRADA'],
    [413, 'ARCHIVO_DEMASIADO_GRANDE'],
    [415, 'TIPO_NO_ADMITIDO'],
    [429, 'DEMASIADOS_INTENTOS'],
  ])('un %i al publicar llega como ErrorApi %s', async (estado, codigo) => {
    const promesa = api.publicar({ marcaId: ID_MARCA, nombre: 'Campaña', archivo: pdfPrueba() });
    http
      .expectOne(BASE)
      .flush({ codigo, mensaje: 'x' }, { status: estado, statusText: 'Error' });
    const error = await promesa.catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ErrorApi);
    expect((error as ErrorApi).codigo).toBe(codigo);
    expect((error as ErrorApi).estado).toBe(estado);
  });

  it('GET /catalogos/{id}/archivo pide el PDF como Blob', async () => {
    const promesa = api.descargar(ID_CATALOGO);
    const peticion = http.expectOne(`${BASE}/${ID_CATALOGO}/archivo`);
    expect(peticion.request.method).toBe('GET');
    expect(peticion.request.responseType).toBe('blob');
    peticion.flush(new Blob(['%PDF-1.7'], { type: 'application/pdf' }));
    expect((await promesa).type).toBe('application/pdf');
  });

  it('DELETE /catalogos/{id}', async () => {
    const promesa = api.eliminar(ID_CATALOGO);
    const peticion = http.expectOne(`${BASE}/${ID_CATALOGO}`);
    expect(peticion.request.method).toBe('DELETE');
    peticion.flush(null, { status: 204, statusText: 'No Content' });
    await expect(promesa).resolves.toBeNull();
  });

  it('GET /catalogos/{id}/codigos devuelve el índice (D-91)', async () => {
    const promesa = api.listarCodigos(ID_CATALOGO);
    const peticion = http.expectOne(`${BASE}/${ID_CATALOGO}/codigos`);
    expect(peticion.request.method).toBe('GET');
    peticion.flush({ catalogo: { id: ID_CATALOGO, marcaId: ID_MARCA, estadoLectura: 'LISTA' }, elementos: [] });
    expect((await promesa).catalogo.estadoLectura).toBe('LISTA');
  });

  it('PATCH /catalogos/{id}/codigos/{idCodigo} con solo los cambios', async () => {
    const promesa = api.corregirCodigo(ID_CATALOGO, 'k1', { precio: '4.90', precioNormal: null });
    const peticion = http.expectOne(`${BASE}/${ID_CATALOGO}/codigos/k1`);
    expect(peticion.request.method).toBe('PATCH');
    expect(peticion.request.body).toEqual({ precio: '4.90', precioNormal: null });
    peticion.flush({ id: 'k1', codigo: '5054', nombre: 'Esmalte', precio: '4.90', precioNormal: null, pagina: 1, advertencias: [], corregido: true });
    expect((await promesa).corregido).toBe(true);
  });
});
