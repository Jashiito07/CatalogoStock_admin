import { Mock } from 'vitest';

import { ApiCatalogos, NuevoCatalogo, VisorPdf } from '../aplicacion/puertos';
import { Catalogo } from '../dominio/catalogo';

export const ID_CATALOGO = 'c0a10000-0000-4000-8000-000000000001';

export function catalogoPrueba(parcial: Partial<Catalogo> = {}): Catalogo {
  const id = parcial.id ?? ID_CATALOGO;
  return {
    id,
    nombre: 'Campaña 12 · 2026',
    marca: { id: 'm1', nombre: 'Yanbal', color: '#FC5823', textoSobreColor: '#1E293B' },
    tamanioBytes: 12 * 1024 * 1024,
    estado: 'VIGENTE',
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
}

export function crearApiCatalogosFalsa(): ApiCatalogosFalsa {
  return {
    listar: vi.fn().mockResolvedValue([]),
    publicar: vi.fn(),
    descargar: vi.fn().mockResolvedValue(new Blob(['%PDF-1.7'], { type: 'application/pdf' })),
    eliminar: vi.fn().mockResolvedValue(undefined),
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
