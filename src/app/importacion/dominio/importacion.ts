import {
  DatosArchivo,
  Disponibilidad,
  formatearPrecio,
  MarcaDeProducto,
  precioParaApi,
} from '../../productos/dominio/producto';

/**
 * Importación asistida del catálogo en PDF (RF-PRO-01, RF-PRO-02, D-49, D-55).
 * Contrato: docs/contrato-api/productos-importacion.md. Esta capa no depende de Angular ni de
 * PrimeNG. Un borrador nunca es un producto: solo al aprobarlo el servidor crea el producto.
 */

export type EstadoBorrador = 'PENDIENTE' | 'APROBADO' | 'DESCARTADO';

export const ESTADOS_BORRADOR: readonly EstadoBorrador[] = ['PENDIENTE', 'APROBADO', 'DESCARTADO'];

const ETIQUETAS_ESTADO: Readonly<Record<EstadoBorrador, string>> = {
  PENDIENTE: 'Pendientes',
  APROBADO: 'Aprobados',
  DESCARTADO: 'Descartados',
};

export function etiquetaEstadoBorrador(estado: EstadoBorrador): string {
  return ETIQUETAS_ESTADO[estado];
}

export interface TotalesImportacion {
  readonly pendientes: number;
  readonly aprobados: number;
  readonly descartados: number;
  readonly conAdvertencias: number;
}

/** Recorte de las fotos del PDF en el servidor (D-64). */
export type EstadoFotos = 'PROCESANDO' | 'LISTA' | 'FALLIDA';

export interface Importacion {
  readonly id: string;
  readonly nombreArchivo: string;
  readonly marca: MarcaDeProducto;
  readonly paginas: number;
  readonly totales: TotalesImportacion;
  readonly creadaEn: string;
  /**
   * Estado del recorte de fotos (D-64). `null` o ausente: nunca se recortaron (Leonisa o una
   * importación anterior a D-64).
   */
  readonly estadoFotos?: EstadoFotos | null;
  /** Borradores con foto al terminar el recorte; `null` mientras no termine o si falló. */
  readonly fotosPropuestas?: number | null;
}

/** Foto propuesta de un borrador (D-64). `url` es relativa: se le antepone el origen de la API. */
export interface FotoBorrador {
  readonly url: string;
  /** Es la foto de su ficha (variante o tono, DEC-09): el panel avisa que se revise. */
  readonly heredada: boolean;
}

export interface Borrador {
  readonly id: string;
  readonly idImportacion: string;
  /** Página del PDF de donde salió el producto. */
  readonly pagina: number;
  readonly codigo: string | null;
  readonly nombre: string;
  readonly descripcion: string | null;
  /** Texto decimal `"37.00"`; nunca número de punto flotante. */
  readonly precio: string | null;
  readonly precioNormal: string | null;
  readonly marcaId: string;
  readonly disponibilidad: Disponibilidad;
  readonly estado: EstadoBorrador;
  /** Códigos del contrato; un código desconocido se trata como advertencia de revisión. */
  readonly advertencias: readonly string[];
  readonly idProducto: string | null;
  /**
   * Producto de la misma marca que se actualizará al aprobar (catálogos mensuales, D-57). Es
   * opcional: si la API no lo envía, la lista solo muestra el precio del borrador.
   */
  readonly productoExistente?: { readonly id: string; readonly nombre: string; readonly precio: string } | null;
  /** Foto propuesta desde el PDF (D-64); `null` o ausente si no tiene. */
  readonly foto?: FotoBorrador | null;
}

/** Precio actual del producto que el borrador actualizaría, o `null` si no aplica o es igual. */
export function precioActualDistinto(
  borrador: Pick<Borrador, 'precio' | 'productoExistente'>,
): string | null {
  const actual = borrador.productoExistente?.precio;
  if (actual === undefined || borrador.precio === null) {
    return null;
  }
  return precioParaApi(actual) === precioParaApi(borrador.precio) ? null : actual;
}

/** Cuerpo parcial de `PATCH /productos/importaciones/borradores/{id}` (nada admite `null`). */
export interface CambiosBorrador {
  readonly nombre?: string;
  readonly descripcion?: string;
  readonly precio?: string;
  readonly marcaId?: string;
  readonly disponibilidad?: Disponibilidad;
  /** Quita la foto propuesta (D-64). Solo `true`; solo en un borrador pendiente. */
  readonly quitarFoto?: true;
}

