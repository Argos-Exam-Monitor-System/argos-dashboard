# syntax=docker/dockerfile:1
# Imagem da dashboard. O Compose de produção do argos-infra constrói esta imagem no servidor,
# a partir da tag do deploy, e passa os argumentos abaixo (INF-I4, INF-I8, SPEC-012 do argos-infra).
# O Vite grava esses valores no build: mudar o domínio ou o realm exige construir de novo.

FROM node:24-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN --mount=type=cache,target=/root/.npm npm ci --no-audit --no-fund
COPY . .
# Em produção a API fica no mesmo domínio, em /api, então a URL base fica vazia.
ARG VITE_API_BASE_URL=""
ARG VITE_DATA_SOURCE=api
ARG VITE_APP_NAME="ARGOS Dashboard"
ARG VITE_KEYCLOAK_URL
ARG VITE_KEYCLOAK_REALM=argos
ARG VITE_KEYCLOAK_CLIENT_ID=argos-dashboard
RUN test -n "$VITE_KEYCLOAK_URL" || { echo "Informe VITE_KEYCLOAK_URL com --build-arg." >&2; exit 1; }
RUN npm run build

# Nginx sem privilégios, na porta 8080, servindo a SPA.
FROM nginxinc/nginx-unprivileged:1.28-alpine
COPY docker/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html
EXPOSE 8080
