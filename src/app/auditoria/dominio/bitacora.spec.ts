import {
  ACCIONES_AUDITORIA,
  construirConsultaBitacora,
  describirDetalle,
  describirUsuario,
  diaCalendarioDe,
  ErrorFiltrosBitacora,
  etiquetaAccion,
  etiquetaEntidad,
  finDelDiaEcuador,
  gravedadAccion,
  inicioDelDiaEcuador,
  MENSAJE_RANGO_FECHAS_INVALIDO,
  paginaDesdeIndice,
} from './bitacora';

/** Mismo patrón con el que la API valida `desde` y `hasta` (D-31). */
const PATRON_FECHA_CON_ZONA =
  /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d{1,3})?)?(?:Z|[+-]\d{2}:\d{2})$/;

describe('Bitácora: filtros de fecha (RF-USU-04, D-31)', () => {
  const dia5 = { anio: 2026, mes: 11, dia: 5 };

  it('desde = inicio del día y hasta = fin del día, con hora y zona -05:00', () => {
    expect(inicioDelDiaEcuador(dia5)).toBe('2026-11-05T00:00:00.000-05:00');
    expect(finDelDiaEcuador(dia5)).toBe('2026-11-05T23:59:59.999-05:00');
    expect(inicioDelDiaEcuador(dia5)).toMatch(PATRON_FECHA_CON_ZONA);
    expect(finDelDiaEcuador(dia5)).toMatch(PATRON_FECHA_CON_ZONA);
  });

  it('el instante «desde» equivale a las 05:00 UTC del mismo día', () => {
    expect(new Date(inicioDelDiaEcuador(dia5)).toISOString()).toBe('2026-11-05T05:00:00.000Z');
    expect(new Date(finDelDiaEcuador(dia5)).toISOString()).toBe('2026-11-06T04:59:59.999Z');
  });

  it('toma el día que muestra el selector de fecha, sin importar la hora', () => {
    expect(diaCalendarioDe(new Date(2026, 0, 9, 23, 30))).toEqual({ anio: 2026, mes: 1, dia: 9 });
  });

  it('construye la consulta con paginación, acción, usuario y fechas', () => {
    expect(
      construirConsultaBitacora(
        {
          accion: 'SESION_FALLIDA',
          desde: { anio: 2026, mes: 11, dia: 1 },
          hasta: dia5,
          idUsuario: '6f1c0000-0000-4000-8000-000000000000',
        },
        2,
        50,
      ),
    ).toEqual({
      pagina: 2,
      tamanio: 50,
      accion: 'SESION_FALLIDA',
      idUsuario: '6f1c0000-0000-4000-8000-000000000000',
      desde: '2026-11-01T00:00:00.000-05:00',
      hasta: '2026-11-05T23:59:59.999-05:00',
    });
  });

  it('omite los filtros vacíos', () => {
    expect(
      construirConsultaBitacora({ accion: null, desde: null, hasta: null, idUsuario: null }, 1, 20),
    ).toEqual({ pagina: 1, tamanio: 20 });
  });

  it('acepta el mismo día como desde y hasta', () => {
    const consulta = construirConsultaBitacora({ desde: dia5, hasta: dia5 }, 1, 20);
    expect(consulta.desde).toBe('2026-11-05T00:00:00.000-05:00');
    expect(consulta.hasta).toBe('2026-11-05T23:59:59.999-05:00');
  });

  it('rechaza «hasta» anterior a «desde» sin llamar a la API', () => {
    expect(() =>
      construirConsultaBitacora({ desde: dia5, hasta: { anio: 2026, mes: 11, dia: 4 } }, 1, 20),
    ).toThrow(new ErrorFiltrosBitacora(MENSAJE_RANGO_FECHAS_INVALIDO));
  });

  it.each([
    [0, 20],
    [1, 0],
    [1, 101],
    [1.5, 20],
  ])('rechaza la paginación fuera del contrato (pagina %s, tamanio %s)', (pagina, tamanio) => {
    expect(() => construirConsultaBitacora({}, pagina, tamanio)).toThrow(ErrorFiltrosBitacora);
  });

  it('calcula la página desde el primer índice de la tabla', () => {
    expect(paginaDesdeIndice(0, 20)).toBe(1);
    expect(paginaDesdeIndice(40, 20)).toBe(3);
    expect(paginaDesdeIndice(50, 50)).toBe(2);
  });
});

