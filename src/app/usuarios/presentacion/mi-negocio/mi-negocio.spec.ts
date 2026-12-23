import { ApiFidelidad } from '../../../fidelidad/aplicacion/puertos';
import { crearApiFidelidadFalsa } from '../../../fidelidad/pruebas/dobles-fidelidad';
import { ApiPagos } from '../../../pagos/aplicacion/puertos';
import { crearApiPagosFalsa } from '../../../pagos/pruebas/dobles-pagos';
import { TestBed } from '@angular/core/testing';
import { MessageService } from 'primeng/api';

import { ErrorApi } from '../../../compartido/aplicacion/error-api';
import { ApiPerfilComercial } from '../../aplicacion/perfil-comercial.puerto';
import { PerfilComercial } from '../../dominio/perfil-comercial';
import { MENSAJE_PERFIL_GUARDADO, MiNegocio } from './mi-negocio';

const VACIO: PerfilComercial = { nombreComercial: null, ciudad: null, provincia: null, whatsapp: null, costoDelivery: '1.50' };
const COMPLETO: PerfilComercial = {
  nombreComercial: 'Belleza y Estilo',
  ciudad: 'Calceta',
  provincia: 'Manabí',
  whatsapp: '+593991234567',
  costoDelivery: '1.50',
};

describe('MiNegocio (RF-USU-08, T-1.4)', () => {
  let api: { obtener: ReturnType<typeof vi.fn>; guardar: ReturnType<typeof vi.fn> };
  let avisos: MessageService;

  async function abrir() {
    const fixture = TestBed.createComponent(MiNegocio);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    return { fixture, elemento: fixture.nativeElement as HTMLElement };
  }

  function escribir(elemento: HTMLElement, prueba: string, valor: string): void {
    const entrada = elemento.querySelector<HTMLInputElement>(`[data-prueba="${prueba}"]`)!;
    entrada.value = valor;
    entrada.dispatchEvent(new Event('input'));
  }

  beforeEach(async () => {
    api = { obtener: vi.fn().mockResolvedValue(VACIO), guardar: vi.fn().mockResolvedValue(COMPLETO) };
    await TestBed.configureTestingModule({
      imports: [MiNegocio],
      providers: [MessageService, { provide: ApiPerfilComercial, useValue: api }, { provide: ApiPagos, useValue: crearApiPagosFalsa() }, { provide: ApiFidelidad, useValue: crearApiFidelidadFalsa() }],
    }).compileComponents();
    avisos = TestBed.inject(MessageService);
  });

  it('sin perfil avisa que hay que completarlo y marca los obligatorios con *', async () => {
    const { elemento } = await abrir();

    expect(elemento.querySelector('[data-prueba="aviso-incompleto"]')).not.toBeNull();
    expect(elemento.textContent).toContain('Los campos con * son obligatorios.');
    expect(elemento.querySelectorAll('label .cs-obligatorio').length).toBe(5);
  });

  it('con perfil muestra los datos (WhatsApp en formato nacional) y sin aviso', async () => {
    api.obtener.mockResolvedValue(COMPLETO);
    const { elemento } = await abrir();

    expect(elemento.querySelector<HTMLInputElement>('[data-prueba="nombre-comercial"]')?.value).toBe(
      'Belleza y Estilo',
    );
    expect(elemento.querySelector<HTMLInputElement>('[data-prueba="whatsapp"]')?.value).toBe('0991234567');
    expect(elemento.querySelector('[data-prueba="aviso-incompleto"]')).toBeNull();
  });

  it('con datos inválidos no llama a la API y muestra los errores por campo', async () => {
    const { fixture, elemento } = await abrir();

    elemento.querySelector('form')?.dispatchEvent(new Event('submit'));
    await fixture.whenStable();
    fixture.detectChanges();

    expect(api.guardar).not.toHaveBeenCalled();
    expect(elemento.textContent).toContain('Ingrese el nombre comercial (2 a 80 caracteres).');
    expect(elemento.textContent).toContain('Elija una de las 24 provincias del Ecuador.');
  });

  it('guarda los datos normalizados y avisa con un toast (RNF-12)', async () => {
    const { fixture, elemento } = await abrir();
    const aviso = vi.spyOn(avisos, 'add');
    escribir(elemento, 'nombre-comercial', '  Belleza y Estilo ');
    escribir(elemento, 'ciudad', 'Calceta');
    escribir(elemento, 'whatsapp', '099 123 4567');
    escribir(elemento, 'costo-delivery', '2');
    (fixture.componentInstance as unknown as { formulario: { controls: { provincia: { setValue(v: string): void } } } })
      .formulario.controls.provincia.setValue('Manabí');

    elemento.querySelector('form')?.dispatchEvent(new Event('submit'));
    await fixture.whenStable();

    expect(api.guardar).toHaveBeenCalledWith({
      nombreComercial: 'Belleza y Estilo',
      ciudad: 'Calceta',
      provincia: 'Manabí',
      whatsapp: '+593991234567',
      costoDelivery: '2.00',
    });
    expect(aviso).toHaveBeenCalledWith(expect.objectContaining({ severity: 'success', summary: MENSAJE_PERFIL_GUARDADO }));
  });

  it('un 400 de la API marca el campo con su mensaje', async () => {
    api.obtener.mockResolvedValue(COMPLETO);
    api.guardar.mockRejectedValue(
      new ErrorApi('DATOS_INVALIDOS', 'Los datos enviados no son válidos.', 400, {
        errores: [{ campo: 'ciudad', errores: ['Ingrese la ciudad (2 a 60 caracteres).'] }],
      }),
    );
    const { fixture, elemento } = await abrir();

    elemento.querySelector('form')?.dispatchEvent(new Event('submit'));
    await fixture.whenStable();
    fixture.detectChanges();

    expect(elemento.textContent).toContain('Ingrese la ciudad (2 a 60 caracteres).');
    expect(elemento.querySelector('[data-prueba="error-guardar"]')?.textContent).toContain(
      'Los datos enviados no son válidos.',
    );
  });

  it('si no carga, lo dice y ofrece reintentar', async () => {
    api.obtener.mockRejectedValue(new Error('caída'));
    const { elemento } = await abrir();

    expect(elemento.querySelector('[data-prueba="error-carga"]')).not.toBeNull();
    expect(elemento.textContent).toContain('Reintentar');
  });
});
