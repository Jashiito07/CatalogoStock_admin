import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  OnInit,
  signal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { MessageService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { DialogModule } from 'primeng/dialog';
import { IconFieldModule } from 'primeng/iconfield';
import { InputIconModule } from 'primeng/inputicon';
import { InputTextModule } from 'primeng/inputtext';
import { MessageModule } from 'primeng/message';
import { SelectButtonModule } from 'primeng/selectbutton';
import { TableModule } from 'primeng/table';
import { TagModule } from 'primeng/tag';
import { TextareaModule } from 'primeng/textarea';

import { EstadoCatalogos } from '../../aplicacion/estado-catalogos';
import { EstadoCodigos } from '../../aplicacion/estado-codigos';
import { mensajeDeErrorDeCatalogo } from '../../aplicacion/mensajes-catalogos';
import {
  avisosDe,
  cambiosDeCodigo,
  DESCRIPCION_CODIGO_MAXIMA,
  validarDescripcionCodigo,
  CodigoCatalogo,
  FiltroCodigos,
  formatearPrecioCodigo,
  NOMBRE_CODIGO_MAXIMO,
  notasDe,
  OPCIONES_FILTRO,
  partesDelSet,
  validarNombreCodigo,
  validarPrecioCodigo,
  validarPrecioNormal,
} from '../../dominio/codigo-catalogo';

import { EstadoReplicaCatalogos } from '../estado-replica/estado-replica';

/**
 * Revisión de los códigos leídos del PDF de una campaña (D-91 a D-93). El Vendedor ve qué
 * códigos quedaron sin precio o con dudas y los corrige; un código sin precio no se puede pedir
 * por encargo hasta que lo complete. La edición es un `p-dialog` con nombre, precio y precio
 * normal (opcional); guardar sin cambios marca el código como revisado.
 */
@Component({
  selector: 'app-codigos-catalogo',
  imports: [
    FormsModule,
    RouterLink,
    ButtonModule,
    DialogModule,
    EstadoReplicaCatalogos,
    IconFieldModule,
    InputIconModule,
    InputTextModule,
    MessageModule,
    SelectButtonModule,
    TableModule,
    TagModule,
    TextareaModule,
  ],
  providers: [EstadoCodigos],
  templateUrl: './codigos-catalogo.html',
  styleUrl: './codigos-catalogo.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CodigosCatalogo implements OnInit {
  protected readonly estado = inject(EstadoCodigos);
  private readonly catalogos = inject(EstadoCatalogos);
  private readonly ruta = inject(ActivatedRoute);
  private readonly avisos = inject(MessageService);

  // `p-selectbutton` pide una lista mutable.
  protected readonly opcionesFiltro = [...OPCIONES_FILTRO];
  protected readonly formatearPrecio = formatearPrecioCodigo;
  protected readonly avisosDe = avisosDe;
  protected readonly notasDe = notasDe;
  protected readonly partesDelSet = partesDelSet;
  protected readonly nombreMaximo = NOMBRE_CODIGO_MAXIMO;

  protected readonly idCatalogo = signal<string>('');
  protected readonly catalogo = computed(
    () => this.catalogos.elementos().find((c) => c.id === this.idCatalogo()) ?? null,
  );
  /** `p-table` pide una lista mutable. */
  protected readonly filas = computed(() => [...this.estado.visibles()]);

  // Edición
  protected readonly editando = signal<CodigoCatalogo | null>(null);
  protected readonly dialogoVisible = signal(false);
  protected readonly nombre = signal('');
  protected readonly precio = signal('');
  protected readonly precioNormal = signal('');
  /** D-153: descripción breve que ve el Cliente en la revista. */
  protected readonly descripcion = signal('');
  protected readonly descripcionMaxima = DESCRIPCION_CODIGO_MAXIMA;
  protected readonly guardando = signal(false);
  protected readonly errorGuardar = signal<string | null>(null);

  protected readonly errorNombre = computed(() => validarNombreCodigo(this.nombre()));
  protected readonly errorPrecio = computed(() => validarPrecioCodigo(this.precio()));
  protected readonly errorPrecioNormal = computed(() =>
    validarPrecioNormal(this.precioNormal(), this.precio()),
  );
  protected readonly errorDescripcion = computed(() => validarDescripcionCodigo(this.descripcion()));
  protected readonly formularioValido = computed(
    () =>
      this.errorNombre() === null &&
      this.errorPrecio() === null &&
      this.errorPrecioNormal() === null &&
      this.errorDescripcion() === null,
  );
  /** Sin cambios, «Guardar» solo marca el código como revisado. */
  protected readonly sinCambios = computed(() => {
    const actual = this.editando();
    return (
      actual !== null &&
      this.formularioValido() &&
      Object.keys(
        cambiosDeCodigo(actual, {
          nombre: this.nombre(),
          precio: this.precio(),
          precioNormal: this.precioNormal(),
          descripcion: this.descripcion(),
        }),
      ).length === 0
    );
  });

  ngOnInit(): void {
    const id = this.ruta.snapshot.paramMap.get('id') ?? '';
    this.idCatalogo.set(id);
    void this.estado.cargar(id);
    if (this.catalogos.elementos().length === 0) {
      void this.catalogos.cargar();
    }
  }

  protected cambiarFiltro(valor: FiltroCodigos | null): void {
    if (valor !== null) {
      this.estado.filtro.set(valor);
    }
  }

  protected reintentar(): void {
    void this.estado.cargar(this.idCatalogo());
  }

  protected editar(codigo: CodigoCatalogo): void {
    this.editando.set(codigo);
    this.nombre.set(codigo.nombre);
    this.precio.set(codigo.precio ?? '');
    this.precioNormal.set(codigo.precioNormal ?? '');
    this.descripcion.set(codigo.descripcion ?? '');
    this.errorGuardar.set(null);
    this.dialogoVisible.set(true);
  }

  protected cancelar(): void {
    this.dialogoVisible.set(false);
  }

  async guardar(): Promise<void> {
    const actual = this.editando();
    if (actual === null || !this.formularioValido() || this.guardando()) {
      return;
    }
    this.guardando.set(true);
    this.errorGuardar.set(null);
    try {
      const cambios = cambiosDeCodigo(actual, {
        nombre: this.nombre(),
        precio: this.precio(),
        precioNormal: this.precioNormal(),
        descripcion: this.descripcion(),
      });
      const corregido = await this.estado.corregir(actual.id, cambios);
      this.dialogoVisible.set(false);
      this.avisos.add({
        severity: 'success',
        summary: Object.keys(cambios).length === 0 ? 'Código revisado' : 'Código corregido',
        detail: `${corregido.codigo} · ${corregido.nombre} · ${formatearPrecioCodigo(corregido.precio)}`,
        life: 3000,
      });
    } catch (error) {
      this.errorGuardar.set(mensajeDeErrorDeCatalogo(error));
    } finally {
      this.guardando.set(false);
    }
  }
}
