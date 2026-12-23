/**
 * Escribe un archivo de Excel (.xlsx) sin librerías. Un .xlsx es un ZIP con archivos XML: aquí se
 * arma ese ZIP sin comprimir. Solo textos y números; los textos nunca se guardan como fórmula.
 */
export type Celda =
  | string
  | { readonly tipo: 'titulo' | 'encabezado'; readonly texto: string }
  /** `valor` es el texto decimal de la API («12.50»): se copia igual, sin pasar por decimales flotantes. */
  | { readonly tipo: 'dinero'; readonly valor: string }
  | { readonly tipo: 'numero'; readonly valor: number };

export interface Hoja {
  readonly nombre: string;
  /** Ancho de cada columna, en caracteres. */
  readonly anchos: readonly number[];
  readonly filas: readonly (readonly Celda[])[];
}

/** Posición de cada formato en `ESTILOS`. */
const FORMATO = { titulo: 1, encabezado: 2, dinero: 3, numero: 4 } as const;

const XML = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
const PRINCIPAL = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
const RELACIONES = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const PAQUETE = 'http://schemas.openxmlformats.org/package/2006';
const TIPO = 'application/vnd.openxmlformats-officedocument.spreadsheetml';

const ESTILOS =
  `${XML}<styleSheet xmlns="${PRINCIPAL}">` +
  '<numFmts count="1"><numFmt numFmtId="164" formatCode="&quot;$&quot;#,##0.00"/></numFmts>' +
  '<fonts count="3"><font><sz val="11"/><name val="Calibri"/></font>' +
  '<font><b/><sz val="14"/><name val="Calibri"/></font>' +
  '<font><b/><sz val="11"/><name val="Calibri"/></font></fonts>' +
  '<fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill>' +
  '<fill><patternFill patternType="solid"><fgColor rgb="FFDBEAFE"/></patternFill></fill></fills>' +
  '<borders count="1"><border/></borders>' +
  '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>' +
  '<cellXfs count="5"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>' +
  '<xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/>' +
  '<xf numFmtId="0" fontId="2" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"/>' +
  '<xf numFmtId="164" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>' +
  '<xf numFmtId="3" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/></cellXfs></styleSheet>';

function escapar(texto: string): string {
  return (
    texto
      // XML no admite caracteres de control.
      // eslint-disable-next-line no-control-regex
      .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g, '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
  );
}

function celdaXml(celda: Celda, columna: number, fila: number): string {
  // Los informes usan pocas columnas: siempre de la A a la Z.
  const referencia = `${String.fromCharCode(65 + columna)}${fila}`;
  if (typeof celda !== 'string' && 'valor' in celda) {
    return `<c r="${referencia}" s="${FORMATO[celda.tipo]}"><v>${celda.valor}</v></c>`;
  }
  const [estilo, texto] = typeof celda === 'string' ? [0, celda] : [FORMATO[celda.tipo], celda.texto];
  return `<c r="${referencia}" s="${estilo}" t="inlineStr"><is><t xml:space="preserve">${escapar(texto)}</t></is></c>`;
}

function hojaXml({ anchos, filas }: Hoja): string {
  const columnas = anchos.map((a, i) => `<col min="${i + 1}" max="${i + 1}" width="${a}" customWidth="1"/>`).join('');
  const datos = filas
    .map((celdas, i) => `<row r="${i + 1}">${celdas.map((c, j) => celdaXml(c, j, i + 1)).join('')}</row>`)
    .join('');
  return `${XML}<worksheet xmlns="${PRINCIPAL}"><cols>${columnas}</cols><sheetData>${datos}</sheetData></worksheet>`;
}

