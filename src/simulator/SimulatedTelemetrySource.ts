import type { ConfigClaudio } from '@/domain/config';
import type { EscenarioActivo, EscenarioId, Lectura, Modulo, ParametroId } from '@/domain/types';
import { MIN, minutoDelDia } from '@/domain/time';
import type { SimClock } from '@/core/clock';
import { calcularNH3, saturacionO2, solubilidadO2 } from '@/rules/quimica';
import { Random } from './random';
import { DERIVA_OBJETIVO, DERIVA_TICKS, EFECTOS, FACTOR_RECUPERACION, PARAMETROS_FISICOS } from './scenarios';
import type { TelemetrySource } from './TelemetrySource';

type Valores = Partial<Record<ParametroId, number>>;

/** Ruido de proceso (desviación estándar) por parámetro. */
const RUIDO: Partial<Record<ParametroId, number>> = {
  temperatura: 0.05,
  oxigeno: 0.08,
  ph: 0.03,
  co2: 0.3,
  tan: 0.03,
  nitrito: 0.003,
  nitrato: 0.5,
  sst: 0.4,
  orp: 4,
  alcalinidad: 1.5,
  caudal: 1.0,
};

/** Valores base comunes (el módulo puede sobrescribir en modulos.json → base). */
const BASE_COMUN: Valores = {
  co2: 8,
  tan: 0.5,
  nitrato: 30,
  sst: 6,
  orp: 300,
  alcalinidad: 120,
  caudal: 100,
};

interface Sensor {
  offset: number;
  objetivo: number;
  congelado: number | null;
  desconectado: boolean;
}

interface EstadoModulo {
  modulo: Modulo;
  base: Valores;
  desvio: Valores;
  ar: Valores;
  real: Valores;
  ultimaTelemetria: Valores;
  escenarios: EscenarioActivo[];
  recuperando: boolean;
  sensores: Partial<Record<ParametroId, Sensor>>;
}

const AR_RHO = 0.7;

/**
 * Simulador de telemetría de los módulos RAS.
 * Separa el agua REAL (base + ciclo diario + fallas + ruido) de lo que LEE EL SENSOR
 * (real + ruido de sensor + deriva / congelado / desconectado). Las mediciones manuales
 * miden el valor real con error de instrumento, por eso delatan la deriva de un sensor.
 */
export class SimulatedTelemetrySource implements TelemetrySource {
  readonly nombre = 'simulador';
  private rnd: Random;
  private estados = new Map<string, EstadoModulo>();
  private subs: ((l: Lectura[]) => void)[] = [];
  private unsubClock: (() => void) | null = null;
  private ultimaManualAuto: number;
  private alimentacion: number[];

  constructor(
    private cfg: ConfigClaudio,
    private clock: SimClock,
    semilla = cfg.app.simulacion.semilla,
  ) {
    this.rnd = new Random(semilla);
    this.ultimaManualAuto = clock.now;
    this.alimentacion = cfg.app.simulacion.horas_alimentacion.map((h) => {
      const [hh, mm] = h.split(':').map(Number);
      return hh * 60 + mm;
    });
    for (const m of cfg.modulos) this.estados.set(m.id, this.estadoInicial(m));
  }

  // ---------------------------------------------------------------- TelemetrySource

  onLecturas(cb: (l: Lectura[]) => void) {
    this.subs.push(cb);
    return () => {
      this.subs = this.subs.filter((x) => x !== cb);
    };
  }

  start() {
    if (this.unsubClock) return;
    this.unsubClock = this.clock.onTick((now) => {
      const lote = this.paso(now);
      for (const s of this.subs) s(lote);
    });
  }

  stop() {
    this.unsubClock?.();
    this.unsubClock = null;
  }

  // ---------------------------------------------------------------- Control de escenarios

  aplicarEscenario(moduloId: string, id: EscenarioId, parametro?: ParametroId) {
    const e = this.estado(moduloId);
    const now = this.clock.now;
    if (id === 'recuperacion') {
      e.escenarios = [];
      e.recuperando = true;
      e.sensores = {};
      return;
    }
    e.recuperando = false;
    if (id === 'deriva_sensor' || id === 'sensor_congelado' || id === 'sensor_desconectado') {
      const p = parametro ?? 'ph';
      if (!PARAMETROS_FISICOS.includes(p)) throw new Error(`"${p}" no tiene sensor físico (es calculado)`);
      const s = this.sensor(e, p);
      if (id === 'deriva_sensor') s.objetivo = DERIVA_OBJETIVO[p] ?? 0.12 * (e.base[p] ?? 1);
      if (id === 'sensor_congelado') s.congelado = e.ultimaTelemetria[p] ?? e.real[p] ?? e.base[p] ?? 0;
      if (id === 'sensor_desconectado') s.desconectado = true;
      e.escenarios = e.escenarios.filter((x) => !(x.id === id && x.parametro === p));
      e.escenarios.push({ id, parametro: p, desde: now });
      return;
    }
    if (!e.escenarios.some((x) => x.id === id)) e.escenarios.push({ id, desde: now });
  }

