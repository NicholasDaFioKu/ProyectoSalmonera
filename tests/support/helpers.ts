import parametros from '@config/parametros.json';
import modulos from '@config/modulos.json';
import destinatarios from '@config/destinatarios.json';
import app from '@config/app.json';
import { validarConfig } from '@/rules/config';
import type { ConfigClaudio } from '@/domain/config';

/** Config real del repo (copia profunda para que cada test pueda modificarla). */
type RawConfig = {
  parametros: typeof parametros;
  modulos: typeof modulos;
  destinatarios: typeof destinatarios;
  app: typeof app;
};

export function configTest(mod?: (raw: RawConfig) => void): ConfigClaudio {
  const raw = structuredClone({ parametros, modulos, destinatarios, app });
  mod?.(raw);
  return validarConfig(raw);
}

/** 2026-01-01 06:00 UTC */
export const T0 = Date.UTC(2026, 0, 1, 6, 0);
