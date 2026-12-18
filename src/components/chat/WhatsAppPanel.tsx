'use client';

import { Fragment, useEffect, useMemo, useRef, useState } from 'react';
import { GRUPOS, type GrupoId, type Mensaje } from '@/domain/types';
import { hhmm } from '@/domain/time';
import { sinAck } from '@/components/alertas/Alertas';
import { useApp } from '@/components/layout/Shell';
import { Icono } from '@/components/ui/iconos';

const AVATAR: Record<GrupoId, { ini: string; color: string }> = {
  operacion: { ini: 'OP', color: '#257de0' },
  calidad_agua: { ini: 'CA', color: '#00a888' },
  mantencion: { ini: 'MA', color: '#6a4ce2' },
  jefatura: { ini: 'JF', color: '#e76624' },
};

const RAPIDOS = ['estado', 'alertas', 'M4', 'ayuda'];

/** Texto con *negrita* estilo WhatsApp. */
function Texto({ t }: { t: string }) {
  const partes = t.split(/(\*[^*\n]+\*)/g);
  return (
    <>
      {partes.map((p, i) =>
        p.startsWith('*') && p.endsWith('*') && p.length > 2 ? (
          <strong key={i}>{p.slice(1, -1)}</strong>
        ) : (
          <Fragment key={i}>{p}</Fragment>
        ),
      )}
    </>
  );
}

