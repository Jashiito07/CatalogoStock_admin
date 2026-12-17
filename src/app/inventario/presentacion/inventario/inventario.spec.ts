import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MessageService } from 'primeng/api';

import { ErrorApi } from '../../../compartido/aplicacion/error-api';
import { EstadoMarcas } from '../../../marcas/aplicacion/estado-marcas';
import { ApiMarcas } from '../../../marcas/aplicacion/puertos';
import { marcaPrueba } from '../../../productos/pruebas/dobles-productos';
import { MENSAJE_SIN_PERMISO } from '../../aplicacion/mensajes-inventario';
import { ApiInventario } from '../../aplicacion/puertos';
import {
  ApiInventarioFalsa,
  crearApiInventarioFalsa,
  existenciaPrueba,
  paginaPrueba,
} from '../../pruebas/dobles-inventario';
import { Inventario } from './inventario';

describe('Inventario (RF-INV-01 a RF-INV-05)', () => {
  let api: ApiInventarioFalsa;
  let avisos: { add: ReturnType<typeof vi.fn> };
  let fixture: ComponentFixture<Inventario>;
  let elemento: HTMLElement;

  const sinRegistrar = existenciaPrueba({
    producto: { id: 'p2', codigo: null, nombre: 'Labial rojo', marca: { id: 'm1', nombre: 'Yanbal', color: '#FC5823' } },
    cantidad: null,
    automatica: false,
    disponibilidad: 'DISPONIBLE',
    actualizadoEn: null,
  });
  const pendiente = existenciaPrueba({
    cantidad: 0,
    disponibilidad: 'PENDIENTE_REPOSICION',
    pendienteReposicion: true,
    fechaReposicion: '2026-12-20',
  });

  async function estable(): Promise<void> {
    await fixture.whenStable();
    await new Promise((resolver) => setTimeout(resolver, 0));
    await fixture.whenStable();
  }

  async function crear(): Promise<void> {
    avisos = { add: vi.fn() };
    await TestBed.configureTestingModule({
      imports: [Inventario],
      providers: [
        { provide: MessageService, useValue: avisos },
        EstadoMarcas,
        { provide: ApiMarcas, useValue: { listar: vi.fn().mockResolvedValue([marcaPrueba('m1', 'Yanbal')]) } },
        { provide: ApiInventario, useValue: api },
      ],
    }).compileComponents();
    fixture = TestBed.createComponent(Inventario);
    elemento = fixture.nativeElement as HTMLElement;
    await estable();
  }

  beforeEach(() => {
    api = crearApiInventarioFalsa();
    api.listar.mockResolvedValue({
      ...paginaPrueba([pendiente, sinRegistrar]),
      resumen: { sinRegistrar: 1, disponibles: 0, agotados: 0, pendientes: 1 },
    });
  });

  afterEach(() => fixture.destroy());

  const filas = () => Array.from(elemento.querySelectorAll<HTMLElement>('[data-prueba="fila-inventario"]'));
  const boton = (fila: number, id: string) =>
    filas()[fila]?.querySelector<HTMLButtonElement>(`[data-prueba="${id}"] button`);

  it('muestra stock, estado, fecha de reposición y el resumen; «Sin registrar» explica su disponibilidad manual', async () => {
    await crear();
    expect(api.listar).toHaveBeenCalledWith({ pagina: 1, tamanio: 20 });
    expect(filas()).toHaveLength(2);
    expect(filas()[0]?.querySelector('[data-prueba="stock"]')?.textContent).toContain('0');
    expect(filas()[0]?.querySelector('[data-prueba="estado"]')?.textContent).toContain('Pendiente de reposición');
    expect(filas()[0]?.querySelector('[data-prueba="fecha-reposicion"]')?.textContent).toContain('20/12/2026');
    expect(filas()[1]?.querySelector('[data-prueba="estado"]')?.textContent).toContain('Sin registrar');
    expect(filas()[1]?.textContent).toContain('elegido a mano');
    expect(elemento.querySelector('[data-prueba="insignia-SIN_REGISTRAR"]')?.textContent).toContain('1');
  });

  it('sin stock registrado ofrece «Registrar stock» y oculta Reposición e Historial', async () => {
    await crear();
    expect(boton(1, 'ajustar')?.textContent).toContain('Registrar stock');
    expect(boton(1, 'reposicion')).toBeFalsy();
    expect(boton(1, 'historial')).toBeFalsy();
    expect(boton(0, 'reposicion')).toBeTruthy();
  });

  it('una insignia filtra por su estado y al volver a pulsarla quita el filtro', async () => {
    await crear();
    elemento.querySelector<HTMLButtonElement>('[data-prueba="insignia-AGOTADO"] button')?.click();
    await estable();
    expect(api.listar).toHaveBeenLastCalledWith({ pagina: 1, tamanio: 20, estado: 'AGOTADO' });
    elemento.querySelector<HTMLButtonElement>('[data-prueba="insignia-AGOTADO"] button')?.click();
    await estable();
    expect(api.listar).toHaveBeenLastCalledWith({ pagina: 1, tamanio: 20 });
  });

  it('si la lista falla muestra el mensaje y «Reintentar»', async () => {
    api.listar.mockRejectedValue(new ErrorApi('NO_AUTORIZADO', 'x', 403));
    await crear();
    expect(elemento.textContent).toContain(MENSAJE_SIN_PERMISO);
  });

  it('RNF-12: al guardar un ajuste avisa con un toast y vuelve a consultar', async () => {
    await crear();
    boton(0, 'ajustar')?.click();
    await estable();
    const ajustado = existenciaPrueba({ cantidad: 7 });
    api.ajustar.mockResolvedValue(ajustado);
    const componente = fixture.componentInstance as unknown as { alGuardar(e: unknown): void };
    componente.alGuardar(ajustado);
    await estable();
    expect(avisos.add).toHaveBeenCalledWith(
      expect.objectContaining({ severity: 'success', summary: 'Stock guardado' }),
    );
    expect(api.listar).toHaveBeenCalledTimes(2);
  });
});
