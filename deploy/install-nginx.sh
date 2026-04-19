#!/usr/bin/env bash
#
# Install the SoundSync nginx site config and reload nginx.
#
# Override defaults via env:
#   SERVER_NAME=soundsync.example.com sudo bash deploy/install-nginx.sh
#
set -euo pipefail

if [[ $EUID -ne 0 ]]; then
  echo "This script must be run as root. Try: sudo bash $0" >&2
  exit 1
fi

REPO_ROOT="$(cd "$(dirname "$0")/.." && pwd)"
SERVER_NAME="${SERVER_NAME:-_}"
ROOT_DIR="${REPO_ROOT}/artifacts/soundsync/dist/public"

if [[ ! -d "${ROOT_DIR}" ]]; then
  echo "Frontend build not found at ${ROOT_DIR}" >&2
  echo "Run  sudo bash deploy/setup.sh  first." >&2
  exit 1
fi

SRC="${REPO_ROOT}/deploy/nginx/soundsync.conf"
DST="/etc/nginx/sites-available/soundsync.conf"
LINK="/etc/nginx/sites-enabled/soundsync.conf"

echo "==> Writing ${DST}"
sed \
  -e "s|__ROOT_DIR__|${ROOT_DIR}|g" \
  -e "s|__SERVER_NAME__|${SERVER_NAME}|g" \
  "${SRC}" > "${DST}"

if [[ -e /etc/nginx/sites-enabled/default ]]; then
  rm -f /etc/nginx/sites-enabled/default
fi

ln -sf "${DST}" "${LINK}"

# Allow nginx to read files in the repo root (traverse permission)
chmod o+x "${REPO_ROOT}" || true

echo "==> Testing nginx config"
nginx -t

echo "==> Reloading nginx"
systemctl reload nginx

echo
echo "nginx is serving SoundSync. Visit http://<server-ip>/"
