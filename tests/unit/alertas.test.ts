import { describe, expect, it } from 'vitest';
import { AlertEngine, type Notificacion } from '@/alerts/AlertEngine';
import { Historial } from '@/core/historial';
import { MemoryRepo } from '@/db/repo';
import type { Lectura, ParametroId } from '@/domain/types';
import { MIN } from '@/domain/time';
import { configTest, T0 } from '../support/helpers';

/** Arnés: motor + historial + notificador que captura los mensajes. */
function crear(mod?: Parameters<typeof configTest>[0]) {
  const cfg = configTest(mod);
  const historial = new Historial(cfg.app.historial_min * MIN);
  const repo = new MemoryRepo();
  const enviados: Notificacion[] = [];
  const motor = new AlertEngine(cfg, historial, repo, { notificar: (n) => enviados.push(n) }, T0);
  let t = T0;
  const leer = (
    mod: string,
    p: ParametroId,
    valor: number,
    fuente: 'telemetria' | 'manual' = 'telemetria',
  ) => {
    const l: Lectura = {
      modulo_id: mod,
      parametro: p,
      valor,
      unidad: '',
      timestamp: t,
      fuente,
      sensor_id: fuente === 'manual' ? 'LAB' : `${p}-${mod}`,
    };
    historial.agregar(l);
    if (fuente === 'telemetria') motor.procesarTelemetria(l);
    else motor.procesarManual(l);
  };
  /** Avanza 5 min y entrega una lectura de telemetría. */
  const paso = (mod: string, p: ParametroId, valor: number) => {
    t += 5 * MIN;
    leer(mod, p, valor);
    motor.escalar(t); // la vigilancia "sin datos" se prueba aparte (el arnés no alimenta todos los parámetros)
  };
  return {
    cfg,
    motor,
    repo,
    enviados,
    leer,
    paso,
    ahora: () => t,
    avanzar: (min: number) => (t += min * MIN),
  };
}

describe('Regla 2: persistencia', () => {
  it('no alerta con 2 lecturas fuera de rango; alerta a la 3ª', () => {
    const h = crear();
    h.paso('M2', 'co2', 16);
    h.paso('M2', 'co2', 16.2);
    expect(h.motor.activasLista()).toHaveLength(0);
    h.paso('M2', 'co2', 16.4);
    const [a] = h.motor.activasLista();
    expect(a).toMatchObject({
      id: 'A-0001',
      severidad: 'advertencia',
      tipo: 'rango',
      umbral: 15,
      destinatario: 'calidad_agua',
    });
    expect(h.enviados[0].texto).toMatch(/^🟡 ADVERTENCIA A-0001 \| M2 Fry\nCO₂ 16\.4 mg\/L \(máx 15\.0\)/);
  });

  it('una lectura normal en medio reinicia la cuenta (ruido)', () => {
    const h = crear();
    h.paso('M2', 'co2', 16);
    h.paso('M2', 'co2', 16);
    h.paso('M2', 'co2', 10);
    h.paso('M2', 'co2', 16);
    h.paso('M2', 'co2', 16);
    expect(h.motor.activasLista()).toHaveLength(0);
  });

  it('crítica tras 3 lecturas críticas, con ACK en el mensaje y ruteo a operación', () => {
    const h = crear();
    for (const v of [5.8, 5.7, 5.6]) h.paso('M4', 'oxigeno', v);
    const crit = h.motor.activasLista().find((a) => a.severidad === 'critica')!;
    expect(crit.destinatario).toBe('operacion');
    const msg = h.enviados.find((n) => n.alerta_id === crit.id)!.texto;
    expect(msg.split('\n')).toHaveLength(4);
    expect(msg).toContain('🔴 CRÍTICO');
    expect(msg).toContain('Revisar soplador/cono O₂ y difusores.');
    expect(msg).toContain(`Responder: ACK ${crit.id}`);
  });
});

