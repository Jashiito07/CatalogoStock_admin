import {
  MENSAJES_PERFIL,
  normalizarWhatsapp,
  perfilCompleto,
  PROVINCIAS_ECUADOR,
  validarPerfilComercial,
  whatsappNacional,
} from './perfil-comercial';

const VALIDO = {
  nombreComercial: 'Belleza y Estilo',
  ciudad: 'Calceta',
  provincia: 'Manabí',
  whatsapp: '099 123 4567',
  costoDelivery: '1,5',
};

describe('RF-USU-08: perfil comercial del Vendedor', () => {
  it('acepta datos válidos y tiene las 24 provincias', () => {
    expect(validarPerfilComercial(VALIDO)).toEqual({});
    expect(PROVINCIAS_ECUADOR).toHaveLength(24);
  });

  it('lista todos los errores con los mensajes del contrato', () => {
    expect(
      validarPerfilComercial({ nombreComercial: 'A', ciudad: ' ', provincia: 'Lima', whatsapp: '052123456', costoDelivery: '100' }),
    ).toEqual({
      nombreComercial: MENSAJES_PERFIL.nombreComercial,
      ciudad: MENSAJES_PERFIL.ciudad,
      provincia: MENSAJES_PERFIL.provincia,
      whatsapp: MENSAJES_PERFIL.whatsapp,
      costoDelivery: MENSAJES_PERFIL.costoDelivery,
    });
  });

  it('normaliza el WhatsApp a E.164 y lo muestra en formato nacional', () => {
    expect(normalizarWhatsapp('099-123 4567')).toBe('+593991234567');
    expect(normalizarWhatsapp('+593991234567')).toBe('+593991234567');
    expect(normalizarWhatsapp('052123456')).toBeNull();
    expect(whatsappNacional('+593991234567')).toBe('0991234567');
    expect(whatsappNacional(null)).toBe('');
  });

  it('perfilCompleto exige los cuatro campos', () => {
    expect(perfilCompleto({ nombreComercial: 'A', ciudad: 'B', provincia: 'Loja', whatsapp: '+593991234567', costoDelivery: '1.50' })).toBe(true);
    expect(perfilCompleto({ nombreComercial: null, ciudad: null, provincia: null, whatsapp: null, costoDelivery: '1.50' })).toBe(false);
    expect(perfilCompleto(null)).toBe(false);
  });
});
