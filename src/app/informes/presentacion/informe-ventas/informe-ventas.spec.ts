import { ComponentFixture, TestBed } from '@angular/core/testing';

import { ErrorApi } from '../../../compartido/aplicacion/error-api';
import { ApiInformes, DescargadorArchivos } from '../../aplicacion/puertos';
import { informePrueba } from '../../pruebas/dobles-informes';
import { InformeVentas } from './informe-ventas';

describe('InformeVentas (D-200)', () => {
  const ventas = vi.fn<ApiInformes['ventas']>();
  const descargar = vi.fn<DescargadorArchivos['descargar']>();
  let fixture: ComponentFixture<InformeVentas>;
  let elemento: HTMLElement;

  async function crear(): Promise<void> {
    await TestBed.configureTestingModule({
      imports: [InformeVentas],
      providers: [
        { provide: ApiInformes, useValue: { ventas } },
        { provide: DescargadorArchivos, useValue: { descargar } },
      ],
    }).compileComponents();
    fixture = TestBed.createComponent(InformeVentas);
    elemento = fixture.nativeElement as HTMLElement;
    await fixture.whenStable();
  }

  const texto = (prueba: string): string =>
    (elemento.querySelector(`[data-prueba="${prueba}"]`)?.textContent ?? '').replace(/\s+/g, ' ').trim();
  const boton = (prueba: string) => elemento.querySelector<HTMLButtonElement>(`[data-prueba="${prueba}"] button`)!;

  beforeEach(() => {
    ventas.mockReset().mockResolvedValue(informePrueba());
    descargar.mockReset();
  });

  it('muestra las ventas, el delivery aparte y la comparación', async () => {
    await crear();
    expect(texto('tarjeta-ventas')).toMatch(/69,00.*19,00 más que en noviembre \(38 %\)/);
    expect(texto('tarjeta-delivery')).toContain('1,50');
    expect(texto('tarjeta-unidades')).toContain('1 menos que en noviembre (25 %)');
    expect(texto('en-curso')).toContain('todavía no termina');
  });

  it('detalla productos, marcas, pagos y entregas', async () => {
    await crear();
    expect(texto('productos')).toContain('Cód. 4683 + 4684');
    expect(texto('marcas')).toMatch(/Yanbal ?58 % del dinero/);
    expect(texto('marcas')).toContain('Sin marca registrada');
    expect(texto('pagos')).toMatch(/Transferencia.*60,00.*Efectivo.*10,50.*70,50/);
    expect(texto('entregas')).toContain('Delivery');
    expect(elemento.querySelector('[data-prueba="premios"]')).toBeNull();
    expect(elemento.querySelector('[data-prueba="diferencia"]')).toBeNull();
  });

  it('avisa si lo cobrado no coincide con los pedidos y muestra los premios', async () => {
    const base = informePrueba();
    ventas.mockResolvedValue(
      informePrueba({ resumen: { ...base.resumen, premios: '5.00', ventas: '64.00' } }),
    );
    await crear();
    expect(texto('diferencia')).toContain('65,50');
    expect(texto('premios')).toContain('5,00');
  });

  it('si el mes anterior no tuvo ventas, lo dice en lugar de comparar', async () => {
    const base = informePrueba();
    ventas.mockResolvedValue(
      informePrueba({ anterior: { ...base.anterior, pedidos: 0, unidades: 0, productos: '0.00', ventas: '0.00' } }),
    );
    await crear();
    expect(texto('tarjeta-ventas')).toContain('En noviembre no hubo');
  });

  it('sin ventas lo dice y no ofrece archivos vacíos', async () => {
    const ceros = { pedidos: 0, unidades: 0, productos: '0.00', premios: '0.00', ventas: '0.00', delivery: '0.00' };
    ventas.mockResolvedValue(informePrueba({ resumen: ceros, productos: [], marcas: [], entregas: [] }));
    await crear();
    expect(texto('vacio')).toBe('No hay pedidos entregados en diciembre de 2026.');
    expect([boton('excel').disabled, boton('pdf').disabled]).toEqual([true, true]);
  });

  it('descarga el Excel del mes', async () => {
    await crear();
    boton('excel').click();
    expect(descargar).toHaveBeenCalledWith('Ventas-2026-12.xlsx', expect.any(Uint8Array), expect.stringContaining('spreadsheetml'));
  });

  it('el PDF usa la impresión en claro, con el mes como nombre, y luego deja todo como estaba', async () => {
    await crear();
    const raiz = document.documentElement;
    raiz.classList.add('app-oscuro');
    document.title = 'Informe';
    const original = window.print;
    let durante: unknown;
    window.print = () => {
      window.dispatchEvent(new Event('beforeprint'));
      durante = [document.title, raiz.classList.contains('app-oscuro')];
      window.dispatchEvent(new Event('afterprint'));
    };
    try {
      boton('pdf').click();
      expect(durante).toEqual(['Ventas-2026-12', false]);
      expect([document.title, raiz.classList.contains('app-oscuro')]).toEqual(['Informe', true]);
    } finally {
      window.print = original;
      raiz.classList.remove('app-oscuro');
    }
  });

  it('si falla, muestra el mensaje y deja reintentar', async () => {
    ventas.mockRejectedValueOnce(new ErrorApi('SIN_CONEXION', 'Sin conexión con el servidor.', 0));
    await crear();
    const aviso = elemento.querySelector('[role="alert"]')!;
    expect(aviso.textContent).toContain('Sin conexión con el servidor.');
    aviso.querySelector('button')!.click();
    await fixture.whenStable();
    expect(texto('tarjeta-ventas')).toContain('69,00');
  });
});
