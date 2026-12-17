import { DOCUMENT } from '@angular/common';
import { inject, Injectable } from '@angular/core';

import { PestanaBloqueada, VisorPdf } from '../aplicacion/puertos';
import { TIPO_PDF } from '../dominio/catalogo';

/**
 * Tiempo que la URL del PDF sigue disponible antes de liberarla: la pestaña nueva debe alcanzar a
 * cargarla. Después se libera la memoria del `Blob`.
 */
export const ESPERA_LIBERAR_URL_MS = 60_000;

/**
 * Abre el PDF en una pestaña nueva del navegador. La pestaña se abre en blanco dentro del clic
 * (si se abriera después de la descarga, el navegador la tomaría por una ventana emergente) y,
 * cuando llega el archivo, se carga con `URL.createObjectURL`. La URL se libera después.
 */
@Injectable()
export class VisorPdfNavegador extends VisorPdf {
  private readonly documento = inject(DOCUMENT);

  async abrir(descargar: () => Promise<Blob>): Promise<void> {
    const ventana = this.documento.defaultView;
    if (ventana === null) {
      throw new PestanaBloqueada();
    }
    const pestana = ventana.open('', '_blank');
    let datos: Blob;
    try {
      datos = await descargar();
    } catch (error) {
      pestana?.close();
      throw error;
    }
    const pdf = datos.type === TIPO_PDF ? datos : new Blob([datos], { type: TIPO_PDF });
    const url = ventana.URL.createObjectURL(pdf);
    ventana.setTimeout(() => ventana.URL.revokeObjectURL(url), ESPERA_LIBERAR_URL_MS);
    if (pestana === null) {
      // Bloqueada al inicio: se intenta una vez más con la URL lista. Sin `noopener`, porque con
      // él `open` siempre devuelve `null` y no se sabría si el navegador la bloqueó.
      const nueva = ventana.open(url, '_blank');
      if (nueva === null) {
        ventana.URL.revokeObjectURL(url);
        throw new PestanaBloqueada();
      }
      nueva.opener = null;
      return;
    }
    // La pestaña no necesita acceso a la del panel.
    pestana.opener = null;
    pestana.location.href = url;
  }
}
