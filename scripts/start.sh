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

ensure_instance_id() {
  if grep -q '^BROWSER_INSTANCE_ID=.\+' "$ENV_FILE"; then
    return 0
  fi
  local id tmp
  id="$(bash "$ROOT/scripts/new-instance-id.sh")"
  tmp="$(mktemp "${ENV_FILE}.XXXXXX")"
  awk -v v="$id" '
    BEGIN { done = 0 }
    /^BROWSER_INSTANCE_ID=/ { print "BROWSER_INSTANCE_ID=" v; done = 1; next }
    { print }
    END { if (!done) print "BROWSER_INSTANCE_ID=" v }
  ' "$ENV_FILE" > "$tmp"
  mv "$tmp" "$ENV_FILE"
}

ensure_instance_id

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

export APT_UPGRADE_EPOCH="${APT_UPGRADE_EPOCH:-$(date -u +%Y-%m-%d)}"

docker compose "$@"
