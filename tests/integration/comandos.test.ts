import { describe, expect, it } from 'vitest';
import { parsear } from '@/commands/parser';
import { Asistente } from '@/commands/asistente';
import { Mensajeria } from '@/channels/Mensajeria';
import { SimulatedWhatsAppChannel } from '@/channels/SimulatedWhatsAppChannel';
import { Bus } from '@/core/bus';
import { SimClock } from '@/core/clock';
import { Claudio } from '@/core/claudio';
import { MemoryRepo } from '@/db/repo';
import { SimulatedTelemetrySource } from '@/simulator/SimulatedTelemetrySource';
import type { Mensaje } from '@/domain/types';
import { configTest, T0 } from '../support/helpers';

describe('Parser de comandos', () => {
  it.each([
    ['estado', { tipo: 'estado' }],
    ['  ESTADO ', { tipo: 'estado' }],
    ['alertas', { tipo: 'alertas' }],
    ['ayuda', { tipo: 'ayuda' }],
    ['M3', { tipo: 'modulo', modulo: 'M3' }],
    ['m 3', { tipo: 'modulo', modulo: 'M3' }],
    ['ACK A-0231', { tipo: 'ack', id: 'A-0231' }],
    ['ack a-231', { tipo: 'ack', id: 'A-0231' }],
    ['ack A0007', { tipo: 'ack', id: 'A-0007' }],
  ])('"%s"', (txt, esperado) => {
    expect(parsear(txt)).toEqual(esperado);
  });

  it('manual con alias y coma decimal', () => {
    expect(parsear('manual M3 O2 7.9')).toEqual({
      tipo: 'manual',
      modulo: 'M3',
      parametro: 'oxigeno',
      parametroTexto: 'o2',
      valor: 7.9,
    });
    expect(parsear('Manual m5 pH 7,25')).toMatchObject({ parametro: 'ph', valor: 7.25 });
    expect(parsear('manual M2 O₂ 8')).toMatchObject({ parametro: 'oxigeno', valor: 8 });
    expect(parsear('manual M2 temp 12.4')).toMatchObject({ parametro: 'temperatura' });
    expect(parsear('manual M2 xyz 1')).toMatchObject({ tipo: 'manual', parametro: null });
  });

  it('texto libre → desconocido', () => {
    expect(parsear('hola claudio')).toEqual({ tipo: 'desconocido', texto: 'hola claudio' });
    expect(parsear('ack')).toMatchObject({ tipo: 'desconocido' });
  });
});

function crear() {
  const cfg = configTest((raw) => {
    raw.app.mediciones_manuales.auto = false;
  });
  const clock = new SimClock(T0, 5000, 5);
  const repo = new MemoryRepo();
  const bus = new Bus();
  const canal = new SimulatedWhatsAppChannel();
  const mensajeria = new Mensajeria(cfg, repo, bus, canal, () => clock.now);
  const fuente = new SimulatedTelemetrySource(cfg, clock, 5);
  const claudio = new Claudio({ cfg, repo, clock, fuente, notificador: mensajeria, bus });
  claudio.iniciar();
  const asistente = new Asistente(claudio, mensajeria);
  const enBus: Mensaje[] = [];
  bus.on('mensaje', (m) => enBus.push(m));
  return { cfg, clock, fuente, claudio, asistente, repo, canal, enBus };
}