export interface ConsultaBorradores {
  /** Página (desde 1). */
  readonly pagina: number;
  readonly tamanio: number;
  /** El servidor usa `PENDIENTE` si se omite; el panel siempre lo envía. */
  readonly estado: EstadoBorrador;
  readonly conAdvertencias?: boolean;
  readonly busqueda?: string;
  /** Página del PDF. */
  readonly paginaPdf?: number;
}

export interface PaginaBorradores {
  readonly elementos: readonly Borrador[];
  readonly pagina: number;
  readonly tamanio: number;
  readonly total: number;
}

export const TAMANIO_PAGINA_BORRADORES = 50;
/** El servidor admite hasta 100 por página y hasta 100 ids por lote. */
export const TAMANIOS_PAGINA_BORRADORES: readonly number[] = [20, 50, 100];
export const MAXIMO_IDS_POR_LOTE = 100;

// ── Archivo PDF (D-55: un archivo, hasta 60 MB) ───────────────────────────────────────────

export const MAX_BYTES_PDF = 60 * 1024 * 1024;
export const MAX_MB_PDF = 60;

/**
 * `null` si el archivo parece un PDF de hasta 60 MB; si no, el mensaje para el Vendedor. Es solo una
 * comodidad: el servidor comprueba la firma real `%PDF-` (415), el peso (413) y el contenido (422).
 */
