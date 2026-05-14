.PHONY: help install validate-env db-create db-status run dev prisma-generate prisma-migrate check test prod-build prod-build-local prod-up prod-down prod-restart prod-logs prod-migrate prod-status prod-setup prod-deploy \
	nginx-up nginx-down nginx-restart nginx-logs ssl-init ssl-renew

# Domain for Let's Encrypt (must match server_name and certificate paths in nginx/conf.d/*.conf)
DOMAIN ?= slotmatch.example.com
SSL_EMAIL ?= admin@example.com

# Local PostgreSQL connection used by db-create/db-status.
DB_NAME ?= slotmatch
DB_USER ?= $(shell whoami)
DB_HOST ?= localhost
DB_PORT ?= 5432

help: ## Show all available commands
	@echo "\033[36mAvailable commands:\033[0m"
	@grep -E '^[a-zA-Z_-]+:.*?## .*$$' $(MAKEFILE_LIST) | awk 'BEGIN {FS = ":.*?## "}; {printf "  \033[36m%-20s\033[0m %s\n", $$1, $$2}'

# --- Local development

install: validate-env ## Install dependencies and prepare the local database
	@echo "\033[36mInstalling npm dependencies...\033[0m"
	@npm ci
	@echo "\033[36mGenerating Prisma client...\033[0m"
	@npx prisma generate
	@echo "\033[36mApplying local Prisma migrations...\033[0m"
	@npx prisma migrate dev

validate-env: .env ## Check that local environment variables are configured
	@if grep -q 'postgresql://USER:PASSWORD@localhost:5432/slotmatch' .env; then \
		echo "\033[33mSetup paused: .env still has the example DATABASE_URL.\033[0m"; \
		echo "Edit .env and set DATABASE_URL to your local PostgreSQL connection string."; \
		echo "Example: DATABASE_URL=\"postgresql://$(DB_USER)@localhost:5432/slotmatch\""; \
		exit 1; \
	fi

db-create: ## Create the local PostgreSQL database if it does not exist
	@command -v createdb >/dev/null || { echo "\033[31mcreatedb was not found. Install PostgreSQL client tools first.\033[0m"; exit 1; }
	@echo "\033[36mCreating database $(DB_NAME) on $(DB_HOST):$(DB_PORT) as $(DB_USER)...\033[0m"
	@if createdb -h $(DB_HOST) -p $(DB_PORT) -U $(DB_USER) $(DB_NAME) 2>/tmp/slotmatch-createdb.err; then \
		echo "\033[32mDatabase $(DB_NAME) created.\033[0m"; \
	elif grep -q "already exists" /tmp/slotmatch-createdb.err; then \
		echo "\033[32mDatabase $(DB_NAME) already exists.\033[0m"; \
	else \
		cat /tmp/slotmatch-createdb.err; \
		exit 1; \
	fi

db-status: ## Check whether the local PostgreSQL database exists
	@command -v psql >/dev/null || { echo "\033[31mpsql was not found. Install PostgreSQL client tools first.\033[0m"; exit 1; }
	@result=$$(psql -h $(DB_HOST) -p $(DB_PORT) -U $(DB_USER) -d postgres -tAc "SELECT 1 FROM pg_database WHERE datname='$(DB_NAME)'"); \
	if [ "$$result" = "1" ]; then \
		echo "\033[32mDatabase $(DB_NAME) exists.\033[0m"; \
	else \
		echo "\033[33mDatabase $(DB_NAME) does not exist.\033[0m"; \
	fi

run: ## Run the local development server
	@npm run dev

dev: run ## Alias for run

prisma-generate: ## Generate Prisma client
	@npx prisma generate

prisma-migrate: ## Apply local Prisma migrations
	@npx prisma migrate dev

check: ## Run lint, Prisma generate, typecheck, and unit tests
	@npm run ci

test: ## Run unit tests
	@npm run test

.env:
	@cp .env.example .env
	@echo "\033[33mSetup paused: created .env from .env.example.\033[0m"
	@echo "Edit .env and set DATABASE_URL to your local PostgreSQL connection string."
	@echo "Then run 'make install' again."
	@exit 1

# --- Production (app + Postgres) — requires .env and external network slotmatch-network

prod-build: ## Pull app image from GHCR (set APP_IMAGE and IMAGE_TAG in .env)
	@echo "\033[36mPulling production app image...\033[0m"
	@docker compose -f docker-compose.prod.yml pull app

prod-build-local: ## Build app image locally (uses docker-compose.build.yml; NEXT_PUBLIC_* in .env)
	@echo "\033[36mBuilding production app image locally...\033[0m"
	@docker compose -f docker-compose.prod.yml -f docker-compose.build.yml build --pull

prod-up: ## Start production services (app, postgres)
	@echo "\033[36mStarting production services...\033[0m"
	@docker compose -f docker-compose.prod.yml up -d

