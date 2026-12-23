import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  effect,
  inject,
  input,
  output,
  signal,
  untracked,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MessageService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { CheckboxModule } from 'primeng/checkbox';
import { MessageModule } from 'primeng/message';
import { TagModule } from 'primeng/tag';
import { TextareaModule } from 'primeng/textarea';

import { Pedido, tienePagos } from '../../../pedidos/dominio/pedido';
import { mensajeDeErrorDePagos } from '../../aplicacion/mensajes-pagos';
import { ApiPagos, PedidoConPago } from '../../aplicacion/puertos';
import {
  descripcionPago,
  esPdf,
  etiquetaPago,
  formatearMonto,
  LARGO_MAXIMO_MOTIVO,
  LARGO_MINIMO_MOTIVO,
  montoACobrar,
  montosPago,
  motivoValido,
  Pago,
  ResultadoDevolucion,
  severidadPago,
} from '../../dominio/pago';

type Accion = 'ninguna' | 'rechazar' | 'cobrar';

/** D-191: lo que verá el Cliente si el Vendedor no acepta el efectivo; se puede cambiar. */
const MOTIVO_PEDIR_TRANSFERENCIA = 'Prefiero que pagues por transferencia.';

/** El comprobante abierto: la URL local del archivo (nunca una URL pública, RNF-04). */
interface Comprobante {
  readonly idPago: string;
  readonly url: string;
  readonly pdf: boolean;
}

/**
 * Pagos del pedido para el Vendedor (F7; RF-PAG-06, RN-02, CA-26). Muestra cada transferencia
 * con su comprobante y, si está por revisar, permite confirmarla (solo después de declarar que
 * verificó el dinero en su cuenta) o rechazarla con un motivo. El comprobante **nunca** confirma el
 * pago por sí solo (RN-01). El efectivo (D-191) se acepta antes y se cobra al entregar.
 */
