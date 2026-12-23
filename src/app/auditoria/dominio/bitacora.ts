/**
 * Bitácora de actividades (RF-USU-04, docs/contrato-api/auditoria.md).
 * Capa de dominio: TypeScript puro, sin Angular ni HTTP.
 */
import { fechaHoraEcuador } from '../../compartido/dominio/fecha-ecuador';

/** Catálogo cerrado de acciones del contrato, con su nombre para el Vendedor. */
export const ETIQUETAS_ACCION = {
  USUARIO_REGISTRADO: 'Cliente registrado',
  VENDEDOR_CREADO: 'Vendedor creado',
  SESION_INICIADA: 'Sesión iniciada',
  SESION_FALLIDA: 'Ingreso fallido',
  SESION_CERRADA: 'Sesión cerrada',
  SESION_REUTILIZACION_DETECTADA: 'Reutilización de sesión detectada',
  ACCESO_DENEGADO: 'Acceso denegado',
  // RF-USU-05 (D-35, D-39): recuperación y cambio de clave.
  CODIGO_RECUPERACION_GENERADO: 'Código de recuperación generado',
  CLAVE_RESTABLECIDA: 'Clave restablecida',
  RECUPERACION_FALLIDA: 'Recuperación de clave fallida',
  CLAVE_CAMBIADA: 'Clave cambiada',
  // Correo (D-50): verificación y códigos por correo.
  CORREO_VERIFICADO: 'Correo verificado',
  CODIGO_CORREO_ENVIADO: 'Código enviado por correo',
  SOLICITUD_RECUPERACION_IGNORADA: 'Solicitud de código ignorada',
  // Gestión de clientes (D-53).
  CLIENTE_DESACTIVADO: 'Cliente desactivado',
  CLIENTE_REACTIVADO: 'Cliente reactivado',
  // F2: marcas, productos e imágenes.
  MARCA_CREADA: 'Marca creada',
  MARCA_ACTUALIZADA: 'Marca actualizada',
  PRODUCTO_CREADO: 'Producto creado',
  PRODUCTO_ACTUALIZADO: 'Producto actualizado',
  PRODUCTO_ELIMINADO: 'Producto eliminado',
  IMAGEN_AGREGADA: 'Imagen agregada',
  IMAGEN_ELIMINADA: 'Imagen eliminada',
  // Importación del PDF: retirada por D-65; se conservan los registros históricos.
  IMPORTACION_CREADA: 'Importación de catálogo (histórico)',
  BORRADORES_APROBADOS: 'Borradores aprobados (histórico)',
  BORRADORES_DESCARTADOS: 'Borradores descartados (histórico)',
  IMPORTACION_ELIMINADA: 'Importación eliminada (histórico)',
  // Cuenta y perfil (RF-USU-06, RF-USU-08, D-71).
  CUENTA_ELIMINADA: 'Cuenta eliminada',
  PERFIL_VENDEDOR_ACTUALIZADO: 'Datos del negocio actualizados',
  USUARIO_ACTUALIZADO: 'Datos del cliente actualizados',
  // Catálogos en PDF (D-65).
  CATALOGO_PUBLICADO: 'Catálogo PDF publicado',
  CATALOGO_ELIMINADO: 'Catálogo PDF eliminado',
  // Pedido por encargo (D-91).
  CODIGO_CATALOGO_CORREGIDO: 'Código del catálogo corregido',
  // Inventario (F3, D-77).
  INVENTARIO_AJUSTADO: 'Inventario ajustado',
  // F6/F7.
  PAGO_VERIFICADO: 'Pago verificado',
  PEDIDO_ESTADO_CAMBIADO: 'Cambio de estado de pedido',
} as const;

export type AccionAuditoria = keyof typeof ETIQUETAS_ACCION;

export const ACCIONES_AUDITORIA = Object.keys(ETIQUETAS_ACCION) as AccionAuditoria[];

export type Gravedad = 'exito' | 'neutral' | 'alerta';

