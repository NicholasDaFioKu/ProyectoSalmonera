import { describe, expect, it } from 'vitest';
import { calcularNH3, fraccionNH3, saturacionO2, solubilidadO2 } from '@/rules/quimica';

describe('NH₃ no ionizado', () => {
  // Valores de tabla de Emerson et al. (1975), agua dulce.
  it.each([
    [20, 7.0, 0.00397],
    [25, 8.0, 0.0538],
    [10, 7.5, 0.0059],
    [15, 7.0, 0.0027],
  ])('fracción a %i °C y pH %f ≈ %f', (t, ph, esperado) => {
    expect(fraccionNH3(t, ph)).toBeCloseTo(esperado, 3);
  });

  it('escala lineal con el TAN', () => {
    expect(calcularNH3(2, 7.2, 12)).toBeCloseTo(2 * calcularNH3(1, 7.2, 12), 10);
  });

  it('sube con pH y temperatura', () => {
    expect(calcularNH3(1, 7.8, 12)).toBeGreaterThan(calcularNH3(1, 7.2, 12));
    expect(calcularNH3(1, 7.2, 16)).toBeGreaterThan(calcularNH3(1, 7.2, 10));
  });

  it('la salinidad reduce la fracción no ionizada', () => {
    expect(calcularNH3(1, 7.6, 12, 30)).toBeLessThan(calcularNH3(1, 7.6, 12, 0));
  });

  it('TAN 2 mg/L, pH 7.6, 12 °C, 30 ppt supera la advertencia (0.0125)', () => {
    const v = calcularNH3(2, 7.6, 12.5, 30);
    expect(v).toBeGreaterThan(0.0125);
    expect(v).toBeLessThan(0.02);
  });
});

describe('Saturación de O₂', () => {
  it('solubilidad en agua dulce (tablas USGS)', () => {
    expect(solubilidadO2(12, 0)).toBeCloseTo(10.77, 1);
    expect(solubilidadO2(8, 0)).toBeCloseTo(11.84, 1);
  });
  it('agua de mar disuelve menos O₂', () => {
    expect(solubilidadO2(12, 30)).toBeLessThan(solubilidadO2(12, 0) * 0.85);
  });
  it('% saturación', () => {
    expect(saturacionO2(solubilidadO2(10, 5), 10, 5)).toBeCloseTo(100, 6);
  });
});
