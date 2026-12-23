import { ChangeDetectionStrategy, Component, DestroyRef, inject, input, OnChanges, signal, SimpleChanges } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, FormsModule, ReactiveFormsModule } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { MessageModule } from 'primeng/message';
import { SelectModule } from 'primeng/select';
import { SelectButtonModule } from 'primeng/selectbutton';
import { TableLazyLoadEvent, TableModule } from 'primeng/table';
import { TagModule } from 'primeng/tag';
import { ToggleSwitchModule } from 'primeng/toggleswitch';

import { ApiPagos } from '../../../pagos/aplicacion/puertos';
import { DevolucionPendiente } from '../../../pagos/dominio/pago';
import { fechaHoraEcuador } from '../../../compartido/dominio/fecha-ecuador';
import { mensajeDeErrorDePedidos } from '../../aplicacion/mensajes-pedidos';
import { EstadoPendientes } from '../../aplicacion/estado-pendientes';
import { ApiPedidos } from '../../aplicacion/puertos';
import {
  Conflicto,
  construirConsultaPedidos,
  descripcionConflicto,
  EstadoPedido,
  etiquetaConflicto,
  etiquetaEstado,
  formatearMonto,
  OPCIONES_ESTADO,
  paginaDesdeIndice,
  Pedido,
  severidadConflicto,
  severidadEstado,
  TAMANIO_PAGINA_CONFLICTOS,
  TAMANIO_PAGINA_PEDIDOS,
  unidades,
} from '../../dominio/pedido';
import { DialogoPedido } from '../dialogo-pedido/dialogo-pedido';

type Vista = 'pedidos' | 'conflictos';
type FiltroEstado = EstadoPedido | 'TODOS';

/**
 * Sección «Pedidos» del panel (F6: RF-PED-02, RF-PED-05, RF-PED-08, RF-SIN-06, RN-12). Lista
 * paginada en el servidor con filtros por estado y «solo en revisión», y la lista de conflictos
 * (stock, precio y código) que dejó la recepción de los pedidos. Cada fila abre el detalle.
 */
