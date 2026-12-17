import fs from 'node:fs';
import path from 'node:path';
import { validarConfig } from '@/rules/config';
import type { ConfigClaudio } from '@/domain/config';

/**
 * Carga los JSON desde config/ (solo Node). Se leen en cada arranque: para cambiar rangos basta
 * editar config/parametros.json y reiniciar el servidor, sin tocar código.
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
