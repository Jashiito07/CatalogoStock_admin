import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, OnInit } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { TagModule } from 'primeng/tag';

import { aFilaBitacora, FilaBitacora, iconoSeveridad } from '../../../auditoria/presentacion/bitacora/bitacora';
import { SesionVendedor } from '../../../usuarios/aplicacion/sesion-vendedor';
import { correoVerificado } from '../../../usuarios/dominio/codigo-correo';
import { VerificarCorreo } from '../../../usuarios/presentacion/verificar-correo/verificar-correo';
import {
  DISPONIBILIDADES,
  Disponibilidad,
  etiquetaDisponibilidad,
  iconoDisponibilidad,
} from '../../../productos/dominio/producto';
import { anchoRelativo, arcosDona, porcentaje, RADIO_DONA } from '../../dominio/graficos';
import { EstadoPendientes } from '../../../pedidos/aplicacion/estado-pendientes';
import { ResumenPanel } from '../../aplicacion/resumen-panel';

/** Variante visual (clases `cs-etiqueta--*`) de cada disponibilidad. */
const VARIANTE_DISPONIBILIDAD: Readonly<Record<Disponibilidad, string>> = {
  DISPONIBLE: 'ok',
  AGOTADO: 'error',
  PENDIENTE_REPOSICION: 'aviso',
};

/** Color de cada tramo del gráfico (variables `--cs-g*`, no textuales). */
const COLOR_DISPONIBILIDAD: Readonly<Record<Disponibilidad, string>> = {
  DISPONIBLE: 'var(--cs-g4)',
  AGOTADO: 'var(--cs-g6)',
  PENDIENTE_REPOSICION: 'var(--cs-g2)',
};

interface PasoInicio {
  readonly id: string;
  readonly titulo: string;
  readonly ayuda: string;
  readonly accion: string;
  readonly ruta: string;
  readonly hecho: boolean;
}

interface TramoDisponibilidad {
  readonly valor: Disponibilidad;
  readonly etiqueta: string;
  readonly icono: string;
  readonly variante: string;
  readonly color: string;
  readonly cantidad: number;
}

/**
 * Inicio del panel (maqueta combinada, etapa 4): resumen del catálogo con datos reales de la API.
 * Tarjetas de resumen, tres gráficos pequeños en HTML/CSS/SVG y actividad reciente de la
 * bitácora (la importación del PDF se retiró por D-65). Arriba, lo que espera al Vendedor:
 * pagos por revisar, pedidos en revisión y por preparar (PAN-02).
 */
