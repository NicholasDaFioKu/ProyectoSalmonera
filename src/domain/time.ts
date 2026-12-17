/**
 * El tiempo simulado se maneja en UTC para que servidor (p. ej. Render, en UTC) y navegador
 * muestren la misma hora sin depender de la zona horaria de la máquina.
 */

export const MIN = 60_000;

/** Timestamp UTC de hoy a la hora "HH:MM" indicada. */
export function inicioSimulacion(hhmm: string, base = new Date()): number {
  const [h, m] = hhmm.split(':').map(Number);
  return Date.UTC(base.getUTCFullYear(), base.getUTCMonth(), base.getUTCDate(), h, m);
}

export function hhmm(ts: number): string {
  const d = new Date(ts);
  return `${String(d.getUTCHours()).padStart(2, '0')}:${String(d.getUTCMinutes()).padStart(2, '0')}`;
}

/** Minutos desde la medianoche (UTC) del timestamp. */
export function minutoDelDia(ts: number): number {
  const d = new Date(ts);
  return d.getUTCHours() * 60 + d.getUTCMinutes();
}

export function duracion(ms: number): string {
  const min = Math.round(ms / MIN);
  if (min < 60) return `${min} min`;
  return `${Math.floor(min / 60)} h ${min % 60} min`;
}
