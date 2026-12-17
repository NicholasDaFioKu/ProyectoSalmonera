/**
 * Modelo de datos de Claudio. TypeScript puro (sin dependencias de Node) para que el núcleo
 * pueda correr en cualquier runtime.
 * Los timestamps son milisegundos epoch de TIEMPO SIMULADO.
 */

export const ETAPAS = ['ova_alevin', 'fry_parr', 'smolt', 'post_smolt'] as const;
export type Etapa = (typeof ETAPAS)[number];

export const ETAPA_LABEL: Record<Etapa, string> = {
  ova_alevin: 'Ova/Alevín',
  fry_parr: 'Fry/Parr',
  smolt: 'Smolt',
  post_smolt: 'Post-smolt',
};

export type TipoAgua = 'dulce' | 'salobre' | 'mar';

export const GRUPOS = ['operacion', 'calidad_agua', 'mantencion', 'jefatura'] as const;
export type GrupoId = (typeof GRUPOS)[number];

export const PARAMETROS = [
  'temperatura',
  'oxigeno',
  'saturacion_o2',
  'ph',
  'co2',
  'tan',
  'nh3',
  'nitrito',
  'nitrato',
  'salinidad',
  'sst',
  'orp',
  'alcalinidad',
  'caudal',
] as const;
export type ParametroId = (typeof PARAMETROS)[number];

export type ModuloId = string; // "M1".."M6"

export interface Modulo {
  id: ModuloId;
  nombre: string;
  etapa: Etapa;
  especie: string;
  tipo_agua: TipoAgua;
  volumen_m3: number;
  densidad_kg_m3: number;
  responsable_grupo: GrupoId;
  /** Valores base del simulador (solo prototipo). */
  base?: Partial<Record<ParametroId, number>>;
}

export type Fuente = 'telemetria' | 'manual';

export interface Lectura {
  modulo_id: ModuloId;
  parametro: ParametroId;
  valor: number;
  unidad: string;
  timestamp: number;
  fuente: Fuente;
  sensor_id: string;
  /** Solo en mediciones manuales. */
  operador?: string;
}

export type Severidad = 'advertencia' | 'critica' | 'sensor';
export type EstadoAlerta = 'abierta' | 'ack' | 'cerrada' | 'escalada';
/** Origen de la alerta (detalle interno, no pedido en la spec pero útil para el cierre). */
export type TipoAlerta = 'rango' | 'tendencia' | 'contraste' | 'plano' | 'sin_datos';

export interface Alerta {
  id: string; // A-0001
  modulo_id: ModuloId;
  parametro: ParametroId;
  severidad: Severidad;
  tipo: TipoAlerta;
  valor: number | null;
  umbral: number | null;
  /** Cambio en la ventana de tendencia (unidad del parámetro), si aplica. */
  tendencia: number | null;
  estado: EstadoAlerta;
  destinatario: GrupoId;
  detalle: string;
  creada_ts: number;
  actualizada_ts: number;
  ack_ts: number | null;
  ack_por: string | null;
  escalada_ts: number | null;
  cerrada_ts: number | null;
}

export type Autor = 'claudio' | 'usuario';

export interface Mensaje {
  id: number;
  grupo: GrupoId;
  autor: Autor;
  /** Nombre visible (p. ej. "Claudio" o el contacto del grupo). */
  nombre: string;
  texto: string;
  timestamp: number;
  alerta_id: string | null;
}

/** Nivel de evaluación de una lectura contra los rangos de su etapa. */
export type Nivel = 'optimo' | 'aceptable' | 'advertencia' | 'critica';

/** Estado de semáforo por parámetro o módulo. */
export type Semaforo = 'verde' | 'amarillo' | 'rojo' | 'gris';

export const ESCENARIOS = [
  'falla_soplador',
  'falla_desgasificador',
  'falla_biofiltro',
  'alza_temperatura',
  'deriva_sensor',
  'sensor_congelado',
  'sensor_desconectado',
  'recuperacion',
] as const;
export type EscenarioId = (typeof ESCENARIOS)[number];

export const ESCENARIO_LABEL: Record<EscenarioId, string> = {
  falla_soplador: 'Falla soplador/cono O₂',
  falla_desgasificador: 'Falla desgasificador',
  falla_biofiltro: 'Falla biofiltro',
  alza_temperatura: 'Alza de temperatura (chiller)',
  deriva_sensor: 'Deriva de sensor',
  sensor_congelado: 'Sensor congelado',
  sensor_desconectado: 'Sensor desconectado',
  recuperacion: 'Recuperación',
};

/** Escenarios que requieren elegir parámetro (afectan a un sensor). */
export const ESCENARIOS_CON_PARAMETRO: EscenarioId[] = [
  'deriva_sensor',
  'sensor_congelado',
  'sensor_desconectado',
];

export interface EscenarioActivo {
  id: EscenarioId;
  parametro?: ParametroId;
  desde: number;
}