@Component({
  selector: 'app-inicio',
  imports: [DatePipe, RouterLink, ButtonModule, TagModule, VerificarCorreo],
  templateUrl: './inicio.html',
  styleUrl: './inicio.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Inicio implements OnInit {
  private readonly sesion = inject(SesionVendedor);
  protected readonly resumen = inject(ResumenPanel);
  private readonly pendientes = inject(EstadoPendientes);

  /** PAN-02: cada tarjeta abre los pedidos ya filtrados. `cantidad` es `null` si no se sabe. */
  protected readonly porAtender = computed(() => {
    const seccion = this.pendientes.seccion();
    const datos = seccion.estado === 'listo' ? seccion.datos : null;
    return [
      {
        id: 'pagos',
        titulo: 'Pagos por revisar',
        icono: 'pi pi-wallet',
        detalle: 'Comprobantes por comprobar o efectivo por aceptar',
        accion: 'Revisar pagos',
        filtro: { estado: 'PAGO_EN_REVISION' },
        cantidad: datos?.pagosPorRevisar ?? null,
      },
      {
        id: 'revision',
        titulo: 'Pedidos en revisión',
        icono: 'pi pi-search',
        detalle: 'Con stock, precio o código por resolver',
        accion: 'Resolver pedidos',
        filtro: { revision: 'true' },
        cantidad: datos?.enRevision ?? null,
      },
      {
        id: 'preparar',
        titulo: 'Por preparar',
        icono: 'pi pi-shopping-bag',
        detalle: 'Ya confirmados',
        accion: 'Preparar pedidos',
        filtro: { estado: 'CONFIRMADO' },
        cantidad: datos?.porPreparar ?? null,
      },
    ];
  });
  protected readonly errorPorAtender = computed(() => this.pendientes.seccion().estado === 'error');

  protected readonly zonaEcuador = '-0500';
  protected readonly hoy = new Date();
  protected readonly radioDona = RADIO_DONA;
  protected readonly iconoSeveridad = iconoSeveridad;
  protected readonly porcentaje = porcentaje;
  protected readonly anchoRelativo = anchoRelativo;

  /** Correo del Vendedor mientras no esté verificado (D-50); `null` si ya lo está. */
  protected readonly correoPorVerificar = computed(() => {
    const usuario = this.sesion.usuario();
    return usuario !== null && !correoVerificado(usuario) ? usuario.correo : null;
  });

  protected readonly nombreVendedor = computed(() => this.sesion.usuario()?.nombre ?? '');
  /** Saludo corto: «Hola, Jhon» en lugar del nombre completo. */
  protected readonly primerNombre = computed(() => this.nombreVendedor().trim().split(/\s+/)[0] ?? '');

  /**
   * «Primeros pasos»: se marcan solos con los datos reales. `null` mientras algún dato carga
   * o falló (no se muestra una lista que podría estar mal).
   */
  protected readonly pasos = computed<readonly PasoInicio[] | null>(() => {
    const marcas = this.resumen.marcas();
    const productos = this.resumen.productos();
    const clientes = this.resumen.clientes();
    if (marcas.estado !== 'listo' || productos.estado !== 'listo' || clientes.estado !== 'listo') {
      return null;
    }
    return [
      {
        id: 'marca',
        titulo: 'Activa una marca',
        ayuda: 'organiza tu catálogo por marcas (Yanbal, Avon, L’Bel…)',
        accion: 'Ir a Marcas',
        ruta: '/marcas',
        hecho: marcas.datos.activas > 0,
      },
      {
        id: 'producto',
        titulo: 'Crea un producto disponible',
        ayuda: 'tus clientes solo ven los productos Disponibles',
        accion: 'Crear producto',
        ruta: '/productos',
        hecho: productos.datos.porDisponibilidad.DISPONIBLE > 0,
      },
      {
        id: 'clientes',
        titulo: 'Invita a tus clientes',
        ayuda: 'se registran desde la app CatálogoStock',
        accion: 'Ver clientes',
        ruta: '/clientes',
        hecho: clientes.datos.activos > 0,
      },
    ];
  });
  protected readonly pasosPendientes = computed(
    () => this.pasos()?.filter((paso) => !paso.hecho).length ?? 0,
  );

  /** Tramos del gráfico de disponibilidad (solo los que tienen productos). */
  protected readonly tramos = computed<TramoDisponibilidad[]>(() => {
    const seccion = this.resumen.productos();
    if (seccion.estado !== 'listo') {
      return [];
    }
    return DISPONIBILIDADES.map((valor) => ({
      valor,
      etiqueta: etiquetaDisponibilidad(valor),
      icono: iconoDisponibilidad(valor),
      variante: VARIANTE_DISPONIBILIDAD[valor],
      color: COLOR_DISPONIBILIDAD[valor],
      cantidad: seccion.datos.porDisponibilidad[valor],
    }));
  });

  /** Mayor cantidad de productos de una marca: escala del gráfico «Productos por marca». */
  protected readonly maximoPorMarca = computed(() => {
    const seccion = this.resumen.productos();
    return seccion.estado === 'listo' ? Math.max(0, ...seccion.datos.porMarca.map((m) => m.total)) : 0;
  });

  /** Arcos del donut «Correos de clientes»: verificados y sin verificar. */
  protected readonly arcosCorreo = computed(() => {
    const seccion = this.resumen.clientes();
    return seccion.estado === 'listo'
      ? arcosDona([seccion.datos.verificados, seccion.datos.sinVerificar])
      : [];
  });

  protected readonly actividad = computed<FilaBitacora[]>(() => {
    const seccion = this.resumen.actividad();
    return seccion.estado === 'listo' ? seccion.datos.map(aFilaBitacora) : [];
  });

  /** «jueves, 26 de noviembre» en hora de Ecuador, sobre el saludo. */
  protected readonly fechaLarga = new Intl.DateTimeFormat('es-EC', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    timeZone: 'America/Guayaquil',
  }).format(this.hoy);

  ngOnInit(): void {
    void this.resumen.cargar();
  }

  protected recargar(): void {
    void this.pendientes.cargar();
    void this.resumen.cargar();
  }
}
