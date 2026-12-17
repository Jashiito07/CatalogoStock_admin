import { ChangeDetectionStrategy, Component, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ConfirmationService, MessageService } from 'primeng/api';
import { CardModule } from 'primeng/card';
import { ConfirmDialogModule } from 'primeng/confirmdialog';
import { MessageModule } from 'primeng/message';
import { ToggleSwitchModule } from 'primeng/toggleswitch';

import { ErrorApi } from '../../../compartido/aplicacion/error-api';
import { ApiFidelidad } from '../../aplicacion/puertos';

export const MENSAJE_ERROR_PROGRAMA = 'No se pudo cambiar el programa. Inténtalo de nuevo.';

/**
 * «Programa de fidelidad» en Mi negocio (D-102): el Vendedor lo enciende o lo apaga. Apagado, sus
 * clientes no ganan fichas ni usan premios, y lo ganado se conserva (D-128). Apagar pide confirmación.
 */
@Component({
  selector: 'app-programa-fidelidad',
  imports: [FormsModule, CardModule, ConfirmDialogModule, MessageModule, ToggleSwitchModule],
  providers: [ConfirmationService],
  templateUrl: './programa-fidelidad.html',
  styles: `
    .cs-programa__titulo {
      margin: 0;
    }

    .cs-programa__interruptor {
      display: inline-flex;
      align-items: center;
      gap: 0.75rem;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ProgramaFidelidad implements OnInit {
  private readonly api = inject(ApiFidelidad);
  private readonly avisos = inject(MessageService);
  private readonly confirmacion = inject(ConfirmationService);

  protected readonly activo = signal<boolean | null>(null);
  protected readonly guardando = signal(false);
  protected readonly error = signal<string | null>(null);

  async ngOnInit(): Promise<void> {
    try {
      this.activo.set(await this.api.programaActivo());
    } catch (error) {
      this.error.set(error instanceof ErrorApi && error.esSinConexion ? error.mensaje : 'No se pudo cargar el programa.');
    }
  }

  protected alCambiar(activo: boolean): void {
    if (activo) {
      void this.guardar(true);
      return;
    }
    // El interruptor muestra «En pausa» mientras se confirma; si se cancela, vuelve a «Encendido».
    this.activo.set(false);
    this.confirmacion.confirm({
      header: '¿Pausar el programa de fidelidad?',
      message:
        'Mientras esté en pausa, tus clientes no ganan fichas ni pueden usar su premio. Lo que ya ganaron se ' +
        'conserva para cuando lo vuelvas a encender.',
      icon: 'pi pi-pause-circle',
      acceptLabel: 'Pausar',
      rejectLabel: 'Cancelar',
      acceptButtonProps: { severity: 'danger' },
      rejectButtonProps: { severity: 'secondary', outlined: true },
      accept: () => void this.guardar(false),
      reject: () => this.activo.set(true),
    });
  }

  private async guardar(activo: boolean): Promise<void> {
    this.guardando.set(true);
    try {
      this.activo.set(await this.api.cambiarPrograma(activo));
      this.avisos.add({
        severity: 'success',
        summary: activo ? 'Programa de fidelidad encendido' : 'Programa de fidelidad en pausa',
        life: 3000,
      });
    } catch {
      this.activo.set(!activo);
      this.avisos.add({ severity: 'error', summary: MENSAJE_ERROR_PROGRAMA, life: 5000 });
    } finally {
      this.guardando.set(false);
    }
  }
}
