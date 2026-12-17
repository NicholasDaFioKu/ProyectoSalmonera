/**
 * Runtime del servidor (solo Node): arma Claudio con SQLite, simulador y WhatsApp simulado,
 * y lo mantiene como singleton en globalThis (sobrevive al hot-reload de Next en desarrollo).
 *
 * Para pasar a fuentes/canales reales, este es el único archivo de ensamblaje que cambia:
 *   - fuente:  SimulatedTelemetrySource → p. ej. MqttTelemetrySource
 *   - canal:   SimulatedWhatsAppChannel → TwilioWhatsAppChannel / MetaCloudApiChannel
 */
import { cargarConfig } from '@/config/load';
import type { ConfigClaudio } from '@/domain/config';
import type { EscenarioActivo } from '@/domain/types';
import { inicioSimulacion } from '@/domain/time';
import { SqliteRepo } from '@/db/sqlite';
import { SimulatedTelemetrySource } from '@/simulator/SimulatedTelemetrySource';
import { SimulatedWhatsAppChannel } from '@/channels/SimulatedWhatsAppChannel';
import { Mensajeria } from '@/channels/Mensajeria';
import { Asistente } from '@/commands/asistente';
import { Bus, type EstadoSim } from './bus';
import { SimClock } from './clock';
import { Claudio } from './claudio';

export interface Runtime {
  cfg: ConfigClaudio;
  repo: SqliteRepo;
  clock: SimClock;
  sim: SimulatedTelemetrySource;
  claudio: Claudio;
  mensajeria: Mensajeria;
  asistente: Asistente;
  bus: Bus;
  estadoSim(): EstadoSim;
}

const KEY_RT = Symbol.for('claudio.runtime');
const KEY_BUS = Symbol.for('claudio.bus');
type G = typeof globalThis & { [KEY_RT]?: Runtime; [KEY_BUS]?: Bus };
const g = globalThis as G;

/** El bus es único y persiste entre reinicios de la demo (las conexiones SSE quedan suscritas). */
function bus(): Bus {
  return (g[KEY_BUS] ??= new Bus());
}

function crear(): Runtime {
  const cfg = cargarConfig();
  const repo = new SqliteRepo();
  const s = cfg.app.simulacion;
  const guardado = Number(repo.getMeta('sim_now'));
  const clock = new SimClock(guardado || inicioSimulacion(s.hora_inicio), s.tick_ms, s.min_sim_por_tick);
  const b = bus();
  const canal = new SimulatedWhatsAppChannel({ log: process.env.CLAUDIO_LOG_WHATSAPP === '1' });
  const mensajeria = new Mensajeria(cfg, repo, b, canal, () => clock.now);
  // La semilla varía por arranque para que la demo no sea idéntica cada vez.
  const sim = new SimulatedTelemetrySource(cfg, clock, s.semilla + Math.floor(Date.now() / 1000));
  const claudio = new Claudio({ cfg, repo, clock, fuente: sim, notificador: mensajeria, bus: b });
  claudio.restaurar();
  claudio.iniciar();
  const asistente = new Asistente(claudio, mensajeria);

  const estadoSim = (): EstadoSim => ({
    reloj: clock.estado(),
    escenarios: Object.fromEntries(cfg.modulos.map((m) => [m.id, sim.escenariosActivos(m.id)])) as Record<
      string,
      EscenarioActivo[]
    >,
  });
  clock.onTick(() => b.emit('sim', estadoSim()));
  clock.start();

  console.log(
    `[claudio] iniciado · ${cfg.modulos.length} módulos · tick ${s.tick_ms} ms = ${s.min_sim_por_tick} min sim` +
      (guardado ? ' · estado restaurado desde SQLite' : ''),
  );
  return { cfg, repo, clock, sim, claudio, mensajeria, asistente, bus: b, estadoSim };
}

export function getRuntime(): Runtime {
  return (g[KEY_RT] ??= crear());
}

/** Borra la base y arranca la simulación desde cero (botón "Reiniciar demo"). */
export function reiniciarDemo(): Runtime {
  const rt = g[KEY_RT];
  if (rt) {
    rt.claudio.detener();
    rt.repo.reset();
    rt.repo.close();
    delete g[KEY_RT];
  }
  const nuevo = getRuntime();
  nuevo.bus.emit('reset', { at: nuevo.clock.now });
  nuevo.bus.emit('sim', nuevo.estadoSim());
  return nuevo;
}