describe('Regla 6: deduplicación y cooldown', () => {
  it('no repite la misma alerta mientras siga abierta', () => {
    const h = crear();
    for (let i = 0; i < 10; i++) h.paso('M2', 'co2', 16 + i * 0.1);
    expect(h.motor.todas()).toHaveLength(1);
    expect(h.enviados).toHaveLength(1);
  });

  it('distinta severidad u otro módulo sí generan alerta nueva', () => {
    const h = crear();
    for (let i = 0; i < 3; i++) h.paso('M2', 'co2', 16);
    for (let i = 0; i < 3; i++) h.paso('M2', 'co2', 22);
    for (let i = 0; i < 3; i++) h.paso('M3', 'co2', 16);
    const claves = h.motor.todas().map((a) => `${a.modulo_id}-${a.severidad}`);
    expect(claves).toEqual(['M2-advertencia', 'M2-critica', 'M3-advertencia']);
  });

  it('cooldown: tras cerrarse no se reabre antes de cooldown_min (configurable)', () => {
    const h = crear((raw) => {
      raw.app.reglas.cooldown_min = 30;
    });
    for (let i = 0; i < 3; i++) h.paso('M2', 'co2', 16);
    for (let i = 0; i < 3; i++) h.paso('M2', 'co2', 8); // cierra
    expect(h.motor.activasLista()).toHaveLength(0);
    for (let i = 0; i < 5; i++) h.paso('M2', 'co2', 16); // 5..25 min tras el cierre → en cooldown
    expect(h.motor.todas()).toHaveLength(1);
    h.paso('M2', 'co2', 16); // 30 min → fuera del cooldown
    expect(h.motor.todas()).toHaveLength(2);
  });
});

describe('Regla 7: escalamiento y ACK', () => {
  it('crítica sin ACK en 10 min → escalada a jefatura (una sola vez)', () => {
    const h = crear();
    for (const v of [5.5, 5.4, 5.3]) h.paso('M4', 'oxigeno', v);
    const crit = h.motor.activasLista().find((a) => a.severidad === 'critica')!;
    h.paso('M4', 'oxigeno', 5.2);
    expect(crit.estado).toBe('abierta');
    h.paso('M4', 'oxigeno', 5.1); // 10 min después de abrir
    expect(crit.estado).toBe('escalada');
    const esc = h.enviados.filter((n) => n.grupo === 'jefatura');
    expect(esc).toHaveLength(1);
    expect(esc[0].texto).toMatch(/^⏫ ESCALADO A-\d{4} \| M4 Smolt/);
    for (let i = 0; i < 5; i++) h.paso('M4', 'oxigeno', 5);
    expect(h.enviados.filter((n) => n.grupo === 'jefatura')).toHaveLength(1);
  });

  it('ACK detiene el escalamiento y registra quién y cuándo', () => {
    const h = crear();
    for (const v of [5.5, 5.4, 5.3]) h.paso('M4', 'oxigeno', v);
    const crit = h.motor.activasLista().find((a) => a.severidad === 'critica')!;
    const r = h.motor.ack(crit.id.toLowerCase(), 'Turno operación', h.ahora());
    expect(r.ok).toBe(true);
    expect(crit).toMatchObject({ estado: 'ack', ack_por: 'Turno operación', ack_ts: h.ahora() });
    for (let i = 0; i < 5; i++) h.paso('M4', 'oxigeno', 5);
    expect(h.enviados.filter((n) => n.grupo === 'jefatura')).toHaveLength(0);
  });

  it('ACK de alerta inexistente o repetido devuelve error', () => {
    const h = crear();
    expect(h.motor.ack('A-9999', 'x', h.ahora())).toEqual({ ok: false, error: 'No existe la alerta A-9999' });
    for (const v of [5.5, 5.4, 5.3]) h.paso('M4', 'oxigeno', v);
    const id = h.motor.activasLista()[0].id;
    h.motor.ack(id, 'a', h.ahora());
    expect(h.motor.ack(id, 'b', h.ahora()).ok).toBe(false);
  });
});

