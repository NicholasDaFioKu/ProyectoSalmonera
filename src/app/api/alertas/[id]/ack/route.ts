import { getRuntime } from '@/core/runtime';
import { hhmm } from '@/domain/time';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** ACK desde la tabla de alertas del panel. Se informa en el chat del grupo destinatario. */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const body = (await req.json().catch(() => ({}))) as { quien?: string };
  const rt = getRuntime();
  const a = rt.claudio.alertas.get(id);
  const quien =
    (body.quien ?? '').trim().slice(0, 60) || (a ? rt.cfg.grupos[a.destinatario].contacto : 'Operador');
  const r = rt.claudio.alertas.ack(id, quien, rt.clock.now);
  if (!r.ok) return Response.json(r, { status: 400 });
  rt.mensajeria.notificar({
    grupo: r.alerta.destinatario,
    texto: `✔ ${r.alerta.id} reconocida por ${quien} (panel) · ${hhmm(rt.clock.now)}`,
    alerta_id: r.alerta.id,
  });
  return Response.json(r);
}
