#!/usr/bin/env bash
set -euo pipefail

# Expose the Kasm prototype through Tailscale Serve as one raw TCP forwarder.
# The viewer page and the /fit resize endpoint share the same public port thanks
# to the Go proxy, so forwarding this port is enough for the button to work over
# a tailnet (no separate control port).
#
# Usage: tailscale-serve.sh [enable|disable|status] [host-port]
# Default host-port: 6080 (Kasm UI + /fit)

PORT="${2:-${KASM_TAILSCALE_PORT:-6080}}"
TARGET="127.0.0.1:${PORT}"

die() { echo "error: $*" >&2; exit 1; }

have_tailscale() { command -v tailscale >/dev/null 2>&1; }

running() {
  have_tailscale || return 1
  [ "$(tailscale status --json 2>/dev/null \
    | python3 -c 'import sys,json; print(json.load(sys.stdin).get("BackendState",""))' 2>/dev/null)" = "Running" ]
}

dns_name() {
  tailscale status --json 2>/dev/null \
    | python3 -c 'import sys,json; d=json.load(sys.stdin); print(((d.get("Self") or {}).get("DNSName") or "").rstrip("."))'
}

existing_target() {
  tailscale serve status --json 2>/dev/null \
    | python3 -c 'import sys,json; d=json.load(sys.stdin); e=(d.get("TCP") or {}).get(sys.argv[1]) or {}; print(e.get("TCPForward",""))' "$PORT"
}

case "${1:-status}" in
  enable)
    have_tailscale || { echo "Tailscale not installed; skipping."; exit 0; }
    running || { echo "Tailscale not running; skipping."; exit 0; }
    existing="$(existing_target)"
    if [ "$existing" = "$TARGET" ]; then
      echo "Tailscale Serve already forwards ${PORT} -> ${TARGET}"
    elif [ -n "$existing" ]; then
      echo "warning: Tailscale Serve port ${PORT} already forwards to ${existing}; leaving it unchanged" >&2
    else
      tailscale serve --bg --yes --tcp="$PORT" "tcp://${TARGET}" >/dev/null
      echo "Tailscale Serve enabled: tcp://$(dns_name):${PORT} -> ${TARGET}"
    fi
    echo "Tailnet viewer: http://$(dns_name):${PORT}/"
    ;;
  disable)
    have_tailscale || exit 0
    running || exit 0
    if [ "$(existing_target)" = "$TARGET" ]; then
      tailscale serve --tcp="$PORT" off >/dev/null 2>&1 || true
      echo "Tailscale Serve disabled for ${PORT}"
    else
      echo "Nothing to disable for ${PORT} (target: $(existing_target))"
    fi
    ;;
  status)
    if running; then
      echo "Tailnet viewer: http://$(dns_name):${PORT}/"
      echo "Serve target:   ${TARGET}"
      echo "Current:        $(existing_target)"
    else
      echo "Tailscale is not running."
    fi
    ;;
  *) die "usage: tailscale-serve.sh [enable|disable|status] [host-port]" ;;
esac
