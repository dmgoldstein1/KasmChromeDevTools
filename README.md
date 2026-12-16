# Kasm-Browser-For-Agents

Headed Chrome for Testing + KasmVNC for Chrome DevTools MCP.

Each Docker container runs a **headed Chrome for Testing** browser on KasmVNC,
exposes its DevTools Protocol (CDP) endpoint on the host, and serves a
**no-auth Kasm web client** so a human can watch or take over the same browser.
Multiple containers can run side by side; each agent gets its own CDP endpoint,
Kasm URL, profile, and downloads.

Default instance (preferred ports; the start wrapper increments if they are
occupied):

- CDP (host): `http://127.0.0.1:9222`
- Human Kasm viewer (host browser): `http://127.0.0.1:6080/`

All host ports are published on `127.0.0.1` only. Browser profiles and downloads
live in per-instance named Docker volumes, so logins and files survive container
restarts and stay isolated between agents.

## Prerequisites

- Docker Engine / Docker Desktop with the Compose plugin.
- Node.js + npm on the host for `chrome-devtools-mcp`/`mcp-call.js` and the viewport helpers. Port allocation and instance management are pure bash and need `lsof` or `nc`.
- Host loopback ports 9222 and 6080 are preferred for the default instance; if
  occupied, the scripts increment to the next free ports.

## Quick start

```sh
cp .env.example .env              # optional: pin versions or preferred ports
./scripts/start.sh up -d --build  # increments occupied ports, then starts Compose
./scripts/start.sh ps             # wait until the service is "healthy"
curl -s "http://127.0.0.1:$(sed -n 's/^HOST_CDP_PORT=//p' .env)/json/version"
```

`scripts/start.sh` treats `HOST_CDP_PORT`/`HOST_VNC_PORT` in `.env` as starting
points. If either is occupied, it writes the next free ports back to `.env` so
restarts keep using the same resolved ports. While the container is running, the
wrapper leaves ports unchanged.

Then open `http://127.0.0.1:<HOST_VNC_PORT>/` (the value is in `.env`). KasmVNC
loads directly with no login prompt. Use the collapsible Kasm control bar on the
left to fit or adjust the Chrome view.

## How it works

KasmVNC is the X server *and* the web client, so there is no Xvfb, x11vnc, or
websockify process:

| Process | Role |
|---|---|
| `Xvnc` (KasmVNC) | Virtual display and web/WebSocket image server on container `6901` |
| `kasm-proxy` (Go) | Front door on `6900`: serves the Kasm UI and the same-origin `/fit` endpoint |
| `kasm-control.py` | Internal `127.0.0.1:6902` resize endpoint behind the proxy |
| `socat` | Bridges container `0.0.0.0:9223` to Chrome's loopback CDP port `9222` |
| `chrome` | Pinned Chrome for Testing, headed on the Kasm display |
| `openbox` | Borderless single-window manager; no title bar or edge handles |
| `kasm-viewer-size.js` | Viewer-side badge, fit button, and Kasm control-bar patches |

Compose publishes `HOST_VNC_PORT` → container `6900` and `HOST_CDP_PORT` →
container `9223`. The viewer and `/fit` share one public port; a single
Tailscale forwarder is enough.

## Human controls (Kasm)

Open `http://127.0.0.1:<HOST_VNC_PORT>/`.

- The collapsible Kasm control bar is on the left. A pinned **Collapse** option
  at the top of the menu stays visible and clickable even when subpanels (such
  as **Clipboard** or **Settings**) are open or the menu list is scrolled, and
  subpanels open clear of the menu and handle tab.
- Its **Fit browser to this window** item replaces Kasm's standard **Displays**
  entry and resizes Chrome's window frame to the current browser viewport, then
  shrink-wraps the X framebuffer. The menu closes after the resize.
- The control bar's tab defaults to the vertical center of the menu; drag it up
  or down to reposition it.
- The tab's triangle is the only animated part. The tab itself stays upright,
  has no grip dots, and its left border sits on the menu's right edge.
- A small `viewer WxH` badge appears on load/resize; click it to copy the size.
  Use that size with the aspect-match helper below.
- There are **no edge/corner resize handles** and no Alt+Right resize. The menu
  item is the only graphical resize path. Edge resize was removed because the
  invisible frame produced a confusing bottom-side resize cursor.

## Use the browser from an agent prompt (no MCP client restart)

You do not need to edit MCP config or restart your client. The repo includes an
agent-facing skill and a CLI that drive the browser directly from the shell.

