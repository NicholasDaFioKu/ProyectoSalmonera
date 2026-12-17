import type { GrupoId } from '@/domain/types';

export interface MensajeSaliente {
  grupo: GrupoId;
  /** Teléfono del destinatario (E.164 en producción). */
  telefono: string;
  texto: string;
  alerta_id: string | null;
}

/**
 * Canal de notificación. El motor de alertas no sabe por dónde salen los mensajes:
 * para pasar de la simulación a WhatsApp real basta con implementar esta interfaz
 * (ver TwilioWhatsAppChannel / MetaCloudApiChannel) y elegirla en src/core/runtime.ts.
 */
export interface NotificationChannel {
  readonly nombre: string;
  enviar(m: MensajeSaliente): Promise<void>;
}
