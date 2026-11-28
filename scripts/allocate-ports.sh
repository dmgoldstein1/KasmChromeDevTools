#!/usr/bin/env bash
set -euo pipefail

# Resolve the default instance's host ports. HOST_CDP_PORT/HOST_VNC_PORT in
# .env are preferred starting points: if one is occupied, the next free port is
# used and written back to .env so restarts are stable. Pure bash.

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
ENV_FILE="$ROOT/.env"
FINDER="$ROOT/scripts/find-free-port.sh"

if [ ! -f "$ENV_FILE" ]; then
  cp "$ROOT/.env.example" "$ENV_FILE"
fi

set -a
# shellcheck disable=SC1090
. "$ENV_FILE"
set +a

cdp_preferred="${HOST_CDP_PORT:-9222}"
vnc_preferred="${HOST_VNC_PORT:-6080}"

cdp_port="$(bash "$FINDER" "$cdp_preferred")"
vnc_port="$(bash "$FINDER" "$vnc_preferred" "$cdp_port")"

set_env_value() {
  local name="$1"
  local value="$2"
  local tmp
  tmp="$(mktemp "${ENV_FILE}.XXXXXX")"
  awk -v n="$name" -v v="$value" '
    BEGIN { done = 0 }
    $0 ~ "^" n "=" { print n "=" v; done = 1; next }
    { print }
    END { if (!done) print n "=" v }
  ' "$ENV_FILE" > "$tmp"
  mv "$tmp" "$ENV_FILE"
}

if [ "$cdp_port" != "$cdp_preferred" ] || [ "$vnc_port" != "$vnc_preferred" ]; then
  set_env_value HOST_CDP_PORT "$cdp_port"
  set_env_value HOST_VNC_PORT "$vnc_port"
  echo "Ports were occupied; updated .env to CDP=${cdp_port} Kasm=${vnc_port}"
else
  echo "Preferred ports are available: CDP=${cdp_port} Kasm=${vnc_port}"
fi