Natural-language prompt examples:

> “Use the browser in this repo to create an instance called `review`, open
> <https://example.com>, and tell me the page title.”

> “Use the default browser here to take a screenshot of
> <https://news.ycombinator.com>.”

An agent that reads [`AGENTS.md`](./AGENTS.md) or the portable
[`SKILL.md`](./SKILL.md) will follow the workflow. Tool-specific copies are in
[`.opencode/skill/browser-instance/SKILL.md`](./.opencode/skill/browser-instance/SKILL.md)
and [`.claude/skills/browser-instance/SKILL.md`](./.claude/skills/browser-instance/SKILL.md).
The agent will:

1. Start the container with `./scripts/start.sh up -d` or
   `./scripts/browser-instance.sh create <name>`.
2. Discover available tool names with
   `node scripts/mcp-call.js <name> --list-tools`.
3. Drive the browser with `node scripts/mcp-call.js <name> <tool> '<json-args>'`,
   for example:
   ```sh
   node scripts/mcp-call.js default navigate '{"url":"https://example.com"}'
   node scripts/mcp-call.js review screenshot '{"filePath":"/tmp/review.png"}'
   node scripts/mcp-call.js default set_viewport '{"width":1280,"height":720}'
   ```
4. Report the Kasm URL from `./scripts/browser-instance.sh ports <name>` (or from
   `.env` for the default instance) so you can watch or take over.

Because `scripts/mcp-call.js` talks to the instance’s CDP endpoint directly,
incremented ports are handled automatically and the developer’s MCP client
configuration never changes. To drive a browser through a Tailnet hostname
instead of host loopback, set `CDP_URL` (for example,
`CDP_URL=http://my-mac.tail1234.ts.net:9222 node scripts/mcp-call.js default --list-tools`).

## Optional: wire chrome-devtools into your MCP client

If you prefer persistent browser tools in your client UI, add the contents of
[`mcp-config.example.json`](./mcp-config.example.json) to your MCP client
configuration (for example `~/.claude.json`, a VS Code MCP config, or a project
`.mcp.json`):

```json
{
  "mcpServers": {
    "chrome-devtools": {
      "command": "node",
      "args": [
        "scripts/browser-mcp.js",
        "--browser-url=http://127.0.0.1:9222"
      ]
    }
  }
}
```

This launches the repo's proxy, which forwards all upstream tools and adds
`get_viewport`/`set_viewport`. Use an absolute path to `scripts/browser-mcp.js`
if your MCP client does not start in the repository root; the configs generated
by `browser-instance.sh` already do this.

This is one-time setup. If `scripts/start.sh` incremented the default CDP port,
set `--browser-url` to the resolved `HOST_CDP_PORT` from `.env`, then restart the
client **once** after editing the config. Because we attach to an already-running
browser, do **not** also pass `--headless`, `--channel`, `--executablePath`, or
`--autoConnect`. If new tabs steal focus from your Kasm session, add
`"--background-new-pages=true"` to the args.

## Run multiple instances

The default `scripts/start.sh` commands above use the directory-derived Compose
project and increment from ports `9222`/`6080`. To run more browsers, use the
helper script. It creates a separate Compose project, scans upward from the
preferred host ports, writes an env file and an MCP config under
`instances/<name>/`, then starts the container:

```sh
./scripts/browser-instance.sh create agent-a
./scripts/browser-instance.sh create agent-b
./scripts/browser-instance.sh list
```

Example output:

```text
Instance:  agent-a
Instance ID: 5f0f0c2e-...
CDP:       http://127.0.0.1:9223
Kasm:      http://127.0.0.1:6081/
MCP config: ./instances/agent-a/mcp-config.json
```

Point each agent's MCP client at the `mcp-config.json` generated for its
instance. To see the URLs again later:

```sh
./scripts/browser-instance.sh ports agent-a
./scripts/browser-instance.sh mcp-config agent-a
```

Lifecycle commands:

```sh
./scripts/browser-instance.sh up agent-a       # start after a stop
./scripts/browser-instance.sh down agent-a     # stop/remove container; keep volumes
./scripts/browser-instance.sh list             # show all configured instances
```

You can also provide preferred host ports. If either is occupied, the helper
increments to the next free port:

```sh
./scripts/browser-instance.sh create agent-c 9230 6090
```

Internally every container uses the same ports (`9222` for Chrome CDP, `9223`
for the socat bridge, `6900` for the Kasm proxy/GUI, `6901` for KasmVNC, and
`6902` for the internal resize endpoint); only the host-side ports differ.

