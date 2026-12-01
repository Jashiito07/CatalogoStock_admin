import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MessageService } from 'primeng/api';

import { ErrorApi } from '../../../compartido/aplicacion/error-api';
import { EstadoMarcas } from '../../../marcas/aplicacion/estado-marcas';
import { ApiMarcas } from '../../../marcas/aplicacion/puertos';
import { marcaPrueba } from '../../../productos/pruebas/dobles-productos';
import { EstadoCatalogos } from '../../aplicacion/estado-catalogos';
import { MENSAJE_ARCHIVO_GRANDE, MENSAJE_LIMITE_INTENTOS } from '../../aplicacion/mensajes-catalogos';
import { ApiCatalogos, VisorPdf } from '../../aplicacion/puertos';
import { Catalogo, MAX_BYTES_PDF } from '../../dominio/catalogo';
import {
  ApiCatalogosFalsa,
  catalogoPrueba,
  crearApiCatalogosFalsa,
  crearVisorFalso,
  pdfPrueba,
} from '../../pruebas/dobles-catalogos';
import { AVISO_ARCHIVAR, PublicarCatalogo } from './publicar-catalogo';

describe('PublicarCatalogo (RF-CAT-01, D-65)', () => {
  let api: ApiCatalogosFalsa;
  let avisos: { add: ReturnType<typeof vi.fn> };
  let fixture: ComponentFixture<PublicarCatalogo>;
  let elemento: HTMLElement;

  async function estable(): Promise<void> {
    await fixture.whenStable();
    await new Promise((resolver) => setTimeout(resolver, 0));
    await fixture.whenStable();
  }

  beforeEach(async () => {
    // jsdom no trae matchMedia y el panel de `p-select` lo consulta al abrirse.
    window.matchMedia ??= ((consulta: string) =>
      ({
        matches: false,
        media: consulta,
        addEventListener: () => undefined,
        removeEventListener: () => undefined,
      }) as unknown as MediaQueryList) as typeof window.matchMedia;
    // jsdom tampoco trae scrollIntoView, que `p-select` usa al reabrir con una opción elegida.
    Element.prototype.scrollIntoView ??= () => undefined;
    api = crearApiCatalogosFalsa();
    avisos = { add: vi.fn() };
    await TestBed.configureTestingModule({
      imports: [PublicarCatalogo],
      providers: [
        { provide: MessageService, useValue: avisos },
        EstadoMarcas,
        EstadoCatalogos,
        {
          provide: ApiMarcas,
          useValue: {
            listar: vi
              .fn()
              .mockResolvedValue([
                marcaPrueba('m1', 'Yanbal'),
                marcaPrueba('m2', 'Avon', { orden: 1 }),
                marcaPrueba('m3', 'Esika', { orden: 2, activa: false }),
              ]),
          },
        },
        { provide: ApiCatalogos, useValue: api },
        { provide: VisorPdf, useValue: crearVisorFalso() },
      ],
    }).compileComponents();
    fixture = TestBed.createComponent(PublicarCatalogo);
    elemento = fixture.nativeElement as HTMLElement;
    await estable();
  });

  afterEach(() => fixture.destroy());

  const q = (prueba: string) => elemento.querySelector<HTMLElement>(`[data-prueba="${prueba}"]`);
  const botonPublicar = () => q('publicar')?.querySelector('button') as HTMLButtonElement;

  async function elegirMarca(texto: string): Promise<void> {
    q('marca')?.click();
    await estable();
    const opciones = Array.from(document.body.querySelectorAll<HTMLElement>('.p-select-option'));
    const opcion = opciones.find((o) => o.textContent?.trim() === texto);
    expect(opcion, `opción «${texto}»`).toBeDefined();
    opcion?.click();
    await estable();
  }

  async function escribirNombre(texto: string): Promise<void> {
    const entrada = q('nombre') as HTMLInputElement;
    entrada.value = texto;
    entrada.dispatchEvent(new Event('input'));
    await estable();
  }

  async function elegirArchivo(archivo: File): Promise<void> {
    const entrada = elemento.querySelector<HTMLInputElement>('input[type="file"]');
    expect(entrada).not.toBeNull();
    Object.defineProperty(entrada, 'files', { value: [archivo], configurable: true });
    entrada?.dispatchEvent(new Event('change'));
    await estable();
  }

  async function completar(): Promise<File> {
    const archivo = pdfPrueba();
    await elegirMarca('Yanbal');
    await escribirNombre('Campaña 12 · 2026');
    await elegirArchivo(archivo);
    return archivo;
  }

  it('solo ofrece marcas activas y no deja publicar hasta tener marca, nombre y PDF', async () => {
    expect(botonPublicar().disabled).toBe(true);
    q('marca')?.click();
    await estable();
    const textos = Array.from(document.body.querySelectorAll('.p-select-option')).map((o) =>
      o.textContent?.trim(),
    );
    expect(textos).toEqual(['Yanbal', 'Avon']);
    (document.body.querySelector('.p-select-option') as HTMLElement).click();
    await estable();
    expect(botonPublicar().disabled).toBe(true);
  });

  it('avisa en general que el vigente anterior se archiva', () => {
    expect(q('aviso-archivar')?.textContent).toContain(AVISO_ARCHIVAR);
  });

  it('si la marca elegida tiene un catálogo vigente, lo nombra en el aviso', async () => {
    api.listar.mockResolvedValue([catalogoPrueba({ nombre: 'Campaña 11' })]);
    await TestBed.inject(EstadoCatalogos).cargar();
    await elegirMarca('Yanbal');
    expect(q('aviso-archivar')?.textContent).toContain('«Campaña 11» es el catálogo vigente de Yanbal');
  });

  it('rechaza un archivo que no es PDF o pesa más de 60 MB, sin habilitar la publicación', async () => {
    await elegirMarca('Yanbal');
    await escribirNombre('Campaña 12');
    await elegirArchivo(pdfPrueba('fotos.png', 1000, 'image/png'));
    expect(q('error-archivo')?.textContent).toContain('no es un PDF');
    expect(botonPublicar().disabled).toBe(true);

    await elegirArchivo(pdfPrueba('grande.pdf', MAX_BYTES_PDF + 1));
    expect(q('error-archivo')?.textContent).toContain('más de 60 MB');
    expect(botonPublicar().disabled).toBe(true);
  });

  it('valida el nombre al salir del campo', async () => {
    await escribirNombre('a');
    (q('nombre') as HTMLInputElement).dispatchEvent(new Event('blur'));
    await estable();
    expect(q('error-nombre')?.textContent).toContain('al menos 2');
  });

  it('publica con barra de progreso, avisa con un toast y limpia el formulario', async () => {
    const archivo = await completar();
    expect(q('archivo-elegido')?.textContent).toContain('campania-12.pdf');
    let avanzar: (porcentaje: number) => void = () => undefined;
    let terminar: (catalogo: Catalogo) => void = () => undefined;
    api.publicar.mockImplementation((_datos, alProgreso) => {
      avanzar = alProgreso ?? avanzar;
      return new Promise((resolver) => (terminar = resolver));
    });

    botonPublicar().click();
    await estable();
    expect(api.publicar).toHaveBeenCalledWith(
      { marcaId: 'm1', nombre: 'Campaña 12 · 2026', archivo },
      expect.any(Function),
    );
    avanzar(40);
    await estable();
    expect(q('progreso')).not.toBeNull();
    expect(q('texto-subida')?.textContent).toContain('40 %');

    terminar(catalogoPrueba());
    await estable();
    expect(q('progreso')).toBeNull();
    expect(avisos.add).toHaveBeenCalledWith(
      expect.objectContaining({ severity: 'success', summary: 'Catálogo publicado' }),
    );
    expect((q('nombre') as HTMLInputElement).value).toBe('');
    expect(q('archivo-elegido')).toBeNull();
    expect(botonPublicar().disabled).toBe(true);
  });

  it.each([
    [new ErrorApi('ARCHIVO_DEMASIADO_GRANDE', 'x', 413), MENSAJE_ARCHIVO_GRANDE],
    [new ErrorApi('DEMASIADOS_INTENTOS', 'x', 429), MENSAJE_LIMITE_INTENTOS],
  ])('muestra un mensaje claro si el servidor rechaza la subida (%s)', async (error, mensaje) => {
    await completar();
    api.publicar.mockRejectedValue(error);
    botonPublicar().click();
    await estable();
    expect(q('error-publicar')?.textContent).toContain(mensaje);
    expect(avisos.add).not.toHaveBeenCalled();
    // Conserva los datos para reintentar.
    expect(botonPublicar().disabled).toBe(false);
  });
});