@Component({
  selector: 'app-pedidos',
  imports: [
    FormsModule,
    ReactiveFormsModule,
    TableModule,
    SelectModule,
    SelectButtonModule,
    ToggleSwitchModule,
    ButtonModule,
    TagModule,
    MessageModule,
    DialogoPedido,
  ],
  templateUrl: './pedidos.html',
  styleUrl: './pedidos.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Pedidos implements OnChanges {
  /** Filtros que trae el enlace del Inicio: `/pedidos?estado=…` o `?revision=true` (PAN-02). */
  readonly estado = input<string>();
  readonly revision = input<string>();

  private readonly api = inject(ApiPedidos);
  private readonly apiPagos = inject(ApiPagos);
  private readonly pendientes = inject(EstadoPendientes, { optional: true });

  protected readonly opcionesVista: { valor: Vista; etiqueta: string }[] = [
    { valor: 'pedidos', etiqueta: 'Pedidos' },
    { valor: 'conflictos', etiqueta: 'Conflictos' },
  ];
  protected readonly opcionesFilas = [10, 20, 50];
  protected readonly opcionesEstado = [...OPCIONES_ESTADO];
  protected readonly etiquetaEstado = etiquetaEstado;
  protected readonly severidadEstado = severidadEstado;
  protected readonly etiquetaConflicto = etiquetaConflicto;
  protected readonly severidadConflicto = severidadConflicto;
  protected readonly descripcionConflicto = descripcionConflicto;
  protected readonly monto = formatearMonto;
  protected readonly fechaHora = fechaHoraEcuador;
  protected readonly unidades = unidades;

  protected readonly vista = signal<Vista>('pedidos');
  protected readonly filtroEstado = new FormControl<FiltroEstado>('TODOS', { nonNullable: true });
  protected readonly soloEnRevision = new FormControl(false, { nonNullable: true });

  // Pedidos
  protected readonly filas = signal<readonly Pedido[]>([]);
  protected readonly total = signal(0);
  protected readonly primero = signal(0);
  protected readonly tamanio = signal(TAMANIO_PAGINA_PEDIDOS);
  protected readonly cargando = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly hayFiltros = signal(false);

  /** D-189: pedidos cancelados con dinero por resolver. */
  protected readonly devoluciones = signal<readonly DevolucionPendiente[]>([]);

  // Conflictos
  protected readonly verResueltos = signal(false);
  protected readonly conflictos = signal<readonly Conflicto[]>([]);
  protected readonly totalConflictos = signal(0);
  protected readonly primeroConflictos = signal(0);
  protected readonly tamanioConflictos = TAMANIO_PAGINA_CONFLICTOS;
  protected readonly cargandoConflictos = signal(false);
  protected readonly errorConflictos = signal<string | null>(null);

  // Detalle
  protected readonly idSeleccionado = signal<string | null>(null);
  protected readonly detalleVisible = signal(false);

  private consultaActual = 0;
  private consultaConflictos = 0;

  constructor() {
    const destruir = inject(DestroyRef);
    this.filtroEstado.valueChanges.pipe(takeUntilDestroyed(destruir)).subscribe(() => this.reiniciarYCargar());
    this.soloEnRevision.valueChanges.pipe(takeUntilDestroyed(destruir)).subscribe(() => this.reiniciarYCargar());
    void this.cargarDevoluciones();
  }

  ngOnChanges(cambios: SimpleChanges): void {
    const pedido = this.opcionesEstado.find((o) => o.valor === this.estado());
    this.filtroEstado.setValue(pedido?.valor ?? 'TODOS', { emitEvent: false });
    this.soloEnRevision.setValue(this.revision() === 'true', { emitEvent: false });
    // La primera carga la pide la tabla.
    if (Object.values(cambios).some((c) => !c.firstChange)) this.reiniciarYCargar();
  }

  /** Es un aviso adicional: si falla, la lista de pedidos sigue funcionando y se conserva lo último visto. */
  private async cargarDevoluciones(): Promise<void> {
    try {
      this.devoluciones.set(await this.apiPagos.devoluciones());
    } catch {
      // La lista de pedidos ya muestra su propio error si no hay conexión.
    }
  }

  protected cambiarVista(vista: Vista): void {
    this.vista.set(vista);
  }

  protected alCargarPagina(evento: TableLazyLoadEvent): void {
    this.primero.set(evento.first ?? 0);
    this.tamanio.set(evento.rows ?? TAMANIO_PAGINA_PEDIDOS);
    void this.cargar();
  }

  protected limpiarFiltros(): void {
    this.filtroEstado.setValue('TODOS', { emitEvent: false });
    this.soloEnRevision.setValue(false, { emitEvent: false });
    this.reiniciarYCargar();
  }

  private reiniciarYCargar(): void {
    this.primero.set(0);
    void this.cargar();
  }

  async cargar(): Promise<void> {
    const consulta = construirConsultaPedidos(
      paginaDesdeIndice(this.primero(), this.tamanio()),
      this.tamanio(),
      this.filtroEstado.value,
      this.soloEnRevision.value,
    );
    this.hayFiltros.set(consulta.estado !== undefined || consulta.enRevision !== undefined);
    const numero = ++this.consultaActual;
    this.error.set(null);
    this.cargando.set(true);
    try {
      const pagina = await this.api.listar(consulta);
      if (numero !== this.consultaActual) {
        return;
      }
      this.filas.set(pagina.elementos);
      this.total.set(pagina.total);
    } catch (error) {
      if (numero !== this.consultaActual) {
        return;
      }
      this.filas.set([]);
      this.total.set(0);
      this.error.set(mensajeDeErrorDePedidos(error));
    } finally {
      if (numero === this.consultaActual) {
        this.cargando.set(false);
      }
    }
  }

  protected alCargarConflictos(evento: TableLazyLoadEvent): void {
    this.primeroConflictos.set(evento.first ?? 0);
    void this.cargarConflictos();
  }

  protected cambiarResueltos(valor: boolean): void {
    this.verResueltos.set(valor);
    this.primeroConflictos.set(0);
    void this.cargarConflictos();
  }

  async cargarConflictos(): Promise<void> {
    const numero = ++this.consultaConflictos;
    this.errorConflictos.set(null);
    this.cargandoConflictos.set(true);
    try {
      const pagina = await this.api.conflictos(
        this.verResueltos(),
        paginaDesdeIndice(this.primeroConflictos(), this.tamanioConflictos),
        this.tamanioConflictos,
      );
      if (numero !== this.consultaConflictos) {
        return;
      }
      this.conflictos.set(pagina.elementos);
      this.totalConflictos.set(pagina.total);
    } catch (error) {
      if (numero !== this.consultaConflictos) {
        return;
      }
      this.conflictos.set([]);
      this.totalConflictos.set(0);
      this.errorConflictos.set(mensajeDeErrorDePedidos(error));
    } finally {
      if (numero === this.consultaConflictos) {
        this.cargandoConflictos.set(false);
      }
    }
  }

  protected verPedido(id: string): void {
    this.idSeleccionado.set(id);
    this.detalleVisible.set(true);
  }

  /** Tras cancelar o resolver la revisión, la lista vuelve a consultarse (lo oficial es del servidor). */
  protected alCambiar(): void {
    void this.cargar();
    void this.cargarDevoluciones();
    void this.pendientes?.cargar();
    if (this.vista() === 'conflictos') {
      void this.cargarConflictos();
    }
  }
}
