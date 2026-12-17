import { Injectable } from '@angular/core';

import { GeneradorIdCambio } from '../aplicacion/puertos';

/**
 * UUID v4. `crypto.randomUUID` solo existe en contexto seguro (HTTPS o localhost); al abrir el
 * panel por la IP de la red local se arma con `crypto.getRandomValues`, que sí está disponible.
 */
export function generarUuid(): string {
  if (typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6]! & 0x0f) | 0x40;
  bytes[8] = (bytes[8]! & 0x3f) | 0x80;
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

@Injectable()
export class GeneradorIdCambioCrypto extends GeneradorIdCambio {
  generar(): string {
    return generarUuid();
  }
}
