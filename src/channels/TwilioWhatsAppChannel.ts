import type { MensajeSaliente, NotificationChannel } from './NotificationChannel';

export interface TwilioConfig {
  accountSid: string;
  authToken: string;
  /** Remitente, p. ej. "whatsapp:+14155238886" (número del Sandbox de Twilio). */
  from: string;
}

/**
 * STUB (no usado en el prototipo). Envío por la API de mensajes de Twilio.
 *
 * Implementación esperada:
 *   POST https://api.twilio.com/2010-04-01/Accounts/{accountSid}/Messages.json
 *   Auth básica (accountSid:authToken), body x-www-form-urlencoded:
 *     From=whatsapp:+14155238886  To=whatsapp:+569XXXXXXXX  Body=<texto>
 *
 * Mensajes entrantes (comandos "ACK A-0231", "estado"…): configurar el webhook "When a message comes in"
 * del Sandbox apuntando a POST /api/whatsapp/twilio, y enviar el texto a Asistente.recibir().
 * Ver README → "Conectar WhatsApp real".
 */
export class TwilioWhatsAppChannel implements NotificationChannel {
  readonly nombre = 'twilio-whatsapp';

  constructor(private config: TwilioConfig) {}

  async enviar(_m: MensajeSaliente): Promise<void> {
    void this.config;
    throw new Error('TwilioWhatsAppChannel no implementado en el prototipo');
  }
}