Generated instance files are ignored by Git via `.gitignore`.

## Instance identity and rebuild detection

Every logical instance has a stable `BROWSER_INSTANCE_ID` UUID. The helper
scripts generate it once and keep it in `.env` (or
`instances/<name>/.env`), so a container rebuild keeps the same logical
identity. The container exposes an immutable per-start record on the viewer
port:

```sh
curl -s http://127.0.0.1:6080/identity
```

```json
{
  "instance_name": "default",
  "instance_id": "5f0f...",
  "container_id": "3cbe...",
  "generation": 2,
  "started_at": "2026-11-27T17:00:00Z",
  "chrome_version": "Google Chrome for Testing 158.0.8127.87",
  "status": "running"
}
```

- `instance_id` is stable across container rebuilds and matches the
  `devtools.browser.instance_id` Docker label.
- `container_id` changes when Docker creates a new container.
- `generation` increments on each container start and is stored in the Chrome
  profile volume.
- A missing container, stopped container, or changed `container_id`/`generation`
  means the agent should treat the browser as rebuilt. Re-run any setup that
  depended on the old page/container state, but keep the same profile if the
  volume survived.

Use the identity helper before long work or when a CDP call starts failing:

```sh
./scripts/instance-identity.sh default
./scripts/instance-identity.sh review
./scripts/instance-identity.sh review --ensure
./scripts/instance-identity.sh review --recreate
```

`--ensure` starts a missing/stopped container with the same env and ports.
`--recreate` forces a new container from the same env (profile and downloads
are preserved). `browser-instance.sh ensure <name>` is an alias. If the
`instance_id` changes, it is a different logical instance; do not resume old
state.

The Docker labels make the container discoverable by logical identity:

```sh
docker ps --filter label=devtools.browser.instance=default
docker ps --filter label=devtools.browser.instance_id=<uuid>
```

## Viewport control

The agent and the human control the same Chrome window, but the human's browser
size never changes it.

- **Agent:** `get_viewport` and `set_viewport` are added by
  `scripts/browser-mcp.js`; `mcp-call.js` uses the proxy automatically:
  ```sh
  node scripts/mcp-call.js default get_viewport '{}'
  node scripts/mcp-call.js default set_viewport '{"width":1280,"height":720}'
  ```
  `set_viewport` sizes the real Chrome window, then the in-container watcher
  shrink-wraps the X framebuffer to the window.
- **Human:** the Kasm control-bar item **Fit browser to this window** resizes
  Chrome's frame to `innerWidth`x`innerHeight` of the Kasm page and fits the
  framebuffer 1:1. The `viewer WxH` badge lets you copy the current size.
- **Aspect match:** a fixed-aspect Chrome window cannot fill an arbitrary
  browser rectangle without letterboxing or cropping. To get a pixel-exact fit,
  choose a width and match the viewer:
  ```sh
  node scripts/kasm-viewport.js 1280 720
  node scripts/kasm-viewport.js --match-viewer 1002x934
  ```
  The second form keeps the current viewport width and computes the height
  whose framebuffer aspect matches the viewer. The Chrome dimensions stay fixed
  until you or the agent change them; resizing the browser afterward re-fits and
  can reintroduce bands.

The X framebuffer is exactly Chrome's borderless frame at rest — no desktop
margin. KasmVNC uses a fixed mode list, so `scripts/kasm-xrandr-fit.sh` creates a
modeline on demand and switches with `xrandr -s WxH`.

## Chrome sandbox modes

`CHROME_SANDBOX` controls whether Chrome's OS sandbox is enabled. The default is
`0` because it is the most portable container setup.

### Mode 0: `--no-sandbox` (default)

`CHROME_SANDBOX=0` passes `--no-sandbox` to Chrome. Chrome still runs as the
unprivileged `browser` user; the container is the isolation boundary.

- **Pros:** starts reliably under Docker's default seccomp profile; no setuid
  helper, extra capabilities, or Compose override needed.
- **Cons:** Chrome's renderer/GPU/utility sandbox is disabled, and Chrome shows
  the unsupported-command-line-flag warning.

### Mode 1: Chrome sandbox enabled

`CHROME_SANDBOX=1` omits `--no-sandbox`. In this image Chrome uses its
unprivileged user-namespace sandbox, which needs `clone(CLONE_NEWUSER)`.
Docker's default seccomp profile blocks that on many hosts, so use the included
override:

