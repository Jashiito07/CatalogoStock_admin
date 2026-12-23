import { Dinero } from '../../compartido/dominio/dinero';

/** Informe mensual de ventas (docs/contrato-api/informes.md, D-200). Los montos son texto decimal. */
export interface ResumenVentas {
  readonly pedidos: number;
  readonly unidades: number;
  readonly productos: string;
  readonly premios: string;
  readonly ventas: string;
  readonly delivery: string;
}

export interface ProductoVendido {
  readonly nombre: string;
  readonly codigos: readonly string[];
  readonly marca: string | null;
  readonly unidades: number;
  readonly importe: string;
}

export interface MarcaVendida {
  readonly marca: string | null;
  readonly unidades: number;
  readonly importe: string;
}

export interface InformeVentas {
  /** «2026-12». */
  readonly mes: string;
  readonly enCurso: boolean;
  readonly primerMes: string;
  readonly mesActual: string;
  readonly resumen: ResumenVentas;
  readonly anterior: ResumenVentas & { readonly mes: string };
  readonly productos: readonly ProductoVendido[];
  readonly marcas: readonly MarcaVendida[];
  readonly cobrado: { readonly transferencia: string; readonly efectivo: string };
  readonly entregas: readonly { readonly tipo: string | null; readonly pedidos: number }[];
}

export const SIN_MARCA = 'Sin marca registrada';

const MESES = [
  'enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre',
];

/** «2026-12» → «diciembre de 2026». */
export function nombreMes(mes: string): string {
  const [anio, numero] = mes.split('-');
  return `${MESES[Number(numero) - 1]} de ${anio}`;
}

export function conMayuscula(texto: string): string {
  return texto.charAt(0).toUpperCase() + texto.slice(1);
}

/** Todos los meses entre los dos, del más nuevo al más viejo. */
export function mesesEntre(primero: string, ultimo: string): string[] {
  const meses: string[] = [];
  let [anio, numero] = ultimo.split('-').map(Number);
  for (let mes = ultimo; mes >= primero; ) {
    meses.push(mes);
    numero -= 1;
    if (numero === 0) {
      numero = 12;
      anio -= 1;
    }
    mes = `${anio}-${String(numero).padStart(2, '0')}`;
  }
  return meses;
}

export interface Comparacion {
  readonly sentido: 'SUBE' | 'BAJA' | 'IGUAL';
  readonly diferencia: number;
  /** `null` si el mes anterior fue cero: no hay sobre qué calcularlo. */
  readonly porcentaje: number | null;
}

export function comparar(ahora: number, antes: number): Comparacion {
  const diferencia = Math.abs(ahora - antes);
  return {
    sentido: ahora === antes ? 'IGUAL' : ahora > antes ? 'SUBE' : 'BAJA',
    diferencia,
    porcentaje: antes === 0 ? null : Math.round((diferencia / antes) * 100),
  };
}

/** Lo que pagaron los clientes: productos y delivery (la encomienda va aparte, D-197). */
export function totalPedidos(resumen: ResumenVentas): string {
  return Dinero.desdeTexto(resumen.ventas).sumar(Dinero.desdeTexto(resumen.delivery)).aTexto();
}

export function totalCobrado({ cobrado }: InformeVentas): string {
  return Dinero.desdeTexto(cobrado.transferencia).sumar(Dinero.desdeTexto(cobrado.efectivo)).aTexto();
}

const ENTREGAS: Readonly<Record<string, string>> = {
  DELIVERY: 'Delivery',
  ENCOMIENDA: 'Encomienda',
  RETIRO: 'Retiro en persona',
};

export function etiquetaEntrega(tipo: string | null): string {
  return tipo === null ? 'Sin dato (pedidos anteriores)' : (ENTREGAS[tipo] ?? tipo);
}
