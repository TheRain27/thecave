# ── Fase 1: construir el frontend ─────────────────────────────────────────────
FROM node:20-alpine AS build-client

WORKDIR /app/client
COPY client/package*.json ./
RUN npm install
COPY client/ ./
RUN npm run build

# ── Fase 2: servidor final ─────────────────────────────────────────────────────
FROM node:20-alpine

WORKDIR /app

# Instalar dependencias del servidor
COPY server/package*.json ./server/
RUN cd server && npm install --production

# Copiar código del servidor
COPY server/ ./server/

# Copiar el frontend compilado donde Express lo sirve
COPY --from=build-client /app/client/dist ./client/dist

EXPOSE 3000

CMD ["node", "server/index.js"]
