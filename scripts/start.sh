#!/usr/bin/env bash
set -euo pipefail

# Wrapper for the default Kasm Compose project. On a cold start it finds free
# host ports by incrementing from the preferred values in .env, exposes the
# Kasm viewer through Tailscale Serve when available, then forwards all
# arguments to Compose.

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
ENV_FILE="$ROOT/.env"
cd "$ROOT"

if [ ! -f "$ENV_FILE" ]; then
  cp "$ROOT/.env.example" "$ENV_FILE"
fi

read_env_value() {
  sed -n "s/^$1=//p" "$ENV_FILE" | tail -n 1
}

command="${1:-}"

case "$command" in
  up|create)
    if ! docker compose ps -q 2>/dev/null | grep -q .; then
      "$ROOT/scripts/allocate-ports.sh"
    fi
    vnc_port="$(read_env_value HOST_VNC_PORT)"
    "$ROOT/scripts/tailscale-serve.sh" enable "$vnc_port"
    ;;
  down|stop)
    if [ -f "$ENV_FILE" ]; then
      vnc_port="$(read_env_value HOST_VNC_PORT)"
      if [ -n "$vnc_port" ]; then
        "$ROOT/scripts/tailscale-serve.sh" disable "$vnc_port"
      fi
    fi
    ;;
esac

docker compose "$@"
