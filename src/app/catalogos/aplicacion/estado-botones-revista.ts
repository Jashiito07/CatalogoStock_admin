import { computed, DestroyRef, inject, Injectable, signal } from '@angular/core';

import {
  botonesDePagina,
  CambioZona,
  codigosSinBoton,
  PaginaRevista,
} from '../dominio/botones-revista';
import { CodigoCatalogo } from '../dominio/codigo-catalogo';
import { mensajeDeErrorDeCatalogo } from './mensajes-catalogos';
import { ApiCatalogos } from './puertos';

export type CargaRevista = 'cargando' | 'lista' | 'noLista' | 'error';

/** Imágenes de páginas grandes que se guardan en memoria a la vez (las más recientes). */
export const MAXIMO_IMAGENES = 8;

/**
 * Botones «Pedir» de la revista de un catálogo (D-119, parte F). Trae los códigos y las páginas;
 * descarga cada imagen con el token como `blob:` y la libera al salir. Tras mover o quitar un
 * botón, los códigos se reemplazan con la respuesta del servidor (fuente de verdad).
 */
@Injectable()
export class EstadoBotonesRevista {
  private readonly api = inject(ApiCatalogos);

  private readonly _codigos = signal<readonly CodigoCatalogo[]>([]);
  readonly codigos = this._codigos.asReadonly();
  private readonly _paginas = signal<readonly PaginaRevista[]>([]);
  private readonly _carga = signal<CargaRevista>('cargando');
  private readonly _error = signal<string | null>(null);
  private readonly _guardando = signal(false);
  private readonly imagenes = signal<ReadonlyMap<number, string>>(new Map());
  private readonly fallidas = signal<ReadonlySet<number>>(new Set());
  private readonly usoImagenes: number[] = [];
  private idCatalogo = '';
  private destruido = false;

  readonly carga = this._carga.asReadonly();
  readonly error = this._error.asReadonly();
  readonly guardando = this._guardando.asReadonly();
  readonly total = computed(() => this._paginas().length);
  readonly pagina = signal(1);
  readonly botones = computed(() => botonesDePagina(this._codigos(), this.pagina()));
  readonly sinBoton = computed(() => codigosSinBoton(this._codigos(), this.pagina()));

  constructor() {
    inject(DestroyRef).onDestroy(() => {
      this.destruido = true;
      for (const url of this.imagenes().values()) URL.revokeObjectURL(url);
    });
  }

  async cargar(idCatalogo: string): Promise<void> {
    this.idCatalogo = idCatalogo;
    this._carga.set('cargando');
    this._error.set(null);
    try {
      const [indice, paginas] = await Promise.all([
        this.api.listarCodigos(idCatalogo),
        this.api.listarPaginas(idCatalogo),
      ]);
      if (this.idCatalogo !== idCatalogo) return;
      this._codigos.set(indice.elementos);
      if (paginas.estado !== 'LISTA' || paginas.paginas.length === 0) {
        this._carga.set('noLista');
        return;
      }
      this._paginas.set([...paginas.paginas].sort((a, b) => a.numero - b.numero));
      this._carga.set('lista');
    } catch (error) {
      this._error.set(mensajeDeErrorDeCatalogo(error));
      this._carga.set('error');
    }
  }

  /** Va a una página que exista (de 1 al total). */
  irA(numero: number): void {
    const total = this.total();
    if (total === 0 || !Number.isFinite(numero)) return;
    this.pagina.set(Math.min(Math.max(Math.trunc(numero), 1), total));
  }

  imagen(numero: number): string | null {
    return this.imagenes().get(numero) ?? null;
  }

  fallo(numero: number): boolean {
    return this.fallidas().has(numero);
  }

  /** Descarga la imagen grande de una página si todavía no está. */
  async pedirImagen(numero: number): Promise<void> {
    if (this.imagenes().has(numero)) {
      this.marcarUso(numero);
      return;
    }
    const pagina = this._paginas().find((p) => p.numero === numero);
    if (!pagina) return;
    this.fallidas.update((f) => {
      const copia = new Set(f);
      copia.delete(numero);
      return copia;
    });
    try {
      const blob = await this.api.imagenPagina(pagina.url);
      if (this.destruido) return;
      const url = URL.createObjectURL(blob);
      this.imagenes.update((m) => new Map(m).set(numero, url));
      this.marcarUso(numero);
    } catch {
      this.fallidas.update((f) => new Set(f).add(numero));
    }
  }

  /** Envía los cambios (todo o nada) y deja los códigos que devuelve el servidor. */
  async aplicar(cambios: readonly CambioZona[]): Promise<void> {
    if (cambios.length === 0) return;
    await this.guardar(() => this.api.ajustarZonas(this.idCatalogo, cambios));
  }

  /** D-187: la foto que ve el Cliente al tocar «Pedir», para todos los códigos del botón. */
  ponerFoto(idsCodigos: readonly string[], archivo: File): Promise<void> {
    return this.guardar(() => this.api.ponerFoto(this.idCatalogo, idsCodigos, archivo));
  }

  quitarFoto(idsCodigos: readonly string[]): Promise<void> {
    return this.guardar(() => this.api.quitarFoto(this.idCatalogo, idsCodigos));
  }

  /** La foto propia de un botón, lista para mostrar, o `null` si usa el recorte de la página. */
  fotoDe(codigos: readonly CodigoCatalogo[]): string | null {
    const foto = codigos.find((c) => c.foto)?.foto;
    return foto ? this.api.urlFoto(foto) : null;
  }

  private async guardar(enviar: () => Promise<readonly CodigoCatalogo[]>): Promise<void> {
    this._guardando.set(true);
    try {
      const ajustados = await enviar();
      const porId = new Map(ajustados.map((c) => [c.id, c]));
      this._codigos.update((lista) => lista.map((c) => porId.get(c.id) ?? c));
    } finally {
      this._guardando.set(false);
    }
  }

  private marcarUso(numero: number): void {
    const i = this.usoImagenes.indexOf(numero);
    if (i >= 0) this.usoImagenes.splice(i, 1);
    this.usoImagenes.push(numero);
    while (this.usoImagenes.length > MAXIMO_IMAGENES) {
      const vieja = this.usoImagenes.shift();
      if (vieja === undefined) break;
      const url = this.imagenes().get(vieja);
      if (url) URL.revokeObjectURL(url);
      this.imagenes.update((m) => {
        const copia = new Map(m);
        copia.delete(vieja);
        return copia;
      });
    }
  }
}
