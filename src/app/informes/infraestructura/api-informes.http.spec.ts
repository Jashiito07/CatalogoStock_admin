import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { URL_API } from '../../compartido/infraestructura/http/url-api';
import { ApiInformes, DescargadorArchivos } from '../aplicacion/puertos';
import { informePrueba } from '../pruebas/dobles-informes';
import { proveerInformes } from './api-informes.http';

describe('Adaptadores de informes (contrato informes.md)', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), { provide: URL_API, useValue: '/api' }, proveerInformes()],
    });
  });

  it('GET /informes/ventas, con el mes solo si se eligió', async () => {
    const api = TestBed.inject(ApiInformes);
    const http = TestBed.inject(HttpTestingController);
    const actual = api.ventas();
    http.expectOne('/api/informes/ventas').flush(informePrueba());
    expect((await actual).mes).toBe('2026-12');
    const otro = api.ventas('2026-11');
    http.expectOne('/api/informes/ventas?mes=2026-11').flush(informePrueba({ mes: '2026-11' }));
    expect((await otro).mes).toBe('2026-11');
    http.verify();
  });

  it('descarga el archivo con su nombre y no deja el enlace en la página', () => {
    const original = { crear: URL.createObjectURL, clic: HTMLAnchorElement.prototype.click };
    let nombre = '';
    let tipo = '';
    URL.createObjectURL = (archivo) => {
      tipo = (archivo as Blob).type;
      return 'blob:prueba';
    };
    HTMLAnchorElement.prototype.click = function (this: HTMLAnchorElement) {
      nombre = this.download;
    };
    vi.useFakeTimers();
    try {
      TestBed.inject(DescargadorArchivos).descargar('Ventas-2026-12.xlsx', new Uint8Array([1]));
      expect(nombre).toBe('Ventas-2026-12.xlsx');
      // iPhone: con un tipo que Safari sabe mostrar, abriría su visor en lugar de descargar.
      expect(tipo).toBe('application/octet-stream');
      expect(document.querySelector('a[download]')).toBeNull();
    } finally {
      vi.clearAllTimers();
      vi.useRealTimers();
      URL.createObjectURL = original.crear;
      HTMLAnchorElement.prototype.click = original.clic;
    }
  });
});
