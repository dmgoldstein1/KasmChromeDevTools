#!/usr/bin/env bash
set -euo pipefail

# Resolve the default instance's host ports. HOST_CDP_PORT/HOST_VNC_PORT in
# .env are preferred starting points: if one is occupied, the next free port is
# used and written back to .env so restarts are stable.

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
ENV_FILE="$ROOT/.env"
FINDER="$ROOT/scripts/find-free-port.js"

command -v node >/dev/null 2>&1 || { echo "error: node is required to allocate ports" >&2; exit 1; }

if [ ! -f "$ENV_FILE" ]; then
  cp "$ROOT/.env.example" "$ENV_FILE"
fi

set -a
# shellcheck disable=SC1090
. "$ENV_FILE"
set +a

cdp_preferred="${HOST_CDP_PORT:-9222}"
vnc_preferred="${HOST_VNC_PORT:-6080}"

cdp_port="$(node "$FINDER" "$cdp_preferred")"
vnc_port="$(node "$FINDER" "$vnc_preferred" "$cdp_port")"

if [ "$cdp_port" != "$cdp_preferred" ] || [ "$vnc_port" != "$vnc_preferred" ]; then
  node - "$ENV_FILE" "$cdp_port" "$vnc_port" <<'NODE'
const fs = require('fs');
const [file, cdp, vnc] = process.argv.slice(2);
const lines = fs.readFileSync(file, 'utf8').split('\n');

function setValue(name, value) {
  const pattern = new RegExp(`^${name}=`);
  const index = lines.findIndex(line => pattern.test(line));
  const line = `${name}=${value}`;
  if (index === -1) lines.push(line);
  else lines[index] = line;
}

setValue('HOST_CDP_PORT', cdp);
setValue('HOST_VNC_PORT', vnc);
fs.writeFileSync(file, `${lines.join('\n').replace(/\n+$/, '')}\n`);
NODE
  echo "Ports were occupied; updated .env to CDP=${cdp_port} Kasm=${vnc_port}"
else
  echo "Preferred ports are available: CDP=${cdp_port} Kasm=${vnc_port}"
fi
