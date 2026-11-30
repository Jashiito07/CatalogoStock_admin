import { borradorPrueba, importacionPrueba } from '../pruebas/dobles-importacion';
import {
  fotosEnProceso,
  ofreceRecortarFotos,
  puedeQuitarFoto,
  textoAsignacionFotos,
  textoFotosPropuestas,
} from './importacion';

const FOTO = { url: '/api/v1/importaciones/fotos/x.jpg', heredada: false };

describe('Fotos propuestas desde el PDF (D-64)', () => {
  it('fotosEnProceso solo con PROCESANDO', () => {
    expect(fotosEnProceso(importacionPrueba({ estadoFotos: 'PROCESANDO' }))).toBe(true);
    expect(fotosEnProceso(importacionPrueba({ estadoFotos: 'LISTA' }))).toBe(false);
    expect(fotosEnProceso(importacionPrueba())).toBe(false);
    expect(fotosEnProceso(null)).toBe(false);
  });

  it('«Recortar fotos» se ofrece si falló o si una importación de Yanbal nunca se recortó', () => {
    expect(ofreceRecortarFotos(importacionPrueba({ estadoFotos: 'FALLIDA' }))).toBe(true);
    // Importación anterior a D-64 (como el C12 archivado): sin estado.
    expect(ofreceRecortarFotos(importacionPrueba({ estadoFotos: null }))).toBe(true);
    expect(ofreceRecortarFotos(importacionPrueba())).toBe(true);
    expect(ofreceRecortarFotos(importacionPrueba({ estadoFotos: 'LISTA' }))).toBe(false);
    expect(ofreceRecortarFotos(importacionPrueba({ estadoFotos: 'PROCESANDO' }))).toBe(false);
  });

  it('una importación de Leonisa sin recortar no ofrece fotos (no las tiene)', () => {
    const leonisa = importacionPrueba({
      estadoFotos: null,
      marca: { ...importacionPrueba().marca, nombre: 'Leonisa' },
    });
    expect(ofreceRecortarFotos(leonisa)).toBe(false);
    // Si el recorte falló, se ofrece igual: el servidor responde SIN_FOTOS_PARA_PERFIL.
    expect(ofreceRecortarFotos({ ...leonisa, estadoFotos: 'FALLIDA' })).toBe(true);
  });

  it('textoFotosPropuestas en singular, plural y cero', () => {
    expect(textoFotosPropuestas(0)).toBe('Ninguna foto propuesta');
    expect(textoFotosPropuestas(1)).toBe('1 foto propuesta');
    expect(textoFotosPropuestas(444)).toBe('444 fotos propuestas');
  });

  it('solo se quita la foto de un borrador pendiente que la tiene', () => {
    expect(puedeQuitarFoto(borradorPrueba('a', { foto: FOTO }))).toBe(true);
    expect(puedeQuitarFoto(borradorPrueba('a', { foto: null }))).toBe(false);
    expect(puedeQuitarFoto(borradorPrueba('a'))).toBe(false);
    expect(puedeQuitarFoto(borradorPrueba('a', { foto: FOTO, estado: 'APROBADO' }))).toBe(false);
  });

  it('textoAsignacionFotos resume asignadas y omitidas', () => {
    expect(textoAsignacionFotos({ asignadas: 0, omitidas: 0 })).toBe('No se asignó ninguna foto.');
    expect(textoAsignacionFotos({ asignadas: 1, omitidas: 0 })).toBe(
      'Se asignó 1 foto a un producto sin imagen.',
    );
    expect(textoAsignacionFotos({ asignadas: 12, omitidas: 3 })).toBe(
      'Se asignaron 12 fotos a productos sin imagen; 3 se omitieron (el producto ya tenía imágenes).',
    );
    expect(textoAsignacionFotos({ asignadas: 0, omitidas: 1 })).toContain('1 se omitió');
  });
});
