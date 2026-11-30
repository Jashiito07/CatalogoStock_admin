import { TestBed } from '@angular/core/testing';

import { Borrador } from '../../dominio/importacion';
import { borradorPrueba } from '../../pruebas/dobles-importacion';
import { TarjetaBorrador } from './tarjeta-borrador';

const URL_FOTO = 'http://api.prueba/api/v1/importaciones/fotos/a.jpg';

describe('TarjetaBorrador: foto propuesta en el celular (D-61, D-64)', () => {
  function crear(borrador: Borrador, urlFoto: string | null) {
    const fixture = TestBed.createComponent(TarjetaBorrador);
    fixture.componentRef.setInput('borrador', borrador);
    fixture.componentRef.setInput('urlFoto', urlFoto);
    fixture.detectChanges();
    return fixture;
  }

  it('muestra la foto, el aviso de la ficha y «Quitar foto», que emite el borrador', () => {
    const borrador = borradorPrueba('b1', {
      nombre: 'Labial tono 2',
      foto: { url: '/api/v1/importaciones/fotos/a.jpg', heredada: true },
    });
    const fixture = crear(borrador, URL_FOTO);
    const elemento = fixture.nativeElement as HTMLElement;
    const emitidos: Borrador[] = [];
    fixture.componentInstance.quitarFoto.subscribe((b) => emitidos.push(b));

    expect(elemento.querySelector('[data-prueba="miniatura-foto"]')?.getAttribute('src')).toBe(URL_FOTO);
    expect(elemento.querySelector('[data-prueba="foto-heredada"]')?.textContent).toContain(
      'revisa que sea la de este tono',
    );
    elemento.querySelector<HTMLButtonElement>('[data-prueba="quitar-foto"] button')?.click();
    expect(emitidos).toEqual([borrador]);
  });

  it('sin foto no muestra imagen ni «Quitar foto»', () => {
    const fixture = crear(borradorPrueba('b1', { foto: null }), null);
    const elemento = fixture.nativeElement as HTMLElement;
    expect(elemento.querySelector('[data-prueba="miniatura-foto"]')).toBeNull();
    expect(elemento.querySelector('[data-prueba="quitar-foto"]')).toBeNull();
  });
});