  escenariosActivos(moduloId: string): EscenarioActivo[] {
    return [...this.estado(moduloId).escenarios];
  }

  /** Simula una medición de laboratorio: valor real ± error de instrumento (máx ±error_instrumento). */
  medirManual(moduloId: string, p: ParametroId, now: number, operador: string): Lectura {
    const e = this.estado(moduloId);
    const err = this.cfg.app.mediciones_manuales.error_instrumento;
    const real = e.real[p] ?? e.base[p] ?? 0;
    const factor = 1 + Math.max(-err, Math.min(err, this.rnd.gauss(err / 2)));
    const def = this.cfg.parametros.parametros[p];
    return {
      modulo_id: moduloId,
      parametro: p,
      valor: redondear(real * factor, def.decimales),
      unidad: def.unidad,
      timestamp: now,
      fuente: 'manual',
      sensor_id: 'LAB',
      operador,
    };
  }

  valorReal(moduloId: string, p: ParametroId): number | undefined {
    return this.estado(moduloId).real[p];
  }

  // ---------------------------------------------------------------- Paso de simulación

  /** Genera las lecturas de un tick (público para tests y CLI). */
  paso(now: number): Lectura[] {
    const dt = this.clock.minPorTick;
    const lote: Lectura[] = [];
    const fAlim = this.factorAlimentacion(now);
    const minDia = minutoDelDia(now);

    for (const e of this.estados.values()) {
      this.avanzarFallas(e, dt);
      this.calcularReal(e, fAlim, minDia);
      lote.push(...this.leerSensores(e, now));
    }

    const mm = this.cfg.app.mediciones_manuales;
    if (mm.auto && now - this.ultimaManualAuto >= mm.cada_min * MIN) {
      this.ultimaManualAuto = now;
      for (const e of this.estados.values())
        for (const p of mm.parametros) lote.push(this.medirManual(e.modulo.id, p, now, mm.operador_auto));
    }
    return lote;
  }

  // ---------------------------------------------------------------- internos

  private estadoInicial(m: Modulo): EstadoModulo {
    const temp = m.base?.temperatura ?? 12;
    const sal = m.base?.salinidad ?? 0;
    const base: Valores = {
      ...BASE_COMUN,
      nitrito: m.tipo_agua === 'dulce' ? 0.03 : 0.05,
      temperatura: temp,
      salinidad: sal,
      ph: m.base?.ph ?? 7.2,
      // O₂ cercano al 95 % de saturación, acotado a 8.8–11 mg/L
      oxigeno: Math.min(11, Math.max(8.8, 0.95 * solubilidadO2(temp, sal))),
      ...m.base,
    };
    return {
      modulo: m,
      base,
      desvio: {},
      ar: {},
      real: { ...base },
      ultimaTelemetria: {},
      escenarios: [],
      recuperando: false,
      sensores: {},
    };
  }

  private estado(id: string): EstadoModulo {
    const e = this.estados.get(id);
    if (!e) throw new Error(`Módulo desconocido: ${id}`);
    return e;
  }

  private sensor(e: EstadoModulo, p: ParametroId): Sensor {
    return (e.sensores[p] ??= { offset: 0, objetivo: 0, congelado: null, desconectado: false });
  }

  /** Campana suave ~30 min después de cada alimentación (0..1). */
  private factorAlimentacion(now: number): number {
    const m = minutoDelDia(now);
    let f = 0;
    for (const a of this.alimentacion) {
      const d = (m - a + 1440) % 1440;
      if (d <= 120) f = Math.max(f, Math.exp(-(((d - 30) / 25) ** 2)));
    }
    return f;
  }

  private avanzarFallas(e: EstadoModulo, dt: number) {
    if (e.recuperando) {
      let pendiente = false;
      for (const k of Object.keys(e.desvio) as ParametroId[]) {
        const v = (e.desvio[k] ?? 0) * FACTOR_RECUPERACION;
        e.desvio[k] = Math.abs(v) < 1e-3 ? 0 : v;
        if (e.desvio[k] !== 0) pendiente = true;
      }
      if (!pendiente) e.recuperando = false;
      return;
    }
    for (const esc of e.escenarios) {
      for (const ef of EFECTOS[esc.id] ?? []) {
        const actual = e.desvio[ef.parametro] ?? 0;
        const nuevo = actual + ef.tasaMin * dt;
        e.desvio[ef.parametro] = ef.limite < 0 ? Math.max(ef.limite, nuevo) : Math.min(ef.limite, nuevo);
      }
    }
  }

