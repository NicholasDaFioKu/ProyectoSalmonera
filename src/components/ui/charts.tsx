'use client';

import {
  CartesianGrid,
  ComposedChart,
  Line,
  LineChart,
  ReferenceArea,
  ResponsiveContainer,
  Scatter,
  Tooltip,
  XAxis,
  YAxis,
  type TooltipContentProps,
} from 'recharts';
import type { DefParametro, Rango } from '@/domain/config';
import type { Punto } from '@/domain/snapshot';
import { hhmm } from '@/domain/time';
import { COLOR } from '@/components/ui/primitives';

/** Mini-gráfico de tarjeta: una serie sin ejes, con el rango óptimo de fondo. */
export function Sparkline({ datos, rango }: { datos: Punto[]; rango: Rango | null }) {
  if (datos.length < 2)
    return <div className="flex h-11 items-center text-[11px] text-slate-500">Reuniendo datos…</div>;
  // El dominio siempre incluye los límites del óptimo: así se ve si la serie está dentro o fuera.
  const vals = datos.map((d) => d.v);
  if (rango?.optimo_min != null) vals.push(rango.optimo_min);
  if (rango?.optimo_max != null) vals.push(rango.optimo_max);
  const lo = Math.min(...vals);
  const hi = Math.max(...vals);
  const pad = Math.max((hi - lo) * 0.15, 0.1);
  return (
    <ResponsiveContainer width="100%" height={44}>
      <LineChart data={datos} margin={{ top: 2, right: 2, bottom: 2, left: 2 }}>
        <YAxis hide domain={[lo - pad, hi + pad]} />
        <XAxis hide dataKey="t" type="number" domain={['dataMin', 'dataMax']} />
        {rango && (
          <ReferenceArea
            y1={rango.optimo_min ?? lo - pad}
            y2={rango.optimo_max ?? hi + pad}
            fill={COLOR.verde}
            fillOpacity={0.1}
            stroke="none"
          />
        )}
        <Line dataKey="v" stroke={COLOR.serie1} strokeWidth={2} dot={false} isAnimationActive={false} />
      </LineChart>
    </ResponsiveContainer>
  );
}

interface Banda {
  y1: number;
  y2: number;
  color: string;
  opacidad: number;
}

/** Bandas de óptimo (verde) / advertencia (ámbar) / crítico (rojo) recortadas al dominio visible. */
export function bandas(r: Rango, lo: number, hi: number): Banda[] {
  const out: Banda[] = [];
  const add = (a: number | null, b: number | null, color: string, opacidad: number) => {
    const y1 = Math.max(lo, a ?? lo);
    const y2 = Math.min(hi, b ?? hi);
    if (y2 > y1) out.push({ y1, y2, color, opacidad });
  };
  if (r.critico_min !== null) add(lo, r.critico_min, COLOR.rojo, 0.14);
  if (r.alerta_min !== null) add(r.critico_min ?? lo, r.alerta_min, COLOR.amarillo, 0.16);
  add(r.optimo_min, r.optimo_max, COLOR.verde, 0.1);
  if (r.alerta_max !== null) add(r.alerta_max, r.critico_max ?? hi, COLOR.amarillo, 0.16);
  if (r.critico_max !== null) add(r.critico_max, hi, COLOR.rojo, 0.14);
  return out;
}

/** Paso "redondo" (1, 2, 2.5 o 5 × 10^n) para unos ~4 ticks. */
function pasoBonito(span: number): number {
  const bruto = span / 4;
  const mag = 10 ** Math.floor(Math.log10(bruto));
  const f = bruto / mag;
  return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10) * mag;
}

/** Dominio Y: datos + rango óptimo, con margen proporcional a la escala y ticks redondos. */
function escalaY(tele: Punto[], manual: Punto[], r: Rango | null, decimales: number) {
  const vals = [...tele, ...manual].map((p) => p.v);
  if (r?.optimo_min != null) vals.push(r.optimo_min);
  if (r?.optimo_max != null) vals.push(r.optimo_max);
  if (!vals.length) vals.push(0, 1);
  let lo = Math.min(...vals);
  let hi = Math.max(...vals);
  const pad = Math.max((hi - lo) * 0.12, Math.abs(hi) * 0.02, 10 ** -decimales);
  lo = Math.max(0, lo - pad);
  hi += pad;
  const paso = pasoBonito(hi - lo);
  lo = Math.floor(lo / paso) * paso;
  hi = Math.ceil(hi / paso) * paso;
  const ticks: number[] = [];
  for (let v = lo; v <= hi + paso / 2; v += paso) ticks.push(Number(v.toPrecision(10)));
  let decTicks = 0;
  while (decTicks < 6 && Math.abs(Math.round(paso * 10 ** decTicks) - paso * 10 ** decTicks) > 1e-6)
    decTicks++;
  return { lo, hi, ticks, decTicks };
}

