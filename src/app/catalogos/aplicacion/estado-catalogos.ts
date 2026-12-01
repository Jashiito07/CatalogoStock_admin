import { computed, inject, Injectable, signal } from '@angular/core';

import { Catalogo } from '../dominio/catalogo';
import { mensajeDeErrorDeCatalogo } from './mensajes-catalogos';
import { ApiCatalogos, NuevoCatalogo, VisorPdf } from './puertos';

/**
 * Catálogos en PDF del Vendedor (RF-CAT-01, D-65). El panel siempre está en línea (D-02): la API
 * es la fuente de verdad y decide qué catálogo queda vigente; aquí solo se guarda lo que muestra
 * la tabla. Tras publicar o eliminar se vuelve a consultar la lista, porque el servidor puede
 * haber archivado el catálogo anterior de la marca.
 */
@Injectable()
export class EstadoCatalogos {
  private readonly api = inject(ApiCatalogos);
  private readonly visor = inject(VisorPdf);

  private readonly _elementos = signal<readonly Catalogo[]>([]);
  private readonly _cargando = signal(false);
  private readonly _error = signal<string | null>(null);
  private numeroDeCarga = 0;

  readonly elementos = this._elementos.asReadonly();
  readonly cargando = this._cargando.asReadonly();
  /** Mensaje del último error al cargar; `null` si fue bien. */
  readonly error = this._error.asReadonly();
  readonly vigentes = computed(() => this._elementos().filter((c) => c.estado === 'VIGENTE').length);

  /** Consulta `GET /catalogos`. Las respuestas atrasadas se descartan. */
  async cargar(): Promise<void> {
    const carga = ++this.numeroDeCarga;
    this._cargando.set(true);
    this._error.set(null);
    try {
      const lista = await this.api.listar();
      if (carga === this.numeroDeCarga) {
        this._elementos.set(lista);
      }
    } catch (error) {
      if (carga === this.numeroDeCarga) {
        this._error.set(mensajeDeErrorDeCatalogo(error));
      }
    } finally {
      if (carga === this.numeroDeCarga) {
        this._cargando.set(false);
      }
    }
  }

  /** Publica el PDF; el vigente anterior de la marca pasa a archivado en el servidor. */
  async publicar(
    datos: NuevoCatalogo,
    alProgreso?: (porcentaje: number) => void,
  ): Promise<Catalogo> {
    const catalogo = await this.api.publicar({ ...datos, nombre: datos.nombre.trim() }, alProgreso);
    await this.cargar();
    return catalogo;
  }

  /** Elimina la ficha y el archivo. Si era el vigente, la marca queda sin catálogo. */
  async eliminar(id: string): Promise<void> {
    await this.api.eliminar(id);
    await this.cargar();
  }

  /**
   * Descarga el PDF con el token y lo abre. Se llama directamente desde el clic: el visor abre la
   * pestaña antes de esperar la descarga.
   */
  ver(id: string): Promise<void> {
    return this.visor.abrir(() => this.api.descargar(id));
  }
}
