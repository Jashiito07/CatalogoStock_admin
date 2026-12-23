import { ApiPerfilComercial } from './usuarios/aplicacion/perfil-comercial.puerto';
import { ApiPerfilComercialHttp } from './usuarios/infraestructura/api-perfil-comercial.http';
import { Routes } from '@angular/router';

import { ResumenPanel } from './compartido/aplicacion/resumen-panel';
import { proveerAuditoria } from './auditoria/infraestructura/lector-bitacora.http';
import { proveerCatalogos } from './catalogos/infraestructura/api-catalogos.http';
import { proveerClientes } from './clientes/infraestructura/api-clientes.http';
import { proveerInformes } from './informes/infraestructura/api-informes.http';
import { proveerInventario } from './inventario/infraestructura/api-inventario.http';
import { proveerMarcas } from './marcas/infraestructura/api-marcas.http';
import { negocioConfigurado, negocioSinConfigurar } from './marcas/presentacion/guardias-marcas';
import { proveerFidelidad } from './fidelidad/infraestructura/api-fidelidad.http';
import { proveerPagos } from './pagos/infraestructura/api-pagos.http';
import { EstadoPendientes } from './pedidos/aplicacion/estado-pendientes';
import { proveerPedidos } from './pedidos/infraestructura/api-pedidos.http';
import { proveerProductos } from './productos/infraestructura/api-productos.http';
import { soloSinSesion, soloVendedor } from './usuarios/presentacion/guardias';

/**
 * Rutas del panel del vendedor. Cada sección se carga de forma diferida.
 * - `/ingreso`: ingreso del Vendedor (RF-USU-01, D-19); solo sin sesión.
 * - `/clientes` (RF-USU-05: código de recuperación) y `/mi-clave` (cambio de clave con
 *   sesión, RF-USU-05) viven dentro del diseño del panel.
 * - Todo lo demás vive dentro del diseño del panel y exige la sesión del Vendedor
 *   (guard `soloVendedor`, RF-USU-03). La API comprueba el rol en cada ruta (CA-02).
 */
