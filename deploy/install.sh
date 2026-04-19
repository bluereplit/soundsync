#!/usr/bin/env bash
#
# SoundSync — system dependency installer for Ubuntu (22.04 / 24.04)
#
# Installs:
#   - Node.js 20.x  (via NodeSource)
#   - pnpm 9.x      (via corepack)
#   - PostgreSQL 16 (from Ubuntu repos)
#   - nginx         (reverse proxy + static host)
#   - build tools   (build-essential, git, curl, ca-certificates)
#
# Run as root (or with sudo):
#   sudo bash deploy/install.sh
#
set -euo pipefail

if [[ $EUID -ne 0 ]]; then
  echo "This script must be run as root. Try: sudo bash $0" >&2
  exit 1
fi

export DEBIAN_FRONTEND=noninteractive

echo "==> Updating apt indexes"
apt-get update -y

echo "==> Installing base packages"
apt-get install -y \
  ca-certificates \
  curl \
  git \
  gnupg \
  build-essential \
  ufw \
  nginx \
  postgresql \
  postgresql-contrib

echo "==> Installing Node.js 20.x from NodeSource"
if ! command -v node >/dev/null 2>&1 || [[ "$(node -v 2>/dev/null | sed 's/v//' | cut -d. -f1)" -lt 20 ]]; then
  curl -fsSL https://deb.nodesource.com/setup_20.x | bash -
  apt-get install -y nodejs
fi

echo "==> Enabling corepack and pnpm"
corepack enable
corepack prepare pnpm@9.15.0 --activate

echo "==> Enabling and starting services"
systemctl enable --now postgresql
systemctl enable --now nginx

echo
echo "Installed versions:"
echo "  node:    $(node -v)"
echo "  pnpm:    $(pnpm -v)"
echo "  psql:    $(psql --version)"
echo "  nginx:   $(nginx -v 2>&1)"
echo
echo "Done. Next: run  sudo bash deploy/setup.sh  to configure the database and build the app."
