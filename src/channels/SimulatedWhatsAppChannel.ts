import type { MensajeSaliente, NotificationChannel } from './NotificationChannel';

/**
 * WhatsApp simulado: no sale nada del servidor. Los mensajes quedan en la conversación
 * (Mensajeria → SQLite → bus → SSE) y se ven en el chat de la pantalla.
 * Opcionalmente los imprime en consola para seguirlos desde la terminal.
 */
export class SimulatedWhatsAppChannel implements NotificationChannel {
  readonly nombre = 'whatsapp-simulado';
  readonly entregados: (MensajeSaliente & { entregado_en: number })[] = [];

  constructor(private opciones: { log?: boolean; maxHistorial?: number } = {}) {}

  async enviar(m: MensajeSaliente): Promise<void> {
    this.entregados.push({ ...m, entregado_en: Date.now() });
    const max = this.opciones.maxHistorial ?? 200;
    if (this.entregados.length > max) this.entregados.splice(0, this.entregados.length - max);
    if (this.opciones.log) {
      console.log(`[whatsapp-simulado → ${m.grupo} ${m.telefono}]\n${m.texto}\n`);
    }
  }
}