```sh
# Edit .env (or instances/<name>/.env) first: CHROME_SANDBOX=1
docker compose -f compose.yaml -f compose.sandbox.yaml up -d --force-recreate
```

For a named instance:

```sh
CHROME_SANDBOX=1 docker compose \
  --project-name <name> --env-file instances/<name>/.env \
  -f compose.yaml -f compose.sandbox.yaml up -d --force-recreate
```

- **Pros:** restores Chrome's process sandbox and removes the warning.
- **Cons:** `compose.sandbox.yaml` sets `seccomp=unconfined`, weakening
  container syscall confinement. It may still fail under AppArmor or
  user-namespace restrictions.

If Chrome exits with `No usable sandbox!`, set `CHROME_SANDBOX=0` and recreate.
The setuid helper path from the older image is not part of this Kasm
image.

## Tailscale

The Kasm viewer and its `/fit` endpoint share one port. Expose that port:

```sh
./scripts/tailscale-serve.sh enable 6080
./scripts/tailscale-serve.sh status 6080
./scripts/tailscale-serve.sh disable 6080
```

Then open `http://<machine>.<tailnet>.ts.net:6080/`. The forwarder is
idempotent and is only removed if it still points at this port. Tailscale often
cannot hairpin from the serving machine itself, so test from another tailnet
device.

## Security

KasmVNC has **no authentication** in this setup (`-disableBasicAuth`) and CDP is
full control of the browser, including cookies and storage. Keep every published
port loopback-only, or put your own authenticated proxy in front before exposing
it. Each agent has a separate profile, but CDP access to one instance is full
control of that instance. Avoid browsing sensitive personal sites in these
isolated profiles while remote debugging is enabled.

The Kasm image is based on Debian 13 (Trixie), applies available apt security
updates at build time, pins KasmVNC/Chrome for Testing, and builds the Go proxy
with a patched Go toolchain. `docker scout cves --only-fixed
kasm-chrome-for-testing:local` reports 0 fixable vulnerabilities.

## Reaching the app under test

Chrome resolves URLs inside its own Docker network namespace. Public URLs work
without setup; `localhost` and `127.0.0.1` there mean the Chrome container.

| Where the test server runs | URL to use from Chrome | Notes |
|---|---|---|
| Public internet | `https://your-app.example.com` | Outbound NAT works as usual. |
| On the host (Docker Desktop) | `http://host.docker.internal:<port>/` | Works even if the host process binds only to `127.0.0.1`. |
| On the host (Linux Docker Engine) | `http://host.docker.internal:<port>/` | `compose.yaml` maps `host.docker.internal` to `host-gateway`. Bind the server to `0.0.0.0` or the bridge gateway. |
| In another container | `http://<container-or-service-name>:<port>/` | Attach that container to the browser instance's network first. |

Attach a server container to the same browser instance:

```sh
./scripts/connect-server.sh default network
./scripts/connect-server.sh default attach my-app-1 3000
./scripts/connect-server.sh default detach my-app-1
./scripts/connect-server.sh review attach my-app-1 3000
```

The server must listen on all interfaces inside its container (for example
`0.0.0.0:3000`). Use one consistent hostname for the whole session so cookies
and same-origin checks behave normally.

## Verification

1. `docker compose ps` shows `chrome` as `healthy`.
2. `curl -s http://127.0.0.1:9222/json/version` prints JSON containing
   `webSocketDebuggerUrl`.
3. `curl -s http://127.0.0.1:9222/json/list` shows the open Chrome tabs.
4. Kasm opens at `http://127.0.0.1:6080/` with no login; mouse and keyboard
   work.
5. `curl -s http://127.0.0.1:6080/identity` reports the stable `instance_id`,
   current `container_id`, and `generation`; `instance-identity.sh --recreate`
   keeps the ID while changing the container ID/generation.
6. `node scripts/mcp-call.js default get_viewport '{}'` reports the viewport;
   `set_viewport` changes it and Kasm re-fits.
7. In Kasm, open the control bar, verify **Collapse** stays visible and
   closes the menu when subpanels (such as **Clipboard**) are open, and click
   **Fit browser to this window**; Chrome's frame matches the browser viewport
   and the canvas fills it.
8. `docker scout cves --only-fixed kasm-chrome-for-testing:local` reports 0.
9. `./scripts/tailscale-serve.sh status 6080` prints the tailnet URL when
   Tailscale is running.

## Troubleshooting

