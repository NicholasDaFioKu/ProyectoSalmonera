import { getRuntime } from '@/core/runtime';
import { PARAMETROS, type ParametroId } from '@/domain/types';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** Registra una medición manual (formulario del panel de control). */
export async function POST(req: Request) {
  const body = (await req.json().catch(() => null)) as {
    modulo?: string;
    parametro?: string;
    valor?: number;
    operador?: string;
  } | null;
  if (!body?.modulo || !body.parametro || typeof body.valor !== 'number')
    return Response.json({ ok: false, error: 'Se requiere módulo, parámetro y valor' }, { status: 400 });
  const r = getRuntime().claudio.registrarManual(
    body.modulo,
    body.parametro,
    body.valor,
    (body.operador ?? '').trim().slice(0, 60) || 'Operador',
  );
  return Response.json(r, { status: r.ok ? 200 : 400 });
}

/** Sugiere el valor que mediría el laboratorio (valor real del agua simulada ± error de instrumento). */
export async function GET(req: Request) {
  const url = new URL(req.url);
  const modulo = url.searchParams.get('modulo') ?? '';
  const parametro = url.searchParams.get('parametro') as ParametroId;
  const rt = getRuntime();
  if (!rt.cfg.modulos.some((m) => m.id === modulo) || !PARAMETROS.includes(parametro))
    return Response.json({ ok: false, error: 'Módulo o parámetro inválido' }, { status: 400 });
  if (rt.cfg.parametros.parametros[parametro].calculado)
    return Response.json({ ok: false, error: 'Parámetro calculado' }, { status: 400 });
  const l = rt.sim.medirManual(modulo, parametro, rt.clock.now, '');
  return Response.json({ ok: true, valor: l.valor });
}
