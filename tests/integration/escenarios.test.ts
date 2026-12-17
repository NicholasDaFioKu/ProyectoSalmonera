import { describe, expect, it } from 'vitest';
import type { Notificacion } from '@/alerts/AlertEngine';
import { SimClock } from '@/core/clock';
import { Claudio } from '@/core/claudio';
import { MemoryRepo } from '@/db/repo';
import { SimulatedTelemetrySource } from '@/simulator/SimulatedTelemetrySource';
import { configTest, T0 } from '../support/helpers';

/** Simulador + motor completos, con reloj manual. 1 tick = 5 s reales = 5 min simulados. */
function crear(semilla = 11) {
  const cfg = configTest((raw) => {
    raw.app.mediciones_manuales.auto = false;
  });
  const clock = new SimClock(T0, 5000, 5);
  const fuente = new SimulatedTelemetrySource(cfg, clock, semilla);
  const enviados: (Notificacion & { tick: number })[] = [];
  let tick = 0;
  const claudio = new Claudio({
    cfg,
    repo: new MemoryRepo(),
    clock,
    fuente,
    notificador: { notificar: (n) => enviados.push({ ...n, tick }) },
  });
  claudio.iniciar();
  const correr = (n: number) => {
    for (let i = 0; i < n; i++) {
      tick++;
      clock.tick();
    }
  };
  return { cfg, clock, fuente, claudio, enviados, correr, tick: () => tick };
}

describe('Criterios de aceptación (simulador + motor)', () => {
  it('al iniciar todo está normal: 24 h simuladas sin alertas', () => {
    const h = crear();
    h.correr((24 * 60) / 5);
    expect(h.claudio.alertas.todas()).toEqual([]);
  });

  it('Falla soplador en M4: tendencia → crítica a operación → escalada a jefatura, todo en < 1 min real', () => {
    const h = crear();
    h.correr(3);
    const inicio = h.tick();
    h.fuente.aplicarEscenario('M4', 'falla_soplador');
    h.correr(12); // 12 ticks × 5 s = 60 s reales

    const m4 = h.enviados.filter((n) => n.texto.includes('M4'));
    const [primera, ...resto] = m4;
    expect(primera.texto).toMatch(/^🟡 ADVERTENCIA .*\nO₂ .*tendencia anómala/);
    expect(primera.grupo).toBe('operacion');
    const critica = resto.find((n) => n.texto.startsWith('🔴 CRÍTICO'))!;
    expect(critica.grupo).toBe('operacion');
    const escalada = resto.find((n) => n.texto.startsWith('⏫ ESCALADO'))!;
    expect(escalada.grupo).toBe('jefatura');
    expect(escalada.tick).toBeGreaterThan(critica.tick);
    expect((escalada.tick - inicio) * 5).toBeLessThan(60); // segundos reales
    // Los demás módulos siguen sin alertas
    expect(h.claudio.alertas.todas().every((a) => a.modulo_id === 'M4')).toBe(true);
  });

  it('ACK detiene el escalamiento', () => {
    const h = crear();
    h.fuente.aplicarEscenario('M4', 'falla_soplador');
    for (let i = 0; i < 12 && !h.enviados.some((n) => n.texto.startsWith('🔴')); i++) h.correr(1);
    const crit = h.claudio.alertas.activasLista().find((a) => a.severidad === 'critica')!;
    h.claudio.alertas.ack(crit.id, 'Turno operación', h.clock.now);
    h.correr(10);
    expect(h.enviados.some((n) => n.grupo === 'jefatura')).toBe(false);
    expect(h.claudio.alertas.get(crit.id)!.estado).toBe('ack');
  });

  it('Recuperación genera ✅ NORMALIZADO y cierra las alertas', () => {
    const h = crear();
    h.fuente.aplicarEscenario('M4', 'falla_soplador');
    h.correr(10);
    h.fuente.aplicarEscenario('M4', 'recuperacion');
    h.correr(12);
    expect(h.enviados.some((n) => n.texto.startsWith('✅ NORMALIZADO') && n.grupo === 'operacion')).toBe(
      true,
    );
    expect(h.claudio.alertas.activasLista()).toEqual([]);
  });

  it('Deriva de sensor + medición manual → alerta 🔧 SENSOR a mantención', () => {
    const h = crear();
    h.fuente.aplicarEscenario('M5', 'deriva_sensor', 'ph');
    h.correr(8);
    const real = h.fuente.medirManual('M5', 'ph', h.clock.now, 'Laboratorio');
    const r = h.claudio.registrarManual('M5', 'ph', real.valor, 'Laboratorio');
    expect(r.ok).toBe(true);
    const sensor = h.enviados.find((n) => n.texto.startsWith('🔧 SENSOR'))!;
    expect(sensor.grupo).toBe('mantencion');
    expect(sensor.texto).toContain('Posible descalibración sonda pH-05');
  });

  it('Sensor desconectado → alerta 🔧 SENSOR sin datos; sensor congelado → valor plano', () => {
    const h = crear();
    h.fuente.aplicarEscenario('M2', 'sensor_desconectado', 'caudal');
    h.fuente.aplicarEscenario('M3', 'sensor_congelado', 'orp');
    h.correr(12);
    const tipos = h.claudio.alertas.todas().map((a) => `${a.modulo_id}:${a.parametro}:${a.tipo}`);
    expect(tipos).toContain('M2:caudal:sin_datos');
    expect(tipos).toContain('M3:orp:plano');
  });
});
