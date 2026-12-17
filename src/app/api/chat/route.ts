import { getRuntime } from '@/core/runtime';
import { GRUPOS, type GrupoId } from '@/domain/types';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * Mensaje escrito en el chat simulado. Con WhatsApp real, el webhook del proveedor
 * (Twilio / Meta) llamaría a este mismo Asistente.recibir().
 */
export async function POST(req: Request) {
  const body = (await req.json().catch(() => null)) as { grupo?: GrupoId; texto?: string } | null;
  const texto = body?.texto?.trim();
  if (!body?.grupo || !GRUPOS.includes(body.grupo) || !texto)
    return Response.json({ ok: false, error: 'Se requiere grupo y texto' }, { status: 400 });
  if (texto.length > 500)
    return Response.json({ ok: false, error: 'Mensaje demasiado largo' }, { status: 400 });
  const { respuesta } = getRuntime().asistente.recibir(body.grupo, texto);
  return Response.json({ ok: true, respuesta });
}
