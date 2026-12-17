import type { ConfigClaudio, DefParametro } from '@/domain/config';
import type { Alerta, GrupoId, Lectura, Modulo, ParametroId, Severidad, TipoAlerta } from '@/domain/types';
import { MIN } from '@/domain/time';
import type { Historial } from '@/core/historial';
import type { Repositorio } from '@/db/repo';
import { resolverRango } from '@/rules/config';
import { evaluarNivel, evaluarTendencia } from '@/rules/evaluate';
import { contrastar, esPlano, sinDatos } from '@/rules/sensores';
import {
  CONTEXTO,
  conUnidad,
  lineaDetalle,
  mensajeAlerta,
  mensajeEscalamiento,
  mensajeNormalizado,
  type CtxMensaje,
} from './format';
import { destinatarioPara, GRUPO_ESCALAMIENTO } from './routing';

export interface Notificacion {
  grupo: GrupoId;
  texto: string;
  alerta_id: string | null;
}

/** Quien entrega los mensajes (en el prototipo: canal WhatsApp simulado). */
export interface Notificador {
  notificar(n: Notificacion): void;
}

export type ResultadoAck = { ok: true; alerta: Alerta } | { ok: false; error: string };

interface Contadores {
  /** Lecturas consecutivas en advertencia o peor. */
  adv: number;
  /** Lecturas consecutivas en crítico. */
  crit: number;
  /** Lecturas consecutivas en óptimo desde la última apertura. */
  opt: number;
}

const ACTIVA = (a: Alerta) => a.estado !== 'cerrada';

/**
 * Motor de alertas: aplica las reglas 1–8 de la especificación sobre cada lectura y en cada tick.
 * No depende de Node ni de la UI: recibe lecturas, persiste vía Repositorio y avisa vía Notificador.
 */
export class AlertEngine {
  private alertas = new Map<string, Alerta>();
  /** clave módulo|parámetro|severidad → id de la alerta activa (deduplicación). */
  private activas = new Map<string, string>();
  /** clave → instante de cierre (cooldown). */
  private cerradas = new Map<string, number>();
  private contadores = new Map<string, Contadores>();
  private seq = 0;

  constructor(
    private cfg: ConfigClaudio,
    private historial: Historial,
    private repo: Repositorio,
    private notificador: Notificador,
    private inicio: number,
    private onCambio: (a: Alerta) => void = () => {},
  ) {}

  // ------------------------------------------------------------------ consultas

  todas(): Alerta[] {
    return [...this.alertas.values()];
  }

  activasLista(): Alerta[] {
    return this.todas().filter(ACTIVA);
  }

  get(id: string): Alerta | undefined {
    return this.alertas.get(id.toUpperCase());
  }

  /** Carga alertas persistidas (reinicio del servidor). */
  restaurar(alertas: Alerta[]) {
    for (const a of alertas) {
      this.alertas.set(a.id, a);
      this.seq = Math.max(this.seq, Number(a.id.slice(2)) || 0);
      if (ACTIVA(a)) this.activas.set(this.clave(a.modulo_id, a.parametro, a.severidad), a.id);
    }
  }

  // ------------------------------------------------------------------ entrada de lecturas