| Symptom | Check / fix |
|---|---|
| Kasm page does not load | `docker compose ps`; `docker compose logs chrome`; confirm port `6080` maps to container `6900`. |
| Kasm loads but no Chrome | `docker compose exec chrome pgrep -a Xvnc chrome openbox`; check `~/chrome.log` and `~/kasm-proxy.log`. |
| Fit button says “Resize failed” | Confirm the Go proxy is healthy (`curl -s http://127.0.0.1:6080/health`) and `/fit` is reachable on the same port. |
| Fit button does nothing over Tailscale | The viewer port is forwarded but the request must go to the same port; check `./scripts/tailscale-serve.sh status 6080` and test from another device. |
| Kasm view is stretched | The image patches KasmVNC’s client to `scale`; rebuild after KasmVNC upgrades (`./scripts/build-image.sh`). |
| Chrome exits with `No usable sandbox!` | Set `CHROME_SANDBOX=0` and recreate normally. |
| CDP refused | The container may be unhealthy; `docker compose logs chrome`, then `curl http://127.0.0.1:9222/json/version`. |
| Port already allocated | `./scripts/start.sh up -d` reallocates free ports on a cold start; for a named instance use `./scripts/browser-instance.sh down <name>` then `create` with higher preferred ports. |
| Chrome page cannot reach host | Use `http://host.docker.internal:<port>/`; on Linux bind the host server to `0.0.0.0`. |
| `set_viewport` says size does not fit | Raise `SCREEN_WIDTH`/`SCREEN_HEIGHT` and recreate, or use the Kasm fit action. |
| Tailnet URL times out from the same machine | Test from another tailnet device; Serve usually cannot hairpin locally. |

## Files

- `Dockerfile` — KasmVNC + Chrome for Testing image, Go `/fit` proxy, patched Kasm client.
- `docker-entrypoint.sh` — starts KasmVNC, openbox, control proxy, socat, then Chrome.
- `compose.yaml` — runtime config, loopback port publishing, volumes, healthcheck.
- `compose.sandbox.yaml` — optional seccomp override for `CHROME_SANDBOX=1`.
- `.env.example` — tunable versions/screen/headroom settings.
- `mcp-config.example.json` — host-side MCP client config for the default instance.
- `scripts/start.sh` — Compose wrapper that resolves/increments default ports and Tailscale.
- `scripts/allocate-ports.sh` — writes resolved ports into `.env` on a cold start.
- `scripts/find-free-port.sh` — scans upward from a preferred port to the first free loopback port (bash, uses `lsof`/`nc`).
- `scripts/new-instance-id.sh` — generates the stable logical instance UUID.
- `scripts/instance-identity.sh` — reports the stable ID/container/generation, or ensures/recreates a container.
- `scripts/browser-instance.sh` — create/start/stop isolated per-agent instances and generate MCP configs.
- `scripts/connect-server.sh` — attach/detach a test-server container to an instance network.
- `scripts/mcp-call.js` — agent-facing CLI that calls Chrome DevTools MCP tools against any instance without client reconfiguration.
- `scripts/browser-mcp.js` — MCP proxy that forwards chrome-devtools-mcp tools and adds `get_viewport`/`set_viewport`.
- `scripts/cdp-viewport.js` — CDP helper that reads or resizes the real Chrome window.
- `scripts/kasm-viewport.js` — sets the Chrome viewport and shrink-wraps the Kasm framebuffer; supports `--match-viewer`.
- `scripts/kasm-xrandr-fit.sh` — switches the Kasm X server to an exact framebuffer size.
- `scripts/kasm-chrome-frame.sh` — reads Chrome's outer frame size.
- `scripts/kasm-fit-window.sh` — resizes Chrome's frame for the Kasm menu action.
- `scripts/kasm-control.py` — internal `/fit` resize endpoint.
- `scripts/kasm-proxy.go` — same-origin Go proxy for the Kasm UI and `/fit`.
- `scripts/kasm-viewer-size.js` — Kasm viewer badge, fit menu item, and control-bar patches.
- `scripts/tailscale-serve.sh` — idempotent one-port Tailscale Serve forwarder.
- `scripts/build-image.sh` — native or explicit-platform image build helper.
- `AGENTS.md` — short instructions so coding agents can discover the browser workflow.
- `SKILL.md` — portable, agent-agnostic skill describing the workflow.
- `.opencode/skill/browser-instance/SKILL.md` — OpenCode-specific copy.
- `.claude/skills/browser-instance/SKILL.md` — Claude Code-specific copy.
