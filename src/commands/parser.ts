import type { ParametroId } from '@/domain/types';

/** Comandos del chat. Parser simple por expresiones regulares (sin LLM). */
export type Comando =
  | { tipo: 'estado' }
  | { tipo: 'modulo'; modulo: string }
  | { tipo: 'ack'; id: string }
  | { tipo: 'manual'; modulo: string; parametro: ParametroId | null; parametroTexto: string; valor: number }
  | { tipo: 'alertas' }
  | { tipo: 'ayuda' }
  | { tipo: 'desconocido'; texto: string };

/** Alias aceptados para los parámetros (en minúsculas, sin tildes ni subíndices). */
const ALIAS: Record<string, ParametroId> = {
  o2: 'oxigeno',
  od: 'oxigeno',
  do: 'oxigeno',
  oxigeno: 'oxigeno',
  oxi: 'oxigeno',
  t: 'temperatura',
  temp: 'temperatura',
  temperatura: 'temperatura',
  tt: 'temperatura',
  ph: 'ph',
  co2: 'co2',
  tan: 'tan',
  nh4: 'tan',
  amonio: 'tan',
  nh3: 'nh3',
  amoniaco: 'nh3',
  no2: 'nitrito',
  nitrito: 'nitrito',
  no3: 'nitrato',
  nitrato: 'nitrato',
  sal: 'salinidad',
  salinidad: 'salinidad',
  sst: 'sst',
  tss: 'sst',
  solidos: 'sst',
  orp: 'orp',
  redox: 'orp',
  alc: 'alcalinidad',
  alcalinidad: 'alcalinidad',
  caudal: 'caudal',
  q: 'caudal',
  flujo: 'caudal',
  sat: 'saturacion_o2',
  sato2: 'saturacion_o2',
  'sat%': 'saturacion_o2',
};

export function normalizar(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/₂/g, '2')
    .replace(/₃/g, '3')
    .replace(/₄/g, '4')
    .toLowerCase()
    .trim();
}

export function aliasParametro(s: string): ParametroId | null {
  return ALIAS[normalizar(s).replace(/[⁻-]/g, '')] ?? null;
}

export function parsear(entrada: string): Comando {
  const texto = normalizar(entrada).replace(/\s+/g, ' ');
  if (!texto) return { tipo: 'desconocido', texto: entrada };

  if (/^(estado|status|resumen)$/.test(texto)) return { tipo: 'estado' };
  if (/^(alertas|alarmas|abiertas)$/.test(texto)) return { tipo: 'alertas' };
  if (/^(ayuda|help|\?|comandos|menu)$/.test(texto)) return { tipo: 'ayuda' };

  let m = texto.match(/^m\s?(\d+)$/);
  if (m) return { tipo: 'modulo', modulo: `M${Number(m[1])}` };

  m = texto.match(/^ack\s+a-?\s?(\d{1,6})$/);
  if (m) return { tipo: 'ack', id: `A-${m[1].padStart(4, '0')}` };

  m = texto.match(/^manual\s+m\s?(\d+)\s+(\S+)\s+(-?\d+(?:[.,]\d+)?)$/);
  if (m) {
    return {
      tipo: 'manual',
      modulo: `M${Number(m[1])}`,
      parametroTexto: m[2],
      parametro: aliasParametro(m[2]),
      valor: Number(m[3].replace(',', '.')),
    };
  }

  return { tipo: 'desconocido', texto: entrada.trim() };
}
