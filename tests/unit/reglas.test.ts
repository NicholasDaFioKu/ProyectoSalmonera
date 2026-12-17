import { describe, expect, it } from 'vitest';
import { resolverRango, validarConfig, ConfigError } from '@/rules/config';
import { evaluarNivel, evaluarTendencia, peorSemaforo } from '@/rules/evaluate';
import { contrastar, esPlano, sinDatos } from '@/rules/sensores';
import type { Etapa, ParametroId, TipoAgua } from '@/domain/types';
import { MIN } from '@/domain/time';
import { configTest, T0 } from '../support/helpers';

const cfg = configTest();
const nivel = (p: ParametroId, v: number, etapa: Etapa, tipo_agua: TipoAgua = 'dulce') =>
  evaluarNivel(v, resolverRango(cfg.parametros.parametros[p], { etapa, tipo_agua })!).nivel;

describe('Regla 1: rangos por etapa', () => {
  it('temperatura 12 °C: óptimo en fry/parr, advertencia en ova/alevín', () => {
    expect(nivel('temperatura', 12, 'fry_parr')).toBe('optimo');
    expect(nivel('temperatura', 12, 'ova_alevin')).toBe('advertencia');
    expect(nivel('temperatura', 14, 'ova_alevin')).toBe('critica');
  });

  it('temperatura: 14.5 °C óptimo en post-smolt (10–15); 15.5 °C advertencia en smolt (alerta 15)', () => {
    expect(nivel('temperatura', 14.5, 'post_smolt')).toBe('optimo');
    expect(nivel('temperatura', 15.5, 'smolt')).toBe('advertencia');
  });

  it('salinidad depende de la etapa', () => {
    expect(nivel('salinidad', 20, 'post_smolt')).toBe('optimo');
    expect(nivel('salinidad', 20, 'smolt')).toBe('critica');
    expect(nivel('salinidad', 1.5, 'fry_parr')).toBe('aceptable');
    expect(nivel('salinidad', 3, 'fry_parr')).toBe('advertencia');
  });

  it('pH depende del tipo de agua', () => {
    expect(nivel('ph', 7.9, 'fry_parr', 'dulce')).toBe('advertencia');
    expect(nivel('ph', 7.9, 'post_smolt', 'mar')).toBe('optimo');
    expect(nivel('ph', 6.4, 'smolt', 'salobre')).toBe('critica');
    expect(nivel('ph', 8.4, 'fry_parr', 'dulce')).toBe('critica');
  });

  it('nitrito: el umbral se duplica en salobre/mar', () => {
    expect(nivel('nitrito', 0.15, 'fry_parr', 'dulce')).toBe('advertencia');
    expect(nivel('nitrito', 0.15, 'post_smolt', 'mar')).toBe('aceptable');
    expect(nivel('nitrito', 0.3, 'post_smolt', 'mar')).toBe('advertencia');
  });

  it('O₂: óptimo ≥ 8, advertencia < 7, crítico < 6', () => {
    expect(nivel('oxigeno', 8.5, 'smolt')).toBe('optimo');
    expect(nivel('oxigeno', 7.5, 'smolt')).toBe('aceptable');
    expect(nivel('oxigeno', 6.5, 'smolt')).toBe('advertencia');
    expect(nivel('oxigeno', 5.8, 'smolt')).toBe('critica');
  });

  it('% sat O₂ > 130 es advertencia (sobresaturación); NH₃ > 0.02 es crítico', () => {
    expect(nivel('saturacion_o2', 135, 'smolt')).toBe('advertencia');
    expect(nivel('nh3', 0.015, 'smolt')).toBe('advertencia');
    expect(nivel('nh3', 0.021, 'smolt')).toBe('critica');
  });

  it('devuelve el umbral cruzado y el lado', () => {
    const r = resolverRango(cfg.parametros.parametros.co2, { etapa: 'smolt', tipo_agua: 'salobre' })!;
    expect(evaluarNivel(16.4, r)).toEqual({ nivel: 'advertencia', umbral: 15, lado: 'alto' });
  });

  it('los rangos se toman del JSON: cambiarlo cambia la evaluación sin tocar código', () => {
    const otro = configTest((raw) => {
      raw.parametros.parametros.oxigeno.rangos.default.alerta_min = 7.8;
      raw.parametros.parametros.oxigeno.rangos.default.optimo_min = 9;
    });
    const r = resolverRango(otro.parametros.parametros.oxigeno, { etapa: 'smolt', tipo_agua: 'salobre' })!;
    expect(evaluarNivel(7.5, r).nivel).toBe('advertencia');
  });

  it('la validación detecta rangos mal ordenados', () => {
    expect(() =>
      configTest((raw) => {
        raw.parametros.parametros.co2.rangos.default.alerta_max = 25; // > critico_max 20
      }),
    ).toThrow(ConfigError);
    expect(() => validarConfig({ parametros: {}, modulos: {}, destinatarios: {}, app: {} })).toThrow(
      ConfigError,
    );
  });
});

