import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  OnInit,
  signal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { ConfirmationService, MessageService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { ConfirmDialogModule } from 'primeng/confirmdialog';
import { InputNumberModule } from 'primeng/inputnumber';
import { MessageModule } from 'primeng/message';
import { SkeletonModule } from 'primeng/skeleton';

import { EstadoBotonesRevista } from '../../aplicacion/estado-botones-revista';
import { mensajeDeErrorDeCatalogo } from '../../aplicacion/mensajes-catalogos';
import {
  BotonRevista,
  cambiosParaMover,
  cambiosParaQuitar,
  colocarBotones,
  destinoDelBoton,
  puntoDelBoton,
} from '../../dominio/botones-revista';

/** Debajo de este movimiento (en % de la página) se toma como un toque, no como arrastre. */
const MOVIMIENTO_MINIMO = 0.3;
/** Flechas del teclado: 1 % por toque, 5 % con Mayúsculas. */
const PASO_TECLADO = 1;
const PASO_TECLADO_LARGO = 5;

interface Arrastre {
  readonly boton: BotonRevista;
  readonly inicioX: number;
  readonly inicioY: number;
  readonly ancho: number;
  readonly alto: number;
}

/**
 * «Botones de la revista» (D-119, parte F). El Vendedor ve cada página como la ve el Cliente, con
 * sus botones «Pedir», y arrastra uno mal puesto a su producto o lo quita (con confirmación,
 * RNF-12). Un botón junta los tonos de un producto: se mueven juntos.
 */
@Component({
  selector: 'app-botones-revista',
  imports: [
    FormsModule,
    RouterLink,
    ButtonModule,
    ConfirmDialogModule,
    InputNumberModule,
    MessageModule,
    SkeletonModule,
  ],
  providers: [EstadoBotonesRevista, ConfirmationService],
  templateUrl: './botones-revista.html',
  styleUrl: './botones-revista.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class BotonesRevista implements OnInit {
  protected readonly estado = inject(EstadoBotonesRevista);
  private readonly ruta = inject(ActivatedRoute);
  private readonly avisos = inject(MessageService);
  private readonly confirmacion = inject(ConfirmationService);

  protected readonly idCatalogo = signal('');
  protected readonly seleccionado = signal<string | null>(null);
  /** Desplazamiento en curso (en %) del botón que se arrastra. */
  protected readonly desplazamiento = signal<{ id: string; dx: number; dy: number } | null>(null);
  private arrastre: Arrastre | null = null;

  protected readonly imagen = computed(() => this.estado.imagen(this.estado.pagina()));
  /** D-160: dónde dibuja la app cada botón (sobre su foto, sin taparse), con el arrastre en curso. */
  protected readonly colocados = computed(() => colocarBotones(this.estado.botones(), this.desplazamiento()));
  protected readonly falloImagen = computed(() => this.estado.fallo(this.estado.pagina()));

  constructor() {
    effect(() => {
      if (this.estado.carga() === 'lista') void this.estado.pedirImagen(this.estado.pagina());
    });
  }

  ngOnInit(): void {
    const id = this.ruta.snapshot.paramMap.get('id') ?? '';
    this.idCatalogo.set(id);
    void this.estado.cargar(id);
  }

  protected reintentar(): void {
    void this.estado.cargar(this.idCatalogo());
  }

  protected irA(numero: number | null | undefined): void {
    if (numero === null || numero === undefined) return;
    this.seleccionado.set(null);
    this.estado.irA(numero);
  }

  protected etiquetaBoton(boton: BotonRevista): string {
    return boton.editable
      ? `Botón Pedir de ${boton.nombre}. Arrastra o usa las flechas para moverlo.`
      : `Botón Pedir de ${boton.nombre}. Se ajusta en la página ${boton.paginaPrincipal}.`;
  }

  /**
   * D-160: enviar la página por WhatsApp, como el Cliente en la app (D-140): con la imagen si el
   * navegador puede compartir archivos; si no, abre WhatsApp con el texto. No crea pedidos (RN-05).
   */
  protected async compartir(): Promise<void> {
    const numero = this.estado.pagina();
    const codigos = this.estado
      .botones()
      .flatMap((b) => b.codigos.map((c) => c.codigo))
      .join(', ');
    const texto = `Mira la página ${numero} de mi catálogo.${codigos ? ` Códigos: ${codigos}.` : ''} Pídeme por aquí.`;
    const url = this.imagen();
    try {
      if (url && typeof navigator.canShare === 'function') {
        const blob = await (await fetch(url)).blob();
        const archivo = new File([blob], `pagina-${numero}.webp`, { type: blob.type || 'image/webp' });
        if (navigator.canShare({ files: [archivo] })) {
          await navigator.share({ files: [archivo], text: texto });
          return;
        }
      }
    } catch (error) {
      // El Vendedor cerró el menú de compartir: no es un error.
      if (error instanceof DOMException && error.name === 'AbortError') return;
    }
    window.open(`https://wa.me/?text=${encodeURIComponent(texto)}`, '_blank', 'noopener');
  }

  protected tocar(evento: PointerEvent, boton: BotonRevista): void {
    const lienzo = (evento.currentTarget as HTMLElement).closest('.cs-revista__lienzo');
    this.seleccionado.set(boton.id);
    if (!lienzo || this.estado.guardando() || !boton.editable) return;
    const caja = lienzo.getBoundingClientRect();
    if (caja.width === 0 || caja.height === 0) return;
    evento.preventDefault();
    (evento.currentTarget as HTMLElement).setPointerCapture?.(evento.pointerId);
    this.arrastre = { boton, inicioX: evento.clientX, inicioY: evento.clientY, ancho: caja.width, alto: caja.height };
    this.seleccionado.set(boton.id);
  }

  protected mover(evento: PointerEvent): void {
    const a = this.arrastre;
    if (!a) return;
    const pedido = {
      dx: ((evento.clientX - a.inicioX) / a.ancho) * 100,
      dy: ((evento.clientY - a.inicioY) / a.alto) * 100,
    };
    // D-163: el botón va a cualquier lugar de la página; solo no se sale del margen.
    const base = puntoDelBoton(a.boton);
    const destino = destinoDelBoton(a.boton, pedido.dx, pedido.dy);
    this.desplazamiento.set({ id: a.boton.id, dx: destino.x - base.x, dy: destino.y - base.y });
  }

  protected async soltar(): Promise<void> {
    const a = this.arrastre;
    const d = this.desplazamiento();
    this.arrastre = null;
    if (!a || !d || Math.abs(d.dx) + Math.abs(d.dy) < MOVIMIENTO_MINIMO) {
      this.desplazamiento.set(null);
      return;
    }
    await this.guardarMovimiento(a.boton, d.dx, d.dy);
  }

  /** Flechas: mueven el botón elegido; Supr o Retroceso lo quitan (con confirmación). */
  protected async teclado(evento: KeyboardEvent, boton: BotonRevista): Promise<void> {
    const paso = evento.shiftKey ? PASO_TECLADO_LARGO : PASO_TECLADO;
    const direcciones: Record<string, [number, number]> = {
      ArrowLeft: [-paso, 0],
      ArrowRight: [paso, 0],
      ArrowUp: [0, -paso],
      ArrowDown: [0, paso],
    };
    const direccion = direcciones[evento.key];
    if (!boton.editable) return;
    if (direccion) {
      evento.preventDefault();
      if (this.estado.guardando()) return;
      this.seleccionado.set(boton.id);
      await this.guardarMovimiento(boton, direccion[0], direccion[1]);
    } else if (evento.key === 'Delete' || evento.key === 'Backspace') {
      evento.preventDefault();
      this.confirmarQuitar(boton);
    }
  }

  protected confirmarQuitar(boton: BotonRevista): void {
    this.seleccionado.set(boton.id);
    this.confirmacion.confirm({
      header: '¿Quitar este botón?',
      message:
        `«${boton.nombre}» ya no tendrá botón «Pedir» en la revista. Tus clientes podrán seguir ` +
        'pidiéndolo escribiendo su código.',
      icon: 'pi pi-trash',
      acceptLabel: 'Quitar',
      rejectLabel: 'Cancelar',
      acceptButtonProps: { severity: 'danger' },
      rejectButtonProps: { severity: 'secondary', outlined: true },
      accept: () => void this.quitar(boton),
    });
  }

  private async quitar(boton: BotonRevista): Promise<void> {
    try {
      await this.estado.aplicar(cambiosParaQuitar(boton));
      this.seleccionado.set(null);
      this.avisos.add({ severity: 'success', summary: 'Botón quitado', detail: boton.nombre, life: 3000 });
    } catch (error) {
      this.avisarError(error);
    }
  }

  private async guardarMovimiento(boton: BotonRevista, dx: number, dy: number): Promise<void> {
    const cambios = cambiosParaMover(boton, dx, dy);
    try {
      await this.estado.aplicar(cambios);
      // El botón conserva su id (misma página y primer código): sigue elegido.
      this.avisos.add({ severity: 'success', summary: 'Botón movido', detail: boton.nombre, life: 2000 });
    } catch (error) {
      this.avisarError(error);
    } finally {
      this.desplazamiento.set(null);
    }
  }

  private avisarError(error: unknown): void {
    this.avisos.add({
      severity: 'error',
      summary: 'No se guardó el cambio',
      detail: mensajeDeErrorDeCatalogo(error),
      life: 5000,
    });
  }
}
