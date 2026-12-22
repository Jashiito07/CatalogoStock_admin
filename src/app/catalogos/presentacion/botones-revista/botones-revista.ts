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

import { REDUCTOR_IMAGEN } from '../../../compartido/aplicacion/reductor-imagen.puerto';
import { EstadoBotonesRevista } from '../../aplicacion/estado-botones-revista';
import { mensajeDeErrorDeFoto, mensajeDeErrorDeCatalogo } from '../../aplicacion/mensajes-catalogos';
import {
  BotonRevista,
  cambiosParaMover,
  cambiosParaQuitar,
  cambiosParaRepetir,
  colocarBotones,
  destinoDelBoton,
  paginaDeEnfrente,
  puntoDelBoton,
  tieneBotonEn,
} from '../../dominio/botones-revista';

import { EstadoReplicaCatalogos } from '../estado-replica/estado-replica';

/** Debajo de este movimiento (en % de la página) se toma como un toque, no como arrastre. */
const MOVIMIENTO_MINIMO = 0.3;
/** D-187: peso máximo de la foto de un producto (igual que en el servidor); si pesa más, se reduce. */
const MAX_BYTES_FOTO = 2 * 1024 * 1024;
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
    EstadoReplicaCatalogos,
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
  private readonly reductor = inject(REDUCTOR_IMAGEN);

  protected readonly idCatalogo = signal('');
  protected readonly seleccionado = signal<string | null>(null);
  /** Desplazamiento en curso (en %) del botón que se arrastra. */
  protected readonly desplazamiento = signal<{ id: string; dx: number; dy: number } | null>(null);
  private arrastre: Arrastre | null = null;

  protected readonly imagen = computed(() => this.estado.imagen(this.estado.pagina()));
  /** D-160: dónde dibuja la app cada botón (sobre su foto, sin taparse), con el arrastre en curso. */
  protected readonly colocados = computed(() => colocarBotones(this.estado.botones(), this.desplazamiento()));
  protected readonly falloImagen = computed(() => this.estado.fallo(this.estado.pagina()));

  /**
   * D-181: la otra página de la revista abierta, donde se puede llevar el botón elegido; `null` si esta
   * va sola o si el producto ya tiene botón allá (repetirlo lo sacaría de su sitio).
   */
  protected readonly enfrente = computed(() => {
    const elegido = this.estado.botones().find((b) => b.id === this.seleccionado());
    const otra = paginaDeEnfrente(this.estado.pagina(), this.estado.total());
    if (!elegido || otra === null) return null;
    const ids = new Set(elegido.codigos.map((c) => c.id));
    return tieneBotonEn(this.estado.codigos().filter((c) => ids.has(c.id)), otra) ? null : otra;
  });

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
    return `Botón Pedir de ${boton.nombre}. Arrastra o usa las flechas para moverlo.`;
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
    if (!lienzo || this.estado.guardando()) return;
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
        `«${boton.nombre}» ya no tendrá botón «Pedir» en esta página. Tus clientes podrán seguir ` +
        'pidiéndolo escribiendo su código.',
      icon: 'pi pi-trash',
      acceptLabel: 'Quitar',
      rejectLabel: 'Cancelar',
      acceptButtonProps: { severity: 'danger' },
      rejectButtonProps: { severity: 'secondary', outlined: true },
      accept: () => void this.quitar(boton),
    });
  }

  /**
   * D-181: pone el botón en la página de enfrente (donde está su producto) y va allí para
   * arrastrarlo. `quitarDeAqui`: el producto solo está allá; si no, quedan los dos botones.
   */
  protected async llevarEnfrente(boton: BotonRevista, pagina: number, quitarDeAqui: boolean): Promise<void> {
    try {
      // Primero se pone allá: si algo falla, el producto nunca se queda sin botón.
      await this.estado.aplicar(cambiosParaRepetir(boton, pagina));
      if (quitarDeAqui) await this.estado.aplicar(cambiosParaQuitar(boton));
      this.irA(pagina);
      const codigos = new Set(boton.codigos.map((c) => c.id));
      const puesto = this.estado.botones().find((b) => b.codigos.some((c) => codigos.has(c.id)));
      this.seleccionado.set(puesto?.id ?? null);
      this.avisos.add({
        severity: 'success',
        summary: `Botón puesto en la página ${pagina}`,
        detail: 'Arrástralo sobre su producto.',
        life: 4000,
      });
    } catch (error) {
      this.avisarError(error);
    }
  }

  /** D-187: la foto elegida reemplaza al recorte de la página en el cuadro de «Pedir». */
  protected async elegirFoto(evento: Event, boton: BotonRevista): Promise<void> {
    const entrada = evento.target as HTMLInputElement;
    const archivo = entrada.files?.[0];
    // Así se puede volver a elegir el mismo archivo.
    entrada.value = '';
    if (!archivo || this.estado.guardando()) return;
    try {
      const reducida = await this.reductor.reducir(archivo, MAX_BYTES_FOTO);
      await this.estado.ponerFoto(
        boton.codigos.map((c) => c.id),
        reducida,
      );
      this.avisos.add({
        severity: 'success',
        summary: 'Foto guardada',
        detail: `Tus clientes la verán al tocar «Pedir» en ${boton.nombre}.`,
        life: 4000,
      });
    } catch (error) {
      this.avisarError(error, mensajeDeErrorDeFoto(error));
    }
  }

  protected confirmarQuitarFoto(boton: BotonRevista): void {
    this.confirmacion.confirm({
      header: '¿Quitar esta foto?',
      message: `Tus clientes volverán a ver «${boton.nombre}» recortado de la página de la revista.`,
      icon: 'pi pi-image',
      acceptLabel: 'Quitar foto',
      rejectLabel: 'Cancelar',
      acceptButtonProps: { severity: 'danger' },
      rejectButtonProps: { severity: 'secondary', outlined: true },
      accept: () => void this.quitarFoto(boton),
    });
  }

  private async quitarFoto(boton: BotonRevista): Promise<void> {
    try {
      await this.estado.quitarFoto(boton.codigos.map((c) => c.id));
      this.avisos.add({ severity: 'success', summary: 'Foto quitada', detail: boton.nombre, life: 3000 });
    } catch (error) {
      this.avisarError(error);
    }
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

  private avisarError(error: unknown, detalle = mensajeDeErrorDeCatalogo(error)): void {
    this.avisos.add({
      severity: 'error',
      summary: 'No se guardó el cambio',
      detail: detalle,
      life: 5000,
    });
  }
}
