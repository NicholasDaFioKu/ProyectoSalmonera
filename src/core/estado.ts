import type { Rango } from '@/domain/config';
import type { ConfigClaudio } from '@/domain/config';
import {
  PARAMETROS,
  type Alerta,
  type Modulo,
  type Nivel,
  type ParametroId,
  type Semaforo,
} from '@/domain/types';
import { MIN } from '@/domain/time';
import { resolverRango } from '@/rules/config';
import { evaluarNivel, peorSemaforo, semaforoDeNivel } from '@/rules/evaluate';

export interface EstadoParametro {
  id: ParametroId;
  valor: number | null;
  ts: number | null;
  nivel: Nivel | null;
  semaforo: Semaforo;
}

export interface EstadoModulo {
  modulo: Modulo;
  semaforo: Semaforo;
  parametros: EstadoParametro[];
  alertasActivas: number;
}

/** Última lectura conocida por módulo/parámetro (de Historial o de los datos del cliente). */
export type UltimaLectura = (m: string, p: ParametroId) => { t: number; v: number } | undefined;

/** Un parámetro sin datos en más de N ciclos se muestra en gris. */
export function vencido(cfg: ConfigClaudio, ts: number, now: number) {
  return now - ts >= cfg.app.reglas.sin_datos_ciclos * cfg.app.simulacion.min_sim_por_tick * MIN;
}

export function rangoDe(cfg: ConfigClaudio, m: Modulo, p: ParametroId): Rango | null {
  return resolverRango(cfg.parametros.parametros[p], m);
}

/**
 * Semáforo por módulo: rojo si hay valores críticos o alertas críticas activas; amarillo si hay
 * advertencias o alertas de sensor; gris si no llega ningún dato; verde en otro caso.
 * Función pura: la usan los comandos del chat y también el dashboard en el navegador.
 */
export function estadoModulos(
  cfg: ConfigClaudio,
  ultima: UltimaLectura,
  alertasActivas: Alerta[],
  now: number,
): EstadoModulo[] {
  return cfg.modulos.map((m) => {
    const parametros = PARAMETROS.map((p): EstadoParametro => {
      const u = ultima(m.id, p);
      if (!u || vencido(cfg, u.t, now))
        return { id: p, valor: u?.v ?? null, ts: u?.t ?? null, nivel: null, semaforo: 'gris' };
      const r = rangoDe(cfg, m, p);
      const nivel = r ? evaluarNivel(u.v, r).nivel : 'optimo';
      return { id: p, valor: u.v, ts: u.t, nivel, semaforo: semaforoDeNivel(nivel) };
    });
    const activas = alertasActivas.filter((a) => a.modulo_id === m.id);
    const porAlertas: Semaforo[] = activas.map((a) => (a.severidad === 'critica' ? 'rojo' : 'amarillo'));
    const conDatos = parametros.filter((p) => p.semaforo !== 'gris');
    const semaforo = conDatos.length
      ? peorSemaforo(...conDatos.map((p) => p.semaforo), ...porAlertas)
      : 'gris';
    return { modulo: m, semaforo, parametros, alertasActivas: activas.length };
  });
}
