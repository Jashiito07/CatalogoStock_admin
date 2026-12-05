import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { MessageService } from 'primeng/api';

import { ErrorApi } from '../../../compartido/aplicacion/error-api';
import { EstadoMarcas } from '../../../marcas/aplicacion/estado-marcas';
import { ApiMarcas } from '../../../marcas/aplicacion/puertos';
import { marcaPrueba } from '../../../productos/pruebas/dobles-productos';
import { EstadoCatalogos } from '../../aplicacion/estado-catalogos';
import { MENSAJE_CATALOGO_NO_ENCONTRADO } from '../../aplicacion/mensajes-catalogos';
import { ApiCatalogos, VisorPdf } from '../../aplicacion/puertos';
import {
  ApiCatalogosFalsa,
  catalogoPrueba,
  crearApiCatalogosFalsa,
  crearVisorFalso,
  VisorPdfFalso,
} from '../../pruebas/dobles-catalogos';
import { Catalogos, ESPERA_ENTRE_CONSULTAS, MENSAJE_ELIMINAR_ARCHIVADO } from './catalogos';

describe('Catálogos (RF-CAT-01, D-65)', () => {
  let api: ApiCatalogosFalsa;
  let visor: VisorPdfFalso;
  let avisos: { add: ReturnType<typeof vi.fn> };
  let fixture: ComponentFixture<Catalogos>;
  let elemento: HTMLElement;

  const vigente = catalogoPrueba({ id: 'c1', nombre: 'Campaña 12 · 2026' });
  const archivado = catalogoPrueba({
    id: 'c2',
    nombre: 'Campaña 11 · 2026',
    estado: 'ARCHIVADO',
    tamanioBytes: 2048,
    archivadoEn: '2026-12-01T15:00:00Z',
  });

  async function estable(): Promise<void> {
    await fixture.whenStable();
    await new Promise((resolver) => setTimeout(resolver, 0));
    await fixture.whenStable();
  }

  async function crear(): Promise<void> {
    avisos = { add: vi.fn() };
    await TestBed.configureTestingModule({
      imports: [Catalogos],
      providers: [
        provideRouter([]),
        // Las pruebas no esperan 3 s entre consultas.
        { provide: ESPERA_ENTRE_CONSULTAS, useValue: 5 },
        { provide: MessageService, useValue: avisos },
        EstadoMarcas,
        EstadoCatalogos,
        { provide: ApiMarcas, useValue: { listar: vi.fn().mockResolvedValue([marcaPrueba('m1', 'Yanbal')]) } },
        { provide: ApiCatalogos, useValue: api },
        { provide: VisorPdf, useValue: visor },
      ],
    }).compileComponents();
    fixture = TestBed.createComponent(Catalogos);
    elemento = fixture.nativeElement as HTMLElement;
    await estable();
  }

  beforeEach(() => {
    api = crearApiCatalogosFalsa();
    api.listar.mockResolvedValue([vigente, archivado]);
    visor = crearVisorFalso();
  });

  afterEach(() => fixture.destroy());

  const filas = () =>
    Array.from(elemento.querySelectorAll<HTMLElement>('[data-prueba="fila-catalogo"]'));
  const boton = (fila: number, id: string) =>
    filas()[fila]?.querySelector<HTMLButtonElement>(`[data-prueba="${id}"] button`);
  const dialogo = () => document.body.querySelector<HTMLElement>('.p-confirmdialog');
  const botonDeConfirmacion = (texto: string) =>
    Array.from(document.body.querySelectorAll<HTMLButtonElement>('.p-confirmdialog button')).find(
      (b) => b.textContent?.includes(texto),
    );

  it('muestra marca con su color, nombre, tamaño en MB, estado y fecha', async () => {
    await crear();
    expect(api.listar).toHaveBeenCalledTimes(1);
    expect(filas()).toHaveLength(2);

    const marca = filas()[0].querySelector<HTMLElement>('[data-prueba="marca-catalogo"]');
    expect(marca?.textContent).toContain('Yanbal');
    expect(marca?.style.backgroundColor).toBe('rgb(252, 88, 35)');
    expect(marca?.style.color).toBe('rgb(30, 41, 59)');
    expect(filas()[0].querySelector('[data-prueba="nombre-catalogo"]')?.textContent).toContain(
      'Campaña 12 · 2026',
    );
    expect(filas()[0].querySelector('[data-prueba="tamanio-catalogo"]')?.textContent?.trim()).toBe(
      '12.0 MB',
    );
    expect(filas()[0].querySelector('[data-prueba="estado-catalogo"]')?.textContent).toContain('Vigente');
    expect(filas()[1].querySelector('[data-prueba="estado-catalogo"]')?.textContent).toContain(
      'Archivado',
    );
    expect(filas()[1].querySelector('[data-prueba="tamanio-catalogo"]')?.textContent?.trim()).toBe(
      '0.1 MB',
    );
    expect(filas()[0].querySelector('time')?.getAttribute('datetime')).toBe(vigente.creadoEn);
  });

  it('sin catálogos invita a publicar el primero', async () => {
    api.listar.mockResolvedValue([]);
    await crear();
    expect(elemento.querySelector('[data-prueba="catalogos-vacio"]')?.textContent).toContain(
      'Todavía no hay catálogos',
    );
  });

  it('si la lista falla muestra el error y permite reintentar', async () => {
    api.listar.mockRejectedValueOnce(new ErrorApi('X', 'Servidor caído.', 500));
    await crear();
    expect(elemento.querySelector('[data-prueba="error-lista"]')?.textContent).toContain('Servidor caído.');
    elemento.querySelector<HTMLButtonElement>('[data-prueba="error-lista"] button')?.click();
    await estable();
    expect(api.listar).toHaveBeenCalledTimes(2);
    expect(filas()).toHaveLength(2);
  });

  it('«Ver» descarga el PDF de ese catálogo y lo abre', async () => {
    await crear();
    boton(1, 'ver')?.click();
    await estable();
    expect(visor.abrir).toHaveBeenCalledTimes(1);
    expect(api.descargar).toHaveBeenCalledWith('c2');
  });

  it('«Ver» avisa con un toast si el catálogo ya no existe (404)', async () => {
    api.descargar.mockRejectedValue(new ErrorApi('ERROR_DESCONOCIDO', 'x', 404));
    await crear();
    boton(0, 'ver')?.click();
    await estable();
    expect(avisos.add).toHaveBeenCalledWith(
      expect.objectContaining({ severity: 'error', detail: MENSAJE_CATALOGO_NO_ENCONTRADO }),
    );
  });

  it('RNF-12: eliminar el vigente avisa que la marca queda sin catálogo para los clientes', async () => {
    await crear();
    boton(0, 'eliminar')?.click();
    await estable();
    expect(dialogo()?.textContent).toContain('Yanbal quedará sin catálogo para tus clientes');
    expect(api.eliminar).not.toHaveBeenCalled();

    botonDeConfirmacion('Eliminar')?.click();
    await estable();
    expect(api.eliminar).toHaveBeenCalledWith('c1');
    expect(api.listar).toHaveBeenCalledTimes(2);
    expect(avisos.add).toHaveBeenCalledWith(
      expect.objectContaining({ severity: 'success', summary: 'Catálogo eliminado' }),
    );
  });

  it('RNF-12: eliminar un archivado pide confirmación y «Cancelar» no borra nada', async () => {
    await crear();
    boton(1, 'eliminar')?.click();
    await estable();
    expect(dialogo()?.textContent).toContain(MENSAJE_ELIMINAR_ARCHIVADO);
    botonDeConfirmacion('Cancelar')?.click();
    await estable();
    expect(api.eliminar).not.toHaveBeenCalled();
  });

  describe('códigos para pedir por encargo (D-91)', () => {
    it('muestra cuántos códigos se leyeron y enlaza a «Revisar códigos»', async () => {
      await crear();
      expect(filas()[0]?.querySelector('[data-prueba="lectura-catalogo"]')?.textContent).toContain(
        '3 códigos · 1 sin precio',
      );
      const enlace = filas()[0]?.querySelector<HTMLAnchorElement>('[data-prueba="revisar-codigos"]');
      expect(enlace?.getAttribute('href')).toBe('/catalogos/c1/codigos');
    });

    it('una lectura fallida lo avisa y no ofrece revisar', async () => {
      api.listar.mockResolvedValue([
        catalogoPrueba({ id: 'c1', lectura: { estado: 'FALLIDA', codigos: 0, sinPrecio: 0 } }),
      ]);
      await crear();
      expect(filas()[0]?.textContent).toContain('No se pudieron leer los códigos');
      expect(filas()[0]?.querySelector('[data-prueba="revisar-codigos"]')).toBeNull();
    });

    it('mientras el servidor lee el PDF, la lista se vuelve a consultar sola hasta que termina', async () => {
      const leyendo = catalogoPrueba({
        id: 'c1',
        lectura: { estado: 'PROCESANDO', codigos: 0, sinPrecio: 0 },
      });
      api.listar.mockResolvedValueOnce([leyendo]).mockResolvedValueOnce([leyendo]).mockResolvedValue([vigente]);
      await crear();
      await vi.waitFor(async () => {
        await fixture.whenStable();
        expect(filas()[0]?.textContent).toContain('3 códigos');
      });
      expect(api.listar).toHaveBeenCalledTimes(3);
      // Terminada la lectura, deja de consultar.
      await new Promise((resolver) => setTimeout(resolver, 50));
      expect(api.listar).toHaveBeenCalledTimes(3);
    });
  });
});
