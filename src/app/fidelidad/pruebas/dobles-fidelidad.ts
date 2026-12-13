import { Mock } from 'vitest';

import { ApiFidelidad } from '../aplicacion/puertos';

export interface ApiFidelidadFalsa extends ApiFidelidad {
  programaActivo: Mock<() => Promise<boolean>>;
  cambiarPrograma: Mock<(activo: boolean) => Promise<boolean>>;
}

export function crearApiFidelidadFalsa(activo = true): ApiFidelidadFalsa {
  return {
    programaActivo: vi.fn().mockResolvedValue(activo),
    cambiarPrograma: vi.fn(async (valor: boolean) => valor),
  } as unknown as ApiFidelidadFalsa;
}
