#!/usr/bin/env bash
#
# Install and start the soundsync-api systemd unit.
#
set -euo pipefail

if [[ $EUID -ne 0 ]]; then
  echo "This script must be run as root. Try: sudo bash $0" >&2
  exit 1
fi

REPO_ROOT="$(cd "$(dirname "$0")/.." && pwd)"
RUN_USER="${RUN_USER:-${SUDO_USER:-$(logname 2>/dev/null || echo root)}}"

UNIT_SRC="${REPO_ROOT}/deploy/soundsync-api.service"
UNIT_DST="/etc/systemd/system/soundsync-api.service"

echo "==> Installing systemd unit at ${UNIT_DST}"
sed \
  -e "s|__REPO_ROOT__|${REPO_ROOT}|g" \
  -e "s|__RUN_USER__|${RUN_USER}|g" \
  "${UNIT_SRC}" > "${UNIT_DST}"

chmod 644 "${UNIT_DST}"

systemctl daemon-reload
systemctl enable soundsync-api
systemctl restart soundsync-api

sleep 1
systemctl --no-pager --full status soundsync-api || true

echo
echo "Service installed. Logs:    journalctl -u soundsync-api -f"