  procesarTelemetria(l: Lectura) {
    const m = this.modulo(l.modulo_id);
    const def = this.def(l.parametro);
    const rango = resolverRango(def, m);
    const now = l.timestamp;
    const reglas = this.cfg.app.reglas;
    const pk = `${m.id}|${l.parametro}`;

    // Regla 5: datos que vuelven / sensor plano (solo sensores físicos)
    if (!def.calculado) {
      this.cerrarSensorSi(m, def, l, ['sin_datos'], now);
      const valores = this.historial.serie(m.id, l.parametro).map((p) => p.v);
      if (esPlano(valores, reglas.plano_lecturas)) {
        this.abrir({
          m,
          def,
          l,
          severidad: 'sensor',
          tipo: 'plano',
          umbral: null,
          tendencia: null,
          lado: null,
        });
      } else {
        this.cerrarSensorSi(m, def, l, ['plano'], now);
      }
    }
    if (!rango) return;

    const ev = evaluarNivel(l.valor, rango);
    const c = this.contadores.get(pk) ?? { adv: 0, crit: 0, opt: 0 };
    this.contadores.set(pk, c);
    c.adv = ev.nivel === 'advertencia' || ev.nivel === 'critica' ? c.adv + 1 : 0;
    c.crit = ev.nivel === 'critica' ? c.crit + 1 : 0;
    c.opt = ev.nivel === 'optimo' ? c.opt + 1 : 0;

    // Regla 8: cierre tras N lecturas en óptimo
    if (c.opt >= reglas.cierre_lecturas_optimas) this.normalizar(m, def, l);

    const tendencia = def.tendencia
      ? evaluarTendencia(this.historial.serie(m.id, l.parametro), def.tendencia, now)
      : null;

    // Reglas 1 y 2: fuera de rango con persistencia
    const N = reglas.persistencia_lecturas;
    let abierta = false;
    if (c.crit >= N) {
      abierta = this.abrir({
        m,
        def,
        l,
        severidad: 'critica',
        tipo: 'rango',
        umbral: ev.umbral,
        lado: ev.lado,
        tendencia: tendencia?.delta ?? null,
      });
    }
    if (c.adv >= N && !this.activa(m.id, l.parametro, 'critica')) {
      // Si el valor ya es crítico pero aún no persiste, la advertencia usa el umbral de alerta de ese lado.
      const lado = ev.lado ?? null;
      const umbral =
        ev.nivel === 'critica' && rango ? (lado === 'bajo' ? rango.alerta_min : rango.alerta_max) : ev.umbral;
      abierta =
        this.abrir({
          m,
          def,
          l,
          severidad: 'advertencia',
          tipo: 'rango',
          umbral,
          lado,
          tendencia: tendencia?.delta ?? null,
        }) || abierta;
    }

    // Regla 3: tendencia anómala, aunque el valor siga en rango
    if (tendencia?.disparada && !this.hayActivaDeProceso(m.id, l.parametro)) {
      abierta =
        this.abrir({
          m,
          def,
          l,
          severidad: 'advertencia',
          tipo: 'tendencia',
          umbral: null,
          lado: tendencia.delta! < 0 ? 'bajo' : 'alto',
          tendencia: tendencia.delta,
        }) || abierta;
    }
    if (abierta) c.opt = 0;
  }

  /** Regla 4: contraste con la medición manual. */
  procesarManual(l: Lectura) {
    const m = this.modulo(l.modulo_id);
    const def = this.def(l.parametro);
    if (def.tolerancia_manual === undefined || def.calculado) return;
    const r = contrastar(
      { t: l.timestamp, v: l.valor },
      this.historial.serie(m.id, l.parametro),
      def.tolerancia_manual,
      this.cfg.app.reglas.contraste_ventana_min,
    );
    if (!r) return;
    const tele: Lectura = { ...l, valor: r.telemetria, fuente: 'telemetria' };
    if (r.excede) {
      this.abrir({
        m,
        def,
        l: tele,
        severidad: 'sensor',
        tipo: 'contraste',
        umbral: r.tolerancia,
        tendencia: r.delta,
        lado: null,
      });
    } else {
      this.cerrarSensorSi(m, def, tele, ['contraste'], l.timestamp);
    }
  }

  // ------------------------------------------------------------------ tick (vigilancia)

  /** Se llama en cada tick, DESPUÉS de procesar el lote de lecturas. */
  tick(now: number) {
    this.vigilarSinDatos(now);
    this.escalar(now);
  }

