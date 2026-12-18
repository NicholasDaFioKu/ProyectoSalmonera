import type { ConfigClaudio } from '@/domain/config';
import { PARAMETROS, type Lectura, type ParametroId } from '@/domain/types';
import { MIN } from '@/domain/time';
import { AlertEngine, type Notificador } from '@/alerts/AlertEngine';
import type { Repositorio } from '@/db/repo';
import type { TelemetrySource } from '@/simulator/TelemetrySource';
import { Bus } from './bus';
import type { SimClock } from './clock';
import { Historial } from './historial';

export interface DepsClaudio {
  cfg: ConfigClaudio;
  repo: Repositorio;
  clock: SimClock;
  fuente: TelemetrySource;
  notificador: Notificador;
  bus?: Bus;
}

export type ResultadoManual =
  { ok: true; lectura: Lectura; telemetria: number | null } | { ok: false; error: string };

/** Horas simuladas de lecturas que se conservan en el repositorio. */
const RETENCION_HORAS = 48;

/**
 * Orquestador del agente: conecta fuente de telemetría → historial → motor de alertas → notificador,
 * y publica todo en el bus (para la UI). Sin dependencias de Node.
 */
export class Claudio {
  readonly cfg: ConfigClaudio;
  readonly repo: Repositorio;
  readonly clock: SimClock;
  readonly fuente: TelemetrySource;
  readonly bus: Bus;
  readonly historial: Historial;
  readonly alertas: AlertEngine;
  private desuscribir: (() => void)[] = [];
  private ticks = 0;

  constructor(d: DepsClaudio) {
    this.cfg = d.cfg;
    this.repo = d.repo;
    this.clock = d.clock;
    this.fuente = d.fuente;
    this.bus = d.bus ?? new Bus();
    this.historial = new Historial(d.cfg.app.historial_min * MIN);
    this.alertas = new AlertEngine(d.cfg, this.historial, d.repo, d.notificador, d.clock.now, (a) =>
      this.bus.emit('alerta', a),
    );
  }

  /** Recupera historial y alertas desde el repositorio (útil si a futuro se persiste en una base externa). */
  restaurar() {
    const desde = this.clock.now - this.cfg.app.historial_min * MIN;
    for (const l of this.repo.lecturasDesde(desde)) this.historial.agregar(l);
    this.alertas.restaurar(this.repo.alertas());
  }

  iniciar() {
    // Orden importante: primero la fuente (genera lecturas del tick), después la vigilancia del motor.
    this.desuscribir.push(this.fuente.onLecturas((lote) => this.ingerir(lote)));
    this.fuente.start();
    this.desuscribir.push(this.clock.onTick((now) => this.alTick(now)));
  }

  detener() {
    this.clock.pause();
    this.fuente.stop();
    for (const d of this.desuscribir) d();
    this.desuscribir = [];
  }

  /** Procesa un lote de lecturas (telemetría y/o manuales). */
  ingerir(lote: Lectura[]) {
    if (!lote.length) return;
    this.repo.guardarLecturas(lote);
    for (const l of lote) this.historial.agregar(l);
    for (const l of lote) if (l.fuente === 'telemetria') this.alertas.procesarTelemetria(l);
    for (const l of lote) if (l.fuente === 'manual') this.alertas.procesarManual(l);
    this.bus.emit('lecturas', lote);
  }

  /** Medición manual ingresada por un operador (formulario o chat). */
  registrarManual(moduloId: string, parametro: string, valor: number, operador: string): ResultadoManual {
    const m = this.cfg.modulos.find((x) => x.id.toUpperCase() === moduloId.toUpperCase());
    if (!m) return { ok: false, error: `Módulo ${moduloId} no existe` };
    if (!PARAMETROS.includes(parametro as ParametroId))
      return { ok: false, error: `Parámetro ${parametro} no existe` };
    const p = parametro as ParametroId;
    const def = this.cfg.parametros.parametros[p];
    if (def.calculado) return { ok: false, error: `${def.nombre} es calculado, no se mide` };
    if (!Number.isFinite(valor) || valor < 0) return { ok: false, error: 'Valor inválido' };
    const lectura: Lectura = {
      modulo_id: m.id,
      parametro: p,
      valor,
      unidad: def.unidad,
      timestamp: this.clock.now,
      fuente: 'manual',
      sensor_id: 'LAB',
      operador: operador || 'Operador',
    };
    const tele = this.historial.ultima(m.id, p)?.v ?? null;
    this.ingerir([lectura]);
    return { ok: true, lectura, telemetria: tele };
  }

  private alTick(now: number) {
    this.alertas.tick(now);
    this.repo.setMeta('sim_now', String(now));
    if (++this.ticks % 100 === 0) this.repo.purgarLecturas(now - RETENCION_HORAS * 60 * MIN);
  }
}
