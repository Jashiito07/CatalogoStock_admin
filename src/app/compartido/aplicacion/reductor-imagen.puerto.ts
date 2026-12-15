import { InjectionToken } from '@angular/core';

/**
 * Reduce una imagen que pesa más de `maxBytes` (D-146): la achica y la guarda en WebP (o JPEG si
 * el navegador no sabe crear WebP). Si no hace falta o no se puede, devuelve el mismo archivo y
 * la validación de siempre muestra el aviso.
 */
export interface ReductorImagen {
  reducir(archivo: File, maxBytes: number): Promise<File>;
}

/** Por defecto no cambia nada; `app.config.ts` entrega el adaptador con canvas. */
export const REDUCTOR_IMAGEN = new InjectionToken<ReductorImagen>('REDUCTOR_IMAGEN', {
  providedIn: 'root',
  factory: () => ({ reducir: (archivo: File) => Promise.resolve(archivo) }),
});
