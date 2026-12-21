import { ChangeDetectionStrategy, Component, DestroyRef, effect, inject, input, signal } from '@angular/core';
import { MessageModule } from 'primeng/message';

import { ApiCatalogos, EstadoReplica } from '../../aplicacion/puertos';

/** Cada cuánto se vuelve a preguntar mientras falte algo por enviar. */
export const ESPERA_CONSULTA_MS = 4000;

/**
 * D-174: en el panel de Pruebas, dice si los ajustes de la revista ya están en producción. En el panel
 * de producción no muestra nada.
 */
@Component({
  selector: 'app-estado-replica',
  imports: [MessageModule],
  template: `
    @if (estado(); as e) {
      @if (e.pendientes === 0) {
        <p-message severity="success" icon="pi pi-check-circle" size="small" data-prueba="replica-al-dia">
          Producción está al día con tus cambios.
        </p-message>
      } @else if (e.problema) {
        <p-message severity="warn" icon="pi pi-exclamation-triangle" size="small" data-prueba="replica-problema">
          Tus cambios están guardados, pero aún no llegan a producción. {{ e.problema }}
        </p-message>
      } @else {
        <p-message severity="info" icon="pi pi-spin pi-spinner" size="small" data-prueba="replica-enviando">
          Enviando tus cambios a producción…
        </p-message>
      }
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class EstadoReplicaCatalogos {
  private readonly api = inject(ApiCatalogos);
  /** Cambia al empezar y al terminar un guardado: entonces se pregunta de nuevo. */
  readonly guardando = input(false);

  /** `null`: este servidor no envía cambios (producción) o no se pudo saber. */
  protected readonly estado = signal<EstadoReplica | null>(null);
  private temporizador: ReturnType<typeof setTimeout> | undefined;
  private destruido = false;

  constructor() {
    effect(() => {
      if (!this.guardando()) void this.consultar();
    });
    inject(DestroyRef).onDestroy(() => {
      this.destruido = true;
      clearTimeout(this.temporizador);
    });
  }

  private async consultar(): Promise<void> {
    clearTimeout(this.temporizador);
    let estado: EstadoReplica | null = null;
    try {
      const recibido = await this.api.estadoReplica();
      estado = recibido.activa ? recibido : null;
    } catch {
      // Un servidor anterior no tiene esta ruta: el panel sigue igual que antes.
    }
    if (this.destruido) return;
    this.estado.set(estado);
    if (estado !== null && estado.pendientes > 0) {
      clearTimeout(this.temporizador);
      this.temporizador = setTimeout(() => void this.consultar(), ESPERA_CONSULTA_MS);
    }
  }
}
