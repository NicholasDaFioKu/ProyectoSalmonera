import { describe, expect, it } from 'vitest';
import { SimClock } from '@/core/clock';
import { SimulatedTelemetrySource } from '@/simulator/SimulatedTelemetrySource';
import { resolverRango } from '@/rules/config';
import type { Lectura } from '@/domain/types';
import { configTest, T0 } from '../support/helpers';

function crear(semilla = 1) {
  const cfg = configTest();
  const clock = new SimClock(T0, 5000, 5);
  const sim = new SimulatedTelemetrySource(cfg, clock, semilla);
  const lotes: Lectura[][] = [];
  sim.onLecturas((l) => lotes.push(l));
  sim.start();
  return { cfg, clock, sim, lotes };
}

const valor = (lote: Lectura[], mod: string, p: string) =>
  lote.find((l) => l.modulo_id === mod && l.parametro === p && l.fuente === 'telemetria')?.valor;

describe('Simulador', () => {
  it('emite una lectura por módulo y parámetro en cada tick (14 × 6)', () => {
    const { clock, lotes } = crear();
    clock.tick();
    expect(lotes[0].filter((l) => l.fuente === 'telemetria')).toHaveLength(14 * 6);
  });

  it('es determinista con la misma semilla', () => {
    const a = crear(7);
    const b = crear(7);
    for (let i = 0; i < 5; i++) {
      a.clock.tick();
      b.clock.tick();
    }
    expect(a.lotes).toEqual(b.lotes);
  });

  it('en condición normal todos los parámetros quedan dentro de alerta (24 h simuladas)', () => {
    const { cfg, clock, lotes } = crear(3);
    for (let i = 0; i < (24 * 60) / 5; i++) clock.tick();
    for (const lote of lotes)
      for (const l of lote.filter((x) => x.fuente === 'telemetria')) {
        const m = cfg.modulos.find((x) => x.id === l.modulo_id)!;
        const r = resolverRango(cfg.parametros.parametros[l.parametro], m)!;
        if (r.alerta_min !== null)
          expect(l.valor, `${l.modulo_id} ${l.parametro}`).toBeGreaterThanOrEqual(r.alerta_min);
        if (r.alerta_max !== null)
          expect(l.valor, `${l.modulo_id} ${l.parametro}`).toBeLessThanOrEqual(r.alerta_max);
      }
  });

  it('falla soplador: el O₂ de M4 cae bajo 6 mg/L en ≤ 6 ticks y no afecta a otros módulos', () => {
    const { clock, sim, lotes } = crear();
    clock.tick();
    sim.aplicarEscenario('M4', 'falla_soplador');
    for (let i = 0; i < 6; i++) clock.tick();
    expect(valor(lotes.at(-1)!, 'M4', 'oxigeno')!).toBeLessThan(6);
    expect(valor(lotes.at(-1)!, 'M3', 'oxigeno')!).toBeGreaterThan(9);
  });

  it('deriva de sensor: la telemetría se aleja del valor real; la manual no', () => {
    const { clock, sim, lotes } = crear();
    sim.aplicarEscenario('M5', 'deriva_sensor', 'ph');
    for (let i = 0; i < 8; i++) clock.tick();
    const tele = valor(lotes.at(-1)!, 'M5', 'ph')!;
    const manual = sim.medirManual('M5', 'ph', clock.now, 'test').valor;
    expect(tele - manual).toBeGreaterThan(0.25);
  });

  it('sensor desconectado: no emite ese parámetro (ni los calculados que dependen de él)', () => {
    const { clock, sim, lotes } = crear();
    sim.aplicarEscenario('M2', 'sensor_desconectado', 'oxigeno');
    clock.tick();
    expect(valor(lotes[0], 'M2', 'oxigeno')).toBeUndefined();
    expect(valor(lotes[0], 'M2', 'saturacion_o2')).toBeUndefined();
  });

  it('sensor congelado: valor plano', () => {
    const { clock, sim, lotes } = crear();
    clock.tick();
    sim.aplicarEscenario('M2', 'sensor_congelado', 'temperatura');
    for (let i = 0; i < 5; i++) clock.tick();
    const vals = lotes.slice(1).map((l) => valor(l, 'M2', 'temperatura'));
    expect(new Set(vals).size).toBe(1);
  });

  it('recuperación: vuelve a la normalidad', () => {
    const { clock, sim, lotes } = crear();
    sim.aplicarEscenario('M4', 'falla_soplador');
    for (let i = 0; i < 8; i++) clock.tick();
    sim.aplicarEscenario('M4', 'recuperacion');
    for (let i = 0; i < 8; i++) clock.tick();
    expect(valor(lotes.at(-1)!, 'M4', 'oxigeno')!).toBeGreaterThan(9);
    expect(sim.escenariosActivos('M4')).toHaveLength(0);
  });

  it('genera mediciones manuales automáticas cada 60 min simulados', () => {
    const { clock, lotes } = crear();
    for (let i = 0; i < 12; i++) clock.tick();
    const manuales = lotes.flat().filter((l) => l.fuente === 'manual');
    expect(manuales).toHaveLength(6 * 4);
  });
});
