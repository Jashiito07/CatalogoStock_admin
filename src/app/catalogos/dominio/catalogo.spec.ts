import { catalogoPrueba } from '../pruebas/dobles-catalogos';
import {
  etiquetaEstadoCatalogo,
  MAX_BYTES_PDF,
  porcentajeDeSubida,
  tamanioLegible,
  validarArchivoPdf,
  validarNombreCatalogo,
  vigenteDeMarca,
} from './catalogo';

function archivo(name: string, size: number, type: string) {
  return { name, size, type };
}

describe('Catálogo (RF-CAT-01, D-65)', () => {
  describe('validarNombreCatalogo: 2 a 80 caracteres', () => {
    it('acepta un nombre válido, sin contar los espacios de los lados', () => {
      expect(validarNombreCatalogo('Campaña 12 · 2026')).toBeNull();
      expect(validarNombreCatalogo('  C1  ')).toBeNull();
      expect(validarNombreCatalogo('x'.repeat(80))).toBeNull();
    });

    it('rechaza vacío, menos de 2 y más de 80 caracteres', () => {
      expect(validarNombreCatalogo('   ')).toContain('Escribe el nombre');
      expect(validarNombreCatalogo(' a ')).toContain('al menos 2');
      expect(validarNombreCatalogo('x'.repeat(81))).toContain('hasta 80');
    });
  });

  describe('validarArchivoPdf: un PDF de hasta 60 MB', () => {
    it('acepta un PDF (también sin tipo, como algunos teléfonos) hasta el límite exacto', () => {
      expect(validarArchivoPdf(archivo('c.pdf', 1000, 'application/pdf'))).toBeNull();
      expect(validarArchivoPdf(archivo('C.PDF', 1000, ''))).toBeNull();
      expect(validarArchivoPdf(archivo('c.pdf', MAX_BYTES_PDF, 'application/pdf'))).toBeNull();
    });

    it('rechaza otra extensión u otro tipo, un archivo vacío y uno de más de 60 MB', () => {
      expect(validarArchivoPdf(archivo('c.docx', 10, 'application/pdf'))).toContain('no es un PDF');
      expect(validarArchivoPdf(archivo('c.pdf', 10, 'image/png'))).toContain('no es un PDF');
      expect(validarArchivoPdf(archivo('c.pdf', 0, 'application/pdf'))).toContain('vacío');
      expect(validarArchivoPdf(archivo('c.pdf', MAX_BYTES_PDF + 1, 'application/pdf'))).toContain(
        'más de 60 MB',
      );
    });
  });

  it('tamanioLegible muestra MB con un decimal y al menos 0.1 MB', () => {
    expect(tamanioLegible(12 * 1024 * 1024)).toBe('12.0 MB');
    expect(tamanioLegible(1.25 * 1024 * 1024)).toBe('1.3 MB');
    expect(tamanioLegible(2048)).toBe('0.1 MB');
  });

  it('porcentajeDeSubida da un entero entre 0 y 100, y 0 sin total', () => {
    expect(porcentajeDeSubida(50, 200)).toBe(25);
    expect(porcentajeDeSubida(300, 200)).toBe(100);
    expect(porcentajeDeSubida(10, undefined)).toBe(0);
    expect(porcentajeDeSubida(10, 0)).toBe(0);
  });

  it('etiquetaEstadoCatalogo', () => {
    expect(etiquetaEstadoCatalogo('VIGENTE')).toBe('Vigente');
    expect(etiquetaEstadoCatalogo('ARCHIVADO')).toBe('Archivado');
  });

  it('vigenteDeMarca encuentra solo el VIGENTE de esa marca', () => {
    const vigente = catalogoPrueba({ id: 'c1' });
    const archivado = catalogoPrueba({ id: 'c2', estado: 'ARCHIVADO' });
    const otraMarca = catalogoPrueba({
      id: 'c3',
      marca: { id: 'm2', nombre: 'Avon', color: '#FF2469', textoSobreColor: '#0F172A' },
    });
    const lista = [archivado, otraMarca, vigente];
    expect(vigenteDeMarca(lista, 'm1')).toBe(vigente);
    expect(vigenteDeMarca(lista, 'm2')).toBe(otraMarca);
    expect(vigenteDeMarca([archivado], 'm1')).toBeNull();
    expect(vigenteDeMarca(lista, null)).toBeNull();
  });
});
