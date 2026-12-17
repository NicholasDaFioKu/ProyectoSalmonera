/**
 * Cálculos de química del agua para parámetros derivados.
 * Son referenciales para el prototipo: deben validarse con el equipo técnico.
 */

const K = 273.15;

/**
 * pKa del par NH₄⁺/NH₃.
 * Agua dulce: Emerson et al. (1975), pKa = 0.09018 + 2729.92 / T(K).
 * Salobre/mar: corrección por fuerza iónica (Khoo et al. 1977, usada por Bower & Bidwell 1978):
 *   pKa_s = pKa + (0.1552 − 0.0003142·T)·I, con I = 19.9273·S / (1000 − 1.005109·S).
 */
export function pKaAmonio(tempC: number, salinidadPpt = 0): number {
  const T = tempC + K;
  const pKa = 0.09018 + 2729.92 / T;
  if (salinidadPpt <= 0) return pKa;
  const I = (19.9273 * salinidadPpt) / (1000 - 1.005109 * salinidadPpt);
  return pKa + (0.1552 - 0.0003142 * T) * I;
}

/** Fracción no ionizada (0..1) del amonio total. */
export function fraccionNH3(tempC: number, pH: number, salinidadPpt = 0): number {
  return 1 / (1 + Math.pow(10, pKaAmonio(tempC, salinidadPpt) - pH));
}

/** NH₃-N no ionizado (mg/L) a partir de TAN (mg/L N), pH, temperatura (°C) y salinidad (ppt). */
export function calcularNH3(tan: number, pH: number, tempC: number, salinidadPpt = 0): number {
  return tan * fraccionNH3(tempC, pH, salinidadPpt);
}

/**
 * Solubilidad del O₂ en equilibrio con aire a 1 atm (mg/L), Benson & Krause (1984),
 * en la forma usada por APHA/USGS.
 */
export function solubilidadO2(tempC: number, salinidadPpt = 0): number {
  const T = tempC + K;
  const lnC =
    -139.34411 +
    1.575701e5 / T -
    6.642308e7 / T ** 2 +
    1.2438e10 / T ** 3 -
    8.621949e11 / T ** 4 -
    salinidadPpt * (0.017674 - 10.754 / T + 2140.7 / T ** 2);
  return Math.exp(lnC);
}

/** % de saturación de O₂. */
export function saturacionO2(o2MgL: number, tempC: number, salinidadPpt = 0): number {
  return (o2MgL / solubilidadO2(tempC, salinidadPpt)) * 100;
}
