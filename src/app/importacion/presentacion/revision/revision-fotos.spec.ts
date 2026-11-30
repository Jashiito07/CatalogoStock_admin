import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { MessageService } from 'primeng/api';

import { ErrorApi } from '../../../compartido/aplicacion/error-api';
import { EstadoMarcas } from '../../../marcas/aplicacion/estado-marcas';
import { ApiMarcas } from '../../../marcas/aplicacion/puertos';
import { marcaPrueba } from '../../../productos/pruebas/dobles-productos';
import { EstadoImportacion } from '../../aplicacion/estado-importacion';
import { MENSAJE_PDF_DISTINTO } from '../../aplicacion/mensajes-importacion';
import { AlmacenImportacionesRecientes, ApiImportaciones } from '../../aplicacion/puertos';
import { Importacion } from '../../dominio/importacion';
import {
  AlmacenRecientesMemoria,
  ApiImportacionesFalsa,
  borradorPrueba,
  crearApiImportacionesFalsa,
  ID_IMPORTACION,
  ID_MARCA,
  importacionPrueba,
  paginaBorradoresPrueba,
  respuestaAprobacion,
} from '../../pruebas/dobles-importacion';
import { Revision } from './revision';

const FOTO = { url: '/api/v1/importaciones/fotos/a.jpg', heredada: false };
const FOTO_HEREDADA = { url: '/api/v1/importaciones/fotos/b.jpg', heredada: true };

