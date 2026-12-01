import { DOCUMENT } from '@angular/common';
import { TestBed } from '@angular/core/testing';

import { PestanaBloqueada } from '../aplicacion/puertos';
import { ESPERA_LIBERAR_URL_MS, VisorPdfNavegador } from './visor-pdf.navegador';

interface PestanaFalsa {
  opener: unknown;
  location: { href: string };
  close: ReturnType<typeof vi.fn>;
}

function crearPestana(): PestanaFalsa {
  return { opener: {}, location: { href: '' }, close: vi.fn() };
}

describe('VisorPdfNavegador (abrir el PDF en una pestaña nueva)', () => {
  let abrir: ReturnType<typeof vi.fn>;
  let crearUrl: ReturnType<typeof vi.fn>;
  let liberarUrl: ReturnType<typeof vi.fn>;
  let programar: ReturnType<typeof vi.fn>;
  let visor: VisorPdfNavegador;

  beforeEach(() => {
    abrir = vi.fn();
    crearUrl = vi.fn().mockReturnValue('blob:catalogo');
    liberarUrl = vi.fn();
    programar = vi.fn();
    const ventana = {
      open: abrir,
      setTimeout: programar,
      URL: { createObjectURL: crearUrl, revokeObjectURL: liberarUrl },
    };
    TestBed.configureTestingModule({
      providers: [VisorPdfNavegador, { provide: DOCUMENT, useValue: { defaultView: ventana } }],
    });
    visor = TestBed.inject(VisorPdfNavegador);
  });

  it('abre la pestaña antes de descargar, carga la URL del Blob y la libera después', async () => {
    const pestana = crearPestana();
    abrir.mockReturnValue(pestana);
    let pestanaAbiertaAntes = false;
    const descargar = vi.fn(() => {
      pestanaAbiertaAntes = abrir.mock.calls.length === 1;
      return Promise.resolve(new Blob(['%PDF-1.7'], { type: 'application/pdf' }));
    });

    await visor.abrir(descargar);

    expect(pestanaAbiertaAntes).toBe(true);
    expect(pestana.location.href).toBe('blob:catalogo');
    expect(pestana.opener).toBeNull();
    expect(programar).toHaveBeenCalledWith(expect.any(Function), ESPERA_LIBERAR_URL_MS);
    (programar.mock.calls[0]?.[0] as () => void)();
    expect(liberarUrl).toHaveBeenCalledWith('blob:catalogo');
  });

  it('marca el Blob como PDF si el servidor no trae el tipo', async () => {
    abrir.mockReturnValue(crearPestana());
    await visor.abrir(() => Promise.resolve(new Blob(['%PDF-1.7'])));
    expect((crearUrl.mock.calls[0]?.[0] as Blob).type).toBe('application/pdf');
  });

  it('si la descarga falla cierra la pestaña y propaga el error', async () => {
    const pestana = crearPestana();
    abrir.mockReturnValue(pestana);
    const fallo = new Error('404');
    await expect(visor.abrir(() => Promise.reject(fallo))).rejects.toBe(fallo);
    expect(pestana.close).toHaveBeenCalled();
    expect(crearUrl).not.toHaveBeenCalled();
  });

  it('si el navegador bloquea la pestaña, reintenta con la URL y, si sigue bloqueada, avisa', async () => {
    abrir.mockReturnValue(null);
    await expect(
      visor.abrir(() => Promise.resolve(new Blob(['%PDF-1.7'], { type: 'application/pdf' }))),
    ).rejects.toBeInstanceOf(PestanaBloqueada);
    expect(abrir).toHaveBeenLastCalledWith('blob:catalogo', '_blank');
    expect(liberarUrl).toHaveBeenCalledWith('blob:catalogo');
  });

  it('si el reintento sí abre la pestaña, no falla', async () => {
    const pestana = crearPestana();
    abrir.mockReturnValueOnce(null).mockReturnValueOnce(pestana);
    await visor.abrir(() => Promise.resolve(new Blob(['%PDF-1.7'], { type: 'application/pdf' })));
    expect(pestana.opener).toBeNull();
  });
});
