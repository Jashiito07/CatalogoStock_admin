import { InformeVentas } from '../dominio/informe-ventas';

export function informePrueba(extra: Partial<InformeVentas> = {}): InformeVentas {
  return {
    mes: '2026-12',
    enCurso: true,
    primerMes: '2026-10',
    mesActual: '2026-12',
    resumen: { pedidos: 2, unidades: 3, productos: '69.00', premios: '0.00', ventas: '69.00', delivery: '1.50' },
    anterior: { mes: '2026-11', pedidos: 1, unidades: 4, productos: '50.00', premios: '0.00', ventas: '50.00', delivery: '0.00' },
    productos: [
      { nombre: 'Perfume & Loción <Osadía>', codigos: ['4683', '4684'], marca: 'Yanbal', unidades: 1, importe: '40.00' },
      { nombre: 'Labial', codigos: [], marca: null, unidades: 2, importe: '29.00' },
    ],
    marcas: [
      { marca: 'Yanbal', unidades: 1, importe: '40.00' },
      { marca: null, unidades: 2, importe: '29.00' },
    ],
    cobrado: { transferencia: '60.00', efectivo: '10.50' },
    entregas: [
      { tipo: 'DELIVERY', pedidos: 1 },
      { tipo: null, pedidos: 1 },
    ],
    ...extra,
  };
}
