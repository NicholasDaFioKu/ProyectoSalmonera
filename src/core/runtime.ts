/**
 * Runtime de Claudio: corre completo en la pestaña del navegador (la app se publica en Vercel, que solo
 * sirve la página). El simulador, el motor de alertas y el asistente del chat son TypeScript puro y usan
 * un repositorio en memoria: cada visitante tiene su propia simulación y al recargar la demo parte de cero.
 *
 * Para pasar a fuentes/canales reales, este es el único archivo de ensamblaje que cambia:
 *   - fuente:  SimulatedTelemetrySource → p. ej. una fuente que lea la API del SCADA
 *   - canal:   SimulatedWhatsAppChannel → TwilioWhatsAppChannel / MetaCloudApiChannel
 */
import parametros from '@config/parametros.json';
import modulos from '@config/modulos.json';
import destinatarios from '@config/destinatarios.json';
import app from '@config/app.json';
import { validarConfig } from '@/rules/config';
import type { ConfigClaudio } from '@/domain/config';
import type { EscenarioActivo } from '@/domain/types';
import { inicioSimulacion } from '@/domain/time';
import { MemoryRepo } from '@/db/repo';
import { SimulatedTelemetrySource } from '@/simulator/SimulatedTelemetrySource';
import { SimulatedWhatsAppChannel } from '@/channels/SimulatedWhatsAppChannel';
import { Mensajeria } from '@/channels/Mensajeria';
import { Asistente } from '@/commands/asistente';
import { Bus, type EstadoSim } from './bus';
import { SimClock } from './clock';
import { Claudio } from './claudio';

export interface Runtime {
  cfg: ConfigClaudio;
  repo: MemoryRepo;
  clock: SimClock;
  sim: SimulatedTelemetrySource;
  claudio: Claudio;
  mensajeria: Mensajeria;
  asistente: Asistente;
  bus: Bus;
  estadoSim(): EstadoSim;
}

let actual: Runtime | null = null;
/** Bus único: las suscripciones de la UI sobreviven al botón "Reiniciar demo". */
const bus = new Bus();

function crear(): Runtime {
  const cfg = validarConfig(structuredClone({ parametros, modulos, destinatarios, app }));
  const s = cfg.app.simulacion;
  const repo = new MemoryRepo();
  const clock = new SimClock(inicioSimulacion(s.hora_inicio), s.tick_ms, s.min_sim_por_tick);
  const mensajeria = new Mensajeria(cfg, repo, bus, new SimulatedWhatsAppChannel(), () => clock.now);
  // La semilla varía por arranque para que la demo no sea idéntica cada vez.
  const sim = new SimulatedTelemetrySource(cfg, clock, s.semilla + Math.floor(Date.now() / 1000));
  const claudio = new Claudio({ cfg, repo, clock, fuente: sim, notificador: mensajeria, bus });
  claudio.iniciar();
  const asistente = new Asistente(claudio, mensajeria);

  const estadoSim = (): EstadoSim => ({
    reloj: clock.estado(),
    escenarios: Object.fromEntries(cfg.modulos.map((m) => [m.id, sim.escenariosActivos(m.id)])) as Record<
      string,
      EscenarioActivo[]
    >,
  });
  clock.onTick(() => bus.emit('sim', estadoSim()));
  clock.start();
  return { cfg, repo, clock, sim, claudio, mensajeria, asistente, bus, estadoSim };
}

export function getRuntime(): Runtime {
  return (actual ??= crear());
}

/** Borra la memoria y arranca la simulación desde cero (botón "Reiniciar demo"). */
export function reiniciarDemo(): Runtime {
  if (actual) {
    actual.claudio.detener();
    actual.repo.reset();
    actual = null;
  }
  const nuevo = getRuntime();
  bus.emit('reset', { at: nuevo.clock.now });
  bus.emit('sim', nuevo.estadoSim());
  return nuevo;
}
