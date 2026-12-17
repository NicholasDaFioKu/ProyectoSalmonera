'use client';

import { useState } from 'react';
import type { Snapshot } from '@/domain/snapshot';
import {
  ESCENARIOS,
  ESCENARIO_LABEL,
  ESCENARIOS_CON_PARAMETRO,
  PARAMETROS,
  type EscenarioId,
  type ParametroId,
} from '@/domain/types';
import { hhmm } from '@/domain/time';
import type { ApiClaudio } from '@/hooks/useClaudio';
import { BadgeEstado, BadgeSeveridad, btnCls, inputCls, Seccion } from '@/components/ui/primitives';

const VELOCIDADES = [0.5, 1, 2, 5, 10];

export function ControlPanel({ snap, api }: { snap: Snapshot; api: ApiClaudio }) {
  return (
    <div className="space-y-3">
      <Simulacion snap={snap} api={api} />
      <Escenarios snap={snap} api={api} />
      <MedicionManual snap={snap} api={api} />
      <TablaAlertas snap={snap} api={api} />
    </div>
  );
}

function Simulacion({ snap, api }: { snap: Snapshot; api: ApiClaudio }) {
  const r = snap.sim.reloj;
  const [confirmar, setConfirmar] = useState(false);
  return (
    <Seccion
      titulo="Simulación"
      extra={
        <span className="text-xs text-slate-500">
          1 tick = {r.minPorTick} min sim cada {(r.tickMs / r.velocidad / 1000).toFixed(1)} s
        </span>
      }
    >
      <div className="flex flex-wrap items-center gap-2">
        {r.corriendo ? (
          <button
            className={`${btnCls} bg-slate-800 text-white hover:bg-slate-700`}
            onClick={() => api.post('/api/sim', { accion: 'pausa' })}
          >
            ⏸ Pausar
          </button>
        ) : (
          <button
            className={`${btnCls} bg-emerald-600 text-white hover:bg-emerald-700`}
            onClick={() => api.post('/api/sim', { accion: 'play' })}
          >
            ▶ Reanudar
          </button>
        )}
        <button
          className={`${btnCls} bg-white text-slate-700 ring-1 ring-slate-300 hover:bg-slate-50`}
          onClick={() => api.post('/api/sim', { accion: 'paso' })}
          disabled={r.corriendo}
          title="Avanzar un tick (con la simulación en pausa)"
        >
          ⏭ Paso
        </button>
        <div className="flex rounded-md bg-slate-100 p-0.5 text-xs" role="group" aria-label="Velocidad">
          {VELOCIDADES.map((v) => (
            <button
              key={v}
              onClick={() => api.post('/api/sim', { accion: 'velocidad', velocidad: v })}
              className={`rounded px-2 py-1 ${r.velocidad === v ? 'bg-white font-semibold shadow-sm' : 'text-slate-600'}`}
            >
              ×{v}
            </button>
          ))}
        </div>
        <div className="ml-auto">
          {confirmar ? (
            <span className="flex items-center gap-1 text-xs">
              ¿Borrar todo?
              <button
                className={`${btnCls} bg-red-600 px-2 py-1 text-xs text-white`}
                onClick={async () => {
                  setConfirmar(false);
                  if ((await api.post('/api/sim', { accion: 'reset' })).ok) api.avisar('Demo reiniciada');
                }}
              >
                Sí
              </button>
              <button
                className={`${btnCls} px-2 py-1 text-xs text-slate-600`}
                onClick={() => setConfirmar(false)}
              >
                No
              </button>
            </span>
          ) : (
            <button
              className={`${btnCls} text-xs text-slate-500 hover:text-red-700`}
              onClick={() => setConfirmar(true)}
            >
              ↺ Reiniciar demo
            </button>
          )}
        </div>
      </div>
    </Seccion>
  );
}

