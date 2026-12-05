import { computed, inject, Injectable, signal } from '@angular/core';

import {
  CambiosCodigo,
  CodigoCatalogo,
  EstadoLectura,
  FiltroCodigos,
  filtrarCodigos,
  resumirCodigos,
} from '../dominio/codigo-catalogo';
import { mensajeDeErrorDeCatalogo } from './mensajes-catalogos';
import { ApiCatalogos } from './puertos';

/**
 * Revisión del índice de códigos de un catálogo (D-91). La API es la fuente de verdad: tras
 * corregir, se reemplaza el código con la respuesta del servidor.
 */
@Injectable()
export class EstadoCodigos {
  private readonly api = inject(ApiCatalogos);

  private readonly _codigos = signal<readonly CodigoCatalogo[]>([]);
  private readonly _estadoLectura = signal<EstadoLectura | null>(null);
  private readonly _cargando = signal(false);
  private readonly _error = signal<string | null>(null);
  private idCatalogo: string | null = null;

  readonly codigos = this._codigos.asReadonly();
  readonly estadoLectura = this._estadoLectura.asReadonly();
  readonly cargando = this._cargando.asReadonly();
  readonly error = this._error.asReadonly();
  readonly filtro = signal<FiltroCodigos>('POR_REVISAR');
  readonly busqueda = signal('');

  readonly resumen = computed(() => resumirCodigos(this._codigos()));
  readonly visibles = computed(() => filtrarCodigos(this._codigos(), this.filtro(), this.busqueda()));

  async cargar(idCatalogo: string): Promise<void> {
    this.idCatalogo = idCatalogo;
    this._cargando.set(true);
    this._error.set(null);
    try {
      const indice = await this.api.listarCodigos(idCatalogo);
      if (this.idCatalogo !== idCatalogo) {
        return;
      }
      this._codigos.set(indice.elementos);
      this._estadoLectura.set(indice.catalogo.estadoLectura);
      // Sin nada por revisar, se muestran todos para no dejar la tabla vacía.
      if (this.filtro() === 'POR_REVISAR' && resumirCodigos(indice.elementos).porRevisar === 0) {
        this.filtro.set('TODOS');
      }
    } catch (error) {
      this._error.set(mensajeDeErrorDeCatalogo(error));
    } finally {
      this._cargando.set(false);
    }
  }

  /** Envía la corrección y deja en la lista el código que devuelve el servidor. */
  async corregir(idCodigo: string, cambios: CambiosCodigo): Promise<CodigoCatalogo> {
    if (this.idCatalogo === null) {
      throw new Error('No hay un catálogo cargado.');
    }
    const actualizado = await this.api.corregirCodigo(this.idCatalogo, idCodigo, cambios);
    this._codigos.update((lista) => lista.map((c) => (c.id === actualizado.id ? actualizado : c)));
    return actualizado;
  }
}
