import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  InjectionToken,
  input,
  model,
  output,
  signal,
  untracked,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MenuItem, MessageService } from 'primeng/api';
import { MenuModule } from 'primeng/menu';
import { ButtonModule } from 'primeng/button';
import { DialogModule } from 'primeng/dialog';
import { MessageModule } from 'primeng/message';
import { ProgressSpinnerModule } from 'primeng/progressspinner';
import { TagModule } from 'primeng/tag';
import { TextareaModule } from 'primeng/textarea';

import { fechaHoraEcuador } from '../../../compartido/dominio/fecha-ecuador';
import { PagosPedido } from '../../../pagos/presentacion/pagos-pedido/pagos-pedido';
import { mensajeDeErrorDePedidos } from '../../aplicacion/mensajes-pedidos';
import { AVISOS, enlaceAviso, mensajeDeAviso } from '../../dominio/avisos-whatsapp';
import { ApiPedidos, GeneradorIdCambio } from '../../aplicacion/puertos';
import {
  descripcionLinea,
  etiquetaEstado,
  etiquetaSenal,
  explicacionSenal,
  formatearMonto,
  huboPago,
  LARGO_MAXIMO_TEXTO,
  LARGO_MINIMO_NOTA_REVISION,
  lineasDeTipo,
  notaRevisionValida,
  Pedido,
  quienCancelo,
  sePuedeCancelar,
  severidadEstado,
  siguienteAvance,
  tienePagos,
} from '../../dominio/pedido';

type Accion = 'ninguna' | 'revision' | 'cancelar' | 'avanzar';

/**
 * Detalle de un pedido para el Vendedor (RF-PED-02, RF-PED-05, RF-PED-08): líneas por sección con
 * sus señales (D-113, D-114), cliente, nota, propuesta de revisión y cancelación (PA-04, CA-22).
 * Siempre consulta el pedido al servidor: lo oficial es lo que dice el servidor (RN-07).
 */
/** F9: abre un enlace en otra pestaña (WhatsApp Web o la app). Se reemplaza en las pruebas. */
export const ABRIR_ENLACE = new InjectionToken<(url: string) => void>('ABRIR_ENLACE', {
  providedIn: 'root',
  factory: () => (url: string) => void window.open(url, '_blank', 'noopener'),
});

