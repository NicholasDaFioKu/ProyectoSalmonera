import Database from 'better-sqlite3';
import fs from 'node:fs';
import path from 'node:path';
import type { Alerta, GrupoId, Lectura, Mensaje } from '@/domain/types';
import type { Repositorio } from './repo';

const SCHEMA = `
CREATE TABLE IF NOT EXISTS lecturas (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  modulo_id  TEXT    NOT NULL,
  parametro  TEXT    NOT NULL,
  valor      REAL    NOT NULL,
  unidad     TEXT    NOT NULL,
  timestamp  INTEGER NOT NULL,
  fuente     TEXT    NOT NULL CHECK (fuente IN ('telemetria','manual')),
  sensor_id  TEXT    NOT NULL,
  operador   TEXT
);
CREATE INDEX IF NOT EXISTS idx_lecturas_mod_par_ts ON lecturas (modulo_id, parametro, timestamp);
CREATE INDEX IF NOT EXISTS idx_lecturas_ts ON lecturas (timestamp);

CREATE TABLE IF NOT EXISTS alertas (
  id             TEXT PRIMARY KEY,
  modulo_id      TEXT NOT NULL,
  parametro      TEXT NOT NULL,
  severidad      TEXT NOT NULL CHECK (severidad IN ('advertencia','critica','sensor')),
  tipo           TEXT NOT NULL,
  valor          REAL,
  umbral         REAL,
  tendencia      REAL,
  estado         TEXT NOT NULL CHECK (estado IN ('abierta','ack','cerrada','escalada')),
  destinatario   TEXT NOT NULL,
  detalle        TEXT NOT NULL,
  creada_ts      INTEGER NOT NULL,
  actualizada_ts INTEGER NOT NULL,
  ack_ts         INTEGER,
  ack_por        TEXT,
  escalada_ts    INTEGER,
  cerrada_ts     INTEGER
);

CREATE TABLE IF NOT EXISTS mensajes (
  id        INTEGER PRIMARY KEY AUTOINCREMENT,
  grupo     TEXT    NOT NULL,
  autor     TEXT    NOT NULL,
  nombre    TEXT    NOT NULL,
  texto     TEXT    NOT NULL,
  timestamp INTEGER NOT NULL,
  alerta_id TEXT
);
CREATE INDEX IF NOT EXISTS idx_mensajes_grupo ON mensajes (grupo, id);

CREATE TABLE IF NOT EXISTS meta (
  clave TEXT PRIMARY KEY,
  valor TEXT NOT NULL
);
`;

export class SqliteRepo implements Repositorio {
  private db: Database.Database;
  private stmts;

  constructor(
    archivo = process.env.CLAUDIO_DB_PATH ??
      path.join(/* turbopackIgnore: true */ process.cwd(), 'data', 'claudio.db'),
  ) {
    if (archivo !== ':memory:') fs.mkdirSync(path.dirname(archivo), { recursive: true });
    this.db = new Database(archivo);
    this.db.pragma('journal_mode = WAL');
    this.db.pragma('synchronous = NORMAL');
    this.db.exec(SCHEMA);
    this.stmts = {
      insLectura: this.db.prepare(
        `INSERT INTO lecturas (modulo_id, parametro, valor, unidad, timestamp, fuente, sensor_id, operador)
         VALUES (@modulo_id, @parametro, @valor, @unidad, @timestamp, @fuente, @sensor_id, @operador)`,
      ),
      lecturasDesde: this.db.prepare(`SELECT * FROM lecturas WHERE timestamp >= ? ORDER BY timestamp, id`),
      upsertAlerta: this.db.prepare(
        `INSERT INTO alertas VALUES (@id, @modulo_id, @parametro, @severidad, @tipo, @valor, @umbral, @tendencia,
           @estado, @destinatario, @detalle, @creada_ts, @actualizada_ts, @ack_ts, @ack_por, @escalada_ts, @cerrada_ts)
         ON CONFLICT(id) DO UPDATE SET valor=excluded.valor, umbral=excluded.umbral, tendencia=excluded.tendencia,
           estado=excluded.estado, destinatario=excluded.destinatario, detalle=excluded.detalle,
           actualizada_ts=excluded.actualizada_ts, ack_ts=excluded.ack_ts, ack_por=excluded.ack_por,
           escalada_ts=excluded.escalada_ts, cerrada_ts=excluded.cerrada_ts`,
      ),
      alertas: this.db.prepare(`SELECT * FROM alertas ORDER BY creada_ts, id`),
      insMensaje: this.db.prepare(
        `INSERT INTO mensajes (grupo, autor, nombre, texto, timestamp, alerta_id)
         VALUES (@grupo, @autor, @nombre, @texto, @timestamp, @alerta_id)`,
      ),
      mensajesGrupo: this.db.prepare(
        `SELECT * FROM (SELECT * FROM mensajes WHERE grupo = ? ORDER BY id DESC LIMIT ?) ORDER BY id`,
      ),
      mensajesTodos: this.db.prepare(
        `SELECT * FROM (SELECT * FROM mensajes ORDER BY id DESC LIMIT ?) ORDER BY id`,
      ),
      getMeta: this.db.prepare(`SELECT valor FROM meta WHERE clave = ?`),
      setMeta: this.db.prepare(
        `INSERT INTO meta (clave, valor) VALUES (?, ?) ON CONFLICT(clave) DO UPDATE SET valor = excluded.valor`,
      ),
      purgar: this.db.prepare(`DELETE FROM lecturas WHERE timestamp < ?`),
    };
  }

  guardarLecturas = (ls: Lectura[]) => {
    const tx = this.db.transaction((rows: Lectura[]) => {
      for (const l of rows) this.stmts.insLectura.run({ operador: null, ...l });
    });
    tx(ls);
  };

  lecturasDesde(ts: number): Lectura[] {
    return (this.stmts.lecturasDesde.all(ts) as (Lectura & { id: number; operador: string | null })[]).map(
      ({ id: _id, operador, ...l }) => (operador ? { ...l, operador } : l),
    );
  }

  guardarAlerta(a: Alerta) {
    this.stmts.upsertAlerta.run(a);
  }

  alertas(): Alerta[] {
    return this.stmts.alertas.all() as Alerta[];
  }

  guardarMensaje(m: Omit<Mensaje, 'id'>): Mensaje {
    const r = this.stmts.insMensaje.run(m);
    return { ...m, id: Number(r.lastInsertRowid) };
  }

  mensajes(grupo?: GrupoId, limite = 500): Mensaje[] {
    return (
      grupo ? this.stmts.mensajesGrupo.all(grupo, limite) : this.stmts.mensajesTodos.all(limite)
    ) as Mensaje[];
  }

  getMeta(clave: string): string | null {
    const r = this.stmts.getMeta.get(clave) as { valor: string } | undefined;
    return r?.valor ?? null;
  }

  setMeta(clave: string, valor: string) {
    this.stmts.setMeta.run(clave, valor);
  }

  purgarLecturas(antesDe: number): number {
    return this.stmts.purgar.run(antesDe).changes;
  }

  reset() {
    this.db.exec(`DELETE FROM lecturas; DELETE FROM alertas; DELETE FROM mensajes; DELETE FROM meta;`);
  }

  close() {
    this.db.close();
  }
}
