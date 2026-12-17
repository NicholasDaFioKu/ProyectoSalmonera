import type { ConfigClaudio } from '@/domain/config';
import type { GrupoId, Mensaje } from '@/domain/types';
import type { Notificacion, Notificador } from '@/alerts/AlertEngine';
import type { Bus } from '@/core/bus';
import type { Repositorio } from '@/db/repo';
import type { NotificationChannel } from './NotificationChannel';

/**
 * Conversaciones por grupo. Registra cada mensaje (entrante y saliente) en la base,
 * lo publica en el bus (chat en pantalla) y entrega los salientes por el canal configurado.
 */
export class Mensajeria implements Notificador {
  constructor(
    private cfg: ConfigClaudio,
    private repo: Repositorio,
    private bus: Bus,
    private canal: NotificationChannel,
    private ahora: () => number,
  ) {}

  /** Mensaje de Claudio a un grupo (alertas, escalamientos, respuestas a comandos). */
  notificar(n: Notificacion): Mensaje {
    const msg = this.repo.guardarMensaje({
      grupo: n.grupo,
      autor: 'claudio',
      nombre: 'Claudio',
      texto: n.texto,
      timestamp: this.ahora(),
      alerta_id: n.alerta_id,
    });
    this.bus.emit('mensaje', msg);
    this.canal
      .enviar({
        grupo: n.grupo,
        telefono: this.cfg.grupos[n.grupo].telefono,
        texto: n.texto,
        alerta_id: n.alerta_id,
      })
      .catch((e) => console.error(`[${this.canal.nombre}] error al enviar a ${n.grupo}:`, e));
    return msg;
  }

  /** Mensaje escrito por una persona del grupo. */
  entrante(grupo: GrupoId, texto: string, nombre = this.cfg.grupos[grupo].contacto): Mensaje {
    const msg = this.repo.guardarMensaje({
      grupo,
      autor: 'usuario',
      nombre,
      texto,
      timestamp: this.ahora(),
      alerta_id: null,
    });
    this.bus.emit('mensaje', msg);
    return msg;
  }
}
