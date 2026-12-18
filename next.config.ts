import type { NextConfig } from 'next';

/**
 * La app se publica en Vercel. Toda la simulación corre en el navegador (src/core/runtime.ts):
 * el servidor solo entrega la página.
 */
const nextConfig: NextConfig = {
  // No generar AGENTS.md (instrucciones para asistentes de IA) en cada `next dev`.
  agentRules: false,
  experimental: { agentUpgrade: false },
};

export default nextConfig;
