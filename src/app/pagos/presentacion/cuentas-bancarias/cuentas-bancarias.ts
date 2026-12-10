import { ChangeDetectionStrategy, Component, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ConfirmationService, MessageService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { CardModule } from 'primeng/card';
import { ConfirmDialogModule } from 'primeng/confirmdialog';
import { InputTextModule } from 'primeng/inputtext';
import { MessageModule } from 'primeng/message';
import { SelectModule } from 'primeng/select';

import { mensajeDeErrorDePagos } from '../../aplicacion/mensajes-pagos';
import { ApiPagos } from '../../aplicacion/puertos';
import {
  CampoCuenta,
  cuentasRepetidas,
  DatosCuenta,
  erroresDeCuenta,
  MAXIMO_CUENTAS,
  MENSAJE_CUENTA_REPETIDA,
  normalizarCuenta,
  OPCIONES_TIPO_CUENTA,
  TipoCuenta,
} from '../../dominio/pago';

/** Cuenta en edición: `clave` solo sirve para el `@for`. */
interface Borrador {
  clave: number;
  banco: string;
  tipo: TipoCuenta;
  numero: string;
  titular: string;
  identificacion: string;
}

type Estado = 'cargando' | 'listo' | 'error';

/**
 * Cuentas para recibir transferencias (RF-PAG-02, D-120): hasta 3, en «Mi negocio». El Cliente
 * las ve solo al elegir transferencia en un pedido suyo. Pide confirmación al quitar y avisa al
 * guardar (RNF-12). No son credenciales bancarias: nunca se piden claves ni tarjetas (RN-16).
 */
@Component({
  selector: 'app-cuentas-bancarias',
  imports: [FormsModule, CardModule, ButtonModule, InputTextModule, SelectModule, MessageModule, ConfirmDialogModule],
  providers: [ConfirmationService],
  templateUrl: './cuentas-bancarias.html',
  styleUrl: './cuentas-bancarias.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CuentasBancarias implements OnInit {
  private readonly api = inject(ApiPagos);
  private readonly avisos = inject(MessageService);
  private readonly confirmacion = inject(ConfirmationService);

  protected readonly maximo = MAXIMO_CUENTAS;
  protected readonly tipos = [...OPCIONES_TIPO_CUENTA];

  protected readonly estado = signal<Estado>('cargando');
  protected readonly borradores = signal<readonly Borrador[]>([]);
  protected readonly errores = signal<readonly Partial<Record<CampoCuenta, string>>[]>([]);
  protected readonly guardando = signal(false);
  protected readonly error = signal<string | null>(null);
  private siguienteClave = 0;

  ngOnInit(): void {
    void this.cargar();
  }

  async cargar(): Promise<void> {
    this.estado.set('cargando');
    try {
      const cuentas = await this.api.listarCuentas();
      this.borradores.set(cuentas.map((c) => this.borrador(c)));
      this.errores.set([]);
      this.estado.set('listo');
    } catch {
      this.estado.set('error');
    }
  }

  private borrador(datos?: DatosCuenta): Borrador {
    return {
      clave: this.siguienteClave++,
      banco: datos?.banco ?? '',
      tipo: datos?.tipo ?? 'AHORROS',
      numero: datos?.numero ?? '',
      titular: datos?.titular ?? '',
      identificacion: datos?.identificacion ?? '',
    };
  }

  protected agregar(): void {
    if (this.borradores().length >= MAXIMO_CUENTAS) return;
    this.borradores.update((lista) => [...lista, this.borrador()]);
  }

  protected cambiar(indice: number, campo: CampoCuenta, valor: string): void {
    this.borradores.update((lista) =>
      lista.map((b, i) => (i === indice ? { ...b, [campo]: valor } : b)),
    );
  }

  /** RNF-12: confirmar antes de quitar. Se aplica al guardar. */
  protected quitar(indice: number): void {
    const cuenta = this.borradores()[indice];
    if (cuenta === undefined) return;
    this.confirmacion.confirm({
      key: 'cuentas',
      header: '¿Quitar esta cuenta?',
      message: `${cuenta.banco || 'La cuenta'} dejará de mostrarse a tus clientes cuando guardes.`,
      icon: 'pi pi-exclamation-triangle',
      acceptLabel: 'Quitar',
      rejectLabel: 'Volver',
      acceptButtonProps: { severity: 'danger' },
      rejectButtonProps: { severity: 'secondary', outlined: true },
      accept: () => {
        this.borradores.update((lista) => lista.filter((_, i) => i !== indice));
        this.errores.update((lista) => lista.filter((_, i) => i !== indice));
      },
    });
  }

  protected errorDe(indice: number, campo: CampoCuenta): string | null {
    return this.errores()[indice]?.[campo] ?? null;
  }

  async guardar(): Promise<void> {
    if (this.guardando()) return;
    const datos = this.borradores().map(({ banco, tipo, numero, titular, identificacion }) => ({
      banco,
      tipo,
      numero,
      titular,
      identificacion,
    }));
    const errores = datos.map(erroresDeCuenta);
    for (const repetida of cuentasRepetidas(datos)) {
      errores[repetida] = { ...errores[repetida], numero: MENSAJE_CUENTA_REPETIDA };
    }
    this.errores.set(errores);
    if (errores.some((e) => Object.keys(e).length > 0)) return;
    this.guardando.set(true);
    this.error.set(null);
    try {
      const guardadas = await this.api.guardarCuentas(datos.map(normalizarCuenta));
      this.borradores.set(guardadas.map((c) => this.borrador(c)));
      this.avisos.add({
        severity: 'success',
        summary: 'Cuentas guardadas',
        detail:
          guardadas.length === 0
            ? 'Tus clientes no verán cuentas para transferir.'
            : `Tus clientes verán ${guardadas.length === 1 ? '1 cuenta' : `${guardadas.length} cuentas`} al pagar por transferencia.`,
        life: 4000,
      });
    } catch (error) {
      this.error.set(mensajeDeErrorDePagos(error));
    } finally {
      this.guardando.set(false);
    }
  }
}
