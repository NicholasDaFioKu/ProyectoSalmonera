# Vigía RAS · Alertas de calidad de agua (prototipo)

Plataforma de monitoreo con un agente de alertas, **Claudio**, para el equipo técnico de una piscicultura con recirculación (RAS) de salmón del Atlántico
(_Salmo salar_). Monitorea en tiempo real los parámetros de agua de 6 módulos de cultivo, los contrasta con las
mediciones manuales y, cuando un parámetro sale del rango de su etapa, envía una alerta breve y técnica por
WhatsApp al grupo responsable.

> **Prototipo con datos simulados.** No hay sensores ni WhatsApp reales: la telemetría y el canal se simulan,
> pero la arquitectura permite conectar fuentes y canales reales sin reescribir la lógica.
>
> **Rangos referenciales – validar con equipo técnico.**

**Demo en producción:** https://test-deploysalmonera.vercel.app

![Página de monitoreo: indicadores, módulos y alertas activas](docs/img/captura-dashboard.png)

---

## Contenido

- [Qué hace](#qué-hace)
- [Instalación y uso](#instalación-y-uso)
- [Guion de demo (5 minutos)](#guion-de-demo-5-minutos)
- [Publicar en Vercel](#publicar-en-vercel)
- [Arquitectura](#arquitectura)
- [Configuración: rangos, módulos y destinatarios](#configuración-rangos-módulos-y-destinatarios)
- [Reglas de alerta](#reglas-de-alerta)
- [Mensajes y comandos de WhatsApp](#mensajes-y-comandos-de-whatsapp)
- [Conectar WhatsApp real](#conectar-whatsapp-real)
- [Conectar sensores reales](#conectar-sensores-reales)
- [Tests](#tests)
- [Limitaciones y próximos pasos](#limitaciones-y-próximos-pasos)

---

## Qué hace

| Función                  | Detalle                                                                                                            |
| ------------------------ | ------------------------------------------------------------------------------------------------------------------ |
| Monitoreo en tiempo real | 14 parámetros × 6 módulos (M1 Hatchery … M6 Post-smolt), actualizados en vivo                                      |
| Rangos por etapa         | ova/alevín, fry/parr, smolt, post-smolt; y por tipo de agua (dulce, salobre, mar)                                  |
| Parámetros calculados    | NH₃ no ionizado (desde TAN, pH, T° y salinidad) y % de saturación de O₂                                            |
| Alertas inteligentes     | persistencia (3 lecturas), tendencia anómala, contraste telemetría vs manual, sensor plano o sin datos             |
| Gestión de alertas       | deduplicación, cooldown, escalamiento a jefatura sin ACK, cierre automático con ✅ NORMALIZADO                     |
| WhatsApp simulado        | un chat por grupo (Operación, Calidad de agua, Mantención, Jefatura) y comandos escritos (`estado`, `ACK A-0001`…) |
| Simulación               | play/pausa, velocidad, 7 escenarios de falla inyectables y mediciones manuales                                     |

La interfaz tiene cuatro páginas, con la hora simulada y play/pausa siempre a la vista:

| Página     | Ruta          | Contenido                                                              |
| ---------- | ------------- | ---------------------------------------------------------------------- |
| Monitoreo  | `/`           | Indicadores, tarjetas de los 6 módulos con su detalle, alertas activas |
| Alertas    | `/alertas`    | Tabla con filtros por estado, módulo y severidad, y botón ACK          |
| WhatsApp   | `/whatsapp`   | Chats simulados por grupo                                              |
| Simulación | `/simulacion` | Reloj, escenarios de falla y mediciones manuales                       |

La simulación continúa al navegar entre páginas; al recargar el navegador parte de cero.

## Instalación y uso

Requisitos: **Node.js ≥ 22.12** (recomendado: la versión de [.nvmrc](.nvmrc)). En Windows: `winget install OpenJS.NodeJS.LTS`.

```bash
npm install
npm run dev          # → http://localhost:3000
```

| Script                                                  | Para qué                                                                                               |
| ------------------------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| `npm run dev`                                           | App en modo desarrollo (recarga al guardar cambios)                                                    |
| `npm run build` / `npm start`                           | App en modo producción                                                                                 |
| `npm test`                                              | Tests unitarios y de escenarios (Vitest)                                                               |
| `npm run sim`                                           | Simulador + alertas por consola, sin UI (ver opciones en [src/simulator/cli.ts](src/simulator/cli.ts)) |
| `npm run lint` / `npm run typecheck` / `npm run format` | Calidad de código                                                                                      |

Ejemplo por consola: `npm run sim -- --rapido --solo-alertas --escenario falla_soplador --modulo M4 --en 1 --recuperar-en 14 --ticks 22`

> **Windows / PowerShell:** si aparece _"la ejecución de scripts está deshabilitada"_, ejecutar una vez
> `Set-ExecutionPolicy -Scope CurrentUser -ExecutionPolicy RemoteSigned` (o usar `npm.cmd` en vez de `npm`).

**Tiempo simulado:** por defecto 1 s real = 1 min simulado; cada 5 s llega una lectura por módulo y parámetro.
La hora que se ve en la cabecera es la hora simulada.

**La simulación corre en el navegador.** El simulador, el motor de alertas y el asistente del chat
(TypeScript puro) se ejecutan en la pestaña de cada visitante, con los datos en memoria: cada persona tiene
**su propia simulación**, y al **recargar la página** (o con el botón **Reiniciar demo**) parte de cero.
El servidor (Vercel) solo entrega la página.

## Guion de demo (5 minutos)

1. **Todo en verde.** Al abrir la página los 6 módulos están en _Normal_ y los valores se actualizan solos (página _Monitoreo_).
2. **Falla de soplador en M4.** Página _Simulación_ → _Inyectar escenario_ → M4 · Falla soplador/cono O₂ → **Inyectar**.
   En la página _WhatsApp_, chat **Operación**, llegan, en menos de 1 minuto:
   - 🟡 advertencia por **tendencia** (el O₂ cae > 1 mg/L en 10 min aunque aún está en rango),
   - 🔴 **CRÍTICO** (O₂ < 6 mg/L durante 3 lecturas) con la acción sugerida,
   - y si nadie responde, ⏫ **ESCALADO** en el chat **Jefatura**.
3. **ACK.** En el chat Operación escribir `ACK A-0002` (o usar el atajo del chat, o el botón ACK en _Monitoreo_ o _Alertas_). El estado cambia y se detiene el escalamiento.
4. **Recuperación.** En _Simulación_, botón **Recuperar M4** → a los pocos segundos llega ✅ **NORMALIZADO** con la duración del evento.
5. **Sensor descalibrado.** Inyectar _Deriva de sensor_ en M5 con parámetro pH. La telemetría sube pero el agua real no cambia.
   En _Ingresar medición manual_ → M5 · pH → **Simular lectura lab** → **Registrar**:
   llega 🔧 **SENSOR** al chat **Mantención** ("posible descalibración sonda pH-05").
6. **Detalle.** En _Monitoreo_, clic en una tarjeta: gráficos por parámetro con bandas óptimo/advertencia/crítico y puntos de medición manual (o vista de tabla).
7. **Comandos.** En cualquier chat: `estado`, `M3`, `alertas`, `manual M3 O2 7.9`, `ayuda`.

## Publicar en Vercel

El proyecto está conectado a Vercel desde GitHub y sigue **GitHub Flow**
([CONTRIBUTING](.github/CONTRIBUTING.md)):

| Evento en GitHub       | Qué hace Vercel                                              |
| ---------------------- | ------------------------------------------------------------ |
| PR abierto/actualizado | Despliega un **preview** con URL propia (se enlaza en el PR) |
| Merge a `main`         | Despliega **producción** (la URL para compartir)             |

**Configuración inicial (una sola vez), desde la web:**

1. Entrar a [vercel.com/new](https://vercel.com/new) → **Import Git Repository** → conectar GitHub (basta dar
   acceso al repositorio `ProyectoSalmonera`) → **Import**.
2. **Project Name:** el actual es `test-deploysalmonera` (solo minúsculas, dígitos, `.`, `_` y `-`). **Framework Preset:**
   Next.js (se detecta solo). No tocar _Root Directory_, _Build Settings_ ni _Environment Variables_.
3. **Deploy**. Al terminar entrega la URL de producción: https://test-deploysalmonera.vercel.app.
   Para usar otra dirección: proyecto en Vercel → **Settings → Domains**.

No hace falta configurar variables de entorno. Los _preview_ pueden pedir login de Vercel a quien los abra
(_Deployment Protection_); la URL de producción es pública. Para revisar la build en local antes de abrir un
PR: `npm run build` y `npm start` (http://localhost:3000).

## Arquitectura

Todo corre en el navegador. Vercel solo entrega la página; la UI (React) habla con el motor a través de
[src/core/acciones.ts](src/core/acciones.ts) y recibe los cambios por el bus de eventos.

```mermaid
flowchart LR
  subgraph Fuente["TelemetrySource"]
    SIM["SimulatedTelemetrySource<br/>(agua real + capa de sensor)"]
  end
  subgraph Nucleo["Núcleo (TypeScript puro)"]
    CL["Claudio<br/>orquestador"]
    H["Historial<br/>(buffer en memoria)"]
    AE["AlertEngine<br/>reglas 1–8"]
    AS["Asistente<br/>parser de comandos"]
  end
  subgraph Canal["NotificationChannel"]
    WA["SimulatedWhatsAppChannel"]
    TW["TwilioWhatsAppChannel (stub)"]
    MC["MetaCloudApiChannel (stub)"]
  end
  DB[("Repositorio en memoria<br/>lecturas · alertas · mensajes")]
  BUS(("Bus de eventos"))
  UI["React (useClaudio)<br/>Monitoreo · Alertas · WhatsApp · Simulación"]

  SIM -- lecturas --> CL --> H --> AE
  AE -- Notificador --> MSG["Mensajeria"] --> WA
  MSG -. futuro .-> TW & MC
  CL & AE & MSG --> DB
  CL & AE & MSG --> BUS --> UI
  UI -- "acciones: chat · sim · manual · ACK" --> AS & SIM
  AS --> AE
```

```
config/                 JSON editables: parametros.json, modulos.json, destinatarios.json, app.json
src/
  domain/               Tipos (Modulo, Lectura, Alerta…), configuración, tiempo simulado
  simulator/            TelemetrySource + simulador, escenarios, CLI (npm run sim)
  rules/                Carga/validación de rangos, evaluación, tendencia, contraste, química (NH₃, % sat O₂)
  alerts/               AlertEngine (dedup, cooldown, escalamiento, ACK, cierre), formato y ruteo de mensajes
  channels/             NotificationChannel, WhatsApp simulado, stubs Twilio / Meta, Mensajeria
  commands/             Parser de comandos del chat + Asistente
  core/                 Claudio (orquestador), reloj, bus, historial, semáforo, runtime (ensamblaje) y acciones de la UI
  db/                   Repositorio (interfaz) y su versión en memoria
  config/               Carga de config/*.json para la CLI (Node)
  app/                  Next.js: layout común y una ruta por página
  components/           Interfaz React: layout/ (navegación), dashboard/, alertas/, chat/, control/ y ui/
  hooks/                useClaudio: estado de la UI, suscripción al bus y acciones
tests/
  unit/                 Reglas, alertas, química, simulador (piezas aisladas)
  integration/          Escenarios de aceptación de punta a punta, comandos del chat y runtime + acciones
  support/              Configuración de prueba compartida
docs/img/               Capturas para el README
.github/                CI, plantillas de PR e issues, CONTRIBUTING
```

**Simulador.** Cada módulo tiene un estado de **agua real** (base + ruido + ciclo diario + bajas de O₂ en
alimentación + efecto de las fallas) y una **capa de sensor** (ruido de sonda, deriva, congelado, desconectado).
La telemetría es lo que lee el sensor; las mediciones manuales miden el agua real con error de instrumento ±2 %.
Así una deriva se "delata" al comparar con el laboratorio, igual que en la realidad.

## Configuración: rangos, módulos y destinatarios

Todo se edita en `config/` **sin tocar código**: con `npm run dev` el cambio se ve al guardar; en Vercel,
al mergear el PR a `main`. Si un archivo tiene errores (rangos mal ordenados, parámetros
faltantes) la app no arranca y explica qué corregir.

**[config/parametros.json](config/parametros.json)**: por parámetro:

```jsonc
"oxigeno": {
  "nombre": "O₂", "unidad": "mg/L", "decimales": 1,
  "destinatario": "operacion",                 // grupo que recibe la alerta
  "tolerancia_manual": 0.5,                    // |telemetría − manual| máximo
  "tendencia": { "delta": 1, "ventana_min": 10, "direccion": "baja" },
  "accion": { "bajo": "Revisar soplador/cono O₂ y difusores." },
  "rangos": {
    "default":       { "optimo_min": 8, "alerta_min": 7, "critico_min": 6, "optimo_max": null, ... },
    "por_etapa":     { "smolt": { ... } },     // precedencia: por_etapa > por_tipo_agua > default
    "por_tipo_agua": { "mar": { ... } }
  }
}
```

Un valor fuera de `critico_*` es **crítico**, fuera de `alerta_*` es **advertencia**, dentro de `optimo_*` es
**óptimo** y en medio es **aceptable**. `null` = sin límite.

| Archivo                                                | Contenido                                                                                                      |
| ------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------- |
| [config/modulos.json](config/modulos.json)             | M1–M6: nombre, etapa, especie, tipo de agua, volumen, densidad y valores base del simulador                    |
| [config/destinatarios.json](config/destinatarios.json) | Grupos `operacion`, `calidad_agua`, `mantencion`, `jefatura` con contacto y teléfono (ficticios)               |
| [config/app.json](config/app.json)                     | Velocidad de simulación, persistencia, cooldown, minutos de escalamiento, frecuencia de mediciones automáticas |

## Reglas de alerta

| #   | Regla                                                                                | Configuración (`app.json → reglas`)          |
| --- | ------------------------------------------------------------------------------------ | -------------------------------------------- |
| 1   | Fuera de rango según la **etapa** del módulo                                         | `parametros.json`                            |
| 2   | **Persistencia**: alerta solo tras 3 lecturas consecutivas fuera de rango            | `persistencia_lecturas`                      |
| 3   | **Tendencia** anómala aunque el valor siga en rango (ej. O₂ ↓ > 1 mg/L en 10 min)    | `tendencia` por parámetro                    |
| 4   | **Contraste** telemetría vs manual > tolerancia → 🔧 SENSOR a mantención             | `tolerancia_manual`, `contraste_ventana_min` |
| 5   | **Sensor plano** (10 lecturas idénticas) o **sin datos** 2 ciclos → 🔧 SENSOR        | `plano_lecturas`, `sin_datos_ciclos`         |
| 6   | **Deduplicación** módulo + parámetro + severidad mientras esté abierta, más cooldown | `cooldown_min`                               |
| 7   | **Escalamiento**: crítica sin ACK en 10 min → estado `escalada` y aviso a jefatura   | `escalamiento_min`                           |
| 8   | **Cierre** tras 3 lecturas en óptimo → ✅ NORMALIZADO                                | `cierre_lecturas_optimas`                    |

**Ruteo:** O₂, T°, % sat y caudal → Operación · pH, CO₂, TAN, NH₃, nitrito, nitrato, salinidad, SST,
alcalinidad, ORP → Calidad de agua · alertas de sensor → Mantención · escalamientos → Jefatura.

## Mensajes y comandos de WhatsApp

```
🔴 CRÍTICO A-0002 | M4 Smolt
O₂ 4.0 mg/L (mín 6.0) ↓1.9 en 10 min · Sat O₂ 38 % · 06:40
Revisar soplador/cono O₂ y difusores.
Responder: ACK A-0002

🔧 SENSOR A-0003 | M5 Post-smolt
pH telemetría 7.94 vs manual 7.47 (Δ0.47 > 0.2) · 07:50
Posible descalibración sonda pH-05.

✅ NORMALIZADO A-0001, A-0002 | M4 O₂ 9.4 mg/L · 07:40 (1 h 25 min)
```

| Comando            | Respuesta                                                              |
| ------------------ | ---------------------------------------------------------------------- |
| `estado`           | Una línea por módulo con semáforo 🟢🟡🔴⚪                             |
| `M3`               | Últimos valores de todos los parámetros del módulo                     |
| `alertas`          | Alertas abiertas                                                       |
| `ACK A-0231`       | Reconoce la alerta (registra quién y cuándo) y detiene el escalamiento |
| `manual M3 O2 7.9` | Registra una medición manual y la contrasta con la telemetría          |
| `ayuda`            | Lista de comandos                                                      |

El parser ([src/commands/parser.ts](src/commands/parser.ts)) es simple (sin LLM): acepta mayúsculas/minúsculas,
`A-231` o `A0231`, coma decimal y alias de parámetros (`O2`, `OD`, `temp`, `NO2`, `sal`…).

## Conectar WhatsApp real

> **Requisito previo:** hoy el motor corre en el navegador de cada visitante. Para enviar WhatsApp reales
> tiene que correr **una sola vez, en un backend**: los tokens del proveedor no pueden quedar en el
> navegador y los mensajes entrantes llegan por webhook. En Vercel eso implica funciones `/api` (para enviar
> y para el webhook), una base compartida (p. ej. Postgres) en lugar del repositorio en memoria y una tarea
> programada que avance la simulación o lea los sensores. Los pasos de abajo asumen ese backend.

El motor de alertas no sabe por dónde salen los mensajes: solo usa la interfaz
[`NotificationChannel`](src/channels/NotificationChannel.ts).

```ts
export interface NotificationChannel {
  readonly nombre: string;
  enviar(m: { grupo; telefono; texto; alerta_id }): Promise<void>;
}
```

### Opción A · Twilio WhatsApp Sandbox (más rápido para pruebas)

1. Crear cuenta en Twilio → _Messaging → Try it out → Send a WhatsApp message_. Cada teléfono del equipo se une al
   sandbox enviando el código `join <palabra>` al número del sandbox.
2. Definir `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN` y `TWILIO_WHATSAPP_FROM` (ver [.env.example](.env.example))
   en Vercel → _Settings → Environment Variables_ (y en `.env.local` para pruebas locales).
3. Implementar `enviar()` en [src/channels/TwilioWhatsAppChannel.ts](src/channels/TwilioWhatsAppChannel.ts):

   ```ts
   async enviar(m) {
     const url = `https://api.twilio.com/2010-04-01/Accounts/${this.config.accountSid}/Messages.json`;
     const body = new URLSearchParams({
       From: this.config.from,
       To: `whatsapp:${m.telefono.replace(/\s/g, '')}`,
       Body: m.texto,
     });
     const auth = Buffer.from(`${this.config.accountSid}:${this.config.authToken}`).toString('base64');
     const r = await fetch(url, { method: 'POST', body, headers: { Authorization: `Basic ${auth}` } });
     if (!r.ok) throw new Error(`Twilio ${r.status}: ${await r.text()}`);
   }
   ```

4. En el ensamblaje del backend (hoy [src/core/runtime.ts](src/core/runtime.ts)) reemplazar
   `new SimulatedWhatsAppChannel()` por `new TwilioWhatsAppChannel({ accountSid, authToken, from })` leyendo `process.env`.
5. **Mensajes entrantes** (`ACK A-0231`, `estado`…): crear `src/app/api/whatsapp/twilio/route.ts` que reciba el
   webhook _"When a message comes in"_ (form-urlencoded con `From` y `Body`), identifique el grupo por el teléfono
   (`destinatarios.json`), llame a `asistente.recibir(grupo, Body)` y responda `200`. Validar la firma
   `X-Twilio-Signature`. La URL del webhook es la de producción en Vercel.

### Opción B · Meta WhatsApp Cloud API (producción)

1. Crear una app en [developers.facebook.com](https://developers.facebook.com) con el producto WhatsApp; obtener
   `phoneNumberId` y un token permanente (System User).
2. Implementar `enviar()` en [src/channels/MetaCloudApiChannel.ts](src/channels/MetaCloudApiChannel.ts):
   `POST https://graph.facebook.com/v21.0/{phoneNumberId}/messages` con
   `{ messaging_product: "whatsapp", to, type: "text", text: { body } }` y `Authorization: Bearer <token>`.
3. **Importante:** fuera de la ventana de 24 h desde el último mensaje del usuario, Meta solo permite
   **plantillas aprobadas**. Registrar plantillas para cada tipo de alerta (crítico, advertencia, sensor,
   escalado, normalizado) con variables y enviar `type: "template"`.
4. Webhook entrante en `src/app/api/whatsapp/meta/route.ts`: `GET` para la verificación (`hub.verify_token` =
   `META_WA_VERIFY_TOKEN`) y `POST` con los mensajes → `asistente.recibir()`.

> En WhatsApp real cada "grupo" es en la práctica una lista de teléfonos (la API no envía a grupos de WhatsApp).
> Basta con cambiar `telefono` por una lista en `destinatarios.json` y enviar a cada uno.

## Conectar sensores reales

Implementar [`TelemetrySource`](src/simulator/TelemetrySource.ts) (`onLecturas`, `start`, `stop`) para la fuente real
(MQTT, OPC-UA, Modbus, API del SCADA o del LIMS para mediciones de laboratorio) y entregar lotes de `Lectura`.
Luego, en `src/core/runtime.ts`, usarla en lugar de `SimulatedTelemetrySource`. Las reglas, alertas y la UI no cambian.
Igual que con WhatsApp real, una fuente real implica mover el motor a un backend (ver el requisito previo arriba).

## Tests

```bash
npm test
```

82 tests (Vitest) en [tests/](tests/):

| Archivo                          | Cubre                                                                                                             |
| -------------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| `unit/reglas.test.ts`            | Evaluación de rangos por etapa y tipo de agua, tendencia, contraste, sensor plano/sin datos, validación de config |
| `unit/alertas.test.ts`           | Persistencia, deduplicación y cooldown, escalamiento y ACK, cierre/normalización, alertas de sensor               |
| `unit/quimica.test.ts`           | NH₃ no ionizado contra tablas de Emerson et al. (1975), solubilidad y % saturación de O₂                          |
| `unit/simulador.test.ts`         | Determinismo, escenarios y mediciones manuales                                                                    |
| `integration/escenarios.test.ts` | Criterios de aceptación de punta a punta (simulador + motor): soplador < 1 min, ACK, recuperación, deriva         |
| `integration/comandos.test.ts`   | Parser y respuestas del chat                                                                                      |
| `integration/runtime.test.ts`    | Runtime completo manejado por las acciones de la UI: snapshot, escenario, ACK, reinicio, chat y validaciones      |
| `support/helpers.ts`             | Configuración de prueba compartida (no es un test)                                                                |

El CI de GitHub Actions ([.github/workflows/ci.yml](.github/workflows/ci.yml)) ejecuta lint, tipos, tests y build en cada push y PR.

## Limitaciones y próximos pasos

- **Rangos referenciales**: deben ser validados por el equipo técnico antes de cualquier uso real.
- Sin autenticación: cualquiera con el link puede operar el panel (aceptable para una demo; agregar login antes de producción).
- Estado por visitante y en memoria: no se comparte entre personas y se pierde al recargar la página.
  Para uso real, mover el motor a un backend con base compartida (ver [Conectar WhatsApp real](#conectar-whatsapp-real)).
- Próximos pasos sugeridos: integración con la fuente real de telemetría, WhatsApp real con plantillas aprobadas,
  turnos (a quién avisar según horario), reportes de eventos y bitácora de acciones.

Flujo de trabajo, ramas y commits: [CONTRIBUTING.md](.github/CONTRIBUTING.md) · Historial: [CHANGELOG.md](CHANGELOG.md)
