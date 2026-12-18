import type { Alerta, EscenarioActivo, Lectura, Mensaje } from '@/domain/types';
import type { EstadoReloj } from './clock';

export interface EstadoSim {
  reloj: EstadoReloj;
  escenarios: Record<string, EscenarioActivo[]>;
}

export interface Eventos {
  lecturas: Lectura[];
  alerta: Alerta;
  mensaje: Mensaje;
  sim: EstadoSim;
  /** La demo se reinició: los clientes deben recargar el estado completo. */
  reset: { at: number };
}

type Handler<K extends keyof Eventos> = (v: Eventos[K]) => void;

/** Bus de eventos tipado. El motor publica; la UI (useClaudio) y otros consumidores se suscriben. */
export class Bus {
  private handlers = new Map<keyof Eventos, Set<(v: never) => void>>();

  on<K extends keyof Eventos>(evento: K, h: Handler<K>): () => void {
    let set = this.handlers.get(evento);
    if (!set) this.handlers.set(evento, (set = new Set()));
    set.add(h as (v: never) => void);
    return () => set.delete(h as (v: never) => void);
  }

  emit<K extends keyof Eventos>(evento: K, valor: Eventos[K]) {
    for (const h of (this.handlers.get(evento) ?? []) as Set<Handler<K>>) {
      try {
        h(valor);
      } catch (e) {
        console.error(`[bus] error en handler de "${evento}"`, e);
      }
    }
  }
}
