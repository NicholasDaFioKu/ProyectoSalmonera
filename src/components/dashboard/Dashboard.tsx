'use client';

import { useMemo, useState } from 'react';
import { claveSerie, type Snapshot } from '@/domain/snapshot';
import { ESCENARIO_LABEL, ETAPA_LABEL, type ParametroId } from '@/domain/types';
import { MIN } from '@/domain/time';
import { estadoModulos, rangoDe, type EstadoModulo } from '@/core/estado';
import { Sparkline } from '@/components/ui/charts';
import { ModuloDetalle } from '@/components/dashboard/ModuloDetalle';
import { PillSemaforo, PuntoNivel } from '@/components/ui/primitives';

const CLAVE: ParametroId[] = ['temperatura', 'oxigeno', 'ph', 'co2', 'tan', 'nh3', 'salinidad', 'caudal'];

export function useEstados(snap: Snapshot): EstadoModulo[] {
  return useMemo(
    () =>
      estadoModulos(
        snap.cfg,
        (m, p) => snap.series[claveSerie(m, p)]?.tele.at(-1),
        snap.alertas.filter((a) => a.estado !== 'cerrada'),
        snap.sim.reloj.now,
      ),
    [snap],
  );
}

export function Dashboard({ snap }: { snap: Snapshot }) {
  const estados = useEstados(snap);
  const [detalle, setDetalle] = useState<string | null>(null);
  const conteo = { verde: 0, amarillo: 0, rojo: 0, gris: 0 };
  for (const e of estados) conteo[e.semaforo]++;
  const elegido = estados.find((e) => e.modulo.id === detalle);

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600">
        <span className="font-semibold text-slate-800">Módulos</span>
        {(['rojo', 'amarillo', 'verde', 'gris'] as const)
          .filter((s) => conteo[s])
          .map((s) => (
            <span key={s} className="inline-flex items-center gap-1">
              <PillSemaforo s={s} compacto /> {conteo[s]}
            </span>
          ))}
        <span className="ml-auto">Clic en un módulo para ver el detalle</span>
      </div>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {estados.map((e) => (
          <TarjetaModulo key={e.modulo.id} e={e} snap={snap} onClick={() => setDetalle(e.modulo.id)} />
        ))}
      </div>
      {elegido && <ModuloDetalle e={elegido} snap={snap} onClose={() => setDetalle(null)} />}
    </div>
  );
}

const BORDE = {
  verde: 'ring-black/5',
  amarillo: 'ring-amber-300',
  rojo: 'ring-red-400 ring-2',
  gris: 'ring-slate-300',
};

function TarjetaModulo({ e, snap, onClick }: { e: EstadoModulo; snap: Snapshot; onClick: () => void }) {
  const { cfg } = snap;
  const defs = cfg.parametros.parametros;
  const m = e.modulo;
  const ahora = snap.sim.reloj.now;
  const o2 = (snap.series[claveSerie(m.id, 'oxigeno')]?.tele ?? []).filter((p) => p.t >= ahora - 60 * MIN);
  const escenarios = snap.sim.escenarios[m.id] ?? [];

  return (
    <button
      onClick={onClick}
      className={`group w-full rounded-xl bg-white p-3 text-left shadow-sm ring-1 transition hover:shadow-md focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 ${BORDE[e.semaforo]}`}
    >
      <div className="flex items-start justify-between gap-2">
        <div>
          <div className="text-sm font-semibold text-slate-900">
            {m.id} · {m.nombre}
          </div>
          <div className="text-[11px] text-slate-500">
            {ETAPA_LABEL[m.etapa]} · agua {m.tipo_agua} · {m.volumen_m3} m³ · {m.densidad_kg_m3} kg/m³
          </div>
        </div>
        <PillSemaforo s={e.semaforo} />
      </div>

      <dl className="mt-2 grid grid-cols-4 gap-x-2 gap-y-1.5">
        {CLAVE.map((p) => {
          const ep = e.parametros.find((x) => x.id === p)!;
          const def = defs[p];
          return (
            <div key={p} className="min-w-0">
              <dt className="truncate text-[10px] uppercase tracking-wide text-slate-500">{def.nombre}</dt>
              <dd className="flex items-center gap-1 text-sm font-medium tabular-nums text-slate-900">
                {ep.valor !== null ? ep.valor.toFixed(Math.min(def.decimales, 3)) : '—'}
                <PuntoNivel n={ep.nivel} />
              </dd>
            </div>
          );
        })}
      </dl>

      <div className="mt-2">
        <div className="flex items-baseline justify-between text-[10px] text-slate-500">
          <span>O₂ · última hora</span>
          <span>mg/L</span>
        </div>
        <Sparkline datos={o2} rango={rangoDe(cfg, m, 'oxigeno')} />
      </div>

      {(escenarios.length > 0 || e.alertasActivas > 0) && (
        <div className="mt-1 flex flex-wrap gap-1">
          {e.alertasActivas > 0 && (
            <span className="rounded bg-slate-900 px-1.5 py-0.5 text-[10px] font-medium text-white">
              {e.alertasActivas} alerta{e.alertasActivas > 1 ? 's' : ''} activa
              {e.alertasActivas > 1 ? 's' : ''}
            </span>
          )}
          {escenarios.map((x) => (
            <span
              key={x.id + (x.parametro ?? '')}
              className="rounded bg-violet-100 px-1.5 py-0.5 text-[10px] font-medium text-violet-800"
              title="Escenario simulado activo"
            >
              ⚙ {ESCENARIO_LABEL[x.id]}
              {x.parametro ? ` · ${defs[x.parametro].nombre}` : ''}
            </span>
          ))}
        </div>
      )}
    </button>
  );
}
