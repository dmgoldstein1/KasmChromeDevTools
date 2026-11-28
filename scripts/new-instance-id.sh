#!/usr/bin/env bash
set -euo pipefail

# Print a new opaque instance identifier. No Node.js or external package needed.

if command -v uuidgen >/dev/null 2>&1; then
  uuidgen | tr '[:upper:]' '[:lower:]'
elif [ -r /proc/sys/kernel/random/uuid ]; then
  cat /proc/sys/kernel/random/uuid
elif command -v openssl >/dev/null 2>&1; then
  openssl rand -hex 16
else
  # Last-resort unique value; callers only need stable uniqueness.
  printf '%s-%s-%s\n' "$(date +%s)" "$$" "$RANDOM$RANDOM"
fi
