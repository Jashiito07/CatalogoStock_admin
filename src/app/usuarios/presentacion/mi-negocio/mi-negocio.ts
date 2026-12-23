import { ChangeDetectionStrategy, Component, inject, OnInit, signal } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule } from '@angular/forms';
import { MessageService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { CardModule } from 'primeng/card';
import { InputTextModule } from 'primeng/inputtext';
import { MessageModule } from 'primeng/message';
import { SelectModule } from 'primeng/select';

import { ErrorApi } from '../../../compartido/aplicacion/error-api';
import { MENSAJE_ERROR_DESCONOCIDO } from '../../../compartido/infraestructura/http/interceptor-errores';
import { ProgramaFidelidad } from '../../../fidelidad/presentacion/programa-fidelidad/programa-fidelidad';
import { CuentasBancarias } from '../../../pagos/presentacion/cuentas-bancarias/cuentas-bancarias';
import { ApiPerfilComercial } from '../../aplicacion/perfil-comercial.puerto';
import {
  CampoPerfilComercial,
  normalizarCostoDelivery,
  normalizarWhatsapp,
  perfilCompleto,
  PROVINCIAS_ECUADOR,
  validarPerfilComercial,
  whatsappNacional,
} from '../../dominio/perfil-comercial';

export const MENSAJE_PERFIL_GUARDADO = 'Datos de tu negocio guardados';

type Estado = 'cargando' | 'listo' | 'error';

/**
 * «Mi negocio» (RF-USU-08, T-1.4): el Vendedor completa el nombre comercial, la ciudad, la
 * provincia y el WhatsApp de su tienda. Es lo que la app mostrará al Cliente para contactarlo
 * (F9). Valida igual que la API y muestra los errores de cada campo; al guardar avisa con un
 * toast (RNF-12). Se abre desde el menú de cuenta de la barra superior.
 */
@Component({
  selector: 'app-mi-negocio',
  imports: [
    ReactiveFormsModule,
    CardModule,
    InputTextModule,
    SelectModule,
    ButtonModule,
    MessageModule,
    CuentasBancarias,
    ProgramaFidelidad,
  ],
  templateUrl: './mi-negocio.html',
  styleUrl: './mi-negocio.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MiNegocio implements OnInit {
  private readonly api = inject(ApiPerfilComercial);
  private readonly avisos = inject(MessageService);

  protected readonly provincias = PROVINCIAS_ECUADOR.map((nombre) => ({ etiqueta: nombre, valor: nombre }));
  protected readonly formulario = inject(NonNullableFormBuilder).group({
    nombreComercial: [''],
    ciudad: [''],
    provincia: [''],
    whatsapp: [''],
    costoDelivery: [''],
  });

  protected readonly estado = signal<Estado>('cargando');
  protected readonly completo = signal(false);
  protected readonly guardando = signal(false);
  protected readonly intentoGuardar = signal(false);
  protected readonly error = signal<string | null>(null);
  /** Errores por campo: los locales al guardar y los que devuelve la API (400). */
  protected readonly errores = signal<Partial<Record<CampoPerfilComercial, string>>>({});

  ngOnInit(): void {
    void this.cargar();
  }

  protected async cargar(): Promise<void> {
    this.estado.set('cargando');
    try {
      const perfil = await this.api.obtener();
      this.formulario.reset({
        nombreComercial: perfil.nombreComercial ?? '',
        ciudad: perfil.ciudad ?? '',
        provincia: perfil.provincia ?? '',
        whatsapp: whatsappNacional(perfil.whatsapp),
        costoDelivery: perfil.costoDelivery,
      });
      this.completo.set(perfilCompleto(perfil));
      this.estado.set('listo');
    } catch {
      this.estado.set('error');
    }
  }

  /** Mensaje del campo (después de intentar guardar o de que la API lo rechace). */
  protected errorDe(campo: CampoPerfilComercial): string | null {
    return this.errores()[campo] ?? null;
  }

  protected async guardar(): Promise<void> {
    if (this.guardando()) return;
    this.intentoGuardar.set(true);
    this.error.set(null);
    const datos = this.formulario.getRawValue();
    const errores = validarPerfilComercial(datos);
    this.errores.set(errores);
    if (Object.keys(errores).length > 0) return;

    this.guardando.set(true);
    try {
      const perfil = await this.api.guardar({
        nombreComercial: datos.nombreComercial.trim(),
        ciudad: datos.ciudad.trim(),
        provincia: datos.provincia,
        // validarPerfilComercial ya garantizó que es un celular válido.
        whatsapp: normalizarWhatsapp(datos.whatsapp) ?? datos.whatsapp,
        costoDelivery: normalizarCostoDelivery(datos.costoDelivery) ?? datos.costoDelivery,
      });
      this.formulario.reset({
        nombreComercial: perfil.nombreComercial ?? '',
        ciudad: perfil.ciudad ?? '',
        provincia: perfil.provincia ?? '',
        whatsapp: whatsappNacional(perfil.whatsapp),
        costoDelivery: perfil.costoDelivery,
      });
      this.completo.set(perfilCompleto(perfil));
      this.avisos.add({
        severity: 'success',
        summary: MENSAJE_PERFIL_GUARDADO,
        detail: 'Tus clientes verán estos datos para contactarte.',
        life: 3000,
      });
    } catch (error) {
      this.mostrarError(error);
    } finally {
      this.guardando.set(false);
    }
  }

  private mostrarError(error: unknown): void {
    if (!(error instanceof ErrorApi)) {
      this.error.set(MENSAJE_ERROR_DESCONOCIDO);
      return;
    }
    const lista = error.detalles?.['errores'];
    if (error.codigo === 'DATOS_INVALIDOS' && Array.isArray(lista)) {
      const porCampo: Partial<Record<CampoPerfilComercial, string>> = {};
      for (const item of lista as { campo?: unknown; errores?: unknown }[]) {
        const campo = item.campo;
        const primero = Array.isArray(item.errores) ? item.errores[0] : undefined;
        if (typeof campo === 'string' && typeof primero === 'string' && campo in this.formulario.controls) {
          porCampo[campo as CampoPerfilComercial] = primero;
        }
      }
      this.errores.set(porCampo);
    }
    this.error.set(error.mensaje);
  }
}