const GRAVEDAD_ACCION: Readonly<Record<AccionAuditoria, Gravedad>> = {
  USUARIO_REGISTRADO: 'exito',
  VENDEDOR_CREADO: 'exito',
  SESION_INICIADA: 'exito',
  SESION_FALLIDA: 'alerta',
  SESION_CERRADA: 'neutral',
  SESION_REUTILIZACION_DETECTADA: 'alerta',
  ACCESO_DENEGADO: 'alerta',
  CODIGO_RECUPERACION_GENERADO: 'neutral',
  CLAVE_RESTABLECIDA: 'exito',
  RECUPERACION_FALLIDA: 'alerta',
  CLAVE_CAMBIADA: 'exito',
  CORREO_VERIFICADO: 'exito',
  CODIGO_CORREO_ENVIADO: 'neutral',
  SOLICITUD_RECUPERACION_IGNORADA: 'alerta',
  CLIENTE_DESACTIVADO: 'alerta',
  CLIENTE_REACTIVADO: 'exito',
  MARCA_CREADA: 'exito',
  MARCA_ACTUALIZADA: 'neutral',
  PRODUCTO_CREADO: 'exito',
  PRODUCTO_ACTUALIZADO: 'neutral',
  PRODUCTO_ELIMINADO: 'alerta',
  IMAGEN_AGREGADA: 'exito',
  IMAGEN_ELIMINADA: 'neutral',
  IMPORTACION_CREADA: 'neutral',
  BORRADORES_APROBADOS: 'neutral',
  BORRADORES_DESCARTADOS: 'neutral',
  IMPORTACION_ELIMINADA: 'neutral',
  CUENTA_ELIMINADA: 'alerta',
  PERFIL_VENDEDOR_ACTUALIZADO: 'neutral',
  USUARIO_ACTUALIZADO: 'neutral',
  CATALOGO_PUBLICADO: 'exito',
  CATALOGO_ELIMINADO: 'neutral',
  CODIGO_CATALOGO_CORREGIDO: 'neutral',
  INVENTARIO_AJUSTADO: 'neutral',
  PAGO_VERIFICADO: 'neutral',
  PEDIDO_ESTADO_CAMBIADO: 'neutral',
};

const ETIQUETAS_ENTIDAD: Readonly<Record<string, string>> = {
  USUARIO: 'Usuario',
  SESION: 'Sesión',
  MARCA: 'Marca',
  PRODUCTO: 'Producto',
  IMPORTACION: 'Importación',
  CATALOGO: 'Catálogo PDF',
  PEDIDO: 'Pedido',
  PAGO: 'Pago',
};

const ETIQUETAS_ROL: Readonly<Record<string, string>> = {
  CLIENTE: 'Cliente',
  VENDEDOR: 'Vendedor',
};

/** Usuario de una actividad. `rol` es `null` si el usuario fue eliminado (D-30). */
export interface UsuarioDeActividad {
  readonly id: string;
  readonly nombre: string;
  readonly rol: string | null;
}

export type ValorDetalle = string | number | boolean | null | readonly string[];

/** «Registro de actividad» del contrato. Las fechas llegan en UTC (D-31). */
export interface RegistroActividad {
  readonly id: string;
  readonly fecha: string;
  readonly accion: string;
  readonly usuario: UsuarioDeActividad | null;
  readonly entidad: string | null;
  readonly idEntidad: string | null;
  readonly detalle: Readonly<Record<string, ValorDetalle>>;
}

/** Formato de paginación del contrato (README). */
export interface PaginaBitacora {
  readonly elementos: readonly RegistroActividad[];
  readonly pagina: number;
  readonly tamanio: number;
  readonly total: number;
}

export const TAMANIO_PAGINA_POR_DEFECTO = 20;
export const TAMANIO_PAGINA_MAXIMO = 100;

export function etiquetaAccion(accion: string): string {
  return accion in ETIQUETAS_ACCION ? ETIQUETAS_ACCION[accion as AccionAuditoria] : accion;
}

export function gravedadAccion(accion: string): Gravedad {
  return accion in GRAVEDAD_ACCION ? GRAVEDAD_ACCION[accion as AccionAuditoria] : 'neutral';
}

export function etiquetaEntidad(entidad: string | null): string {
  return entidad === null ? '—' : (ETIQUETAS_ENTIDAD[entidad] ?? entidad);
}

export function etiquetaRol(rol: string | null): string | null {
  return rol === null ? null : (ETIQUETAS_ROL[rol] ?? rol);
}

