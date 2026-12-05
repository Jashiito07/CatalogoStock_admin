import { TestBed } from '@angular/core/testing';

import { ErrorApi } from '../../compartido/aplicacion/error-api';
import {
  ApiCatalogosFalsa,
  codigoPrueba,
  crearApiCatalogosFalsa,
  ID_CATALOGO,
  indicePrueba,
} from '../pruebas/dobles-catalogos';
import { EstadoCodigos } from './estado-codigos';
import { MENSAJE_CATALOGO_NO_ENCONTRADO } from './mensajes-catalogos';
import { ApiCatalogos } from './puertos';

describe('EstadoCodigos (D-91)', () => {
  let api: ApiCatalogosFalsa;
  let estado: EstadoCodigos;

  const ohm = codigoPrueba();
  const sinPrecio = codigoPrueba({ id: 'k2', codigo: '51234', precio: null, precioNormal: null, advertencias: ['SIN_PRECIO'] });

  beforeEach(() => {
    api = crearApiCatalogosFalsa();
    TestBed.configureTestingModule({
      providers: [EstadoCodigos, { provide: ApiCatalogos, useValue: api }],
    });
    estado = TestBed.inject(EstadoCodigos);
  });

  it('carga el índice y empieza mostrando lo que hay por revisar', async () => {
    api.listarCodigos.mockResolvedValue(indicePrueba([ohm, sinPrecio]));
    await estado.cargar(ID_CATALOGO);
    expect(api.listarCodigos).toHaveBeenCalledWith(ID_CATALOGO);
    expect(estado.estadoLectura()).toBe('LISTA');
    expect(estado.resumen()).toEqual({ total: 2, sinPrecio: 1, porRevisar: 1 });
    expect(estado.visibles().map((c) => c.codigo)).toEqual(['51234']);
  });

  it('sin nada por revisar muestra todos', async () => {
    api.listarCodigos.mockResolvedValue(indicePrueba([ohm]));
    await estado.cargar(ID_CATALOGO);
    expect(estado.filtro()).toBe('TODOS');
    expect(estado.visibles()).toHaveLength(1);
  });

  it('corregir envía el PATCH y reemplaza el código con la respuesta del servidor', async () => {
    api.listarCodigos.mockResolvedValue(indicePrueba([ohm, sinPrecio]));
    api.corregirCodigo.mockResolvedValue({ ...sinPrecio, precio: '4.90', advertencias: [], corregido: true });
    await estado.cargar(ID_CATALOGO);
    await estado.corregir('k2', { precio: '4.90' });
    expect(api.corregirCodigo).toHaveBeenCalledWith(ID_CATALOGO, 'k2', { precio: '4.90' });
    expect(estado.resumen()).toEqual({ total: 2, sinPrecio: 0, porRevisar: 0 });
  });

  it('un error al cargar se explica sin detalles técnicos', async () => {
    api.listarCodigos.mockRejectedValue(new ErrorApi('CATALOGO_NO_ENCONTRADO', 'No existe.', 404));
    await estado.cargar(ID_CATALOGO);
    expect(estado.error()).toBe(MENSAJE_CATALOGO_NO_ENCONTRADO);
    expect(estado.cargando()).toBe(false);
  });
});
