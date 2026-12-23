import { DOCUMENT } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, DestroyRef, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { MessageModule } from 'primeng/message';
import { SelectModule } from 'primeng/select';
import { SkeletonModule } from 'primeng/skeleton';
import { TableModule } from 'primeng/table';

import { ErrorApi } from '../../../compartido/aplicacion/error-api';
import { Dinero } from '../../../compartido/dominio/dinero';
import { fechaHoraEcuador } from '../../../compartido/dominio/fecha-ecuador';
import { porcentaje } from '../../../compartido/dominio/graficos';
import { CLASE_TEMA_OSCURO } from '../../../compartido/presentacion/tema/servicio-tema';
import { excelDelInforme, nombreArchivo, TIPO_EXCEL } from '../../aplicacion/excel-informe';
import { ApiInformes, DescargadorArchivos } from '../../aplicacion/puertos';
import {
  Comparacion,
  comparar,
  conMayuscula,
  etiquetaEntrega,
  InformeVentas as Informe,
  MarcaVendida,
  mesesEntre,
  nombreMes,
  SIN_MARCA,
  totalCobrado,
  totalPedidos,
} from '../../dominio/informe-ventas';

const MENSAJE_ERROR = 'No se pudo cargar el informe. Vuelve a intentarlo.';
const ICONOS = { SUBE: 'pi pi-arrow-up', BAJA: 'pi pi-arrow-down', IGUAL: 'pi pi-equals' } as const;

interface Tarjeta {
  readonly id: string;
  readonly titulo: string;
  readonly icono: string;
  readonly valor: string;
  readonly detalle: string;
  readonly iconoDetalle?: string;
}

