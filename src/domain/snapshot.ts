import type { ConfigClaudio } from './config';
import type { Alerta, Mensaje } from './types';
import type { EstadoSim } from '@/core/bus';

export interface Punto {
  t: number;
  v: number;
}

/** Estado completo que la UI toma al iniciar; luego se actualiza con los eventos del bus. */
export interface Snapshot {
  cfg: ConfigClaudio;
  sim: EstadoSim;
  /** clave "M1|oxigeno" → series de telemetría y mediciones manuales (ventana historial_min). */
  series: Record<string, { tele: Punto[]; manual: Punto[] }>;
  alertas: Alerta[];
  mensajes: Mensaje[];
}

export const claveSerie = (modulo: string, parametro: string) => `${modulo}|${parametro}`;
