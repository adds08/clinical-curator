# Build from the repository root:
#   docker build -f clinical_curator_server/Dockerfile -t clinical-curator-server .
#
# The server depends on the sibling generated client package, so the build
# context must include both clinical_curator_server/ and clinical_curator_client/.
FROM dart:3.9 AS build

WORKDIR /app

COPY clinical_curator_client/ ./clinical_curator_client/
COPY clinical_curator_server/ ./clinical_curator_server/

WORKDIR /app/clinical_curator_server

RUN dart pub get
RUN dart compile exe bin/main.dart -o bin/server
RUN dart compile exe bin/seed.dart -o bin/seed

# Runtime image. Use the official Dart image so the AOT binary has its
# runtime libraries available, then run as an unprivileged user.
FROM dart:3.9 AS runtime

RUN apt-get update \
    && apt-get install -y --no-install-recommends ca-certificates curl \
    && rm -rf /var/lib/apt/lists/* \
    && useradd --system --create-home --uid 10001 clinical

WORKDIR /app

COPY --from=build /app/clinical_curator_server/bin/server ./server
COPY --from=build /app/clinical_curator_server/bin/seed ./seed
COPY --from=build /app/clinical_curator_server/config ./config
COPY --from=build /app/clinical_curator_server/web ./web
COPY --from=build /app/clinical_curator_server/migrations ./migrations
COPY --from=build /app/clinical_curator_server/lib/src/generated/protocol.yaml ./lib/src/generated/protocol.yaml
COPY --from=build /app/clinical_curator_server/docker-entrypoint.sh ./docker-entrypoint.sh

RUN chmod +x ./server ./seed ./docker-entrypoint.sh \
    && chown -R clinical:clinical /app

USER clinical

ENV runmode=production
ENV serverid=default
ENV logging=normal
ENV role=monolith

EXPOSE 8080
EXPOSE 8081
EXPOSE 8082

HEALTHCHECK --interval=30s --timeout=5s --start-period=30s --retries=3 \
    CMD curl -fsS http://localhost:8080/ || exit 1

ENTRYPOINT ["./docker-entrypoint.sh"]
CMD ["--mode=production", "--server-id=default", "--logging=normal", "--role=monolith", "--apply-migrations"]
