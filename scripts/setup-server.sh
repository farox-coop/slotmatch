#!/usr/bin/env bash
set -euo pipefail

GREEN='\033[0;32m'
BLUE='\033[0;34m'
YELLOW='\033[1;33m'
NC='\033[0m'

echo -e "${BLUE}================================${NC}"
echo -e "${BLUE}SlotMatch — server setup${NC}"
echo -e "${BLUE}================================${NC}"
echo ""

if [[ "${OSTYPE:-}" != linux-gnu* ]]; then
  echo -e "${YELLOW}Warning: This script is intended for Linux (e.g. Ubuntu on Lightsail).${NC}"
  read -r -p "Continue anyway? (y/N) " reply
  if [[ ! ${reply:-} =~ ^[Yy]$ ]]; then
    exit 1
  fi
fi

echo -e "${BLUE}[1/5] Updating system packages...${NC}"
sudo apt-get update
sudo apt-get upgrade -y

echo -e "${BLUE}[2/5] Installing make and curl...${NC}"
sudo apt-get install -y make curl
echo -e "${GREEN}Essential tools installed${NC}"

echo -e "${BLUE}[3/5] Installing Docker...${NC}"
if command -v docker &>/dev/null; then
  echo -e "${GREEN}Docker is already installed${NC}"
  docker --version
else
  curl -fsSL https://get.docker.com -o /tmp/get-docker.sh
  sudo sh /tmp/get-docker.sh
  rm -f /tmp/get-docker.sh
  echo -e "${GREEN}Docker installed${NC}"
fi

echo -e "${BLUE}[4/5] Docker group membership...${NC}"
if groups "$USER" | grep -q '\bdocker\b'; then
  echo -e "${GREEN}User already in docker group${NC}"
else
  sudo usermod -aG docker "$USER"
  echo -e "${GREEN}User added to docker group (log out and back in for it to apply)${NC}"
fi

echo -e "${BLUE}[5/5] Docker Compose plugin...${NC}"
if docker compose version &>/dev/null; then
  echo -e "${GREEN}docker compose available${NC}"
  docker compose version
else
  echo -e "${YELLOW}docker compose plugin not found — install Docker from get.docker.com (includes compose v2).${NC}"
fi

echo ""
echo -e "${GREEN}================================${NC}"
echo -e "${GREEN}Setup complete${NC}"
echo -e "${GREEN}================================${NC}"
echo ""
echo "Next steps:"
echo "  1. Clone SlotMatch and cd into the repo"
echo "  2. cp .env.production.example .env — set APP_IMAGE (ghcr.io/<owner>/slotmatch-app), POSTGRES_*, IMAGE_TAG"
echo "  3. Prepare Postgres data dir: sudo mkdir -p /mnt/postgres-data && sudo chown -R \"\$USER:\$USER\" /mnt/postgres-data"
echo "  4. Update nginx/conf.d server_name and SSL paths to your domain"
echo "  5. Follow DEPLOYMENT.md for make prod-setup, ssl-init, and prod-deploy"
echo ""