export const NOMBRE_USUARIO_NO_IDENTIFICADO = 'No identificado';
export const NOMBRE_USUARIO_ELIMINADO = 'Usuario eliminado';
/** Nombre que el backend deja en una cuenta eliminada y anonimizada (RF-USU-06). */
export const NOMBRE_CUENTA_ANONIMIZADA = 'Cuenta eliminada';
/**
 * Cómo se muestra esa cuenta en la columna «Usuario». Es distinto de la acción «Cuenta
 * eliminada» para no confundir quién hizo algo con lo que pasó.
 */
export const NOMBRE_CLIENTE_ELIMINADO = 'Cliente eliminado';

/** Cómo mostrar al usuario de una actividad (contrato: `null` o «Usuario eliminado», D-30). */
export interface DescripcionUsuario {
  readonly nombre: string;
  readonly rol: string | null;
  /** `false` cuando no se pudo identificar o fue eliminado. */
  readonly identificado: boolean;
  /** Se puede filtrar por él (tiene identificador). */
  readonly filtrable: boolean;
  /** Su cuenta se eliminó y sus datos se anonimizaron (RF-USU-06). */
  readonly eliminada: boolean;
}

export function describirUsuario(usuario: UsuarioDeActividad | null): DescripcionUsuario {
  if (usuario === null) {
    return {
      nombre: NOMBRE_USUARIO_NO_IDENTIFICADO,
      rol: null,
      identificado: false,
      filtrable: false,
      eliminada: false,
    };
  }
  const eliminado = usuario.rol === null;
  const anonimizada = !eliminado && usuario.nombre === NOMBRE_CUENTA_ANONIMIZADA;
  return {
    nombre: eliminado ? NOMBRE_USUARIO_ELIMINADO : anonimizada ? NOMBRE_CLIENTE_ELIMINADO : usuario.nombre,
    // El rol ya va en el nombre («Cliente eliminado»): no se repite.
    rol: anonimizada ? null : etiquetaRol(usuario.rol),
    identificado: !eliminado && !anonimizada,
    filtrable: true,
    eliminada: eliminado || anonimizada,
  };
}

const ETIQUETAS_CAMPO_DETALLE: Readonly<Record<string, string>> = {
  rol: 'Rol',
  canal: 'Canal',
  motivo: 'Motivo',
  correo: 'Correo intentado',
  metodo: 'Método',
  ruta: 'Ruta',
  rolUsuario: 'Rol del usuario',
  origen: 'Origen',
  familiaRevocada: 'Sesiones revocadas',
  venceEn: 'Vence',
  sesionesRevocadas: 'Sesiones cerradas',
  via: 'Cómo se eliminó',
  idUsuario: 'Cuenta',
  campos: 'Campos cambiados',
  proposito: 'Para qué',
  nombre: 'Nombre',
  marcaId: 'Marca',
  tamanioBytes: 'Tamaño (bytes)',
  idImagen: 'Imagen',
  // Inventario (F3): nunca incluye la nota del ajuste.
  cantidadAnterior: 'Stock anterior',
  cantidadNueva: 'Stock nuevo',
  disponibilidad: 'Disponibilidad',
  pendienteReposicion: 'Pendiente de reposición',
  fechaReposicion: 'Llegada estimada',
};

/**
 * Traducción de valores que dependen del campo: `AGOTADO` en `disponibilidad` es «Agotado»,
 * pero como motivo de una recuperación fallida es «Intentos agotados».
 */
const ETIQUETAS_VALOR_POR_CAMPO: Readonly<Record<string, Readonly<Record<string, string>>>> = {
  disponibilidad: {
    DISPONIBLE: 'Disponible',
    AGOTADO: 'Agotado',
    PENDIENTE_REPOSICION: 'Pendiente de reposición',
  },
};

/** Campos de `detalle` que son fechas sin hora (`AAAA-MM-DD`): se muestran `dd/MM/aaaa`. */
const CAMPOS_DIA_DETALLE: ReadonlySet<string> = new Set(['fechaReposicion']);

/** Nombres de los campos que aparecen en `campos` (sin valores, D-20). */
const ETIQUETAS_CAMPO_CAMBIADO: Readonly<Record<string, string>> = {
  nombre: 'nombre',
  telefono: 'celular',
  nombreComercial: 'nombre comercial',
  ciudad: 'ciudad',
  provincia: 'provincia',
  whatsapp: 'WhatsApp',
  costoDelivery: 'costo del delivery',
  color: 'color',
  activa: 'activa',
  orden: 'orden',
  precio: 'precio',
  descripcion: 'descripción',
  disponibilidad: 'disponibilidad',
};

