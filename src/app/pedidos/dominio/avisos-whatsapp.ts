import { formatearMonto, Pedido } from './pedido';

/** F9 (RF-WAP-04, RN-24, D-144): los avisos que la vendedora envía a mano por WhatsApp. */
export type TipoAviso = 'LISTO' | 'DISPONIBLE' | 'LLEGO' | 'RESERVA_POR_VENCER';

export const AVISOS: readonly { readonly tipo: TipoAviso; readonly etiqueta: string }[] = [
  { tipo: 'LISTO', etiqueta: 'Pedido listo para entregar' },
  { tipo: 'DISPONIBLE', etiqueta: 'Producto disponible' },
  { tipo: 'LLEGO', etiqueta: 'Producto llegó (por encargo)' },
  { tipo: 'RESERVA_POR_VENCER', etiqueta: 'Reserva por vencer' },
];

/**
 * F9 (RF-WAP-04): el mensaje ya redactado de cada aviso. La vendedora lo revisa y lo envía; WhatsApp
 * no cambia estados ni confirma nada (RN-05, RN-24). TypeScript puro.
 */
export function mensajeDeAviso(tipo: TipoAviso, pedido: Pedido): string {
  const saludo = `Hola${pedido.cliente?.nombre ? ` ${pedido.cliente.nombre}` : ''} 👋`;
  const costo = pedido.entrega?.costoEncomienda;
  const encomienda = costo ? ` La encomienda cuesta ${formatearMonto(costo)} y se paga aparte.` : '';
  const cuerpo: Record<TipoAviso, string> = {
    LISTO: `Tu pedido ${pedido.numero} está listo para entregar. Total: ${formatearMonto(pedido.total)}.${encomienda} ¿Cuándo te queda bien recibirlo?`,
    DISPONIBLE: `Te cuento que los productos de tu pedido ${pedido.numero} ya están disponibles para la entrega inmediata. ¿Coordinamos?`,
    LLEGO: `¡Llegó lo que pediste por encargo en tu pedido ${pedido.numero}! Te lo guardo por 15 días desde hoy. ¿Coordinamos la entrega?`,
    RESERVA_POR_VENCER: `Te recuerdo que la reserva de tu pedido ${pedido.numero} está por vencer. ¿Lo retiras o te lo llevo?`,
  };
  return `${saludo}\n${cuerpo[tipo]}`;
}

/** Número de cualquier país en E.164 (D-184). */
const TELEFONO_E164 = /^\+[1-9]\d{7,14}$/;

/** El enlace de WhatsApp al chat del cliente con el mensaje; `null` si el cliente no tiene teléfono válido. */
export function enlaceAviso(telefono: string | null | undefined, mensaje: string): string | null {
  if (!telefono || !TELEFONO_E164.test(telefono)) return null;
  return `https://wa.me/${telefono.slice(1)}?text=${encodeURIComponent(mensaje)}`;
}
