'use client';

import { useEffect, useState } from 'react';
import type { Rango } from '@/domain/config';
import { claveSerie, type Snapshot } from '@/domain/snapshot';
import { ETAPA_LABEL } from '@/domain/types';
import { hhmm, MIN } from '@/domain/time';
import { rangoDe, type EstadoModulo } from '@/core/estado';
import { GraficoParametro, LeyendaGrafico } from '@/components/ui/charts';
import { NIVEL_LABEL, PillSemaforo, PuntoNivel } from '@/components/ui/primitives';

const VENTANAS = [
  { min: 60, label: '1 h' },
  { min: 180, label: '3 h' },
  { min: 360, label: '6 h' },
];

function rangoTxt(r: Rango | null, dec: number, tipo: 'optimo' | 'alerta' | 'critico') {
  if (!r) return '—';
  const a = r[`${tipo}_min`];
  const b = r[`${tipo}_max`];
  const f = (v: number) => v.toFixed(Math.min(dec, 4));
  if (a !== null && b !== null) return `${f(a)}–${f(b)}`;
  if (a !== null) return tipo === 'optimo' ? `≥ ${f(a)}` : `< ${f(a)}`;
  if (b !== null) return tipo === 'optimo' ? `≤ ${f(b)}` : `> ${f(b)}`;
  return '—';
}

