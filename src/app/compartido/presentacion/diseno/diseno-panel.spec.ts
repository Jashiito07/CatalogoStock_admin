import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { MenuItem, MessageService } from 'primeng/api';
import { Mock } from 'vitest';

import { EstadoMarcas } from '../../../marcas/aplicacion/estado-marcas';
import { ApiMarcas } from '../../../marcas/aplicacion/puertos';
import { Marca } from '../../../marcas/dominio/marca';

import { AlmacenTokenRenovacion, ApiAutenticacion } from '../../../usuarios/aplicacion/puertos';
import { SesionVendedor } from '../../../usuarios/aplicacion/sesion-vendedor';
import {
  AlmacenEnMemoria,
  ApiAutenticacionFalsa,
  crearApiFalsa,
  crearSesion,
} from '../../../usuarios/pruebas/dobles-sesion';
import { signal } from '@angular/core';
import { EstadoPendientes, SeccionPendientes } from '../../../pedidos/aplicacion/estado-pendientes';
import { ServicioTema } from '../tema/servicio-tema';
import { DisenoPanel } from './diseno-panel';
import { crearSeccionesPanel } from './secciones-panel';

const MARCA_PRUEBA: Marca = {
  id: 'm1',
  nombre: 'Yanbal',
  color: '#FC5823',
  colorAcento: null,
  textoSobreColor: '#1E293B',
  textoSobreAcento: null,
  activa: true,
  orden: 0,
  creadaEn: '2026-11-11T10:00:00Z',
};

// F6 ya trae «Pedidos» (en «Ventas»); los pagos llegan con F7.
const SECCIONES_FUTURAS = ['Pagos', 'Comprobantes'];

function itemsDe(secciones: MenuItem[]): MenuItem[] {
  return secciones.flatMap((grupo) => grupo.items ?? []);
}

