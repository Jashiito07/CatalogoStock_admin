import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { Confirmation, ConfirmationService, MessageService } from 'primeng/api';

import { ErrorApi } from '../../../compartido/aplicacion/error-api';
import { ApiCatalogos } from '../../aplicacion/puertos';
import { CodigoCatalogo } from '../../dominio/codigo-catalogo';
import {
  ApiCatalogosFalsa,
  codigoPrueba,
  crearApiCatalogosFalsa,
  ID_CATALOGO,
  indicePrueba,
} from '../../pruebas/dobles-catalogos';
import { BotonesRevista } from './botones-revista';

const zona = (x: number, y: number) => ({ x, y, ancho: 10, alto: 4 });
const tono1 = codigoPrueba({ id: 'a1', codigo: '6232', nombre: 'Base – Tono 1', precio: '19.50', precioNormal: null, pagina: 1, zona: zona(10, 50) });
const tono2 = codigoPrueba({ id: 'a2', codigo: '6233', nombre: 'Base – Tono 2', precio: '19.50', precioNormal: null, pagina: 1, zona: zona(30, 50) });
const perfume = codigoPrueba({ id: 'a3', codigo: '2037', nombre: 'Ohm Now', precio: '39.00', precioNormal: null, pagina: 2, zona: zona(40, 20) });

