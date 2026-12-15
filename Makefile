# Clinical Curator — everything runs through Docker Compose.
#   make up       first run: creates .env, builds, starts web + server + db + setup
#   make web-dev  iterate on the Expo app against the running stack
#   make check    pre-commit gate

.PHONY: help up down reset logs setup web-dev check

help: ## Show this help
	@echo Clinical Curator targets:
	@echo   up        Build and start the full stack (creates .env from .env.example if missing)
	@echo   down      Stop all containers; data volumes are preserved
	@echo   reset     Stop everything, DELETE all volumes, rebuild and start from scratch
	@echo   logs      Tail logs for all services (SERVICE=medplum-server make logs to filter)
	@echo   setup     Re-run the one-shot provisioning job (project, users, policies, bots, seed)
	@echo   web-dev   Run the Expo web app locally on http://localhost:8081 against the stack
	@echo   check     Typecheck + lint the app, build the setup job, validate the compose file

.env:
	@node -e "const fs=require('fs'); if(!fs.existsSync('.env')){fs.copyFileSync('.env.example','.env'); console.log('created .env from .env.example — set POSTGRES_PASSWORD, REDIS_PASSWORD and MEDPLUM_SUPER_ADMIN_* before first up');}"

up: .env ## Build and start the full stack
	docker compose up -d --build

down: ## Stop all containers
	docker compose down

reset: .env ## Wipe volumes and rebuild from scratch
	docker compose down -v
	docker compose up -d --build

logs: ## Tail logs (SERVICE=<name> to filter)
	docker compose logs -f $(SERVICE)

setup: ## Re-run the provisioning job
	docker compose up -d --build setup

web-dev: ## Expo web dev server (stack must be up)
	cd apps/clinical_app && npx expo start --web --port 8081

check: ## tsc + lint + setup build + compose validation
	cd apps/clinical_app && npx tsc --noEmit && npx expo lint
	cd medplum/setup && npm run build
	docker compose config -q
