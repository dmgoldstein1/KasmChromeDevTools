#!/usr/bin/env bash
set -euo pipefail

# Build the local Kasm image for the native architecture, or for an explicit
# platform when a single argument is supplied (requires Buildx/QEMU for
# cross-architecture builds).

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
IMAGE="kasm-chrome-for-testing:local"
APT_UPGRADE_EPOCH="${APT_UPGRADE_EPOCH:-$(date -u +%Y-%m-%d)}"

if [ "$#" -gt 1 ]; then
  echo "Usage: build-image.sh [linux/amd64|linux/arm64]" >&2
  exit 1
fi

if [ "$#" -eq 1 ]; then
  docker build --pull --build-arg "APT_UPGRADE_EPOCH=${APT_UPGRADE_EPOCH}" --platform "$1" -t "$IMAGE" "$ROOT"
else
  docker build --pull --build-arg "APT_UPGRADE_EPOCH=${APT_UPGRADE_EPOCH}" -t "$IMAGE" "$ROOT"
fi

echo "Built ${IMAGE}"
docker run --rm --entrypoint chrome "$IMAGE" --version
