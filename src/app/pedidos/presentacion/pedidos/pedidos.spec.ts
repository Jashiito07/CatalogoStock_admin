import { ApiPagos } from '../../../pagos/aplicacion/puertos';
import { crearApiPagosFalsa } from '../../../pagos/pruebas/dobles-pagos';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MessageService } from 'primeng/api';

import { ErrorApi } from '../../../compartido/aplicacion/error-api';
import { MENSAJE_SIN_PERMISO } from '../../aplicacion/mensajes-pedidos';
import { ApiPedidos, GeneradorIdCambio } from '../../aplicacion/puertos';
import {
  ApiPedidosFalsa,
  conflictoPrueba,
  crearApiPedidosFalsa,
  crearGeneradorFalso,
  ID_PEDIDO,
  paginaPrueba,
  pedidoPrueba,
} from '../../pruebas/dobles-pedidos';
import { Pedidos } from './pedidos';

describe('Pedidos (RF-PED-02, RF-PED-08, RF-SIN-06)', () => {
  let api: ApiPedidosFalsa;
  let apiPagos: ReturnType<typeof crearApiPagosFalsa>;
  let fixture: ComponentFixture<Pedidos>;
  let elemento: HTMLElement;

  async function estable(): Promise<void> {
    await fixture.whenStable();
    await new Promise((resolver) => setTimeout(resolver, 0));
    await fixture.whenStable();
  }

  async function crear(entradas: Record<string, string> = {}): Promise<void> {
    await TestBed.configureTestingModule({
      imports: [Pedidos],
      providers: [
        { provide: MessageService, useValue: { add: vi.fn() } },
        { provide: ApiPedidos, useValue: api },
        { provide: GeneradorIdCambio, useValue: crearGeneradorFalso() },
        { provide: ApiPagos, useValue: apiPagos },
      ],
    }).compileComponents();
    fixture = TestBed.createComponent(Pedidos);
    for (const [nombre, valor] of Object.entries(entradas)) fixture.componentRef.setInput(nombre, valor);
    elemento = fixture.nativeElement as HTMLElement;
    await estable();
  }

  beforeEach(() => {
    api = crearApiPedidosFalsa();
    apiPagos = crearApiPagosFalsa();
    api.listar.mockResolvedValue(
      paginaPrueba([
        pedidoPrueba({ enRevision: true }),
        pedidoPrueba({ id: 'otro', numero: 'P-000124', estado: 'CANCELADO', total: '8.00', cliente: { id: 'u2', nombre: null } }),
      ]),
    );
  });

  afterEach(() => fixture.destroy());

  const filas = () => Array.from(elemento.querySelectorAll<HTMLElement>('[data-prueba="fila-pedido"]'));
  const vista = (etiqueta: string) =>
    Array.from(elemento.querySelectorAll<HTMLElement>('[data-prueba="vista"] .p-togglebutton')).find(
      (b) => b.textContent?.includes(etiqueta),
    );

  it('PAN-02: abre con el filtro del enlace, una sola consulta, y lo cambia si el enlace cambia', async () => {
    await crear({ estado: 'PAGO_EN_REVISION' });
    expect(api.listar).toHaveBeenCalledTimes(1);
    expect(api.listar).toHaveBeenLastCalledWith(expect.objectContaining({ estado: 'PAGO_EN_REVISION' }));
    fixture.componentRef.setInput('estado', undefined);
    fixture.componentRef.setInput('revision', 'true');
    await estable();
    const ultima = api.listar.mock.calls.at(-1)?.[0];
    expect(ultima?.estado).toBeUndefined();
    expect(ultima?.enRevision).toBe(true);
  });

  it('PAN-02: un estado desconocido en el enlace se ignora', async () => {
    await crear({ estado: 'INVENTADO' });
    expect(api.listar.mock.calls[0]?.[0]?.estado).toBeUndefined();
  });

  it('D-189: avisa las devoluciones por resolver y abre el pedido', async () => {
    apiPagos.devoluciones.mockResolvedValue([{ pagoId: 'pago-1', pedidoId: ID_PEDIDO, numero: 'P-000123', monto: '25.00' }]);
    await crear();
    const boton = elemento.querySelector<HTMLButtonElement>('[data-prueba="ver-devolucion"] button');
    expect(boton?.textContent).toContain('P-000123');
    boton?.click();
    await estable();
    expect(api.obtener).toHaveBeenCalledWith(ID_PEDIDO);
  });

  it('sin devoluciones, o si no se pueden consultar, no muestra el aviso y la lista carga', async () => {
    apiPagos.devoluciones.mockRejectedValue(new ErrorApi('ERROR', 'x', 500));
    await crear();
    expect(elemento.querySelector('[data-prueba="devoluciones"]')).toBeNull();
    expect(filas()).toHaveLength(2);
  });

  it('lista los pedidos con cliente, total, estado y la marca «En revisión»', async () => {
    await crear();
    expect(api.listar).toHaveBeenCalledWith({ pagina: 1, tamanio: 20 });
    expect(filas()).toHaveLength(2);
    expect(filas()[0]?.textContent).toContain('P-000123');
    expect(filas()[0]?.textContent).toContain('Ana Pérez');
    expect(filas()[0]?.querySelector('[data-prueba="en-revision"]')).not.toBeNull();
    expect(filas()[1]?.querySelector('[data-prueba="estado"]')?.textContent).toContain('Cancelado');
    expect(filas()[1]?.textContent).toContain('Cliente sin nombre');
    expect(filas()[1]?.querySelector('[data-prueba="total"]')?.textContent).toContain('8,00');
  });

  it('FID (D-102): marca con «Premio» los pedidos que usaron el premio de fidelidad', async () => {
    api.listar.mockResolvedValue(
      paginaPrueba([pedidoPrueba({ premioFidelidad: true, descuentoFidelidad: '6.25', total: '18.75' }), pedidoPrueba({ id: 'otro' })]),
    );
    await crear();
    expect(filas()[0]?.querySelector('[data-prueba="etiqueta-premio"]')?.textContent).toContain('Premio');
    expect(filas()[1]?.querySelector('[data-prueba="etiqueta-premio"]')).toBeNull();
  });

  it('filtra por estado y por «solo en revisión», volviendo a la primera página', async () => {
    await crear();
    const componente = fixture.componentInstance as unknown as {
      filtroEstado: { setValue(v: string): void };
      soloEnRevision: { setValue(v: boolean): void };
    };
    componente.filtroEstado.setValue('RECIBIDO');
    await estable();
    expect(api.listar).toHaveBeenLastCalledWith({ pagina: 1, tamanio: 20, estado: 'RECIBIDO' });
    componente.soloEnRevision.setValue(true);
    await estable();
    expect(api.listar).toHaveBeenLastCalledWith({ pagina: 1, tamanio: 20, estado: 'RECIBIDO', enRevision: true });
  });

  it('con filtros y sin resultados ofrece limpiarlos; sin pedidos lo explica', async () => {
    api.listar.mockResolvedValue(paginaPrueba([]));
    await crear();
    expect(elemento.querySelector('[data-prueba="pedidos-vacio"]')?.textContent).toContain('Todavía no tienes pedidos');
    (fixture.componentInstance as unknown as { soloEnRevision: { setValue(v: boolean): void } }).soloEnRevision.setValue(true);
    await estable();
    expect(elemento.querySelector('[data-prueba="pedidos-vacio"]')?.textContent).toContain('No hay pedidos con esos filtros');
  });

  it('un error se explica sin detalles técnicos', async () => {
    api.listar.mockRejectedValue(new ErrorApi('PROHIBIDO', 'x', 403));
    await crear();
    expect(elemento.textContent).toContain(MENSAJE_SIN_PERMISO);
  });

  it('«Ver» abre el detalle del pedido', async () => {
    await crear();
    filas()[0]?.querySelector<HTMLButtonElement>('[data-prueba="ver"] button')?.click();
    await estable();
    expect(api.obtener).toHaveBeenCalledWith(ID_PEDIDO);
    expect(document.body.querySelector('[data-prueba="dialogo-pedido"]')).not.toBeNull();
  });

  it('RN-12: la vista «Conflictos» lista los pendientes, puede ver los resueltos y abre el pedido', async () => {
    api.conflictos.mockResolvedValue({
      elementos: [conflictoPrueba(), conflictoPrueba({ id: 'k2', tipo: 'CODIGO', detalle: { codigos: ['4683'] } })],
      pagina: 1,
      tamanio: 20,
      total: 2,
    });
    await crear();
    vista('Conflictos')?.click();
    await estable();
    expect(api.conflictos).toHaveBeenCalledWith(false, 1, 20);
    const conflictos = Array.from(elemento.querySelectorAll<HTMLElement>('[data-prueba="fila-conflicto"]'));
    expect(conflictos).toHaveLength(2);
    expect(conflictos[0]?.textContent).toContain('Pidió 3 y solo se reservaron 1.');
    expect(conflictos[1]?.textContent).toContain('El código 4683 ya no está');

    (fixture.componentInstance as unknown as { cambiarResueltos(v: boolean): void }).cambiarResueltos(true);
    await estable();
    expect(api.conflictos).toHaveBeenLastCalledWith(true, 1, 20);

    elemento.querySelector<HTMLButtonElement>('[data-prueba="ver-pedido-conflicto"] button')?.click();
    await estable();
    expect(api.obtener).toHaveBeenCalledWith(ID_PEDIDO);
  });
});
