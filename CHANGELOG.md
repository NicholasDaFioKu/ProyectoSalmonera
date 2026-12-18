# Changelog

Formato basado en [Keep a Changelog](https://keepachangelog.com/es-ES/1.1.0/) y [SemVer](https://semver.org/lang/es/).

## [Sin publicar]

## [0.7.0] - Rediseño con navegación por páginas (2026-12-18)

### Agregado

- Navegación lateral (inferior en móvil) con cuatro páginas: **Monitoreo** (`/`), **Alertas** (`/alertas`),
  **WhatsApp** (`/whatsapp`) y **Simulación** (`/simulacion`). La simulación continúa al cambiar de página.
- Indicadores resumen, filtros de alertas por módulo y severidad, contador de mensajes sin leer y atajos de
  ACK en el chat.
- Flujo de trabajo **GitHub Flow**: `main` = producción en Vercel, ramas cortas `feature/`, `fix/`, `docs/`,
  `chore/`, integración por PR con preview de Vercel. Reglas en `CLAUDE.md` y `.github/CONTRIBUTING.md`.
- Plantilla de PR con checklist (CI en verde, revisado en el preview de Vercel).

### Cambiado

- La plataforma pasa a llamarse **Vigía RAS** (barra lateral, título de la pestaña, carga y README). Claudio sigue
  siendo el agente que envía las alertas y responde en el chat.
- Rediseño visual: el chat y los controles salen de la página principal; iconos propios en lugar de emojis en la
  interfaz; unidades en las tarjetas y rango óptimo de O₂ en el minigráfico.
- CI solo en PRs hacia `main` y pushes a `main`, cancelando ejecuciones anteriores del mismo PR.
- Despliegue en Vercel por integración con GitHub (desde la web) en lugar de la CLI; se quita `.vercelignore`.

## [0.6.0] - Publicación en Vercel

### Cambiado

- **La simulación corre completa en el navegador**: el simulador, el motor de alertas y el asistente del chat
  se ejecutan en la pestaña de cada visitante, con repositorio en memoria (`src/core/runtime.ts`). Vercel solo
  entrega la página. Cada visitante tiene su propia simulación y al recargar parte de cero. Indicador
  "en vivo · local" en la cabecera.
- `src/core/acciones.ts`: estado inicial, chat, simulador, mediciones manuales y ACK como funciones tipadas;
  `useClaudio` las expone a los componentes y escucha el bus de eventos directamente.
- `npm run sim` (CLI) usa el repositorio en memoria.

### Agregado

- Publicación con la CLI de Vercel (paso a paso en el README) y `.vercelignore`.
- Test de integración del runtime y las acciones (`tests/integration/runtime.test.ts`).

### Eliminado

- Rutas `/api/*`, Server-Sent Events, `instrumentation.ts` y persistencia SQLite (`better-sqlite3`).
- Despliegue en Render/Railway (`Dockerfile`, `.dockerignore`, `render.yaml`) y el link temporal con cloudflared.

## [0.5.0] - Etapa 5: documentación y deploy

### Agregado

- README completo: guion de demo, arquitectura (diagrama), configuración, reglas, comandos y cómo conectar
  WhatsApp real (Twilio Sandbox / Meta Cloud API) y sensores reales.
- `Dockerfile` (salida standalone de Next) y `render.yaml` para deploy en Render; instrucciones para Railway
  y para link temporal con cloudflared.

## [0.4.0] - Etapa 4: dashboard y panel de control

### Agregado

- Página única con 3 columnas (pestañas en móvil): dashboard, WhatsApp simulado y panel de control.
- Runtime del servidor (singleton) que restaura el estado desde SQLite al reiniciar; arranque vía `instrumentation.ts`.
- API: `/api/state` (snapshot), `/api/stream` (SSE), `/api/sim`, `/api/chat`, `/api/manual`, `/api/alertas/[id]/ack`.
- Tarjetas por módulo con semáforo (icono + texto), valores clave y mini-gráfico de O₂ de la última hora.
- Detalle por módulo: gráfico por parámetro con bandas óptimo/advertencia/crítico y mediciones manuales
  superpuestas (1 h / 3 h / 6 h), más vista de tabla.
- Panel: play/pausa/paso, velocidad, inyección de escenarios, medición manual (con "simular lectura lab"),
  tabla de alertas con ACK y botón "Reiniciar demo".

### Cambiado

- Next.js 14 → 16 (la rama 14 tiene vulnerabilidades críticas sin parche).

## [0.3.0] - Etapa 3: canal WhatsApp simulado y comandos

### Agregado

- Interfaz `NotificationChannel`, `SimulatedWhatsAppChannel` y stubs `TwilioWhatsAppChannel` / `MetaCloudApiChannel`.
- `Mensajeria`: conversación por grupo persistida en SQLite y publicada en el bus.
- Parser de comandos (`estado`, `M3`, `ACK A-0231`, `manual M3 O2 7.9`, `alertas`, `ayuda`) y `Asistente`.

## [0.2.0] - Etapa 2: motor de reglas y alertas

### Agregado

- `AlertEngine` con las 8 reglas: rango por etapa, persistencia, tendencia, contraste telemetría vs manual,
  sensor plano / sin datos, deduplicación + cooldown, escalamiento a jefatura y cierre con ✅ NORMALIZADO.
- Formato de mensajes WhatsApp (≤ 4 líneas) y ruteo de destinatarios.
- Orquestador `Claudio`, bus de eventos e historial en memoria.
- Tests de reglas, alertas y criterios de aceptación de punta a punta.
- CLI `npm run sim` muestra los mensajes que se enviarían.

## [0.1.0] - Etapa 1: modelo de datos, configuración y simulador

### Agregado

- Proyecto Next.js 16 + TypeScript + Tailwind 4 + Vitest, con ESLint/Prettier y CI en GitHub Actions.
- Modelo de datos (`src/domain/types.ts`): módulos, etapas, lecturas, alertas, mensajes y escenarios.
- Configuración editable en `config/`: rangos por etapa y tipo de agua (`parametros.json`), módulos M1–M6,
  destinatarios y parámetros de simulación/reglas.
- Validación de la configuración al arrancar, con mensajes claros.
- Química del agua: NH₃ no ionizado (Emerson + corrección por salinidad) y % saturación de O₂ (Benson & Krause).
- Simulador de telemetría (interfaz `TelemetrySource`): valores base, ruido gaussiano, ciclo diario y de alimentación,
  7 escenarios de falla/sensor y mediciones manuales automáticas con error de instrumento ±2 %.
- Persistencia SQLite (`better-sqlite3`) con interfaz `Repositorio` (más implementación en memoria para tests).
- CLI `npm run sim` con log en consola e inyección de escenarios.
- Tests: química (NH₃, O₂) y simulador.
