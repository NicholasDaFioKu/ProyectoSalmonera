import { getRuntime } from '@/core/runtime';
import { PARAMETROS } from '@/domain/types';
import { claveSerie, type Snapshot } from '@/domain/snapshot';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** Snapshot inicial para la UI (después se actualiza por /api/stream). */
export async function GET() {
  const rt = getRuntime();
  const { cfg, claudio, repo } = rt;
  const series: Snapshot['series'] = {};
  for (const m of cfg.modulos)
    for (const p of PARAMETROS)
      series[claveSerie(m.id, p)] = {
        tele: claudio.historial.serie(m.id, p, 'telemetria'),
        manual: claudio.historial.serie(m.id, p, 'manual'),
      };
  const snapshot: Snapshot = {
    cfg,
    sim: rt.estadoSim(),
    series,
    alertas: claudio.alertas.todas().slice(-300),
    mensajes: repo.mensajes(undefined, 600),
  };
  return Response.json(snapshot);
}
