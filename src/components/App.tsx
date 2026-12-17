'use client';

import { useState } from 'react';
import { hhmm } from '@/domain/time';
import { ControlPanel } from '@/components/control/ControlPanel';
import { Dashboard } from '@/components/dashboard/Dashboard';
import { useClaudio } from '@/hooks/useClaudio';
import { WhatsAppPanel } from '@/components/chat/WhatsAppPanel';

type Tab = 'dashboard' | 'whatsapp' | 'control';
const TABS: { id: Tab; label: string }[] = [
  { id: 'dashboard', label: 'Dashboard' },
  { id: 'whatsapp', label: 'WhatsApp' },
  { id: 'control', label: 'Control' },
];

export function App() {
  const api = useClaudio();
  const { snap, conectado, avisos } = api;
  const [tab, setTab] = useState<Tab>('dashboard');

  if (!snap) {
    return (
      <div className="flex h-screen items-center justify-center text-sm text-slate-500">
        Conectando con Claudio…
      </div>
    );
  }
  const r = snap.sim.reloj;
  const activas = snap.alertas.filter((a) => a.estado !== 'cerrada').length;
  const col = (t: Tab) => `${tab === t ? 'block' : 'hidden'} lg:block min-w-0`;

  return (
    <div className="flex min-h-screen flex-col">
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 px-4 py-2">
          <div className="flex items-center gap-2">
            <div
              className="flex h-8 w-8 items-center justify-center rounded-lg bg-sky-700 text-lg text-white"
              aria-hidden
            >
              🐟
            </div>
            <div>
              <h1 className="text-base font-semibold leading-tight text-slate-900">Claudio</h1>
              <p className="text-[11px] leading-tight text-slate-500">
                Alertas de calidad de agua · RAS Salmo salar
              </p>
            </div>
          </div>
          <span className="rounded bg-violet-100 px-2 py-0.5 text-[11px] font-semibold text-violet-800">
            PROTOTIPO · datos simulados
          </span>
          <span className="rounded bg-amber-50 px-2 py-0.5 text-[11px] text-amber-800 ring-1 ring-amber-200">
            Rangos referenciales – validar con equipo técnico
          </span>
          <div className="ml-auto flex items-center gap-3 text-sm">
            {activas > 0 && (
              <span className="rounded-full bg-slate-900 px-2 py-0.5 text-xs font-medium text-white">
                {activas} alerta{activas > 1 ? 's' : ''} activa{activas > 1 ? 's' : ''}
              </span>
            )}
            <span className="text-xs text-slate-500">{r.corriendo ? `▶ ×${r.velocidad}` : '⏸ pausado'}</span>
            <span className="font-mono text-lg font-semibold text-slate-900" title="Hora simulada">
              {hhmm(r.now)}
            </span>
            <span
              className={`inline-flex items-center gap-1 text-xs ${conectado ? 'text-emerald-700' : 'text-red-700'}`}
              title="Conexión en tiempo real (SSE)"
            >
              <span className={`h-2 w-2 rounded-full ${conectado ? 'bg-emerald-500' : 'bg-red-500'}`} />
              {conectado ? 'en vivo' : 'sin conexión'}
            </span>
          </div>
        </div>
        <nav className="flex border-t border-slate-100 lg:hidden" aria-label="Secciones">
          {TABS.map((t) => (
            <button
              key={t.id}
              onClick={() => setTab(t.id)}
              className={`flex-1 py-2 text-sm font-medium ${
                tab === t.id ? 'border-b-2 border-sky-600 text-sky-700' : 'text-slate-500'
              }`}
            >
              {t.label}
            </button>
          ))}
        </nav>
      </header>

      <main className="grid flex-1 grid-cols-1 gap-4 p-4 lg:grid-cols-[minmax(0,1.55fr)_minmax(330px,1fr)_minmax(340px,1fr)]">
        <div className={col('dashboard')}>
          <Dashboard snap={snap} />
        </div>
        <div className={col('whatsapp')}>
          <div className="lg:sticky lg:top-20 lg:h-[calc(100vh-6.5rem)]">
            <WhatsAppPanel snap={snap} api={api} />
          </div>
        </div>
        <div className={col('control')}>
          <ControlPanel snap={snap} api={api} />
        </div>
      </main>

      <div className="pointer-events-none fixed bottom-4 left-1/2 z-50 flex -translate-x-1/2 flex-col items-center gap-2">
        {avisos.map((a) => (
          <div
            key={a.id}
            className={`rounded-lg px-3 py-2 text-sm shadow-lg ${a.tipo === 'error' ? 'bg-red-700 text-white' : 'bg-slate-900 text-white'}`}
            role="status"
          >
            {a.texto}
          </div>
        ))}
      </div>
    </div>
  );
}
