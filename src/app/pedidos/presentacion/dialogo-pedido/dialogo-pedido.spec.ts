import { ApiPagos } from '../../../pagos/aplicacion/puertos';
import { ApiPagosFalsa, crearApiPagosFalsa, efectivoPrueba } from '../../../pagos/pruebas/dobles-pagos';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MessageService } from 'primeng/api';

import { ErrorApi } from '../../../compartido/aplicacion/error-api';
import { MENSAJE_TRANSICION_NO_PERMITIDA } from '../../aplicacion/mensajes-pedidos';
import { ApiPedidos, GeneradorIdCambio } from '../../aplicacion/puertos';
import {
  ApiPedidosFalsa,
  crearApiPedidosFalsa,
  crearGeneradorFalso,
  ID_CAMBIO,
  ID_PEDIDO,
  lineaPrueba,
  pedidoPrueba,
} from '../../pruebas/dobles-pedidos';
import { ABRIR_ENLACE, DialogoPedido } from './dialogo-pedido';

describe('DialogoPedido (RF-PED-02, RF-PED-05, RF-PED-08)', () => {
  let api: ApiPedidosFalsa;
  let avisos: { add: ReturnType<typeof vi.fn> };
  let fixture: ComponentFixture<DialogoPedido>;

  const enRevision = pedidoPrueba({
    enRevision: true,
    nota: 'Lo recojo el viernes',
    lineas: [
      lineaPrueba({ senal: 'SIN_STOCK', cantidad: 3, cantidadReservada: 1, total: '37.50' }),
      lineaPrueba({
        id: 'l2',
        tipo: 'ENCARGO',
        productoId: null,
        catalogoId: 'c1',
        codigos: ['4683'],
        nombre: 'Perfume Ccori',
        precioUnitario: null,
        total: '0.00',
        cantidadReservada: null,
        senal: 'CODIGO_NO_VIGENTE',
      }),
    ],
  });

  async function estable(): Promise<void> {
    await fixture.whenStable();
    await new Promise((resolver) => setTimeout(resolver, 0));
    await fixture.whenStable();
  }

  let abrirEnlace: ReturnType<typeof vi.fn>;

  let apiPagos: ApiPagosFalsa = crearApiPagosFalsa();
  afterEach(() => (apiPagos = crearApiPagosFalsa()));

  async function abrir(pedido = enRevision): Promise<void> {
    api.obtener.mockResolvedValue(pedido);
    abrirEnlace = vi.fn();
    avisos = { add: vi.fn() };
    await TestBed.configureTestingModule({
      imports: [DialogoPedido],
      providers: [
        { provide: MessageService, useValue: avisos },
        { provide: ApiPedidos, useValue: api },
        { provide: GeneradorIdCambio, useValue: crearGeneradorFalso() },
        { provide: ApiPagos, useValue: apiPagos },
        { provide: ABRIR_ENLACE, useValue: abrirEnlace },
      ],
    }).compileComponents();
    fixture = TestBed.createComponent(DialogoPedido);
    fixture.componentRef.setInput('idPedido', ID_PEDIDO);
    fixture.componentRef.setInput('visible', true);
    await estable();
  }

  beforeEach(() => {
    api = crearApiPedidosFalsa();
  });

  afterEach(() => fixture.destroy());

  const cuerpo = () => document.body;
  const prueba = (id: string) => cuerpo().querySelector<HTMLElement>(`[data-prueba="${id}"]`);
  const boton = (id: string) => cuerpo().querySelector<HTMLButtonElement>(`[data-prueba="${id}"] button`);
  const campo = (id: string) => cuerpo().querySelector<HTMLTextAreaElement>(`[data-prueba="${id}"]`);

  function escribir(id: string, texto: string): void {
    const area = campo(id);
    if (area === null) {
      throw new Error(`No existe el campo ${id}`);
    }
    area.value = texto;
    area.dispatchEvent(new Event('input'));
  }

  it('consulta el pedido al servidor y muestra líneas por sección con sus señales, cliente y nota', async () => {
    await abrir();
    expect(api.obtener).toHaveBeenCalledWith(ID_PEDIDO);
    expect(cuerpo().textContent).toContain('Pedido P-000123');
    expect(prueba('cliente')?.textContent).toContain('Ana Pérez');
    expect(prueba('nota-cliente')?.textContent).toContain('Lo recojo el viernes');
    expect(prueba('en-revision')).not.toBeNull();
    expect(cuerpo().querySelectorAll('[data-prueba="linea"]')).toHaveLength(2);
    const senales = Array.from(cuerpo().querySelectorAll('[data-prueba="senal"]')).map((e) => e.textContent);
    expect(senales.join(' ')).toContain('Sin stock suficiente');
    expect(senales.join(' ')).toContain('Código no vigente');
    expect(cuerpo().textContent).toContain('Se reservaron 1 de 3; faltan 2.');
    expect(cuerpo().textContent).toContain('Entrega inmediata');
    expect(cuerpo().textContent).toContain('Por encargo');
  });

  it('FID (D-102): muestra el premio de fidelidad usado y cuánto se descontó', async () => {
    await abrir({ ...enRevision, premioFidelidad: true, descuentoFidelidad: '6.25', total: '18.75' });
    expect(prueba('premio-fidelidad')?.textContent).toContain('Premio de fidelidad');
    expect(prueba('premio-fidelidad')?.textContent).toContain('6,25');
    expect(prueba('total')?.textContent).toContain('18,75');
    fixture.destroy();
    TestBed.resetTestingModule();
    await abrir();
    expect(prueba('premio-fidelidad')).toBeNull();
  });

  it('D-182 / D-184: muestra lo que va gratis y a quién se entrega', async () => {
    await abrir({
      ...enRevision,
      destinatario: { nombre: 'María López', telefono: '+593991234567', ciudad: 'Manta' },
      lineas: enRevision.lineas.map((l) => ({ ...l, cantidad: 2, regalo: 'Jabón en Barra, 90 g' })),
    });
    expect(prueba('destinatario')?.textContent).toMatch(/María López.*\+593991234567.*Manta/s);
    expect(prueba('regalo')?.textContent).toContain('Incluye gratis: 2 × Jabón en Barra, 90 g');
  });

  it('F9 (RF-WAP-04, D-144): «Avisar por WhatsApp» abre el chat del cliente con el aviso; sin teléfono no aparece', async () => {
    await abrir({ ...enRevision, cliente: { id: 'c1', nombre: 'Ana', telefono: '+593991234567' } });
    (cuerpo().querySelector('#pedido-avisar-whatsapp button') as HTMLButtonElement | null)?.click();
    await estable();
    const opcion = Array.from(cuerpo().querySelectorAll<HTMLElement>('.p-menu-item-link, .p-menu-item-content')).find((e) =>
      e.textContent?.includes('Pedido listo para entregar'),
    );
    opcion?.click();
    await estable();
    const url = String(abrirEnlace.mock.calls[0]?.[0]);
    expect(url.startsWith('https://wa.me/593991234567?text=')).toBe(true);
    expect(decodeURIComponent(url)).toContain('Hola Ana');
    fixture.destroy();
    TestBed.resetTestingModule();
    await abrir({ ...enRevision, cliente: { id: 'c1', nombre: 'Ana' } });
    expect(cuerpo().querySelector('#pedido-avisar-whatsapp')).toBeNull();
  });

  it('D-137: muestra el descuento por promociones; sin promoción no aparece', async () => {
    await abrir({ ...enRevision, descuentoPromociones: '2.50', total: '22.50' });
    expect(prueba('descuento-promociones')?.textContent).toContain('Desct. por promociones');
    expect(prueba('descuento-promociones')?.textContent).toContain('2,50');
    fixture.destroy();
    TestBed.resetTestingModule();
    await abrir({ ...enRevision, descuentoPromociones: '0.00' });
    expect(prueba('descuento-promociones')).toBeNull();
  });

  it('RF-PED-08: exige la nota (3 a 300) y al enviarla quita la revisión con aviso', async () => {
    await abrir({ ...enRevision, lineas: enRevision.lineas.slice(0, 1) });
    api.resolverRevision.mockResolvedValue({ ...enRevision, enRevision: false, notaRevision: 'Te lo traigo el lunes' });
    const cambiado = vi.fn();
    fixture.componentInstance.cambiado.subscribe(cambiado);

    boton('resolver-revision')?.click();
    await estable();
    boton('confirmar-revision')?.click();
    await estable();
    expect(prueba('error-nota')).not.toBeNull();
    expect(api.resolverRevision).not.toHaveBeenCalled();

    escribir('campo-nota-revision', '  Te lo traigo el lunes ');
    await estable();
    boton('confirmar-revision')?.click();
    await estable();
    expect(api.resolverRevision).toHaveBeenCalledWith(ID_PEDIDO, 'Te lo traigo el lunes');
    expect(avisos.add).toHaveBeenCalledWith(expect.objectContaining({ severity: 'success', summary: 'Revisión resuelta' }));
    expect(cambiado).toHaveBeenCalled();
    expect(prueba('nota-revision')?.textContent).toContain('Te lo traigo el lunes');
    expect(prueba('resolver-revision')).toBeNull();
  });

  it('D-185: con un producto sin precio no deja resolver ni avanzar; solo ese producto se quita o se cambia', async () => {
    await abrir();
    expect(prueba('faltan-precios')?.textContent).toContain('Hay productos sin precio');
    expect(prueba('resolver-revision')).toBeNull();
    expect(cuerpo().querySelectorAll('[data-prueba="cambiar-linea"]')).toHaveLength(1);
    expect(cuerpo().querySelectorAll('[data-prueba="quitar-linea"]')).toHaveLength(1);
    fixture.destroy();
    TestBed.resetTestingModule();
    // Ya pagado: cambiarlo subiría el total, así que solo se quita.
    await abrir({ ...enRevision, estado: 'PAGO_CONFIRMADO', enRevision: false });
    expect(prueba('avanzar')).toBeNull();
    expect(prueba('cambiar-linea')).toBeNull();
    expect(prueba('quitar-linea')).not.toBeNull();
    fixture.destroy();
    TestBed.resetTestingModule();
    // Es el único producto: se cambia o se cancela el pedido.
    await abrir({ ...enRevision, lineas: enRevision.lineas.slice(1) });
    expect(prueba('quitar-linea')).toBeNull();
    expect(prueba('cambiar-linea')).not.toBeNull();
    expect(prueba('cancelar')).not.toBeNull();
  });

  it('D-185: quitar pide confirmación y avisa', async () => {
    await abrir();
    api.quitarLinea.mockResolvedValue({ ...enRevision, lineas: enRevision.lineas.slice(0, 1) });
    boton('quitar-linea')?.click();
    await estable();
    expect(prueba('panel-quitar-linea')?.textContent).toContain('Perfume Ccori');
    expect(api.quitarLinea).not.toHaveBeenCalled();
    boton('confirmar-quitar-linea')?.click();
    await estable();
    expect(api.quitarLinea).toHaveBeenCalledWith(ID_PEDIDO, 'l2');
    expect(avisos.add).toHaveBeenCalledWith(expect.objectContaining({ summary: 'Producto quitado' }));
    expect(prueba('faltan-precios')).toBeNull();
    expect(prueba('resolver-revision')).not.toBeNull();
  });

  it('D-185: cambiar muestra nombre y precio del catálogo antes de aceptar', async () => {
    await abrir();
    const nueva = lineaPrueba({ id: 'l2', nombre: 'Colonia Niños', precioUnitario: '20.00', cantidad: 2, total: '40.00' });
    boton('cambiar-linea')?.click();
    await estable();
    expect(document.activeElement).toBe(campo('campo-codigo'));
    boton('buscar-codigo')?.click();
    await estable();
    expect(prueba('error-codigo')).not.toBeNull();
    expect(api.consultarCambioLinea).not.toHaveBeenCalled();

    api.consultarCambioLinea.mockRejectedValueOnce(new ErrorApi('CODIGO_NO_DISPONIBLE', 'El código 555 no se puede pedir', 409));
    escribir('campo-codigo', '555');
    await estable();
    boton('buscar-codigo')?.click();
    await estable();
    expect(prueba('error-accion')?.textContent).toContain('El código 555 no se puede pedir');

    api.consultarCambioLinea.mockResolvedValue(nueva);
    escribir('campo-codigo', ' 67 9 ');
    await estable();
    boton('buscar-codigo')?.click();
    await estable();
    expect(prueba('propuesta-linea')?.textContent).toMatch(/Colonia Niños.*20,00.*40,00/s);
    expect(api.cambiarLinea).not.toHaveBeenCalled();

    // Si cambia el código, hay que volver a buscarlo.
    escribir('campo-codigo', '680');
    await estable();
    expect(prueba('confirmar-cambiar-linea')).toBeNull();
    boton('buscar-codigo')?.click();
    await estable();
    boton('confirmar-cambiar-linea')?.click();
    await estable();
    expect(api.cambiarLinea).toHaveBeenCalledWith(ID_PEDIDO, 'l2', ['680']);
    expect(avisos.add).toHaveBeenCalledWith(expect.objectContaining({ summary: 'Producto cambiado' }));
  });

  it('PA-04 y CA-22: cancelar pide confirmación, envía idCambio y el motivo, y avisa', async () => {
    await abrir(pedidoPrueba());
    boton('cancelar')?.click();
    await estable();
    expect(prueba('panel-cancelar')?.textContent).toContain('no se puede deshacer');
    expect(api.cancelar).not.toHaveBeenCalled();

    escribir('campo-motivo', 'El cliente ya no lo quiere');
    await estable();
    boton('confirmar-cancelar')?.click();
    await estable();
    expect(api.cancelar).toHaveBeenCalledWith(ID_PEDIDO, ID_CAMBIO, 'El cliente ya no lo quiere');
    expect(avisos.add).toHaveBeenCalledWith(expect.objectContaining({ summary: 'Pedido cancelado' }));
    expect(prueba('estado-pedido')?.textContent).toContain('Cancelado');
    expect(prueba('cancelar')).toBeNull();
    // La respuesta de cancelar no trae `cliente`: se conserva el nombre que ya se veía.
    expect(prueba('cliente')?.textContent).toContain('Ana Pérez');
  });

  it('RNF-07: un reintento de la misma cancelación reusa el idCambio; sin motivo envía null', async () => {
    await abrir(pedidoPrueba());
    api.cancelar
      .mockRejectedValueOnce(new ErrorApi('SIN_CONEXION', 'Sin conexión', 0))
      .mockResolvedValueOnce(pedidoPrueba({ estado: 'CANCELADO' }));
    const generador = TestBed.inject(GeneradorIdCambio);

    boton('cancelar')?.click();
    await estable();
    boton('confirmar-cancelar')?.click();
    await estable();
    expect(prueba('error-accion')?.textContent).toContain('Sin conexión');
    boton('confirmar-cancelar')?.click();
    await estable();
    expect(api.cancelar).toHaveBeenCalledTimes(2);
    expect(api.cancelar.mock.calls[1]).toEqual([ID_PEDIDO, ID_CAMBIO, null]);
    expect(generador.generar).toHaveBeenCalledTimes(1);
  });

  it('con pago ya hecho avisa que la devolución es fuera de la app; un 409 se explica', async () => {
    await abrir(pedidoPrueba({ estado: 'PAGO_CONFIRMADO' }));
    api.cancelar.mockRejectedValue(new ErrorApi('TRANSICION_NO_PERMITIDA', 'x', 409));
    boton('cancelar')?.click();
    await estable();
    expect(prueba('aviso-pago')).not.toBeNull();
    boton('confirmar-cancelar')?.click();
    await estable();
    expect(prueba('error-accion')?.textContent).toContain(MENSAJE_TRANSICION_NO_PERMITIDA);
  });

  it('PAN-03: al cancelar con un comprobante sin verificar, pide revisar la cuenta', async () => {
    await abrir(pedidoPrueba({ estado: 'PAGO_EN_REVISION' }));
    boton('cancelar')?.click();
    await estable();
    expect(prueba('aviso-comprobante')?.textContent).toContain('Revisa tu cuenta antes de cancelar');
    expect(prueba('aviso-pago')).toBeNull();
  });

  it('CA-21 / RN-17: avanza un paso con confirmación y muestra la sección de pagos', async () => {
    await abrir(pedidoPrueba({ estado: 'PAGO_CONFIRMADO' }));
    expect(prueba('pagos-pedido')).not.toBeNull();
    expect(boton('avanzar')?.textContent).toContain('Confirmar pedido');
    boton('avanzar')?.click();
    await estable();
    expect(prueba('panel-avanzar')?.textContent).toContain('¿Confirmar el pedido?');
    expect(api.avanzar).not.toHaveBeenCalled();
    boton('confirmar-avanzar')?.click();
    await estable();
    expect(api.avanzar).toHaveBeenCalledWith(ID_PEDIDO, 'CONFIRMADO');
    expect(avisos.add).toHaveBeenCalledWith(expect.objectContaining({ summary: 'Pedido actualizado' }));
    // La respuesta no trae `cliente`: se conserva el nombre.
    expect(prueba('cliente')?.textContent).toContain('Ana Pérez');
    expect(boton('avanzar')?.textContent).toContain('Marcar como preparado');
  });

  it('D-191: no ofrece «Entregado» hasta cobrar el efectivo, ni habla de devolver lo no cobrado', async () => {
    apiPagos.pagosDelPedido.mockResolvedValue([efectivoPrueba({ estado: 'CONFIRMADO', porCobrar: true })]);
    await abrir(pedidoPrueba({ estado: 'PREPARADO' }));
    await estable();
    expect(prueba('avanzar')).toBeNull();
    boton('cancelar')?.click();
    await estable();
    expect(prueba('aviso-pago')).toBeNull();
    fixture.componentInstance['volver']();
    await estable();
    boton('recibi-efectivo')?.click();
    await estable();
    apiPagos.pagosDelPedido.mockResolvedValue([efectivoPrueba({ estado: 'CONFIRMADO' })]);
    boton('confirmar-cobro')?.click();
    await estable();
    await estable();
    expect(boton('avanzar')?.textContent).toContain('Marcar como entregado');
  });

  it('RN-17: con revisión pendiente no ofrece confirmar el pedido; en Recibido no hay pagos', async () => {
    await abrir(pedidoPrueba({ estado: 'PAGO_CONFIRMADO', enRevision: true }));
    expect(prueba('avanzar')).toBeNull();
    fixture.destroy();
    TestBed.resetTestingModule();
    await abrir(pedidoPrueba());
    expect(prueba('pagos-pedido')).toBeNull();
  });

  it('un pedido Entregado o Cancelado no ofrece cancelar; muestra quién canceló y el motivo', async () => {
    await abrir(
      pedidoPrueba({
        estado: 'CANCELADO',
        cancelacion: { por: 'CLIENTE', motivo: 'Me equivoqué', en: '2026-12-07T16:00:00.000Z' },
      }),
    );
    expect(prueba('cancelar')).toBeNull();
    expect(prueba('cancelacion')?.textContent).toContain('el cliente');
    expect(prueba('cancelacion')?.textContent).toContain('Me equivoqué');
  });

  it('si no se puede cargar, lo dice con «Reintentar»', async () => {
    api.obtener.mockRejectedValue(new ErrorApi('PEDIDO_NO_ENCONTRADO', 'x', 404));
    avisos = { add: vi.fn() };
    await TestBed.configureTestingModule({
      imports: [DialogoPedido],
      providers: [
        { provide: MessageService, useValue: avisos },
        { provide: ApiPedidos, useValue: api },
        { provide: GeneradorIdCambio, useValue: crearGeneradorFalso() },
        { provide: ApiPagos, useValue: crearApiPagosFalsa() },
      ],
    }).compileComponents();
    fixture = TestBed.createComponent(DialogoPedido);
    fixture.componentRef.setInput('idPedido', ID_PEDIDO);
    fixture.componentRef.setInput('visible', true);
    await estable();
    expect(prueba('error-pedido')?.textContent).toContain('No encontramos este pedido');
  });

  const encomienda = {
    tipo: 'ENCOMIENDA',
    direccion: null,
    ubicacionPorWhatsapp: false,
    destino: 'Loja',
    transporte: null,
    costoEncomienda: null,
  } as const;
  const dato = (id: string) => document.body.querySelector<HTMLElement>(`[data-prueba="${id}"]`);

  it('D-195: muestra el delivery, su dirección y su costo dentro del total', async () => {
    await abrir(
      pedidoPrueba({
        entrega: { ...encomienda, tipo: 'DELIVERY', destino: null, direccion: 'Calle Olmedo 12' },
        costoEnvio: '1.50',
        total: '26.50',
      }),
    );
    expect(dato('entrega')?.textContent).toContain('Delivery a Calle Olmedo 12');
    expect(dato('costo-delivery')?.textContent).toMatch(/1[.,]50/);
    expect(dato('anotar-costo')).toBeNull();
  });

  it('D-197: anota lo que cuesta la encomienda; un monto inválido no se envía', async () => {
    await abrir(pedidoPrueba({ entrega: encomienda, costoEnvio: '0.00' }));
    expect(dato('entrega')?.textContent).toContain('Encomienda a Loja, por cualquier transporte que llegue');
    dato('anotar-costo')?.querySelector('button')?.click();
    await estable();
    const escribir = async (valor: string) => {
      const campo = dato('campo-costo-encomienda') as HTMLInputElement;
      campo.value = valor;
      campo.dispatchEvent(new Event('input'));
      dato('guardar-costo')?.querySelector('button')?.click();
      await estable();
    };
    await escribir('abc');
    expect(dato('error-costo')?.textContent).toContain('Escribe un monto');
    expect(api.anotarCostoEncomienda).not.toHaveBeenCalled();
    api.anotarCostoEncomienda.mockResolvedValue(
      pedidoPrueba({ entrega: { ...encomienda, costoEncomienda: '4.50' }, cliente: undefined }),
    );
    await escribir('4,5');
    expect(api.anotarCostoEncomienda).toHaveBeenCalledWith(ID_PEDIDO, '4.50');
    expect(dato('entrega')?.textContent).toMatch(/cuesta .*4[.,]50 y el cliente la paga aparte/);
  });
});
