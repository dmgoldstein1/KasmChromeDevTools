#!/usr/bin/env bash
set -euo pipefail

# Manage independent headed-Chrome + Kasm instances. Each instance is a
# separate Compose project, so it gets its own container, network, volumes, and
# host ports. Generated files live in instances/<name>/.

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
INSTANCES_DIR="$ROOT/instances"

# Read custom defaults from the root .env when present. Do not export them:
# Compose must see the generated instance .env values, not the root defaults.
if [ -f "$ROOT/.env" ]; then
  # shellcheck disable=SC1090,SC1091
  . "$ROOT/.env"
fi

usage() {
  cat <<'EOF'
Usage: browser-instance.sh <command> <name> [cdp-port] [kasm-port]

Commands:
  create NAME [CDP_PORT] [KASM_PORT]  Create instance files and start it.
                                      Ports are preferred starts; occupied
                                      ports are incremented to the next free.
  up NAME                             Start an existing instance.
  down NAME                           Stop/remove an instance; volumes are kept.
  ports NAME                          Print CDP, Kasm, and tailnet URLs.
  ensure NAME                         Start if missing/stopped and print identity.
  mcp-config NAME                     Print the MCP config for this instance.
  list                                List configured instances.

Names must match: [a-z0-9][a-z0-9_-]*
EOF
}

die() {
  echo "error: $*" >&2
  exit 1
}

validate_name() {
  [[ "$1" =~ ^[a-z0-9][a-z0-9_-]*$ ]] || die "invalid instance name '$1'"
}

validate_port() {
  [[ "$1" =~ ^[0-9]+$ ]] || die "port must be a number: '$1'"
  [ "$1" -ge 1 ] && [ "$1" -le 65535 ] || die "port out of range: '$1'"
}

find_free_port() {
  local preferred="$1"
  local exclude="${2:-}"
  bash "$ROOT/scripts/find-free-port.sh" "$preferred" "$exclude"
}

env_file_for() {
  echo "$INSTANCES_DIR/$1/.env"
}

config_file_for() {
  echo "$INSTANCES_DIR/$1/mcp-config.json"
}

load_env() {
  local env_file="$1"
  [ -f "$env_file" ] || die "instance not found: $env_file"
  # shellcheck disable=SC1090
  . "$env_file"
}

compose() {
  local name="$1"
  local env_file="$2"
  shift 2
  docker compose --project-name "$name" --env-file "$env_file" "$@"
}

write_mcp_config() {
  local port="$1"
  local path="$2"
  local script_json
  script_json="$(printf '%s' "$ROOT/scripts/browser-mcp.js" | sed 's/\\/\\\\/g; s/"/\\"/g')"
  cat > "$path" <<EOF
{
  "mcpServers": {
    "chrome-devtools": {
      "command": "node",
      "args": [
        "${script_json}",
        "--browser-url=http://127.0.0.1:${port}"
      ]
    }
  }
}
EOF
}

