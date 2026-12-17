/** Arranca la simulación al iniciar el servidor (no durante `next build`). */
export async function register() {
  if (process.env.NEXT_RUNTIME !== 'nodejs') return;
  if (process.env.NEXT_PHASE === 'phase-production-build') return;
  const { getRuntime } = await import('./core/runtime');
  getRuntime();
}
