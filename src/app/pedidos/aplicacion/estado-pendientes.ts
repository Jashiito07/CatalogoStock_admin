import { inject, Injectable, signal } from '@angular/core';

import { EstadoPedido } from '../dominio/pedido';
import { ApiPedidos } from './puertos';

/** Lo que espera al Vendedor (PAN-02, P-018). */
export interface Pendientes {
  /** Comprobantes por comprobar (RN-02) o efectivo por aceptar (D-191). */
  readonly pagosPorRevisar: number;
  /** Pedidos con algo por resolver: stock, precio o código (RF-PED-08). */
  readonly enRevision: number;
  /** Confirmados que aún no se preparan. */
  readonly porPreparar: number;
  /** Pedidos distintos: uno puede estar en dos de las cuentas anteriores. */
  readonly total: number;
}

export type SeccionPendientes =
  | { readonly estado: 'cargando' }
  | { readonly estado: 'listo'; readonly datos: Pendientes }
  | { readonly estado: 'error' };

/**
 * Cuántos pedidos esperan al Vendedor, para el Inicio y el número del menú. Con `tamanio=1` basta
 * el `total` de `GET /pedidos`.
 */
@Injectable()
export class EstadoPendientes {
  private readonly api = inject(ApiPedidos);
  private consulta = 0;

  readonly seccion = signal<SeccionPendientes>({ estado: 'cargando' });

  /** Nunca lanza. Si falla, conserva lo último que se supo. */
  async cargar(): Promise<void> {
    const numero = ++this.consulta;
    const contar = (estado?: EstadoPedido, enRevision?: true): Promise<number> =>
      this.api
        .listar({ pagina: 1, tamanio: 1, ...(estado ? { estado } : {}), ...(enRevision ? { enRevision } : {}) })
        .then((pagina) => pagina.total);
    try {
      const [pagosPorRevisar, marcados, porPreparar, pagosEnRevision, preparar, cancelados] = await Promise.all([
        contar('PAGO_EN_REVISION'),
        contar(undefined, true),
        contar('CONFIRMADO'),
        contar('PAGO_EN_REVISION', true),
        contar('CONFIRMADO', true),
        // Los cancelados antes de la corrección BE-07 conservan la marca y ya no hay nada que resolver.
        contar('CANCELADO', true),
      ]);
      if (numero !== this.consulta) return;
      const enRevision = Math.max(0, marcados - cancelados);
      this.seccion.set({
        estado: 'listo',
        datos: {
          pagosPorRevisar,
          enRevision,
          porPreparar,
          total: Math.max(0, pagosPorRevisar + enRevision + porPreparar - pagosEnRevision - preparar),
        },
      });
    } catch {
      if (numero === this.consulta && this.seccion().estado !== 'listo') {
        this.seccion.set({ estado: 'error' });
      }
    }
  }
}
