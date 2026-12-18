/**
 * Acciones de la UI sobre Claudio: estado inicial, chat, simulador, mediciones manuales y ACK.
 * Validan la entrada igual que lo haría una API, porque los datos vienen de formularios y del chat.
 */
import { hhmm } from '@/domain/time';
import { claveSerie, type Snapshot } from '@/domain/snapshot';
import {
  ESCENARIOS,
  GRUPOS,
  PARAMETROS,
  type EscenarioId,
  type GrupoId,
  type ParametroId,
} from '@/domain/types';
import type { Runtime } from './runtime';

export type Respuesta = { ok: boolean; error?: string; [k: string]: unknown };

const ok = (datos: Record<string, unknown> = {}): Respuesta => ({ ok: true, ...datos });
const error = (msg: string): Respuesta => ({ ok: false, error: msg });

/** Estado completo para la UI; después se actualiza con los eventos del bus. */
export function snapshot(rt: Runtime): Snapshot {
  const { cfg, claudio, repo } = rt;
  const series: Snapshot['series'] = {};
  for (const m of cfg.modulos)
    for (const p of PARAMETROS)
      series[claveSerie(m.id, p)] = {
        tele: claudio.historial.serie(m.id, p, 'telemetria'),
        manual: claudio.historial.serie(m.id, p, 'manual'),
      };
  return {
    cfg,
    sim: rt.estadoSim(),
    series,
    alertas: claudio.alertas.todas().slice(-300),
    mensajes: repo.mensajes(undefined, 600),
  };
}

/**
 * Mensaje escrito en el chat simulado. Con WhatsApp real, el webhook del proveedor
 * (Twilio / Meta) llamaría a este mismo Asistente.recibir().
 */
export function chat(rt: Runtime, grupo: GrupoId, texto: string): Respuesta {
  const t = texto.trim();
  if (!GRUPOS.includes(grupo) || !t) return error('Se requiere grupo y texto');
  if (t.length > 500) return error('Mensaje demasiado largo');
  const { respuesta } = rt.asistente.recibir(grupo, t);
  return ok({ respuesta });
}

export interface MedicionManual {
  modulo: string;
  parametro: string;
  valor: number;
  operador?: string;
}

/** Registra una medición manual (formulario del panel de control). */
export function registrarManual(rt: Runtime, m: MedicionManual): Respuesta {
  if (!m.modulo || !m.parametro || !Number.isFinite(m.valor))
    return error('Se requiere módulo, parámetro y valor');
  return rt.claudio.registrarManual(
    m.modulo,
    m.parametro,
    m.valor,
    (m.operador ?? '').trim().slice(0, 60) || 'Operador',
  );
}

/** Sugiere el valor que mediría el laboratorio (valor real del agua simulada ± error de instrumento). */
export function sugerirManual(rt: Runtime, modulo: string, parametro: string): Respuesta {
  if (!rt.cfg.modulos.some((m) => m.id === modulo) || !PARAMETROS.includes(parametro as ParametroId))
    return error('Módulo o parámetro inválido');
  const p = parametro as ParametroId;
  if (rt.cfg.parametros.parametros[p].calculado) return error('Parámetro calculado');
  return ok({ valor: rt.sim.medirManual(modulo, p, rt.clock.now, '').valor });
}

export type AccionSim =
  | { accion: 'play' | 'pausa' | 'reset' | 'paso' }
  | { accion: 'velocidad'; velocidad: number }
  | { accion: 'escenario'; modulo: string; escenario: EscenarioId; parametro?: ParametroId };

/** Panel de control del simulador. */
export function controlarSim(rt: Runtime, a: AccionSim, reiniciar: () => void): Respuesta {
  switch (a.accion) {
    case 'reset':
      reiniciar();
      return ok();
    case 'play':
      rt.clock.start();
      break;
    case 'pausa':
      rt.clock.pause();
      break;
    case 'paso':
      rt.clock.tick();
      break;
    case 'velocidad':
      if (!Number.isFinite(a.velocidad)) return error('velocidad inválida');
      rt.clock.setVelocidad(a.velocidad);
      break;
    case 'escenario': {
      if (!rt.cfg.modulos.some((m) => m.id === a.modulo)) return error(`Módulo ${a.modulo} no existe`);
      if (!ESCENARIOS.includes(a.escenario)) return error('Escenario inválido');
      if (a.parametro && !PARAMETROS.includes(a.parametro)) return error('Parámetro inválido');
      try {
        rt.sim.aplicarEscenario(a.modulo, a.escenario, a.parametro);
      } catch (e) {
        return error((e as Error).message);
      }
      break;
    }
    default:
      return error('Acción desconocida');
  }
  rt.bus.emit('sim', rt.estadoSim());
  return ok({ sim: rt.estadoSim() });
}

/** ACK desde la tabla de alertas del panel. Se informa en el chat del grupo destinatario. */
export function ackAlerta(rt: Runtime, id: string, quien?: string): Respuesta {
  const a = rt.claudio.alertas.get(id);
  const q = (quien ?? '').trim().slice(0, 60) || (a ? rt.cfg.grupos[a.destinatario].contacto : 'Operador');
  const r = rt.claudio.alertas.ack(id, q, rt.clock.now);
  if (!r.ok) return r;
  rt.mensajeria.notificar({
    grupo: r.alerta.destinatario,
    texto: `✔ ${r.alerta.id} reconocida por ${q} (panel) · ${hhmm(rt.clock.now)}`,
    alerta_id: r.alerta.id,
  });
  return r;
}
