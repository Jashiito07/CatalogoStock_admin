import { LecturaCatalogo } from './codigo-catalogo';

/**
 * Catálogo en PDF de una marca (RF-CAT-01, D-65; docs/contrato-api/catalogos.md, «Modelo»).
 * El panel lo publica, lo lista, lo abre y lo elimina. El servidor lee sus códigos y precios en
 * segundo plano para el pedido por encargo (D-91): `lectura` dice cómo va.
 */

/** Como máximo hay un catálogo VIGENTE por marca; al publicar otro, el anterior se archiva. */
export type EstadoCatalogo = 'VIGENTE' | 'ARCHIVADO';

export const ESTADOS_CATALOGO: readonly EstadoCatalogo[] = ['VIGENTE', 'ARCHIVADO'];

/** Resumen de la marca que acompaña al catálogo. */
export interface MarcaCatalogo {
  readonly id: string;
  readonly nombre: string;
  readonly color: string;
  /** Texto con contraste ≥ 4.5:1 sobre `color`, calculado por el servidor (RNF-11). */
  readonly textoSobreColor: string;
}

export interface Catalogo {
  readonly id: string;
  /** 2 a 80 caracteres, por ejemplo «Campaña 12 · 2026». */
  readonly nombre: string;
  readonly marca: MarcaCatalogo;
  readonly tamanioBytes: number;
  readonly estado: EstadoCatalogo;
  /** Lectura del PDF para el índice de códigos (D-91). */
  readonly lectura: LecturaCatalogo;
  /** `/api/v1/catalogos/<id>/archivo` */
  readonly urlArchivo: string;
  readonly creadoEn: string;
  readonly archivadoEn: string | null;
}

// ── Nombre ──────────────────────────────────────────────────────────────────────────────

export const NOMBRE_MINIMO = 2;
export const NOMBRE_MAXIMO = 80;

/** `null` si el nombre (sin espacios a los lados) mide de 2 a 80 caracteres; si no, el mensaje. */
export function validarNombreCatalogo(nombre: string): string | null {
  const limpio = nombre.trim();
  if (limpio.length === 0) {
    return 'Escribe el nombre del catálogo, por ejemplo «Campaña 12 · 2026».';
  }
  if (limpio.length < NOMBRE_MINIMO) {
    return `El nombre debe tener al menos ${NOMBRE_MINIMO} caracteres.`;
  }
  if (limpio.length > NOMBRE_MAXIMO) {
    return `El nombre admite hasta ${NOMBRE_MAXIMO} caracteres.`;
  }
  return null;
}

// ── Archivo PDF (hasta 60 MB) ───────────────────────────────────────────────────────────

export const MAX_MB_PDF = 60;
export const MAX_BYTES_PDF = MAX_MB_PDF * 1024 * 1024;
export const TIPO_PDF = 'application/pdf';

/** Lo que el dominio necesita saber de un archivo elegido (compatible con `File`). */
export interface DatosArchivo {
  readonly name: string;
  readonly size: number;
  readonly type: string;
}

/**
 * `null` si el archivo parece un PDF de hasta 60 MB; si no, el mensaje para el Vendedor. Es solo
 * una comodidad: el servidor comprueba la firma real `%PDF-` (415) y el peso (413).
 */
export function validarArchivoPdf(archivo: DatosArchivo): string | null {
  const extension = archivo.name.split('.').pop()?.toLowerCase() ?? '';
  const tipoValido = archivo.type === '' || archivo.type === TIPO_PDF;
  if (extension !== 'pdf' || !tipoValido) {
    return `«${archivo.name}» no es un PDF. Elige el catálogo en formato PDF.`;
  }
  if (archivo.size === 0) {
    return `«${archivo.name}» está vacío.`;
  }
  if (archivo.size > MAX_BYTES_PDF) {
    return `«${archivo.name}» pesa más de ${MAX_MB_PDF} MB.`;
  }
  return null;
}

/** Tamaño en MB con un decimal («12.4 MB»); un archivo pequeño muestra al menos «0.1 MB». */
export function tamanioLegible(bytes: number): string {
  const megas = Math.max(0.1, Math.round((bytes / (1024 * 1024)) * 10) / 10);
  return `${megas.toFixed(1)} MB`;
}

/** Porcentaje entero (0 a 100) de una subida; sin total conocido devuelve 0. */
export function porcentajeDeSubida(cargados: number, total: number | undefined): number {
  if (total === undefined || total <= 0) {
    return 0;
  }
  return Math.min(100, Math.max(0, Math.floor((cargados / total) * 100)));
}

// ── Estado ──────────────────────────────────────────────────────────────────────────────

export function etiquetaEstadoCatalogo(estado: EstadoCatalogo): string {
  return estado === 'VIGENTE' ? 'Vigente' : 'Archivado';
}

/** Catálogo vigente de una marca, o `null` si la marca no tiene uno. */
export function vigenteDeMarca(
  catalogos: readonly Catalogo[],
  marcaId: string | null,
): Catalogo | null {
  if (marcaId === null) {
    return null;
  }
  return catalogos.find((c) => c.marca.id === marcaId && c.estado === 'VIGENTE') ?? null;
}
