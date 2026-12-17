/**
 * Claudio por consola (sin UI): simulador + motor de alertas. Muestra la telemetría y los mensajes
 * que se enviarían por WhatsApp.
 *
 *   npm run sim                                   # tiempo real (1 tick cada 5 s)
 *   npm run sim -- --rapido --ticks 24            # sin esperas
 *   npm run sim -- --rapido --escenario falla_soplador --modulo M4 --en 3
 *   npm run sim -- --rapido --escenario deriva_sensor --modulo M5 --parametro ph --en 2
 *   npm run sim -- --rapido --escenario falla_soplador --modulo M4 --en 1 --recuperar-en 14 --ticks 22
 *   npm run sim -- --solo-alertas                 # oculta la tabla de telemetría
 *   npm run sim -- --db                           # además guarda en data/claudio-cli.db
 */
import path from 'node:path';
import { cargarConfig } from '@/config/load';
import { SimClock } from '@/core/clock';
import { Claudio } from '@/core/claudio';
import { MemoryRepo } from '@/db/repo';
import { SqliteRepo } from '@/db/sqlite';
import { hhmm, inicioSimulacion } from '@/domain/time';
import { ESCENARIOS, type EscenarioId, type Lectura, type ParametroId } from '@/domain/types';
import { SimulatedTelemetrySource } from './SimulatedTelemetrySource';

function arg(nombre: string): string | undefined {
  const i = process.argv.indexOf(`--${nombre}`);
  if (i === -1) return undefined;
  const v = process.argv[i + 1];
  return v && !v.startsWith('--') ? v : 'true';
}

const cfg = cargarConfig();
const rapido = arg('rapido') !== undefined;
const soloAlertas = arg('solo-alertas') !== undefined;
const ticksMax = Number(arg('ticks') ?? (rapido ? 24 : Infinity));
const escenario = arg('escenario') as EscenarioId | undefined;
const moduloEsc = arg('modulo') ?? 'M4';
const parametroEsc = arg('parametro') as ParametroId | undefined;
const enTick = Number(arg('en') ?? 3);
const recuperarEn = arg('recuperar-en') ? Number(arg('recuperar-en')) : undefined;

if (escenario && !ESCENARIOS.includes(escenario)) {
  console.error(`Escenario desconocido "${escenario}". Opciones: ${ESCENARIOS.join(', ')}`);
  process.exit(1);
}

const { simulacion } = cfg.app;
const clock = new SimClock(
  inicioSimulacion(simulacion.hora_inicio),
  simulacion.tick_ms,
  simulacion.min_sim_por_tick,
);
const sim = new SimulatedTelemetrySource(cfg, clock);
const repo = arg('db')
  ? new SqliteRepo(path.join(process.cwd(), 'data', 'claudio-cli.db'))
  : new MemoryRepo();
repo.reset();

const claudio = new Claudio({
  cfg,
  repo,
  clock,
  fuente: sim,
  notificador: {
    notificar: (n) => {
      const g = cfg.grupos[n.grupo];
      const cuerpo = n.texto
        .split('\n')
        .map((l) => `   │ ${l}`)
        .join('\n');
      console.log(`   ┌─ WhatsApp → ${g.nombre} (${g.telefono})\n${cuerpo}\n   └─`);
    },
  },
});

const COLS: ParametroId[] = [
  'temperatura',
  'oxigeno',
  'saturacion_o2',
  'ph',
  'co2',
  'tan',
  'nh3',
  'nitrito',
  'salinidad',
  'caudal',
];
const defs = cfg.parametros.parametros;
const ancho = (p: ParametroId) => Math.max(defs[p].nombre.length, defs[p].decimales + 4);
const cab = 'hora  mod ' + COLS.map((p) => defs[p].nombre.padStart(ancho(p))).join(' ');

console.log(
  `Claudio · ${cfg.modulos.length} módulos · tick ${simulacion.tick_ms} ms = ${simulacion.min_sim_por_tick} min sim`,
);
console.log(`(${cfg.parametros._leyenda})\n`);

let tick = 0;
// Se registra después de Claudio.iniciar(), así la tabla se imprime tras los mensajes del tick.
function imprimir(lote: Lectura[]) {
  const t = hhmm(clock.now);
  if (soloAlertas) {
    console.log(`── ${t} (tick ${tick + 1})`);
  } else {
    console.log(cab);
    for (const m of cfg.modulos) {
      const de = lote.filter((l) => l.modulo_id === m.id && l.fuente === 'telemetria');
      const celdas = COLS.map((p) => {
        const l = de.find((x) => x.parametro === p);
        return (l ? l.valor.toFixed(defs[p].decimales) : '---').padStart(ancho(p));
      });
      const esc = sim.escenariosActivos(m.id).map((e) => e.id + (e.parametro ? `:${e.parametro}` : ''));
      console.log(`${t} ${m.id.padEnd(3)} ${celdas.join(' ')}${esc.length ? '  ⚠ ' + esc.join(', ') : ''}`);
    }
  }
  for (const l of lote.filter((x) => x.fuente === 'manual'))
    console.log(
      `  📋 manual ${l.modulo_id} ${defs[l.parametro].nombre} ${l.valor.toFixed(defs[l.parametro].decimales)} (${l.operador})`,
    );
  if (!soloAlertas) console.log('');
}

claudio.iniciar();
sim.onLecturas(imprimir);
clock.onTick(() => {
  tick++;
  if (escenario && tick === enTick) {
    sim.aplicarEscenario(moduloEsc, escenario, parametroEsc);
    console.log(
      `>>> Escenario "${escenario}" inyectado en ${moduloEsc}${parametroEsc ? ` (${parametroEsc})` : ''}\n`,
    );
    if (escenario === 'deriva_sensor') {
      // Para ver el contraste: una medición manual de laboratorio 6 ticks después.
      const p = parametroEsc ?? 'ph';
      const t0 = tick;
      const off = clock.onTick(() => {
        if (tick === t0 + 6) {
          const real = sim.medirManual(moduloEsc, p, clock.now, 'Laboratorio');
          console.log(`>>> Medición manual ${moduloEsc} ${defs[p].nombre} = ${real.valor}`);
          claudio.registrarManual(moduloEsc, p, real.valor, 'Laboratorio');
          off();
        }
      });
    }
  }
  if (recuperarEn && tick === recuperarEn) {
    sim.aplicarEscenario(moduloEsc, 'recuperacion');
    console.log(`>>> Recuperación en ${moduloEsc}\n`);
  }
  if (tick >= ticksMax) {
    claudio.detener();
    if (repo instanceof SqliteRepo) console.log('Datos guardados en data/claudio-cli.db');
  }
});

if (rapido) {
  while (tick < ticksMax) clock.tick();
} else {
  clock.start();
}