cmd_create() {
  local name="${1:-}"
  validate_name "$name"

  local env_file
  env_file="$(env_file_for "$name")"
  [ ! -e "$env_file" ] || die "instance '$name' already exists (use 'up $name')"

  local cdp_preferred="${2:-${HOST_CDP_PORT:-9222}}"
  local vnc_preferred="${3:-${HOST_VNC_PORT:-6080}}"
  validate_port "$cdp_preferred"
  validate_port "$vnc_preferred"

  # Treat the requested ports as starting points, not hard requirements. If a
  # port is occupied, find-free-port.sh increments until it finds a free one.
  local cdp_port
  local vnc_port
  cdp_port="$(find_free_port "$cdp_preferred")"
  vnc_port="$(find_free_port "$vnc_preferred" "$cdp_port")"

  [ "$cdp_port" != "$vnc_port" ] || die "CDP and Kasm ports must differ"

  local dir
  dir="$(dirname "$env_file")"
  mkdir -p "$dir"

  local instance_id
  instance_id="$(bash "$ROOT/scripts/new-instance-id.sh")"

  cat > "$env_file" <<EOF
INSTANCE_NAME=${name}
COMPOSE_PROJECT_NAME=${name}
BROWSER_INSTANCE_ID=${instance_id}
HOST_CDP_PORT=${cdp_port}
HOST_VNC_PORT=${vnc_port}
CHROME_VERSION=${CHROME_VERSION:-158.0.8127.88}
KASMVNC_VERSION=${KASMVNC_VERSION:-1.5.2}
SCREEN_WIDTH=${SCREEN_WIDTH:-2560}
SCREEN_HEIGHT=${SCREEN_HEIGHT:-1440}
KASM_RESIZE_HEADROOM=${KASM_RESIZE_HEADROOM:-800}
CHROME_SANDBOX=${CHROME_SANDBOX:-0}
EXTRA_CHROME_ARGS=${EXTRA_CHROME_ARGS:-}
TAILSCALE_SERVE=${TAILSCALE_SERVE:-1}
EOF

  write_mcp_config "$cdp_port" "$(config_file_for "$name")"

  echo "Creating instance '$name' (CDP ${cdp_port}, Kasm ${vnc_port})..."
  compose "$name" "$env_file" up -d --build
  "$ROOT/scripts/tailscale-serve.sh" enable "$vnc_port"
  echo
  cmd_ports "$name"
}

cmd_up() {
  local name="${1:-}"
  validate_name "$name"
  local env_file
  env_file="$(env_file_for "$name")"
  load_env "$env_file"
  compose "$name" "$env_file" up -d
  "$ROOT/scripts/tailscale-serve.sh" enable "$HOST_VNC_PORT"
}

cmd_down() {
  local name="${1:-}"
  validate_name "$name"
  local env_file
  env_file="$(env_file_for "$name")"
  load_env "$env_file"
  "$ROOT/scripts/tailscale-serve.sh" disable "$HOST_VNC_PORT"
  compose "$name" "$env_file" down
}

cmd_ports() {
  local name="${1:-}"
  validate_name "$name"
  local env_file
  env_file="$(env_file_for "$name")"
  load_env "$env_file"

  cat <<EOF
Instance:  ${name}
Instance ID: ${BROWSER_INSTANCE_ID:-?}
CDP:       http://127.0.0.1:${HOST_CDP_PORT}
Kasm:      http://127.0.0.1:${HOST_VNC_PORT}/
MCP config: ${INSTANCES_DIR}/${name}/mcp-config.json
EOF
  echo
  "$ROOT/scripts/tailscale-serve.sh" status "$HOST_VNC_PORT"
}

cmd_mcp_config() {
  local name="${1:-}"
  validate_name "$name"
  local config_file
  config_file="$(config_file_for "$name")"
  [ -f "$config_file" ] || die "instance not found: $config_file"
  cat "$config_file"
}

cmd_list() {
  local found=0
  local env_file name
  for env_file in "$INSTANCES_DIR"/*/.env; do
    [ -f "$env_file" ] || continue
    found=1
    name="$(basename "$(dirname "$env_file")")"
    load_env "$env_file"
    printf '%-20s ID=%-8s CDP=%-6s Kasm=%-6s\n' \
      "$name" "${BROWSER_INSTANCE_ID:-?}" "${HOST_CDP_PORT:-?}" "${HOST_VNC_PORT:-?}"
  done
  if [ "$found" -eq 0 ]; then
    echo "No instances configured. Run: $0 create <name>"
  fi
}

main() {
  local command="${1:-}"
  [ -n "$command" ] || { usage; exit 1; }
  shift

  case "$command" in
    create)     cmd_create "$@" ;;
    up)         cmd_up "$@" ;;
    down)       cmd_down "$@" ;;
    ports)      cmd_ports "$@" ;;
    ensure)     "$ROOT/scripts/instance-identity.sh" "$@" --ensure ;;
    mcp-config) cmd_mcp_config "$@" ;;
    list)       cmd_list "$@" ;;
    -h|--help|help) usage ;;
    *) die "unknown command '$command'";;
  esac
}

main "$@"