/** Detalle del módulo: gráfico por parámetro con bandas y mediciones manuales, o vista de tabla. */
export function ModuloDetalle({
  e,
  snap,
  onClose,
}: {
  e: EstadoModulo;
  snap: Snapshot;
  onClose: () => void;
}) {
  const [vista, setVista] = useState<'graficos' | 'tabla'>('graficos');
  const [ventana, setVentana] = useState(60);
  const { cfg } = snap;
  const defs = cfg.parametros.parametros;
  const m = e.modulo;
  const hasta = snap.sim.reloj.now;
  const desde = hasta - ventana * MIN;

  useEffect(() => {
    const k = (ev: KeyboardEvent) => ev.key === 'Escape' && onClose();
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [onClose]);

  return (
    <div
      className="fixed inset-0 z-40 flex items-start justify-center overflow-y-auto bg-slate-900/40 p-2 sm:p-6"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={`Detalle ${m.id}`}
    >
      <div
        className="w-full max-w-6xl rounded-2xl bg-slate-50 shadow-xl"
        onClick={(ev) => ev.stopPropagation()}
      >
        <header className="sticky top-0 z-10 flex flex-wrap items-center gap-3 rounded-t-2xl border-b border-slate-200 bg-white px-4 py-3">
          <div>
            <h2 className="text-lg font-semibold text-slate-900">
              {m.id} · {m.nombre}
            </h2>
            <p className="text-xs text-slate-500">
              {ETAPA_LABEL[m.etapa]} · {m.especie} · agua {m.tipo_agua} · {m.volumen_m3} m³ ·{' '}
              {m.densidad_kg_m3} kg/m³
            </p>
          </div>
          <PillSemaforo s={e.semaforo} />
          <div className="ml-auto flex items-center gap-2">
            <div className="flex rounded-md bg-slate-100 p-0.5 text-xs">
              {(['graficos', 'tabla'] as const).map((v) => (
                <button
                  key={v}
                  onClick={() => setVista(v)}
                  className={`rounded px-2.5 py-1 ${vista === v ? 'bg-white font-medium shadow-sm' : 'text-slate-600'}`}
                >
                  {v === 'graficos' ? 'Gráficos' : 'Tabla'}
                </button>
              ))}
            </div>
            {vista === 'graficos' && (
              <div className="flex rounded-md bg-slate-100 p-0.5 text-xs">
                {VENTANAS.map((v) => (
                  <button
                    key={v.min}
                    onClick={() => setVentana(v.min)}
                    className={`rounded px-2 py-1 ${ventana === v.min ? 'bg-white font-medium shadow-sm' : 'text-slate-600'}`}
                  >
                    {v.label}
                  </button>
                ))}
              </div>
            )}
            <button
              onClick={onClose}
              className="rounded-md px-2 py-1 text-xl leading-none text-slate-500 hover:bg-slate-100"
              aria-label="Cerrar"
            >
              ×
            </button>
          </div>
        </header>

        <div className="space-y-3 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <LeyendaGrafico />
            <span className="rounded bg-amber-50 px-2 py-0.5 text-[11px] text-amber-800 ring-1 ring-amber-200">
              Rangos referenciales – validar con equipo técnico
            </span>
          </div>

          {vista === 'graficos' ? (
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
              {e.parametros.map((ep) => {
                const def = defs[ep.id];
                const s = snap.series[claveSerie(m.id, ep.id)] ?? { tele: [], manual: [] };
                const tele = s.tele.filter((p) => p.t >= desde);
                return (
                  <div key={ep.id} className="rounded-xl bg-white p-3 shadow-sm ring-1 ring-black/5">
                    <div className="mb-1 flex items-baseline justify-between gap-2">
                      <div className="min-w-0">
                        <div className="truncate text-sm font-medium text-slate-800">{def.nombre_largo}</div>
                        <div className="text-[11px] text-slate-500">
                          {def.unidad || 'unidades de pH'}
                          {def.calculado ? ' · calculado' : ''}
                        </div>
                      </div>
                      <div className="text-right">
                        <div className="flex items-center justify-end gap-1 text-lg font-semibold text-slate-900">
                          {ep.valor !== null ? ep.valor.toFixed(Math.min(def.decimales, 4)) : '—'}
                          <PuntoNivel n={ep.nivel} />
                        </div>
                        <div className="text-[10px] text-slate-500">
                          {ep.nivel ? NIVEL_LABEL[ep.nivel] : 'Sin datos'}
                        </div>
                      </div>
                    </div>
                    <GraficoParametro
                      def={def}
                      tele={tele}
                      manual={s.manual}
                      rango={rangoDe(cfg, m, ep.id)}
                      desde={desde}
                      hasta={hasta}
                    />
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="overflow-x-auto rounded-xl bg-white shadow-sm ring-1 ring-black/5">
              <table className="w-full text-sm">
                <thead className="bg-slate-50 text-left text-xs text-slate-500">
                  <tr>
                    <th className="px-3 py-2 font-medium">Parámetro</th>
                    <th className="px-3 py-2 text-right font-medium">Telemetría</th>
                    <th className="px-3 py-2 font-medium">Nivel</th>
                    <th className="px-3 py-2 text-right font-medium">Última manual</th>
                    <th className="px-3 py-2 font-medium">Óptimo</th>
                    <th className="px-3 py-2 font-medium">Advertencia</th>
                    <th className="px-3 py-2 font-medium">Crítico</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 tabular-nums">
                  {e.parametros.map((ep) => {
                    const def = defs[ep.id];
                    const r = rangoDe(cfg, m, ep.id);
                    const man = snap.series[claveSerie(m.id, ep.id)]?.manual.at(-1);
                    const d = Math.min(def.decimales, 4);
                    return (
                      <tr key={ep.id}>
                        <td className="px-3 py-1.5 text-slate-800">
                          {def.nombre_largo} <span className="text-xs text-slate-400">{def.unidad}</span>
                        </td>
                        <td className="px-3 py-1.5 text-right">
                          {ep.valor !== null ? ep.valor.toFixed(d) : '—'}
                        </td>
                        <td className="px-3 py-1.5">
                          <span className="inline-flex items-center gap-1 text-xs">
                            <PuntoNivel n={ep.nivel} /> {ep.nivel ? NIVEL_LABEL[ep.nivel] : 'Sin datos'}
                          </span>
                        </td>
                        <td className="px-3 py-1.5 text-right text-xs">
                          {man ? `${man.v.toFixed(d)} · ${hhmm(man.t)}` : '—'}
                        </td>
                        <td className="px-3 py-1.5 text-xs">{rangoTxt(r, d, 'optimo')}</td>
                        <td className="px-3 py-1.5 text-xs">{rangoTxt(r, d, 'alerta')}</td>
                        <td className="px-3 py-1.5 text-xs">{rangoTxt(r, d, 'critico')}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
