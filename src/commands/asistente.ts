import type { GrupoId, Mensaje, Semaforo } from '@/domain/types';
import { ETAPA_LABEL } from '@/domain/types';
import { hhmm } from '@/domain/time';
import { conUnidad, fmt } from '@/alerts/format';
import type { Claudio } from '@/core/claudio';
import { estadoModulos } from '@/core/estado';
import type { Mensajeria } from '@/channels/Mensajeria';
import { parsear, type Comando } from './parser';

const EMOJI: Record<Semaforo, string> = { verde: '🟢', amarillo: '🟡', rojo: '🔴', gris: '⚪' };
const MARCA = { optimo: '', aceptable: '', advertencia: ' ⚠', critica: ' ‼' } as const;

export const AYUDA = [
  '*Comandos*',
  'estado · resumen de los módulos',
  'M3 · últimos valores del módulo 3',
  'alertas · alertas abiertas',
  'ACK A-0231 · reconocer alerta',
  'manual M3 O2 7.9 · registrar medición manual',
].join('\n');

/**
 * Responde los comandos escritos en el chat (simulado o, a futuro, WhatsApp real vía webhook).
 * Respuestas siempre breves.
 */
export class Asistente {
  constructor(
    private claudio: Claudio,
    private mensajeria: Mensajeria,
  ) {}

  /** Registra el mensaje entrante del grupo, ejecuta el comando y envía la respuesta al mismo grupo. */
  recibir(grupo: GrupoId, texto: string, nombre?: string): { entrante: Mensaje; respuesta: Mensaje } {
    const entrante = this.mensajeria.entrante(grupo, texto, nombre);
    const quien = nombre ?? this.claudio.cfg.grupos[grupo].contacto;
    const respuesta = this.mensajeria.notificar({
      grupo,
      texto: this.ejecutar(parsear(texto), quien),
      alerta_id: null,
    });
    return { entrante, respuesta };
  }

  ejecutar(c: Comando, quien: string): string {
    const { cfg, alertas, historial, clock } = this.claudio;
    const defs = cfg.parametros.parametros;
    const estados = () =>
      estadoModulos(cfg, (m, p) => historial.ultima(m, p), alertas.activasLista(), clock.now);

    switch (c.tipo) {
      case 'ayuda':
        return AYUDA;

      case 'estado':
        return [
          `*Estado* · ${hhmm(clock.now)}`,
          ...estados().map((e) => {
            const cab = `${EMOJI[e.semaforo]} ${e.modulo.id} ${e.modulo.nombre}`;
            if (e.semaforo === 'gris') return `${cab} · sin datos`;
            const problemas = e.parametros.filter((p) => p.nivel === 'advertencia' || p.nivel === 'critica');
            const mostrar = problemas.length
              ? problemas.slice(0, 3)
              : e.parametros.filter((p) => ['temperatura', 'oxigeno', 'ph'].includes(p.id));
            const vals = mostrar
              .filter((p) => p.valor !== null)
              .map(
                (p) => `${defs[p.id].nombre} ${fmt(defs[p.id], p.valor!)}${p.nivel ? MARCA[p.nivel] : ''}`,
              );
            const al = e.alertasActivas
              ? ` · ${e.alertasActivas} alerta${e.alertasActivas > 1 ? 's' : ''}`
              : '';
            return `${cab} · ${vals.join(' · ')}${al}`;
          }),
        ].join('\n');

      case 'modulo': {
        const e = estados().find((x) => x.modulo.id === c.modulo);
        if (!e) return `No existe el módulo ${c.modulo}. Módulos: ${cfg.modulos.map((m) => m.id).join(', ')}`;
        const vals = e.parametros.map((p) =>
          p.valor === null
            ? `${defs[p.id].nombre} —`
            : `${defs[p.id].nombre} ${fmt(defs[p.id], p.valor)}${p.nivel ? MARCA[p.nivel] : ' (sin datos)'}`,
        );
        const lineas: string[] = [];
        for (let i = 0; i < vals.length; i += 4) lineas.push(vals.slice(i, i + 4).join(' · '));
        return [
          `${EMOJI[e.semaforo]} *${e.modulo.id} ${e.modulo.nombre}* (${ETAPA_LABEL[e.modulo.etapa]}) · ${hhmm(clock.now)}`,
          ...lineas,
        ].join('\n');
      }

      case 'alertas': {
        const activas = alertas.activasLista();
        if (!activas.length) return 'Sin alertas abiertas ✅';
        const ico = { critica: '🔴', advertencia: '🟡', sensor: '🔧' } as const;
        const lineas = activas
          .slice(-10)
          .reverse()
          .map((a) => {
            const def = defs[a.parametro];
            const val = a.valor !== null ? ` ${fmt(def, a.valor)}` : '';
            return `${ico[a.severidad]} ${a.id} ${a.modulo_id} ${def.nombre}${val} · ${a.estado} · ${hhmm(a.creada_ts)}`;
          });
        if (activas.length > 10) lineas.push(`…y ${activas.length - 10} más`);
        return [`*Alertas abiertas (${activas.length})*`, ...lineas].join('\n');
      }

      case 'ack': {
        const r = alertas.ack(c.id, quien, clock.now);
        return r.ok ? `✔ ${r.alerta.id} reconocida por ${quien} · ${hhmm(clock.now)}` : `⚠ ${r.error}`;
      }

      case 'manual': {
        if (!c.parametro) return `⚠ Parámetro "${c.parametroTexto}" no reconocido. Ej: manual M3 O2 7.9`;
        const r = this.claudio.registrarManual(c.modulo, c.parametro, c.valor, quien);
        if (!r.ok) return `⚠ ${r.error}`;
        const def = defs[c.parametro];
        let cmp = '';
        if (r.telemetria !== null) {
          const delta = Math.abs(r.telemetria - c.valor);
          const tol = def.tolerancia_manual;
          const ok = tol === undefined || delta <= tol;
          cmp = ` (telemetría ${fmt(def, r.telemetria)}, Δ${fmt(def, delta)}${ok ? ' ✓' : ` > ${tol} ⚠`})`;
        }
        return `📋 ${r.lectura.modulo_id} ${def.nombre} ${conUnidad(def, c.valor)} registrado${cmp}`;
      }

      case 'desconocido':
        return `No entendí «${c.texto}». Escribe *ayuda* para ver los comandos.`;
    }
  }
}