/** Campos de `detalle` que son fechas en UTC: se muestran en hora de Ecuador (D-31). */
const CAMPOS_FECHA_DETALLE: ReadonlySet<string> = new Set(['venceEn']);

const ETIQUETAS_VALOR_DETALLE: Readonly<Record<string, string>> = {
  CLIENTE: 'Cliente',
  VENDEDOR: 'Vendedor',
  APP: 'App móvil',
  PANEL: 'Panel web',
  CREDENCIALES_INVALIDAS: 'Credenciales inválidas',
  ROL_NO_PERMITIDO: 'Rol no permitido en ese canal',
  COMANDO_SEMILLA: 'Comando de instalación',
  // Origen de CLAVE_RESTABLECIDA.
  CODIGO_VENDEDOR: 'Código del vendedor',
  COMANDO_SERVIDOR: 'Comando del servidor',
  // Motivos internos de RECUPERACION_FALLIDA (D-20); solo los ve el Vendedor.
  SIN_CODIGO: 'Sin código vigente',
  CODIGO_INCORRECTO: 'Código incorrecto',
  VENCIDO: 'Código vencido',
  AGOTADO: 'Intentos agotados',
  NO_CLIENTE: 'No es una cuenta de cliente',
  // Cómo se eliminó una cuenta (RF-USU-06, D-73).
  WEB: 'Página web',
  VENCIMIENTO: 'No verificó el correo a tiempo',
  // Motivos de una solicitud de código ignorada.
  CORREO_NO_VERIFICADO: 'Correo sin verificar',
  CUENTA_INACTIVA: 'Cuenta desactivada',
  LIMITE_HORARIO: 'Límite de solicitudes por hora',
  RECUPERACION_CORREO: 'Recuperar la clave',
  VERIFICACION_CORREO: 'Verificar el correo',
  ELIMINACION_CUENTA: 'Eliminar la cuenta',
  // Motivos de un ajuste de inventario (D-76, nombres de D-145).
  REPOSICION: 'Llegó mercadería',
  CORRECCION_CONTEO: 'Conté y no cuadraba',
  DANADO_VENCIDO: 'Se dañó o venció',
  OTRO: 'Otro motivo',
};

export interface CampoDetalle {
  readonly etiqueta: string;
  readonly valor: string;
}

/**
 * Campos internos que no se muestran: el identificador de la cuenta ya está en la columna
 * «Usuario» (con su filtro) y un código largo solo confunde.
 */
const CAMPOS_OCULTOS_DETALLE: ReadonlySet<string> = new Set(['idUsuario', 'idImagen', 'marcaId']);

/** Convierte el `detalle` de una actividad en pares legibles para el Vendedor. */
export function describirDetalle(detalle: Readonly<Record<string, ValorDetalle>>): CampoDetalle[] {
  return Object.entries(detalle)
    .filter(([campo]) => !CAMPOS_OCULTOS_DETALLE.has(campo))
    .map(([campo, valor]) => ({
      etiqueta: ETIQUETAS_CAMPO_DETALLE[campo] ?? campo,
      valor: describirValorDeCampo(campo, valor),
    }));
}

function describirValorDeCampo(campo: string, valor: ValorDetalle): string {
  if (typeof valor === 'string') {
    if (CAMPOS_FECHA_DETALLE.has(campo)) {
      return fechaHoraEcuador(valor) || valor;
    }
    if (CAMPOS_DIA_DETALLE.has(campo)) {
      const partes = /^(\d{4})-(\d{2})-(\d{2})$/.exec(valor);
      return partes ? `${partes[3]}/${partes[2]}/${partes[1]}` : valor;
    }
    const porCampo = ETIQUETAS_VALOR_POR_CAMPO[campo]?.[valor];
    if (porCampo !== undefined) {
      return porCampo;
    }
  }
  return describirValor(valor);
}

function describirValor(valor: ValorDetalle): string {
  if (valor === null) {
    return '—';
  }
  if (Array.isArray(valor)) {
    return valor.length === 0
      ? '—'
      : valor.map((campo: string) => ETIQUETAS_CAMPO_CAMBIADO[campo] ?? campo).join(', ');
  }
  if (typeof valor === 'boolean') {
    return valor ? 'Sí' : 'No';
  }
  const texto = String(valor);
  return ETIQUETAS_VALOR_DETALLE[texto] ?? texto;
}