  private ruido(e: EstadoModulo, p: ParametroId, sd: number): number {
    const prev = e.ar[p] ?? 0;
    const v = AR_RHO * prev + this.rnd.gauss(sd * Math.sqrt(1 - AR_RHO * AR_RHO));
    e.ar[p] = v;
    return v;
  }

  private calcularReal(e: EstadoModulo, fAlim: number, minDia: number) {
    const b = e.base;
    const d = e.desvio;
    const r: Valores = {};
    const diario = 0.15 * Math.sin((2 * Math.PI * (minDia - 540)) / 1440); // máx ~15:00

    // Spec: temperatura y O₂ bajan levemente en horas de alimentación.
    r.temperatura =
      b.temperatura! +
      diario -
      0.1 * fAlim +
      (d.temperatura ?? 0) +
      this.ruido(e, 'temperatura', RUIDO.temperatura!);
    r.co2 = Math.max(0.5, b.co2! + 1.5 * fAlim + (d.co2 ?? 0) + this.ruido(e, 'co2', RUIDO.co2!));
    r.ph = b.ph! - Math.log10(r.co2 / b.co2!) + (d.ph ?? 0) + this.ruido(e, 'ph', RUIDO.ph!);
    const calentamiento = Math.max(0, r.temperatura - b.temperatura!);
    r.oxigeno = Math.max(
      0.5,
      b.oxigeno! -
        0.45 * fAlim -
        0.2 * calentamiento +
        (d.oxigeno ?? 0) +
        this.ruido(e, 'oxigeno', RUIDO.oxigeno!),
    );
    r.tan = Math.max(0, b.tan! + 0.25 * fAlim + (d.tan ?? 0) + this.ruido(e, 'tan', RUIDO.tan!));
    const salSd = Math.max(0.01, 0.003 * (b.salinidad ?? 0));
    r.salinidad = Math.max(0, b.salinidad! + (d.salinidad ?? 0) + this.ruido(e, 'salinidad', salSd));
    for (const p of ['nitrito', 'nitrato', 'sst', 'orp', 'alcalinidad', 'caudal'] as ParametroId[])
      r[p] = Math.max(0, b[p]! + (d[p] ?? 0) + this.ruido(e, p, RUIDO[p]!));
    e.real = r;
  }

  private leerSensores(e: EstadoModulo, now: number): Lectura[] {
    const out: Lectura[] = [];
    const tele: Valores = {};
    const num = e.modulo.id.replace(/\D/g, '').padStart(2, '0');
    const defs = this.cfg.parametros.parametros;

    for (const p of PARAMETROS_FISICOS) {
      const s = e.sensores[p];
      if (s?.desconectado) continue;
      let v: number;
      if (s?.congelado != null) {
        v = s.congelado;
      } else {
        if (s && s.offset !== s.objetivo) {
          const paso = s.objetivo / DERIVA_TICKS;
          s.offset = Math.abs(s.objetivo - s.offset) <= Math.abs(paso) ? s.objetivo : s.offset + paso;
        }
        v = e.real[p]! + this.rnd.gauss((RUIDO[p] ?? 0.01) * 0.3) + (s?.offset ?? 0);
        v = redondear(Math.max(0, v), defs[p].decimales + 2);
      }
      tele[p] = v;
      e.ultimaTelemetria[p] = v;
      out.push(this.lectura(e.modulo.id, p, v, now, `${defs[p].sensor_prefijo ?? p}-${num}`));
    }

    // Parámetros calculados a partir de la telemetría (si falta un insumo, no se calculan).
    const { temperatura: t, oxigeno: o2, salinidad: sal, tan, ph } = tele;
    if (o2 !== undefined && t !== undefined && sal !== undefined)
      out.push(
        this.lectura(e.modulo.id, 'saturacion_o2', redondear(saturacionO2(o2, t, sal), 2), now, 'CALC'),
      );
    if (tan !== undefined && ph !== undefined && t !== undefined && sal !== undefined)
      out.push(this.lectura(e.modulo.id, 'nh3', redondear(calcularNH3(tan, ph, t, sal), 6), now, 'CALC'));
    return out;
  }

  private lectura(moduloId: string, p: ParametroId, valor: number, now: number, sensor: string): Lectura {
    return {
      modulo_id: moduloId,
      parametro: p,
      valor,
      unidad: this.cfg.parametros.parametros[p].unidad,
      timestamp: now,
      fuente: 'telemetria',
      sensor_id: sensor,
    };
  }
}

function redondear(v: number, dec: number): number {
  const f = 10 ** dec;
  return Math.round(v * f) / f;
}
