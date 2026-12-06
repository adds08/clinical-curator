#!/bin/sh
set -eu

# Serverpod reads database/Redis credentials from config/passwords.yaml.
# That file is intentionally gitignored, so containers materialise it from
# environment variables at startup instead of baking secrets into the image.
: "${DB_PASSWORD:?DB_PASSWORD must be set}"
: "${REDIS_PASSWORD:?REDIS_PASSWORD must be set}"

SERVICE_SECRET="${SERVICE_SECRET:-}"
JWT_REFRESH_TOKEN_HASH_PEPPER="${JWT_REFRESH_TOKEN_HASH_PEPPER:-$SERVICE_SECRET}"
JWT_HMAC_SHA512_PRIVATE_KEY="${JWT_HMAC_SHA512_PRIVATE_KEY:-$SERVICE_SECRET$SERVICE_SECRET}"
EMAIL_SECRET_HASH_PEPPER="${EMAIL_SECRET_HASH_PEPPER:-$SERVICE_SECRET}"

umask 077
cat > /app/config/passwords.yaml <<EOF
development:
  database: "${DB_PASSWORD}"
  redis: "${REDIS_PASSWORD}"
  serviceSecret: "${SERVICE_SECRET}"
  jwtRefreshTokenHashPepper: "${JWT_REFRESH_TOKEN_HASH_PEPPER}"
  jwtHmacSha512PrivateKey: "${JWT_HMAC_SHA512_PRIVATE_KEY}"
  emailSecretHashPepper: "${EMAIL_SECRET_HASH_PEPPER}"
production:
  database: "${DB_PASSWORD}"
  redis: "${REDIS_PASSWORD}"
  serviceSecret: "${SERVICE_SECRET}"
  jwtRefreshTokenHashPepper: "${JWT_REFRESH_TOKEN_HASH_PEPPER}"
  jwtHmacSha512PrivateKey: "${JWT_HMAC_SHA512_PRIVATE_KEY}"
  emailSecretHashPepper: "${EMAIL_SECRET_HASH_PEPPER}"
staging:
  database: "${DB_PASSWORD}"
  redis: "${REDIS_PASSWORD}"
  serviceSecret: "${SERVICE_SECRET}"
  jwtRefreshTokenHashPepper: "${JWT_REFRESH_TOKEN_HASH_PEPPER}"
  jwtHmacSha512PrivateKey: "${JWT_HMAC_SHA512_PRIVATE_KEY}"
  emailSecretHashPepper: "${EMAIL_SECRET_HASH_PEPPER}"
EOF

# Allow the same image to run the idempotent demo seed:
#   command: ["seed", "--mode", "mock"]
if [ "${1:-}" = "seed" ]; then
  shift
  exec /app/seed "$@"
fi

exec /app/server "$@"
