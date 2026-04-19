#!/usr/bin/env bash
#
# SoundSync — application setup script.
#
# Creates a PostgreSQL database + user, writes /etc/soundsync.env,
# installs Node deps, pushes the DB schema, and builds both the
# api-server and the soundsync frontend.
#
# Run from the repo root as root (or with sudo):
#   sudo bash deploy/setup.sh
#
# Override defaults via env vars before invoking, e.g.:
#   sudo DB_NAME=soundsync DB_USER=soundsync DB_PASSWORD=secret bash deploy/setup.sh
#
set -euo pipefail

if [[ $EUID -ne 0 ]]; then
  echo "This script must be run as root. Try: sudo bash $0" >&2
  exit 1
fi

REPO_ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$REPO_ROOT"

DB_NAME="${DB_NAME:-soundsync}"
DB_USER="${DB_USER:-soundsync}"
DB_PASSWORD="${DB_PASSWORD:-$(openssl rand -hex 16)}"
APP_PORT="${APP_PORT:-8080}"
ENV_FILE="${ENV_FILE:-/etc/soundsync.env}"
RUN_USER="${RUN_USER:-${SUDO_USER:-$(logname 2>/dev/null || echo root)}}"

echo "==> Repo:    $REPO_ROOT"
echo "==> DB name: $DB_NAME"
echo "==> DB user: $DB_USER"
echo "==> Run as:  $RUN_USER"
echo "==> Env:     $ENV_FILE"

echo "==> Configuring PostgreSQL role and database"
sudo -u postgres psql <<SQL
DO \$\$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = '${DB_USER}') THEN
    CREATE ROLE ${DB_USER} LOGIN PASSWORD '${DB_PASSWORD}';
  ELSE
    ALTER ROLE ${DB_USER} WITH LOGIN PASSWORD '${DB_PASSWORD}';
  END IF;
END
\$\$;
SQL

if ! sudo -u postgres psql -tAc "SELECT 1 FROM pg_database WHERE datname='${DB_NAME}'" | grep -q 1; then
  sudo -u postgres createdb -O "${DB_USER}" "${DB_NAME}"
fi

sudo -u postgres psql -c "GRANT ALL PRIVILEGES ON DATABASE ${DB_NAME} TO ${DB_USER};"

DATABASE_URL="postgresql://${DB_USER}:${DB_PASSWORD}@127.0.0.1:5432/${DB_NAME}"

echo "==> Writing ${ENV_FILE}"
SESSION_SECRET="$(openssl rand -hex 32)"
umask 077
cat > "${ENV_FILE}" <<EOF
# SoundSync runtime environment
DATABASE_URL=${DATABASE_URL}
SESSION_SECRET=${SESSION_SECRET}
PORT=${APP_PORT}
NODE_ENV=production
EOF
chown root:root "${ENV_FILE}"
chmod 600 "${ENV_FILE}"
umask 022

echo "==> Installing pnpm dependencies (as ${RUN_USER})"
sudo -u "${RUN_USER}" -H bash -lc "cd '${REPO_ROOT}' && pnpm install --frozen-lockfile"

echo "==> Pushing database schema"
sudo -u "${RUN_USER}" -H bash -lc "cd '${REPO_ROOT}' && DATABASE_URL='${DATABASE_URL}' pnpm --filter @workspace/db run push"

echo "==> Building api-server"
sudo -u "${RUN_USER}" -H bash -lc "cd '${REPO_ROOT}' && pnpm --filter @workspace/api-server run build"

echo "==> Building soundsync frontend"
sudo -u "${RUN_USER}" -H bash -lc "cd '${REPO_ROOT}' && PORT=${APP_PORT} BASE_PATH=/ pnpm --filter @workspace/soundsync run build"

echo
echo "Setup complete."
echo
echo "Next steps:"
echo "  1. Install the systemd unit:   sudo bash deploy/install-service.sh"
echo "  2. Install the nginx config:   sudo bash deploy/install-nginx.sh"
echo "  3. Browse to http://<server-ip>/"
