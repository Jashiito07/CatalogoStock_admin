import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  OnInit,
  signal,
} from '@angular/core';
import { ConfirmationService, MessageService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { ConfirmDialogModule } from 'primeng/confirmdialog';
import { MessageModule } from 'primeng/message';
import { TableModule } from 'primeng/table';
import { TagModule } from 'primeng/tag';

import { fechaHoraEcuador } from '../../../compartido/dominio/fecha-ecuador';
import { EstadoCatalogos } from '../../aplicacion/estado-catalogos';
import { mensajeDeErrorDeCatalogo } from '../../aplicacion/mensajes-catalogos';
import {
  Catalogo,
  EstadoCatalogo,
  etiquetaEstadoCatalogo,
  tamanioLegible,
} from '../../dominio/catalogo';
import { PublicarCatalogo } from '../publicar-catalogo/publicar-catalogo';

export const MENSAJE_ELIMINAR_ARCHIVADO =
  'Se borrará el PDF de este catálogo archivado. Esta acción no se puede deshacer.';

/** Aviso al eliminar el catálogo vigente: la marca queda sin catálogo para los clientes. */
export function mensajeEliminarVigente(marca: string): string {
  return (
    `Es el catálogo vigente de ${marca}. Si lo eliminas, ${marca} quedará sin catálogo para tus ` +
    'clientes hasta que publiques otro (no se reactiva ningún archivado). Esta acción no se puede deshacer.'
  );
}

type SeveridadTag = 'success' | 'secondary';
const SEVERIDAD_ESTADO: Readonly<Record<EstadoCatalogo, SeveridadTag>> = {
  VIGENTE: 'success',
  ARCHIVADO: 'secondary',
};

/**
 * Sección «Catálogos» del panel (RF-CAT-01, D-65): el Vendedor publica el PDF de cada campaña por
 * marca; el Cliente ve en la app el vigente de cada marca activa. Tabla con marca, nombre,
 * tamaño, estado y fecha; «Ver» abre el PDF en una pestaña nueva y «Eliminar» pide confirmación
 * (RNF-12).
 */
@Component({
  selector: 'app-catalogos',
  imports: [ButtonModule, ConfirmDialogModule, MessageModule, TableModule, TagModule, PublicarCatalogo],
  providers: [ConfirmationService],
  templateUrl: './catalogos.html',
  styleUrl: './catalogos.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Catalogos implements OnInit {
  protected readonly estado = inject(EstadoCatalogos);
  private readonly confirmacion = inject(ConfirmationService);
  private readonly avisos = inject(MessageService);

  /** `p-table` pide una lista mutable. */
  protected readonly filasTabla = computed(() => [...this.estado.elementos()]);
  protected readonly tamanioLegible = tamanioLegible;
  protected readonly etiquetaEstado = etiquetaEstadoCatalogo;
  protected readonly fechaHora = fechaHoraEcuador;

  /** Id del catálogo que se está eliminando. */
  protected readonly ocupado = signal<string | null>(null);
  /** Id del catálogo que se está descargando para verlo. */
  protected readonly abriendo = signal<string | null>(null);

  ngOnInit(): void {
    void this.estado.cargar();
  }

  protected severidad(estado: EstadoCatalogo): SeveridadTag {
    return SEVERIDAD_ESTADO[estado];
  }

  protected reintentar(): void {
    void this.estado.cargar();
  }

  /**
   * Descarga el PDF con el token y lo abre en una pestaña nueva. No espera nada antes de llamar al
   * estado: la pestaña debe abrirse dentro del clic.
   */
  async ver(catalogo: Catalogo): Promise<void> {
    if (this.abriendo() !== null) {
      return;
    }
    this.abriendo.set(catalogo.id);
    try {
      await this.estado.ver(catalogo.id);
    } catch (error) {
      this.avisarError('No se pudo abrir el catálogo', error);
    } finally {
      this.abriendo.set(null);
    }
  }

  /** RNF-12: eliminar siempre pide confirmación. */
  protected pedirEliminar(catalogo: Catalogo): void {
    this.confirmacion.confirm({
      header: `Eliminar «${catalogo.nombre}»`,
      message:
        catalogo.estado === 'VIGENTE'
          ? mensajeEliminarVigente(catalogo.marca.nombre)
          : MENSAJE_ELIMINAR_ARCHIVADO,
      icon: 'pi pi-exclamation-triangle',
      acceptLabel: 'Eliminar',
      acceptButtonProps: { severity: 'danger' },
      rejectLabel: 'Cancelar',
      rejectButtonProps: { severity: 'secondary', outlined: true },
      accept: () => void this.eliminar(catalogo),
    });
  }

  async eliminar(catalogo: Catalogo): Promise<void> {
    if (this.ocupado() !== null) {
      return;
    }
    this.ocupado.set(catalogo.id);
    try {
      await this.estado.eliminar(catalogo.id);
      this.avisos.add({
        severity: 'success',
        summary: 'Catálogo eliminado',
        detail: `${catalogo.marca.nombre}: ${catalogo.nombre}`,
        life: 3000,
      });
    } catch (error) {
      this.avisarError('No se pudo eliminar el catálogo', error);
      await this.estado.cargar();
    } finally {
      this.ocupado.set(null);
    }
  }

  private avisarError(resumen: string, error: unknown): void {
    this.avisos.add({
      severity: 'error',
      summary: resumen,
      detail: mensajeDeErrorDeCatalogo(error),
      life: 6000,
    });
  }
}
