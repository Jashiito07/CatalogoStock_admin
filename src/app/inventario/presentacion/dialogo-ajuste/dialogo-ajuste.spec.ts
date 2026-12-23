import { ComponentFixture, TestBed } from '@angular/core/testing';

import { ErrorApi } from '../../../compartido/aplicacion/error-api';
import { MENSAJE_STOCK_SIN_REGISTRAR } from '../../aplicacion/mensajes-inventario';
import { ApiInventario } from '../../aplicacion/puertos';
import { Existencia } from '../../dominio/inventario';
import {
  ApiInventarioFalsa,
  crearApiInventarioFalsa,
  existenciaPrueba,
  ID_PRODUCTO,
} from '../../pruebas/dobles-inventario';
import { DialogoAjuste, ModoAjuste } from './dialogo-ajuste';

interface Interno {
  cantidad: { set(v: number | null): void };
  motivo: { set(v: string): void };
  nota: { set(v: string): void };
  pendiente: { set(v: boolean): void };
  fecha: { set(v: Date | null): void };
  errorCantidad(): string | null;
  errorNota(): string | null;
  errorGeneral(): string | null;
  avisoQuitaPendiente(): boolean;
  guardar(): Promise<void>;
}

describe('DialogoAjuste (RF-INV-01, RF-INV-02, RF-INV-04, D-76)', () => {
  let api: ApiInventarioFalsa;
  let fixture: ComponentFixture<DialogoAjuste>;
  let interno: Interno;
  let guardados: Existencia[];

  async function abrir(existencia: Existencia, modo: ModoAjuste = 'stock'): Promise<void> {
    await TestBed.configureTestingModule({
      imports: [DialogoAjuste],
      providers: [{ provide: ApiInventario, useValue: api }],
    }).compileComponents();
    fixture = TestBed.createComponent(DialogoAjuste);
    fixture.componentRef.setInput('existencia', existencia);
    fixture.componentRef.setInput('modo', modo);
    fixture.componentRef.setInput('visible', true);
    guardados = [];
    fixture.componentInstance.guardado.subscribe((e) => guardados.push(e));
    await fixture.whenStable();
    interno = fixture.componentInstance as unknown as Interno;
  }

  beforeEach(() => {
    api = crearApiInventarioFalsa();
  });

  afterEach(() => fixture.destroy());

  it('envía la cantidad, el motivo y la nota; emite el resultado y se cierra', async () => {
    await abrir(existenciaPrueba({ cantidad: 5 }));
    interno.cantidad.set(3);
    interno.motivo.set('OTRO');
    interno.nota.set('  Regalo para una clienta ');
    await interno.guardar();
    expect(api.ajustar).toHaveBeenCalledWith(ID_PRODUCTO, {
      cantidad: 3,
      cantidadVista: 5,
      motivo: 'OTRO',
      nota: 'Regalo para una clienta',
    });
    expect(guardados).toHaveLength(1);
    expect(fixture.componentInstance.visible()).toBe(false);
  });

  it('PAN-01: si el stock cambió, avisa, no se cierra y el siguiente intento usa el actual', async () => {
    await abrir(existenciaPrueba({ cantidad: 5 }));
    interno.cantidad.set(15);
    api.ajustar.mockRejectedValueOnce(new ErrorApi('STOCK_CAMBIADO', 'Cambió.', 409, { cantidadActual: 3 }));
    await interno.guardar();
    await fixture.whenStable();
    expect(interno.errorGeneral()).toContain('ahora es 3 (antes 5)');
    expect(document.body.querySelector('[data-prueba="stock-visto"]')?.textContent).toContain('3 unidades');
    expect(guardados).toHaveLength(0);
    expect(fixture.componentInstance.visible()).toBe(true);

    interno.cantidad.set(13);
    await interno.guardar();
    expect(api.ajustar).toHaveBeenLastCalledWith(ID_PRODUCTO, { cantidad: 13, cantidadVista: 3, motivo: 'REPOSICION' });
    expect(guardados).toHaveLength(1);
  });

  it('no envía si la cantidad es inválida o falta la nota con «Otro»', async () => {
    await abrir(existenciaPrueba({ cantidad: 5 }));
    interno.cantidad.set(null);
    interno.motivo.set('OTRO');
    await interno.guardar();
    expect(api.ajustar).not.toHaveBeenCalled();
    expect(interno.errorCantidad()).not.toBeNull();
    expect(interno.errorNota()).not.toBeNull();
  });

  it('el primer registro empieza vacío, con «Corrección de conteo» y el aviso de disponibilidad automática', async () => {
    await abrir(existenciaPrueba({ cantidad: null, automatica: false }));
    fixture.detectChanges();
    expect(document.body.querySelector('[data-prueba="aviso-primer-registro"]')).toBeTruthy();
    interno.cantidad.set(4);
    await interno.guardar();
    expect(api.ajustar).toHaveBeenCalledWith(ID_PRODUCTO, {
      cantidad: 4,
      cantidadVista: null,
      motivo: 'CORRECCION_CONTEO',
    });
  });

  it('D-145: explica el motivo elegido y para qué sirve la nota', async () => {
    await abrir(existenciaPrueba({ cantidad: 3 }));
    interno.motivo.set('CORRECCION_CONTEO');
    fixture.detectChanges();
    const ayuda = document.body.querySelector('[data-prueba="ayuda-motivo"]');
    expect(ayuda?.textContent).toContain('Contaste lo que tienes');
    const nota = document.body.querySelector('[data-prueba="ayuda-nota"]');
    expect(nota?.textContent).toContain('Historial');
  });

  it('RN-10: avisa que una reposición con stock quitará el pendiente', async () => {
    await abrir(existenciaPrueba({ cantidad: 0, pendienteReposicion: true, disponibilidad: 'PENDIENTE_REPOSICION' }));
    interno.cantidad.set(6);
    interno.motivo.set('REPOSICION');
    expect(interno.avisoQuitaPendiente()).toBe(true);
    interno.motivo.set('CORRECCION_CONTEO');
    expect(interno.avisoQuitaPendiente()).toBe(false);
  });

  it('reposición: envía pendiente con la fecha AAAA-MM-DD; desmarcar envía fecha null', async () => {
    await abrir(existenciaPrueba({ cantidad: 0, disponibilidad: 'AGOTADO' }), 'reposicion');
    const fecha = new Date();
    fecha.setDate(fecha.getDate() + 10);
    interno.pendiente.set(true);
    interno.fecha.set(new Date(fecha.getFullYear(), fecha.getMonth(), fecha.getDate()));
    await interno.guardar();
    const esperada = `${fecha.getFullYear()}-${String(fecha.getMonth() + 1).padStart(2, '0')}-${String(fecha.getDate()).padStart(2, '0')}`;
    expect(api.programarReposicion).toHaveBeenCalledWith(ID_PRODUCTO, { pendiente: true, fecha: esperada });
  });

  it('un error del servidor se muestra dentro del diálogo y no se cierra', async () => {
    api.programarReposicion.mockRejectedValue(new ErrorApi('STOCK_SIN_REGISTRAR', 'x', 409));
    await abrir(existenciaPrueba({ cantidad: 0 }), 'reposicion');
    interno.pendiente.set(true);
    await interno.guardar();
    expect(interno.errorGeneral()).toBe(MENSAJE_STOCK_SIN_REGISTRAR);
    expect(fixture.componentInstance.visible()).toBe(true);
    expect(guardados).toHaveLength(0);
  });
});
