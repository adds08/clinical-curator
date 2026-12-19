# Build context: medplum/ (see docker-compose.yml services.setup.build)
FROM node:22.24.0-alpine AS build
WORKDIR /setup
COPY setup/package.json setup/package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY setup/tsconfig.json setup/tsconfig.bots.json ./
COPY setup/src ./src
# tsconfig.bots.json includes ../bots — keep the same layout as the local repo.
COPY bots /bots
RUN npm run build

FROM node:22.24.0-alpine
WORKDIR /setup
ENV NODE_ENV=production
COPY --from=build /setup/package.json ./package.json
COPY --from=build /setup/node_modules ./node_modules
COPY --from=build /setup/dist ./dist
COPY access-policies ./access-policies
COPY seed ./seed
COPY profiles ./profiles
COPY medplum.config.json ./medplum.config.json
CMD ["node", "dist/index.js"]