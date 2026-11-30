import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  OnDestroy,
  OnInit,
  signal,
} from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { ConfirmationService, MessageService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { CheckboxModule } from 'primeng/checkbox';
import { ConfirmDialogModule } from 'primeng/confirmdialog';
import { FileUpload, FileUploadHandlerEvent, FileUploadModule } from 'primeng/fileupload';
import { IconFieldModule } from 'primeng/iconfield';
import { InputIconModule } from 'primeng/inputicon';
import { InputTextModule } from 'primeng/inputtext';
import { MessageModule } from 'primeng/message';
import { ProgressBarModule } from 'primeng/progressbar';
import { SelectButtonModule } from 'primeng/selectbutton';
import { TableLazyLoadEvent, TableModule } from 'primeng/table';
import { TagModule } from 'primeng/tag';

import { senalPantallaMovil } from '../../../compartido/presentacion/pantalla/pantalla-movil';
import { EstadoMarcas } from '../../../marcas/aplicacion/estado-marcas';
import {
  BUSQUEDA_MAXIMA,
  Disponibilidad,
  etiquetaDisponibilidad,
} from '../../../productos/dominio/producto';
import { EstadoImportacion } from '../../aplicacion/estado-importacion';
import { mensajeDeErrorDeImportacion } from '../../aplicacion/mensajes-importacion';
import {
  advertenciasDeRevision,
  advertenciasInformativas,
  Borrador,
  descripcionDeFallidos,
  EstadoBorrador,
  ESTADOS_BORRADOR,
  etiquetaEstadoBorrador,
  infoAdvertencia,
  MAXIMO_IDS_POR_LOTE,
  ERROR_PRECIO_NO_CONFIRMADO,
  precioDeBorrador,
  puedeAprobar,
  puedeConfirmarPrecio,
  puedeEditar,
  ResumenLote,
  resumenDeAnalisis,
  TAMANIOS_PAGINA_BORRADORES,
  textoPorConfirmar,
  tieneSinPrecio,
  tienePrecioPorConfirmar,
  AVISO_FOTO_HEREDADA,
  fotosEnProceso,
  MAX_MB_PDF,
  ofreceRecortarFotos,
  puedeQuitarFoto,
  textoAsignacionFotos,
  textoFotosPropuestas,
  validarArchivoPdf,
} from '../../dominio/importacion';
import { DialogoBorrador } from '../dialogo-borrador/dialogo-borrador';
import { TarjetaBorrador } from '../tarjeta-borrador/tarjeta-borrador';

/** Espera tras la última tecla antes de buscar (evita una consulta por letra). */
export const RETARDO_BUSQUEDA_MS = 350;

type SeveridadTag = 'success' | 'danger' | 'warn';
const SEVERIDAD_DISPONIBILIDAD: Readonly<Record<Disponibilidad, SeveridadTag>> = {
  DISPONIBLE: 'success',
  AGOTADO: 'danger',
  PENDIENTE_REPOSICION: 'warn',
};

export interface AvisoLote {
  readonly accion: 'aprobados' | 'descartados';
  readonly cantidad: number;
  /** «2 sin precio, 1 que ya no estaban pendientes»; vacío si todo salió bien. */
  readonly omitidos: string;
  /** Borradores que el servidor rechazó con `PRECIO_NO_CONFIRMADO` (siguen seleccionados). */
  readonly porConfirmar: number;
  /** Fotos propuestas que pasaron a productos sin imagen al aprobar (D-64). */
  readonly fotosAsignadas: number;
}

/**
 * Lista de revisión de borradores (RF-PRO-01, RF-PRO-02, D-55): `p-table` con paginación del
 * servidor, filtros por estado, «solo con advertencias», búsqueda con retardo y página del PDF.
 * Edición en un diálogo; «Aprobar seleccionados» y «Descartar» con confirmación (RNF-12). La API
 * decide qué se aprueba: el panel solo evita enviar los borradores sin precio y muestra el resultado
 * de cada uno. Los borradores no llegan a los clientes hasta aprobarse.
 */
@Component({
  selector: 'app-revision',
  imports: [
    FormsModule,
    RouterLink,
    TableModule,
    ButtonModule,
    TagModule,
    CheckboxModule,
    SelectButtonModule,
    InputTextModule,
    IconFieldModule,
    InputIconModule,
    MessageModule,
    ProgressBarModule,
    ConfirmDialogModule,
    FileUploadModule,
    NgTemplateOutlet,
    DialogoBorrador,
    TarjetaBorrador,
  ],
  providers: [ConfirmationService],
  templateUrl: './revision.html',
  styleUrl: './revision.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Revision implements OnInit, OnDestroy {
  protected readonly estado = inject(EstadoImportacion);
  private readonly marcas = inject(EstadoMarcas);
  private readonly ruta = inject(ActivatedRoute);
  private readonly confirmacion = inject(ConfirmationService);
  private readonly avisos = inject(MessageService);

  protected readonly busquedaMaxima = BUSQUEDA_MAXIMA;
  protected readonly tamaniosPagina = [...TAMANIOS_PAGINA_BORRADORES];
  protected readonly filasTabla = computed(() => [...this.estado.elementos()]);
  protected readonly etiquetaDisponibilidad = etiquetaDisponibilidad;
  protected readonly precioDeBorrador = precioDeBorrador;
  protected readonly infoAdvertencia = infoAdvertencia;
  protected readonly advertenciasDeRevision = advertenciasDeRevision;
  protected readonly advertenciasInformativas = advertenciasInformativas;
  protected readonly puedeEditar = puedeEditar;
  protected readonly tieneSinPrecio = tieneSinPrecio;
  protected readonly tienePrecioPorConfirmar = tienePrecioPorConfirmar;
  protected readonly puedeConfirmarPrecio = puedeConfirmarPrecio;
  protected readonly textoPorConfirmar = textoPorConfirmar;
  protected readonly resumenDeAnalisis = resumenDeAnalisis;
  protected readonly fotosEnProceso = fotosEnProceso;
  protected readonly ofreceRecortarFotos = ofreceRecortarFotos;
  protected readonly puedeQuitarFoto = puedeQuitarFoto;
  protected readonly textoFotosPropuestas = textoFotosPropuestas;
  protected readonly avisoFotoHeredada = AVISO_FOTO_HEREDADA;
  protected readonly maxMbPdf = MAX_MB_PDF;

  /** Subida del PDF para recortar las fotos: `null` si no hay una en curso; si no, su porcentaje. */
  protected readonly progresoRecorte = signal<number | null>(null);
  protected readonly asignandoFotos = signal(false);
  /** Ids de borradores con un «Quitar foto» en curso. */
  protected readonly quitandoFoto = signal<ReadonlySet<string>>(new Set());

  /** Menos de 768 px: tarjetas en vez de tabla, filtros colapsables y barra inferior (D-61). */
  protected readonly esMovil = senalPantallaMovil();
  protected readonly filtrosAbiertos = signal(false);

  protected readonly estadoFiltro = signal<EstadoBorrador>('PENDIENTE');
  protected readonly soloAdvertencias = signal(false);
  protected readonly soloPorConfirmar = signal(false);
  /** Ids de borradores con un «Confirmar precio» en curso. */
  protected readonly confirmando = signal<ReadonlySet<string>>(new Set());
  protected readonly texto = signal('');
  protected readonly paginaPdf = signal('');
  protected readonly errorPaginaPdf = signal<string | null>(null);

  protected readonly seleccion = signal<readonly Borrador[]>([]);
  protected readonly ocupado = signal(false);
  protected readonly aviso = signal<AvisoLote | null>(null);
  protected readonly dialogoVisible = signal(false);
  protected readonly enEdicion = signal<Borrador | null>(null);

  /** Estados con su contador: «Pendientes (143)». */
  protected readonly opcionesEstado = computed(() => {
    const totales = this.estado.importacion()?.totales;
    const cuenta: Readonly<Record<EstadoBorrador, number | null>> = {
      PENDIENTE: totales?.pendientes ?? null,
      APROBADO: totales?.aprobados ?? null,
      DESCARTADO: totales?.descartados ?? null,
    };
    return ESTADOS_BORRADOR.map((valor) => ({
      valor,
      etiqueta: `${etiquetaEstadoBorrador(valor)}${cuenta[valor] === null ? '' : ` (${cuenta[valor]})`}`,
    }));
  });

  protected readonly seleccionables = computed(() => this.estadoFiltro() === 'PENDIENTE');
  protected readonly aprobables = computed(() => this.seleccion().filter(puedeAprobar));
  protected readonly seleccionSinPrecio = computed(
    () => this.seleccion().filter((b) => tieneSinPrecio(b)).length,
  );
  protected readonly seleccionPorConfirmar = computed(
    () => this.seleccion().filter((b) => tienePrecioPorConfirmar(b)).length,
  );

  /** Cuántos filtros hay aplicados (para la insignia del botón «Filtros» en el celular). */
  protected readonly cantidadFiltros = computed(
    () =>
      (this.soloAdvertencias() ? 1 : 0) +
      (this.soloPorConfirmar() ? 1 : 0) +
      (this.texto().trim() !== '' ? 1 : 0) +
      (this.paginaPdf().trim() !== '' ? 1 : 0),
  );

  // Paginación numerada del celular: «Página 2 de 7» con botones táctiles.
  protected readonly paginaActual = computed(() => this.estado.consulta().pagina);
  protected readonly totalPaginas = computed(() =>
    Math.max(1, Math.ceil(this.estado.total() / this.estado.consulta().tamanio)),
  );

  protected readonly todosSeleccionados = computed(() => {
    const filas = this.estado.elementos();
    const marcados = new Set(this.seleccion().map((b) => b.id));
    return filas.length > 0 && filas.every((b) => marcados.has(b.id));
  });

  private temporizador: ReturnType<typeof setTimeout> | null = null;

  ngOnInit(): void {
    void this.marcas.asegurarCargada().catch(() => undefined);
    const id = this.ruta.snapshot.paramMap.get('id');
    if (id !== null) {
      void this.estado.abrir(id);
    }
  }

  ngOnDestroy(): void {
    this.cancelarTemporizador();
    this.estado.detenerSeguimientoFotos();
  }

  protected severidad(disponibilidad: Disponibilidad): SeveridadTag {
    return SEVERIDAD_DISPONIBILIDAD[disponibilidad];
  }

  protected nombreMarca(marcaId: string): string {
    return this.marcas.marcas().find((m) => m.id === marcaId)?.nombre ?? '—';
  }

  // ── Filtros y paginación ─────────────────────────────────────────────────────────────

  protected alElegirEstado(valor: EstadoBorrador | null): void {
    if (valor === null) {
      return; // el selector no admite quedar vacío
    }
    this.estadoFiltro.set(valor);
    if (valor !== 'PENDIENTE') {
      this.soloPorConfirmar.set(false); // solo existe entre los pendientes
    }
    this.alElegirFiltro();
  }

  /** Atajo del encabezado: ver (o dejar de ver) solo los que esperan confirmar el precio. */
  protected alternarPorConfirmar(): void {
    const activar = !this.soloPorConfirmar();
    this.soloPorConfirmar.set(activar);
    if (activar) {
      this.estadoFiltro.set('PENDIENTE');
    }
    this.alElegirFiltro();
  }

  protected alEscribir(texto: string): void {
    this.texto.set(texto);
    this.programarFiltros();
  }

  protected alEscribirPaginaPdf(texto: string): void {
    this.paginaPdf.set(texto);
    const limpio = texto.trim();
    if (limpio !== '' && !/^[1-9]\d{0,5}$/.test(limpio)) {
      this.errorPaginaPdf.set('Escribe un número de página, por ejemplo 12.');
      return;
    }
    this.errorPaginaPdf.set(null);
    this.programarFiltros();
  }

  protected alElegirFiltro(): void {
    this.cancelarTemporizador();
    void this.aplicarFiltros();
  }

  protected limpiarFiltros(): void {
    this.cancelarTemporizador();
    this.texto.set('');
    this.paginaPdf.set('');
    this.errorPaginaPdf.set(null);
    this.soloAdvertencias.set(false);
    this.soloPorConfirmar.set(false);
    void this.aplicarFiltros();
  }

  protected readonly hayFiltrosActivos = computed(
    () => this.soloAdvertencias() || this.soloPorConfirmar() || this.texto() !== '' || this.paginaPdf() !== '',
  );

  protected alCambiarPagina(evento: TableLazyLoadEvent): void {
    this.seleccion.set([]);
    void this.estado.irA(evento.first ?? 0, evento.rows ?? this.estado.consulta().tamanio);
  }

  protected irAPagina(pagina: number): void {
    const destino = Math.min(Math.max(1, pagina), this.totalPaginas());
    if (destino === this.paginaActual()) {
      return;
    }
    this.seleccion.set([]);
    void this.estado.irA((destino - 1) * this.estado.consulta().tamanio, this.estado.consulta().tamanio);
  }

  protected alternarFiltros(): void {
    this.filtrosAbiertos.update((abierto) => !abierto);
  }

  // ── Selección en tarjetas (celular) ──────────────────────────────────────────────────

  protected estaSeleccionado(borrador: Borrador): boolean {
    return this.seleccion().some((b) => b.id === borrador.id);
  }

  protected alternarSeleccion(borrador: Borrador, marcado: boolean): void {
    const sinEste = this.seleccion().filter((b) => b.id !== borrador.id);
    this.seleccion.set(marcado ? [...sinEste, borrador] : sinEste);
  }

  protected alternarTodos(marcado: boolean): void {
    this.seleccion.set(marcado ? [...this.estado.elementos()] : []);
  }

  protected reintentar(): void {
    const id = this.ruta.snapshot.paramMap.get('id');
    if (this.estado.importacion() === null && id !== null) {
      void this.estado.abrir(id);
    } else {
      void this.estado.cargar();
    }
  }

  private programarFiltros(): void {
    this.cancelarTemporizador();
    this.temporizador = setTimeout(() => {
      this.temporizador = null;
      void this.aplicarFiltros();
    }, RETARDO_BUSQUEDA_MS);
  }

  private aplicarFiltros(): Promise<void> {
    this.seleccion.set([]);
    const pagina = this.paginaPdf().trim();
    return this.estado.filtrar({
      estado: this.estadoFiltro(),
      busqueda: this.texto(),
      ...(this.soloAdvertencias() ? { conAdvertencias: true } : {}),
      ...(this.soloPorConfirmar() ? { soloPorConfirmar: true } : {}),
      ...(/^[1-9]\d{0,5}$/.test(pagina) ? { paginaPdf: Number(pagina) } : {}),
    });
  }

  private cancelarTemporizador(): void {
    if (this.temporizador !== null) {
      clearTimeout(this.temporizador);
      this.temporizador = null;
    }
  }

  // ── Editar ───────────────────────────────────────────────────────────────────────────

  protected editar(borrador: Borrador): void {
    this.enEdicion.set(borrador);
    this.dialogoVisible.set(true);
  }

  protected alGuardar(borrador: Borrador): void {
    this.seleccion.set([]);
    this.avisos.add({
      severity: 'success',
      summary: 'Borrador actualizado',
      detail: borrador.nombre,
      life: 3000,
    });
  }

  protected alNoEditable(): void {
    void this.estado.cargar();
    void this.estado.refrescarImportacion();
  }

  // ── Confirmar el precio heredado de la ficha ──────────────────────────────────────────

  protected async confirmarPrecio(borrador: Borrador): Promise<void> {
    if (this.confirmando().has(borrador.id)) {
      return;
    }
    this.confirmando.update((ids) => new Set(ids).add(borrador.id));
    try {
      const confirmado = await this.estado.confirmarPrecio(borrador);
      this.seleccion.update((lista) => lista.map((b) => (b.id === borrador.id ? confirmado : b)));
      this.avisos.add({
        severity: 'success',
        summary: 'Precio confirmado',
        detail: `${confirmado.nombre}: ${precioDeBorrador(confirmado.precio)}`,
        life: 3000,
      });
    } catch (error) {
      this.avisos.add({
        severity: 'error',
        summary: 'No se pudo confirmar el precio',
        detail: mensajeDeErrorDeImportacion(error),
        life: 6000,
      });
      void this.estado.cargar();
    } finally {
      this.confirmando.update((ids) => {
        const siguiente = new Set(ids);
        siguiente.delete(borrador.id);
        return siguiente;
      });
    }
  }

  // ── Fotos propuestas desde el PDF (D-64) ─────────────────────────────────────────────

  protected urlFoto(borrador: Borrador): string | null {
    return borrador.foto ? this.estado.urlFoto(borrador.foto.url) : null;
  }

  /** «Quitar foto» con confirmación (RNF-12); el borrador queda sin foto propuesta. */
  protected pedirQuitarFoto(borrador: Borrador): void {
    if (!puedeQuitarFoto(borrador) || this.quitandoFoto().has(borrador.id)) {
      return;
    }
    this.confirmacion.confirm({
      header: 'Quitar foto',
      message: `Se quitará la foto propuesta de «${borrador.nombre}». Al aprobarlo, el producto quedará sin imagen y podrás subir la tuya desde Productos.`,
      icon: 'pi pi-exclamation-triangle',
      acceptLabel: 'Quitar foto',
      acceptButtonProps: { severity: 'danger' },
      rejectLabel: 'Cancelar',
      rejectButtonProps: { severity: 'secondary', outlined: true },
      accept: () => void this.quitarFoto(borrador),
    });
  }

  async quitarFoto(borrador: Borrador): Promise<void> {
    this.quitandoFoto.update((ids) => new Set(ids).add(borrador.id));
    try {
      const actualizado = await this.estado.quitarFoto(borrador);
      this.seleccion.update((lista) => lista.map((b) => (b.id === borrador.id ? actualizado : b)));
      this.avisos.add({
        severity: 'success',
        summary: 'Foto quitada',
        detail: actualizado.nombre,
        life: 3000,
      });
    } catch (error) {
      this.avisos.add({
        severity: 'error',
        summary: 'No se pudo quitar la foto',
        detail: mensajeDeErrorDeImportacion(error),
        life: 6000,
      });
      void this.estado.cargar();
    } finally {
      this.quitandoFoto.update((ids) => {
        const siguiente = new Set(ids);
        siguiente.delete(borrador.id);
        return siguiente;
      });
    }
  }

  /** «Recortar fotos»: el Vendedor vuelve a elegir el mismo PDF de esta importación. */
  async recortarFotos(evento: FileUploadHandlerEvent, cargador: FileUpload): Promise<void> {
    const archivo = evento.files[0];
    cargador.clear();
    if (archivo === undefined || this.progresoRecorte() !== null) {
      return;
    }
    const invalido = validarArchivoPdf(archivo);
    if (invalido !== null) {
      this.avisos.add({ severity: 'error', summary: 'No se pueden recortar las fotos', detail: invalido, life: 6000 });
      return;
    }
    this.progresoRecorte.set(0);
    try {
      await this.estado.recortarFotos(archivo, (porcentaje) => this.progresoRecorte.set(porcentaje));
      this.avisos.add({
        severity: 'info',
        summary: 'Preparando fotos',
        detail: 'Puedes seguir revisando: las fotos aparecerán solas al terminar.',
        life: 5000,
      });
    } catch (error) {
      this.avisos.add({
        severity: 'error',
        summary: 'No se pueden recortar las fotos',
        detail: mensajeDeErrorDeImportacion(error),
        life: 8000,
      });
    } finally {
      this.progresoRecorte.set(null);
    }
  }

  /** «Asignar fotos a los productos sin imagen» (borradores ya aprobados). */
  async asignarFotos(): Promise<void> {
    if (this.asignandoFotos()) {
      return;
    }
    this.asignandoFotos.set(true);
    try {
      const resultado = await this.estado.asignarFotos();
      if (resultado !== null) {
        this.avisos.add({
          severity: resultado.asignadas > 0 ? 'success' : 'info',
          summary: 'Fotos de los productos',
          detail: textoAsignacionFotos(resultado),
          life: 6000,
        });
      }
    } catch (error) {
      this.avisos.add({
        severity: 'error',
        summary: 'No se pudieron asignar las fotos',
        detail: mensajeDeErrorDeImportacion(error),
        life: 6000,
      });
    } finally {
      this.asignandoFotos.set(false);
    }
  }

  // ── Aprobar y descartar (RNF-12: siempre con confirmación) ───────────────────────────

  protected pedirAprobar(): void {
    const aprobables = this.aprobables();
    if (aprobables.length === 0 || this.ocupado()) {
      return;
    }
    const sinPrecio = this.seleccionSinPrecio();
    const porConfirmar = this.seleccionPorConfirmar();
    const omitidos =
      (sinPrecio > 0
        ? ` ${sinPrecio === 1 ? '1 borrador sin precio no se aprobará' : `${sinPrecio} borradores sin precio no se aprobarán`}: escribe su precio primero.`
        : '') +
      (porConfirmar > 0
        ? ` ${textoPorConfirmar(porConfirmar)} y no se aprobará${porConfirmar === 1 ? '' : 'n'} hasta entonces.`
        : '');
    this.confirmacion.confirm({
      header: 'Aprobar borradores',
      message: `Se crearán ${aprobables.length === 1 ? '1 producto' : `${aprobables.length} productos`} y se publicarán en el catálogo de tus clientes.${omitidos}`,
      icon: 'pi pi-check-circle',
      acceptLabel: 'Aprobar',
      rejectLabel: 'Cancelar',
      rejectButtonProps: { severity: 'secondary', outlined: true },
      accept: () => void this.aprobar(aprobables),
    });
  }

  protected pedirDescartar(): void {
    const pendientes = this.seleccion().filter(puedeEditar);
    if (pendientes.length === 0 || this.ocupado()) {
      return;
    }
    this.confirmacion.confirm({
      header: 'Descartar borradores',
      message: `Se descartarán ${pendientes.length === 1 ? '1 borrador' : `${pendientes.length} borradores`}. No llegarán a los clientes y no se pueden recuperar.`,
      icon: 'pi pi-exclamation-triangle',
      acceptLabel: 'Descartar',
      acceptButtonProps: { severity: 'danger' },
      rejectLabel: 'Cancelar',
      rejectButtonProps: { severity: 'secondary', outlined: true },
      accept: () => void this.descartar(pendientes),
    });
  }

  async aprobar(borradores: readonly Borrador[]): Promise<void> {
    await this.ejecutarLote(borradores, 'aprobados', (ids) => this.estado.aprobar(ids));
  }

  /** Fotos asignadas en la última aprobación (solo la respuesta de aprobar las trae). */
  private fotosDe(resumen: ResumenLote): number {
    return 'fotosAsignadas' in resumen && typeof resumen.fotosAsignadas === 'number'
      ? resumen.fotosAsignadas
      : 0;
  }

  async descartar(borradores: readonly Borrador[]): Promise<void> {
    await this.ejecutarLote(borradores, 'descartados', (ids) => this.estado.descartar(ids));
  }

  private async ejecutarLote(
    borradores: readonly Borrador[],
    accion: AvisoLote['accion'],
    enviar: (ids: readonly string[]) => Promise<ResumenLote>,
  ): Promise<void> {
    if (this.ocupado()) {
      return;
    }
    this.ocupado.set(true);
    this.aviso.set(null);
    try {
      const ids = borradores.map((b) => b.id).slice(0, MAXIMO_IDS_POR_LOTE);
      const resumen = await enviar(ids);
      // Los que faltan confirmar el precio siguen seleccionados (ya con los datos recargados).
      const sinConfirmar = new Set(
        resumen.fallidos.filter((f) => f.error === ERROR_PRECIO_NO_CONFIRMADO).map((f) => f.id),
      );
      const filasActuales = new Map(this.estado.elementos().map((b) => [b.id, b]));
      this.seleccion.set(
        borradores.filter((b) => sinConfirmar.has(b.id)).map((b) => filasActuales.get(b.id) ?? b),
      );
      this.aviso.set({
        accion,
        cantidad: resumen.correctos.length,
        omitidos: descripcionDeFallidos(
          resumen.fallidos.filter((f) => f.error !== ERROR_PRECIO_NO_CONFIRMADO),
        ),
        porConfirmar: sinConfirmar.size,
        fotosAsignadas: this.fotosDe(resumen),
      });
      this.avisos.add({
        severity: resumen.fallidos.length > 0 ? 'warn' : 'success',
        summary: accion === 'aprobados' ? 'Borradores aprobados' : 'Borradores descartados',
        detail:
          `${resumen.correctos.length} ${accion}` +
          (sinConfirmar.size > 0 ? `; ${textoPorConfirmar(sinConfirmar.size)}` : '') +
          (resumen.fallidos.length > sinConfirmar.size
            ? `; ${resumen.fallidos.length - sinConfirmar.size} no se pudieron procesar`
            : ''),
        life: 5000,
      });
    } catch (error) {
      this.avisos.add({
        severity: 'error',
        summary: accion === 'aprobados' ? 'No se pudo aprobar' : 'No se pudo descartar',
        detail: mensajeDeErrorDeImportacion(error),
        life: 6000,
      });
      void this.estado.cargar();
    } finally {
      this.ocupado.set(false);
    }
  }
}
