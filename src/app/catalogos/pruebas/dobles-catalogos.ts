import { Mock } from 'vitest';

import { ApiCatalogos, EstadoReplica, NuevoCatalogo, VisorPdf } from '../aplicacion/puertos';
import { CambioZona, IndicePaginas } from '../dominio/botones-revista';
import { Catalogo } from '../dominio/catalogo';
import { CambiosCodigo, CodigoCatalogo, IndiceCodigos } from '../dominio/codigo-catalogo';

export const ID_CATALOGO = 'c0a10000-0000-4000-8000-000000000001';

export function catalogoPrueba(parcial: Partial<Catalogo> = {}): Catalogo {
  const id = parcial.id ?? ID_CATALOGO;
  return {
    id,
    nombre: 'Campaña 12 · 2026',
    marca: { id: 'm1', nombre: 'Yanbal', color: '#FC5823', textoSobreColor: '#1E293B' },
    tamanioBytes: 12 * 1024 * 1024,
    estado: 'VIGENTE',
    lectura: { estado: 'LISTA', codigos: 3, sinPrecio: 1 },
    urlArchivo: `/api/v1/catalogos/${id}/archivo`,
    creadoEn: '2026-12-01T15:00:00Z',
    archivadoEn: null,
    ...parcial,
  };
}

/** Doble de `ApiCatalogos` con funciones de Vitest para comprobar las llamadas. */
export interface ApiCatalogosFalsa extends ApiCatalogos {
  listar: Mock<() => Promise<readonly Catalogo[]>>;
  publicar: Mock<
    (datos: NuevoCatalogo, alProgreso?: (porcentaje: number) => void) => Promise<Catalogo>
  >;
  descargar: Mock<(id: string) => Promise<Blob>>;
  eliminar: Mock<(id: string) => Promise<void>>;
  listarCodigos: Mock<(idCatalogo: string) => Promise<IndiceCodigos>>;
  corregirCodigo: Mock<
    (idCatalogo: string, idCodigo: string, cambios: CambiosCodigo) => Promise<CodigoCatalogo>
  >;
  listarPaginas: Mock<(idCatalogo: string) => Promise<IndicePaginas>>;
  imagenPagina: Mock<(url: string) => Promise<Blob>>;
  ajustarZonas: Mock<
    (idCatalogo: string, cambios: readonly CambioZona[]) => Promise<readonly CodigoCatalogo[]>
  >;
  ponerFoto: Mock<(idCatalogo: string, ids: readonly string[], archivo: File) => Promise<readonly CodigoCatalogo[]>>;
  quitarFoto: Mock<(idCatalogo: string, ids: readonly string[]) => Promise<readonly CodigoCatalogo[]>>;
  urlFoto: Mock<(ruta: string) => string>;
  estadoReplica: Mock<() => Promise<EstadoReplica>>;
}

/** D-119: índice de páginas LISTA, como `GET /catalogos/{id}/paginas`. */
export function indicePaginasPrueba(total: number): IndicePaginas {
  const base = `/api/v1/catalogos/${ID_CATALOGO}/paginas`;
  return {
    estado: 'LISTA',
    total,
    paginas: Array.from({ length: total }, (_, i) => ({
      numero: i + 1,
      url: `${base}/${i + 1}`,
      urlMiniatura: `${base}/${i + 1}?tamanio=miniatura`,
    })),
  };
}

export function codigoPrueba(parcial: Partial<CodigoCatalogo> = {}): CodigoCatalogo {
  return {
    id: 'k0000000-0000-4000-8000-000000000001',
    codigo: '2037',
    nombre: 'Ohm Now Parfum',
    precio: '39.00',
    precioNormal: '78.00',
    pagina: 127,
    advertencias: ['PRECIO_EN_OFERTA'],
    corregido: false,
    ...parcial,
  };
}

export function indicePrueba(elementos: readonly CodigoCatalogo[]): IndiceCodigos {
  return {
    catalogo: { id: ID_CATALOGO, marcaId: 'm1', estadoLectura: 'LISTA' },
    elementos,
  };
}

export function crearApiCatalogosFalsa(): ApiCatalogosFalsa {
  return {
    listar: vi.fn().mockResolvedValue([]),
    publicar: vi.fn(),
    descargar: vi.fn().mockResolvedValue(new Blob(['%PDF-1.7'], { type: 'application/pdf' })),
    eliminar: vi.fn().mockResolvedValue(undefined),
    listarCodigos: vi.fn().mockResolvedValue(indicePrueba([])),
    corregirCodigo: vi.fn(),
    listarPaginas: vi.fn().mockResolvedValue(indicePaginasPrueba(3)),
    imagenPagina: vi.fn(async (url: string) => new Blob([url], { type: 'image/webp' })),
    ajustarZonas: vi.fn(),
    ponerFoto: vi.fn(),
    quitarFoto: vi.fn(),
    urlFoto: vi.fn((ruta: string) => ruta),
    estadoReplica: vi.fn().mockResolvedValue({ activa: false, pendientes: 0, ultimoEnvio: null, problema: null }),
  } as unknown as ApiCatalogosFalsa;
}

/** Visor que ejecuta la descarga, sin abrir pestañas. */
export interface VisorPdfFalso extends VisorPdf {
  abrir: Mock<(descargar: () => Promise<Blob>) => Promise<void>>;
}

export function crearVisorFalso(): VisorPdfFalso {
  return {
    abrir: vi.fn(async (descargar: () => Promise<Blob>) => {
      await descargar();
    }),
  } as unknown as VisorPdfFalso;
}

export function pdfPrueba(nombre = 'campania-12.pdf', tamano = 1000, tipo = 'application/pdf'): File {
  const archivo = new File(['%PDF-1.7'], nombre, { type: tipo });
  // El peso real no importa en las pruebas: se simula el tamaño que se quiere validar.
  Object.defineProperty(archivo, 'size', { value: tamano });
  return archivo;
}
