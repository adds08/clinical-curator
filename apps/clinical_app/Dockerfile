# Clinical Curator web app: Expo web export served by Caddy.
# Build context: apps/clinical_app (see docker-compose.yml services.web.build).

FROM node:22.24.0-alpine AS build
WORKDIR /app
# .npmrc carries legacy-peer-deps=true (see the comment inside it).
COPY package.json package-lock.json .npmrc ./
RUN npm ci --no-audit --no-fund
COPY . .
# EXPO_PUBLIC_* values are inlined into the bundle at export time.
ARG EXPO_PUBLIC_MEDPLUM_URL=http://localhost:8103/
ARG EXPO_PUBLIC_CLIENT_ID=
ARG EXPO_PUBLIC_DEMO_ACCOUNTS=0
ARG EXPO_PUBLIC_APP_SURFACE=all
ENV EXPO_PUBLIC_MEDPLUM_URL=$EXPO_PUBLIC_MEDPLUM_URL
ENV EXPO_PUBLIC_CLIENT_ID=$EXPO_PUBLIC_CLIENT_ID
ENV EXPO_PUBLIC_DEMO_ACCOUNTS=$EXPO_PUBLIC_DEMO_ACCOUNTS
ENV EXPO_PUBLIC_APP_SURFACE=$EXPO_PUBLIC_APP_SURFACE
ENV APP_SURFACE=$EXPO_PUBLIC_APP_SURFACE
ENV EXPO_NO_TELEMETRY=1
RUN npx expo export -p web

FROM caddy:2.11.9-alpine
COPY Caddyfile /etc/caddy/Caddyfile
COPY --from=build /app/dist /srv
EXPOSE 80