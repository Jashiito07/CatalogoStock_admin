import { pedidoPrueba } from '../pruebas/dobles-pedidos';
import { AVISOS, enlaceAviso, mensajeDeAviso } from './avisos-whatsapp';

describe('Avisos por WhatsApp de la vendedora (F9: RF-WAP-04, RN-24, RN-05)', () => {
  const pedido = pedidoPrueba({ numero: 'P-000123', total: '42.00', cliente: { id: 'c1', nombre: 'Ana', telefono: '+593991234567' } });

  it('cada aviso tiene su mensaje ya redactado con el nombre y el número del pedido', () => {
    expect(AVISOS.map((a) => a.tipo)).toEqual(['LISTO', 'DISPONIBLE', 'LLEGO', 'RESERVA_POR_VENCER']);
    for (const aviso of AVISOS) {
      const texto = mensajeDeAviso(aviso.tipo, pedido);
      expect(texto.startsWith('Hola Ana')).toBe(true);
      expect(texto).toContain('P-000123');
    }
    expect(mensajeDeAviso('LISTO', pedido)).toContain('42,00');
    expect(mensajeDeAviso('LLEGO', pedido)).toContain('15 días');
  });

  it('el enlace va al chat del cliente; sin teléfono válido no hay enlace', () => {
    expect(enlaceAviso('+593991234567', 'Hola')).toBe('https://wa.me/593991234567?text=Hola');
    expect(enlaceAviso('+34612345678', 'Hola')).toBe('https://wa.me/34612345678?text=Hola');
    expect(enlaceAviso(undefined, 'Hola')).toBeNull();
    expect(enlaceAviso('0991234567', 'Hola')).toBeNull();
  });
});