/** Página de WhatsApp simulado: lista de chats (uno por grupo destinatario) y conversación. */
export function WhatsAppPanel() {
  const { snap, api } = useApp();
  const { leidos, marcarLeido } = api;
  const [grupo, setGrupo] = useState<GrupoId>('operacion');
  const [texto, setTexto] = useState('');
  const lista = useRef<HTMLDivElement>(null);
  const g = snap.cfg.grupos[grupo];

  const porGrupo = useMemo(() => {
    const r = Object.fromEntries(GRUPOS.map((x) => [x, [] as Mensaje[]])) as Record<GrupoId, Mensaje[]>;
    for (const m of snap.mensajes) r[m.grupo]?.push(m);
    return r;
  }, [snap.mensajes]);

  const mensajes = porGrupo[grupo];
  const ultimoId = mensajes.at(-1)?.id ?? 0;

  // El chat abierto queda leído y desplazado hasta el último mensaje.
  useEffect(() => {
    marcarLeido(grupo, ultimoId);
    lista.current?.scrollTo({ top: lista.current.scrollHeight });
  }, [grupo, ultimoId, marcarLeido]);

  const enviar = (t: string) => {
    const limpio = t.trim();
    if (limpio && api.chat(grupo, limpio).ok) setTexto('');
  };

  // Atajos: primero, confirmar las últimas alertas pendientes de este grupo.
  const acks = snap.alertas
    .filter((a) => a.destinatario === grupo && sinAck(a))
    .slice(-2)
    .map((a) => `ACK ${a.id}`);

  return (
    <div className="flex h-full min-h-[440px] flex-col overflow-hidden rounded-xl bg-white ring-1 ring-slate-200 md:flex-row">
      {/* Lista de chats: columna en escritorio, fila desplazable en móvil */}
      <nav
        className="relative flex shrink-0 overflow-x-auto border-slate-200 max-md:border-b md:w-72 md:flex-col md:overflow-y-auto md:border-r"
        aria-label="Chats"
      >
        <div className="hidden bg-[#008069] px-4 py-4 text-sm font-semibold text-white md:block">
          Chats por grupo
        </div>
        {GRUPOS.map((x) => {
          const ultimo = porGrupo[x].at(-1);
          const activo = x === grupo;
          const noLeidos = activo
            ? 0
            : porGrupo[x].filter((m) => m.id > leidos[x] && m.autor === 'claudio').length;
          return (
            <button
              key={x}
              onClick={() => setGrupo(x)}
              aria-current={activo ? 'true' : undefined}
              className={`flex items-center gap-3 px-3 py-2.5 text-left md:px-4 md:py-3 ${
                activo ? 'bg-[#f0f2f5]' : 'hover:bg-slate-50'
              }`}
            >
              <span
                className="hidden h-10 w-10 shrink-0 items-center justify-center rounded-full text-xs font-bold text-white md:flex"
                style={{ background: AVATAR[x].color }}
                aria-hidden
              >
                {AVATAR[x].ini}
              </span>
              <span className="min-w-0 flex-1">
                <span className="flex items-baseline justify-between gap-2">
                  <span className="truncate text-sm font-medium text-slate-900">
                    {snap.cfg.grupos[x].nombre}
                  </span>
                  {ultimo && (
                    <span className="hidden text-[11px] text-slate-500 md:inline">
                      {hhmm(ultimo.timestamp)}
                    </span>
                  )}
                </span>
                <span className="hidden truncate text-xs text-slate-500 md:block">
                  {ultimo ? ultimo.texto.replace(/\*/g, '') : 'Sin mensajes'}
                </span>
              </span>
              {noLeidos > 0 && (
                <span className="rounded-full bg-[#008069] px-1.5 text-[11px] font-semibold leading-[18px] text-white">
                  {noLeidos}
                  <span className="sr-only"> sin leer</span>
                </span>
              )}
            </button>
          );
        })}
      </nav>

      <div className="flex min-h-0 min-w-0 flex-1 flex-col">
        {/* Cabecera del chat */}
        <div className="flex items-center gap-3 bg-[#f0f2f5] px-3 py-2">
          <div
            className="flex h-9 w-9 items-center justify-center rounded-full text-xs font-bold text-white"
            style={{ background: AVATAR[grupo].color }}
            aria-hidden
          >
            {AVATAR[grupo].ini}
          </div>
          <div className="min-w-0">
            <div className="truncate text-sm font-medium text-slate-900">Claudio · {g.nombre}</div>
            <div className="truncate text-[11px] text-slate-500">
              {g.contacto} · {g.telefono} · <span className="italic">simulado</span>
            </div>
          </div>
        </div>

        {/* Mensajes */}
        <div
          ref={lista}
          className="flex-1 space-y-1.5 overflow-y-auto bg-[#efeae2] px-3 py-3"
          style={{
            backgroundImage: 'radial-gradient(rgba(0,0,0,0.035) 1px, transparent 1px)',
            backgroundSize: '14px 14px',
          }}
        >
          {mensajes.length === 0 && (
            <div className="mx-auto mt-6 max-w-[85%] rounded-lg bg-[#ffeecd] px-3 py-2 text-center text-xs text-slate-700 shadow-sm">
              Aún no hay mensajes en este chat. Las alertas para <b>{g.nombre}</b> aparecerán aquí. Prueba
              escribir <b>estado</b>.
            </div>
          )}
          {mensajes.map((m) => {
            const propio = m.autor === 'usuario';
            return (
              <div key={m.id} className={`flex ${propio ? 'justify-end' : 'justify-start'}`}>
                <div
                  className={`max-w-[88%] lg:max-w-[70%] rounded-lg px-2.5 pb-1 pt-1.5 text-[13px] leading-snug text-slate-900 shadow-sm ${
                    propio ? 'rounded-tr-none bg-[#d9fdd3]' : 'rounded-tl-none bg-white'
                  }`}
                >
                  {!propio && <div className="text-[11px] font-semibold text-[#008069]">Claudio</div>}
                  {propio && <div className="text-[11px] font-semibold text-[#6a4ce2]">{m.nombre}</div>}
                  <div className="whitespace-pre-wrap break-words">
                    <Texto t={m.texto} />
                  </div>
                  <div className="mt-0.5 text-right text-[10px] text-slate-500">
                    {hhmm(m.timestamp)} {propio && <span className="text-[#53bdeb]">✓✓</span>}
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {/* Comandos rápidos + input */}
        <div className="bg-[#f0f2f5] px-2 pb-2 pt-1.5">
          <div className="mb-1.5 flex flex-wrap gap-1">
            {[...acks, ...RAPIDOS].map((c) => (
              <button
                key={c}
                onClick={() => enviar(c)}
                className="rounded-full bg-white px-2.5 py-0.5 text-xs text-[#008069] shadow-sm ring-1 ring-black/5 hover:bg-emerald-50"
              >
                {c}
              </button>
            ))}
          </div>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              enviar(texto);
            }}
            className="flex items-center gap-2"
          >
            <input
              value={texto}
              onChange={(e) => setTexto(e.target.value)}
              placeholder="Escribe un comando: estado, M3, ACK A-0001…"
              className="flex-1 rounded-full bg-white px-4 py-2 text-sm text-slate-900 shadow-sm ring-1 ring-black/5 focus:outline-none focus:ring-[#008069]"
              maxLength={500}
              aria-label="Mensaje"
            />
            <button
              type="submit"
              disabled={!texto.trim()}
              className="flex h-9 w-9 items-center justify-center rounded-full bg-[#008069] text-white disabled:opacity-40"
              aria-label="Enviar"
            >
              <Icono n="enviar" />
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