describe('DisenoPanel', () => {
  let api: ApiAutenticacionFalsa;
  let almacen: AlmacenEnMemoria;
  let listarMarcas: Mock<() => Promise<readonly Marca[]>>;
  let pendientes: { seccion: ReturnType<typeof signal<SeccionPendientes>>; cargar: Mock<() => Promise<void>> };

  beforeEach(async () => {
    listarMarcas = vi.fn().mockResolvedValue([MARCA_PRUEBA]);
    pendientes = { seccion: signal<SeccionPendientes>({ estado: 'cargando' }), cargar: vi.fn().mockResolvedValue(undefined) };
    api = crearApiFalsa();
    almacen = new AlmacenEnMemoria();
    await TestBed.configureTestingModule({
      imports: [DisenoPanel],
      providers: [
        provideRouter([]),
        MessageService,
        EstadoMarcas,
        { provide: EstadoPendientes, useValue: pendientes },
        { provide: ApiMarcas, useValue: { listar: listarMarcas } },
        { provide: ApiAutenticacion, useValue: api },
        { provide: AlmacenTokenRenovacion, useValue: almacen },
      ],
    }).compileComponents();
    api.ingresarVendedor.mockResolvedValue(crearSesion('VENDEDOR'));
    await TestBed.inject(SesionVendedor).ingresar('vendedora@correo.com', 'Clave2026');
  });

  /** Abre el menú de cuenta (nombre del Vendedor ▾) de la barra superior. */
  async function abrirMenuCuenta(fixture: { whenStable(): Promise<unknown>; nativeElement: unknown }) {
    (fixture.nativeElement as HTMLElement)
      .querySelector<HTMLButtonElement>('[data-prueba="menu-cuenta"] button')
      ?.click();
    await fixture.whenStable();
  }

  function opcionDelMenu(texto: string): HTMLElement | undefined {
    return Array.from(document.body.querySelectorAll<HTMLElement>('.p-menu-item-content')).find((e) =>
      e.textContent?.includes(texto),
    );
  }

  it('se crea con la barra superior y el menú de cuenta con el nombre del Vendedor y «Cerrar sesión»', async () => {
    const fixture = TestBed.createComponent(DisenoPanel);
    await fixture.whenStable();
    const elemento = fixture.nativeElement as HTMLElement;

    expect(elemento.querySelector('h1')?.textContent?.trim()).toBe('Panel del vendedor');
    expect(elemento.querySelector('[data-prueba="menu-cuenta"]')?.textContent).toContain(
      'Rosa Vendedora',
    );
    await abrirMenuCuenta(fixture);
    expect(opcionDelMenu('Cerrar sesión')).toBeDefined();
    expect(opcionDelMenu('Cambiar mi clave')).toBeDefined();
    expect(opcionDelMenu('Mi negocio')).toBeDefined();
    expect(elemento.querySelector('nav[aria-label="Secciones del panel"]')).not.toBeNull();
    expect(elemento.querySelector('main#contenido-principal')).not.toBeNull();
  });

  it('D-38: muestra el logo horizontal oficial como imagen, no como SVG en línea', async () => {
    const fixture = TestBed.createComponent(DisenoPanel);
    await fixture.whenStable();
    const elemento = fixture.nativeElement as HTMLElement;
    const logo = elemento.querySelector<HTMLImageElement>('h1 img');

    expect(logo?.getAttribute('src')).toBe('marca/catalogostock-logo-horizontal.svg');
    expect(logo?.getAttribute('alt')).toBe('CatálogoStock');
    expect(elemento.querySelector('svg title')).toBeNull();
  });

  it('D-41: en modo oscuro la barra usa el logo para fondo oscuro y muestra el selector de tema', async () => {
    TestBed.inject(ServicioTema).temaAplicado.set('oscuro');
    const fixture = TestBed.createComponent(DisenoPanel);
    await fixture.whenStable();
    const elemento = fixture.nativeElement as HTMLElement;

    expect(elemento.querySelector('h1 img')?.getAttribute('src')).toBe(
      'marca/catalogostock-logo-horizontal-fondo-oscuro.svg',
    );
    expect(elemento.querySelector('app-selector-tema')).not.toBeNull();
  });

  it('RF-USU-08: «Mi negocio» del menú de cuenta lleva a /mi-negocio', async () => {
    const navegar = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
    const fixture = TestBed.createComponent(DisenoPanel);
    await fixture.whenStable();
    await abrirMenuCuenta(fixture);
    opcionDelMenu('Mi negocio')?.click();
    await fixture.whenStable();

    expect(navegar).toHaveBeenCalledWith('/mi-negocio');
  });

  it('RF-USU-05: «Cambiar mi clave» del menú de cuenta lleva a /mi-clave', async () => {
    const navegar = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
    const fixture = TestBed.createComponent(DisenoPanel);
    await fixture.whenStable();
    await abrirMenuCuenta(fixture);
    opcionDelMenu('Cambiar mi clave')?.click();
    await fixture.whenStable();

    expect(navegar).toHaveBeenCalledWith('/mi-clave');
  });

  it('muestra el menú lateral agrupado por tareas, sin secciones que todavía no funcionan', async () => {
    const fixture = TestBed.createComponent(DisenoPanel);
    await fixture.whenStable();
    const texto = (fixture.nativeElement as HTMLElement).textContent ?? '';

    for (const seccion of ['General', 'Ventas', 'Pedidos', 'Informe de ventas', 'Catálogo', 'Actividad', 'Inicio', 'Productos', 'Fotos en lote', 'Catálogos PDF', 'Marcas', 'Clientes', 'Bitácora']) {
      expect(texto).toContain(seccion);
    }
    for (const seccion of SECCIONES_FUTURAS) {
      expect(texto).not.toContain(seccion);
    }
    expect(texto).not.toContain('Próximamente');
  });

  it('PAN-02: «Pedidos» muestra cuántos esperan y se actualiza al navegar', async () => {
    const fixture = TestBed.createComponent(DisenoPanel);
    await fixture.whenStable();
    const insignia = () => (fixture.nativeElement as HTMLElement).querySelector('nav .p-badge')?.textContent?.trim();
    expect(insignia()).toBeUndefined();

    pendientes.seccion.set({
      estado: 'listo',
      datos: { pagosPorRevisar: 1, enRevision: 2, porPreparar: 0, total: 3 },
    });
    await fixture.whenStable();
    expect(insignia()).toBe('3');

    await TestBed.inject(Router).navigateByUrl('/');
    expect(pendientes.cargar).toHaveBeenCalled();
  });

  it('D-48: sin marcas el menú muestra «Configura tu negocio»; con marcas no', async () => {
    listarMarcas.mockResolvedValue([]);
    const sin = TestBed.createComponent(DisenoPanel);
    await sin.whenStable();
    await new Promise((resolver) => setTimeout(resolver, 0));
    await sin.whenStable();
    expect((sin.nativeElement as HTMLElement).textContent).toContain('Configura tu negocio');
  });

  it('D-48: con marcas el menú no muestra «Configura tu negocio»', async () => {
    const fixture = TestBed.createComponent(DisenoPanel);
    await fixture.whenStable();
    await new Promise((resolver) => setTimeout(resolver, 0));
    await fixture.whenStable();
    expect((fixture.nativeElement as HTMLElement).textContent).not.toContain('Configura tu negocio');
  });

  describe('pantalla de celular (< 768 px)', () => {
    const matchMediaOriginal = window.matchMedia;

    beforeEach(() => {
      window.matchMedia = ((consulta: string) => ({
        matches: true,
        media: consulta,
        addEventListener: () => undefined,
        removeEventListener: () => undefined,
      })) as unknown as typeof window.matchMedia;
    });

    afterEach(() => {
      window.matchMedia = matchMediaOriginal;
    });

    it('RNF-10: el menú lateral no ocupa la página; hay botón de hamburguesa y el cajón está cerrado', async () => {
      const fixture = TestBed.createComponent(DisenoPanel);
      await fixture.whenStable();
      const elemento = fixture.nativeElement as HTMLElement;

      expect(elemento.querySelector('.cs-diseno__menu')).toBeNull();
      expect(elemento.querySelector('nav[aria-label="Secciones del panel"]')).toBeNull();
      const hamburguesa = elemento.querySelector<HTMLButtonElement>(
        '[data-prueba="abrir-menu"] button',
      );
      expect(hamburguesa?.getAttribute('aria-label')).toBe('Abrir el menú');
    });

    it('la hamburguesa abre el cajón con las secciones y la sesión; sin cambiar las rutas', async () => {
      const fixture = TestBed.createComponent(DisenoPanel);
      await fixture.whenStable();
      (fixture.nativeElement as HTMLElement)
        .querySelector<HTMLButtonElement>('[data-prueba="abrir-menu"] button')
        ?.click();
      await fixture.whenStable();
      fixture.detectChanges();

      const cuerpo = document.body;
      const menu = cuerpo.querySelector('nav[aria-label="Secciones del panel"]');
      expect(menu).not.toBeNull();
      expect(menu?.textContent).toContain('Productos');
      expect(cuerpo.textContent).toContain('Cerrar sesión');
      expect(cuerpo.querySelector('.cs-cajon')).not.toBeNull();
    });
  });

  it('RF-USU-01: «Cerrar sesión» revoca la sesión en la API y lleva al ingreso', async () => {
    const navegar = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    const fixture = TestBed.createComponent(DisenoPanel);
    await fixture.whenStable();
    await abrirMenuCuenta(fixture);

    opcionDelMenu('Cerrar sesión')?.click();
    await fixture.whenStable();
    await new Promise((resolver) => setTimeout(resolver, 0));

    expect(api.salir).toHaveBeenCalledTimes(1);
    expect(TestBed.inject(SesionVendedor).activa()).toBe(false);
    expect(almacen.valor).toBeNull();
    expect(navegar).toHaveBeenCalledWith(['/ingreso'], { queryParams: { motivo: 'salida' } });
  });
});