@Component({
  selector: 'app-pagos-pedido',
  imports: [FormsModule, ButtonModule, CheckboxModule, MessageModule, TagModule, TextareaModule],
  templateUrl: './pagos-pedido.html',
  styleUrl: './pagos-pedido.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PagosPedido {
  private readonly api = inject(ApiPagos);
  private readonly avisos = inject(MessageService);

  readonly pedido = input.required<Pedido>();
  /** El pedido cambió de estado (Pago confirmado o Pago rechazado). */
  readonly cambiado = output<Pedido>();

  protected readonly monto = formatearMonto;
  protected readonly montos = montosPago;
  protected readonly aCobrar = montoACobrar;
  protected readonly descripcion = descripcionPago;
  protected readonly etiqueta = etiquetaPago;
  protected readonly severidad = severidadPago;
  protected readonly largoMaximo = LARGO_MAXIMO_MOTIVO;
  protected readonly largoMinimo = LARGO_MINIMO_MOTIVO;

  protected readonly pagos = signal<readonly Pago[]>([]);
  protected readonly cargando = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly errorAccion = signal<string | null>(null);
  protected readonly enviando = signal(false);
  protected readonly accion = signal<Accion>('ninguna');
  protected readonly verificado = signal(false);
  protected readonly motivo = signal('');
  protected readonly intentoMotivo = signal(false);
  protected readonly comprobante = signal<Comprobante | null>(null);
  protected readonly abriendo = signal<string | null>(null);

  /** Solo el pago más nuevo puede estar por revisar (el pedido está en Pago en revisión). */
  protected readonly porRevisar = computed<Pago | null>(() => {
    const ultimo = this.pagos().at(0) ?? null;
    return ultimo?.estado === 'EN_REVISION' && this.pedido().estado === 'PAGO_EN_REVISION' ? ultimo : null;
  });
  /** D-191: el efectivo aceptado que falta recibir; en un pedido cancelado ya no se cobra. */
  protected readonly porCobrar = computed<Pago | null>(() =>
    this.pedido().estado === 'CANCELADO' ? null : (this.pagos().find((p) => p.porCobrar) ?? null),
  );
  /** Para el diálogo del pedido: el Cliente eligió efectivo y el Vendedor aún no tiene ese dinero. */
  readonly efectivoSinCobrar = computed(
    () => this.porCobrar() !== null || this.porRevisar()?.metodo === 'EFECTIVO',
  );
  /** Para avisar al cancelar: en un pago mixto sí hay una transferencia que devolver (D-196). */
  readonly soloEfectivoSinCobrar = computed(
    () => this.efectivoSinCobrar() && (this.porCobrar() ?? this.porRevisar())?.metodo === 'EFECTIVO',
  );
  /** D-196: el servidor registra el efectivo desde que el pedido está Confirmado. */
  protected readonly sePuedeCobrar = computed(() => this.pedido().estado !== 'PAGO_CONFIRMADO');
  protected readonly esEfectivo = computed(() => this.porRevisar()?.metodo === 'EFECTIVO');
  /** D-189: el pedido se canceló y falta decir qué pasó con el dinero. */
  protected readonly porDevolver = computed<Pago | null>(
    () => this.pagos().find((p) => p.devolucion === 'PENDIENTE') ?? null,
  );
  /** El resultado que el Vendedor eligió y todavía no acepta. */
  protected readonly resultado = signal<ResultadoDevolucion | null>(null);
  protected readonly errorMotivo = computed(() =>
    this.intentoMotivo() && !motivoValido(this.motivo())
      ? `Escribe el motivo (${LARGO_MINIMO_MOTIVO} a ${LARGO_MAXIMO_MOTIVO} caracteres).`
      : null,
  );

  constructor() {
    effect(() => {
      const pedido = this.pedido();
      untracked(() => {
        this.reiniciar();
        if (tienePagos(pedido)) void this.cargar(pedido.id);
        else this.pagos.set([]);
      });
    });
    inject(DestroyRef).onDestroy(() => this.cerrarComprobante());
  }

  async cargar(idPedido = this.pedido().id): Promise<void> {
    this.cargando.set(true);
    this.error.set(null);
    try {
      this.pagos.set(await this.api.pagosDelPedido(idPedido));
    } catch (error) {
      this.error.set(mensajeDeErrorDePagos(error));
    } finally {
      this.cargando.set(false);
    }
  }

  /** RNF-04: el archivo se pide con la sesión del Vendedor y se muestra desde la memoria. */
  protected async verComprobante(pago: Pago): Promise<void> {
    if (this.comprobante()?.idPago === pago.id) {
      this.cerrarComprobante();
      return;
    }
    this.abriendo.set(pago.id);
    this.errorAccion.set(null);
    try {
      const archivo = await this.api.comprobante(pago.id);
      this.cerrarComprobante();
      this.comprobante.set({ idPago: pago.id, url: URL.createObjectURL(archivo), pdf: esPdf(pago) });
    } catch (error) {
      this.errorAccion.set(mensajeDeErrorDePagos(error));
    } finally {
      this.abriendo.set(null);
    }
  }

  protected cerrarComprobante(): void {
    const actual = this.comprobante();
    if (actual !== null) URL.revokeObjectURL(actual.url);
    this.comprobante.set(null);
  }

  protected abrirRechazo(): void {
    this.accion.set('rechazar');
    this.motivo.set(this.esEfectivo() ? MOTIVO_PEDIR_TRANSFERENCIA : '');
    this.intentoMotivo.set(false);
    this.errorAccion.set(null);
  }

  protected volver(): void {
    this.accion.set('ninguna');
    this.errorAccion.set(null);
  }

  /** RN-02 / CA-26: solo tras declarar que verificó el ingreso en su cuenta. */
  protected async confirmar(): Promise<void> {
    const pago = this.porRevisar();
    if (pago === null || !this.verificado()) return;
    await this.ejecutar(
      () => this.api.confirmar(pago.id),
      'Pago confirmado',
      pago.montoEfectivo
        ? `El pedido pasó a «Pago confirmado». Falta cobrar ${formatearMonto(pago.montoEfectivo)} en efectivo.`
        : 'El pedido pasó a «Pago confirmado».',
    );
  }

  /** D-191: acepta cobrar al entregar; el pedido queda Confirmado. */
  protected async aceptarEfectivo(): Promise<void> {
    const pago = this.porRevisar();
    if (pago === null) return;
    await this.ejecutar(
      () => this.api.aceptarEfectivo(pago.id),
      'Efectivo aceptado',
      'El pedido quedó confirmado. Cobra el efectivo al entregarlo.',
    );
  }

  /** D-191: solo después de recibir el dinero; sin esto no se puede marcar Entregado. */
  protected async cobrarEfectivo(): Promise<void> {
    const pago = this.porCobrar();
    if (pago === null) return;
    await this.ejecutar(() => this.api.cobrarEfectivo(pago.id), 'Efectivo recibido', 'El cliente lo verá en su pedido.');
  }

  protected async rechazar(): Promise<void> {
    const pago = this.porRevisar();
    this.intentoMotivo.set(true);
    if (pago === null || !motivoValido(this.motivo())) return;
    await this.ejecutar(
      () => this.api.rechazar(pago.id, this.motivo().replace(/\s+/g, ' ').trim()),
      this.esEfectivo() ? 'Transferencia pedida' : 'Pago rechazado',
      'El cliente verá el motivo y podrá volver a pagar.',
    );
  }

  /** D-189 / PA-04: el dinero se devuelve fuera de la app; aquí solo queda constancia. */
  protected async resolverDevolucion(): Promise<void> {
    const pago = this.porDevolver();
    const resultado = this.resultado();
    if (pago === null || resultado === null) return;
    await this.ejecutar(
      () => this.api.resolverDevolucion(pago.id, resultado),
      resultado === 'DEVUELTO' ? 'Devolución registrada' : 'Pago cerrado',
      'El cliente lo verá en el detalle de su pedido.',
    );
  }

  private async ejecutar(llamada: () => Promise<PedidoConPago>, resumen: string, detalle: string): Promise<void> {
    if (this.enviando()) return;
    this.enviando.set(true);
    this.errorAccion.set(null);
    try {
      const { pedido, pago } = await llamada();
      this.pagos.update((lista) => lista.map((p) => (p.id === pago.id ? pago : p)));
      this.avisos.add({ severity: 'success', summary: resumen, detail: detalle, life: 4000 });
      this.cambiado.emit(pedido);
    } catch (error) {
      this.errorAccion.set(mensajeDeErrorDePagos(error));
    } finally {
      this.enviando.set(false);
    }
  }

  private reiniciar(): void {
    this.accion.set('ninguna');
    this.resultado.set(null);
    this.verificado.set(false);
    this.motivo.set('');
    this.intentoMotivo.set(false);
    this.errorAccion.set(null);
    this.cerrarComprobante();
  }
}
