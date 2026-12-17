import { medidasReducidas, necesitaReduccion, nombreConExtension } from './reducir-imagen';

describe('reducir imagen (D-146)', () => {
  it('reduce al lado mayor sin deformar y nunca agranda', () => {
    expect(medidasReducidas(4000, 3000, 1600)).toEqual({ ancho: 1600, alto: 1200 });
    expect(medidasReducidas(3000, 6000, 1600)).toEqual({ ancho: 800, alto: 1600 });
    expect(medidasReducidas(800, 600, 1600)).toEqual({ ancho: 800, alto: 600 });
  });

  it('solo reduce imágenes admitidas que pasan del límite', () => {
    const limite = 2 * 1024 * 1024;
    expect(necesitaReduccion('image/jpeg', limite + 1, limite)).toBe(true);
    expect(necesitaReduccion('image/jpeg', limite, limite)).toBe(false);
    expect(necesitaReduccion('application/pdf', limite * 3, limite)).toBe(false);
  });

  it('cambia la extensión del nombre', () => {
    expect(nombreConExtension('foto grande.png', 'webp')).toBe('foto grande.webp');
    expect(nombreConExtension('sin-extension', 'jpg')).toBe('sin-extension.jpg');
  });
});
