# Cómo contribuir

## Flujo de trabajo: GitHub Flow + Vercel

- `main` = **producción en Vercel**: cada merge a `main` se despliega solo. Nunca se commitea directo en `main`.
- Cada cambio va en una **rama corta creada desde `main`**:

  | Prefijo    | Uso                             | Ejemplo                       |
  | ---------- | ------------------------------- | ----------------------------- |
  | `feature/` | nueva funcionalidad             | `feature/escenario-biofiltro` |
  | `fix/`     | corrección de error             | `fix/escalamiento-ack`        |
  | `docs/`    | documentación                   | `docs/readme-whatsapp`        |
  | `chore/`   | configuración, dependencias, CI | `chore/setup-github-flow`     |

- La rama se integra a `main` mediante **Pull Request** (`gh pr create`). Vercel genera un **preview** del PR
  para revisarlo antes de mergear, y el CI debe pasar.
- Después del merge, la rama se borra (en GitHub y en local).

```bash
git switch main && git pull                 # partir siempre desde main actualizado
git switch -c feature/mi-cambio             # rama corta
# ... cambios + commits convencionales ...
git push -u origin feature/mi-cambio
gh pr create --base main --fill             # abre el PR (usa la plantilla)
gh pr merge --squash --delete-branch        # cuando el CI y el preview estén ok
git switch main && git pull && git branch -d feature/mi-cambio
```

## Mensajes de commit: Conventional Commits

```
<tipo>(<ámbito opcional>): <descripción en imperativo>
```

| tipo       | uso                                         |
| ---------- | ------------------------------------------- |
| `feat`     | nueva funcionalidad                         |
| `fix`      | corrección de error                         |
| `docs`     | documentación                               |
| `chore`    | configuración, dependencias, tareas de repo |
| `refactor` | cambio interno sin cambiar comportamiento   |
| `test`     | agregar o ajustar tests                     |

Ejemplos: `feat(simulador): escenario falla de biofiltro`, `fix(alertas): no escalar alertas con ACK`.

Los cambios visibles para el usuario se anotan en `CHANGELOG.md`.

## Antes de abrir un PR

```bash
npm run lint
npm run typecheck
npm test
npm run build
```

El CI de GitHub Actions ejecuta lo mismo en cada PR hacia `main`.

## Configuración y secretos

- Los rangos se editan en `config/parametros.json` (no en el código).
- Nunca subir `.env.local` ni tokens. Las variables necesarias están documentadas en `.env.example`.
