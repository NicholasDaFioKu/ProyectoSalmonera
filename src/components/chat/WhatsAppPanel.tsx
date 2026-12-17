'use client';

import { Fragment, useEffect, useMemo, useRef, useState } from 'react';
import type { Snapshot } from '@/domain/snapshot';
import { GRUPOS, type GrupoId, type Mensaje } from '@/domain/types';
import { hhmm } from '@/domain/time';
import type { ApiClaudio } from '@/hooks/useClaudio';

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

/** Chat con estética WhatsApp: un chat por grupo destinatario. */
export function WhatsAppPanel({ snap, api }: { snap: Snapshot; api: ApiClaudio }) {
  const [grupo, setGrupo] = useState<GrupoId>('operacion');
  const [texto, setTexto] = useState('');
  const [enviando, setEnviando] = useState(false);
  // Al cargar la página, lo anterior cuenta como leído.
  const [vistos, setVistos] = useState<Record<string, number>>(() =>
    Object.fromEntries(GRUPOS.map((x) => [x, snap.mensajes.filter((m) => m.grupo === x).at(-1)?.id ?? 0])),
  );
  const fin = useRef<HTMLDivElement>(null);
  const g = snap.cfg.grupos[grupo];

  const porGrupo = useMemo(() => {
    const r = Object.fromEntries(GRUPOS.map((x) => [x, [] as Mensaje[]])) as Record<GrupoId, Mensaje[]>;
    for (const m of snap.mensajes) r[m.grupo]?.push(m);
    return r;
  }, [snap.mensajes]);

  const mensajes = porGrupo[grupo];
  const ultimoId = mensajes.at(-1)?.id ?? 0;

  useEffect(() => {
    fin.current?.scrollIntoView({ block: 'end' });
  }, [grupo, ultimoId]);

  /** Al cambiar de chat, el que se deja y el que se abre quedan leídos hasta el último mensaje. */
  const abrir = (x: GrupoId) => {
    const ultimo = (k: GrupoId) => porGrupo[k].at(-1)?.id ?? 0;
    setVistos((v) => ({ ...v, [grupo]: ultimo(grupo), [x]: ultimo(x) }));
    setGrupo(x);
  };

  const enviar = async (t: string) => {
    const limpio = t.trim();
    if (!limpio || enviando) return;
    setEnviando(true);
    const r = await api.post('/api/chat', { grupo, texto: limpio });
    setEnviando(false);
    if (r.ok) setTexto('');
  };

  return (
    <div className="flex h-full min-h-[520px] flex-col overflow-hidden rounded-xl shadow-sm ring-1 ring-black/10">
      {/* Selector de chats */}
      <div className="flex gap-1 overflow-x-auto bg-[#008069] px-2 pt-2">
        {GRUPOS.map((x) => {
          const noLeidos = porGrupo[x].filter((m) => m.id > (vistos[x] ?? 0) && m.autor === 'claudio').length;
          const activo = x === grupo;
          return (
            <button
              key={x}
              onClick={() => abrir(x)}
              className={`relative whitespace-nowrap rounded-t-md px-3 py-1.5 text-xs font-medium ${
                activo ? 'bg-[#f0f2f5] text-[#008069]' : 'text-white/85 hover:bg-white/10'
              }`}
            >
              {snap.cfg.grupos[x].nombre}
              {noLeidos > 0 && !activo && (
                <span className="ml-1.5 rounded-full bg-[#25d366] px-1.5 py-px text-[10px] font-bold text-white">
                  {noLeidos}
                </span>
              )}
            </button>
          );
        })}
      </div>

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
                className={`max-w-[88%] rounded-lg px-2.5 pb-1 pt-1.5 text-[13px] leading-snug text-slate-900 shadow-sm ${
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
        <div ref={fin} />
      </div>

      {/* Comandos rápidos + input */}
      <div className="bg-[#f0f2f5] px-2 pb-2 pt-1.5">
        <div className="mb-1.5 flex flex-wrap gap-1">
          {RAPIDOS.map((c) => (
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
            void enviar(texto);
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
            disabled={!texto.trim() || enviando}
            className="flex h-9 w-9 items-center justify-center rounded-full bg-[#008069] text-white disabled:opacity-40"
            aria-label="Enviar"
          >
            ➤
          </button>
        </form>
      </div>
    </div>
  );
}
