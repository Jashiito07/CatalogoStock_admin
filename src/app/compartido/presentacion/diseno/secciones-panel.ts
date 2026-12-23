import { MenuItem } from 'primeng/api';

/**
 * Secciones del menú lateral del panel (D-01), agrupadas por tarea para que el Vendedor
 * encuentre rápido lo que busca:
 *
 * - **General:** Inicio (y «Configura tu negocio» mientras no haya marcas, D-48).
 * - **Ventas:** Pedidos (F6), con su revisión y los conflictos.
 * - **Catálogo:** Productos, Inventario (F3), Fotos en lote, Catálogos PDF y Marcas.
 * - **Clientes:** Clientes.
 * - **Actividad:** Bitácora (RF-USU-04).
 *
 * Solo se muestran las secciones que ya funcionan. Los pagos se atienden dentro de cada pedido.
 * «Pedidos» lleva el número de los que esperan al Vendedor (`porAtender`, PAN-02).
 */
export function crearSeccionesPanel(sinMarcas = false, porAtender = 0): MenuItem[] {
  return [
    {
      label: 'General',
      items: [
        {
          id: 'inicio',
          label: 'Inicio',
          icon: 'pi pi-home',
          routerLink: '/inicio',
          routerLinkActiveOptions: { exact: true },
        },
        // D-48: el enlace se muestra mientras el negocio no tenga marcas.
        ...(sinMarcas
          ? [
              {
                id: 'configura-tu-negocio',
                label: 'Configura tu negocio',
                icon: 'pi pi-cog',
                routerLink: '/configura-tu-negocio',
              } satisfies MenuItem,
            ]
          : []),
      ],
    },
    {
      label: 'Ventas',
      items: [
        {
          id: 'pedidos',
          label: 'Pedidos',
          icon: 'pi pi-shopping-bag',
          routerLink: '/pedidos',
          ...(porAtender > 0
            ? { badge: porAtender > 99 ? '99+' : String(porAtender), title: `${porAtender} por atender` }
            : {}),
        },
        {
          id: 'informes',
          label: 'Informe de ventas',
          icon: 'pi pi-chart-bar',
          routerLink: '/informes',
        },
      ],
    },
    {
      label: 'Catálogo',
      items: [
        {
          id: 'productos',
          label: 'Productos',
          icon: 'pi pi-box',
          routerLink: '/productos',
          routerLinkActiveOptions: { exact: true },
        },
        {
          id: 'inventario',
          label: 'Inventario',
          icon: 'pi pi-warehouse',
          routerLink: '/inventario',
        },
        {
          id: 'fotos',
          label: 'Fotos en lote',
          icon: 'pi pi-images',
          routerLink: '/productos/fotos',
        },
        {
          id: 'catalogos',
          label: 'Catálogos PDF',
          icon: 'pi pi-file-pdf',
          routerLink: '/catalogos',
        },
        {
          id: 'marcas',
          label: 'Marcas',
          icon: 'pi pi-tags',
          routerLink: '/marcas',
        },
      ],
    },
    {
      label: 'Clientes',
      items: [
        {
          id: 'clientes',
          label: 'Clientes',
          icon: 'pi pi-users',
          routerLink: '/clientes',
        },
      ],
    },
    {
      label: 'Actividad',
      items: [
        {
          id: 'bitacora',
          label: 'Bitácora',
          icon: 'pi pi-history',
          routerLink: '/bitacora',
        },
      ],
    },
  ];
}
