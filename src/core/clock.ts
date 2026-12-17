export type TickListener = (now: number) => void;

export interface EstadoReloj {
  now: number;
  corriendo: boolean;
  velocidad: number;
  tickMs: number;
  minPorTick: number;
}

/**
 * Reloj de simulación. Cada tick avanza `minPorTick` minutos simulados; el intervalo real entre ticks
 * es tickMs / velocidad. Con los valores por defecto (5000 ms, 5 min) 1 s real = 1 min simulado.
 * Toda la lógica de reglas usa `now` (tiempo simulado), por eso los tests llaman a tick() a mano.
 */
export class SimClock {
  now: number;
  velocidad = 1;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private listeners: TickListener[] = [];

  constructor(
    inicio: number,
    readonly tickMs: number,
    readonly minPorTick: number,
  ) {
    this.now = inicio;
  }

  get corriendo() {
    return this.timer !== null;
  }

  /** Suscribe un listener. Se llaman en orden de registro. */
  onTick(l: TickListener): () => void {
    this.listeners.push(l);
    return () => {
      this.listeners = this.listeners.filter((x) => x !== l);
    };
  }

  /** Avanza un paso y notifica (sincrónico). */
  tick(): number {
    this.now += this.minPorTick * 60_000;
    for (const l of this.listeners) l(this.now);
    return this.now;
  }

  start() {
    if (this.timer) return;
    const loop = () => {
      this.timer = setTimeout(loop, this.tickMs / this.velocidad);
      try {
        this.tick();
      } catch (e) {
        console.error('[clock] error en tick', e);
      }
    };
    this.timer = setTimeout(loop, this.tickMs / this.velocidad);
  }

  pause() {
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
  }

  setVelocidad(v: number) {
    this.velocidad = Math.min(20, Math.max(0.25, v));
    if (this.timer) {
      this.pause();
      this.start();
    }
  }

  estado(): EstadoReloj {
    return {
      now: this.now,
      corriendo: this.corriendo,
      velocidad: this.velocidad,
      tickMs: this.tickMs,
      minPorTick: this.minPorTick,
    };
  }
}
