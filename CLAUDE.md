# Claudio · Alertas de calidad de agua RAS

Prototipo con datos simulados (Next.js 16 + React 19 + TypeScript). La simulación corre completa en el
navegador y la app se publica en **Vercel**. Detalle en [README.md](README.md).

- Trabajar y responder siempre **en español**.
- Scripts disponibles (no inventar otros): `dev`, `build`, `start`, `lint`, `typecheck`, `test`,
  `format`, `format:check`, `sim`. Antes de dar un cambio por terminado: `lint`, `typecheck`, `test` y `build`.
- En Windows/PowerShell usar `npm.cmd` si `npm` está bloqueado por la política de ejecución.

## Flujo de trabajo Git

GitHub Flow con despliegue en Vercel. Detalle y comandos en [.github/CONTRIBUTING.md](.github/CONTRIBUTING.md).

- `main` = **producción en Vercel**. **Nunca se commitea directo en `main`.**
- Cada cambio va en una **rama corta creada desde `main`**: `feature/<nombre>`, `fix/<nombre>`,
  `docs/<nombre>` o `chore/<nombre>`.
- Commits con **Conventional Commits**: `feat:`, `fix:`, `docs:`, `chore:`, `refactor:` (y `test:`).
- La rama se integra a `main` mediante **PR** (`gh pr create`) y **se borra después del merge**.
- Cada PR debe pasar el CI (`.github/workflows/ci.yml`: lint, tipos, tests y build) y revisarse en el
  **preview de Vercel** antes de mergear (checklist en `.github/pull_request_template.md`).

### Quién ejecuta git

- **El usuario escribe a mano todos los comandos que cambian el repo**: crear o cambiar de rama, `add`,
  `commit`, `push`, abrir y mergear PRs, borrar ramas. Claude no los ejecuta: los entrega listos para
  copiar, en el orden correcto y con el mensaje de commit convencional propuesto.
- Claude sí puede ejecutar comandos de solo lectura para revisar el estado (`git status`, `git log`,
  `git diff`, `gh pr view`, `gh run list`…).
- Antes de proponer el `push` y antes de proponer abrir el PR, preguntar al usuario.
- Si Claude detecta que se está trabajando sobre `main`, avisar y proponer la rama adecuada antes de seguir.
