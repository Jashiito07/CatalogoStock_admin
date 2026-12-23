import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  model,
  output,
  signal,
  untracked,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { DatePickerModule } from 'primeng/datepicker';
import { DialogModule } from 'primeng/dialog';
import { InputNumberModule } from 'primeng/inputnumber';
import { MessageModule } from 'primeng/message';
import { SelectModule } from 'primeng/select';
import { TextareaModule } from 'primeng/textarea';
import { ToggleSwitchModule } from 'primeng/toggleswitch';

import { cantidadTrasCambio, mensajeDeErrorDeInventario } from '../../aplicacion/mensajes-inventario';
import { ApiInventario } from '../../aplicacion/puertos';
import {
  aTextoFecha,
  ayudaMotivo,
  CANTIDAD_MAXIMA,
  construirAjuste,
  desdeTextoFecha,
  Existencia,
  hoyEnEcuador,
  maximoReposicion,
  MotivoAjuste,
  NOTA_MAXIMA,
  OPCIONES_MOTIVO,
  validarCantidad,
  validarFechaReposicion,
  validarNota,
} from '../../dominio/inventario';

/** `stock`: registrar o ajustar la cantidad. `reposicion`: marcar el pedido al proveedor. */
export type ModoAjuste = 'stock' | 'reposicion';

/**
 * Diálogo para ajustar el stock (RF-INV-01, RF-INV-02, D-76) o programar la reposición
 * (RF-INV-04). Valida como el servidor y muestra los errores junto a cada campo (RNF-03).
 * Al guardar emite la existencia que devolvió el servidor.
 */
@Component({
  selector: 'app-dialogo-ajuste',
  imports: [
    FormsModule,
    DialogModule,
    ButtonModule,
    InputNumberModule,
    SelectModule,
    TextareaModule,
    ToggleSwitchModule,
    DatePickerModule,
    MessageModule,
  ],
  templateUrl: './dialogo-ajuste.html',
  styleUrl: './dialogo-ajuste.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DialogoAjuste {
  private readonly api = inject(ApiInventario);

  readonly visible = model(false);
  readonly existencia = input<Existencia | null>(null);
  readonly modo = input<ModoAjuste>('stock');
  readonly guardado = output<Existencia>();

  protected readonly opcionesMotivo = [...OPCIONES_MOTIVO];
  protected readonly cantidadMaxima = CANTIDAD_MAXIMA;
  protected readonly notaMaxima = NOTA_MAXIMA;
  protected readonly fechaMinima = signal(hoyEnEcuador());
  protected readonly fechaMaxima = signal(maximoReposicion());

  protected readonly cantidad = signal<number | null>(null);
  /** PAN-01: el stock con el que se está ajustando; el servidor rechaza el ajuste si ya es otro. */
  protected readonly cantidadVista = signal<number | null>(null);
  protected readonly motivo = signal<MotivoAjuste>('REPOSICION');
  protected readonly nota = signal('');
  protected readonly pendiente = signal(false);
  protected readonly fecha = signal<Date | null>(null);

  protected readonly tocado = signal(false);
  protected readonly guardando = signal(false);
  protected readonly errorGeneral = signal<string | null>(null);

  protected readonly ayudaDelMotivo = computed(() => ayudaMotivo(this.motivo()));

  protected readonly esPrimerRegistro = computed(() => this.existencia()?.cantidad === null);
  protected readonly titulo = computed(() => {
    if (this.modo() === 'reposicion') {
      return 'Reposición';
    }
    return this.esPrimerRegistro() ? 'Registrar stock' : 'Ajustar stock';
  });

  protected readonly errorCantidad = computed(() =>
    this.tocado() ? validarCantidad(this.cantidad()) : null,
  );
  protected readonly errorNota = computed(() =>
    this.tocado() ? validarNota(this.nota(), this.motivo()) : null,
  );
  protected readonly errorFecha = computed(() =>
    this.pendiente() ? validarFechaReposicion(this.fecha()) : null,
  );

  /** Con «Reposición» y cantidad mayor que 0 se quitará la marca de pendiente (RN-10). */
  protected readonly avisoQuitaPendiente = computed(() => {
    const actual = this.existencia();
    const cantidad = this.cantidad();
    return (
      actual?.pendienteReposicion === true &&
      this.motivo() === 'REPOSICION' &&
      cantidad !== null &&
      cantidad > 0
    );
  });

  constructor() {
    // Al abrir, el formulario se llena con los datos actuales.
    effect(() => {
      if (!this.visible()) {
        return;
      }
      const existencia = untracked(() => this.existencia());
      untracked(() => this.reiniciar(existencia));
    });
  }

  private reiniciar(existencia: Existencia | null): void {
    this.cantidad.set(existencia?.cantidad ?? null);
    this.cantidadVista.set(existencia?.cantidad ?? null);
    this.motivo.set(existencia?.cantidad === null ? 'CORRECCION_CONTEO' : 'REPOSICION');
    this.nota.set('');
    this.pendiente.set(existencia?.pendienteReposicion ?? false);
    this.fecha.set(desdeTextoFecha(existencia?.fechaReposicion ?? null));
    this.fechaMinima.set(hoyEnEcuador());
    this.fechaMaxima.set(maximoReposicion());
    this.tocado.set(false);
    this.errorGeneral.set(null);
  }

  protected cambiarPendiente(valor: boolean): void {
    this.pendiente.set(valor);
    if (!valor) {
      this.fecha.set(null);
    }
  }

  async guardar(): Promise<void> {
    const existencia = this.existencia();
    if (existencia === null || this.guardando()) {
      return;
    }
    this.tocado.set(true);
    this.errorGeneral.set(null);
    if (this.modo() === 'stock') {
      const cantidad = this.cantidad();
      if (cantidad === null || validarCantidad(cantidad) !== null || this.errorNota() !== null) {
        return;
      }
      await this.enviar(() =>
        this.api.ajustar(existencia.producto.id, construirAjuste(cantidad, this.cantidadVista(), this.motivo(), this.nota())),
      );
      return;
    }
    if (this.errorFecha() !== null) {
      return;
    }
    const fecha = this.fecha();
    await this.enviar(() =>
      this.api.programarReposicion(existencia.producto.id, {
        pendiente: this.pendiente(),
        fecha: this.pendiente() && fecha !== null ? aTextoFecha(fecha) : null,
      }),
    );
  }

  private async enviar(solicitud: () => Promise<Existencia>): Promise<void> {
    this.guardando.set(true);
    try {
      const resultado = await solicitud();
      this.guardado.emit(resultado);
      this.visible.set(false);
    } catch (error) {
      const actual = cantidadTrasCambio(error);
      if (actual === undefined) {
        this.errorGeneral.set(mensajeDeErrorDeInventario(error));
        return;
      }
      const antes = this.cantidadVista() ?? 'sin registrar';
      this.cantidadVista.set(actual);
      this.errorGeneral.set(
        `El stock cambió mientras lo ajustabas: ahora es ${actual ?? 'sin registrar'} (antes ${antes}). ` +
          'Puede ser un pedido nuevo. Corrige la cantidad y guarda otra vez.',
      );
    } finally {
      this.guardando.set(false);
    }
  }

  protected cancelar(): void {
    this.visible.set(false);
  }
}
