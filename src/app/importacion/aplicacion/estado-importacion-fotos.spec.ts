import { TestBed } from '@angular/core/testing';

import { ErrorApi } from '../../compartido/aplicacion/error-api';
import { INTERVALO_SEGUIMIENTO_FOTOS_MS } from '../dominio/importacion';
import {
  AlmacenRecientesMemoria,
  ApiImportacionesFalsa,
  borradorPrueba,
  crearApiImportacionesFalsa,
  ID_IMPORTACION,
  importacionPrueba,
  paginaBorradoresPrueba,
  respuestaAprobacion,
} from '../pruebas/dobles-importacion';
import { EstadoImportacion } from './estado-importacion';
import { AlmacenImportacionesRecientes, ApiImportaciones } from './puertos';

const FOTO = { url: '/api/v1/importaciones/fotos/x.jpg', heredada: false };

describe('EstadoImportacion: fotos propuestas (D-64)', () => {
  let api: ApiImportacionesFalsa;
  let estado: EstadoImportacion;

  beforeEach(() => {
    vi.useFakeTimers();
    api = crearApiImportacionesFalsa();
    api.listarBorradores.mockResolvedValue(paginaBorradoresPrueba([borradorPrueba('b1')]));
    TestBed.configureTestingModule({
      providers: [
        EstadoImportacion,
        { provide: ApiImportaciones, useValue: api },
        { provide: AlmacenImportacionesRecientes, useClass: AlmacenRecientesMemoria },
      ],
    });
    estado = TestBed.inject(EstadoImportacion);
  });

  afterEach(() => {
    estado.detenerSeguimientoFotos();
    vi.useRealTimers();
  });

  it('mientras está en PROCESANDO consulta cada pocos segundos y al terminar recarga los borradores', async () => {
    api.obtener
      .mockResolvedValueOnce(importacionPrueba({ estadoFotos: 'PROCESANDO' }))
      .mockResolvedValueOnce(importacionPrueba({ estadoFotos: 'PROCESANDO' }))
      .mockResolvedValueOnce(importacionPrueba({ estadoFotos: 'LISTA', fotosPropuestas: 444 }));
    await estado.abrir(ID_IMPORTACION);
    expect(api.obtener).toHaveBeenCalledTimes(1);
    const cargasIniciales = api.listarBorradores.mock.calls.length;

    await vi.advanceTimersByTimeAsync(INTERVALO_SEGUIMIENTO_FOTOS_MS);
    expect(api.obtener).toHaveBeenCalledTimes(2);
    expect(api.listarBorradores.mock.calls.length).toBe(cargasIniciales);

    api.listarBorradores.mockResolvedValue(
      paginaBorradoresPrueba([borradorPrueba('b1', { foto: FOTO })]),
    );
    await vi.advanceTimersByTimeAsync(INTERVALO_SEGUIMIENTO_FOTOS_MS);
    expect(api.obtener).toHaveBeenCalledTimes(3);
    expect(estado.importacion()?.fotosPropuestas).toBe(444);
    expect(api.listarBorradores.mock.calls.length).toBe(cargasIniciales + 1);
    expect(estado.elementos()[0]?.foto).toEqual(FOTO);

    // Ya terminó: no hay más consultas.
    await vi.advanceTimersByTimeAsync(INTERVALO_SEGUIMIENTO_FOTOS_MS * 3);
    expect(api.obtener).toHaveBeenCalledTimes(3);
  });

  it('sin recorte en curso no consulta de nuevo', async () => {
    api.obtener.mockResolvedValue(importacionPrueba({ estadoFotos: 'LISTA', fotosPropuestas: 3 }));
    await estado.abrir(ID_IMPORTACION);
    await vi.advanceTimersByTimeAsync(INTERVALO_SEGUIMIENTO_FOTOS_MS * 3);
    expect(api.obtener).toHaveBeenCalledTimes(1);
  });

  it('un fallo de red no detiene el seguimiento', async () => {
    api.obtener
      .mockResolvedValueOnce(importacionPrueba({ estadoFotos: 'PROCESANDO' }))
      .mockRejectedValueOnce(new ErrorApi('SIN_CONEXION', 'x', 0))
      .mockResolvedValueOnce(importacionPrueba({ estadoFotos: 'FALLIDA' }));
    await estado.abrir(ID_IMPORTACION);
    await vi.advanceTimersByTimeAsync(INTERVALO_SEGUIMIENTO_FOTOS_MS);
    await vi.advanceTimersByTimeAsync(INTERVALO_SEGUIMIENTO_FOTOS_MS);
    expect(api.obtener).toHaveBeenCalledTimes(3);
    expect(estado.importacion()?.estadoFotos).toBe('FALLIDA');
  });

  it('detenerSeguimientoFotos (al salir de la pantalla) corta las consultas', async () => {
    api.obtener.mockResolvedValue(importacionPrueba({ estadoFotos: 'PROCESANDO' }));
    await estado.abrir(ID_IMPORTACION);
    estado.detenerSeguimientoFotos();
    await vi.advanceTimersByTimeAsync(INTERVALO_SEGUIMIENTO_FOTOS_MS * 3);
    expect(api.obtener).toHaveBeenCalledTimes(1);
  });

  it('recortarFotos envía el PDF de la importación abierta y empieza a seguir el recorte', async () => {
    api.obtener.mockResolvedValueOnce(importacionPrueba({ estadoFotos: null }));
    await estado.abrir(ID_IMPORTACION);
    const archivo = new File(['%PDF-1.4'], 'ECU_2026_C12.pdf', { type: 'application/pdf' });
    api.recortarFotos.mockResolvedValue(importacionPrueba({ estadoFotos: 'PROCESANDO' }));
    const alProgreso = vi.fn();

    await estado.recortarFotos(archivo, alProgreso);

    expect(api.recortarFotos).toHaveBeenCalledWith(ID_IMPORTACION, archivo, alProgreso);
    expect(estado.importacion()?.estadoFotos).toBe('PROCESANDO');
    api.obtener.mockResolvedValue(importacionPrueba({ estadoFotos: 'LISTA', fotosPropuestas: 444 }));
    await vi.advanceTimersByTimeAsync(INTERVALO_SEGUIMIENTO_FOTOS_MS);
    expect(estado.importacion()?.estadoFotos).toBe('LISTA');
  });

  it('quitarFoto hace PATCH con quitarFoto: true y actualiza la fila', async () => {
    api.listarBorradores.mockResolvedValue(
      paginaBorradoresPrueba([borradorPrueba('b1', { foto: FOTO })]),
    );
    await estado.abrir(ID_IMPORTACION);
    api.editarBorrador.mockResolvedValue(borradorPrueba('b1', { foto: null }));

    const actualizado = await estado.quitarFoto(estado.elementos()[0]!);

    expect(api.editarBorrador).toHaveBeenCalledWith('b1', { quitarFoto: true });
    expect(actualizado.foto).toBeNull();
    expect(estado.elementos()[0]?.foto).toBeNull();
  });

  it('asignarFotos llama a la API de la importación abierta', async () => {
    await estado.abrir(ID_IMPORTACION);
    api.asignarFotos.mockResolvedValue({ asignadas: 5, omitidas: 2 });
    expect(await estado.asignarFotos()).toEqual({ asignadas: 5, omitidas: 2 });
    expect(api.asignarFotos).toHaveBeenCalledWith(ID_IMPORTACION);
  });

  it('aprobar devuelve las fotos asignadas junto al resultado de cada borrador', async () => {
    await estado.abrir(ID_IMPORTACION);
    api.aprobar.mockResolvedValue(
      respuestaAprobacion([{ id: 'b1', estado: 'APROBADO', idProducto: 'p1' }], 1),
    );
    const resumen = await estado.aprobar(['b1']);
    expect(resumen).toEqual({ correctos: ['b1'], fallidos: [], fotosAsignadas: 1 });
  });

  it('urlFoto antepone el origen de la API', () => {
    expect(estado.urlFoto('/api/v1/importaciones/fotos/x.jpg')).toBe(
      'http://api.prueba/api/v1/importaciones/fotos/x.jpg',
    );
  });
});
