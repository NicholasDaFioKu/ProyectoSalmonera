# Cómo contribuir

## Flujo de ramas

- `main` siempre estable (pasa CI). No se trabaja directo sobre `main`.
- Una rama por etapa o cambio: `feat/etapa-2-reglas`, `fix/escalamiento-ack`, `docs/readme-whatsapp`.
- Se integra con Pull Request hacia `main` (la plantilla de PR guía la revisión).
- Al cerrar cada etapa se crea un tag: `v0.1.0` (etapa 1) … `v0.5.0` (etapa 5), y se anota en `CHANGELOG.md`.

## Mensajes de commit: Conventional Commits

```
<tipo>(<ámbito opcional>): <descripción en imperativo>
```

| tipo       | uso                                         |
| ---------- | ------------------------------------------- |
| `feat`     | nueva funcionalidad                         |
| `fix`      | corrección de error                         |
| `test`     | agregar o ajustar tests                     |
| `docs`     | documentación                               |
| `refactor` | cambio interno sin cambiar comportamiento   |
| `chore`    | configuración, dependencias, tareas de repo |

Ejemplos: `feat(simulador): escenario falla de biofiltro`, `fix(alertas): no escalar alertas con ACK`.

## Antes de abrir un PR

```bash
npm run lint
npm run typecheck
npm test
```

El CI de GitHub Actions ejecuta lo mismo, más `npm run build`.

## Configuración y secretos

- Los rangos se editan en `config/parametros.json` (no en el código).
- Nunca subir `.env.local` ni tokens. Las variables necesarias están documentadas en `.env.example`.
- `data/*.db` no se versiona: la base SQLite se crea sola al iniciar.
