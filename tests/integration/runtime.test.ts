import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { ackAlerta, chat, controlarSim, snapshot, sugerirManual } from '@/core/acciones';
import { getRuntime, reiniciarDemo } from '@/core/runtime';

/** Runtime completo (el que corre en el navegador) manejado a través de las acciones de la UI. */
describe('runtime y acciones de la UI', () => {
  // Runtime nuevo por test, con el reloj detenido: los tests lo avanzan a mano.
  const reiniciar = () => reiniciarDemo().clock.pause();

  beforeEach(reiniciar);
  afterAll(() => getRuntime().claudio.detener());

  it('entrega un snapshot con los 6 módulos', () => {
    const s = snapshot(getRuntime());
    expect(s.cfg.modulos).toHaveLength(6);
    expect(Object.keys(s.series).length).toBeGreaterThan(0);
  });

  it('falla de soplador → alerta crítica de O₂ en M4, con ACK y reinicio', () => {
    const rt = getRuntime();
    expect(
      controlarSim(rt, { accion: 'escenario', modulo: 'M4', escenario: 'falla_soplador' }, reiniciar).ok,
    ).toBe(true);
    for (let i = 0; i < 15; i++) rt.clock.tick();
    const critica = rt.claudio.alertas
      .todas()
      .find((a) => a.modulo_id === 'M4' && a.parametro === 'oxigeno' && a.severidad === 'critica');
    expect(critica).toBeDefined();

    expect(ackAlerta(rt, critica!.id).ok).toBe(true);
    expect(rt.claudio.alertas.get(critica!.id)?.estado).toBe('ack');

    expect(controlarSim(rt, { accion: 'reset' }, reiniciar).ok).toBe(true);
    expect(getRuntime().claudio.alertas.todas()).toHaveLength(0);
  });

  it('chat, sugerencia de medición manual y validaciones', () => {
    const rt = getRuntime();
    expect((chat(rt, 'operacion', 'estado').respuesta as { texto: string }).texto).toContain('M1');
    expect(chat(rt, 'operacion', '   ').ok).toBe(false);
    const sug = sugerirManual(rt, 'M5', 'ph');
    expect(sug.ok).toBe(true);
    expect(typeof sug.valor).toBe('number');
    expect(sugerirManual(rt, 'M9', 'ph').ok).toBe(false);
  });
});
