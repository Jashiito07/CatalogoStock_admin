/**
 * Reducción de imágenes pesadas antes de subirlas (D-146). Funciones puras: el dibujo en el
 * navegador vive en `infraestructura/reductor-imagen.canvas.ts`.
 */

/** Un intento de reducción: lado mayor en píxeles y calidad de 0 a 1. */
export interface IntentoReduccion {
  readonly lado: number;
  readonly calidad: number;
}

/** Del más fiel al más liviano; se detiene en el primero que entra en el límite. */
export const INTENTOS_REDUCCION: readonly IntentoReduccion[] = [
  { lado: 1600, calidad: 0.85 },
  { lado: 1600, calidad: 0.7 },
  { lado: 1200, calidad: 0.7 },
  { lado: 1000, calidad: 0.6 },
];

/** Tipos que el navegador sabe dibujar y que el servidor acepta. */
export const TIPOS_REDUCIBLES: readonly string[] = ['image/jpeg', 'image/png', 'image/webp'];

/** Medidas que caben en `lado` sin deformar la imagen; nunca la agranda. */
export function medidasReducidas(
  ancho: number,
  alto: number,
  lado: number,
): { ancho: number; alto: number } {
  const mayor = Math.max(ancho, alto);
  if (mayor <= lado || mayor <= 0) {
    return { ancho, alto };
  }
  const escala = lado / mayor;
  return {
    ancho: Math.max(1, Math.round(ancho * escala)),
    alto: Math.max(1, Math.round(alto * escala)),
  };
}

/** Solo se reduce una imagen admitida que pasa del límite. */
export function necesitaReduccion(tipo: string, bytes: number, maxBytes: number): boolean {
  return TIPOS_REDUCIBLES.includes(tipo) && bytes > maxBytes;
}

/** «foto grande.png» + «webp» → «foto grande.webp». */
export function nombreConExtension(nombre: string, extension: string): string {
  const punto = nombre.lastIndexOf('.');
  const base = punto > 0 ? nombre.slice(0, punto) : nombre;
  return `${base}.${extension}`;
}