@Component({
  selector: 'app-dialogo-pedido',
  imports: [
    FormsModule,
    DialogModule,
    ButtonModule,
    TagModule,
    MessageModule,
    TextareaModule,
    ProgressSpinnerModule,
    PagosPedido,
    MenuModule,
  ],
  templateUrl: './dialogo-pedido.html',
  styleUrl: './dialogo-pedido.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DialogoPedido {
  private readonly api = inject(ApiPedidos);
  private readonly ids = inject(GeneradorIdCambio);
  private readonly avisos = inject(MessageService);

  readonly visible = model(false);
  readonly idPedido = input<string | null>(null);
  /** Se emite después de cancelar o resolver la revisión, para actualizar la lista. */
  readonly cambiado = output<Pedido>();

  protected readonly etiquetaEstado = etiquetaEstado;
  protected readonly severidadEstado = severidadEstado;
  protected readonly etiquetaSenal = etiquetaSenal;
  protected readonly explicacionSenal = explicacionSenal;
  protected readonly descripcionLinea = descripcionLinea;
  protected readonly monto = formatearMonto;
  protected readonly fechaHora = fechaHoraEcuador;
  protected readonly quienCancelo = quienCancelo;
  protected readonly largoMaximo = LARGO_MAXIMO_TEXTO;
  protected readonly largoMinimo = LARGO_MINIMO_NOTA_REVISION;

  protected readonly pedido = signal<Pedido | null>(null);
  private readonly abrirEnlace = inject(ABRIR_ENLACE);
  /** F9 (RF-WAP-04, D-144): avisos por WhatsApp con el mensaje ya redactado; no cambian estados (RN-24). */
  protected readonly opcionesAviso = computed<MenuItem[]>(() => {
    const p = this.pedido();
    if (p === null) return [];
    return AVISOS.map((aviso) => ({
      label: aviso.etiqueta,
      icon: 'pi pi-whatsapp',
      command: () => {
        const enlace = enlaceAviso(p.cliente?.telefono, mensajeDeAviso(aviso.tipo, p));
        if (enlace) this.abrirEnlace(enlace);
      },
    }));
  });
  protected readonly puedeAvisar = computed(() => enlaceAviso(this.pedido()?.cliente?.telefono, '') !== null);
  protected readonly cargando = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly accion = signal<Accion>('ninguna');
  protected readonly enviando = signal(false);
  protected readonly errorAccion = signal<string | null>(null);
  protected readonly nota = signal('');
  protected readonly motivo = signal('');
  protected readonly intentoNota = signal(false);

  protected readonly inmediatas = computed(() => {
    const pedido = this.pedido();
    return pedido ? lineasDeTipo(pedido, 'INMEDIATA') : [];
  });
  protected readonly encargos = computed(() => {
    const pedido = this.pedido();
    return pedido ? lineasDeTipo(pedido, 'ENCARGO') : [];
  });
  protected readonly puedeCancelar = computed(() => {
    const pedido = this.pedido();
    return pedido !== null && sePuedeCancelar(pedido);
  });
  /** RF-PED-06 / CA-21: el siguiente estado al que el Vendedor puede llevar el pedido. */
  protected readonly avance = computed(() => {
    const pedido = this.pedido();
    return pedido === null ? null : siguienteAvance(pedido);
  });
  protected readonly conPagos = computed(() => {
    const pedido = this.pedido();
    return pedido !== null && tienePagos(pedido);
  });
  protected readonly avisoPago = computed(() => {
    const pedido = this.pedido();
    return pedido !== null && huboPago(pedido);
  });
  protected readonly errorNota = computed(() =>
    this.intentoNota() && !notaRevisionValida(this.nota())
      ? `Escribe de ${LARGO_MINIMO_NOTA_REVISION} a ${LARGO_MAXIMO_TEXTO} caracteres.`
      : null,
  );
  protected readonly titulo = computed(() => {
    const pedido = this.pedido();
    return pedido ? `Pedido ${pedido.numero}` : 'Pedido';
  });

  /** RNF-07: el mismo UUID en cada reintento de la misma cancelación. */
  private idCambioCancelacion: string | null = null;
  private consultaActual = 0;

  constructor() {
    effect(() => {
      const visible = this.visible();
      const id = this.idPedido();
      if (!visible || id === null) {
        return;
      }
      untracked(() => {
        this.reiniciarAccion();
        this.pedido.set(null);
        void this.cargar(id);
      });
    });
  }

  async cargar(id = this.idPedido()): Promise<void> {
    if (id === null) {
      return;
    }
    const numero = ++this.consultaActual;
    this.cargando.set(true);
    this.error.set(null);
    try {
      const pedido = await this.api.obtener(id);
      if (numero === this.consultaActual) {
        this.pedido.set(pedido);
      }
    } catch (error) {
      if (numero === this.consultaActual) {
        this.error.set(mensajeDeErrorDePedidos(error));
      }
    } finally {
      if (numero === this.consultaActual) {
        this.cargando.set(false);
      }
    }
  }

  protected abrir(accion: Accion): void {
    this.reiniciarAccion();
    if (accion === 'cancelar') {
      this.idCambioCancelacion = this.ids.generar();
    }
    this.accion.set(accion);
  }

  protected volver(): void {
    this.reiniciarAccion();
  }

  protected async resolverRevision(): Promise<void> {
    const pedido = this.pedido();
    this.intentoNota.set(true);
    if (pedido === null || !notaRevisionValida(this.nota()) || this.enviando()) {
      return;
    }
    await this.ejecutar(
      () => this.api.resolverRevision(pedido.id, this.nota().trim()),
      'Revisión resuelta',
      // D-147: al resolver, el servidor aparta lo que ya hay; avisa si aún falta stock.
      (resuelto) => {
        const faltan = resuelto.lineas.filter((l) => l.senal === 'SIN_STOCK').map((l) => l.nombre);
        return faltan.length === 0
          ? `${pedido.numero}: el stock quedó apartado y el cliente verá tu propuesta.`
          : `${pedido.numero}: aún no hay stock de ${faltan.join(', ')}. El cliente elegirá esperar o quitarlo.`;
      },
    );
  }

  /** RF-PED-06 / CA-21: Confirmado → Preparado → Entregado, sin saltar estados. */
  protected async avanzar(): Promise<void> {
    const pedido = this.pedido();
    const avance = this.avance();
    if (pedido === null || avance === null || this.enviando()) {
      return;
    }
    await this.ejecutar(
      () => this.api.avanzar(pedido.id, avance.estado),
      'Pedido actualizado',
      `${pedido.numero}: ${etiquetaEstado(avance.estado)}.`,
    );
  }

  /** F7: el pago se confirmó o se rechazó en la sección «Pagos». */
  protected alCambiarPago(actualizado: Pedido): void {
    this.pedido.set({ ...actualizado, cliente: actualizado.cliente ?? this.pedido()?.cliente });
    this.cambiado.emit(actualizado);
  }

  protected async cancelar(): Promise<void> {
    const pedido = this.pedido();
    if (pedido === null || this.enviando()) {
      return;
    }
    const idCambio = this.idCambioCancelacion ?? this.ids.generar();
    this.idCambioCancelacion = idCambio;
    const motivo = this.motivo().trim();
    await this.ejecutar(
      () => this.api.cancelar(pedido.id, idCambio, motivo === '' ? null : motivo),
      'Pedido cancelado',
      `${pedido.numero}: se devolvieron al inventario las unidades reservadas.`,
    );
  }

  private async ejecutar(
    llamada: () => Promise<Pedido>,
    resumen: string,
    detalle: string | ((pedido: Pedido) => string),
  ): Promise<void> {
    this.enviando.set(true);
    this.errorAccion.set(null);
    try {
      const respuesta = await llamada();
      // Cancelar y resolver devuelven el pedido sin `cliente`; se conserva el que ya se mostraba.
      const actualizado = { ...respuesta, cliente: respuesta.cliente ?? this.pedido()?.cliente };
      this.pedido.set(actualizado);
      this.reiniciarAccion();
      this.avisos.add({
        severity: 'success',
        summary: resumen,
        detail: typeof detalle === 'string' ? detalle : detalle(actualizado),
        life: 5000,
      });
      this.cambiado.emit(actualizado);
    } catch (error) {
      this.errorAccion.set(mensajeDeErrorDePedidos(error));
    } finally {
      this.enviando.set(false);
    }
  }

  private reiniciarAccion(): void {
    this.accion.set('ninguna');
    this.nota.set('');
    this.motivo.set('');
    this.intentoNota.set(false);
    this.errorAccion.set(null);
    this.idCambioCancelacion = null;
  }
}
