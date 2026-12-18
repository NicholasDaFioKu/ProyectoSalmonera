import fs from 'node:fs';
import path from 'node:path';
import { validarConfig } from '@/rules/config';
import type { ConfigClaudio } from '@/domain/config';

/**
 * Carga los JSON desde config/ en Node (CLI `npm run sim`). La app web los importa al compilar
 * (src/core/runtime.ts): tras editar config/*.json basta guardar en `npm run dev` o volver a desplegar.
 */
export function cargarConfig(
  dir = path.join(/* turbopackIgnore: true */ process.cwd(), 'config'),
): ConfigClaudio {
  const leer = (f: string) => JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'));
  return validarConfig({
    parametros: leer('parametros.json'),
    modulos: leer('modulos.json'),
    destinatarios: leer('destinatarios.json'),
    app: leer('app.json'),
  });
}
