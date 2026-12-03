import { DatosPerfilComercial, PerfilComercial } from '../dominio/perfil-comercial';

/**
 * Puerto del perfil comercial del Vendedor (RF-USU-08). El adaptador HTTP se enlaza en la
 * ruta `/mi-negocio` (app.routes.ts), así la pantalla no depende de la infraestructura.
 */
export abstract class ApiPerfilComercial {
  /** Todos los campos `null` si el Vendedor aún no lo completó. */
  abstract obtener(): Promise<PerfilComercial>;
  /** Crea o reemplaza el perfil; la API valida y responde 400 por campo. */
  abstract guardar(datos: DatosPerfilComercial): Promise<PerfilComercial>;
}
