import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  // better-sqlite3 es un módulo nativo: no se empaqueta, se carga desde node_modules en el servidor.
  serverExternalPackages: ['better-sqlite3'],
  // Salida autocontenida solo para la imagen Docker (deploy en Render/Railway).
  // En local se usa `npm start` normal, que no es compatible con "standalone".
  output: process.env.NEXT_OUTPUT === 'standalone' ? 'standalone' : undefined,
  // No generar AGENTS.md (instrucciones para asistentes de IA) en cada `next dev`.
  agentRules: false,
  experimental: { agentUpgrade: false },
};

export default nextConfig;
