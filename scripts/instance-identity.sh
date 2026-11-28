#!/usr/bin/env bash
set -euo pipefail

# Report or ensure the identity of a browser instance.
#
# Usage: instance-identity.sh <default|name> [--ensure] [--recreate]
#
# The stable instance_id is generated once and kept in the instance .env (and
# mirrored into the Chrome profile volume). container_id/generation change when
# the container is rebuilt, so a long-running agent can detect a replacement
# without treating it as a different logical browser.
#
# --ensure    Start the container if it is missing/stopped.
# --recreate  Force a new container from the same env (profile is preserved).

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
TARGET="${1:-default}"
shift || true
ENSURE=0
RECREATE=0
for arg in "$@"; do
  case "$arg" in
    --ensure) ENSURE=1 ;;
    --recreate) ENSURE=1; RECREATE=1 ;;
    *) echo "usage: instance-identity.sh <default|name> [--ensure] [--recreate]" >&2; exit 1 ;;
  esac
done

if [ "$TARGET" = "default" ] || [ "$TARGET" = "." ]; then
  ENV_FILE="$ROOT/.env"
  compose() { (cd "$ROOT" && docker compose "$@"); }
else
  ENV_FILE="$ROOT/instances/$TARGET/.env"
  compose() { (cd "$ROOT" && docker compose --project-name "$TARGET" --env-file "$ENV_FILE" "$@"); }
fi
[ -f "$ENV_FILE" ] || { echo "instance not found: $ENV_FILE" >&2; exit 1; }

# shellcheck disable=SC1090
. "$ENV_FILE"
VIEWER_PORT="${HOST_VNC_PORT:-6080}"
INSTANCE_NAME="${INSTANCE_NAME:-$TARGET}"

container_id() {
  compose ps -a -q chrome 2>/dev/null | head -n 1
}

health() {
  local cid="$1"
  docker inspect -f '{{.State.Status}} {{if .State.Health}}{{.State.Health.Status}}{{else}}none{{end}}' "$cid" 2>/dev/null || true
}

missing_json() {
  local status="${1:-missing}"
  local cid="${2:-}"
  local cid_short="${cid:0:12}"
  if [ -n "$cid" ]; then
    printf '{"instance_name":"%s","instance_id":"%s","container_id":"%s","generation":null,"status":"%s"}\n' \
      "$INSTANCE_NAME" "${BROWSER_INSTANCE_ID:-}" "$cid_short" "$status"
  else
    printf '{"instance_name":"%s","instance_id":"%s","container_id":null,"generation":null,"status":"%s"}\n' \
      "$INSTANCE_NAME" "${BROWSER_INSTANCE_ID:-}" "$status"
  fi
}

if [ "$RECREATE" -eq 1 ]; then
  compose up -d --force-recreate >/dev/null
  ENSURE=1
fi

cid="$(container_id)"
if [ -z "$cid" ] && [ "$ENSURE" -eq 1 ]; then
  compose up -d >/dev/null
  cid="$(container_id)"
fi
if [ -z "$cid" ]; then
  missing_json missing
  exit 0
fi

if [ "$ENSURE" -eq 1 ]; then
  state="$(health "$cid")"
  state_status="${state%% *}"
  state_health="${state##* }"
  if [ "$state_status" != "running" ] || { [ "$state_health" != "healthy" ] && [ "$state_health" != "none" ]; }; then
    compose up -d >/dev/null
    cid="$(container_id)"
    [ -n "$cid" ] || { missing_json missing; exit 0; }
  fi
  for _ in $(seq 1 60); do
    state="$(health "$cid")"
    state_status="${state%% *}"
    state_health="${state##* }"
    if [ "$state_status" = "running" ] && { [ "$state_health" = "healthy" ] || [ "$state_health" = "none" ]; }; then
      break
    fi
    sleep 1
  done
fi

state="$(health "$cid")"
state_status="${state%% *}"
state_health="${state##* }"
if [ "$state_status" != "running" ]; then
  missing_json "$state_status" "$cid"
  exit 0
fi
if [ "$state_health" != "healthy" ] && [ "$state_health" != "none" ]; then
  missing_json "$state_health" "$cid"
  exit 0
fi

# The viewer and /identity share one port. Prefer the HTTP endpoint; fall back
# to reading the runtime file from the container.
if command -v curl >/dev/null 2>&1; then
  if body="$(curl -fsS --max-time 2 "http://127.0.0.1:${VIEWER_PORT}/identity" 2>/dev/null)"; then
    printf '%s\n' "$body"
    exit 0
  fi
fi
if body="$(compose exec -T chrome cat /home/browser/.browser-identity.json 2>/dev/null)"; then
  printf '%s\n' "$body"
  exit 0
fi
missing_json "running"
