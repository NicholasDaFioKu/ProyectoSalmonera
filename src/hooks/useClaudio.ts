'use client';

import { useCallback, useEffect, useReducer, useRef, useState } from 'react';
import type { EstadoSim } from '@/core/bus';
import { claveSerie, type Snapshot } from '@/domain/snapshot';
import type { Alerta, Lectura, Mensaje } from '@/domain/types';
import { MIN } from '@/domain/time';

type Accion =
  | { t: 'snapshot'; s: Snapshot }
  | { t: 'lecturas'; l: Lectura[] }
  | { t: 'alerta'; a: Alerta }
  | { t: 'mensaje'; m: Mensaje }
  | { t: 'sim'; s: EstadoSim };

function reducer(s: Snapshot | null, a: Accion): Snapshot | null {
  if (a.t === 'snapshot') return a.s;
  if (!s) return s;
  switch (a.t) {
    case 'lecturas': {
      const series = { ...s.series };
      const ventana = s.cfg.app.historial_min * MIN;
      for (const l of a.l) {
        const k = claveSerie(l.modulo_id, l.parametro);
        const prev = series[k] ?? { tele: [], manual: [] };
        const campo = l.fuente === 'manual' ? 'manual' : 'tele';
        const limite = l.timestamp - ventana;
        const ult = prev[campo].at(-1);
        if (ult && ult.t >= l.timestamp) continue; // ya incluida (p. ej. vino en un snapshot)
        const arr = [...prev[campo].filter((p) => p.t >= limite), { t: l.timestamp, v: l.valor }];
        series[k] = { ...prev, [campo]: arr };
      }
      return { ...s, series };
    }
    case 'alerta': {
      const i = s.alertas.findIndex((x) => x.id === a.a.id);
      const alertas = i >= 0 ? s.alertas.map((x, j) => (j === i ? a.a : x)) : [...s.alertas, a.a].slice(-300);
      return { ...s, alertas };
    }
    case 'mensaje':
      if (s.mensajes.some((m) => m.id === a.m.id)) return s;
      return { ...s, mensajes: [...s.mensajes, a.m].slice(-600) };
    case 'sim':
      return { ...s, sim: a.s };
  }
}

export interface Aviso {
  id: number;
  texto: string;
  tipo: 'ok' | 'error';
}

/** Estado en vivo de Claudio: snapshot inicial + eventos SSE, y acciones hacia la API. */
export function useClaudio() {
  const [snap, dispatch] = useReducer(reducer, null);
  const [conectado, setConectado] = useState(false);
  const [avisos, setAvisos] = useState<Aviso[]>([]);
  const seq = useRef(0);

  const avisar = useCallback((texto: string, tipo: Aviso['tipo'] = 'ok') => {
    const id = ++seq.current;
    setAvisos((a) => [...a, { id, texto, tipo }]);
    setTimeout(() => setAvisos((a) => a.filter((x) => x.id !== id)), 3500);
  }, []);

  const cargar = useCallback(async () => {
    const r = await fetch('/api/state', { cache: 'no-store' });
    dispatch({ t: 'snapshot', s: (await r.json()) as Snapshot });
  }, []);

  /**
   * Tiempo real por SSE. Algunos proxies (p. ej. los túneles rápidos de Cloudflare) retienen el stream:
   * si no llega ningún evento (el servidor envía un latido cada 5 s) en SIN_EVENTOS_MS, se cierra el SSE
   * y se pasa a consultar /api/state cada POLL_MS.
   */
  useEffect(() => {
    const SIN_EVENTOS_MS = 8_000;
    const POLL_MS = 3_000;
    let es: EventSource | null = null;
    let cancelado = false;
    let ultimoEvento = Date.now();
    let vigilante: ReturnType<typeof setInterval> | undefined;
    let sondeo: ReturnType<typeof setInterval> | undefined;

    const escuchar = <T>(ev: string, fn: (data: T) => void) =>
      es?.addEventListener(ev, (e) => {
        ultimoEvento = Date.now();
        setConectado(true);
        fn(JSON.parse((e as MessageEvent).data) as T);
      });

    const pasarASondeo = () => {
      es?.close();
      es = null;
      clearInterval(vigilante);
      const consultar = () =>
        cargar().then(
          () => !cancelado && setConectado(true),
          () => !cancelado && setConectado(false),
        );
      void consultar();
      sondeo = setInterval(consultar, POLL_MS);
    };

    cargar()
      .catch(() => setConectado(false))
      .then(() => {
        if (cancelado) return;
        ultimoEvento = Date.now();
        es = new EventSource('/api/stream');
        es.onerror = () => setConectado(false);
        escuchar('ping', () => {});
        escuchar<Lectura[]>('lecturas', (l) => dispatch({ t: 'lecturas', l }));
        escuchar<Alerta>('alerta', (a) => dispatch({ t: 'alerta', a }));
        escuchar<Mensaje>('mensaje', (m) => dispatch({ t: 'mensaje', m }));
        escuchar<EstadoSim>('sim', (s) => dispatch({ t: 'sim', s }));
        escuchar('reset', () => void cargar());
        vigilante = setInterval(() => {
          if (Date.now() - ultimoEvento > SIN_EVENTOS_MS) pasarASondeo();
        }, 1_000);
      });

    return () => {
      cancelado = true;
      es?.close();
      clearInterval(vigilante);
      clearInterval(sondeo);
    };
  }, [cargar]);

  const post = useCallback(
    async (url: string, body: unknown): Promise<{ ok: boolean; error?: string; [k: string]: unknown }> => {
      try {
        const r = await fetch(url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
        });
        const j = await r.json();
        if (!j.ok) avisar(j.error ?? 'Error', 'error');
        return j;
      } catch {
        avisar('Sin conexión con el servidor', 'error');
        return { ok: false };
      }
    },
    [avisar],
  );

  return { snap, conectado, avisos, avisar, post, recargar: cargar };
}

export type ApiClaudio = ReturnType<typeof useClaudio>;
