import { informePrueba } from '../pruebas/dobles-informes';
import { comparar, etiquetaEntrega, mesesEntre, nombreMes, totalCobrado, totalPedidos } from './informe-ventas';

describe('Informe de ventas (D-200)', () => {
  it('nombra el mes en español', () => {
    expect(nombreMes('2026-01')).toBe('enero de 2026');
    expect(nombreMes('2026-12')).toBe('diciembre de 2026');
  });

  it('lista los meses del más nuevo al más viejo, también entre dos años', () => {
    expect(mesesEntre('2026-11', '2027-02')).toEqual(['2027-02', '2027-01', '2026-12', '2026-11']);
    expect(mesesEntre('2026-12', '2026-12')).toEqual(['2026-12']);
  });

  it('compara con el mes anterior; sin ventas antes no hay porcentaje', () => {
    expect(comparar(120, 100)).toEqual({ sentido: 'SUBE', diferencia: 20, porcentaje: 20 });
    expect(comparar(50, 100)).toEqual({ sentido: 'BAJA', diferencia: 50, porcentaje: 50 });
    expect(comparar(50, 0)).toEqual({ sentido: 'SUBE', diferencia: 50, porcentaje: null });
    expect(comparar(0, 0)).toEqual({ sentido: 'IGUAL', diferencia: 0, porcentaje: null });
  });

  it('suma el delivery solo en el total de los pedidos', () => {
    expect(totalPedidos(informePrueba().resumen)).toBe('70.50');
    expect(totalCobrado(informePrueba())).toBe('70.50');
  });

  it('los pedidos anteriores a las formas de entrega lo dicen', () => {
    expect(etiquetaEntrega('RETIRO')).toBe('Retiro en persona');
    expect(etiquetaEntrega(null)).toContain('anteriores');
  });
});