function TooltipSerie({ active, payload, def }: TooltipContentProps<number, string> & { def: DefParametro }) {
  if (!active || !payload?.length) return null;
  const p = payload[0].payload as Punto;
  const esManual = payload[0].name === 'Manual';
  return (
    <div className="rounded-md bg-white px-2 py-1 text-xs shadow ring-1 ring-black/10">
      <div className="text-slate-500">
        {hhmm(p.t)} · {esManual ? 'Manual' : 'Telemetría'}
      </div>
      <div className="font-semibold text-slate-900 tabular-nums">
        {p.v.toFixed(def.decimales)} {def.unidad}
      </div>
    </div>
  );
}

/** Gráfico de un parámetro: telemetría (línea), mediciones manuales (puntos) y bandas de rango. */
export function GraficoParametro({
  def,
  tele,
  manual,
  rango,
  desde,
  hasta,
  alto = 150,
}: {
  def: DefParametro;
  tele: Punto[];
  manual: Punto[];
  rango: Rango | null;
  desde: number;
  hasta: number;
  alto?: number;
}) {
  const { lo, hi, ticks, decTicks } = escalaY(tele, manual, rango, def.decimales);
  const manualVis = manual.filter((p) => p.t >= desde);
  const fmt = (v: number) => v.toFixed(decTicks);
  return (
    <ResponsiveContainer width="100%" height={alto}>
      <ComposedChart margin={{ top: 6, right: 10, bottom: 0, left: 0 }}>
        <CartesianGrid vertical={false} stroke={COLOR.grid} />
        {rango &&
          bandas(rango, lo, hi).map((b, i) => (
            <ReferenceArea
              key={i}
              y1={b.y1}
              y2={b.y2}
              fill={b.color}
              fillOpacity={b.opacidad}
              stroke="none"
              ifOverflow="hidden"
            />
          ))}
        <XAxis
          dataKey="t"
          type="number"
          domain={[desde, hasta]}
          allowDataOverflow
          tickFormatter={hhmm}
          tick={{ fontSize: 10, fill: COLOR.tinta2 }}
          stroke={COLOR.eje}
          tickCount={4}
        />
        <YAxis
          domain={[lo, hi]}
          ticks={ticks}
          allowDataOverflow
          width={46}
          tickFormatter={fmt}
          tick={{ fontSize: 10, fill: COLOR.tinta2 }}
          stroke={COLOR.eje}
        />
        <Tooltip
          content={(p) => <TooltipSerie {...(p as TooltipContentProps<number, string>)} def={def} />}
          cursor={{ stroke: COLOR.eje }}
        />
        <Line
          data={tele}
          dataKey="v"
          name="Telemetría"
          stroke={COLOR.serie1}
          strokeWidth={2}
          dot={false}
          isAnimationActive={false}
        />
        <Scatter
          data={manualVis}
          dataKey="v"
          name="Manual"
          fill={COLOR.serie2}
          stroke="#ffffff"
          strokeWidth={2}
          isAnimationActive={false}
        />
      </ComposedChart>
    </ResponsiveContainer>
  );
}

export function LeyendaGrafico() {
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600">
      <span className="inline-flex items-center gap-1.5">
        <span className="h-0.5 w-4 rounded" style={{ background: COLOR.serie1 }} /> Telemetría
      </span>
      <span className="inline-flex items-center gap-1.5">
        <span className="h-2.5 w-2.5 rounded-full ring-2 ring-white" style={{ background: COLOR.serie2 }} />{' '}
        Medición manual
      </span>
      <span className="inline-flex items-center gap-1.5">
        <span className="h-3 w-3 rounded-sm" style={{ background: COLOR.verde, opacity: 0.25 }} /> Óptimo
      </span>
      <span className="inline-flex items-center gap-1.5">
        <span className="h-3 w-3 rounded-sm" style={{ background: COLOR.amarillo, opacity: 0.35 }} />{' '}
        Advertencia
      </span>
      <span className="inline-flex items-center gap-1.5">
        <span className="h-3 w-3 rounded-sm" style={{ background: COLOR.rojo, opacity: 0.3 }} /> Crítico
      </span>
    </div>
  );
}
