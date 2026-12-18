'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { createContext, useContext } from 'react';
import type { Snapshot } from '@/domain/snapshot';
import { hhmm } from '@/domain/time';
import { useClaudio, type ApiClaudio } from '@/hooks/useClaudio';
import { Icono, type NombreIcono } from '@/components/ui/iconos';

const SECCIONES: { href: string; label: string; icono: NombreIcono; bajada: string }[] = [
  { href: '/', label: 'Monitoreo', icono: 'monitoreo', bajada: 'Estado del agua en los módulos de cultivo' },
  {
    href: '/alertas',
    label: 'Alertas',
    icono: 'alertas',
    bajada: 'Registro, severidad y confirmación (ACK)',
  },
  {
    href: '/whatsapp',
    label: 'WhatsApp',
    icono: 'whatsapp',
    bajada: 'Chats simulados por grupo responsable',
  },
  {
    href: '/simulacion',
    label: 'Simulación',
    icono: 'simulacion',
    bajada: 'Reloj, escenarios de falla y mediciones manuales',
  },
];

const Contexto = createContext<{ snap: Snapshot; api: ApiClaudio } | null>(null);

/** Estado en vivo para las páginas. El Shell solo las monta cuando el snapshot inicial está listo. */
export function useApp() {
  const c = useContext(Contexto);
  if (!c) throw new Error('useApp debe usarse dentro de Shell');
  return c;
}

/**
 * Marco común de todas las páginas. Vive en el layout raíz, por lo que el estado y la simulación se
 * conservan al navegar entre secciones.
 */
export function Shell({ children }: { children: React.ReactNode }) {
  const api = useClaudio();
  const { snap, avisos, leidos } = api;
  const ruta = usePathname();
  const seccion = SECCIONES.find((s) => s.href === ruta);

  const activas = snap?.alertas.filter((a) => a.estado !== 'cerrada').length ?? 0;
  const noLeidos =
    snap?.mensajes.filter((m) => m.autor === 'claudio' && m.id > (leidos[m.grupo] ?? 0)).length ?? 0;
  const contador: Record<string, { n: number; clase: string; texto: string }> = {
    '/alertas': { n: activas, clase: 'bg-red-600', texto: 'alertas activas' },
    '/whatsapp': { n: noLeidos, clase: 'bg-emerald-700', texto: 'mensajes sin leer' },
  };

  const enlaces = (movil: boolean) =>
    SECCIONES.map((s) => {
      const activo = s.href === ruta;
      const c = contador[s.href];
      return (
        <Link
          key={s.href}
          href={s.href}
          aria-current={activo ? 'page' : undefined}
          className={
            movil
              ? `relative flex flex-1 flex-col items-center gap-0.5 py-2 text-[11px] font-medium ${activo ? 'text-sky-700' : 'text-slate-600'}`
              : `flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition ${
                  activo ? 'bg-white/10 text-white' : 'text-slate-300 hover:bg-white/5 hover:text-white'
                }`
          }
        >
          <Icono n={s.icono} className="h-5 w-5" />
          {s.label}
          {c && c.n > 0 && (
            <span
              className={`rounded-full px-1.5 text-[11px] font-semibold leading-[18px] tabular-nums text-white ${c.clase} ${
                movil ? 'absolute left-1/2 top-0.5 ml-1.5' : 'ml-auto'
              }`}
            >
              {c.n > 99 ? '99+' : c.n}
              <span className="sr-only"> {c.texto}</span>
            </span>
          )}
        </Link>
      );
    });

  return (
    <div className="flex h-dvh">
      <aside className="hidden w-56 shrink-0 flex-col bg-slate-900 p-3 lg:flex">
        <div className="mb-6 flex items-center gap-3 px-2 pt-2">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-sky-600 text-white">
            <Icono n="gota" className="h-5 w-5" />
          </div>
          <div>
            <div className="text-base font-semibold leading-tight text-white">Vigía RAS</div>
            <div className="text-[11px] text-slate-400">Calidad de agua</div>
          </div>
        </div>
        <nav className="space-y-1" aria-label="Secciones">
          {enlaces(false)}
        </nav>
        <div
          className="mt-auto px-2 pb-1 text-[11px] leading-relaxed text-slate-400"
          title="Cada visitante tiene su propia simulación; al recargar la página parte de cero"
        >
          <div className="flex items-center gap-1.5 text-slate-300">
            <span className="h-2 w-2 rounded-full bg-emerald-500" aria-hidden /> En vivo · local
          </div>
          La simulación corre en este navegador.
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex items-center gap-3 border-b border-slate-200 bg-white px-4 py-3 lg:px-6">
          <div className="min-w-0">
            <h1 className="truncate text-lg font-semibold leading-tight text-slate-900">
              {seccion?.label ?? 'Vigía RAS'}
            </h1>
            <p className="hidden truncate text-xs text-slate-500 sm:block">{seccion?.bajada}</p>
          </div>
          {snap && <Reloj snap={snap} api={api} />}
        </header>

        <main key={ruta} className="min-h-0 flex-1 overflow-y-auto p-4 lg:p-6">
          {snap ? (
            <Contexto.Provider value={{ snap, api }}>{children}</Contexto.Provider>
          ) : (
            <div className="flex h-full items-center justify-center text-sm text-slate-500">
              Iniciando Vigía RAS…
            </div>
          )}
        </main>

        <footer className="border-t border-slate-200 bg-white px-4 py-1.5 text-center text-[11px] text-slate-600 lg:px-6 lg:text-left">
          <b className="font-semibold text-slate-800">Prototipo con datos simulados.</b> Rangos referenciales
          – validar con equipo técnico.
        </footer>
        <nav className="flex border-t border-slate-200 bg-white lg:hidden" aria-label="Secciones">
          {enlaces(true)}
        </nav>
      </div>

      <div className="pointer-events-none fixed bottom-24 left-1/2 z-50 flex -translate-x-1/2 flex-col items-center gap-2 lg:bottom-10">
        {avisos.map((a) => (
          <div
            key={a.id}
            className={`rounded-lg px-3 py-2 text-sm text-white shadow-lg ${a.tipo === 'error' ? 'bg-red-700' : 'bg-slate-900'}`}
            role="status"
          >
            {a.texto}
          </div>
        ))}
      </div>
    </div>
  );
}

/** Hora simulada y play/pausa, a mano desde cualquier página. */
function Reloj({ snap, api }: { snap: Snapshot; api: ApiClaudio }) {
  const r = snap.sim.reloj;
  const accion = r.corriendo ? 'Pausar simulación' : 'Reanudar simulación';
  return (
    <div className="ml-auto flex shrink-0 items-center gap-3">
      <div className="text-right">
        <div className="text-lg font-semibold leading-tight tabular-nums text-slate-900">{hhmm(r.now)}</div>
        <div className="text-[11px] leading-tight text-slate-500">
          {r.corriendo ? `Hora simulada · ×${r.velocidad}` : 'Simulación en pausa'}
        </div>
      </div>
      <button
        onClick={() => api.sim({ accion: r.corriendo ? 'pausa' : 'play' })}
        className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-700 ring-1 ring-slate-300 hover:bg-slate-50"
        aria-label={accion}
        title={accion}
      >
        <Icono n={r.corriendo ? 'pausa' : 'play'} />
      </button>
    </div>
  );
}
