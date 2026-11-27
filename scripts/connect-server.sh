#!/usr/bin/env bash
set -euo pipefail

# Attach a test server container to the Docker network used by a browser
# instance, so Chrome can reach it by container name instead of localhost.

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"

usage() {
  cat <<'EOF'
Usage: connect-server.sh <instance|default> <command> [args]

Commands:
  network                    Print the browser instance's Compose network.
  attach CONTAINER [PORT]    Attach a server container and print a suggested URL.
  detach CONTAINER           Detach a server container from that network.

Examples:
  ./scripts/connect-server.sh default network
  ./scripts/connect-server.sh default attach my-app-1 3000
  ./scripts/connect-server.sh review detach my-app-1
EOF
}

die() {
  echo "error: $*" >&2
  exit 1
}

target="${1:-}"
[ -n "$target" ] || { usage; exit 1; }

case "$target" in
  -h|--help|help)
    usage
    exit 0
    ;;
esac

instance_env=""
case "$target" in
  default|.)
    ;;
  *)
    [[ "$target" =~ ^[a-z0-9][a-z0-9_-]*$ ]] || die "invalid instance name '$target'"
    instance_env="$ROOT/instances/$target/.env"
    [ -f "$instance_env" ] || die "instance not found: $instance_env"
    ;;
esac

# Use the same Compose arguments as start.sh / browser-instance.sh. Looking up
# the network through the running Chrome container also handles custom
# COMPOSE_PROJECT_NAME values.
compose() {
  if [ -n "$instance_env" ]; then
    docker compose --project-name "$target" --env-file "$instance_env" "$@"
  else
    docker compose "$@"
  fi
}

container_networks() {
  docker inspect -f '{{range $name, $cfg := .NetworkSettings.Networks}}{{println $name}}{{end}}' "$1" | sed '/^$/d'
}

chrome_container="$(compose ps -q chrome | head -n 1)"
[ -n "$chrome_container" ] || die "no running Chrome container for '$target'; start the browser instance first"

network="$(container_networks "$chrome_container" | head -n 1)"
[ -n "$network" ] || die "Chrome container '$chrome_container' has no Docker network; recreate the instance"

case "${2:-}" in
  network)
    printf '%s\n' "$network"
    ;;
  attach)
    server="${3:-}"
    port="${4:-}"
    [ -n "$server" ] || { usage; exit 1; }
    docker inspect "$server" >/dev/null 2>&1 || die "container not found: $server"
    name="$(docker inspect -f '{{.Name}}' "$server" | sed 's#^/##')"
    if container_networks "$server" | grep -Fxq -- "$network"; then
      echo "'$name' is already attached to $network"
    else
      docker network connect "$network" "$server"
      echo "Attached '$name' to $network"
    fi
    if [ -n "$port" ]; then
      [[ "$port" =~ ^[0-9]+$ ]] || die "port must be a number: '$port'"
      echo "Browser URL: http://${name}:${port}/"
    fi
    ;;
  detach)
    server="${3:-}"
    [ -n "$server" ] || { usage; exit 1; }
    docker inspect "$server" >/dev/null 2>&1 || die "container not found: $server"
    name="$(docker inspect -f '{{.Name}}' "$server" | sed 's#^/##')"
    if container_networks "$server" | grep -Fxq -- "$network"; then
      docker network disconnect "$network" "$server"
      echo "Detached '$name' from $network"
    else
      echo "'$name' was not attached to $network"
    fi
    ;;
  -h|--help|help|"")
    usage
    ;;
  *)
    die "unknown command '${2}'"
    ;;
esac
