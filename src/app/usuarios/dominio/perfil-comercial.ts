/**
 * Perfil comercial del Vendedor (RF-USU-08, T-1.4; contrato cuenta-y-politicas, §3). Son los
 * datos que la app mostrará al Cliente para contactar a la tienda (F9). TypeScript puro:
 * las mismas reglas que valida la API, que siempre vuelve a validar.
 */

export interface PerfilComercial {
  readonly nombreComercial: string | null;
  readonly ciudad: string | null;
  readonly provincia: string | null;
  /** Formato E.164 `+5939XXXXXXXX`. */
  readonly whatsapp: string | null;
  /** D-195: lo que se cobra por el delivery («1.50»). */
  readonly costoDelivery: string;
}

export interface DatosPerfilComercial {
  readonly nombreComercial: string;
  readonly ciudad: string;
  readonly provincia: string;
  readonly whatsapp: string;
  readonly costoDelivery: string;
}

export type CampoPerfilComercial = keyof DatosPerfilComercial;

/** Las 24 provincias del Ecuador, iguales a las de la API. */
export const PROVINCIAS_ECUADOR: readonly string[] = [
  'Azuay',
  'Bolívar',
  'Cañar',
  'Carchi',
  'Chimborazo',
  'Cotopaxi',
  'El Oro',
  'Esmeraldas',
  'Galápagos',
  'Guayas',
  'Imbabura',
  'Loja',
  'Los Ríos',
  'Manabí',
  'Morona Santiago',
  'Napo',
  'Orellana',
  'Pastaza',
  'Pichincha',
  'Santa Elena',
  'Santo Domingo de los Tsáchilas',
  'Sucumbíos',
  'Tungurahua',
  'Zamora Chinchipe',
];

/** Mensajes del contrato (iguales a los de la API). */
export const MENSAJES_PERFIL: Readonly<Record<CampoPerfilComercial, string>> = {
  nombreComercial: 'Ingrese el nombre comercial (2 a 80 caracteres).',
  ciudad: 'Ingrese la ciudad (2 a 60 caracteres).',
  provincia: 'Elija una de las 24 provincias del Ecuador.',
  whatsapp: 'El WhatsApp debe ser un celular de Ecuador válido, por ejemplo 0991234567.',
  costoDelivery: 'Escribe el costo del delivery, por ejemplo 1.50 (de 0 a 99.99).',
};

const CELULAR_NACIONAL = /^09(\d{8})$/;
const CELULAR_E164 = /^\+5939(\d{8})$/;

/** «1,5» → «1.50»; `null` si no va de 0 a 99.99. */
export function normalizarCostoDelivery(texto: string): string | null {
  const limpio = texto.trim().replace(',', '.');
  if (!/^\d{1,2}(\.\d{1,2})?$/.test(limpio)) return null;
  const [enteros = '0', decimales = ''] = limpio.split('.');
  return `${Number(enteros)}.${decimales.padEnd(2, '0')}`;
}

function longitud(texto: string): number {
  return [...texto.trim()].length;
}

/** Celular de Ecuador (`09XXXXXXXX` o `+5939XXXXXXXX`, con espacios o guiones) en E.164, o `null`. */
export function normalizarWhatsapp(texto: string): string | null {
  const limpio = texto.replace(/[\s-]/g, '');
  const partes = CELULAR_NACIONAL.exec(limpio) ?? CELULAR_E164.exec(limpio);
  return partes ? `+5939${partes[1]}` : null;
}

/** `+593991234567` → `0991234567`, para mostrarlo como lo escribe la gente en Ecuador. */
export function whatsappNacional(e164: string | null): string {
  return e164 && CELULAR_E164.test(e164) ? `0${e164.slice(4)}` : (e164 ?? '');
}

/** Errores por campo; vacío si todo es válido. */
export function validarPerfilComercial(
  datos: DatosPerfilComercial,
): Partial<Record<CampoPerfilComercial, string>> {
  const errores: Partial<Record<CampoPerfilComercial, string>> = {};
  const nombre = longitud(datos.nombreComercial);
  if (nombre < 2 || nombre > 80) errores.nombreComercial = MENSAJES_PERFIL.nombreComercial;
  const ciudad = longitud(datos.ciudad);
  if (ciudad < 2 || ciudad > 60) errores.ciudad = MENSAJES_PERFIL.ciudad;
  if (!PROVINCIAS_ECUADOR.includes(datos.provincia)) errores.provincia = MENSAJES_PERFIL.provincia;
  if (normalizarWhatsapp(datos.whatsapp) === null) errores.whatsapp = MENSAJES_PERFIL.whatsapp;
  if (normalizarCostoDelivery(datos.costoDelivery) === null) errores.costoDelivery = MENSAJES_PERFIL.costoDelivery;
  return errores;
}

/** `true` si el Vendedor ya completó su perfil (la app puede mostrar su tienda). */
export function perfilCompleto(perfil: PerfilComercial | null): boolean {
  return (
    perfil !== null &&
    !!perfil.nombreComercial &&
    !!perfil.ciudad &&
    !!perfil.provincia &&
    !!perfil.whatsapp
  );
}