describe('Botones de la revista (D-119, parte F)', () => {
  let api: ApiCatalogosFalsa;
  let avisos: { add: ReturnType<typeof vi.fn> };
  let fixture: ComponentFixture<BotonesRevista>;
  let elemento: HTMLElement;
  let confirmada: Confirmation | undefined;
  const original = { crear: URL.createObjectURL, revocar: URL.revokeObjectURL };

  async function estable(): Promise<void> {
    for (let i = 0; i < 3; i++) {
      await fixture.whenStable();
      await new Promise((resolver) => setTimeout(resolver, 0));
    }
    fixture.detectChanges();
  }

  async function crear(): Promise<void> {
    avisos = { add: vi.fn() };
    await TestBed.configureTestingModule({
      imports: [BotonesRevista],
      providers: [
        provideRouter([]),
        { provide: ActivatedRoute, useValue: { snapshot: { paramMap: convertToParamMap({ id: ID_CATALOGO }) } } },
        { provide: MessageService, useValue: avisos },
        { provide: ApiCatalogos, useValue: api },
      ],
    }).compileComponents();
    fixture = TestBed.createComponent(BotonesRevista);
    const confirmacion = fixture.debugElement.injector.get(ConfirmationService);
    vi.spyOn(confirmacion, 'confirm').mockImplementation((c: Confirmation) => {
      confirmada = c;
      return confirmacion;
    });
    elemento = fixture.nativeElement as HTMLElement;
    await estable();
  }

  const botones = () => Array.from(elemento.querySelectorAll<HTMLButtonElement>('[data-prueba="boton-pedir"]'));
  const devolver = (lista: readonly CodigoCatalogo[]) =>
    api.ajustarZonas.mockImplementation(async (_id, cambios) =>
      cambios.map((c) => ({ ...lista.find((x) => x.id === c.idCodigo)!, zona: c.zona })),
    );

  function puntero(objetivo: HTMLElement, tipo: string, x: number, y: number): void {
    const evento = new MouseEvent(tipo, { bubbles: true, clientX: x, clientY: y }) as PointerEvent;
    Object.defineProperty(evento, 'pointerId', { value: 1 });
    objetivo.dispatchEvent(evento);
  }

  beforeEach(() => {
    api = crearApiCatalogosFalsa();
    api.listarCodigos.mockResolvedValue(indicePrueba([tono1, tono2, perfume]));
    confirmada = undefined;
    let n = 0;
    URL.createObjectURL = vi.fn(() => `blob:prueba/${++n}`);
    URL.revokeObjectURL = vi.fn();
  });

  afterEach(() => {
    URL.createObjectURL = original.crear;
    URL.revokeObjectURL = original.revocar;
  });

  it('muestra la página con un botón por producto (los tonos juntos) y su lista', async () => {
    await crear();

    expect(elemento.querySelector<HTMLImageElement>('.cs-revista__imagen')?.src).toBe('blob:prueba/1');
    expect(api.imagenPagina).toHaveBeenCalledWith(`/api/v1/catalogos/${ID_CATALOGO}/paginas/1`);
    expect(botones()).toHaveLength(1);
    // Centro de la zona unida (10 a 40 de ancho, 50 a 54 de alto).
    expect(botones()[0].style.left).toBe('25%');
    expect(botones()[0].style.top).toBe('52%');
    const fila = elemento.querySelector('[data-prueba="fila-boton"]');
    expect(fila?.textContent).toContain('Base');
    expect(fila?.textContent).toContain('6232');
    expect(fila?.textContent).toContain('6233');
    expect(elemento.querySelector('[data-prueba="total"]')?.textContent).toContain('de 3');
  });

  it('D-160: muestra el «Pedir» de la app (manito) y el botón pequeño de WhatsApp, que alterna de lado', async () => {
    await crear();
    expect(botones()[0].querySelector('.cs-revista__manito')).not.toBeNull();
    const whatsapp = elemento.querySelector<HTMLButtonElement>('[data-prueba="compartir"]');
    expect(whatsapp?.getAttribute('aria-label')).toBe('Enviar la página 1 por WhatsApp');
    // Página 1 (impar): a la derecha, como en la app.
    expect(whatsapp?.classList.contains('cs-revista__compartir--izquierda')).toBe(false);
  });

  it('cambia de página con las flechas y pide su imagen', async () => {
    await crear();
    (elemento.querySelector('[data-prueba="siguiente"] button') as HTMLButtonElement).click();
    await estable();

    expect(api.imagenPagina).toHaveBeenLastCalledWith(`/api/v1/catalogos/${ID_CATALOGO}/paginas/2`);
    expect(elemento.querySelector('[data-prueba="fila-boton"]')?.textContent).toContain('Ohm Now');
  });

  it('arrastrar el botón mueve juntos los códigos del producto y avisa', async () => {
    devolver([tono1, tono2, perfume]);
    await crear();
    const lienzo = elemento.querySelector('.cs-revista__lienzo') as HTMLElement;
    vi.spyOn(lienzo, 'getBoundingClientRect').mockReturnValue({ width: 400, height: 800 } as DOMRect);
    const [boton] = botones();

    puntero(boton, 'pointerdown', 100, 100);
    puntero(boton, 'pointermove', 140, 20); // +10 % a la derecha, -10 % arriba
    fixture.detectChanges();
    expect(boton.style.left).toBe('35%');
    puntero(boton, 'pointerup', 140, 20);
    await estable();

    expect(api.ajustarZonas).toHaveBeenCalledWith(ID_CATALOGO, [
      { idCodigo: 'a1', pagina: 1, zona: { x: 20, y: 40, ancho: 10, alto: 4 } },
      { idCodigo: 'a2', pagina: 1, zona: { x: 40, y: 40, ancho: 10, alto: 4 } },
    ]);
    expect(avisos.add).toHaveBeenCalledWith(expect.objectContaining({ severity: 'success', summary: 'Botón movido' }));
    expect(botones()[0].style.top).toBe('42%');
  });

  it('un toque sin arrastrar solo elige el botón; las flechas lo mueven 1 %', async () => {
    devolver([tono1, tono2, perfume]);
    await crear();
    const lienzo = elemento.querySelector('.cs-revista__lienzo') as HTMLElement;
    vi.spyOn(lienzo, 'getBoundingClientRect').mockReturnValue({ width: 400, height: 800 } as DOMRect);
    const [boton] = botones();

    puntero(boton, 'pointerdown', 100, 100);
    puntero(boton, 'pointerup', 100, 100);
    await estable();
    expect(api.ajustarZonas).not.toHaveBeenCalled();
    expect(boton.getAttribute('aria-pressed')).toBe('true');

    boton.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
    await estable();
    expect(api.ajustarZonas).toHaveBeenCalledWith(ID_CATALOGO, [
      { idCodigo: 'a1', pagina: 1, zona: { x: 10, y: 51, ancho: 10, alto: 4 } },
      { idCodigo: 'a2', pagina: 1, zona: { x: 30, y: 51, ancho: 10, alto: 4 } },
    ]);
  });

  it('quitar pide confirmación (RNF-12) y deja la página sin ese botón', async () => {
    devolver([tono1, tono2, perfume]);
    await crear();
    (elemento.querySelector('[data-prueba="quitar"] button') as HTMLButtonElement).click();
    expect(confirmada?.header).toBe('¿Quitar este botón?');
    expect(confirmada?.message).toContain('escribiendo su código');
    expect(api.ajustarZonas).not.toHaveBeenCalled();

    confirmada?.accept?.();
    await estable();

    expect(api.ajustarZonas).toHaveBeenCalledWith(ID_CATALOGO, [
      { idCodigo: 'a1', pagina: 1, zona: null },
      { idCodigo: 'a2', pagina: 1, zona: null },
    ]);
    expect(botones()).toHaveLength(0);
    expect(elemento.querySelector('[data-prueba="sin-botones"]')).not.toBeNull();
    expect(elemento.querySelector('[data-prueba="sin-boton"]')?.textContent).toContain('2 códigos');
  });

  describe('D-181: el producto está en la página de enfrente', () => {
    const lugar = { x: 35, y: 33.2, ancho: 30, alto: 40 };
    const perfumeEnDos = { ...perfume, ubicaciones: [{ pagina: 3, zona: lugar, recorte: lugar, botonFijo: true as const }] };

    async function elegirPerfume(): Promise<void> {
      await crear();
      (elemento.querySelector('[data-prueba="siguiente"] button') as HTMLButtonElement).click();
      await estable();
      (elemento.querySelector('.cs-revista__nombre') as HTMLButtonElement).click();
      await estable();
    }

    it('repetir deja un botón en cada página y va a la otra para acomodarlo', async () => {
      api.ajustarZonas.mockResolvedValue([perfumeEnDos]);
      await elegirPerfume();
      (elemento.querySelector('[data-prueba="repetir"] button') as HTMLButtonElement).click();
      await estable();

      expect(api.ajustarZonas).toHaveBeenCalledTimes(1);
      expect(api.ajustarZonas).toHaveBeenCalledWith(ID_CATALOGO, [{ idCodigo: 'a3', pagina: 3, zona: lugar, recorte: lugar }]);
      expect(api.imagenPagina).toHaveBeenLastCalledWith(`/api/v1/catalogos/${ID_CATALOGO}/paginas/3`);
      expect(botones()).toHaveLength(1);
      expect(botones()[0].getAttribute('aria-pressed')).toBe('true');
      // Ya está en las dos: ofrecerlo otra vez movería el botón de la página 2.
      expect(elemento.querySelector('[data-prueba="repetir"]')).toBeNull();
      expect(elemento.querySelector('[data-prueba="pasar"]')).toBeNull();
    });

    it('pasar lo pone allá y después lo quita de aquí', async () => {
      api.ajustarZonas.mockResolvedValueOnce([perfumeEnDos]).mockResolvedValueOnce([{ ...perfumeEnDos, zona: null }]);
      await elegirPerfume();
      (elemento.querySelector('[data-prueba="pasar"] button') as HTMLButtonElement).click();
      await estable();

      expect(api.ajustarZonas).toHaveBeenNthCalledWith(2, ID_CATALOGO, [{ idCodigo: 'a3', pagina: 2, zona: null }]);
      expect(botones()).toHaveLength(1);
      (elemento.querySelector('[data-prueba="anterior"] button') as HTMLButtonElement).click();
      await estable();
      expect(botones()).toHaveLength(0);
    });

    it('si no se pudo poner allá, no lo quita de aquí', async () => {
      api.ajustarZonas.mockRejectedValue(new ErrorApi('DATOS_INVALIDOS', 'Datos inválidos', 400));
      await elegirPerfume();
      (elemento.querySelector('[data-prueba="pasar"] button') as HTMLButtonElement).click();
      await estable();

      expect(api.ajustarZonas).toHaveBeenCalledTimes(1);
      expect(botones()).toHaveLength(1);
    });

    it('la portada va sola: no se ofrece', async () => {
      await crear();
      (elemento.querySelector('.cs-revista__nombre') as HTMLButtonElement).click();
      await estable();
      expect(elemento.querySelector('[data-prueba="pasar"]')).toBeNull();
    });
  });

  it('si el servidor rechaza el cambio, avisa y el botón vuelve a su lugar', async () => {
    api.ajustarZonas.mockRejectedValue(new ErrorApi('DATOS_INVALIDOS', 'Datos inválidos', 400));
    await crear();
    const [boton] = botones();
    boton.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true }));
    await estable();

    expect(avisos.add).toHaveBeenCalledWith(expect.objectContaining({ severity: 'error', summary: 'No se guardó el cambio' }));
    expect(botones()[0].style.left).toBe('25%');
  });

  it('mientras el servidor prepara las páginas lo dice; si falla, permite reintentar', async () => {
    api.listarPaginas.mockResolvedValueOnce({ estado: 'PROCESANDO', total: null, paginas: [] });
    await crear();
    expect(elemento.querySelector('[data-prueba="revista-no-lista"]')).not.toBeNull();

    TestBed.resetTestingModule();
    api.listarPaginas.mockRejectedValueOnce(new ErrorApi('SIN_CONEXION', 'Sin conexión', 0));
    await crear();
    expect(elemento.querySelector('[data-prueba="error-revista"]')).not.toBeNull();
  });

  it('libera las imágenes al salir', async () => {
    await crear();
    fixture.destroy();
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:prueba/1');
  });

  it('pone, muestra y quita la foto propia de un producto, para todos sus tonos (D-187)', async () => {
    const FOTO = '/api/v1/imagenes/0b7e2a7c-0f0e-4d0a-9b3e-000000000001.webp';
    api.listarCodigos.mockResolvedValue(indicePrueba([tono1, tono2, perfume]));
    api.ponerFoto.mockResolvedValue([tono1, tono2].map((c) => ({ ...c, foto: FOTO })));
    api.quitarFoto.mockResolvedValue([tono1, tono2]);
    await crear();
    expect(elemento.querySelector('[data-prueba="foto-propia"]')).toBeNull();

    const entrada = elemento.querySelector<HTMLInputElement>('[data-prueba="archivo-foto"]')!;
    const archivo = new File(['x'], 'base.png', { type: 'image/png' });
    Object.defineProperty(entrada, 'files', { value: [archivo], configurable: true });
    entrada.dispatchEvent(new Event('change'));
    await estable();
    expect(api.ponerFoto).toHaveBeenCalledWith(ID_CATALOGO, ['a1', 'a2'], archivo);
    expect(elemento.querySelector<HTMLImageElement>('[data-prueba="foto-propia"]')?.getAttribute('src')).toBe(FOTO);

    elemento.querySelector<HTMLButtonElement>('[data-prueba="quitar-foto"] button')!.click();
    expect(api.quitarFoto).not.toHaveBeenCalled();
    confirmada?.accept?.();
    await estable();
    expect(api.quitarFoto).toHaveBeenCalledWith(ID_CATALOGO, ['a1', 'a2']);
    expect(elemento.querySelector('[data-prueba="foto-propia"]')).toBeNull();
  });

  it('si la foto no sirve, lo dice con palabras claras (D-187)', async () => {
    api.listarCodigos.mockResolvedValue(indicePrueba([perfume, tono1]));
    api.ponerFoto.mockRejectedValue(new ErrorApi('TIPO_NO_ADMITIDO', 'x', 415));
    await crear();
    const entrada = elemento.querySelector<HTMLInputElement>('[data-prueba="archivo-foto"]')!;
    Object.defineProperty(entrada, 'files', { value: [new File(['x'], 'a.txt')], configurable: true });
    entrada.dispatchEvent(new Event('change'));
    await estable();
    expect(avisos.add).toHaveBeenCalledWith(
      expect.objectContaining({ severity: 'error', detail: expect.stringContaining('JPG, PNG o WebP') }),
    );
  });
});