// ---------------------------------------------------------------------------
// Filtros de fecha (D-31): siempre con fecha, hora y zona horaria de Ecuador.
// ---------------------------------------------------------------------------

/** Ecuador continental usa UTC-5 todo el año (sin horario de verano). */
export const ZONA_ECUADOR = '-05:00';

/** Día del calendario elegido por el Vendedor, sin hora. */
export interface DiaCalendario {
  readonly anio: number;
  readonly mes: number;
  readonly dia: number;
}

/** Día del calendario que muestra un `Date` local (el que devuelve el selector de fecha). */
export function diaCalendarioDe(fecha: Date): DiaCalendario {
  return { anio: fecha.getFullYear(), mes: fecha.getMonth() + 1, dia: fecha.getDate() };
}

function textoDia({ anio, mes, dia }: DiaCalendario): string {
  return `${String(anio).padStart(4, '0')}-${String(mes).padStart(2, '0')}-${String(dia).padStart(2, '0')}`;
}

/** Primer instante del día en hora de Ecuador: `2026-11-05T00:00:00.000-05:00`. */
export function inicioDelDiaEcuador(dia: DiaCalendario): string {
  return `${textoDia(dia)}T00:00:00.000${ZONA_ECUADOR}`;
}

/** Último instante del día en hora de Ecuador: `2026-11-05T23:59:59.999-05:00`. */
export function finDelDiaEcuador(dia: DiaCalendario): string {
  return `${textoDia(dia)}T23:59:59.999${ZONA_ECUADOR}`;
}

function compararDias(a: DiaCalendario, b: DiaCalendario): number {
  return textoDia(a).localeCompare(textoDia(b));
}

/** Filtros que elige el Vendedor en la pantalla. */
export interface FiltrosBitacora {
  readonly accion?: AccionAuditoria | null;
  readonly desde?: DiaCalendario | null;
  readonly hasta?: DiaCalendario | null;
  readonly idUsuario?: string | null;
}

/** Parámetros de `GET /auditoria` según el contrato. */
export interface ConsultaBitacora {
  readonly pagina: number;
  readonly tamanio: number;
  readonly accion?: AccionAuditoria;
  readonly idUsuario?: string;
  readonly desde?: string;
  readonly hasta?: string;
}

export const MENSAJE_RANGO_FECHAS_INVALIDO =
  'La fecha «Hasta» debe ser igual o posterior a la fecha «Desde».';

export class ErrorFiltrosBitacora extends Error {
  constructor(mensaje: string) {
    super(mensaje);
    this.name = 'ErrorFiltrosBitacora';
  }
}

/**
 * Construye la consulta para la API. `desde` incluye el día completo desde las 00:00 y
 * `hasta` hasta las 23:59:59.999, ambos en hora de Ecuador (-05:00), porque la API
 * rechaza una fecha sin hora ni zona (D-31). Falla si `hasta` < `desde`.
 */
export function construirConsultaBitacora(
  filtros: FiltrosBitacora,
  pagina: number,
  tamanio: number,
): ConsultaBitacora {
  if (!Number.isInteger(pagina) || pagina < 1) {
    throw new ErrorFiltrosBitacora('La página debe ser un entero mayor o igual a 1.');
  }
  if (!Number.isInteger(tamanio) || tamanio < 1 || tamanio > TAMANIO_PAGINA_MAXIMO) {
    throw new ErrorFiltrosBitacora(`El tamaño de página debe estar entre 1 y ${TAMANIO_PAGINA_MAXIMO}.`);
  }
  const { accion, desde, hasta, idUsuario } = filtros;
  if (desde && hasta && compararDias(hasta, desde) < 0) {
    throw new ErrorFiltrosBitacora(MENSAJE_RANGO_FECHAS_INVALIDO);
  }
  return {
    pagina,
    tamanio,
    ...(accion ? { accion } : {}),
    ...(idUsuario ? { idUsuario } : {}),
    ...(desde ? { desde: inicioDelDiaEcuador(desde) } : {}),
    ...(hasta ? { hasta: finDelDiaEcuador(hasta) } : {}),
  };
}

/** Página (desde 1) a partir del primer índice de la tabla. */
export function paginaDesdeIndice(primero: number, tamanio: number): number {
  return Math.floor(Math.max(0, primero) / tamanio) + 1;
}
