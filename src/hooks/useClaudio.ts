'use client';

import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from 'react';
import type { EstadoSim } from '@/core/bus';
import * as acciones from '@/core/acciones';
import type { AccionSim, MedicionManual, Respuesta } from '@/core/acciones';
import { getRuntime, reiniciarDemo, type Runtime } from '@/core/runtime';
import { claveSerie, type Snapshot } from '@/domain/snapshot';
import type { Alerta, GrupoId, Lectura, Mensaje } from '@/domain/types';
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

/**
 * Estado en vivo de Claudio. El motor corre en esta pestaña (src/core/runtime.ts): la UI toma un snapshot
 * inicial y luego escucha el bus de eventos. Los datos se clonan al pasar a React para que la UI nunca
 * comparta objetos con el motor.
 */
export function useClaudio() {
  const [snap, dispatch] = useReducer(reducer, null);
  const [avisos, setAvisos] = useState<Aviso[]>([]);
  const seq = useRef(0);

  const avisar = useCallback((texto: string, tipo: Aviso['tipo'] = 'ok') => {
    const id = ++seq.current;
    setAvisos((a) => [...a, { id, texto, tipo }]);
    setTimeout(() => setAvisos((a) => a.filter((x) => x.id !== id)), 3500);
  }, []);

  useEffect(() => {
    const cargar = () => dispatch({ t: 'snapshot', s: structuredClone(acciones.snapshot(getRuntime())) });
    const { bus } = getRuntime();
    const clon =
      <T>(fn: (v: T) => void) =>
      (v: T) =>
        fn(structuredClone(v));
    const offs = [
      bus.on(
        'lecturas',
        clon((l) => dispatch({ t: 'lecturas', l })),
      ),
      bus.on(
        'alerta',
        clon((a) => dispatch({ t: 'alerta', a })),
      ),
      bus.on(
        'mensaje',
        clon((m) => dispatch({ t: 'mensaje', m })),
      ),
      bus.on(
        'sim',
        clon((s) => dispatch({ t: 'sim', s })),
      ),
      bus.on('reset', cargar),
    ];
    cargar();
    return () => offs.forEach((off) => off());
  }, []);

  /** Ejecuta una acción sobre el motor; con `silencioso` no muestra el error como aviso. */
  const ejecutar = useCallback(
    (fn: (rt: Runtime) => Respuesta, silencioso = false): Respuesta => {
      try {
        const r = structuredClone(fn(getRuntime()));
        if (!r.ok && !silencioso) avisar(r.error ?? 'Error', 'error');
        return r;
      } catch (e) {
        console.error('[claudio]', e);
        if (!silencioso) avisar('Error en la simulación', 'error');
        return { ok: false };
      }
    },
    [avisar],
  );

  const api = useMemo(
    () => ({
      chat: (grupo: GrupoId, texto: string) => ejecutar((rt) => acciones.chat(rt, grupo, texto)),
      sim: (a: AccionSim) => ejecutar((rt) => acciones.controlarSim(rt, a, () => void reiniciarDemo())),
      manual: (m: MedicionManual) => ejecutar((rt) => acciones.registrarManual(rt, m)),
      sugerirManual: (modulo: string, parametro: string) =>
        ejecutar((rt) => acciones.sugerirManual(rt, modulo, parametro), true),
      ack: (id: string) => ejecutar((rt) => acciones.ackAlerta(rt, id)),
    }),
    [ejecutar],
  );

  return { snap, avisos, avisar, ...api };
}

export type ApiClaudio = ReturnType<typeof useClaudio>;
