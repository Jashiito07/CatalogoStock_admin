import { ComponentFixture, TestBed } from '@angular/core/testing';

import { ApiInventario } from '../../aplicacion/puertos';
import {
  ApiInventarioFalsa,
  crearApiInventarioFalsa,
  existenciaPrueba,
  ID_PRODUCTO,
} from '../../pruebas/dobles-inventario';
import { DialogoHistorial } from './dialogo-historial';

describe('DialogoHistorial (RF-INV-05, CA-08)', () => {
  let api: ApiInventarioFalsa;
  let fixture: ComponentFixture<DialogoHistorial>;

  beforeEach(async () => {
    api = crearApiInventarioFalsa();
    api.movimientos.mockResolvedValue({
      elementos: [
        {
          id: 'mv1',
          cantidadAnterior: 5,
          cantidadNueva: 4,
          motivo: 'OTRO',
          nota: 'Regalo',
          usuario: { id: 'u1', nombre: 'Jhon' },
          creadoEn: '2026-12-03T15:30:00Z',
        },
        {
          id: 'mv2',
          cantidadAnterior: null,
          cantidadNueva: 5,
          motivo: 'REPOSICION',
          nota: null,
          usuario: { id: 'u1', nombre: 'Jhon' },
          creadoEn: '2026-12-03T15:00:00Z',
        },
      ],
      pagina: 1,
      tamanio: 10,
      total: 2,
    });
    await TestBed.configureTestingModule({
      imports: [DialogoHistorial],
      providers: [{ provide: ApiInventario, useValue: api }],
    }).compileComponents();
    fixture = TestBed.createComponent(DialogoHistorial);
    fixture.componentRef.setInput('existencia', existenciaPrueba());
    fixture.componentRef.setInput('visible', true);
    await fixture.whenStable();
    await new Promise((resolver) => setTimeout(resolver, 0));
    fixture.detectChanges();
  });

  afterEach(() => fixture.destroy());

  it('muestra anterior, nueva, motivo con nota, quién y la hora de Ecuador', () => {
    expect(api.movimientos).toHaveBeenCalledWith(ID_PRODUCTO, 1, 10);
    const filas = Array.from(document.body.querySelectorAll('[data-prueba="fila-movimiento"]'));
    expect(filas).toHaveLength(2);
    expect(filas[0]?.textContent).toContain('03/12/2026 10:30');
    expect(filas[0]?.textContent).toContain('Otro');
    expect(filas[0]?.textContent).toContain('«Regalo»');
    expect(filas[0]?.textContent).toContain('Jhon');
    expect(filas[1]?.textContent).toContain('—');
    expect(filas[1]?.textContent).toContain('Llegó mercadería');
  });
});