function Escenarios({ snap, api }: { snap: Snapshot; api: ApiClaudio }) {
  const { cfg } = snap;
  const defs = cfg.parametros.parametros;
  const [modulo, setModulo] = useState('M4');
  const [esc, setEsc] = useState<EscenarioId>('falla_soplador');
  const [param, setParam] = useState<ParametroId>('ph');
  const conParam = ESCENARIOS_CON_PARAMETRO.includes(esc);
  const fisicos = PARAMETROS.filter((p) => !defs[p].calculado);
  const activos = Object.entries(snap.sim.escenarios).flatMap(([m, l]) => l.map((e) => ({ m, ...e })));

  const aplicar = async (m: string, e: EscenarioId, p?: ParametroId) => {
    const r = await api.post('/api/sim', { accion: 'escenario', modulo: m, escenario: e, parametro: p });
    if (r.ok) api.avisar(`${ESCENARIO_LABEL[e]} → ${m}${p ? ` (${defs[p].nombre})` : ''}`);
  };

  return (
    <Seccion titulo="Inyectar escenario">
      <div className="grid grid-cols-2 gap-2">
        <label className="text-xs text-slate-600">
          Módulo
          <select className={inputCls} value={modulo} onChange={(e) => setModulo(e.target.value)}>
            {cfg.modulos.map((m) => (
              <option key={m.id} value={m.id}>
                {m.id} · {m.nombre}
              </option>
            ))}
          </select>
        </label>
        <label className="text-xs text-slate-600">
          Escenario
          <select className={inputCls} value={esc} onChange={(e) => setEsc(e.target.value as EscenarioId)}>
            {ESCENARIOS.map((x) => (
              <option key={x} value={x}>
                {ESCENARIO_LABEL[x]}
              </option>
            ))}
          </select>
        </label>
        {conParam && (
          <label className="col-span-2 text-xs text-slate-600">
            Sensor (parámetro)
            <select
              className={inputCls}
              value={param}
              onChange={(e) => setParam(e.target.value as ParametroId)}
            >
              {fisicos.map((p) => (
                <option key={p} value={p}>
                  {defs[p].nombre_largo}
                </option>
              ))}
            </select>
          </label>
        )}
      </div>
      <div className="mt-2 flex gap-2">
        <button
          className={`${btnCls} flex-1 bg-violet-600 text-white hover:bg-violet-700`}
          onClick={() => aplicar(modulo, esc, conParam ? param : undefined)}
        >
          Inyectar en {modulo}
        </button>
        <button
          className={`${btnCls} bg-emerald-50 text-emerald-800 ring-1 ring-emerald-200 hover:bg-emerald-100`}
          onClick={() => aplicar(modulo, 'recuperacion')}
          title="Vuelve el módulo a la normalidad"
        >
          ✓ Recuperar {modulo}
        </button>
      </div>
      {activos.length > 0 && (
        <ul className="mt-3 space-y-1 text-xs">
          {activos.map((a) => (
            <li
              key={a.m + a.id + (a.parametro ?? '')}
              className="flex items-center justify-between rounded bg-violet-50 px-2 py-1 text-violet-900"
            >
              <span>
                <b>{a.m}</b> · {ESCENARIO_LABEL[a.id]}
                {a.parametro ? ` · ${defs[a.parametro].nombre}` : ''} · desde {hhmm(a.desde)}
              </span>
              <button className="text-violet-700 underline" onClick={() => aplicar(a.m, 'recuperacion')}>
                recuperar
              </button>
            </li>
          ))}
        </ul>
      )}
    </Seccion>
  );
}

function MedicionManual({ snap, api }: { snap: Snapshot; api: ApiClaudio }) {
  const { cfg } = snap;
  const defs = cfg.parametros.parametros;
  const [modulo, setModulo] = useState('M5');
  const [param, setParam] = useState<ParametroId>('ph');
  const [valor, setValor] = useState('');
  const [operador, setOperador] = useState('Laboratorio');
  const fisicos = PARAMETROS.filter((p) => !defs[p].calculado);
  const def = defs[param];

  const sugerir = async () => {
    const r = await fetch(`/api/manual?modulo=${modulo}&parametro=${param}`).then((x) => x.json());
    if (r.ok) setValor(String(r.valor));
  };
  const guardar = async () => {
    const v = Number(valor.replace(',', '.'));
    if (!Number.isFinite(v)) return api.avisar('Valor inválido', 'error');
    const r = await api.post('/api/manual', { modulo, parametro: param, valor: v, operador });
    if (r.ok) {
      api.avisar(`Medición registrada: ${modulo} ${def.nombre} ${v}`);
      setValor('');
    }
  };

  return (
    <Seccion titulo="Ingresar medición manual">
      <form
        className="grid grid-cols-2 gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          void guardar();
        }}
      >
        <label className="text-xs text-slate-600">
          Módulo
          <select className={inputCls} value={modulo} onChange={(e) => setModulo(e.target.value)}>
            {cfg.modulos.map((m) => (
              <option key={m.id} value={m.id}>
                {m.id} · {m.nombre}
              </option>
            ))}
          </select>
        </label>
        <label className="text-xs text-slate-600">
          Parámetro
          <select
            className={inputCls}
            value={param}
            onChange={(e) => setParam(e.target.value as ParametroId)}
          >
            {fisicos.map((p) => (
              <option key={p} value={p}>
                {defs[p].nombre_largo}
              </option>
            ))}
          </select>
        </label>
        <label className="text-xs text-slate-600">
          Valor {def.unidad && `(${def.unidad})`}
          <input
            className={inputCls}
            inputMode="decimal"
            value={valor}
            onChange={(e) => setValor(e.target.value)}
            placeholder="p. ej. 7.2"
            required
          />
        </label>
        <label className="text-xs text-slate-600">
          Operador
          <input
            className={inputCls}
            value={operador}
            onChange={(e) => setOperador(e.target.value)}
            maxLength={60}
          />
        </label>
        <button
          type="button"
          onClick={sugerir}
          className={`${btnCls} bg-white text-slate-700 ring-1 ring-slate-300 hover:bg-slate-50`}
          title="Completa con el valor real del agua simulada ± error de instrumento (2 %)"
        >
          🧪 Simular lectura lab
        </button>
        <button type="submit" className={`${btnCls} bg-sky-600 text-white hover:bg-sky-700`}>
          Registrar
        </button>
      </form>
      <p className="mt-2 text-[11px] text-slate-500">
        Tolerancia telemetría vs manual:{' '}
        {def.tolerancia_manual !== undefined ? `${def.tolerancia_manual} ${def.unidad}` : 'sin contraste'}.
        También se generan mediciones automáticas cada {cfg.app.mediciones_manuales.cada_min} min simulados.
      </p>
    </Seccion>
  );
}