describe('Regla 8: cierre y normalización', () => {
  it('cierra tras 3 lecturas óptimas y avisa ✅ NORMALIZADO (también a jefatura si estaba escalada)', () => {
    const h = crear();
    for (let i = 0; i < 6; i++) h.paso('M4', 'oxigeno', 5.5);
    expect(h.motor.activasLista().some((a) => a.estado === 'escalada')).toBe(true);
    h.paso('M4', 'oxigeno', 8.3);
    h.paso('M4', 'oxigeno', 8.4);
    expect(h.motor.activasLista().length).toBeGreaterThan(0);
    h.paso('M4', 'oxigeno', 8.3);
    expect(h.motor.activasLista()).toHaveLength(0);
    const norm = h.enviados.filter((n) => n.texto.startsWith('✅ NORMALIZADO'));
    expect(norm.map((n) => n.grupo).sort()).toEqual(['jefatura', 'operacion']);
    // Solo existe la crítica: la advertencia se suprime cuando ya hay una crítica activa.
    expect(norm[0].texto).toMatch(/^✅ NORMALIZADO A-0001 \| M4 O₂ 8\.3 mg\/L · \d\d:\d\d \(\d+ min\)$/);
  });

  it('agrupa en un solo aviso todas las alertas del parámetro (tendencia + crítica)', () => {
    const h = crear();
    for (const v of [9.8, 8.6, 7.5, 5.5, 5.4, 5.3]) h.paso('M4', 'oxigeno', v);
    expect(h.motor.activasLista().map((a) => a.tipo)).toEqual(['tendencia', 'rango']);
    for (let i = 0; i < 3; i++) h.paso('M4', 'oxigeno', 8.5);
    const norm = h.enviados.filter((n) => n.texto.startsWith('✅') && n.grupo === 'operacion');
    expect(norm).toHaveLength(1);
    expect(norm[0].texto).toContain('A-0001, A-0002');
  });

  it('aceptable (entre óptimo y alerta) no cierra', () => {
    const h = crear();
    for (let i = 0; i < 3; i++) h.paso('M4', 'oxigeno', 6.5);
    for (let i = 0; i < 5; i++) h.paso('M4', 'oxigeno', 7.5);
    expect(h.motor.activasLista()).toHaveLength(1);
  });
});

describe('Regla 3 en el motor: tendencia', () => {
  it('advertencia por tendencia mientras el valor sigue en rango', () => {
    const h = crear();
    for (const v of [10, 9.8, 9.2, 8.6]) h.paso('M4', 'oxigeno', v);
    const [a] = h.motor.activasLista();
    expect(a).toMatchObject({ tipo: 'tendencia', severidad: 'advertencia', destinatario: 'operacion' });
    expect(h.enviados[0].texto).toContain('↓1.2 en 10 min');
  });
});

describe('Reglas 4 y 5 en el motor: alertas de sensor a mantención', () => {
  it('contraste telemetría vs manual fuera de tolerancia → SENSOR; manual dentro de tolerancia lo cierra', () => {
    const h = crear();
    h.paso('M5', 'ph', 7.65);
    h.leer('M5', 'ph', 7.2, 'manual');
    const [a] = h.motor.activasLista();
    expect(a).toMatchObject({ severidad: 'sensor', tipo: 'contraste', destinatario: 'mantencion' });
    expect(h.enviados[0].texto).toBe(
      `🔧 SENSOR ${a.id} | M5 Post-smolt\npH telemetría 7.65 vs manual 7.20 (Δ0.45 > 0.2) · 06:05\nPosible descalibración sonda ph-M5.`,
    );
    h.paso('M5', 'ph', 7.6);
    h.leer('M5', 'ph', 7.5, 'manual');
    expect(h.motor.activasLista()).toHaveLength(0);
  });

  it('sensor plano (10 lecturas idénticas) → SENSOR', () => {
    const h = crear();
    for (let i = 0; i < 10; i++) h.paso('M2', 'temperatura', 12.0);
    const [a] = h.motor.activasLista();
    expect(a).toMatchObject({ severidad: 'sensor', tipo: 'plano', destinatario: 'mantencion' });
  });

  it('sin datos durante 2 ciclos → SENSOR; al volver los datos se normaliza', () => {
    const h = crear();
    h.paso('M2', 'caudal', 100);
    h.avanzar(10);
    h.motor.vigilarSinDatos(h.ahora());
    const sinDatos = h.motor.activasLista().filter((a) => a.modulo_id === 'M2' && a.parametro === 'caudal');
    expect(sinDatos).toHaveLength(1);
    expect(sinDatos[0].tipo).toBe('sin_datos');
    h.paso('M2', 'caudal', 100);
    expect(h.motor.get(sinDatos[0].id)!.estado).toBe('cerrada');
  });
});