export function crearLibro(hojas: readonly Hoja[]): Uint8Array<ArrayBuffer> {
  const numeros = hojas.map((_, i) => i + 1);
  return comprimir([
    [
      '[Content_Types].xml',
      `${XML}<Types xmlns="${PAQUETE}/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>` +
        `<Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="${TIPO}.sheet.main+xml"/>` +
        `<Override PartName="/xl/styles.xml" ContentType="${TIPO}.styles+xml"/>` +
        numeros.map((n) => `<Override PartName="/xl/worksheets/sheet${n}.xml" ContentType="${TIPO}.worksheet+xml"/>`).join('') +
        '</Types>',
    ],
    [
      '_rels/.rels',
      `${XML}<Relationships xmlns="${PAQUETE}/relationships"><Relationship Id="rId1" Type="${RELACIONES}/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
    ],
    [
      'xl/workbook.xml',
      `${XML}<workbook xmlns="${PRINCIPAL}" xmlns:r="${RELACIONES}"><sheets>` +
        hojas.map((h, i) => `<sheet name="${escapar(h.nombre)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('') +
        '</sheets></workbook>',
    ],
    [
      'xl/_rels/workbook.xml.rels',
      `${XML}<Relationships xmlns="${PAQUETE}/relationships">` +
        numeros.map((n) => `<Relationship Id="rId${n}" Type="${RELACIONES}/worksheet" Target="worksheets/sheet${n}.xml"/>`).join('') +
        `<Relationship Id="rId${hojas.length + 1}" Type="${RELACIONES}/styles" Target="styles.xml"/></Relationships>`,
    ],
    ['xl/styles.xml', ESTILOS],
    ...hojas.map((h, i): [string, string] => [`xl/worksheets/sheet${i + 1}.xml`, hojaXml(h)]),
  ]);
}

const TABLA_CRC = Uint32Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let i = 0; i < 8; i++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c;
});

export function crc32(datos: Uint8Array): number {
  let crc = 0xffffffff;
  for (const byte of datos) crc = TABLA_CRC[(crc ^ byte) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

/** 1 de enero de 1980, la fecha más antigua del formato: el archivo no depende del reloj. */
const FECHA_ZIP = 0x0021;

/** Junta los archivos en un ZIP sin comprimir (método 0). */
function comprimir(archivos: readonly (readonly [nombre: string, contenido: string])[]): Uint8Array<ArrayBuffer> {
  const texto = new TextEncoder();
  const partes: Uint8Array[] = [];
  const indice: Uint8Array[] = [];
  let posicion = 0;

  for (const [nombre, contenido] of archivos) {
    const ruta = texto.encode(nombre);
    const datos = texto.encode(contenido);
    // Versión 2.0, nombres en UTF-8, sin comprimir, hora, fecha, CRC, tamaños y largo del nombre.
    const comunes = new DataView(new ArrayBuffer(26));
    comunes.setUint16(0, 20, true);
    comunes.setUint16(2, 0x0800, true);
    comunes.setUint16(8, FECHA_ZIP, true);
    comunes.setUint32(10, crc32(datos), true);
    comunes.setUint32(14, datos.length, true);
    comunes.setUint32(18, datos.length, true);
    comunes.setUint16(22, ruta.length, true);
    const cabecera = new Uint8Array(comunes.buffer);

    const final = new DataView(new ArrayBuffer(14));
    final.setUint32(10, posicion, true);
    partes.push(Uint8Array.of(0x50, 0x4b, 3, 4), cabecera, ruta, datos);
    indice.push(Uint8Array.of(0x50, 0x4b, 1, 2, 20, 0), cabecera, new Uint8Array(final.buffer), ruta);
    posicion += 4 + cabecera.length + ruta.length + datos.length;
  }

  const fin = new DataView(new ArrayBuffer(22));
  fin.setUint32(0, 0x06054b50, true);
  fin.setUint16(8, archivos.length, true);
  fin.setUint16(10, archivos.length, true);
  fin.setUint32(12, indice.reduce((suma, p) => suma + p.length, 0), true);
  fin.setUint32(16, posicion, true);

  const todas = [...partes, ...indice, new Uint8Array(fin.buffer)];
  const zip = new Uint8Array(todas.reduce((suma, p) => suma + p.length, 0));
  let desde = 0;
  for (const parte of todas) {
    zip.set(parte, desde);
    desde += parte.length;
  }
  return zip;
}