  /** Regla 5b: sin datos durante N ciclos. */
  vigilarSinDatos(now: number) {
    const reglas = this.cfg.app.reglas;
    const minTick = this.cfg.app.simulacion.min_sim_por_tick;
    for (const m of this.cfg.modulos) {
      for (const [p, def] of Object.entries(this.cfg.parametros.parametros) as [
        ParametroId,
        DefParametro,
      ][]) {
        if (def.calculado) continue;
        const ultima = this.historial.ultima(m.id, p);
        if (sinDatos(ultima?.t ?? this.inicio, now, minTick, reglas.sin_datos_ciclos)) {
          const l: Lectura = {
            modulo_id: m.id,
            parametro: p,
            valor: ultima?.v ?? NaN,
            unidad: def.unidad,
            timestamp: now,
            fuente: 'telemetria',
            sensor_id: this.historial.sensorId(m.id, p) ?? '?',
          };
          this.abrir({
            m,
            def,
            l,
            severidad: 'sensor',
            tipo: 'sin_datos',
            umbral: null,
            tendencia: null,
            lado: null,
          });
        }
      }
    }
  }

  /** Regla 7: escalamiento de críticas sin ACK. */
  escalar(now: number) {
    const reglas = this.cfg.app.reglas;
    for (const a of this.activasLista()) {
      if (a.severidad !== 'critica' || a.estado !== 'abierta') continue;
      if (now - a.creada_ts < reglas.escalamiento_min * MIN) continue;
      a.estado = 'escalada';
      a.escalada_ts = now;
      a.actualizada_ts = now;
      this.guardar(a);
      const m = this.modulo(a.modulo_id);
      const def = this.def(a.parametro);
      const ctx = this.ctx(m, def, a, a.umbral !== null && a.valor! < a.umbral ? 'bajo' : 'alto');
      this.notificador.notificar({
        grupo: GRUPO_ESCALAMIENTO,
        texto: mensajeEscalamiento(a, ctx, this.cfg.grupos[a.destinatario].nombre, reglas.escalamiento_min),
        alerta_id: a.id,
      });
    }
  }

  // ------------------------------------------------------------------ ACK

  ack(id: string, quien: string, now: number): ResultadoAck {
    const a = this.get(id);
    if (!a) return { ok: false, error: `No existe la alerta ${id.toUpperCase()}` };
    if (a.estado === 'cerrada') return { ok: false, error: `${a.id} ya está cerrada` };
    if (a.estado === 'ack') return { ok: false, error: `${a.id} ya fue reconocida por ${a.ack_por}` };
    a.estado = 'ack';
    a.ack_ts = now;
    a.ack_por = quien;
    a.actualizada_ts = now;
    this.guardar(a);
    return { ok: true, alerta: a };
  }

  // ------------------------------------------------------------------ internos

  private clave(m: string, p: ParametroId, s: Severidad) {
    return `${m}|${p}|${s}`;
  }

  private activa(m: string, p: ParametroId, s: Severidad): Alerta | undefined {
    const id = this.activas.get(this.clave(m, p, s));
    return id ? this.alertas.get(id) : undefined;
  }

  private hayActivaDeProceso(m: string, p: ParametroId) {
    return !!(this.activa(m, p, 'advertencia') || this.activa(m, p, 'critica'));
  }

  private modulo(id: string): Modulo {
    const m = this.cfg.modulos.find((x) => x.id === id);
    if (!m) throw new Error(`Módulo desconocido: ${id}`);
    return m;
  }

  private def(p: ParametroId): DefParametro {
    return this.cfg.parametros.parametros[p];
  }

  private ctx(
    m: Modulo,
    def: DefParametro,
    a: Pick<Alerta, 'parametro'>,
    lado: 'alto' | 'bajo' | null,
  ): CtxMensaje {
    const contexto = (CONTEXTO[a.parametro] ?? [])
      .map((p) => {
        const u = this.historial.ultima(m.id, p);
        return u ? `${this.def(p).nombre} ${conUnidad(this.def(p), u.v)}` : null;
      })
      .filter(Boolean)
      .join(' · ');
    return {
      modulo: m,
      def,
      lado,
      contexto: contexto || undefined,
      ventanaMin: def.tendencia?.ventana_min,
      sensorId: this.historial.sensorId(m.id, a.parametro),
      accion: lado ? def.accion?.[lado] : undefined,
    };
  }

