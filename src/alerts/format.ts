import type { DefParametro } from '@/domain/config';
import type { Alerta, Modulo, ParametroId } from '@/domain/types';
import { duracion, hhmm } from '@/domain/time';

/** Formato de mensajes WhatsApp: breves y técnicos, máximo 4 líneas. */

export const etiquetaModulo = (m: Pick<Modulo, 'id' | 'nombre'>) => `${m.id} ${m.nombre}`;

export const fmt = (def: DefParametro, v: number) => v.toFixed(def.decimales);

export const conUnidad = (def: DefParametro, v: number) =>
  def.unidad ? `${fmt(def, v)} ${def.unidad}` : fmt(def, v);

export function limite(def: DefParametro, lado: 'alto' | 'bajo' | null, umbral: number | null): string {
  if (umbral === null || lado === null) return '';
  return `(${lado === 'bajo' ? 'mín' : 'máx'} ${fmt(def, umbral)})`;
}

export function flecha(def: DefParametro, delta: number | null, ventanaMin?: number): string {
  if (delta === null) return '';
  const minimo = 10 ** -def.decimales;
  if (Math.abs(delta) < minimo) return '';
  const f = delta < 0 ? '↓' : '↑';
  return ventanaMin ? `${f}${fmt(def, Math.abs(delta))} en ${ventanaMin} min` : f;
}

/** Parámetros relacionados que se muestran como contexto en el mensaje. */
export const CONTEXTO: Partial<Record<ParametroId, ParametroId[]>> = {
  co2: ['ph'],
  ph: ['co2'],
  tan: ['nh3'],
  nh3: ['tan', 'ph'],
  nitrito: ['tan'],
  oxigeno: ['saturacion_o2'],
  temperatura: ['oxigeno'],
};

export interface CtxMensaje {
  modulo: Modulo;
  def: DefParametro;
  lado: 'alto' | 'bajo' | null;
  /** Texto de contexto ya formateado, p. ej. "pH 6.90". */
  contexto?: string;
  ventanaMin?: number;
  sensorId?: string;
  accion?: string;
}

const join = (...partes: (string | undefined | false)[]) => partes.filter(Boolean).join(' ');

/** Línea principal de la alerta (también se guarda como `detalle`). */
export function lineaDetalle(a: Alerta, c: CtxMensaje): string {
  const { def } = c;
  const v = a.valor;
  switch (a.tipo) {
    case 'rango':
      return join(
        def.nombre,
        conUnidad(def, v!),
        limite(def, c.lado, a.umbral),
        flecha(def, a.tendencia, c.ventanaMin),
        c.contexto && `· ${c.contexto}`,
      );
    case 'tendencia':
      return join(
        def.nombre,
        conUnidad(def, v!),
        flecha(def, a.tendencia, c.ventanaMin),
        '· tendencia anómala',
      );
    case 'contraste':
      // valor = telemetría, tendencia = Δ (telemetría − manual), umbral = tolerancia
      return `${def.nombre} telemetría ${fmt(def, v!)} vs manual ${fmt(def, v! - a.tendencia!)} (Δ${fmt(def, Math.abs(a.tendencia!))} > ${a.umbral})`;
    case 'plano':
      return `${def.nombre} sin variación en las últimas lecturas (${conUnidad(def, v!)})`;
    case 'sin_datos':
      return `${def.nombre} sin datos de telemetría`;
  }
}

export function mensajeAlerta(a: Alerta, c: CtxMensaje): string {
  const cab = `| ${etiquetaModulo(c.modulo)}`;
  const det = lineaDetalle(a, c);
  if (a.severidad === 'sensor') {
    const s = c.sensorId ?? 'sin identificar';
    const accion = {
      contraste: `Posible descalibración sonda ${s}.`,
      plano: `Posible sensor congelado: revisar sonda ${s}.`,
      sin_datos: `Revisar conexión/alimentación sonda ${s}.`,
      rango: '',
      tendencia: '',
    }[a.tipo];
    return [`🔧 SENSOR ${a.id} ${cab}`, `${det} · ${hhmm(a.creada_ts)}`, accion].join('\n');
  }
  const lineas = [
    a.severidad === 'critica' ? `🔴 CRÍTICO ${a.id} ${cab}` : `🟡 ADVERTENCIA ${a.id} ${cab}`,
    `${det} · ${hhmm(a.creada_ts)}`,
  ];
  if (c.accion) lineas.push(c.accion);
  if (a.severidad === 'critica') lineas.push(`Responder: ACK ${a.id}`);
  return lineas.join('\n');
}

export function mensajeEscalamiento(a: Alerta, c: CtxMensaje, avisadoA: string, minutos: number): string {
  return [
    `⏫ ESCALADO ${a.id} | ${etiquetaModulo(c.modulo)}`,
    `CRÍTICO sin ACK en ${minutos} min: ${join(c.def.nombre, conUnidad(c.def, a.valor!), limite(c.def, c.lado, a.umbral))}`,
    `Avisado a ${avisadoA} · ${hhmm(a.creada_ts)}`,
    `Responder: ACK ${a.id}`,
  ].join('\n');
}

export function mensajeNormalizado(
  ids: string[],
  modulo: Modulo,
  def: DefParametro,
  valor: number,
  now: number,
  desde: number,
  sensorId?: string,
): string {
  const que = sensorId ? `sonda ${sensorId} ${def.nombre}` : def.nombre;
  return `✅ NORMALIZADO ${ids.join(', ')} | ${modulo.id} ${que} ${conUnidad(def, valor)} · ${hhmm(now)} (${duracion(now - desde)})`;
}
