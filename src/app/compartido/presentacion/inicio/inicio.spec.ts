import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { MessageService } from 'primeng/api';

import { AlmacenTokenRenovacion, ApiAutenticacion } from '../../../usuarios/aplicacion/puertos';
import { EstadoPendientes, SeccionPendientes } from '../../../pedidos/aplicacion/estado-pendientes';
import { SesionVendedor } from '../../../usuarios/aplicacion/sesion-vendedor';
import {
  AlmacenEnMemoria,
  ApiAutenticacionFalsa,
  crearApiFalsa,
  crearSesion,
} from '../../../usuarios/pruebas/dobles-sesion';
import { ResumenClientes, ResumenPanel, ResumenProductos, Seccion } from '../../aplicacion/resumen-panel';
import { Inicio } from './inicio';

function listo<T>(datos: T): Seccion<T> {
  return { estado: 'listo', datos };
}

/** Doble de ResumenPanel: las secciones son señales que cada prueba puede cambiar. */
function crearResumenFalso() {
  return {
    cargar: vi.fn().mockResolvedValue(undefined),
    productos: signal<Seccion<ResumenProductos>>(
      listo({
        total: 10,
        porDisponibilidad: { DISPONIBLE: 7, AGOTADO: 2, PENDIENTE_REPOSICION: 1 },
        porMarca: [
          { id: 'm1', nombre: 'Yanbal', color: '#FC5823', total: 6 },
          { id: 'm2', nombre: "L'Bel", color: '#2E1A47', total: 4 },
        ],
      }),
    ),
    marcas: signal(listo({ activas: 2, total: 3 })),
    clientes: signal<Seccion<ResumenClientes>>(
      listo({ activos: 9, desactivados: 3, sinVerificar: 5, verificados: 7 }),
    ),
    actividad: signal(
      listo([
        {
          id: 'a1',
          fecha: '2026-11-05T15:16:02Z',
          accion: 'SESION_INICIADA',
          usuario: { id: 'u1', nombre: 'Vendedora', rol: 'VENDEDOR' },
          entidad: 'SESION',
          idEntidad: null,
          detalle: {},
        },
      ]),
    ),
  };
}
type ResumenFalso = ReturnType<typeof crearResumenFalso>;