function TablaAlertas({ snap, api }: { snap: Snapshot; api: ApiClaudio }) {
  const defs = snap.cfg.parametros.parametros;
  const [filtro, setFiltro] = useState<'activas' | 'todas'>('activas');
  const lista = [...snap.alertas]
    .filter((a) => filtro === 'todas' || a.estado !== 'cerrada')
    .sort((a, b) => b.creada_ts - a.creada_ts || b.id.localeCompare(a.id))
    .slice(0, 60);

  return (
    <Seccion
      titulo="Alertas"
      extra={
        <div className="flex rounded-md bg-slate-100 p-0.5 text-xs">
          {(['activas', 'todas'] as const).map((f) => (
            <button
              key={f}
              onClick={() => setFiltro(f)}
              className={`rounded px-2 py-0.5 ${filtro === f ? 'bg-white font-medium shadow-sm' : 'text-slate-600'}`}
            >
              {f === 'activas' ? 'Activas' : 'Todas'}
            </button>
          ))}
        </div>
      }
    >
      {lista.length === 0 ? (
        <p className="py-4 text-center text-sm text-slate-500">
          {filtro === 'activas' ? 'Sin alertas activas ✅' : 'Aún no hay alertas'}
        </p>
      ) : (
        <div className="-mx-4 overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="text-left text-[11px] text-slate-500">
              <tr className="border-b border-slate-100">
                <th className="px-2 py-1.5 pl-4 font-medium">ID</th>
                <th className="px-2 py-1.5 font-medium">Módulo / detalle</th>
                <th className="px-2 py-1.5 font-medium">Severidad</th>
                <th className="px-2 py-1.5 font-medium">Estado</th>
                <th className="px-2 py-1.5 pr-4 font-medium"></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {lista.map((a) => (
                <tr key={a.id} className={a.estado === 'cerrada' ? 'text-slate-400' : 'text-slate-800'}>
                  <td className="whitespace-nowrap px-2 py-1.5 pl-4 align-top font-mono">
                    {a.id}
                    <div className="font-sans text-[10px] text-slate-400">{hhmm(a.creada_ts)}</div>
                  </td>
                  <td className="px-2 py-1.5 align-top">
                    <div className="font-medium">
                      {a.modulo_id} · {defs[a.parametro].nombre}
                      <span className="font-normal text-slate-400">
                        {' '}
                        → {snap.cfg.grupos[a.destinatario].nombre}
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-500">{a.detalle}</div>
                    {a.ack_por && (
                      <div className="text-[10px] text-sky-700">
                        ACK {a.ack_por} · {hhmm(a.ack_ts!)}
                      </div>
                    )}
                  </td>
                  <td className="px-2 py-1.5 align-top">
                    <BadgeSeveridad s={a.severidad} />
                  </td>
                  <td className="px-2 py-1.5 align-top">
                    <BadgeEstado e={a.estado} />
                  </td>
                  <td className="px-2 py-1.5 pr-4 text-right align-top">
                    {(a.estado === 'abierta' || a.estado === 'escalada') && (
                      <button
                        className={`${btnCls} bg-sky-600 px-2 py-0.5 text-xs text-white hover:bg-sky-700`}
                        onClick={() => api.post(`/api/alertas/${a.id}/ack`, {})}
                      >
                        ACK
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Seccion>
  );
}
