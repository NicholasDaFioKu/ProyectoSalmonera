import type { Etapa, GrupoId, Modulo, ParametroId, TipoAgua } from './types';

export interface Rango {
  optimo_min: number | null;
  optimo_max: number | null;
  alerta_min: number | null;
  alerta_max: number | null;
  critico_min: number | null;
  critico_max: number | null;
}

export interface ReglaTendencia {
  delta: number;
  ventana_min: number;
  direccion: 'sube' | 'baja' | 'ambas';
}

export interface DefParametro {
  nombre: string;
  nombre_largo: string;
  unidad: string;
  decimales: number;
  destinatario: GrupoId;
  sensor_prefijo?: string;
  /** |telemetría − manual| máximo antes de sospechar descalibración. */
  tolerancia_manual?: number;
  tendencia?: ReglaTendencia | null;
  /** Derivado de otros parámetros (NH₃, % sat): no tiene sensor físico. */
  calculado?: boolean;
  accion?: { alto?: string; bajo?: string };
  rangos: {
    default?: Rango;
    por_etapa?: Partial<Record<Etapa, Rango>>;
    por_tipo_agua?: Partial<Record<TipoAgua, Rango>>;
  };
}

export interface ConfigParametros {
  _leyenda: string;
  parametros: Record<ParametroId, DefParametro>;
}

export interface Destinatario {
  nombre: string;
  contacto: string;
  telefono: string;
}

export interface ConfigApp {
  simulacion: {
    tick_ms: number;
    min_sim_por_tick: number;
    hora_inicio: string;
    horas_alimentacion: string[];
    semilla: number;
  };
  reglas: {
    persistencia_lecturas: number;
    cierre_lecturas_optimas: number;
    cooldown_min: number;
    escalamiento_min: number;
    plano_lecturas: number;
    sin_datos_ciclos: number;
    contraste_ventana_min: number;
  };
  mediciones_manuales: {
    auto: boolean;
    cada_min: number;
    error_instrumento: number;
    operador_auto: string;
    parametros: ParametroId[];
  };
  historial_min: number;
}

/** Configuración completa, ya validada. */
export interface ConfigClaudio {
  parametros: ConfigParametros;
  modulos: Modulo[];
  grupos: Record<GrupoId, Destinatario>;
  app: ConfigApp;
}
