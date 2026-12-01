import { TestBed } from '@angular/core/testing';

import { ErrorApi } from '../../compartido/aplicacion/error-api';
import { Catalogo } from '../dominio/catalogo';
import {
  ApiCatalogosFalsa,
  catalogoPrueba,
  crearApiCatalogosFalsa,
  crearVisorFalso,
  pdfPrueba,
  VisorPdfFalso,
} from '../pruebas/dobles-catalogos';
import { EstadoCatalogos } from './estado-catalogos';
import { MENSAJE_LIMITE_INTENTOS } from './mensajes-catalogos';
import { ApiCatalogos, VisorPdf } from './puertos';

describe('EstadoCatalogos (RF-CAT-01, D-65)', () => {
  let api: ApiCatalogosFalsa;
  let visor: VisorPdfFalso;
  let estado: EstadoCatalogos;

  beforeEach(() => {
    api = crearApiCatalogosFalsa();
    visor = crearVisorFalso();
    TestBed.configureTestingModule({
      providers: [
        EstadoCatalogos,
        { provide: ApiCatalogos, useValue: api },
        { provide: VisorPdf, useValue: visor },
      ],
    });
    estado = TestBed.inject(EstadoCatalogos);
  });

  it('cargar muestra la lista de la API y cuenta los vigentes', async () => {
    api.listar.mockResolvedValue([
      catalogoPrueba({ id: 'c1' }),
      catalogoPrueba({ id: 'c2', estado: 'ARCHIVADO' }),
    ]);
    await estado.cargar();
    expect(estado.elementos().map((c) => c.id)).toEqual(['c1', 'c2']);
    expect(estado.vigentes()).toBe(1);
    expect(estado.cargando()).toBe(false);
    expect(estado.error()).toBeNull();
  });

  it('si la carga falla guarda un mensaje claro', async () => {
    api.listar.mockRejectedValue(new ErrorApi('DEMASIADOS_INTENTOS', 'x', 429));
    await estado.cargar();
    expect(estado.error()).toBe(MENSAJE_LIMITE_INTENTOS);
    expect(estado.cargando()).toBe(false);
  });

  it('descarta una respuesta atrasada', async () => {
    let resolverPrimera: (lista: readonly Catalogo[]) => void = () => undefined;
    api.listar
      .mockReturnValueOnce(new Promise((resolver) => (resolverPrimera = resolver)))
      .mockResolvedValueOnce([catalogoPrueba({ id: 'nueva' })]);
    const primera = estado.cargar();
    await estado.cargar();
    resolverPrimera([catalogoPrueba({ id: 'vieja' })]);
    await primera;
    expect(estado.elementos().map((c) => c.id)).toEqual(['nueva']);
  });

  it('publicar envía el nombre sin espacios, pasa el progreso y recarga (el anterior queda archivado)', async () => {
    const archivo = pdfPrueba();
    const publicado = catalogoPrueba({ id: 'nuevo' });
    api.publicar.mockResolvedValue(publicado);
    api.listar.mockResolvedValue([publicado, catalogoPrueba({ id: 'viejo', estado: 'ARCHIVADO' })]);
    const alProgreso = vi.fn();

    const resultado = await estado.publicar(
      { marcaId: 'm1', nombre: '  Campaña 12  ', archivo },
      alProgreso,
    );

    expect(resultado).toBe(publicado);
    expect(api.publicar).toHaveBeenCalledWith(
      { marcaId: 'm1', nombre: 'Campaña 12', archivo },
      alProgreso,
    );
    expect(api.listar).toHaveBeenCalledTimes(1);
    expect(estado.elementos().find((c) => c.id === 'viejo')?.estado).toBe('ARCHIVADO');
  });

  it('eliminar llama a la API y recarga', async () => {
    await estado.eliminar('c1');
    expect(api.eliminar).toHaveBeenCalledWith('c1');
    expect(api.listar).toHaveBeenCalledTimes(1);
  });

  it('ver abre el PDF que descarga la API con el id del catálogo', async () => {
    await estado.ver('c1');
    expect(visor.abrir).toHaveBeenCalledTimes(1);
    expect(api.descargar).toHaveBeenCalledWith('c1');
  });
});
