'use client';

import type { Nivel, Semaforo, Severidad, EstadoAlerta } from '@/domain/types';

/** Paleta de estado (fija) + colores de serie. Ver skill dataviz / palette de referencia. */
export const COLOR = {
  verde: '#0aac23',
  amarillo: '#fbb315',
  rojo: '#dc3c3d',
  gris: '#9c9c9c',
  serie1: '#257de0', // telemetría
  serie2: '#f47230', // mediciones manuales
  grid: '#e7e7e7',
  eje: '#c2c2c2',
  tinta2: '#666666',
};

const SEMAFORO: Record<Semaforo, { label: string; icono: string; clase: string }> = {
  verde: { label: 'Normal', icono: '✓', clase: 'bg-emerald-50 text-emerald-800 ring-emerald-200' },
  amarillo: { label: 'Advertencia', icono: '!', clase: 'bg-amber-50 text-amber-900 ring-amber-200' },
  rojo: { label: 'Crítico', icono: '‼', clase: 'bg-red-50 text-red-800 ring-red-200' },
  gris: { label: 'Sin datos', icono: '–', clase: 'bg-slate-100 text-slate-600 ring-slate-200' },
};

/** Semáforo con icono + texto (nunca solo color). */
export function PillSemaforo({ s, compacto = false }: { s: Semaforo; compacto?: boolean }) {
  const d = SEMAFORO[s];
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-xs font-medium ring-1 ${d.clase}`}
      title={d.label}
    >
      <span
        className="inline-flex h-3.5 w-3.5 items-center justify-center rounded-full text-[9px] font-bold text-white"
        style={{ background: COLOR[s], color: s === 'amarillo' ? '#0b0b0b' : '#fff' }}
        aria-hidden
      >
        {d.icono}
      </span>
      {!compacto && d.label}
      {compacto && <span className="sr-only">{d.label}</span>}
    </span>
  );
}

export function PuntoNivel({ n }: { n: Nivel | null }) {
  if (n === 'advertencia')
    return (
      <span className="text-[10px] font-bold text-amber-700" title="Advertencia">
        ▲
      </span>
    );
  if (n === 'critica')
    return (
      <span className="text-[10px] font-bold text-red-700" title="Crítico">
        ■
      </span>
    );
  if (n === null)
    return (
      <span className="text-[10px] text-slate-400" title="Sin datos">
        –
      </span>
    );
  return null;
}

export const NIVEL_LABEL: Record<Nivel, string> = {
  optimo: 'Óptimo',
  aceptable: 'Aceptable',
  advertencia: 'Advertencia',
  critica: 'Crítico',
};

const SEV: Record<Severidad, { label: string; icono: string; color: string; clase: string }> = {
  critica: { label: 'Crítica', icono: '‼', color: COLOR.rojo, clase: 'text-red-800' },
  advertencia: { label: 'Advertencia', icono: '!', color: COLOR.amarillo, clase: 'text-amber-800' },
  sensor: { label: 'Sensor', icono: '?', color: '#475569', clase: 'text-slate-700' },
};

export function BadgeSeveridad({ s }: { s: Severidad }) {
  const d = SEV[s];
  return (
    <span className={`inline-flex items-center gap-1.5 whitespace-nowrap text-xs font-medium ${d.clase}`}>
      <span
        className="inline-flex h-3.5 w-3.5 items-center justify-center rounded-full text-[9px] font-bold"
        style={{ background: d.color, color: s === 'advertencia' ? '#0b0b0b' : '#fff' }}
        aria-hidden
      >
        {d.icono}
      </span>
      {d.label}
    </span>
  );
}

const EST: Record<EstadoAlerta, string> = {
  abierta: 'bg-red-50 text-red-800 ring-red-200',
  escalada: 'bg-fuchsia-50 text-fuchsia-800 ring-fuchsia-200',
  ack: 'bg-sky-50 text-sky-800 ring-sky-200',
  cerrada: 'bg-slate-100 text-slate-600 ring-slate-200',
};

export function BadgeEstado({ e }: { e: EstadoAlerta }) {
  const label = { abierta: 'Abierta', escalada: 'Escalada', ack: 'ACK', cerrada: 'Cerrada' }[e];
  return <span className={`rounded px-1.5 py-0.5 text-[11px] font-medium ring-1 ${EST[e]}`}>{label}</span>;
}

export function Seccion({
  titulo,
  children,
  extra,
}: {
  titulo: string;
  children: React.ReactNode;
  extra?: React.ReactNode;
}) {
  return (
    <section className="rounded-xl bg-white p-5 ring-1 ring-slate-200">
      <div className="mb-4 flex items-center justify-between gap-2">
        <h2 className="text-sm font-semibold text-slate-800">{titulo}</h2>
        {extra}
      </div>
      {children}
    </section>
  );
}

/** Selector segmentado: una opción activa entre pocas. */
export function Segmentos<T extends string | number>({
  etiqueta,
  valor,
  opciones,
  onChange,
}: {
  etiqueta: string;
  valor: T;
  opciones: { v: T; label: string }[];
  onChange: (v: T) => void;
}) {
  return (
    <div className="inline-flex rounded-lg bg-slate-200/70 p-0.5 text-xs" role="group" aria-label={etiqueta}>
      {opciones.map((o) => (
        <button
          key={o.v}
          type="button"
          aria-pressed={valor === o.v}
          onClick={() => onChange(o.v)}
          className={`rounded-md px-3 py-1.5 font-medium ${
            valor === o.v ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export const inputCls =
  'w-full rounded-md border border-slate-300 bg-white px-2 py-1.5 text-sm text-slate-900 focus:border-sky-500 focus:outline-none focus:ring-1 focus:ring-sky-500';
export const btnCls =
  'inline-flex items-center justify-center gap-1 rounded-md px-3 py-1.5 text-sm font-medium transition disabled:cursor-not-allowed disabled:opacity-50';
