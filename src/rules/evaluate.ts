import type { Rango, ReglaTendencia } from '@/domain/config';
import type { Nivel, Semaforo } from '@/domain/types';
import { MIN } from '@/domain/time';

export interface Evaluacion {
  nivel: Nivel;
  /** Umbral cruzado (si hay), y hacia qué lado. */
  umbral: number | null;
  lado: 'alto' | 'bajo' | null;
}

/** Regla 1: compara un valor contra el rango de la etapa del módulo. */
export function evaluarNivel(v: number, r: Rango): Evaluacion {
  if (r.critico_min !== null && v < r.critico_min)
    return { nivel: 'critica', umbral: r.critico_min, lado: 'bajo' };
  if (r.critico_max !== null && v > r.critico_max)
    return { nivel: 'critica', umbral: r.critico_max, lado: 'alto' };
  if (r.alerta_min !== null && v < r.alerta_min)
    return { nivel: 'advertencia', umbral: r.alerta_min, lado: 'bajo' };
  if (r.alerta_max !== null && v > r.alerta_max)
    return { nivel: 'advertencia', umbral: r.alerta_max, lado: 'alto' };
  const enOptimo =
    (r.optimo_min === null || v >= r.optimo_min) && (r.optimo_max === null || v <= r.optimo_max);
  return { nivel: enOptimo ? 'optimo' : 'aceptable', umbral: null, lado: null };
}

export function semaforoDeNivel(n: Nivel | null): Semaforo {
  if (n === null) return 'gris';
  if (n === 'critica') return 'rojo';
  if (n === 'advertencia') return 'amarillo';
  return 'verde';
}

const ORDEN: Semaforo[] = ['verde', 'gris', 'amarillo', 'rojo'];
export function peorSemaforo(...s: Semaforo[]): Semaforo {
  return s.reduce((a, b) => (ORDEN.indexOf(b) > ORDEN.indexOf(a) ? b : a), 'verde' as Semaforo);
}

export interface ResultadoTendencia {
  /** Cambio (último − primero) dentro de la ventana; null si no hay datos suficientes. */
  delta: number | null;
  disparada: boolean;
}

/**
 * Regla 3: tasa de cambio anómala. Compara el último valor con el más antiguo dentro de la ventana
 * (p. ej. O₂ baja > 1 mg/L en 10 min), aunque el valor siga en rango.
 */
export function evaluarTendencia(
  serie: { t: number; v: number }[],
  regla: ReglaTendencia,
  now: number,
): ResultadoTendencia {
  const desde = now - regla.ventana_min * MIN;
  const ventana = serie.filter((p) => p.t >= desde && p.t <= now);
  if (ventana.length < 2) return { delta: null, disparada: false };
  const delta = ventana.at(-1)!.v - ventana[0].v;
  const disparada =
    (regla.direccion !== 'baja' && delta > regla.delta) ||
    (regla.direccion !== 'sube' && -delta > regla.delta);
  return { delta, disparada };
}
