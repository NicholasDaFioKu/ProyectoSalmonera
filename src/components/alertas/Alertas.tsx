'use client';

import Link from 'next/link';
import { useState } from 'react';
import type { Alerta, Severidad } from '@/domain/types';
import { hhmm } from '@/domain/time';
import { useApp } from '@/components/layout/Shell';
import { Icono } from '@/components/ui/iconos';
import {
  BadgeEstado,
  BadgeSeveridad,
  btnCls,
  inputCls,
  Seccion,
  Segmentos,
} from '@/components/ui/primitives';

/** Alertas que esperan confirmación. */
export const sinAck = (a: Alerta) => a.estado === 'abierta' || a.estado === 'escalada';

const recientes = (l: Alerta[]) =>
  [...l].sort((a, b) => b.creada_ts - a.creada_ts || b.id.localeCompare(a.id));

function BotonAck({ a }: { a: Alerta }) {
  const { api } = useApp();
  if (!sinAck(a)) return null;
  return (
    <button
      className={`${btnCls} bg-sky-700 px-2.5 py-1 text-xs text-white hover:bg-sky-800`}
      onClick={() => api.ack(a.id)}
      aria-label={`ACK: confirmar alerta ${a.id}`}
    >
      ACK
    </button>
  );
}

const MAX_RESUMEN = 6;

/** Lista compacta de alertas activas para la página de monitoreo. */
export function AlertasActivas() {
  const { snap } = useApp();
  const defs = snap.cfg.parametros.parametros;
  const lista = recientes(snap.alertas.filter((a) => a.estado !== 'cerrada'));
  return (
    <Seccion
      titulo="Alertas activas"
      extra={
        <Link
          href="/alertas"
          className="inline-flex items-center gap-0.5 text-xs font-medium text-sky-700 hover:underline"
        >
          Ver todas <Icono n="flecha" className="h-3.5 w-3.5" />
        </Link>
      }
    >
      {lista.length === 0 ? (
        <p className="py-6 text-center text-sm text-slate-500">Sin alertas activas</p>
      ) : (
        <ul className="-my-3 divide-y divide-slate-100">
          {lista.slice(0, MAX_RESUMEN).map((a) => (
            <li key={a.id} className="py-3">
              <div className="flex items-center justify-between gap-2">
                <BadgeSeveridad s={a.severidad} />
                <span className="text-[11px] tabular-nums text-slate-500">
                  {a.id} · {hhmm(a.creada_ts)}
                </span>
              </div>
              <div className="mt-1 flex items-end justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-sm font-medium text-slate-900">
                    {a.modulo_id} · {defs[a.parametro].nombre}
                  </div>
                  <div className="text-xs text-slate-600">{a.detalle}</div>
                </div>
                {sinAck(a) ? <BotonAck a={a} /> : <BadgeEstado e={a.estado} />}
              </div>
            </li>
          ))}
        </ul>
      )}
      {lista.length > MAX_RESUMEN && (
        <p className="mt-5 text-xs text-slate-500">
          y {lista.length - MAX_RESUMEN} más en la página de alertas.
        </p>
      )}
    </Seccion>
  );
}

const MAX_FILAS = 100;

/** Página de alertas: tabla completa con filtros. */
export function TablaAlertas() {
  const { snap } = useApp();
  const { cfg } = snap;
  const defs = cfg.parametros.parametros;
  const [filtro, setFiltro] = useState<'activas' | 'todas'>('activas');
  const [modulo, setModulo] = useState('');
  const [severidad, setSeveridad] = useState<Severidad | ''>('');
  const lista = recientes(
    snap.alertas.filter(
      (a) =>
        (filtro === 'todas' || a.estado !== 'cerrada') &&
        (!modulo || a.modulo_id === modulo) &&
        (!severidad || a.severidad === severidad),
    ),
  );
  const th = 'px-3 py-2.5 font-medium first:pl-5 last:pr-5';
  const td = 'px-3 py-3 align-top first:pl-5 last:pr-5';

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <Segmentos
          etiqueta="Estado"
          valor={filtro}
          onChange={setFiltro}
          opciones={[
            { v: 'activas', label: 'Activas' },
            { v: 'todas', label: 'Todas' },
          ]}
        />
        <select
          className={`${inputCls} !w-auto`}
          value={modulo}
          onChange={(e) => setModulo(e.target.value)}
          aria-label="Filtrar por módulo"
        >
          <option value="">Todos los módulos</option>
          {cfg.modulos.map((m) => (
            <option key={m.id} value={m.id}>
              {m.id} · {m.nombre}
            </option>
          ))}
        </select>
        <select
          className={`${inputCls} !w-auto`}
          value={severidad}
          onChange={(e) => setSeveridad(e.target.value as Severidad | '')}
          aria-label="Filtrar por severidad"
        >
          <option value="">Todas las severidades</option>
          <option value="critica">Crítica</option>
          <option value="advertencia">Advertencia</option>
          <option value="sensor">Sensor</option>
        </select>
        <span className="text-xs text-slate-600 sm:ml-auto">
          {lista.length > MAX_FILAS
            ? `Últimas ${MAX_FILAS} de ${lista.length} alertas`
            : `${lista.length} alerta${lista.length === 1 ? '' : 's'}`}
        </span>
      </div>

      <div className="relative overflow-x-auto rounded-xl bg-white ring-1 ring-slate-200">
        {lista.length === 0 ? (
          <div className="px-4 py-16 text-center text-sm text-slate-600">
            <p className="font-medium text-slate-800">No hay alertas que mostrar</p>
            <p className="mt-1">
              Para generar una, inyecta una falla en{' '}
              <Link href="/simulacion" className="font-medium text-sky-700 hover:underline">
                Simulación
              </Link>
              .
            </p>
          </div>
        ) : (
          <table className="w-full min-w-[740px] text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-left text-xs text-slate-600">
              <tr>
                <th className={th}>Alerta</th>
                <th className={th}>Severidad</th>
                <th className={th}>Módulo y detalle</th>
                <th className={th}>Destinatario</th>
                <th className={th}>Estado</th>
                <th className={th}>
                  <span className="sr-only">Acción</span>
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {lista.slice(0, MAX_FILAS).map((a) => (
                <tr key={a.id} className={a.estado === 'cerrada' ? 'text-slate-500' : 'text-slate-800'}>
                  <td className={`${td} whitespace-nowrap tabular-nums`}>
                    <div className="font-medium">{a.id}</div>
                    <div className="text-xs text-slate-500">{hhmm(a.creada_ts)}</div>
                  </td>
                  <td className={td}>
                    <BadgeSeveridad s={a.severidad} />
                  </td>
                  <td className={td}>
                    <div className="font-medium">
                      {a.modulo_id} · {defs[a.parametro].nombre}
                    </div>
                    <div className="text-xs text-slate-600">{a.detalle}</div>
                  </td>
                  <td className={`${td} whitespace-nowrap`}>{cfg.grupos[a.destinatario].nombre}</td>
                  <td className={td}>
                    <BadgeEstado e={a.estado} />
                    {a.ack_por && a.ack_ts !== null && (
                      <div className="mt-1 text-xs text-slate-500">
                        {a.ack_por} · {hhmm(a.ack_ts)}
                      </div>
                    )}
                  </td>
                  <td className={`${td} text-right`}>
                    <BotonAck a={a} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
