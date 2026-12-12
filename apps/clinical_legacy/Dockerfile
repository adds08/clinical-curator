# Build the clinical Flutter web app and serve it with Caddy.
# Build from the repository root:
#   docker build -f apps/clinical/Dockerfile -t clinical-curator-web .
FROM ghcr.io/cirruslabs/flutter:stable AS build

WORKDIR /workspace
COPY . .

WORKDIR /workspace/apps/clinical
RUN flutter pub get
RUN flutter build web --release \
    --dart-define=ENV=mock \
    --dart-define=SERVERPOD_URL=http://localhost:3000/api/

FROM caddy:2-alpine AS runtime

COPY --from=build /workspace/apps/clinical/build/web /srv
COPY apps/clinical/Caddyfile /etc/caddy/Caddyfile

EXPOSE 80