describe('Revision: fotos propuestas desde el PDF (D-64)', () => {
  let api: ApiImportacionesFalsa;
  let avisos: { add: ReturnType<typeof vi.fn> };
  let harness: RouterTestingHarness;
  let elemento: HTMLElement;
  let componente: Revision;

  const conFoto = borradorPrueba('b1', { nombre: 'Crema hidratante', foto: FOTO });
  const heredada = borradorPrueba('b2', { nombre: 'Labial tono 2', foto: FOTO_HEREDADA });
  const sinFoto = borradorPrueba('b3', { nombre: 'Perfume', foto: null });

  async function estable(): Promise<void> {
    await harness.fixture.whenStable();
    await new Promise((resolver) => setTimeout(resolver, 0));
    await harness.fixture.whenStable();
    harness.detectChanges();
  }

  async function abrir(importacion: Importacion): Promise<void> {
    window.matchMedia ??= ((consulta: string) =>
      ({
        matches: false,
        media: consulta,
        addEventListener: () => undefined,
        removeEventListener: () => undefined,
      }) as unknown as MediaQueryList) as typeof window.matchMedia;
    api.obtener.mockResolvedValue(importacion);
    avisos = { add: vi.fn() };
    await TestBed.configureTestingModule({
      providers: [
        provideRouter([{ path: 'productos/importar/:id', component: Revision }]),
        { provide: MessageService, useValue: avisos },
        EstadoMarcas,
        EstadoImportacion,
        {
          provide: ApiMarcas,
          useValue: { listar: vi.fn().mockResolvedValue([marcaPrueba(ID_MARCA, 'Yanbal')]) },
        },
        { provide: ApiImportaciones, useValue: api },
        { provide: AlmacenImportacionesRecientes, useClass: AlmacenRecientesMemoria },
      ],
    }).compileComponents();
    harness = await RouterTestingHarness.create();
    componente = await harness.navigateByUrl(`/productos/importar/${ID_IMPORTACION}`, Revision);
    elemento = harness.routeNativeElement as HTMLElement;
    await estable();
  }

  beforeEach(() => {
    api = crearApiImportacionesFalsa();
    api.listarBorradores.mockResolvedValue(paginaBorradoresPrueba([conFoto, heredada, sinFoto]));
  });

  afterEach(() => {
    harness.fixture.destroy();
    document.body.querySelectorAll('.p-dialog-mask, .p-confirmdialog').forEach((n) => n.remove());
  });

  const q = (selector: string) => elemento.querySelector<HTMLElement>(selector);
  const filas = () => Array.from(elemento.querySelectorAll<HTMLElement>('[data-prueba="fila-borrador"]'));
  const botonDeConfirmacion = (texto: string) =>
    Array.from(document.body.querySelectorAll<HTMLButtonElement>('.p-confirmdialog button')).find((b) =>
      b.textContent?.includes(texto),
    );

  it('cada fila muestra su miniatura con la URL absoluta, o «Sin foto»', async () => {
    await abrir(importacionPrueba({ estadoFotos: 'LISTA', fotosPropuestas: 2 }));
    const [primera, segunda, tercera] = filas();
    const imagen = primera?.querySelector<HTMLImageElement>('[data-prueba="miniatura-foto"]');
    expect(imagen?.getAttribute('src')).toBe('http://api.prueba/api/v1/importaciones/fotos/a.jpg');
    expect(imagen?.getAttribute('alt')).toBe('Foto propuesta de Crema hidratante');
    expect(segunda?.querySelector('[data-prueba="miniatura-foto"]')).not.toBeNull();
    expect(tercera?.querySelector('[data-prueba="miniatura-foto"]')).toBeNull();
    expect(tercera?.querySelector('[data-prueba="sin-foto"]')?.textContent).toContain('Sin foto');
  });

  it('DEC-09: la foto heredada de la ficha lleva el aviso para revisar el tono', async () => {
    await abrir(importacionPrueba({ estadoFotos: 'LISTA', fotosPropuestas: 2 }));
    const [primera, segunda] = filas();
    expect(primera?.querySelector('[data-prueba="foto-heredada"]')).toBeNull();
    expect(segunda?.querySelector('[data-prueba="foto-heredada"]')).not.toBeNull();
    expect(segunda?.textContent).toContain('Foto de la ficha: revisa que sea la de este tono');
  });

  it('LISTA: muestra cuántas fotos se propusieron', async () => {
    await abrir(importacionPrueba({ estadoFotos: 'LISTA', fotosPropuestas: 444 }));
    expect(q('[data-prueba="cantidad-fotos"]')?.textContent).toContain('444 fotos propuestas');
    // Sin aprobados todavía no se ofrece asignar.
    expect(q('[data-prueba="asignar-fotos"]')).toBeNull();
  });

  it('PROCESANDO: avisa que se están preparando y no ofrece recortar', async () => {
    await abrir(importacionPrueba({ estadoFotos: 'PROCESANDO', fotosPropuestas: null }));
    expect(q('[data-prueba="fotos-procesando"]')?.textContent).toContain('Preparando las fotos');
    expect(q('[data-prueba="fotos-recortar"]')).toBeNull();
    componente.ngOnDestroy();
  });

  it('una importación sin recortar (anterior a D-64) ofrece «Recortar fotos»', async () => {
    await abrir(importacionPrueba({ estadoFotos: null }));
    expect(q('[data-prueba="fotos-recortar"]')?.textContent).toContain('todavía no tiene fotos');
    expect(q('[data-prueba="recortar-fotos"]')).not.toBeNull();
  });

  it('FALLIDA: explica que falló y ofrece «Recortar fotos»', async () => {
    await abrir(importacionPrueba({ estadoFotos: 'FALLIDA' }));
    expect(q('[data-prueba="fotos-recortar"]')?.textContent).toContain('No se pudieron preparar las fotos');
  });

  it('recortar sube el PDF elegido y avisa que se están preparando', async () => {
    await abrir(importacionPrueba({ estadoFotos: null }));
    api.recortarFotos.mockResolvedValue(importacionPrueba({ estadoFotos: 'PROCESANDO' }));
    const archivo = new File(['%PDF-1.4'], 'ECU_2026_C12.pdf', { type: 'application/pdf' });
    const cargador = { clear: vi.fn() };

    await componente.recortarFotos({ files: [archivo] }, cargador as never);
    await estable();

    expect(api.recortarFotos).toHaveBeenCalledWith(ID_IMPORTACION, archivo, expect.any(Function));
    expect(cargador.clear).toHaveBeenCalled();
    expect(avisos.add).toHaveBeenCalledWith(expect.objectContaining({ summary: 'Preparando fotos' }));
    expect(q('[data-prueba="fotos-procesando"]')).not.toBeNull();
    componente.ngOnDestroy();
  });

  it('recortar con otro PDF muestra el mensaje de PDF_DISTINTO', async () => {
    await abrir(importacionPrueba({ estadoFotos: 'FALLIDA' }));
    api.recortarFotos.mockRejectedValue(new ErrorApi('PDF_DISTINTO', 'x', 422));
    const archivo = new File(['%PDF-1.4'], 'otro.pdf', { type: 'application/pdf' });

    await componente.recortarFotos({ files: [archivo] }, { clear: vi.fn() } as never);

    expect(avisos.add).toHaveBeenCalledWith(
      expect.objectContaining({ severity: 'error', detail: MENSAJE_PDF_DISTINTO }),
    );
  });

  it('un archivo que no es PDF no se envía', async () => {
    await abrir(importacionPrueba({ estadoFotos: 'FALLIDA' }));
    const imagen = new File(['x'], 'foto.jpg', { type: 'image/jpeg' });
    await componente.recortarFotos({ files: [imagen] }, { clear: vi.fn() } as never);
    expect(api.recortarFotos).not.toHaveBeenCalled();
    expect(avisos.add).toHaveBeenCalledWith(expect.objectContaining({ severity: 'error' }));
  });

  it('RNF-12: «Quitar foto» pide confirmación y luego hace PATCH con quitarFoto', async () => {
    await abrir(importacionPrueba({ estadoFotos: 'LISTA', fotosPropuestas: 2 }));
    api.editarBorrador.mockResolvedValue({ ...conFoto, foto: null });

    filas()[0]?.querySelector<HTMLButtonElement>('[data-prueba="quitar-foto"] button')?.click();
    await estable();
    expect(api.editarBorrador).not.toHaveBeenCalled();
    expect(document.body.textContent).toContain('Se quitará la foto propuesta de «Crema hidratante»');

    botonDeConfirmacion('Quitar foto')?.click();
    await estable();

    expect(api.editarBorrador).toHaveBeenCalledWith('b1', { quitarFoto: true });
    expect(avisos.add).toHaveBeenCalledWith(expect.objectContaining({ summary: 'Foto quitada' }));
    expect(filas()[0]?.querySelector('[data-prueba="miniatura-foto"]')).toBeNull();
  });

  it('un borrador sin foto no tiene «Quitar foto»', async () => {
    await abrir(importacionPrueba({ estadoFotos: 'LISTA', fotosPropuestas: 2 }));
    expect(filas()[2]?.querySelector('[data-prueba="quitar-foto"]')).toBeNull();
  });

  it('con aprobados ofrece asignar las fotos y muestra el resultado', async () => {
    await abrir(
      importacionPrueba({
        estadoFotos: 'LISTA',
        fotosPropuestas: 444,
        totales: { pendientes: 3, aprobados: 72, descartados: 0, conAdvertencias: 0 },
      }),
    );
    api.asignarFotos.mockResolvedValue({ asignadas: 70, omitidas: 2 });

    q('[data-prueba="asignar-fotos"] button')?.click();
    await estable();

    expect(api.asignarFotos).toHaveBeenCalledWith(ID_IMPORTACION);
    expect(avisos.add).toHaveBeenCalledWith(
      expect.objectContaining({
        severity: 'success',
        detail: 'Se asignaron 70 fotos a productos sin imagen; 2 se omitieron (el producto ya tenía imágenes).',
      }),
    );
  });

  it('al aprobar informa las fotos que pasaron a los productos', async () => {
    await abrir(importacionPrueba({ estadoFotos: 'LISTA', fotosPropuestas: 2 }));
    api.aprobar.mockResolvedValue(
      respuestaAprobacion([{ id: 'b1', estado: 'APROBADO', idProducto: 'p1' }], 1),
    );

    await componente.aprobar([conFoto]);
    await estable();

    expect(q('[data-prueba="aviso-fotos"]')?.textContent).toContain('Se asignó 1 foto del catálogo');
  });
});
