.PHONY: help prod-build prod-build-local prod-up prod-down prod-restart prod-logs prod-migrate prod-status prod-setup prod-deploy \
	nginx-up nginx-down nginx-restart nginx-logs ssl-init ssl-renew

# Domain for Let's Encrypt (must match server_name and certificate paths in nginx/conf.d/*.conf)
DOMAIN ?= slotmatch.example.com
SSL_EMAIL ?= admin@example.com

help: ## Show all available commands
	@echo "\033[36mAvailable commands:\033[0m"
	@grep -E '^[a-zA-Z_-]+:.*?## .*$$' $(MAKEFILE_LIST) | awk 'BEGIN {FS = ":.*?## "}; {printf "  \033[36m%-20s\033[0m %s\n", $$1, $$2}'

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
