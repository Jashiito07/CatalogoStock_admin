import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { MessageService } from 'primeng/api';

import { ErrorApi } from '../../../compartido/aplicacion/error-api';
import { EstadoCatalogos } from '../../aplicacion/estado-catalogos';
import { ApiCatalogos, VisorPdf } from '../../aplicacion/puertos';
import {
  ApiCatalogosFalsa,
  catalogoPrueba,
  codigoPrueba,
  crearApiCatalogosFalsa,
  crearVisorFalso,
  ID_CATALOGO,
  indicePrueba,
} from '../../pruebas/dobles-catalogos';
import { CodigosCatalogo } from './codigos-catalogo';

describe('Revisión de códigos del catálogo (D-91 a D-93)', () => {
  let api: ApiCatalogosFalsa;
  let avisos: { add: ReturnType<typeof vi.fn> };
  let fixture: ComponentFixture<CodigosCatalogo>;
  let elemento: HTMLElement;

  const ohm = codigoPrueba();
  const esmalte = codigoPrueba({
    id: 'k2',
    codigo: '5054',
    nombre: 'Esmalte Color Rosa',
    precio: null,
    precioNormal: null,
    pagina: 12,
    advertencias: ['SIN_PRECIO'],
  });
  const dudoso = codigoPrueba({ id: 'k3', codigo: '777', nombre: 'Crema', advertencias: ['NOMBRE_DUDOSO'] });

  async function estable(): Promise<void> {
    await fixture.whenStable();
    await new Promise((resolver) => setTimeout(resolver, 0));
    await fixture.whenStable();
  }

  async function crear(): Promise<void> {
    avisos = { add: vi.fn() };
    await TestBed.configureTestingModule({
      imports: [CodigosCatalogo],
      providers: [
        provideRouter([]),
        { provide: ActivatedRoute, useValue: { snapshot: { paramMap: convertToParamMap({ id: ID_CATALOGO }) } } },
        { provide: MessageService, useValue: avisos },
        EstadoCatalogos,
        { provide: ApiCatalogos, useValue: api },
        { provide: VisorPdf, useValue: crearVisorFalso() },
      ],
    }).compileComponents();
    fixture = TestBed.createComponent(CodigosCatalogo);
    elemento = fixture.nativeElement as HTMLElement;
    await estable();
  }

  beforeEach(() => {
    api = crearApiCatalogosFalsa();
    api.listar.mockResolvedValue([catalogoPrueba()]);
    api.listarCodigos.mockResolvedValue(indicePrueba([ohm, esmalte, dudoso]));
  });

  afterEach(() => fixture.destroy());

  const filas = () => Array.from(elemento.querySelectorAll<HTMLElement>('[data-prueba="fila-codigo"]'));
  const texto = (id: string) => elemento.querySelector(`[data-prueba="${id}"]`)?.textContent?.trim();
  const enDocumento = <T extends HTMLElement>(selector: string) => document.body.querySelector<T>(selector);
  const botonGuardar = () => enDocumento<HTMLButtonElement>('[data-prueba="guardar"] button');

  async function escribir(selector: string, valor: string): Promise<void> {
    const campo = enDocumento<HTMLInputElement>(selector);
    if (campo === null) {
      throw new Error(`No existe ${selector}`);
    }
    campo.value = valor;
    campo.dispatchEvent(new Event('input'));
    await estable();
  }

  async function filtrar(etiqueta: string): Promise<void> {
    const opcion = Array.from(elemento.querySelectorAll<HTMLElement>('[data-prueba="filtro"] .p-togglebutton')).find(
      (o) => o.textContent?.includes(etiqueta),
    );
    opcion?.click();
    await estable();
  }

  it('muestra el catálogo, el resumen y empieza con lo que hay por revisar', async () => {
    await crear();
    expect(texto('nombre-catalogo')).toContain('Campaña 12 · 2026');
    expect(texto('resumen-total')).toBe('3');
    expect(texto('resumen-sin-precio')).toBe('1');
    expect(texto('resumen-por-revisar')).toBe('2');
    expect(filas().map((f) => f.querySelector('[data-prueba="codigo"]')?.textContent?.trim())).toEqual(['5054', '777']);
    expect(filas()[0]?.querySelector('[data-prueba="precio"]')?.textContent).toContain('Sin precio');
    expect(filas()[1]?.querySelector('[data-prueba="avisos"]')?.textContent).toContain('Nombre dudoso');
  });

  it('filtra «Todos» y busca por código', async () => {
    await crear();
    await filtrar('Todos');
    expect(filas()).toHaveLength(3);
    const busqueda = elemento.querySelector<HTMLInputElement>('[data-prueba="busqueda"]');
    if (busqueda === null) throw new Error('sin búsqueda');
    busqueda.value = '2037';
    busqueda.dispatchEvent(new Event('input'));
    await estable();
    expect(filas()).toHaveLength(1);
    expect(filas()[0]?.textContent).toContain('$39.00');
    expect(filas()[0]?.textContent).toContain('$78.00');
  });

  it('completa el precio que faltaba: PATCH solo con el precio y aviso de éxito', async () => {
    api.corregirCodigo.mockResolvedValue({ ...esmalte, precio: '4.90', advertencias: [], corregido: true });
    await crear();
    filas()[0]?.querySelector<HTMLButtonElement>('[data-prueba="editar"] button')?.click();
    await estable();
    expect(botonGuardar()?.disabled).toBe(true);
    await escribir('#precio-codigo', '4,9');
    expect(botonGuardar()?.disabled).toBe(false);
    botonGuardar()?.click();
    await estable();
    expect(api.corregirCodigo).toHaveBeenCalledWith(ID_CATALOGO, 'k2', { precio: '4.90' });
    expect(avisos.add).toHaveBeenCalledWith(expect.objectContaining({ severity: 'success', summary: 'Código corregido' }));
    expect(texto('resumen-sin-precio')).toBe('0');
  });

  it('sin cambios ofrece «Marcar como revisado» y envía un cuerpo vacío', async () => {
    api.corregirCodigo.mockResolvedValue({ ...dudoso, advertencias: [], corregido: true });
    await crear();
    filas()[1]?.querySelector<HTMLButtonElement>('[data-prueba="editar"] button')?.click();
    await estable();
    expect(botonGuardar()?.textContent).toContain('Marcar como revisado');
    botonGuardar()?.click();
    await estable();
    expect(api.corregirCodigo).toHaveBeenCalledWith(ID_CATALOGO, 'k3', {});
    expect(avisos.add).toHaveBeenCalledWith(expect.objectContaining({ summary: 'Código revisado' }));
  });

  it('un precio normal menor que la oferta bloquea «Guardar» con su explicación', async () => {
    await crear();
    filas()[1]?.querySelector<HTMLButtonElement>('[data-prueba="editar"] button')?.click();
    await estable();
    await escribir('#precio-normal-codigo', '10');
    expect(enDocumento('[data-prueba="error-precio-normal"]')?.textContent).toContain('mayor que el precio de oferta');
    expect(botonGuardar()?.disabled).toBe(true);
  });

  it('si el servidor rechaza la corrección, el diálogo sigue abierto con el motivo', async () => {
    api.corregirCodigo.mockRejectedValue(new ErrorApi('CODIGO_NO_ENCONTRADO', 'No existe.', 404));
    await crear();
    filas()[0]?.querySelector<HTMLButtonElement>('[data-prueba="editar"] button')?.click();
    await estable();
    await escribir('#precio-codigo', '4.90');
    botonGuardar()?.click();
    await estable();
    expect(enDocumento('[data-prueba="error-guardar"]')?.textContent).toContain('No encontramos este código');
  });

  it('una lectura fallida lo explica', async () => {
    api.listarCodigos.mockResolvedValue({
      catalogo: { id: ID_CATALOGO, marcaId: 'm1', estadoLectura: 'FALLIDA' },
      elementos: [],
    });
    await crear();
    expect(texto('lectura-fallida')).toContain('No se pudieron leer los códigos');
    expect(texto('codigos-vacio')).toContain('todavía no tiene códigos');
  });

  it('un set muestra lo que incluye y el precio compartido sale como nota', async () => {
    api.listarCodigos.mockResolvedValue(
      indicePrueba([
        codigoPrueba({
          id: 'k9',
          codigo: '79968',
          nombre: 'Set: Ccori Parfum 50 ml + Loción Perfumada 200 ml + Desodorante Perfumado 50 g',
          precio: '44.50',
          precioNormal: '99.00',
        }),
        codigoPrueba({ id: 'k8', codigo: '230', nombre: 'Gaïa', precio: '48.10', advertencias: ['PRECIO_COMPARTIDO'] }),
      ]),
    );
    await crear();
    const partes = Array.from(elemento.querySelectorAll('[data-prueba="partes-set"] li')).map((li) => li.textContent?.trim());
    expect(partes).toEqual(['Ccori Parfum 50 ml', 'Loción Perfumada 200 ml', 'Desodorante Perfumado 50 g']);
    expect(elemento.querySelector('[data-prueba="nota"]')?.textContent).toContain('Precio compartido de la oferta');
  });
  it('D-119, parte F: enlaza a «Ajustar botones de la revista»', async () => {
    api.listarCodigos.mockResolvedValue(indicePrueba([ohm]));
    await crear();
    expect(elemento.querySelector('[data-prueba="ir-revista"]')?.getAttribute('href')).toBe(
      `/catalogos/${ID_CATALOGO}/revista`,
    );
  });
});