export function validarArchivoPdf(archivo: DatosArchivo): string | null {
  const extension = archivo.name.split('.').pop()?.toLowerCase() ?? '';
  const tipoValido = archivo.type === '' || archivo.type === 'application/pdf';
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

// ── Advertencias ────────────────────────────────────────────────────────────────────────

/** Pasos de la pantalla de importar, en el orden en que los ve el Vendedor (D-61). */
export const PASOS_IMPORTACION: readonly string[] = ['Elige la marca', 'Elige el PDF', 'Analizar'];

/** Minúsculas, sin tildes ni signos: «Catálogo L'Bel-C13.pdf» → «catalogolbelc13pdf». */
function claveDeTexto(texto: string): string {
  return texto
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
}

/**
 * Id de la marca que coincide con el nombre del archivo («Yanbal_C14.pdf» → Yanbal), o `null` si no
 * se reconoce ninguna o hay duda. Solo se consideran las marcas dadas (las activas): la sugerida es
 * aquella cuyo nombre («Yanbal», «Leonisa», «Avon», «Cyzone», «Ésika», «L'Bel»...) aparece en el
 * archivo, sin importar mayúsculas, tildes ni signos. Es solo una sugerencia: el Vendedor siempre
 * puede cambiarla.
 */
export function marcaSugeridaPorArchivo(
  nombreArchivo: string,
  marcas: readonly { readonly id: string; readonly nombre: string }[],
): string | null {
  const archivo = claveDeTexto(nombreArchivo.replace(/\.pdf$/i, ''));
  const coincidencias = marcas.filter((marca) => {
    const clave = claveDeTexto(marca.nombre);
    return clave.length >= 3 && archivo.includes(clave);
  });
  return coincidencias.length === 1 ? (coincidencias[0]?.id ?? null) : null;
}

/** Porcentaje entero de subida (0 a 100); sin total conocido, 0. */
export function porcentajeDeSubida(cargados: number, total: number | undefined): number {
  if (total === undefined || total <= 0) {
    return 0;
  }
  return Math.min(100, Math.max(0, Math.floor((cargados / total) * 100)));
}

export interface InfoAdvertencia {
  readonly etiqueta: string;
  readonly ayuda: string;
  /** Informativa: no exige revisar (`PRECIO_EN_OFERTA`, `VARIAS_REFERENCIAS`). */
  readonly informativa: boolean;
}

const ADVERTENCIAS: Readonly<Record<string, InfoAdvertencia>> = {
  SIN_PRECIO: {
    etiqueta: 'Sin precio',
    ayuda: 'No se encontró el precio. Escríbelo para poder aprobarlo.',
    informativa: false,
  },
  SIN_CODIGO: {
    etiqueta: 'Sin código',
    ayuda: 'No se reconoció el código del catálogo.',
    informativa: false,
  },
  NOMBRE_DUDOSO: {
    etiqueta: 'Nombre dudoso',
    ayuda: 'El nombre es muy corto, solo números o muy largo. Revísalo.',
    informativa: false,
  },
  CODIGO_REPETIDO: {
    etiqueta: 'Código repetido',
    ayuda: 'El mismo código aparece dos veces en el PDF.',
    informativa: false,
  },
  YA_IMPORTADO: {
    etiqueta: 'Ya importado',
    ayuda: 'Este código ya se aprobó en otra importación.',
    informativa: false,
  },
  PRECIO_HEREDADO: {
    etiqueta: 'Precio tomado de la ficha del catálogo. Confírmalo antes de aprobar',
    ayuda:
      'Este producto no traía su propio precio en el catálogo. Se usó el precio de la ficha del producto, que puede ser el de otro formato o de un set. Revisa la página del PDF y pulsa Confirmar precio o corrígelo',
    informativa: false,
  },
  PRECIO_EN_OFERTA: {
    etiqueta: 'Precio en oferta',
    ayuda: 'El catálogo trae un precio normal distinto del vigente.',
    informativa: true,
  },
  VARIAS_REFERENCIAS: {
    etiqueta: 'Varias referencias',
    ayuda: 'El producto tiene varias referencias; todas están en la descripción.',
    informativa: true,
  },
};

export function infoAdvertencia(codigo: string): InfoAdvertencia {
  return (
    ADVERTENCIAS[codigo] ?? {
      etiqueta: codigo,
      ayuda: 'Advertencia desconocida: revisa este borrador con cuidado.',
      informativa: false,
    }
  );
}

/** Advertencias que sí piden revisión (las informativas se muestran con otro estilo). */
export function advertenciasDeRevision(borrador: Pick<Borrador, 'advertencias'>): string[] {
  return borrador.advertencias.filter((codigo) => !infoAdvertencia(codigo).informativa);
}

export function advertenciasInformativas(borrador: Pick<Borrador, 'advertencias'>): string[] {
  return borrador.advertencias.filter((codigo) => infoAdvertencia(codigo).informativa);
}

/** Un borrador sin precio no se puede aprobar hasta que el Vendedor escriba uno válido. */
export function tieneSinPrecio(borrador: Pick<Borrador, 'precio' | 'advertencias'>): boolean {
  return borrador.precio === null || borrador.advertencias.includes('SIN_PRECIO');
}

/** Precio tomado de la ficha (perfil Yanbal): el Vendedor debe confirmarlo antes de aprobar. */
export function tienePrecioPorConfirmar(borrador: Pick<Borrador, 'advertencias'>): boolean {
  return borrador.advertencias.includes('PRECIO_HEREDADO');
}

/** Se puede confirmar el precio de un borrador pendiente que lo heredó y ya tiene uno. */
export function puedeConfirmarPrecio(
  borrador: Pick<Borrador, 'estado' | 'precio' | 'advertencias'>,
): boolean {
  return (
    borrador.estado === 'PENDIENTE' && borrador.precio !== null && tienePrecioPorConfirmar(borrador)
  );
}

/**
 * Cuerpo del PATCH que confirma el precio heredado: se envía el `precio` actual aunque sea el mismo
 * (contrato «Precio heredado de la ficha»). El texto es exacto, sin números de punto flotante.
 */
export function cambiosParaConfirmarPrecio(borrador: Pick<Borrador, 'precio'>): CambiosBorrador {
  if (borrador.precio === null) {
    throw new Error('Un borrador sin precio no se puede confirmar.');
  }
  return { precio: precioParaApi(borrador.precio) };
}

/**
 * Solo un borrador pendiente, con precio y sin precio por confirmar se puede aprobar (el servidor lo
 * vuelve a comprobar: `SIN_PRECIO`, `PRECIO_NO_CONFIRMADO`).
 */
export function puedeAprobar(
  borrador: Pick<Borrador, 'estado' | 'precio' | 'advertencias'>,
): boolean {
  return (
    borrador.estado === 'PENDIENTE' &&
    !tieneSinPrecio(borrador) &&
    !tienePrecioPorConfirmar(borrador)
  );
}

export function puedeEditar(borrador: Pick<Borrador, 'estado'>): boolean {
  return borrador.estado === 'PENDIENTE';
}

// ── Resumen de la importación ───────────────────────────────────────────────────────────

export function totalDeBorradores(totales: TotalesImportacion): number {
  return totales.pendientes + totales.aprobados + totales.descartados;
}

/** «Se encontraron 143 productos; 12 con advertencias.» */
export function resumenDeAnalisis(importacion: Pick<Importacion, 'totales'>): string {
  const total = totalDeBorradores(importacion.totales);
  const avisos = importacion.totales.conAdvertencias;
  const encontrados =
    total === 1 ? 'Se encontró 1 producto' : `Se encontraron ${total} productos`;
  const conAvisos = avisos === 1 ? '1 con advertencias' : `${avisos} con advertencias`;
  return `${encontrados}; ${conAvisos}.`;
}

/** Precio para la tabla: `$37.00`, o un guion si el borrador no tiene precio. */
export function precioDeBorrador(precio: string | null): string {
  return precio === null ? '—' : formatearPrecio(precio);
}

// ── Resultado de aprobar o descartar ────────────────────────────────────────────────────

export type ErrorDeBorrador =
  | 'SIN_PRECIO'
  | 'PRECIO_NO_CONFIRMADO'
  | 'MARCA_INACTIVA'
  | 'NO_PENDIENTE'
  | 'NO_ENCONTRADO';

export const ERROR_PRECIO_NO_CONFIRMADO: ErrorDeBorrador = 'PRECIO_NO_CONFIRMADO';

/** «1 borrador necesita confirmar el precio» / «3 borradores necesitan confirmar el precio». */
export function textoPorConfirmar(cantidad: number): string {
  return cantidad === 1
    ? '1 borrador necesita confirmar el precio'
    : `${cantidad} borradores necesitan confirmar el precio`;
}

export type ResultadoBorrador =
  | { readonly id: string; readonly estado: EstadoBorrador; readonly idProducto?: string | null }
  | { readonly id: string; readonly error: ErrorDeBorrador | string };

export interface ResumenLote {
  readonly correctos: readonly string[];
  readonly fallidos: readonly { readonly id: string; readonly error: string }[];
}

export function resumirLote(resultados: readonly ResultadoBorrador[]): ResumenLote {
  const correctos: string[] = [];
  const fallidos: { id: string; error: string }[] = [];
  for (const resultado of resultados) {
    if ('error' in resultado) {
      fallidos.push({ id: resultado.id, error: resultado.error });
    } else {
      correctos.push(resultado.id);
    }
  }
  return { correctos, fallidos };
}

const MENSAJES_ERROR_BORRADOR: Readonly<Record<string, string>> = {
  SIN_PRECIO: 'sin precio',
  PRECIO_NO_CONFIRMADO: 'con el precio sin confirmar',
  MARCA_INACTIVA: 'con la marca desactivada',
  NO_PENDIENTE: 'que ya no estaban pendientes',
  NO_ENCONTRADO: 'que ya no existen',
};

/**
 * Cuenta los fallidos por motivo: «2 sin precio, 1 con la marca desactivada». Un motivo que el
 * panel no conoce se agrupa como «por otro motivo».
 */
export function descripcionDeFallidos(fallidos: ResumenLote['fallidos']): string {
  const cuentas = new Map<string, number>();
  for (const { error } of fallidos) {
    const texto = MENSAJES_ERROR_BORRADOR[error] ?? 'por otro motivo';
    cuentas.set(texto, (cuentas.get(texto) ?? 0) + 1);
  }
  return [...cuentas].map(([texto, cantidad]) => `${cantidad} ${texto}`).join(', ');
}

// ── Edición de un borrador ──────────────────────────────────────────────────────────────

export interface FormularioBorrador {
  readonly nombre: string;
  readonly descripcion: string;
  readonly precio: string;
  readonly marcaId: string;
  readonly disponibilidad: Disponibilidad;
}

/**
 * Solo los campos que cambiaron. El precio se compara y se envía como texto exacto con 2
 * decimales; el servidor no admite `null`, así que un campo vacío que ya estaba vacío no se envía.
 */
export function cambiosDeBorrador(
  original: Borrador,
  formulario: FormularioBorrador,
): CambiosBorrador {
  const cambios: { -readonly [K in keyof CambiosBorrador]: CambiosBorrador[K] } = {};
  const nombre = formulario.nombre.trim();
  if (nombre !== original.nombre) {
    cambios.nombre = nombre;
  }
  if (formulario.descripcion !== (original.descripcion ?? '')) {
    cambios.descripcion = formulario.descripcion;
  }
  const precio = formulario.precio.trim();
  if (precio !== '') {
    const nuevo = precioParaApi(precio);
    if (original.precio === null || nuevo !== precioParaApi(original.precio)) {
      cambios.precio = nuevo;
    }
  }
  if (formulario.marcaId !== original.marcaId) {
    cambios.marcaId = formulario.marcaId;
  }
  if (formulario.disponibilidad !== original.disponibilidad) {
    cambios.disponibilidad = formulario.disponibilidad;
  }
  return cambios;
}

// ── Fotos propuestas desde el PDF (D-64) ─────────────────────────────────────────────────

/** Cada cuánto se vuelve a consultar la importación mientras se recortan las fotos. */
export const INTERVALO_SEGUIMIENTO_FOTOS_MS = 4000;

export const AVISO_FOTO_HEREDADA = 'Foto de la ficha: revisa que sea la de este tono';

export function fotosEnProceso(importacion: Pick<Importacion, 'estadoFotos'> | null): boolean {
  return importacion?.estadoFotos === 'PROCESANDO';
}

/**
 * Se ofrece «Recortar fotos» si el recorte falló o si una importación de Yanbal nunca se recortó
 * (anterior a D-64). Los catálogos de Leonisa no tienen fotos; el servidor lo vuelve a comprobar
 * (`SIN_FOTOS_PARA_PERFIL`).
 */
export function ofreceRecortarFotos(
  importacion: Pick<Importacion, 'estadoFotos' | 'marca'>,
): boolean {
  if (importacion.estadoFotos === 'FALLIDA') {
    return true;
  }
  const sinRecortar = importacion.estadoFotos === null || importacion.estadoFotos === undefined;
  return sinRecortar && claveDeTexto(importacion.marca.nombre).includes('yanbal');
}

/** «444 fotos propuestas» / «1 foto propuesta» / «Ninguna foto propuesta». */
export function textoFotosPropuestas(cantidad: number): string {
  if (cantidad === 0) {
    return 'Ninguna foto propuesta';
  }
  return cantidad === 1 ? '1 foto propuesta' : `${cantidad} fotos propuestas`;
}

/** Solo se quita la foto de un borrador pendiente que la tiene. */
export function puedeQuitarFoto(borrador: Pick<Borrador, 'estado' | 'foto'>): boolean {
  return borrador.estado === 'PENDIENTE' && Boolean(borrador.foto);
}

/** Respuesta de `POST …/borradores/aprobar`: resultado por borrador y fotos dadas a productos. */
export interface RespuestaAprobacion {
  readonly resultados: readonly ResultadoBorrador[];
  readonly fotosAsignadas: number;
}

/** Respuesta de `POST …/{id}/fotos/asignar`. */
export interface ResultadoAsignacionFotos {
  readonly asignadas: number;
  /** El producto ya tenía imágenes o la foto no se pudo usar. */
  readonly omitidas: number;
}

/** «Se asignaron 12 fotos a productos sin imagen; 3 ya tenían.» */
export function textoAsignacionFotos(resultado: ResultadoAsignacionFotos): string {
  const { asignadas, omitidas } = resultado;
  const principal =
    asignadas === 0
      ? 'No se asignó ninguna foto'
      : asignadas === 1
        ? 'Se asignó 1 foto a un producto sin imagen'
        : `Se asignaron ${asignadas} fotos a productos sin imagen`;
  if (omitidas === 0) {
    return `${principal}.`;
  }
  return `${principal}; ${omitidas === 1 ? '1 se omitió' : `${omitidas} se omitieron`} (el producto ya tenía imágenes).`;
}
