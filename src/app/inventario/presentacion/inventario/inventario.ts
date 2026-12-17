import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  inject,
  OnInit,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { MessageService } from 'primeng/api';
import { BadgeModule } from 'primeng/badge';
import { ButtonModule } from 'primeng/button';
import { IconFieldModule } from 'primeng/iconfield';
import { InputIconModule } from 'primeng/inputicon';
import { InputTextModule } from 'primeng/inputtext';
import { MessageModule } from 'primeng/message';
import { SelectModule } from 'primeng/select';
import { TableLazyLoadEvent, TableModule } from 'primeng/table';
import { TagModule } from 'primeng/tag';
import { debounceTime, distinctUntilChanged, map } from 'rxjs';

import { EstadoMarcas } from '../../../marcas/aplicacion/estado-marcas';
import { mensajeDeErrorDeInventario } from '../../aplicacion/mensajes-inventario';
import { ApiInventario } from '../../aplicacion/puertos';
import {
  BUSQUEDA_MAXIMA,
  construirConsultaInventario,
  estadoDe,
  EstadoInventario,
  etiquetaEstado,
  Existencia,
  fechaCorta,
  iconoEstado,
  OPCIONES_ESTADO,
  paginaDesdeIndice,
  ResumenInventario,
  severidadEstado,
  TAMANIO_PAGINA_INVENTARIO,
  textoManual,
} from '../../dominio/inventario';
import { DialogoAjuste, ModoAjuste } from '../dialogo-ajuste/dialogo-ajuste';
import { DialogoHistorial } from '../dialogo-historial/dialogo-historial';

export const RETARDO_BUSQUEDA_MS = 400;

type FiltroEstado = EstadoInventario | 'TODOS';

/** Insignias del resumen: cada una filtra la tabla por su estado. */
interface Insignia {
  readonly estado: EstadoInventario;
  readonly etiqueta: string;
  readonly cantidad: number;
}

/**
 * Sección «Inventario» del panel (F3: RF-INV-01 a RF-INV-05, D-74 a D-77). Tabla paginada en
 * el servidor con búsqueda, filtros por marca y estado, e insignias con el resumen. Desde cada
 * fila se registra o ajusta el stock, se programa la reposición y se abre el historial.
 */
