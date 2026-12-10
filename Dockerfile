# Multi-stage production Dockerfile for FINDIT AI (Google Cloud Run)
FROM node:22-slim AS builder

WORKDIR /app

# Copy client & server manifests
COPY client/package*.json ./client/
COPY server/package*.json ./server/

# Deterministic dependency installation
RUN npm --prefix client ci && npm --prefix server ci

# Copy source code
COPY client ./client
COPY server ./server

# Build frontend SPA (accepts Vite build args for public Firebase web SDK config only; no secrets)
ARG VITE_API_BASE_URL=/api
ARG VITE_FIREBASE_API_KEY
ARG VITE_FIREBASE_AUTH_DOMAIN
ARG VITE_FIREBASE_PROJECT_ID=find-it-ai-8d510
ARG VITE_FIREBASE_DATABASE_ID=find-itai
ARG VITE_FIREBASE_STORAGE_BUCKET=find-it-ai-8d510.firebasestorage.app
ARG VITE_FIREBASE_MESSAGING_SENDER_ID
ARG VITE_FIREBASE_APP_ID

ENV VITE_API_BASE_URL=$VITE_API_BASE_URL
ENV VITE_FIREBASE_API_KEY=$VITE_FIREBASE_API_KEY
ENV VITE_FIREBASE_AUTH_DOMAIN=$VITE_FIREBASE_AUTH_DOMAIN
ENV VITE_FIREBASE_PROJECT_ID=$VITE_FIREBASE_PROJECT_ID
ENV VITE_FIREBASE_DATABASE_ID=$VITE_FIREBASE_DATABASE_ID
ENV VITE_FIREBASE_STORAGE_BUCKET=$VITE_FIREBASE_STORAGE_BUCKET
ENV VITE_FIREBASE_MESSAGING_SENDER_ID=$VITE_FIREBASE_MESSAGING_SENDER_ID
ENV VITE_FIREBASE_APP_ID=$VITE_FIREBASE_APP_ID

RUN npm --prefix client run build
RUN npm --prefix server run build

# Production runtime stage
FROM node:22-slim AS runner

WORKDIR /app
ENV NODE_ENV=production
ENV PORT=8080

COPY server/package*.json ./server/
RUN npm --prefix server ci --omit=dev

COPY --from=builder --chown=node:node /app/server/dist ./server/dist
COPY --from=builder --chown=node:node /app/client/dist ./client/dist

USER node
EXPOSE 8080

CMD ["node", "server/dist/index.js"]
