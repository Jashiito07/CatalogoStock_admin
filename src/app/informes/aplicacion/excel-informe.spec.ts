import { crc32 } from '../dominio/libro-excel';
import { informePrueba } from '../pruebas/dobles-informes';
import { excelDelInforme, hojasDelInforme, nombreArchivo } from './excel-informe';

/** Lee el ZIP desde su índice final, como lo hace Excel, y comprueba el CRC de cada archivo. */
function abrir(zip: Uint8Array): Map<string, string> {
  const vista = new DataView(zip.buffer, zip.byteOffset, zip.byteLength);
  const fin = zip.length - 22;
  expect(vista.getUint32(fin, true)).toBe(0x06054b50);
  const archivos = new Map<string, string>();
  let p = vista.getUint32(fin + 16, true);
  for (let i = 0; i < vista.getUint16(fin + 10, true); i++) {
    expect(vista.getUint32(p, true)).toBe(0x02014b50);
    const largo = vista.getUint16(p + 28, true);
    const nombre = new TextDecoder().decode(zip.subarray(p + 46, p + 46 + largo));
    const local = vista.getUint32(p + 42, true);
    expect(vista.getUint32(local, true)).toBe(0x04034b50);
    const inicio = local + 30 + vista.getUint16(local + 26, true);
    const datos = zip.subarray(inicio, inicio + vista.getUint32(p + 24, true));
    expect(crc32(datos)).toBe(vista.getUint32(p + 16, true));
    archivos.set(nombre, new TextDecoder().decode(datos));
    p += 46 + largo;
  }
  return archivos;
}

describe('Excel del informe (D-200)', () => {
  it('calcula el CRC-32 estándar', () => {
    expect(crc32(new TextEncoder().encode('123456789'))).toBe(0xcbf43926);
  });

  it('crea un libro con sus tres hojas y XML válido', () => {
    const archivos = abrir(excelDelInforme(informePrueba()));
    expect([...archivos.keys()]).toEqual([
      '[Content_Types].xml', '_rels/.rels', 'xl/workbook.xml', 'xl/_rels/workbook.xml.rels', 'xl/styles.xml',
      'xl/worksheets/sheet1.xml', 'xl/worksheets/sheet2.xml', 'xl/worksheets/sheet3.xml',
    ]);
    for (const xml of archivos.values()) {
      expect(new DOMParser().parseFromString(xml, 'application/xml').querySelector('parsererror')).toBeNull();
    }
  });

  it('guarda el dinero como número exacto y los textos como texto, nunca como fórmula', () => {
    const [peligroso] = informePrueba().productos;
    const hoja = abrir(
      excelDelInforme(informePrueba({ productos: [{ ...peligroso, nombre: '=1+1\u0007 & <b>' }] })),
    ).get('xl/worksheets/sheet2.xml') as string;
    expect(hoja).toContain('<c r="E2" s="3"><v>40.00</v></c>');
    expect(hoja).toContain('t="inlineStr"><is><t xml:space="preserve">=1+1 &amp; &lt;b&gt;</t>');
    expect(hoja).not.toContain('<f>');
  });

  it('el resumen separa el delivery y compara con el mes anterior', () => {
    const [resumen] = hojasDelInforme(informePrueba());
    expect(resumen.filas).toContainEqual(['Delivery (aparte)', { tipo: 'dinero', valor: '1.50' }, { tipo: 'dinero', valor: '0.00' }]);
    expect(resumen.filas).toContainEqual(['Ventas de productos', { tipo: 'dinero', valor: '69.00' }, { tipo: 'dinero', valor: '50.00' }]);
    expect(nombreArchivo(informePrueba())).toBe('Ventas-2026-12');
  });
});
