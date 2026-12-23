import {
  conMayuscula,
  etiquetaEntrega,
  InformeVentas,
  nombreMes,
  SIN_MARCA,
  totalCobrado,
  totalPedidos,
} from '../dominio/informe-ventas';
import { Celda, crearLibro, Hoja } from '../dominio/libro-excel';

export const TIPO_EXCEL = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

export function nombreArchivo(informe: InformeVentas): string {
  return `Ventas-${informe.mes}`;
}

const dinero = (valor: string): Celda => ({ tipo: 'dinero', valor });
const numero = (valor: number): Celda => ({ tipo: 'numero', valor });
const encabezados = (...textos: string[]): Celda[] => textos.map((texto) => ({ tipo: 'encabezado', texto }));

export function hojasDelInforme(informe: InformeVentas): Hoja[] {
  const { resumen, anterior, cobrado } = informe;
  const mes = conMayuscula(nombreMes(informe.mes));
  return [
    {
      nombre: 'Resumen',
      anchos: [38, 22, 22],
      filas: [
        [{ tipo: 'titulo', texto: `Ventas de ${nombreMes(informe.mes)}` }],
        [informe.enCurso ? 'El mes todavía no termina: estos números pueden cambiar.' : 'Mes completo.'],
        [],
        encabezados('Resumen', mes, conMayuscula(nombreMes(anterior.mes))),
        ['Productos vendidos', dinero(resumen.productos), dinero(anterior.productos)],
        ['Premios de fidelidad (se restan)', dinero(resumen.premios), dinero(anterior.premios)],
        ['Ventas de productos', dinero(resumen.ventas), dinero(anterior.ventas)],
        ['Delivery (aparte)', dinero(resumen.delivery), dinero(anterior.delivery)],
        ['Ventas y delivery', dinero(totalPedidos(resumen)), dinero(totalPedidos(anterior))],
        ['Pedidos entregados', numero(resumen.pedidos), numero(anterior.pedidos)],
        ['Unidades', numero(resumen.unidades), numero(anterior.unidades)],
        [],
        encabezados('Forma de pago', mes),
        ['Transferencia', dinero(cobrado.transferencia)],
        ['Efectivo', dinero(cobrado.efectivo)],
        ['Total cobrado', dinero(totalCobrado(informe))],
        [],
        encabezados('Forma de entrega', 'Pedidos'),
        ...informe.entregas.map((e): Celda[] => [etiquetaEntrega(e.tipo), numero(e.pedidos)]),
      ],
    },
    {
      nombre: 'Productos',
      anchos: [48, 18, 24, 12, 14],
      filas: [
        encabezados('Producto', 'Código', 'Marca', 'Unidades', 'Dinero'),
        ...informe.productos.map((p): Celda[] => [
          p.nombre,
          p.codigos.join(' + '),
          p.marca ?? SIN_MARCA,
          numero(p.unidades),
          dinero(p.importe),
        ]),
      ],
    },
    {
      nombre: 'Marcas',
      anchos: [28, 12, 14],
      filas: [
        encabezados('Marca', 'Unidades', 'Dinero'),
        ...informe.marcas.map((m): Celda[] => [m.marca ?? SIN_MARCA, numero(m.unidades), dinero(m.importe)]),
      ],
    },
  ];
}

export function excelDelInforme(informe: InformeVentas): Uint8Array<ArrayBuffer> {
  return crearLibro(hojasDelInforme(informe));
}