describe('Bitácora: presentación de los registros', () => {
  it('traduce las acciones del catálogo y deja visibles las desconocidas', () => {
    expect(etiquetaAccion('SESION_INICIADA')).toBe('Sesión iniciada');
    expect(etiquetaAccion('ACCESO_DENEGADO')).toBe('Acceso denegado');
    expect(etiquetaAccion('ACCION_FUTURA')).toBe('ACCION_FUTURA');
    expect(gravedadAccion('SESION_FALLIDA')).toBe('alerta');
    expect(gravedadAccion('ACCION_FUTURA')).toBe('neutral');
  });

  it('traduce la entidad', () => {
    expect(etiquetaEntidad('SESION')).toBe('Sesión');
    expect(etiquetaEntidad(null)).toBe('—');
  });

  it('usuario null → «No identificado», sin filtro', () => {
    expect(describirUsuario(null)).toEqual({
      nombre: 'No identificado',
      rol: null,
      identificado: false,
      filtrable: false,
      eliminada: false,
    });
  });

  it('D-30: usuario eliminado (rol null) → «Usuario eliminado», filtrable por su id', () => {
    expect(describirUsuario({ id: 'u-1', nombre: 'Usuario eliminado', rol: null })).toEqual({
      nombre: 'Usuario eliminado',
      rol: null,
      identificado: false,
      filtrable: true,
      eliminada: true,
    });
  });

  it('usuario con rol → nombre y rol en español', () => {
    expect(describirUsuario({ id: 'u-2', nombre: 'María Zambrano', rol: 'CLIENTE' })).toEqual({
      nombre: 'María Zambrano',
      rol: 'Cliente',
      identificado: true,
      filtrable: true,
      eliminada: false,
    });
  });

  it('describe el detalle de un ingreso fallido (D-20) y de un acceso denegado', () => {
    expect(
      describirDetalle({ correo: 'intento@correo.com', canal: 'PANEL', motivo: 'ROL_NO_PERMITIDO' }),
    ).toEqual([
      { etiqueta: 'Correo intentado', valor: 'intento@correo.com' },
      { etiqueta: 'Canal', valor: 'Panel web' },
      { etiqueta: 'Motivo', valor: 'Rol no permitido en ese canal' },
    ]);
    expect(describirDetalle({ familiaRevocada: true, otro: null })).toEqual([
      { etiqueta: 'Sesiones revocadas', valor: 'Sí' },
      { etiqueta: 'otro', valor: '—' },
    ]);
    expect(describirDetalle({})).toEqual([]);
  });
});

describe('Bitácora: acciones de recuperación y cambio de clave (RF-USU-05, D-39)', () => {
  it.each([
    ['CODIGO_RECUPERACION_GENERADO', 'Código de recuperación generado', 'neutral'],
    ['CLAVE_RESTABLECIDA', 'Clave restablecida', 'exito'],
    ['RECUPERACION_FALLIDA', 'Recuperación de clave fallida', 'alerta'],
    ['CLAVE_CAMBIADA', 'Clave cambiada', 'exito'],
  ])('%s tiene etiqueta en español y gravedad', (accion, etiqueta, gravedad) => {
    expect(etiquetaAccion(accion)).toBe(etiqueta);
    expect(gravedadAccion(accion)).toBe(gravedad);
  });

  it('el vencimiento del código se muestra en hora de Ecuador (nunca el código)', () => {
    expect(describirDetalle({ venceEn: '2026-11-09T15:30:00Z' })).toEqual([
      { etiqueta: 'Vence', valor: '09/11/2026 10:30' },
    ]);
  });

  it('describe el origen, las sesiones cerradas y los motivos internos', () => {
    expect(describirDetalle({ origen: 'CODIGO_VENDEDOR', sesionesRevocadas: 2 })).toEqual([
      { etiqueta: 'Origen', valor: 'Código del vendedor' },
      { etiqueta: 'Sesiones cerradas', valor: '2' },
    ]);
    expect(describirDetalle({ origen: 'COMANDO_SERVIDOR' })[0]?.valor).toBe('Comando del servidor');
    expect(
      describirDetalle({ correo: 'intento@correo.com', motivo: 'AGOTADO' }).map((c) => c.valor),
    ).toEqual(['intento@correo.com', 'Intentos agotados']);
    expect(describirDetalle({ motivo: 'NO_CLIENTE' })[0]?.valor).toBe('No es una cuenta de cliente');
  });
});