  private abrir(o: {
    m: Modulo;
    def: DefParametro;
    l: Lectura;
    severidad: Severidad;
    tipo: TipoAlerta;
    umbral: number | null;
    tendencia: number | null;
    lado: 'alto' | 'bajo' | null;
  }): boolean {
    const now = o.l.timestamp;
    const key = this.clave(o.m.id, o.l.parametro, o.severidad);
    // Regla 6: deduplicación + cooldown
    if (this.activas.has(key)) return false;
    const cerrada = this.cerradas.get(key);
    if (cerrada !== undefined && now - cerrada < this.cfg.app.reglas.cooldown_min * MIN) return false;

    const a: Alerta = {
      id: `A-${String(++this.seq).padStart(4, '0')}`,
      modulo_id: o.m.id,
      parametro: o.l.parametro,
      severidad: o.severidad,
      tipo: o.tipo,
      valor: Number.isFinite(o.l.valor) ? o.l.valor : null,
      umbral: o.umbral,
      tendencia: o.tendencia,
      estado: 'abierta',
      destinatario: destinatarioPara(o.def, o.severidad),
      detalle: '',
      creada_ts: now,
      actualizada_ts: now,
      ack_ts: null,
      ack_por: null,
      escalada_ts: null,
      cerrada_ts: null,
    };
    const ctx = this.ctx(o.m, o.def, a, o.lado);
    a.detalle = lineaDetalle(a, ctx);
    this.alertas.set(a.id, a);
    this.activas.set(key, a.id);
    this.guardar(a);
    this.notificador.notificar({ grupo: a.destinatario, texto: mensajeAlerta(a, ctx), alerta_id: a.id });
    return true;
  }

  private cerrar(a: Alerta, now: number) {
    a.estado = 'cerrada';
    a.cerrada_ts = now;
    a.actualizada_ts = now;
    const key = this.clave(a.modulo_id, a.parametro, a.severidad);
    this.activas.delete(key);
    this.cerradas.set(key, now);
    this.guardar(a);
  }

  /** Regla 8: cierra alertas de proceso (rango/tendencia) y avisa ✅ NORMALIZADO. */
  private normalizar(m: Modulo, def: DefParametro, l: Lectura) {
    const abiertas = (['advertencia', 'critica'] as Severidad[])
      .map((s) => this.activa(m.id, l.parametro, s))
      .filter((a): a is Alerta => !!a);
    if (!abiertas.length) return;
    for (const a of abiertas) this.cerrar(a, l.timestamp);
    this.avisarNormalizado(abiertas, m, def, l);
  }

  private cerrarSensorSi(m: Modulo, def: DefParametro, l: Lectura, tipos: TipoAlerta[], now: number) {
    const a = this.activa(m.id, l.parametro, 'sensor');
    if (!a || !tipos.includes(a.tipo)) return;
    this.cerrar(a, now);
    this.avisarNormalizado([a], m, def, l, this.historial.sensorId(m.id, l.parametro));
  }

  private avisarNormalizado(as: Alerta[], m: Modulo, def: DefParametro, l: Lectura, sensorId?: string) {
    const grupos = new Set<GrupoId>(as.map((a) => a.destinatario));
    if (as.some((a) => a.escalada_ts !== null)) grupos.add(GRUPO_ESCALAMIENTO);
    const desde = Math.min(...as.map((a) => a.creada_ts));
    const texto = mensajeNormalizado(
      as.map((a) => a.id),
      m,
      def,
      l.valor,
      l.timestamp,
      desde,
      sensorId,
    );
    for (const g of grupos) this.notificador.notificar({ grupo: g, texto, alerta_id: as[0].id });
  }

  private guardar(a: Alerta) {
    this.repo.guardarAlerta(a);
    this.onCambio(a);
  }
}
