'use client';

import { useMemo, useState } from 'react';
import { claveSerie, type Snapshot } from '@/domain/snapshot';
import { ESCENARIO_LABEL, ETAPA_LABEL, type ParametroId } from '@/domain/types';
import { MIN } from '@/domain/time';
import { estadoModulos, rangoDe, type EstadoModulo } from '@/core/estado';
import { Sparkline } from '@/components/ui/charts';
import { AlertasActivas, sinAck } from '@/components/alertas/Alertas';
import { useApp } from '@/components/layout/Shell';
import { ModuloDetalle } from '@/components/dashboard/ModuloDetalle';
import { PillSemaforo, PuntoNivel } from '@/components/ui/primitives';

const CLAVE: ParametroId[] = ['oxigeno', 'temperatura', 'ph', 'co2', 'tan', 'nh3', 'salinidad', 'caudal'];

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

/** Página de monitoreo: indicadores, tarjetas por módulo y alertas activas. */
export function Dashboard() {
  const { snap } = useApp();
  const estados = useEstados(snap);
  const [detalle, setDetalle] = useState<string | null>(null);
  const elegido = estados.find((e) => e.modulo.id === detalle);
  const activas = snap.alertas.filter((a) => a.estado !== 'cerrada');
  const criticas = activas.filter((a) => a.severidad === 'critica').length;
  const escaladas = activas.filter((a) => a.estado === 'escalada').length;
  const normales = estados.filter((e) => e.semaforo === 'verde').length;

  return (
    <div className="space-y-4">
      <dl className="grid grid-cols-2 gap-4 xl:grid-cols-4">
        <Indicador titulo="Módulos en estado normal" valor={`${normales} de ${estados.length}`} />
        <Indicador titulo="Alertas activas" valor={activas.length} />
        <Indicador titulo="Alertas críticas" valor={criticas} urgente={criticas > 0} />
        <Indicador
          titulo="Sin confirmar (ACK)"
          valor={activas.filter(sinAck).length}
          nota={escaladas > 0 ? `${escaladas} en jefatura` : undefined}
        />
      </dl>
      <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_320px]">
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 2xl:grid-cols-3">
          {estados.map((e) => (
            <TarjetaModulo key={e.modulo.id} e={e} snap={snap} onClick={() => setDetalle(e.modulo.id)} />
          ))}
        </div>
        <AlertasActivas />
      </div>
      {elegido && <ModuloDetalle e={elegido} snap={snap} onClose={() => setDetalle(null)} />}
    </div>
  );
}

function Indicador({
  titulo,
  valor,
  nota,
  urgente = false,
}: {
  titulo: string;
  valor: string | number;
  nota?: string;
  urgente?: boolean;
}) {
  return (
    <div className="rounded-xl bg-white px-5 py-4 ring-1 ring-slate-200">
      <dt className="text-xs text-slate-600">{titulo}</dt>
      <dd className="mt-1 flex items-baseline gap-2">
        <span className={`text-2xl font-semibold ${urgente ? 'text-red-700' : 'text-slate-900'}`}>
          {valor}
        </span>
        {nota && <span className="text-xs text-slate-600">{nota}</span>}
      </dd>
    </div>
  );
}

const BORDE = {
  verde: 'ring-slate-200',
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
      className={`flex h-full w-full flex-col rounded-xl bg-white p-4 text-left ring-1 transition hover:shadow-md focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 ${BORDE[e.semaforo]}`}
    >
      <div className="flex w-full items-start justify-between gap-2">
        <div>
          <div className="text-base font-semibold text-slate-900">
            {m.id} · {m.nombre}
          </div>
          <div className="mt-0.5 text-xs text-slate-500">
            {ETAPA_LABEL[m.etapa]} · agua {m.tipo_agua} · {m.volumen_m3} m³ · {m.densidad_kg_m3} kg/m³
          </div>
        </div>
        <PillSemaforo s={e.semaforo} />
      </div>

      <dl className="mt-4 grid w-full grid-cols-4 gap-x-2 gap-y-3">
        {CLAVE.map((p) => {
          const ep = e.parametros.find((x) => x.id === p)!;
          const def = defs[p];
          return (
            <div key={p} className="min-w-0">
              <dt className="truncate text-[11px] text-slate-500" title={def.nombre_largo}>
                {def.nombre}
              </dt>
              <dd className="flex items-center gap-1 text-sm font-medium tabular-nums text-slate-900">
                {ep.valor !== null ? ep.valor.toFixed(Math.min(def.decimales, 3)) : '—'}
                <PuntoNivel n={ep.nivel} />
                <span className="truncate text-[10px] font-normal text-slate-500">{def.unidad}</span>
              </dd>
            </div>
          );
        })}
      </dl>

      <div className="mt-4 w-full">
        <div className="mb-1 flex items-baseline justify-between text-[11px] text-slate-500">
          <span>O₂ · última hora</span>
          <span>fondo verde: óptimo</span>
        </div>
        <Sparkline datos={o2} rango={rangoDe(cfg, m, 'oxigeno')} />
      </div>

      {(escenarios.length > 0 || e.alertasActivas > 0) && (
        <div className="mt-3 flex flex-wrap gap-1">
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
              Simulado: {ESCENARIO_LABEL[x.id]}
              {x.parametro ? ` · ${defs[x.parametro].nombre}` : ''}
            </span>
          ))}
        </div>
      )}
    </button>
  );
}
