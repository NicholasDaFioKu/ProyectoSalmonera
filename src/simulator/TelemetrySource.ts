import type { Lectura } from '@/domain/types';

/**
 * Fuente de telemetría. Cualquier implementación (simulador, MQTT, OPC-UA, Modbus, API de un SCADA,
 * LIMS para mediciones manuales…) entrega lotes de lecturas a quien se suscriba.
 * El motor de alertas solo conoce esta interfaz, por lo que reemplazar el simulador
 * por sensores reales no requiere tocar la lógica de reglas.
 */
export interface TelemetrySource {
  readonly nombre: string;
  /** Suscripción a lotes de lecturas (telemetría y/o manuales). Devuelve función para desuscribirse. */
  onLecturas(cb: (lecturas: Lectura[]) => void): () => void;
  start(): void;
  stop(): void;
}
