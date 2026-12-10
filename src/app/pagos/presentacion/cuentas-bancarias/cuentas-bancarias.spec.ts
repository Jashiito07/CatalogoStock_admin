import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MessageService } from 'primeng/api';

import { ApiPagos } from '../../aplicacion/puertos';
import { MENSAJE_CUENTA_REPETIDA, MENSAJES_CUENTA } from '../../dominio/pago';
import { ApiPagosFalsa, crearApiPagosFalsa } from '../../pruebas/dobles-pagos';
import { CuentasBancarias } from './cuentas-bancarias';

describe('CuentasBancarias (D-120, RF-PAG-02)', () => {
  let api: ApiPagosFalsa;
  let avisos: { add: ReturnType<typeof vi.fn> };
  let fixture: ComponentFixture<CuentasBancarias>;
  let elemento: HTMLElement;

  async function estable(): Promise<void> {
    await fixture.whenStable();
    await new Promise((r) => setTimeout(r, 0));
    await fixture.whenStable();
  }

  async function crear(): Promise<void> {
    avisos = { add: vi.fn() };
    await TestBed.configureTestingModule({
      imports: [CuentasBancarias],
      providers: [
        { provide: ApiPagos, useValue: api },
        { provide: MessageService, useValue: avisos },
      ],
    }).compileComponents();
    fixture = TestBed.createComponent(CuentasBancarias);
    elemento = fixture.nativeElement as HTMLElement;
    await estable();
  }

  beforeEach(() => {
    api = crearApiPagosFalsa();
  });

  afterEach(() => fixture.destroy());

  const cuentas = () => Array.from(elemento.querySelectorAll<HTMLElement>('[data-prueba="cuenta"]'));
  const boton = (id: string) => elemento.querySelector<HTMLButtonElement>(`[data-prueba="${id}"] button`);
  const escribir = (cuenta: number, campo: string, valor: string) => {
    const entrada = cuentas()[cuenta]?.querySelector<HTMLInputElement>(`[data-prueba="campo-${campo}"]`);
    if (!entrada) throw new Error(`Falta el campo ${campo}`);
    entrada.value = valor;
    entrada.dispatchEvent(new Event('input'));
  };

  it('muestra las cuentas guardadas y limita a 3', async () => {
    await crear();
    expect(cuentas()).toHaveLength(1);
    expect(cuentas()[0]?.querySelector<HTMLInputElement>('[data-prueba="campo-numero"]')?.value).toBe('2200123456');
    boton('agregar-cuenta')?.click();
    boton('agregar-cuenta')?.click();
    await estable();
    expect(cuentas()).toHaveLength(3);
    expect(boton('agregar-cuenta')?.disabled).toBe(true);
  });

  it('sin cuentas avisa que el cliente no podrá pagar por transferencia', async () => {
    api.listarCuentas.mockResolvedValue([]);
    await crear();
    expect(elemento.querySelector('[data-prueba="sin-cuentas"]')?.textContent).toContain('no podrán pagar');
  });

  it('valida antes de guardar y marca cuentas repetidas', async () => {
    await crear();
    boton('agregar-cuenta')?.click();
    await estable();
    escribir(1, 'banco', 'Banco Pichincha');
    escribir(1, 'numero', '2200123456');
    escribir(1, 'titular', 'Al');
    escribir(1, 'identificacion', '13123');
    boton('guardar-cuentas')?.click();
    await estable();
    const texto = cuentas()[1]?.textContent ?? '';
    expect(texto).toContain(MENSAJE_CUENTA_REPETIDA);
    expect(texto).toContain(MENSAJES_CUENTA.titular);
    expect(texto).toContain(MENSAJES_CUENTA.identificacion);
    expect(api.guardarCuentas).not.toHaveBeenCalled();
  });

  it('RNF-12: guarda la lista completa normalizada y avisa', async () => {
    await crear();
    boton('agregar-cuenta')?.click();
    await estable();
    escribir(1, 'banco', ' BanEcuador ');
    escribir(1, 'numero', '3300-987 654');
    escribir(1, 'titular', 'Carina Quintero');
    escribir(1, 'identificacion', '1312345678');
    boton('guardar-cuentas')?.click();
    await estable();
    expect(api.guardarCuentas).toHaveBeenCalledWith([
      expect.objectContaining({ banco: 'Banco Pichincha', numero: '2200123456' }),
      { banco: 'BanEcuador', tipo: 'AHORROS', numero: '3300987654', titular: 'Carina Quintero', identificacion: '1312345678' },
    ]);
    expect(avisos.add).toHaveBeenCalledWith(expect.objectContaining({ summary: 'Cuentas guardadas' }));
  });

  it('RNF-12: quitar pide confirmación', async () => {
    await crear();
    boton('quitar-cuenta')?.click();
    await estable();
    const aceptar = Array.from(document.body.querySelectorAll<HTMLButtonElement>('.p-confirmdialog button')).find((b) =>
      b.textContent?.includes('Quitar'),
    );
    expect(document.body.querySelector('.p-confirmdialog')?.textContent).toContain('¿Quitar esta cuenta?');
    aceptar?.click();
    await estable();
    expect(cuentas()).toHaveLength(0);
  });
});
