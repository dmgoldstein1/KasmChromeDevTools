#!/usr/bin/env bash
set -euo pipefail

# Print the first available loopback TCP port at or after the preferred port.
# Usage: find-free-port.sh <preferred-port> [comma,separated,excluded,ports]
# Uses lsof when available, otherwise nc; no Node.js needed.

preferred="${1:-}"
excluded=",${2:-},"

case "$preferred" in
  ''|*[!0-9]*) echo "invalid preferred port: '$preferred'" >&2; exit 1 ;;
esac
if [ "$preferred" -lt 1 ] || [ "$preferred" -gt 65535 ]; then
  echo "invalid preferred port: '$preferred'" >&2
  exit 1
fi

if command -v lsof >/dev/null 2>&1; then
  in_use() {
    lsof -nP -iTCP:"$1" -sTCP:LISTEN >/dev/null 2>&1
  }
elif command -v nc >/dev/null 2>&1; then
  in_use() {
    nc -z -w 1 127.0.0.1 "$1" >/dev/null 2>&1
  }
else
  echo "error: find-free-port.sh needs lsof or nc" >&2
  exit 1
fi

port="$preferred"
while [ "$port" -le 65535 ]; do
  case "$excluded" in
    *",$port,"*) ;;
    *)
      if ! in_use "$port"; then
        printf '%s\n' "$port"
        exit 0
      fi
      ;;
  esac
  port=$((port + 1))
done

echo "no free port found at or after $preferred" >&2
exit 1
