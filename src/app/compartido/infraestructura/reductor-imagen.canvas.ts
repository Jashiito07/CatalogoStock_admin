import { ReductorImagen } from '../aplicacion/reductor-imagen.puerto';
import {
  INTENTOS_REDUCCION,
  medidasReducidas,
  necesitaReduccion,
  nombreConExtension,
} from '../dominio/reducir-imagen';

/**
 * Adaptador con `createImageBitmap` y `<canvas>` (D-146). Todo ocurre en el navegador: la foto
 * no sale del equipo hasta que se sube. Safari puede no crear WebP: entonces usa JPEG, que el
 * servidor también acepta y convierte a WebP (D-82).
 */
export class ReductorImagenCanvas implements ReductorImagen {
  async reducir(archivo: File, maxBytes: number): Promise<File> {
    if (!necesitaReduccion(archivo.type, archivo.size, maxBytes)) {
      return archivo;
    }
    let imagen: ImageBitmap;
    try {
      imagen = await createImageBitmap(archivo);
    } catch {
      return archivo;
    }
    try {
      for (const intento of INTENTOS_REDUCCION) {
        const reducido = await this.dibujar(imagen, intento.lado, intento.calidad);
        if (reducido !== null && reducido.size <= maxBytes) {
          const extension = reducido.type === 'image/webp' ? 'webp' : 'jpg';
          return new File([reducido], nombreConExtension(archivo.name, extension), {
            type: reducido.type,
            lastModified: archivo.lastModified,
          });
        }
      }
      return archivo;
    } finally {
      imagen.close();
    }
  }

  private async dibujar(imagen: ImageBitmap, lado: number, calidad: number): Promise<Blob | null> {
    const medidas = medidasReducidas(imagen.width, imagen.height, lado);
    const lienzo = document.createElement('canvas');
    lienzo.width = medidas.ancho;
    lienzo.height = medidas.alto;
    const contexto = lienzo.getContext('2d');
    if (contexto === null) {
      return null;
    }
    contexto.drawImage(imagen, 0, 0, medidas.ancho, medidas.alto);
    const webp = await this.aBlob(lienzo, 'image/webp', calidad);
    if (webp?.type === 'image/webp') {
      return webp;
    }
    return this.aBlob(lienzo, 'image/jpeg', calidad);
  }

  private aBlob(lienzo: HTMLCanvasElement, tipo: string, calidad: number): Promise<Blob | null> {
    return new Promise((resolver) => lienzo.toBlob(resolver, tipo, calidad));
  }
}