export const routes: Routes = [
  {
    path: 'ingreso',
    title: 'Ingreso · CatálogoStock',
    canActivate: [soloSinSesion],
    loadComponent: () =>
      import('./usuarios/presentacion/ingreso/ingreso').then((m) => m.Ingreso),
  },
  {
    path: 'recuperar-clave',
    title: 'Recuperar mi clave · CatálogoStock',
    canActivate: [soloSinSesion],
    loadComponent: () =>
      import('./usuarios/presentacion/recuperar-clave/recuperar-clave').then((m) => m.RecuperarClave),
  },
  {
    path: '',
    canActivate: [soloVendedor],
    canActivateChild: [soloVendedor],
    // Las marcas se comparten con el menú, el guard de «Configura tu negocio» y las pantallas.
    // Lo pendiente de pedidos lo muestran el menú y el Inicio (PAN-02).
    providers: [proveerMarcas(), proveerPedidos(), EstadoPendientes],
    loadComponent: () =>
      import('./compartido/presentacion/diseno/diseno-panel').then((m) => m.DisenoPanel),
    children: [
      { path: '', pathMatch: 'full', redirectTo: 'inicio' },
      {
        path: 'inicio',
        title: 'Inicio · CatálogoStock',
        // D-48: sin marcas, el ingreso termina en «Configura tu negocio».
        canActivate: [negocioConfigurado],
        // El resumen reúne datos de productos, clientes, marcas y bitácora (solo lectura).
        providers: [proveerProductos(), proveerClientes(), proveerAuditoria(), ResumenPanel],
        loadComponent: () =>
          import('./compartido/presentacion/inicio/inicio').then((m) => m.Inicio),
      },
      {
        path: 'configura-tu-negocio',
        title: 'Configura tu negocio · CatálogoStock',
        canActivate: [negocioSinConfigurar],
        loadComponent: () =>
          import('./marcas/presentacion/configura-negocio/configura-negocio').then(
            (m) => m.ConfiguraNegocio,
          ),
      },
      {
        path: 'marcas',
        title: 'Marcas · CatálogoStock',
        canActivate: [negocioConfigurado],
        loadComponent: () => import('./marcas/presentacion/marcas/marcas').then((m) => m.Marcas),
      },
      {
        // Catálogos en PDF por marca: el Vendedor los publica y el Cliente los ve en la app
        // (RF-CAT-01, D-65). Reemplaza a la importación asistida del PDF.
        path: 'catalogos',
        title: 'Catálogos · CatálogoStock',
        canActivate: [negocioConfigurado],
        providers: [proveerCatalogos()],
        loadComponent: () =>
          import('./catalogos/presentacion/catalogos/catalogos').then((m) => m.Catalogos),
      },
      {
        // Revisión de los códigos leídos del PDF para el pedido por encargo (D-91).
        path: 'catalogos/:id/codigos',
        title: 'Códigos del catálogo · CatálogoStock',
        canActivate: [negocioConfigurado],
        providers: [proveerCatalogos()],
        loadComponent: () =>
          import('./catalogos/presentacion/codigos-catalogo/codigos-catalogo').then(
            (m) => m.CodigosCatalogo,
          ),
      },
      {
        // D-119, parte F: mover o quitar los botones «Pedir» de la revista del Cliente.
        path: 'catalogos/:id/revista',
        title: 'Botones de la revista · CatálogoStock',
        canActivate: [negocioConfigurado],
        providers: [proveerCatalogos()],
        loadComponent: () =>
          import('./catalogos/presentacion/botones-revista/botones-revista').then(
            (m) => m.BotonesRevista,
          ),
      },
      {
        // Subida de fotos en lote, emparejadas por código (RF-PRO-01, D-62, DEC-07).
        path: 'productos/fotos',
        title: 'Subir fotos en lote · CatálogoStock',
        canActivate: [negocioConfigurado],
        providers: [proveerProductos()],
        loadComponent: () =>
          import('./productos/presentacion/fotos-lote/fotos-lote').then((m) => m.FotosLote),
      },
      {
        path: 'productos',
        title: 'Productos — CatálogoStock',
        // Sin marcas, el guard existente lleva a «Configura tu negocio» (D-48).
        canActivate: [negocioConfigurado],
        providers: [proveerProductos()],
        loadComponent: () =>
          import('./productos/presentacion/productos/productos').then((m) => m.Productos),
      },
      {
        // F3: stock, reposición e historial (RF-INV-01 a RF-INV-05, D-74 a D-77).
        path: 'inventario',
        title: 'Inventario · CatálogoStock',
        canActivate: [negocioConfigurado],
        providers: [proveerInventario()],
        loadComponent: () =>
          import('./inventario/presentacion/inventario/inventario').then((m) => m.Inventario),
      },
      {
        // F6: pedidos, revisión y conflictos (RF-PED-02, RF-PED-05, RF-PED-08, RF-SIN-06).
        path: 'pedidos',
        title: 'Pedidos · CatálogoStock',
        providers: [proveerPedidos(), proveerPagos()],
        loadComponent: () => import('./pedidos/presentacion/pedidos/pedidos').then((m) => m.Pedidos),
      },
      {
        // D-200: informe mensual de ventas, en pantalla, Excel y PDF.
        path: 'informes',
        title: 'Informe de ventas · CatálogoStock',
        providers: [proveerInformes()],
        loadComponent: () =>
          import('./informes/presentacion/informe-ventas/informe-ventas').then((m) => m.InformeVentas),
      },
      {
        path: 'clientes',
        title: 'Clientes · CatálogoStock',
        providers: [proveerClientes()],
        loadComponent: () =>
          import('./clientes/presentacion/clientes/clientes').then((m) => m.Clientes),
      },
      {
        path: 'mi-clave',
        title: 'Cambiar mi clave · CatálogoStock',
        loadComponent: () =>
          import('./usuarios/presentacion/cambiar-clave/cambiar-clave').then(
            (m) => m.CambiarClave,
          ),
      },
      {
        // RF-USU-08, T-1.4: perfil comercial del Vendedor («Mi negocio» en el menú de cuenta).
        path: 'mi-negocio',
        title: 'Mi negocio · CatálogoStock',
        providers: [{ provide: ApiPerfilComercial, useClass: ApiPerfilComercialHttp }, proveerPagos(), proveerFidelidad()],
        loadComponent: () =>
          import('./usuarios/presentacion/mi-negocio/mi-negocio').then((m) => m.MiNegocio),
      },
      {
        path: 'bitacora',
        title: 'Bitácora · CatálogoStock',
        providers: [proveerAuditoria()],
        loadComponent: () =>
          import('./auditoria/presentacion/bitacora/bitacora').then((m) => m.Bitacora),
      },
    ],
  },
  { path: '**', redirectTo: '' },
];
