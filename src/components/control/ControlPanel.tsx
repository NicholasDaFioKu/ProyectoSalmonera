'use client';

import Link from 'next/link';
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
import { useEstados } from '@/components/dashboard/Dashboard';
import { useApp } from '@/components/layout/Shell';
import { Icono } from '@/components/ui/iconos';
import { btnCls, inputCls, PillSemaforo, Seccion, Segmentos } from '@/components/ui/primitives';

const VELOCIDADES = [0.5, 1, 2, 5, 10];

/** Página de simulación: reloj, fallas inyectables y mediciones manuales, con el estado resultante a la vista. */
export function ControlPanel() {
  const { snap, api } = useApp();
  return (
    <div className="space-y-4">
      <Simulacion snap={snap} api={api} />
      <div className="grid items-start gap-4 lg:grid-cols-2">
        <Escenarios snap={snap} api={api} />
        <MedicionManual snap={snap} api={api} />
      </div>
      <EstadoResultante snap={snap} />
    </div>
  );
}

function EstadoResultante({ snap }: { snap: Snapshot }) {
  const estados = useEstados(snap);
  return (
    <Seccion
      titulo="Estado de los módulos"
      extra={
        <Link
          href="/"
          className="inline-flex items-center gap-0.5 text-xs font-medium text-sky-700 hover:underline"
        >
          Ir a Monitoreo <Icono n="flecha" className="h-3.5 w-3.5" />
        </Link>
      }
    >
      <ul className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
        {estados.map((e) => (
          <li key={e.modulo.id}>
            <div className="mb-1 text-sm font-medium text-slate-800">
              {e.modulo.id} · {e.modulo.nombre}
            </div>
            <PillSemaforo s={e.semaforo} />
          </li>
        ))}
      </ul>
    </Seccion>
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
            onClick={() => api.sim({ accion: 'pausa' })}
          >
            <Icono n="pausa" /> Pausar
          </button>
        ) : (
          <button
            className={`${btnCls} bg-emerald-700 text-white hover:bg-emerald-800`}
            onClick={() => api.sim({ accion: 'play' })}
          >
            <Icono n="play" /> Reanudar
          </button>
        )}
        <button
          className={`${btnCls} bg-white text-slate-700 ring-1 ring-slate-300 hover:bg-slate-50`}
          onClick={() => api.sim({ accion: 'paso' })}
          disabled={r.corriendo}
          title="Avanzar un tick (con la simulación en pausa)"
        >
          <Icono n="paso" /> Avanzar un paso
        </button>
        <Segmentos
          etiqueta="Velocidad"
          valor={r.velocidad}
          onChange={(v) => api.sim({ accion: 'velocidad', velocidad: v })}
          opciones={VELOCIDADES.map((v) => ({ v, label: `×${v}` }))}
        />
        <div className="ml-auto">
          {confirmar ? (
            <span className="flex items-center gap-1 text-xs">
              ¿Borrar todo?
              <button
                className={`${btnCls} bg-red-600 px-2 py-1 text-xs text-white`}
                onClick={async () => {
                  setConfirmar(false);
                  if (api.sim({ accion: 'reset' }).ok) api.avisar('Demo reiniciada');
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
              <Icono n="reiniciar" /> Reiniciar demo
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
    const r = api.sim({ accion: 'escenario', modulo: m, escenario: e, parametro: p });
    if (r.ok) api.avisar(`${ESCENARIO_LABEL[e]} → ${m}${p ? ` (${defs[p].nombre})` : ''}`);
  };

  return (
    <Seccion titulo="Inyectar escenario">
      <div className="grid grid-cols-2 gap-3">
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
      <div className="mt-4 flex gap-2">
        <button
          className={`${btnCls} flex-1 bg-sky-700 text-white hover:bg-sky-800`}
          onClick={() => aplicar(modulo, esc, conParam ? param : undefined)}
        >
          Inyectar en {modulo}
        </button>
        <button
          className={`${btnCls} bg-emerald-50 text-emerald-800 ring-1 ring-emerald-200 hover:bg-emerald-100`}
          onClick={() => aplicar(modulo, 'recuperacion')}
          title="Vuelve el módulo a la normalidad"
        >
          <Icono n="check" /> Recuperar {modulo}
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
    const r = api.sugerirManual(modulo, param);
    if (r.ok) setValor(String(r.valor));
  };
  const guardar = async () => {
    const v = Number(valor.replace(',', '.'));
    if (!Number.isFinite(v)) return api.avisar('Valor inválido', 'error');
    const r = api.manual({ modulo, parametro: param, valor: v, operador });
    if (r.ok) {
      api.avisar(`Medición registrada: ${modulo} ${def.nombre} ${v}`);
      setValor('');
    }
  };

  return (
    <Seccion titulo="Ingresar medición manual">
      <form
        className="grid grid-cols-2 gap-3"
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
          <Icono n="matraz" /> Simular lectura lab
        </button>
        <button type="submit" className={`${btnCls} bg-sky-700 text-white hover:bg-sky-800`}>
          Registrar
        </button>
      </form>
      <p className="mt-3 text-xs text-slate-500">
        Tolerancia telemetría vs manual:{' '}
        {def.tolerancia_manual !== undefined ? `${def.tolerancia_manual} ${def.unidad}` : 'sin contraste'}.
        También se generan mediciones automáticas cada {cfg.app.mediciones_manuales.cada_min} min simulados.
      </p>
    </Seccion>
  );
}
