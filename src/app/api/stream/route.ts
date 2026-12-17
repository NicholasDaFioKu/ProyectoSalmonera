import { getRuntime } from '@/core/runtime';
import type { Eventos } from '@/core/bus';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const EVENTOS: (keyof Eventos)[] = ['lecturas', 'alerta', 'mensaje', 'sim', 'reset'];

/** Server-Sent Events: reenvía los eventos del bus de Claudio al navegador en tiempo real. */
export async function GET(req: Request) {
  const { bus } = getRuntime();
  const enc = new TextEncoder();
  let limpiar = () => {};

  const stream = new ReadableStream<Uint8Array>({
    start(ctrl) {
      const escribir = (txt: string) => {
        try {
          ctrl.enqueue(enc.encode(txt));
        } catch {
          limpiar();
        }
      };
      const offs = EVENTOS.map((ev) =>
        bus.on(ev, (data) => escribir(`event: ${ev}\ndata: ${JSON.stringify(data)}\n\n`)),
      );
      // Latido como evento (no comentario) para que el cliente detecte si un proxy retiene el stream.
      const ping = setInterval(() => escribir(`event: ping\ndata: ${Date.now()}\n\n`), 5_000);
      limpiar = () => {
        offs.forEach((off) => off());
        clearInterval(ping);
      };
      req.signal.addEventListener('abort', () => {
        limpiar();
        try {
          ctrl.close();
        } catch {
          /* ya cerrado */
        }
      });
      escribir('retry: 3000\n\n');
      escribir(`event: ping\ndata: ${Date.now()}\n\n`);
    },
    cancel() {
      limpiar();
    },
  });

  return new Response(stream, {
    headers: {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no',
    },
  });
}
