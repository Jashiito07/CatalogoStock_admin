import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MessageService } from 'primeng/api';

import { ErrorApi } from '../../../compartido/aplicacion/error-api';
import { Pedido } from '../../../pedidos/dominio/pedido';
import { pedidoPrueba } from '../../../pedidos/pruebas/dobles-pedidos';
import { MENSAJE_PAGO_YA_REVISADO } from '../../aplicacion/mensajes-pagos';
import { ApiPagos } from '../../aplicacion/puertos';
import { ApiPagosFalsa, crearApiPagosFalsa, pagoPrueba } from '../../pruebas/dobles-pagos';
import { PagosPedido } from './pagos-pedido';

describe('PagosPedido (RF-PAG-06, RN-01, RN-02, CA-26)', () => {
  let api: ApiPagosFalsa;
  let avisos: { add: ReturnType<typeof vi.fn> };
  let fixture: ComponentFixture<PagosPedido>;
  let elemento: HTMLElement;
  let cambiados: Pedido[];

  async function estable(): Promise<void> {
    await fixture.whenStable();
    await new Promise((r) => setTimeout(r, 0));
    await fixture.whenStable();
  }

  async function crear(pedido: Pedido = pedidoPrueba({ estado: 'PAGO_EN_REVISION' })): Promise<void> {
    avisos = { add: vi.fn() };
    await TestBed.configureTestingModule({
      imports: [PagosPedido],
      providers: [
        { provide: ApiPagos, useValue: api },
        { provide: MessageService, useValue: avisos },
      ],
    }).compileComponents();
    fixture = TestBed.createComponent(PagosPedido);
    fixture.componentRef.setInput('pedido', pedido);
    cambiados = [];
    fixture.componentInstance.cambiado.subscribe((p) => cambiados.push(p));
    elemento = fixture.nativeElement as HTMLElement;
    await estable();
  }

  beforeEach(() => {
    api = crearApiPagosFalsa();
    vi.stubGlobal('URL', Object.assign(URL, { createObjectURL: vi.fn(() => 'blob:comprobante'), revokeObjectURL: vi.fn() }));
  });

  afterEach(() => {
    fixture.destroy();
    vi.unstubAllGlobals();
  });

  const prueba = (id: string) => elemento.querySelector<HTMLElement>(`[data-prueba="${id}"]`);
  const boton = (id: string) => elemento.querySelector<HTMLButtonElement>(`[data-prueba="${id}"] button`);

  it('lista los pagos con monto, fecha, referencia y estado; avisa el monto distinto (D-123)', async () => {
    api.pagosDelPedido.mockResolvedValue([pagoPrueba({ monto: '24.00', montoCoincide: false })]);
    await crear();
    expect(api.pagosDelPedido).toHaveBeenCalledWith('c0a10000-0000-4000-8000-000000000001');
    expect(prueba('pago')?.textContent).toContain('08/12/2026');
    expect(prueba('pago')?.textContent).toContain('REF-123');
    expect(prueba('pago')?.textContent).toContain('Por revisar');
    expect(prueba('monto-distinto')?.textContent).toContain('no coincide');
  });

  it('RNF-04: el comprobante se descarga con sesión y se muestra desde la memoria', async () => {
    await crear();
    boton('ver-comprobante')?.click();
    await estable();
    expect(api.comprobante).toHaveBeenCalledWith('pago-1');
    expect(prueba('comprobante')?.querySelector('img')?.getAttribute('src')).toBe('blob:comprobante');
  });

  it('RN-02: confirmar exige declarar la verificación', async () => {
    await crear();
    expect(boton('confirmar-pago')?.disabled).toBe(true);
    fixture.componentInstance['verificado'].set(true);
    await estable();
    boton('confirmar-pago')?.click();
    await estable();
    expect(api.confirmar).toHaveBeenCalledWith('pago-1');
    expect(cambiados[0]?.estado).toBe('PAGO_CONFIRMADO');
    expect(avisos.add).toHaveBeenCalledWith(expect.objectContaining({ summary: 'Pago confirmado' }));
    expect(prueba('pago')?.textContent).toContain('Confirmado');
  });

  it('D-189: en un pedido cancelado registra la devolución, con confirmación', async () => {
    api.pagosDelPedido.mockResolvedValue([pagoPrueba({ devolucion: 'PENDIENTE' })]);
    await crear(pedidoPrueba({ estado: 'CANCELADO' }));
    expect(prueba('pago')?.textContent).toContain('Devolución por resolver');
    expect(prueba('revisar-pago')).toBeNull();
    boton('dinero-devuelto')?.click();
    await estable();
    expect(prueba('pregunta-devolucion')?.textContent).toContain('25,00');
    expect(api.resolverDevolucion).not.toHaveBeenCalled();
    boton('confirmar-devolucion')?.click();
    await estable();
    expect(api.resolverDevolucion).toHaveBeenCalledWith('pago-1', 'DEVUELTO');
    expect(prueba('pago')?.textContent).toContain('Dinero devuelto');
    expect(prueba('resolver-devolucion')).toBeNull();
    expect(cambiados).toHaveLength(1);
  });

  it('D-189: «No llegó el dinero» solo si el pago no estaba confirmado', async () => {
    api.pagosDelPedido.mockResolvedValue([pagoPrueba({ estado: 'CONFIRMADO', devolucion: 'PENDIENTE' })]);
    await crear(pedidoPrueba({ estado: 'CANCELADO' }));
    expect(boton('sin-dinero')).toBeNull();
    expect(boton('dinero-devuelto')).not.toBeNull();
  });

  it('CA-26: rechazar pide un motivo de 3 a 300 caracteres', async () => {
    await crear();
    boton('rechazar-pago')?.click();
    await estable();
    boton('confirmar-rechazo')?.click();
    await estable();
    expect(prueba('error-motivo')).not.toBeNull();
    expect(api.rechazar).not.toHaveBeenCalled();
    const area = elemento.querySelector<HTMLTextAreaElement>('[data-prueba="campo-motivo-rechazo"]');
    if (area === null) throw new Error('Falta el motivo');
    area.value = '  No llegó a mi cuenta ';
    area.dispatchEvent(new Event('input'));
    await estable();
    boton('confirmar-rechazo')?.click();
    await estable();
    expect(api.rechazar).toHaveBeenCalledWith('pago-1', 'No llegó a mi cuenta');
    expect(cambiados[0]?.estado).toBe('PAGO_RECHAZADO');
  });

  it('un pago ya revisado no ofrece confirmar; un 409 se explica', async () => {
    api.confirmar.mockRejectedValue(new ErrorApi('PAGO_YA_REVISADO', 'x', 409));
    await crear();
    fixture.componentInstance['verificado'].set(true);
    await estable();
    boton('confirmar-pago')?.click();
    await estable();
    expect(prueba('error-accion-pago')?.textContent).toContain(MENSAJE_PAGO_YA_REVISADO);

    fixture.destroy();
    TestBed.resetTestingModule();
    api = crearApiPagosFalsa();
    api.pagosDelPedido.mockResolvedValue([pagoPrueba({ estado: 'CONFIRMADO' })]);
    await crear(pedidoPrueba({ estado: 'PAGO_CONFIRMADO' }));
    expect(prueba('revisar-pago')).toBeNull();
  });

  it('sin pagos lo dice; en Recibido no consulta', async () => {
    api.pagosDelPedido.mockResolvedValue([]);
    await crear(pedidoPrueba({ estado: 'PENDIENTE_PAGO' }));
    expect(prueba('sin-pagos')).not.toBeNull();

    fixture.destroy();
    TestBed.resetTestingModule();
    api = crearApiPagosFalsa();
    await crear(pedidoPrueba({ estado: 'RECIBIDO' }));
    expect(api.pagosDelPedido).not.toHaveBeenCalled();
  });
});