describe('Asistente (chat simulado)', () => {
  it('estado: una línea por módulo con semáforo', () => {
    const h = crear();
    for (let i = 0; i < 3; i++) h.clock.tick();
    const { respuesta } = h.asistente.recibir('operacion', 'estado');
    const lineas = respuesta.texto.split('\n');
    expect(lineas).toHaveLength(1 + 6);
    expect(lineas.slice(1).every((l) => l.startsWith('🟢'))).toBe(true);
    expect(lineas[1]).toMatch(/^🟢 M1 Hatchery · T° \d+\.\d · O₂ \d+\.\d · pH \d\.\d\d$/);
  });

  it('M3: valores de todos los parámetros', () => {
    const h = crear();
    h.clock.tick();
    const { respuesta } = h.asistente.recibir('calidad_agua', 'M3');
    expect(respuesta.texto).toMatch(/^🟢 \*M3 Parr\* \(Fry\/Parr\)/);
    for (const n of ['T°', 'O₂', 'pH', 'CO₂', 'TAN', 'NH₃', 'Caudal']) expect(respuesta.texto).toContain(n);
  });

  it('ACK desde el chat cambia el estado, registra quién y detiene el escalamiento', () => {
    const h = crear();
    h.fuente.aplicarEscenario('M4', 'falla_soplador');
    const critica = () => h.claudio.alertas.activasLista().find((a) => a.severidad === 'critica');
    for (let i = 0; i < 12 && !critica(); i++) h.clock.tick();
    const crit = critica()!;
    const { respuesta } = h.asistente.recibir('operacion', `ACK ${crit.id}`);
    expect(respuesta.texto).toMatch(new RegExp(`^✔ ${crit.id} reconocida por Turno operación`));
    expect(h.claudio.alertas.get(crit.id)).toMatchObject({ estado: 'ack', ack_por: 'Turno operación' });
    for (let i = 0; i < 5; i++) h.clock.tick();
    expect(h.repo.mensajes('jefatura')).toHaveLength(0);
  });

  it('alertas: lista las abiertas', () => {
    const h = crear();
    expect(h.asistente.recibir('operacion', 'alertas').respuesta.texto).toBe('Sin alertas abiertas ✅');
    h.fuente.aplicarEscenario('M4', 'falla_soplador');
    for (let i = 0; i < 8; i++) h.clock.tick();
    const txt = h.asistente.recibir('operacion', 'alertas').respuesta.texto;
    expect(txt).toMatch(/^\*Alertas abiertas \(2\)\*/);
    expect(txt).toContain('🔴 A-0002 M4 O₂');
  });

  it('manual desde el chat: registra la medición y la contrasta (deriva → alerta a mantención)', () => {
    const h = crear();
    h.fuente.aplicarEscenario('M5', 'deriva_sensor', 'ph');
    for (let i = 0; i < 8; i++) h.clock.tick();
    const real = h.fuente.valorReal('M5', 'ph')!.toFixed(2);
    const { respuesta } = h.asistente.recibir('calidad_agua', `manual M5 pH ${real}`);
    expect(respuesta.texto).toMatch(
      /^📋 M5 pH \d\.\d\d registrado \(telemetría \d\.\d\d, Δ0\.\d\d > 0\.2 ⚠\)$/,
    );
    const sensor = h.repo.mensajes('mantencion');
    expect(sensor).toHaveLength(1);
    expect(sensor[0].texto).toMatch(/^🔧 SENSOR/);
  });

  it('errores de comando con respuesta breve', () => {
    const h = crear();
    expect(h.asistente.recibir('operacion', 'ACK A-0999').respuesta.texto).toBe(
      '⚠ No existe la alerta A-0999',
    );
    expect(h.asistente.recibir('operacion', 'manual M9 O2 7').respuesta.texto).toBe('⚠ Módulo M9 no existe');
    expect(h.asistente.recibir('operacion', 'manual M2 NH3 0.01').respuesta.texto).toMatch(/calculado/);
    expect(h.asistente.recibir('operacion', 'hola').respuesta.texto).toMatch(/Escribe \*ayuda\*/);
  });

  it('los mensajes quedan persistidos, se publican en el bus y salen por el canal', () => {
    const h = crear();
    h.asistente.recibir('mantencion', 'ayuda');
    expect(h.repo.mensajes('mantencion').map((m) => m.autor)).toEqual(['usuario', 'claudio']);
    expect(h.enBus).toHaveLength(2);
    expect(h.canal.entregados).toHaveLength(1);
    expect(h.canal.entregados[0]).toMatchObject({ grupo: 'mantencion', telefono: '+56 9 0000 0003' });
  });
});