describe('Inicio', () => {
  let api: ApiAutenticacionFalsa;
  let resumen: ResumenFalso;
  const pendientes = { seccion: signal<SeccionPendientes>({ estado: 'cargando' }), cargar: vi.fn().mockResolvedValue(undefined) };

  beforeEach(async () => {
    resumen = crearResumenFalso();
    api = crearApiFalsa();
    await TestBed.configureTestingModule({
      imports: [Inicio],
      providers: [
        MessageService,
        provideRouter([]),
        { provide: ResumenPanel, useValue: resumen },
        { provide: EstadoPendientes, useValue: pendientes },
        { provide: ApiAutenticacion, useValue: api },
        { provide: AlmacenTokenRenovacion, useValue: new AlmacenEnMemoria() },
      ],
    }).compileComponents();
  });

  it('D-50: sin sesión no muestra el aviso «Verifica tu correo»', async () => {
    const fixture = TestBed.createComponent(Inicio);
    await fixture.whenStable();
    expect((fixture.nativeElement as HTMLElement).querySelector('app-verificar-correo')).toBeNull();
  });

  it('D-50: con el correo sin verificar muestra «Verifica tu correo» y lo oculta al verificarlo', async () => {
    const sesion = crearSesion();
    api.ingresarVendedor.mockResolvedValue(sesion);
    const servicio = TestBed.inject(SesionVendedor);
    await servicio.ingresar(sesion.usuario.correo, 'Clave2026');

    const fixture = TestBed.createComponent(Inicio);
    await fixture.whenStable();
    const elemento = fixture.nativeElement as HTMLElement;
    expect(elemento.querySelector('app-verificar-correo')?.textContent).toContain('Verifica tu correo');
    expect(elemento.textContent).toContain(sesion.usuario.correo);

    servicio.actualizarUsuario({ ...sesion.usuario, correoVerificadoEn: '2026-11-15T10:00:00.000Z' });
    await fixture.whenStable();
    expect(elemento.querySelector('app-verificar-correo')).toBeNull();
  });

  it('PAN-02: muestra lo que espera al Vendedor y abre los pedidos ya filtrados', async () => {
    pendientes.seccion.set({
      estado: 'listo',
      datos: { pagosPorRevisar: 2, enRevision: 0, porPreparar: 1, total: 3 },
    });
    const fixture = TestBed.createComponent(Inicio);
    await fixture.whenStable();
    const elemento = fixture.nativeElement as HTMLElement;
    const tarjeta = (id: string) => elemento.querySelector(`[data-prueba="por-atender-${id}"]`);

    expect(tarjeta('pagos')?.querySelector('.cs-tarjeta-resumen__valor')?.textContent).toBe('2');
    expect(tarjeta('revision')?.textContent).toContain('Nada pendiente');
    expect(tarjeta('revision')?.querySelector('button')).toBeNull();
    const navegar = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
    tarjeta('pagos')?.querySelector('button')?.click();
    expect(String(navegar.mock.calls[0]?.[0])).toBe('/pedidos?estado=PAGO_EN_REVISION');

    pendientes.seccion.set({ estado: 'error' });
    await fixture.whenStable();
    expect(elemento.querySelector('[data-prueba="por-atender"]')?.textContent).toContain('No pudimos cargar');
  });

  it('usabilidad: ofrece las acciones rápidas del Vendedor', async () => {
    const fixture = TestBed.createComponent(Inicio);
    await fixture.whenStable();
    const acciones = (fixture.nativeElement as HTMLElement).querySelector(
      '[data-prueba="acciones-rapidas"]',
    );

    for (const texto of ['Nuevo producto', 'Subir fotos', 'Publicar catálogo PDF', 'Ver clientes']) {
      expect(acciones?.textContent).toContain(texto);
    }
  });

  it('usabilidad: con todo hecho no muestra «Primeros pasos»', async () => {
    const fixture = TestBed.createComponent(Inicio);
    await fixture.whenStable();

    expect((fixture.nativeElement as HTMLElement).querySelector('[data-prueba="primeros-pasos"]')).toBeNull();
  });

  it('usabilidad: sin productos disponibles ni clientes, «Primeros pasos» marca solo lo hecho', async () => {
    resumen.productos.set(
      listo({ total: 0, porDisponibilidad: { DISPONIBLE: 0, AGOTADO: 0, PENDIENTE_REPOSICION: 0 }, porMarca: [] }),
    );
    resumen.clientes.set(listo({ activos: 0, desactivados: 0, sinVerificar: 0, verificados: 0 }));
    const fixture = TestBed.createComponent(Inicio);
    await fixture.whenStable();
    const pasos = (fixture.nativeElement as HTMLElement).querySelector('[data-prueba="primeros-pasos"]');

    expect(pasos?.textContent).toContain('(1 de 3)');
    expect(pasos?.textContent).toContain('Activa una marca');
    expect(pasos?.textContent).toContain('Crear producto');
    expect(pasos?.querySelectorAll('.cs-primeros-pasos__paso--hecho').length).toBe(1);
  });

  it('muestra los datos reales en las tarjetas de resumen', async () => {
    const fixture = TestBed.createComponent(Inicio);
    await fixture.whenStable();
    const elemento = fixture.nativeElement as HTMLElement;
    const valor = (prueba: string): string | undefined =>
      elemento.querySelector(`[data-prueba="${prueba}"]`)?.textContent?.trim();

    expect(resumen.cargar).toHaveBeenCalledTimes(1);
    expect(valor('valor-productos')).toBe('10');
    expect(valor('valor-marcas')).toBe('2');
    expect(valor('valor-clientes')).toBe('9');
    expect(elemento.textContent).toContain('3 desactivados · 7 con correo verificado');
  });

  it('dibuja los gráficos con texto e ícono (no solo color) y las barras por marca', async () => {
    const fixture = TestBed.createComponent(Inicio);
    await fixture.whenStable();
    const elemento = fixture.nativeElement as HTMLElement;

    const leyenda = elemento.querySelectorAll('[data-prueba="leyenda-disponibilidad"]');
    expect(leyenda).toHaveLength(3);
    expect(leyenda[0].textContent).toContain('Disponible');
    expect(leyenda[0].querySelector('i.pi-check-circle')).not.toBeNull();
    expect(leyenda[1].querySelector('i.pi-times-circle')).not.toBeNull();
    expect(leyenda[2].querySelector('i.pi-clock')).not.toBeNull();
    expect(elemento.querySelectorAll('[data-prueba="barra-marca"]')).toHaveLength(2);
    expect(elemento.querySelectorAll('.cs-dona__svg circle')).toHaveLength(3);
    expect(elemento.querySelector('[data-prueba="correos-sin-verificar"]')?.textContent).toContain('5');
  });

  it('muestra la actividad reciente de la bitácora, sin rastros de la importación del PDF (D-65)', async () => {
    const fixture = TestBed.createComponent(Inicio);
    await fixture.whenStable();
    const elemento = fixture.nativeElement as HTMLElement;

    expect(elemento.querySelector('[data-prueba="actividad"]')?.textContent).toContain('Sesión iniciada');
    expect(elemento.querySelector('[data-prueba="tarjeta-borradores"]')).toBeNull();
    expect(elemento.querySelector('[data-prueba="importaciones-recientes"]')).toBeNull();
    expect(elemento.textContent?.toLowerCase()).not.toContain('borrador');
  });

  it('no muestra ventas ni pedidos por estado (llegan en la Fase 6)', async () => {
    const fixture = TestBed.createComponent(Inicio);
    await fixture.whenStable();
    const texto = ((fixture.nativeElement as HTMLElement).textContent ?? '').toLowerCase();
    expect(texto).not.toContain('ventas del');
    expect(texto).not.toContain('pendiente de pago');
  });

  it('una sección con error lo dice sin tumbar las demás', async () => {
    resumen.clientes.set({ estado: 'error' });
    const fixture = TestBed.createComponent(Inicio);
    await fixture.whenStable();
    const elemento = fixture.nativeElement as HTMLElement;

    expect(elemento.querySelector('[data-prueba="tarjeta-clientes"]')?.textContent).toContain(
      'No pudimos cargar los clientes.',
    );
    expect(elemento.querySelector('[data-prueba="valor-productos"]')?.textContent?.trim()).toBe('10');
  });

  it('«Actualizar» vuelve a consultar los datos', async () => {
    const fixture = TestBed.createComponent(Inicio);
    await fixture.whenStable();
    (fixture.nativeElement as HTMLElement)
      .querySelector<HTMLButtonElement>('[data-prueba="actualizar-resumen"] button, button[data-prueba="actualizar-resumen"]')
      ?.click();
    expect(resumen.cargar).toHaveBeenCalledTimes(2);
  });
});