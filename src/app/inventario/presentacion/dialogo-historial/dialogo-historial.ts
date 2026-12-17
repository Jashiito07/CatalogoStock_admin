import {
  ChangeDetectionStrategy,
  Component,
  effect,
  inject,
  input,
  model,
  signal,
  untracked,
} from '@angular/core';
import { DialogModule } from 'primeng/dialog';
import { MessageModule } from 'primeng/message';
import { TableLazyLoadEvent, TableModule } from 'primeng/table';

import { fechaHoraEcuador } from '../../../compartido/dominio/fecha-ecuador';
import { mensajeDeErrorDeInventario } from '../../aplicacion/mensajes-inventario';
import { ApiInventario } from '../../aplicacion/puertos';
import {
  etiquetaMotivo,
  Existencia,
  Movimiento,
  paginaDesdeIndice,
  TAMANIO_PAGINA_MOVIMIENTOS,
} from '../../dominio/inventario';

/**
 * Historial de movimientos de un producto (RF-INV-05, CA-08): cantidad anterior, cantidad
 * nueva, motivo, nota, quién ajustó y cuándo (hora de Ecuador), del más reciente al más antiguo.
 */
@Component({
  selector: 'app-dialogo-historial',
  imports: [DialogModule, TableModule, MessageModule],
  templateUrl: './dialogo-historial.html',
  styleUrl: './dialogo-historial.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DialogoHistorial {
  private readonly api = inject(ApiInventario);

  readonly visible = model(false);
  readonly existencia = input<Existencia | null>(null);

  protected readonly etiquetaMotivo = etiquetaMotivo;
  protected readonly fechaHora = fechaHoraEcuador;
  protected readonly tamanio = TAMANIO_PAGINA_MOVIMIENTOS;

  protected readonly movimientos = signal<readonly Movimiento[]>([]);
  protected readonly total = signal(0);
  protected readonly primero = signal(0);
  protected readonly cargando = signal(false);
  protected readonly error = signal<string | null>(null);

  private consultaActual = 0;

  constructor() {
    effect(() => {
      if (!this.visible()) {
        return;
      }
      untracked(() => {
        this.movimientos.set([]);
        this.total.set(0);
        this.primero.set(0);
        void this.cargar();
      });
    });
  }

  protected alCargarPagina(evento: TableLazyLoadEvent): void {
    const primero = evento.first ?? 0;
    if (primero === this.primero()) {
      return;
    }
    this.primero.set(primero);
    void this.cargar();
  }

  async cargar(): Promise<void> {
    const existencia = this.existencia();
    if (existencia === null) {
      return;
    }
    const numero = ++this.consultaActual;
    this.cargando.set(true);
    this.error.set(null);
    try {
      const pagina = await this.api.movimientos(
        existencia.producto.id,
        paginaDesdeIndice(this.primero(), this.tamanio),
        this.tamanio,
      );
      if (numero === this.consultaActual) {
        this.movimientos.set(pagina.elementos);
        this.total.set(pagina.total);
      }
    } catch (error) {
      if (numero === this.consultaActual) {
        this.error.set(mensajeDeErrorDeInventario(error));
      }
    } finally {
      if (numero === this.consultaActual) {
        this.cargando.set(false);
      }
    }
  }
}
