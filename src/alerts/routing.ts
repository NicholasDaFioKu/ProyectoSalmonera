import type { DefParametro } from '@/domain/config';
import type { GrupoId, Severidad } from '@/domain/types';

/**
 * Ruteo de destinatarios:
 *  - alertas de sensor → mantencion
 *  - resto → el grupo configurado en parametros.json (O₂/T°/caudal → operacion; químicos → calidad_agua)
 *  - escalamientos → jefatura (ver AlertEngine)
 */
export function destinatarioPara(def: DefParametro, severidad: Severidad): GrupoId {
  return severidad === 'sensor' ? 'mantencion' : def.destinatario;
}

export const GRUPO_ESCALAMIENTO: GrupoId = 'jefatura';
