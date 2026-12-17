import { getRuntime, reiniciarDemo } from '@/core/runtime';
import { ESCENARIOS, PARAMETROS, type EscenarioId, type ParametroId } from '@/domain/types';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

type Cuerpo =
  | { accion: 'play' | 'pausa' | 'reset' | 'paso' }
  | { accion: 'velocidad'; velocidad: number }
  | { accion: 'escenario'; modulo: string; escenario: EscenarioId; parametro?: ParametroId };

/** Panel de control del simulador. */
export async function POST(req: Request) {
  const body = (await req.json().catch(() => null)) as Cuerpo | null;
  if (!body) return Response.json({ ok: false, error: 'JSON inválido' }, { status: 400 });

  if (body.accion === 'reset') {
    reiniciarDemo();
    return Response.json({ ok: true });
  }

  const rt = getRuntime();
  switch (body.accion) {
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
      if (!Number.isFinite(body.velocidad))
        return Response.json({ ok: false, error: 'velocidad inválida' }, { status: 400 });
      rt.clock.setVelocidad(body.velocidad);
      break;
    case 'escenario': {
      if (!rt.cfg.modulos.some((m) => m.id === body.modulo))
        return Response.json({ ok: false, error: `Módulo ${body.modulo} no existe` }, { status: 400 });
      if (!ESCENARIOS.includes(body.escenario))
        return Response.json({ ok: false, error: 'Escenario inválido' }, { status: 400 });
      if (body.parametro && !PARAMETROS.includes(body.parametro))
        return Response.json({ ok: false, error: 'Parámetro inválido' }, { status: 400 });
      try {
        rt.sim.aplicarEscenario(body.modulo, body.escenario, body.parametro);
      } catch (e) {
        return Response.json({ ok: false, error: (e as Error).message }, { status: 400 });
      }
      break;
    }
    default:
      return Response.json({ ok: false, error: 'Acción desconocida' }, { status: 400 });
  }
  rt.bus.emit('sim', rt.estadoSim());
  return Response.json({ ok: true, sim: rt.estadoSim() });
}