@Component({
  selector: 'app-inventario',
  imports: [
    ReactiveFormsModule,
    TableModule,
    InputTextModule,
    IconFieldModule,
    InputIconModule,
    SelectModule,
    ButtonModule,
    TagModule,
    BadgeModule,
    MessageModule,
    DialogoAjuste,
    DialogoHistorial,
  ],
  templateUrl: './inventario.html',
  styleUrl: './inventario.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Inventario implements OnInit {
  private readonly api = inject(ApiInventario);
  private readonly marcasEstado = inject(EstadoMarcas);
  private readonly avisos = inject(MessageService);

  protected readonly opcionesFilas = [10, 20, 50, 100];
  protected readonly busquedaMaxima = BUSQUEDA_MAXIMA;
  protected readonly opcionesEstado = [...OPCIONES_ESTADO];
  protected readonly estadoDe = estadoDe;
  protected readonly etiquetaEstado = etiquetaEstado;
  protected readonly severidadEstado = severidadEstado;
  protected readonly iconoEstado = iconoEstado;
  protected readonly textoManual = textoManual;
  protected readonly fechaCorta = fechaCorta;

  protected readonly busqueda = new FormControl('', { nonNullable: true });
  protected readonly filtroMarca = new FormControl<string | null>(null);
  protected readonly filtroEstado = new FormControl<FiltroEstado>('TODOS', { nonNullable: true });

  protected readonly opcionesMarca = computed(() =>
    this.marcasEstado.marcas().map((marca) => ({ valor: marca.id, etiqueta: marca.nombre })),
  );

  protected readonly filas = signal<readonly Existencia[]>([]);
  protected readonly total = signal(0);
  protected readonly primero = signal(0);
  protected readonly tamanio = signal(TAMANIO_PAGINA_INVENTARIO);
  protected readonly cargando = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly resumen = signal<ResumenInventario | null>(null);
  protected readonly estadoAplicado = signal<FiltroEstado>('TODOS');
  protected readonly hayFiltros = signal(false);

  protected readonly insignias = computed<readonly Insignia[]>(() => {
    const resumen = this.resumen();
    if (resumen === null) {
      return [];
    }
    return [
      { estado: 'DISPONIBLE', etiqueta: 'Disponibles', cantidad: resumen.disponibles },
      { estado: 'AGOTADO', etiqueta: 'Agotados', cantidad: resumen.agotados },
      { estado: 'PENDIENTE_REPOSICION', etiqueta: 'Pendientes', cantidad: resumen.pendientes },
      { estado: 'SIN_REGISTRAR', etiqueta: 'Sin registrar', cantidad: resumen.sinRegistrar },
    ];
  });

  // Diálogos
  protected readonly seleccion = signal<Existencia | null>(null);
  protected readonly modo = signal<ModoAjuste>('stock');
  protected readonly ajusteVisible = signal(false);
  protected readonly historialVisible = signal(false);

  private consultaActual = 0;

  constructor() {
    const destruir = inject(DestroyRef);
    this.busqueda.valueChanges
      .pipe(
        debounceTime(RETARDO_BUSQUEDA_MS),
        map((texto) => texto.trim()),
        distinctUntilChanged(),
        takeUntilDestroyed(destruir),
      )
      .subscribe(() => this.reiniciarYCargar());
    this.filtroMarca.valueChanges
      .pipe(takeUntilDestroyed(destruir))
      .subscribe(() => this.reiniciarYCargar());
    this.filtroEstado.valueChanges.pipe(takeUntilDestroyed(destruir)).subscribe((estado) => {
      this.estadoAplicado.set(estado);
      this.reiniciarYCargar();
    });
  }

  ngOnInit(): void {
    void this.marcasEstado.asegurarCargada().catch(() => undefined);
  }

  /** La tabla pide una página (al iniciar, al paginar o al cambiar las filas por página). */
  protected alCargarPagina(evento: TableLazyLoadEvent): void {
    this.primero.set(evento.first ?? 0);
    this.tamanio.set(evento.rows ?? TAMANIO_PAGINA_INVENTARIO);
    void this.cargar();
  }

  /** Clic en una insignia: filtra por ese estado (o lo quita si ya estaba). */
  protected filtrarPor(estado: EstadoInventario): void {
    this.filtroEstado.setValue(this.estadoAplicado() === estado ? 'TODOS' : estado);
  }

  protected limpiarFiltros(): void {
    this.busqueda.setValue('', { emitEvent: false });
    this.filtroMarca.setValue(null, { emitEvent: false });
    this.filtroEstado.setValue('TODOS', { emitEvent: false });
    this.estadoAplicado.set('TODOS');
    this.reiniciarYCargar();
  }

  private reiniciarYCargar(): void {
    this.primero.set(0);
    void this.cargar();
  }

  async cargar(): Promise<void> {
    const consulta = construirConsultaInventario(
      this.busqueda.value,
      paginaDesdeIndice(this.primero(), this.tamanio()),
      this.tamanio(),
      this.filtroMarca.value,
      this.filtroEstado.value,
    );
    this.hayFiltros.set(
      consulta.busqueda !== undefined || consulta.marcaId !== undefined || consulta.estado !== undefined,
    );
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
      this.resumen.set(pagina.resumen);
    } catch (error) {
      if (numero !== this.consultaActual) {
        return;
      }
      this.filas.set([]);
      this.total.set(0);
      this.error.set(mensajeDeErrorDeInventario(error));
    } finally {
      if (numero === this.consultaActual) {
        this.cargando.set(false);
      }
    }
  }

  protected abrirAjuste(fila: Existencia, modo: ModoAjuste): void {
    this.seleccion.set(fila);
    this.modo.set(modo);
    this.ajusteVisible.set(true);
  }

  protected abrirHistorial(fila: Existencia): void {
    this.seleccion.set(fila);
    this.historialVisible.set(true);
  }

  /** RNF-12: retroalimentación al guardar; la lista se vuelve a consultar (lo oficial es del servidor). */
  protected alGuardar(existencia: Existencia): void {
    const estado = etiquetaEstado(estadoDe(existencia));
    this.avisos.add({
      severity: 'success',
      summary: this.modo() === 'stock' ? 'Stock guardado' : 'Reposición guardada',
      detail:
        this.modo() === 'stock'
          ? `${existencia.producto.nombre}: ${existencia.cantidad} unidades · ${estado}. Lo verás en «Historial».`
          : `${existencia.producto.nombre}: ${estado}.`,
      life: 4000,
    });
    void this.cargar();
  }
}