/** D-200: informe mensual de ventas en pantalla, en Excel y en PDF (con la impresión del navegador). */
@Component({
  selector: 'app-informe-ventas',
  imports: [ButtonModule, FormsModule, MessageModule, SelectModule, SkeletonModule, TableModule],
  templateUrl: './informe-ventas.html',
  styleUrl: './informe-ventas.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class InformeVentas {
  private readonly api = inject(ApiInformes);
  private readonly descargador = inject(DescargadorArchivos);
  private readonly documento = inject(DOCUMENT);

  protected readonly informe = signal<Informe | null>(null);
  protected readonly mes = signal<string | undefined>(undefined);
  protected readonly cargando = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly generadoEn = signal('');

  protected readonly opcionesMes = computed(() => {
    const informe = this.informe();
    if (informe === null) return [];
    return mesesEntre(informe.primerMes, informe.mesActual).map((valor) => ({
      valor,
      etiqueta: conMayuscula(nombreMes(valor)),
    }));
  });

  protected readonly tarjetas = computed<Tarjeta[]>(() => {
    const informe = this.informe();
    if (informe === null) return [];
    const { resumen, anterior } = informe;
    const centavos = (texto: string) => Dinero.desdeTexto(texto).centavos;
    const conComparacion = (c: Comparacion, diferencia: string) => ({
      detalle: this.textoComparacion(c, diferencia, anterior.mes),
      iconoDetalle: ICONOS[c.sentido],
    });
    const ventas = comparar(centavos(resumen.ventas), centavos(anterior.ventas));
    const pedidos = comparar(resumen.pedidos, anterior.pedidos);
    const unidades = comparar(resumen.unidades, anterior.unidades);
    return [
      {
        id: 'ventas',
        titulo: 'Ventas de productos',
        icono: 'pi pi-dollar',
        valor: this.monto(resumen.ventas),
        ...conComparacion(ventas, Dinero.desdeCentavos(ventas.diferencia).formatear()),
      },
      {
        id: 'delivery',
        titulo: 'Delivery (aparte)',
        icono: 'pi pi-truck',
        valor: this.monto(resumen.delivery),
        detalle: 'No está sumado en las ventas.',
      },
      {
        id: 'pedidos',
        titulo: 'Pedidos entregados',
        icono: 'pi pi-shopping-bag',
        valor: String(resumen.pedidos),
        ...conComparacion(pedidos, String(pedidos.diferencia)),
      },
      {
        id: 'unidades',
        titulo: 'Unidades vendidas',
        icono: 'pi pi-box',
        valor: String(resumen.unidades),
        ...conComparacion(unidades, String(unidades.diferencia)),
      },
    ];
  });

  protected readonly pagos = computed(() => {
    const informe = this.informe();
    if (informe === null) return [];
    return [
      { nombre: 'Transferencia', importe: informe.cobrado.transferencia },
      { nombre: 'Efectivo', importe: informe.cobrado.efectivo },
      { nombre: 'Total cobrado', importe: totalCobrado(informe), total: true },
    ];
  });

  /** El Vendedor puede confirmar una transferencia por otro monto: se avisa en lugar de ocultarlo. */
  protected readonly diferenciaCobro = computed(() => {
    const informe = this.informe();
    if (informe === null) return null;
    const pedidos = totalPedidos(informe.resumen);
    return pedidos === totalCobrado(informe) ? null : this.monto(pedidos);
  });

  protected readonly nombreMes = nombreMes;
  protected readonly etiquetaEntrega = etiquetaEntrega;
  protected readonly sinMarca = SIN_MARCA;

  private consulta = 0;

  constructor() {
    void this.cargar();
    const ventana = this.documento.defaultView;
    const raiz = this.documento.documentElement;
    let eraOscuro = false;
    // En papel siempre va en claro, también si se imprime con Ctrl + P.
    const alEmpezar = () => {
      eraOscuro = raiz.classList.contains(CLASE_TEMA_OSCURO);
      raiz.classList.remove(CLASE_TEMA_OSCURO);
    };
    const alTerminar = () => {
      if (eraOscuro) raiz.classList.add(CLASE_TEMA_OSCURO);
    };
    ventana?.addEventListener('beforeprint', alEmpezar);
    ventana?.addEventListener('afterprint', alTerminar);
    inject(DestroyRef).onDestroy(() => {
      ventana?.removeEventListener('beforeprint', alEmpezar);
      ventana?.removeEventListener('afterprint', alTerminar);
    });
  }

  protected monto(texto: string): string {
    return Dinero.desdeTexto(texto).formatear();
  }

  protected parte(marca: MarcaVendida): string {
    const total = Dinero.desdeTexto(this.informe()?.resumen.productos ?? '0').centavos;
    return `${porcentaje(Dinero.desdeTexto(marca.importe).centavos, total)} %`;
  }

  protected cambiarMes(mes: string): void {
    this.mes.set(mes);
    void this.cargar();
  }

  protected async cargar(): Promise<void> {
    const consulta = ++this.consulta;
    this.cargando.set(true);
    this.error.set(null);
    try {
      const informe = await this.api.ventas(this.mes());
      if (consulta !== this.consulta) return;
      this.informe.set(informe);
      this.mes.set(informe.mes);
      this.generadoEn.set(fechaHoraEcuador(new Date().toISOString()));
    } catch (error) {
      if (consulta !== this.consulta) return;
      this.error.set(error instanceof ErrorApi ? error.mensaje : MENSAJE_ERROR);
    } finally {
      if (consulta === this.consulta) this.cargando.set(false);
    }
  }

  protected descargarExcel(): void {
    const informe = this.informe();
    if (informe !== null) {
      this.descargador.descargar(`${nombreArchivo(informe)}.xlsx`, excelDelInforme(informe), TIPO_EXCEL);
    }
  }

  /** «Guardar como PDF» del navegador, que usa el título de la página como nombre del archivo. */
  protected imprimir(): void {
    const informe = this.informe();
    const ventana = this.documento.defaultView;
    if (informe === null || ventana === null) return;
    const titulo = this.documento.title;
    ventana.addEventListener('afterprint', () => (this.documento.title = titulo), { once: true });
    this.documento.title = nombreArchivo(informe);
    ventana.print();
  }

  private textoComparacion({ sentido, porcentaje: parte }: Comparacion, diferencia: string, mesAnterior: string): string {
    const mes = nombreMes(mesAnterior).split(' ')[0];
    if (sentido === 'IGUAL') return `Igual que en ${mes}`;
    if (parte === null) return `En ${mes} no hubo`;
    return `${diferencia} ${sentido === 'SUBE' ? 'más' : 'menos'} que en ${mes} (${parte} %)`;
  }
}