describe('Regla 3: tendencia', () => {
  const regla = { delta: 1, ventana_min: 10, direccion: 'baja' as const };
  const serie = (vals: number[]) => vals.map((v, i) => ({ t: T0 + i * 5 * MIN, v }));

  it('O₂ baja 1.2 en 10 min → dispara aunque siga en rango', () => {
    const r = evaluarTendencia(serie([9.8, 9.2, 8.6]), regla, T0 + 10 * MIN);
    expect(r.disparada).toBe(true);
    expect(r.delta).toBeCloseTo(-1.2);
  });
  it('baja lenta (0.6 en 10 min) no dispara', () => {
    expect(evaluarTendencia(serie([9.8, 9.5, 9.2]), regla, T0 + 10 * MIN).disparada).toBe(false);
  });
  it('subida no dispara una regla "baja"', () => {
    expect(evaluarTendencia(serie([8, 9, 10]), regla, T0 + 10 * MIN).disparada).toBe(false);
  });
  it('ignora puntos fuera de la ventana', () => {
    expect(evaluarTendencia(serie([12, 9.2, 9.1, 9.0]), regla, T0 + 15 * MIN).disparada).toBe(false);
  });
});

describe('Reglas 4 y 5: sensores', () => {
  const tele = [
    { t: T0, v: 7.6 },
    { t: T0 + 5 * MIN, v: 7.65 },
  ];
  it('contraste usa la telemetría más cercana y compara con la tolerancia', () => {
    const r = contrastar({ t: T0 + 4 * MIN, v: 7.2 }, tele, 0.2, 5)!;
    expect(r.telemetria).toBe(7.65);
    expect(r.delta).toBeCloseTo(0.45);
    expect(r.excede).toBe(true);
    expect(contrastar({ t: T0 + 4 * MIN, v: 7.55 }, tele, 0.2, 5)!.excede).toBe(false);
  });
  it('contraste sin telemetría cercana → null', () => {
    expect(contrastar({ t: T0 + 60 * MIN, v: 7.2 }, tele, 0.2, 5)).toBeNull();
  });
  it('sensor plano: 10 lecturas idénticas', () => {
    expect(esPlano(Array(10).fill(7.2), 10)).toBe(true);
    expect(esPlano([...Array(9).fill(7.2), 7.21], 10)).toBe(false);
    expect(esPlano(Array(9).fill(7.2), 10)).toBe(false);
  });
  it('sin datos: 2 ciclos sin lectura', () => {
    expect(sinDatos(T0, T0 + 5 * MIN, 5, 2)).toBe(false);
    expect(sinDatos(T0, T0 + 10 * MIN, 5, 2)).toBe(true);
  });
});

describe('Semáforo', () => {
  it('toma el peor estado', () => {
    expect(peorSemaforo('verde', 'amarillo', 'verde')).toBe('amarillo');
    expect(peorSemaforo('amarillo', 'rojo')).toBe('rojo');
    expect(peorSemaforo()).toBe('verde');
  });
});
