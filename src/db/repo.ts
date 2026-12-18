import type { Alerta, GrupoId, Lectura, Mensaje } from '@/domain/types';

/**
 * Persistencia. El núcleo solo conoce esta interfaz: en memoria en el prototipo
 * (navegador, CLI y tests), y Postgres/Turso si a futuro se necesita estado compartido.
 */
export interface Repositorio {
  guardarLecturas(ls: Lectura[]): void;
  lecturasDesde(ts: number): Lectura[];
  /** Inserta o actualiza. */
  guardarAlerta(a: Alerta): void;
  alertas(): Alerta[];
  guardarMensaje(m: Omit<Mensaje, 'id'>): Mensaje;
  mensajes(grupo?: GrupoId, limite?: number): Mensaje[];
  getMeta(clave: string): string | null;
  setMeta(clave: string, valor: string): void;
  /** Borra lecturas anteriores a ts (control de tamaño). */
  purgarLecturas(antesDe: number): number;
  /** Deja la base vacía (botón "reiniciar demo"). */
  reset(): void;
}

export class MemoryRepo implements Repositorio {
  private lecturas: Lectura[] = [];
  private alertasMap = new Map<string, Alerta>();
  private msgs: Mensaje[] = [];
  private meta = new Map<string, string>();

  guardarLecturas(ls: Lectura[]) {
    this.lecturas.push(...ls);
  }
  lecturasDesde(ts: number) {
    return this.lecturas.filter((l) => l.timestamp >= ts);
  }
  guardarAlerta(a: Alerta) {
    this.alertasMap.set(a.id, { ...a });
  }
  alertas() {
    return [...this.alertasMap.values()].map((a) => ({ ...a }));
  }
  guardarMensaje(m: Omit<Mensaje, 'id'>): Mensaje {
    const msg = { ...m, id: this.msgs.length + 1 };
    this.msgs.push(msg);
    return msg;
  }
  mensajes(grupo?: GrupoId, limite = 500) {
    return this.msgs.filter((m) => !grupo || m.grupo === grupo).slice(-limite);
  }
  getMeta(k: string) {
    return this.meta.get(k) ?? null;
  }
  setMeta(k: string, v: string) {
    this.meta.set(k, v);
  }
  purgarLecturas(antesDe: number) {
    const n = this.lecturas.length;
    this.lecturas = this.lecturas.filter((l) => l.timestamp >= antesDe);
    return n - this.lecturas.length;
  }
  reset() {
    this.lecturas = [];
    this.alertasMap.clear();
    this.msgs = [];
    this.meta.clear();
  }
}
