import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Confirmation, ConfirmationService, MessageService } from 'primeng/api';

import { ApiFidelidad } from '../../aplicacion/puertos';
import { ApiFidelidadFalsa, crearApiFidelidadFalsa } from '../../pruebas/dobles-fidelidad';
import { ProgramaFidelidad } from './programa-fidelidad';

describe('Programa de fidelidad en Mi negocio (FID, D-102, D-128)', () => {
  let api: ApiFidelidadFalsa;
  let avisos: { add: ReturnType<typeof vi.fn> };
  let fixture: ComponentFixture<ProgramaFidelidad>;
  let confirmada: Confirmation | undefined;

  async function crear(): Promise<HTMLElement> {
    avisos = { add: vi.fn() };
    await TestBed.configureTestingModule({
      imports: [ProgramaFidelidad],
      providers: [
        { provide: ApiFidelidad, useValue: api },
        { provide: MessageService, useValue: avisos },
      ],
    }).compileComponents();
    fixture = TestBed.createComponent(ProgramaFidelidad);
    const confirmacion = fixture.debugElement.injector.get(ConfirmationService);
    vi.spyOn(confirmacion, 'confirm').mockImplementation((c: Confirmation) => {
      confirmada = c;
      return confirmacion;
    });
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  const estado = (elemento: HTMLElement) =>
    elemento.querySelector('[data-prueba="estado-programa"]')?.textContent?.trim();
  const cambiar = async (valor: boolean) => {
    (fixture.componentInstance as unknown as { alCambiar(v: boolean): void }).alCambiar(valor);
    await fixture.whenStable();
    fixture.detectChanges();
  };

  beforeEach(() => {
    api = crearApiFidelidadFalsa(true);
    confirmada = undefined;
  });

  it('muestra si está encendido y explica las reglas', async () => {
    const elemento = await crear();
    expect(estado(elemento)).toBe('Encendido');
    expect(elemento.textContent).toContain('35 %');
    expect(elemento.textContent).toContain('50 %');
  });

  it('pausarlo pide confirmación; al aceptar se guarda y avisa', async () => {
    const elemento = await crear();
    await cambiar(false);
    expect(api.cambiarPrograma).not.toHaveBeenCalled();
    expect(confirmada?.header).toBe('¿Pausar el programa de fidelidad?');
    expect(confirmada?.message).toContain('se conserva');
    // Mientras se confirma se ve «En pausa»; cancelar lo devuelve a «Encendido» sin guardar.
    expect(estado(elemento)).toBe('En pausa');
    confirmada?.reject?.();
    fixture.detectChanges();
    expect(estado(elemento)).toBe('Encendido');
    expect(api.cambiarPrograma).not.toHaveBeenCalled();

    await cambiar(false);

    confirmada?.accept?.();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(api.cambiarPrograma).toHaveBeenCalledWith(false);
    expect(estado(elemento)).toBe('En pausa');
    expect(avisos.add).toHaveBeenCalledWith(expect.objectContaining({ summary: 'Programa de fidelidad en pausa' }));
  });

  it('encenderlo no pide confirmación; si falla, vuelve atrás y avisa', async () => {
    api = crearApiFidelidadFalsa(false);
    const elemento = await crear();
    expect(estado(elemento)).toBe('En pausa');

    api.cambiarPrograma.mockRejectedValueOnce(new Error('500'));
    await cambiar(true);
    expect(confirmada).toBeUndefined();
    expect(estado(elemento)).toBe('En pausa');
    expect(avisos.add).toHaveBeenCalledWith(expect.objectContaining({ severity: 'error' }));

    await cambiar(true);
    expect(estado(elemento)).toBe('Encendido');
  });

  it('si no se puede cargar, lo dice', async () => {
    api.programaActivo.mockRejectedValue(new Error('500'));
    const elemento = await crear();
    expect(elemento.textContent).toContain('No se pudo cargar el programa.');
    expect(elemento.querySelector('[data-prueba="interruptor"]')).toBeNull();
  });
});
