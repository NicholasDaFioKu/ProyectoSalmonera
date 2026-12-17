import type { EscenarioId, ParametroId } from '@/domain/types';

/** Parámetros con sensor físico (los demás se calculan). */
export const PARAMETROS_FISICOS: ParametroId[] = [
  'temperatura',
  'oxigeno',
  'ph',
  'co2',
  'tan',
  'nitrito',
  'nitrato',
  'salinidad',
  'sst',
  'orp',
  'alcalinidad',
  'caudal',
];

export interface EfectoProceso {
  parametro: ParametroId;
  /** Cambio por minuto simulado en el valor real. */
  tasaMin: number;
  /** Desvío máximo acumulado respecto de la base. */
  limite: number;
}

/**
 * Efecto de cada falla de proceso sobre el agua REAL.
 * El pH no aparece en la falla del desgasificador porque se acopla al CO₂ en el modelo
 * (pH = pH_base − log10(CO₂/CO₂_base)): si el CO₂ sube, el pH baja solo.
 */
export const EFECTOS: Partial<Record<EscenarioId, EfectoProceso[]>> = {
  falla_soplador: [{ parametro: 'oxigeno', tasaMin: -0.2, limite: -6.5 }],
  falla_desgasificador: [{ parametro: 'co2', tasaMin: 0.6, limite: 24 }],
  falla_biofiltro: [
    { parametro: 'tan', tasaMin: 0.05, limite: 4.5 },
    { parametro: 'nitrito', tasaMin: 0.006, limite: 0.6 },
  ],
  alza_temperatura: [{ parametro: 'temperatura', tasaMin: 0.06, limite: 6 }],
};

/** Desvío final que alcanza un sensor con deriva (lee de más/de menos respecto del agua real). */
export const DERIVA_OBJETIVO: Partial<Record<ParametroId, number>> = {
  ph: 0.45,
  oxigeno: 1.2,
  temperatura: 1.0,
  tan: -0.45,
  co2: -4,
};

/** Número de ticks en que la deriva llega a su valor final. */
export const DERIVA_TICKS = 6;

/** Fracción del desvío que se conserva en cada tick durante la recuperación. */
export const FACTOR_RECUPERACION = 0.55;