describe('crearSeccionesPanel', () => {
  it('habilita Inicio y Bitácora (RF-USU-04)', () => {
    const items = itemsDe(crearSeccionesPanel());

    expect(items.find((i) => i.label === 'Inicio')?.routerLink).toBe('/inicio');
    const bitacora = items.find((i) => i.label === 'Bitácora');
    expect(bitacora?.disabled).toBeFalsy();
    expect(bitacora?.routerLink).toBe('/bitacora');
  });

  it('RF-PRO-04: habilita Marcas y, sin marcas, añade «Configura tu negocio» (D-48)', () => {
    const con = itemsDe(crearSeccionesPanel(false));
    expect(con.find((i) => i.label === 'Marcas')?.routerLink).toBe('/marcas');
    expect(con.find((i) => i.label === 'Configura tu negocio')).toBeUndefined();

    const sin = itemsDe(crearSeccionesPanel(true));
    expect(sin.find((i) => i.label === 'Configura tu negocio')?.routerLink).toBe(
      '/configura-tu-negocio',
    );
  });

  it('F6: «Ventas» trae Pedidos y lleva a /pedidos (RF-PED-02)', () => {
    const pedidos = itemsDe(crearSeccionesPanel()).find((i) => i.label === 'Pedidos');
    expect(pedidos?.routerLink).toBe('/pedidos');
  });

  it('RF-PRO-01: habilita Productos y lleva a /productos', () => {
    const productos = itemsDe(crearSeccionesPanel()).find((i) => i.label === 'Productos');
    expect(productos?.disabled).toBeFalsy();
    expect(productos?.routerLink).toBe('/productos');
  });

  it('RF-CAT-01, D-65: habilita «Catálogos PDF» con el ícono PDF y lleva a /catalogos', () => {
    const catalogos = itemsDe(crearSeccionesPanel()).find((i) => i.label === 'Catálogos PDF');
    expect(catalogos?.disabled).toBeFalsy();
    expect(catalogos?.icon).toBe('pi pi-file-pdf');
    expect(catalogos?.routerLink).toBe('/catalogos');
  });

  it('F3: habilita «Inventario» en el grupo Catálogo y lleva a /inventario', () => {
    const catalogo = crearSeccionesPanel().find((g) => g.label === 'Catálogo');
    const inventario = catalogo?.items?.find((i) => i.label === 'Inventario');
    expect(inventario?.disabled).toBeFalsy();
    expect(inventario?.icon).toBe('pi pi-warehouse');
    expect(inventario?.routerLink).toBe('/inventario');
  });

  it('RF-USU-05: habilita Clientes', () => {
    const clientes = itemsDe(crearSeccionesPanel()).find((i) => i.label === 'Clientes');
    expect(clientes?.disabled).toBeFalsy();
    expect(clientes?.routerLink).toBe('/clientes');
  });

  it('agrupa por tareas y no muestra las secciones de próximas fases', () => {
    const secciones = crearSeccionesPanel();
    expect(secciones.map((g) => g.label)).toEqual(['General', 'Ventas', 'Catálogo', 'Clientes', 'Actividad']);
    expect(itemsDe(secciones).find((i) => i.label === 'Fotos en lote')?.routerLink).toBe(
      '/productos/fotos',
    );
    for (const seccion of SECCIONES_FUTURAS) {
      expect(itemsDe(secciones).find((i) => i.label === seccion)).toBeUndefined();
    }
    expect(itemsDe(secciones).every((i) => !i.disabled)).toBe(true);
  });
});
