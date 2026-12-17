# Imagen de producción de Claudio (Render, Railway o cualquier host con Docker).
# Proceso Node persistente: el simulador, el motor de alertas y SSE corren dentro del servidor.

FROM node:26-slim AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci

FROM node:26-slim AS build
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1 NEXT_OUTPUT=standalone
COPY --from=deps /app/node_modules ./node_modules
COPY . .
RUN npm run build

FROM node:26-slim AS run
WORKDIR /app
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 PORT=3000 HOSTNAME=0.0.0.0
COPY --from=build /app/.next/standalone ./
COPY --from=build /app/.next/static ./.next/static
# Módulo nativo completo (incluye los binarios precompilados de SQLite).
COPY --from=build /app/node_modules/better-sqlite3 ./node_modules/better-sqlite3
# Configuración editable (rangos, módulos, destinatarios): se lee al arrancar.
COPY --from=build /app/config ./config
RUN mkdir -p data && chown -R node:node data
USER node
EXPOSE 3000
CMD ["node", "server.js"]
