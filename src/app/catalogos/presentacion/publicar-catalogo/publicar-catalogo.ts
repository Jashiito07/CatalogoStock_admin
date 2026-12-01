import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  OnInit,
  signal,
  viewChild,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MessageService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { FileSelectEvent, FileUpload, FileUploadModule } from 'primeng/fileupload';
import { InputTextModule } from 'primeng/inputtext';
import { MessageModule } from 'primeng/message';
import { ProgressBarModule } from 'primeng/progressbar';
import { SelectModule } from 'primeng/select';

import { EstadoMarcas } from '../../../marcas/aplicacion/estado-marcas';
import { EstadoCatalogos } from '../../aplicacion/estado-catalogos';
import { mensajeDeErrorDeCatalogo } from '../../aplicacion/mensajes-catalogos';
import {
  MAX_BYTES_PDF,
  MAX_MB_PDF,
  NOMBRE_MAXIMO,
  tamanioLegible,
  TIPO_PDF,
  validarArchivoPdf,
  validarNombreCatalogo,
  vigenteDeMarca,
} from '../../dominio/catalogo';

interface OpcionMarca {
  readonly id: string;
  readonly nombre: string;
  readonly color: string;
}

export const AVISO_ARCHIVAR =
  'Si la marca ya tiene un catálogo vigente, pasará a archivado y tus clientes verán solo el nuevo.';

/**
 * Formulario «Publicar catálogo» (RF-CAT-01, D-65): marca, nombre de la campaña y el PDF (un
 * archivo, hasta 60 MB). Muestra el avance real de la subida y avisa que el catálogo vigente de
 * la marca pasará a archivado. El servidor vuelve a validar todo (400, 404, 413, 415, 429).
 */
@Component({
  selector: 'app-publicar-catalogo',
  imports: [
    FormsModule,
    ButtonModule,
    FileUploadModule,
    InputTextModule,
    MessageModule,
    ProgressBarModule,
    SelectModule,
  ],
  templateUrl: './publicar-catalogo.html',
  styleUrl: './publicar-catalogo.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PublicarCatalogo implements OnInit {
  private readonly estado = inject(EstadoCatalogos);
  private readonly marcas = inject(EstadoMarcas);
  private readonly avisos = inject(MessageService);

  private readonly cargador = viewChild<FileUpload>('cargador');

  protected readonly maxMb = MAX_MB_PDF;
  protected readonly maxBytes = MAX_BYTES_PDF;
  protected readonly nombreMaximo = NOMBRE_MAXIMO;
  protected readonly tipoPdf = TIPO_PDF;
  protected readonly avisoArchivar = AVISO_ARCHIVAR;
  protected readonly tamanioLegible = tamanioLegible;

  protected readonly marcaId = signal<string | null>(null);
  protected readonly nombre = signal('');
  protected readonly nombreTocado = signal(false);
  protected readonly archivo = signal<File | null>(null);
  protected readonly errorArchivo = signal<string | null>(null);
  protected readonly publicando = signal(false);
  protected readonly porcentaje = signal(0);
  protected readonly errorPublicar = signal<string | null>(null);

  protected readonly opcionesMarca = computed<OpcionMarca[]>(() =>
    this.marcas
      .marcas()
      .filter((m) => m.activa)
      .map((m) => ({ id: m.id, nombre: m.nombre, color: m.color })),
  );
  protected readonly sinMarcasActivas = computed(
    () => this.marcas.cargada() && this.opcionesMarca().length === 0,
  );
  protected readonly errorNombre = computed(() =>
    this.nombreTocado() ? validarNombreCatalogo(this.nombre()) : null,
  );
  /** Catálogo que quedará archivado al publicar, si la marca elegida tiene uno vigente. */
  protected readonly vigenteActual = computed(() =>
    vigenteDeMarca(this.estado.elementos(), this.marcaId()),
  );
  protected readonly puedePublicar = computed(
    () =>
      this.marcaId() !== null &&
      this.archivo() !== null &&
      validarNombreCatalogo(this.nombre()) === null &&
      !this.publicando(),
  );

  ngOnInit(): void {
    void this.marcas.asegurarCargada().catch(() => undefined);
  }

  protected alElegirMarca(id: string | null): void {
    this.marcaId.set(id);
    this.errorPublicar.set(null);
  }

  protected alEscribirNombre(nombre: string): void {
    this.nombre.set(nombre);
    this.errorPublicar.set(null);
  }

  /** `p-fileupload` entrega el archivo; se valida aquí (tipo, peso) y, si no sirve, se descarta. */
  protected alSeleccionar(evento: FileSelectEvent): void {
    const elegido = Array.from(evento.files ?? [])[0] ?? null;
    this.errorPublicar.set(null);
    if (elegido === null) {
      return;
    }
    const problema = validarArchivoPdf(elegido);
    if (problema !== null) {
      // `clear()` emite `onClear`, que borra el error: se limpia primero y luego se avisa.
      this.cargador()?.clear();
      this.archivo.set(null);
      this.errorArchivo.set(problema);
      return;
    }
    this.errorArchivo.set(null);
    this.archivo.set(elegido);
  }

  protected alQuitarArchivo(): void {
    this.archivo.set(null);
    this.errorArchivo.set(null);
  }

  async publicar(): Promise<void> {
    this.nombreTocado.set(true);
    const archivo = this.archivo();
    const marcaId = this.marcaId();
    if (!this.puedePublicar() || archivo === null || marcaId === null) {
      return;
    }
    this.publicando.set(true);
    this.porcentaje.set(0);
    this.errorPublicar.set(null);
    try {
      const catalogo = await this.estado.publicar(
        { marcaId, nombre: this.nombre(), archivo },
        (porcentaje) => this.porcentaje.set(porcentaje),
      );
      this.avisos.add({
        severity: 'success',
        summary: 'Catálogo publicado',
        detail: `${catalogo.marca.nombre}: ${catalogo.nombre}`,
        life: 4000,
      });
      this.reiniciar();
    } catch (error) {
      this.errorPublicar.set(mensajeDeErrorDeCatalogo(error, { alPublicar: true }));
    } finally {
      this.publicando.set(false);
    }
  }

  private reiniciar(): void {
    this.cargador()?.clear();
    this.archivo.set(null);
    this.errorArchivo.set(null);
    this.nombre.set('');
    this.nombreTocado.set(false);
  }
}