prod-down: ## Stop production services
	@echo "\033[36mStopping production services...\033[0m"
	@docker compose -f docker-compose.prod.yml down --remove-orphans

prod-restart: ## Restart production services
	@echo "\033[36mRestarting production services...\033[0m"
	@docker compose -f docker-compose.prod.yml restart

prod-logs: ## Show production logs (optional: SERVICE=app or SERVICE=postgres)
	@docker compose -f docker-compose.prod.yml logs -f $(SERVICE)

prod-migrate: ## Run Prisma migrations (app container must be running)
	@echo "\033[36mRunning database migrations...\033[0m"
	@docker compose -f docker-compose.prod.yml exec app node node_modules/prisma/build/index.js migrate deploy

prod-status: ## Check production app stack and nginx
	@echo "\033[36m=== Production app stack ===\033[0m"
	@docker compose -f docker-compose.prod.yml ps
	@echo ""
	@echo "\033[36m=== Nginx & Certbot ===\033[0m"
	@docker compose -f nginx/docker-compose.nginx.yml ps
	@echo ""
	@echo "\033[36m=== Docker network ===\033[0m"
	@docker network inspect slotmatch-network --format '{{range .Containers}}{{.Name}}: {{.IPv4Address}}{{"\n"}}{{end}}' 2>/dev/null || echo "Network not found"

prod-setup: ## Create network, start app stack, migrate, start nginx (see DEPLOYMENT.md for first-time SSL)
	@echo "\033[36mCreating Docker network...\033[0m"
	@docker network create slotmatch-network || true
	@echo "\033[36mStarting production services...\033[0m"
	@$(MAKE) prod-up
	@sleep 10
	@echo "\033[36mRunning database migrations...\033[0m"
	@$(MAKE) prod-migrate
	@echo "\033[36mStarting nginx...\033[0m"
	@$(MAKE) nginx-up
	@echo "\033[32mProduction setup complete.\033[0m"
	@echo ""
	@echo "First time with TLS: if nginx fails (missing certs), see DEPLOYMENT.md — Initial TLS."
	@echo "Then: make ssl-init DOMAIN=your.domain SSL_EMAIL=you@example.com"

prod-deploy: ## Pull latest git, pull app image from GHCR, restart app stack and nginx
	@echo "\033[36mPulling latest changes...\033[0m"
	@git pull
	@echo "\033[36mPulling production app image...\033[0m"
	@$(MAKE) prod-build
	@echo "\033[36mStopping nginx and app stack...\033[0m"
	@$(MAKE) nginx-down prod-down
	@echo "\033[36mStarting production services...\033[0m"
	@$(MAKE) prod-up
	@sleep 10
	@echo "\033[36mRunning migrations...\033[0m"
	@$(MAKE) prod-migrate
	@echo "\033[36mStarting nginx...\033[0m"
	@$(MAKE) nginx-up
	@echo "\033[32mDeployment complete.\033[0m"

# --- Nginx + Certbot (run from repo root; compose file paths are under nginx/)

nginx-up: ## Start nginx and certbot
	@echo "\033[36mStarting nginx and certbot...\033[0m"
	@docker compose -f nginx/docker-compose.nginx.yml up -d

nginx-down: ## Stop nginx and certbot
	@echo "\033[36mStopping nginx and certbot...\033[0m"
	@docker compose -f nginx/docker-compose.nginx.yml down --remove-orphans

nginx-restart: ## Restart nginx
	@echo "\033[36mRestarting nginx...\033[0m"
	@docker compose -f nginx/docker-compose.nginx.yml restart nginx

nginx-logs: ## Follow nginx logs
	@docker compose -f nginx/docker-compose.nginx.yml logs -f nginx

ssl-init: ## Request Let's Encrypt certs (nginx must serve port 80; set DOMAIN and SSL_EMAIL)
	@echo "\033[36mRequesting certificate for $(DOMAIN)...\033[0m"
	@echo "\033[33mEnsure DNS points here and nginx is running with HTTP (port 80) reachable.\033[0m"
	@docker compose -f nginx/docker-compose.nginx.yml run --rm certbot certonly \
		--webroot \
		--webroot-path=/var/www/certbot \
		--email $(SSL_EMAIL) \
		--agree-tos \
		--no-eff-email \
		-d $(DOMAIN)
	@echo "\033[36mRestarting nginx...\033[0m"
	@$(MAKE) nginx-restart
	@echo "\033[32mCertificate installed for $(DOMAIN)\033[0m"

ssl-renew: ## Renew certificates manually
	@echo "\033[36mRenewing SSL certificates...\033[0m"
	@docker compose -f nginx/docker-compose.nginx.yml run --rm certbot renew
	@$(MAKE) nginx-restart
	@echo "\033[32mRenew step finished.\033[0m"
