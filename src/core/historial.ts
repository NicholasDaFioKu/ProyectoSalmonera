import type { Fuente, Lectura, ParametroId } from '@/domain/types';

export interface Punto {
  t: number;
  v: number;
}

/**
 * Buffer en memoria con las últimas `ventanaMs` de lecturas por módulo/parámetro/fuente.
 * Lo usan las reglas (persistencia, tendencia, sensor plano, contraste) y los gráficos.
 */
export class Historial {
  private series = new Map<string, Punto[]>();
  private sensores = new Map<string, string>();

  constructor(private ventanaMs: number) {}

  private key(m: string, p: ParametroId, f: Fuente) {
    return `${m}|${p}|${f}`;
  }

  agregar(l: Lectura) {
    const k = this.key(l.modulo_id, l.parametro, l.fuente);
    let s = this.series.get(k);
    if (!s) this.series.set(k, (s = []));
    s.push({ t: l.timestamp, v: l.valor });
    if (l.fuente === 'telemetria') this.sensores.set(`${l.modulo_id}|${l.parametro}`, l.sensor_id);
    const limite = l.timestamp - this.ventanaMs;
    while (s.length && s[0].t < limite) s.shift();
  }

  serie(m: string, p: ParametroId, f: Fuente = 'telemetria'): Punto[] {
    return this.series.get(this.key(m, p, f)) ?? [];
  }

  ultima(m: string, p: ParametroId, f: Fuente = 'telemetria'): Punto | undefined {
    return this.serie(m, p, f).at(-1);
  }

  sensorId(m: string, p: ParametroId): string | undefined {
    return this.sensores.get(`${m}|${p}`);
  }

  limpiar() {
    this.series.clear();
    this.sensores.clear();
  }
}
