import { TestBed } from '@angular/core/testing';

import { ApiCatalogos, EstadoReplica } from '../../aplicacion/puertos';
import { ApiCatalogosFalsa, crearApiCatalogosFalsa } from '../../pruebas/dobles-catalogos';
import { EstadoReplicaCatalogos } from './estado-replica';

const estado = (parcial: Partial<EstadoReplica>): EstadoReplica => ({
  activa: true,
  pendientes: 0,
  ultimoEnvio: null,
  problema: null,
  ...parcial,
});

describe('Aviso de los cambios que pasan a producción (D-174)', () => {
  let api: ApiCatalogosFalsa;

  async function crear() {
    TestBed.configureTestingModule({ providers: [{ provide: ApiCatalogos, useValue: api }] });
    const fixture = TestBed.createComponent(EstadoReplicaCatalogos);
    const refrescar = async () => {
      fixture.detectChanges();
      await fixture.whenStable();
      await Promise.resolve();
      fixture.detectChanges();
    };
    await refrescar();
    return { fixture, refrescar, elemento: fixture.nativeElement as HTMLElement };
  }

  beforeEach(() => {
    api = crearApiCatalogosFalsa();
  });

  it('en producción, o con un servidor anterior, no muestra nada', async () => {
    expect((await crear()).elemento.textContent?.trim()).toBe('');
    TestBed.resetTestingModule();
    api.estadoReplica.mockRejectedValue(new Error('404'));
    expect((await crear()).elemento.textContent?.trim()).toBe('');
  });

  it('en Pruebas dice si está al día y, tras guardar, por qué no llegó', async () => {
    api.estadoReplica.mockResolvedValue(estado({}));
    const { fixture, refrescar, elemento } = await crear();
    expect(elemento.querySelector('[data-prueba="replica-al-dia"]')).not.toBeNull();

    api.estadoReplica.mockResolvedValue(estado({ pendientes: 1, problema: 'No hay conexión con producción; se reintenta solo.' }));
    fixture.componentRef.setInput('guardando', true);
    await refrescar();
    fixture.componentRef.setInput('guardando', false);
    await refrescar();
    const aviso = elemento.querySelector('[data-prueba="replica-problema"]');
    expect(aviso?.textContent).toContain('Tus cambios están guardados');
    expect(aviso?.textContent).toContain('se reintenta solo');
    fixture.destroy();
  });
});
