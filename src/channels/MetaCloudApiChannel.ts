import type { MensajeSaliente, NotificationChannel } from './NotificationChannel';

export interface MetaCloudConfig {
  /** Token de acceso (System User) de la app de Meta. */
  token: string;
  /** ID del número de WhatsApp Business. */
  phoneNumberId: string;
  /** Versión de la Graph API, p. ej. "v21.0". */
  apiVersion?: string;
}

/**
 * STUB (no usado en el prototipo). Envío por WhatsApp Cloud API de Meta.
 *
 * Implementación esperada:
 *   POST https://graph.facebook.com/{apiVersion}/{phoneNumberId}/messages
 *   Authorization: Bearer {token}
 *   { "messaging_product": "whatsapp", "to": "569XXXXXXXX", "type": "text", "text": { "body": "<texto>" } }
 *
 * Nota: fuera de la ventana de 24 h desde el último mensaje del usuario, Meta exige plantillas
 * aprobadas (type "template"). Las alertas deberían registrarse como plantilla con variables.
 * Entrantes: webhook GET (verificación con META_WA_VERIFY_TOKEN) + POST en /api/whatsapp/meta.
 */
export class MetaCloudApiChannel implements NotificationChannel {
  readonly nombre = 'meta-cloud-api';

  constructor(private config: MetaCloudConfig) {}

  async enviar(_m: MensajeSaliente): Promise<void> {
    void this.config;
    throw new Error('MetaCloudApiChannel no implementado en el prototipo');
  }
}