describe('catálogo completo de acciones (contrato de auditoría)', () => {
  /** Copia del catálogo del backend (`catalogo-auditoria.ts`): si el backend agrega una acción, esta prueba avisa. */
  const ACCIONES_DEL_BACKEND = [
    'USUARIO_REGISTRADO', 'VENDEDOR_CREADO', 'SESION_INICIADA', 'SESION_FALLIDA', 'SESION_CERRADA',
    'SESION_REUTILIZACION_DETECTADA', 'ACCESO_DENEGADO', 'CODIGO_RECUPERACION_GENERADO', 'CLAVE_RESTABLECIDA',
    'RECUPERACION_FALLIDA', 'CLAVE_CAMBIADA', 'CORREO_VERIFICADO', 'CODIGO_CORREO_ENVIADO',
    'SOLICITUD_RECUPERACION_IGNORADA', 'CLIENTE_DESACTIVADO', 'CLIENTE_REACTIVADO', 'MARCA_CREADA',
    'MARCA_ACTUALIZADA', 'PRODUCTO_CREADO', 'PRODUCTO_ACTUALIZADO', 'PRODUCTO_ELIMINADO', 'IMAGEN_AGREGADA',
    'IMAGEN_ELIMINADA', 'IMPORTACION_CREADA', 'BORRADORES_APROBADOS', 'BORRADORES_DESCARTADOS',
    'IMPORTACION_ELIMINADA', 'CUENTA_ELIMINADA', 'PERFIL_VENDEDOR_ACTUALIZADO', 'USUARIO_ACTUALIZADO',
    'CATALOGO_PUBLICADO', 'CATALOGO_ELIMINADO', 'CODIGO_CATALOGO_CORREGIDO', 'INVENTARIO_AJUSTADO', 'PAGO_VERIFICADO', 'PEDIDO_ESTADO_CAMBIADO',
  ];

  it('el filtro ofrece todas las acciones del backend, cada una con su nombre en español', () => {
    expect([...ACCIONES_AUDITORIA].sort()).toEqual([...ACCIONES_DEL_BACKEND].sort());
    for (const accion of ACCIONES_DEL_BACKEND) {
      expect(etiquetaAccion(accion), accion).not.toBe(accion);
    }
  });

  it('«Cuenta eliminada» es una alerta y explica cómo se eliminó', () => {
    expect(etiquetaAccion('CUENTA_ELIMINADA')).toBe('Cuenta eliminada');
    expect(gravedadAccion('CUENTA_ELIMINADA')).toBe('alerta');
    expect(describirDetalle({ via: 'VENCIMIENTO' })).toEqual([
      { etiqueta: 'Cómo se eliminó', valor: 'No verificó el correo a tiempo' },
    ]);
    expect(describirDetalle({ via: 'APP' })[0].valor).toBe('App móvil');
  });

  it('los campos cambiados se muestran por nombre, sin valores', () => {
    expect(describirDetalle({ campos: ['nombre', 'telefono'] })).toEqual([
      { etiqueta: 'Campos cambiados', valor: 'nombre, celular' },
    ]);
  });

  it('una cuenta anonimizada se muestra como «Cliente eliminado», distinta de la acción «Cuenta eliminada»', () => {
    expect(describirUsuario({ id: 'u-3', nombre: 'Cuenta eliminada', rol: 'CLIENTE' })).toEqual({
      nombre: 'Cliente eliminado',
      rol: null,
      identificado: false,
      filtrable: true,
      eliminada: true,
    });
  });

  it('no muestra identificadores internos en el detalle', () => {
    expect(describirDetalle({ idUsuario: 'de369d99-d55f-4962-8711-1de9686f9627', via: 'APP' })).toEqual([
      { etiqueta: 'Cómo se eliminó', valor: 'App móvil' },
    ]);
  });

  it('nombra las entidades nuevas', () => {
    expect(etiquetaEntidad('CATALOGO')).toBe('Catálogo PDF');
    expect(etiquetaEntidad('PRODUCTO')).toBe('Producto');
  });
});

describe('F3: detalle de INVENTARIO_AJUSTADO', () => {
  it('traduce cantidades, motivo y disponibilidad (AGOTADO es «Agotado», no «Intentos agotados»)', () => {
    expect(
      describirDetalle({
        cantidadAnterior: null,
        cantidadNueva: 0,
        motivo: 'DANADO_VENCIDO',
        disponibilidad: 'AGOTADO',
      }),
    ).toEqual([
      { etiqueta: 'Stock anterior', valor: '—' },
      { etiqueta: 'Stock nuevo', valor: '0' },
      { etiqueta: 'Motivo', valor: 'Dañado o vencido' },
      { etiqueta: 'Disponibilidad', valor: 'Agotado' },
    ]);
  });

  it('la reposición muestra la fecha como dd/MM/aaaa', () => {
    expect(
      describirDetalle({
        pendienteReposicion: true,
        fechaReposicion: '2026-12-20',
        disponibilidad: 'PENDIENTE_REPOSICION',
      }),
    ).toEqual([
      { etiqueta: 'Pendiente de reposición', valor: 'Sí' },
      { etiqueta: 'Llegada estimada', valor: '20/12/2026' },
      { etiqueta: 'Disponibilidad', valor: 'Pendiente de reposición' },
    ]);
  });
});
