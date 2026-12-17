import type {
  ConfigApp,
  ConfigClaudio,
  ConfigParametros,
  DefParametro,
  Destinatario,
  Rango,
} from '@/domain/config';
import { ETAPAS, GRUPOS, PARAMETROS, type GrupoId, type Modulo, type ParametroId } from '@/domain/types';

export class ConfigError extends Error {
  constructor(errores: string[]) {
    super(`Configuración inválida:\n - ${errores.join('\n - ')}`);
    this.name = 'ConfigError';
  }
}

/**
 * Rango aplicable a un parámetro en un módulo.
 * Precedencia: por_etapa > por_tipo_agua > default.
 */
export function resolverRango(def: DefParametro, modulo: Pick<Modulo, 'etapa' | 'tipo_agua'>): Rango | null {
  return (
    def.rangos.por_etapa?.[modulo.etapa] ??
    def.rangos.por_tipo_agua?.[modulo.tipo_agua] ??
    def.rangos.default ??
    null
  );
}

const CLAVES_RANGO: (keyof Rango)[] = [
  'optimo_min',
  'optimo_max',
  'alerta_min',
  'alerta_max',
  'critico_min',
  'critico_max',
];

function validarRango(r: Rango, donde: string, errores: string[]) {
  for (const k of CLAVES_RANGO) {
    const v = r[k];
    if (v !== null && v !== undefined && typeof v !== 'number')
      errores.push(`${donde}.${k} debe ser número o null`);
    if (v === undefined) r[k] = null; // tolera claves omitidas
  }
  // Orden esperado en el extremo inferior: critico_min ≤ alerta_min ≤ optimo_min
  const bajos = [r.critico_min, r.alerta_min, r.optimo_min].filter((x): x is number => x !== null);
  const altos = [r.optimo_max, r.alerta_max, r.critico_max].filter((x): x is number => x !== null);
  for (let i = 1; i < bajos.length; i++)
    if (bajos[i] < bajos[i - 1]) errores.push(`${donde}: se espera critico_min ≤ alerta_min ≤ optimo_min`);
  for (let i = 1; i < altos.length; i++)
    if (altos[i] < altos[i - 1]) errores.push(`${donde}: se espera optimo_max ≤ alerta_max ≤ critico_max`);
}

/** Valida y normaliza los JSON de config. Lanza ConfigError con todos los problemas encontrados. */
export function validarConfig(raw: {
  parametros: unknown;
  modulos: unknown;
  destinatarios: unknown;
  app: unknown;
}): ConfigClaudio {
  const errores: string[] = [];
  const parametros = raw.parametros as ConfigParametros;
  const modulos = (raw.modulos as { modulos: Modulo[] })?.modulos;
  const grupos = (raw.destinatarios as { grupos: Record<GrupoId, Destinatario> })?.grupos;
  const app = raw.app as ConfigApp;

  if (!parametros?.parametros) errores.push('parametros.json: falta "parametros"');
  if (!Array.isArray(modulos) || modulos.length === 0) errores.push('modulos.json: falta lista "modulos"');
  if (!grupos) errores.push('destinatarios.json: falta "grupos"');
  if (!app?.simulacion || !app?.reglas) errores.push('app.json: faltan "simulacion" o "reglas"');
  if (errores.length) throw new ConfigError(errores);

  for (const g of GRUPOS) if (!grupos[g]) errores.push(`destinatarios.json: falta grupo "${g}"`);

  for (const p of PARAMETROS) {
    const def = parametros.parametros[p];
    if (!def) {
      errores.push(`parametros.json: falta parámetro "${p}"`);
      continue;
    }
    if (!GRUPOS.includes(def.destinatario)) errores.push(`${p}.destinatario inválido: "${def.destinatario}"`);
    if (def.rangos.default) validarRango(def.rangos.default, `${p}.default`, errores);
    for (const [k, r] of Object.entries(def.rangos.por_etapa ?? {}))
      validarRango(r, `${p}.por_etapa.${k}`, errores);
    for (const [k, r] of Object.entries(def.rangos.por_tipo_agua ?? {}))
      validarRango(r, `${p}.por_tipo_agua.${k}`, errores);
  }

  const ids = new Set<string>();
  for (const m of modulos) {
    if (ids.has(m.id)) errores.push(`modulos.json: id duplicado "${m.id}"`);
    ids.add(m.id);
    if (!ETAPAS.includes(m.etapa)) errores.push(`${m.id}: etapa inválida "${m.etapa}"`);
    if (!['dulce', 'salobre', 'mar'].includes(m.tipo_agua)) errores.push(`${m.id}: tipo_agua inválido`);
    for (const p of PARAMETROS) {
      const def = parametros.parametros[p];
      if (def && !resolverRango(def, m))
        errores.push(`${p}: sin rango para ${m.id} (${m.etapa}/${m.tipo_agua})`);
    }
  }

  if (errores.length) throw new ConfigError(errores);
  return { parametros, modulos, grupos, app };
}

export function defParametro(cfg: ConfigClaudio, p: ParametroId): DefParametro {
  return cfg.parametros.parametros[p];
}

export function formatearValor(cfg: ConfigClaudio, p: ParametroId, v: number): string {
  return v.toFixed(cfg.parametros.parametros[p].decimales);
}
