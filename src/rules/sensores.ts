import { MIN } from '@/domain/time';
import type { Punto } from '@/core/historial';

export interface ResultadoContraste {
  telemetria: number;
  manual: number;
  delta: number;
  tolerancia: number;
  excede: boolean;
}

/**
 * Regla 4: contraste telemetría vs medición manual. Usa la lectura de telemetría más cercana en el tiempo
 * (dentro de ±ventanaMin). Devuelve null si no hay telemetría comparable.
 */
export function contrastar(
  manual: Punto,
  telemetria: Punto[],
  tolerancia: number,
  ventanaMin: number,
): ResultadoContraste | null {
  let mejor: Punto | null = null;
  for (const p of telemetria) {
    const d = Math.abs(p.t - manual.t);
    if (d <= ventanaMin * MIN && (!mejor || d < Math.abs(mejor.t - manual.t))) mejor = p;
  }
  if (!mejor) return null;
  const delta = mejor.v - manual.v;
  return { telemetria: mejor.v, manual: manual.v, delta, tolerancia, excede: Math.abs(delta) > tolerancia };
}

/** Regla 5a: sensor plano (varianza ~0) en las últimas n lecturas. */
export function esPlano(valores: number[], n: number, epsilon = 1e-9): boolean {
  if (valores.length < n) return false;
  const ult = valores.slice(-n);
  return Math.max(...ult) - Math.min(...ult) <= epsilon;
}

/** Regla 5b: sin datos durante `ciclos` ciclos de lectura. */
export function sinDatos(ultimaTs: number, now: number, minPorTick: number, ciclos: number): boolean {
  return now - ultimaTs >= ciclos * minPorTick * MIN;
}
