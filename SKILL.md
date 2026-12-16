---
name: browser-instance
description: Create, start, drive, inspect, and clean up headed Chrome for Testing browser instances with a no-auth Kasm web client in this repository, including Chrome DevTools MCP calls. Use whenever a task needs a real visible browser from this repo—browser container, isolated per-agent browser, default browser, screenshot, tab/page inspection, navigate/click/type, CDP/MCP tools, Kasm URL, or "don't touch my MCP config"—even if the user doesn't say "browser instance."
---

# Browser instance skill

This is the portable, agent-agnostic copy of this skill. Tool-specific copies live in `.opencode/skill/browser-instance/SKILL.md` and `.claude/skills/browser-instance/SKILL.md`.

Kasm-Browser-For-Agents provides a headed Chrome for Testing browser with **KasmVNC** as the display and no-auth web client. Use the helper scripts so the human can keep watching the same browser while an agent drives it through Chrome DevTools MCP. The scripts avoid client-side MCP config edits and MCP client restarts.

## When to use it

Use this skill for browser work tied to this repo when the user wants to:

- create, start, stop, or list a browser instance;
- reuse "the browser" or "the default browser" in this repo;
- get a screenshot, tab list, page title, DOM value, or console/network detail;
- navigate, click, type, or otherwise drive the visible browser;
- find CDP, Kasm, or Tailscale URLs, or resolve a port conflict;
- avoid touching their MCP client configuration.

If the task is generic web research with no need for this repo's browser, do not start a container just for it.

## Requirements

- Run commands from the repository root; the helper scripts assume that directory.
- Docker Engine or Docker Desktop with the Compose plugin.
- Node.js and npm on the host for `mcp-call.js` and the viewport helpers. Port allocation and instance management are pure bash and need `lsof` or `nc`.
- A bash-compatible shell. The scripts work on macOS and Linux.

## Workflow

1. Start an instance.

   ```sh
   ./scripts/start.sh up -d                  # default: 9222 CDP, 6080 Kasm
   ./scripts/browser-instance.sh create review
   ```

   The helper increments occupied ports. The first start may take a while because the Kasm image is large.

2. Discover the URLs and resolved ports.

   ```sh
   ./scripts/browser-instance.sh ports review
   # Default instance: read HOST_CDP_PORT and HOST_VNC_PORT from .env
   ```

   Output looks like:

   ```text
   Instance:  review
   Instance ID: 5f0f0c2e-...
   CDP:       http://127.0.0.1:9223
   Kasm:      http://127.0.0.1:6081/
   MCP config: ./instances/review/mcp-config.json
   ```

   The default Kasm URL is `http://127.0.0.1:6080/`.

   Check the instance identity before long work or after a failed CDP call:

   ```sh
   ./scripts/instance-identity.sh review
   ./scripts/instance-identity.sh review --ensure
   ```

   `instance_id` is the stable logical ID. A changed `container_id` or
   `generation` with the same `instance_id` means the browser was rebuilt:
   resume with the persisted profile. A changed `instance_id` means a different
   logical instance. Do not search for old container IDs; `--ensure` starts a
   missing/stopped container.

3. Drive the browser through the MCP proxy.

   ```sh
   node scripts/mcp-call.js review --list-tools
   node scripts/mcp-call.js review navigate '{"url":"https://example.com"}'
   node scripts/mcp-call.js review evaluate '{"script":"document.title"}'
   node scripts/mcp-call.js review screenshot '{"filePath":"/tmp/review.png"}'
   ```

   Use `default` for the default instance. `mcp-call.js` starts the MCP proxy with `--browser-url=http://127.0.0.1:<CDP_PORT>` and `--slim`; no client config changes or restarts.

4. Control the viewport.

   ```sh
   node scripts/mcp-call.js review get_viewport '{}'
   node scripts/mcp-call.js review set_viewport '{"width":1280,"height":720}'
   ```

   `set_viewport` resizes the real Chrome window and the in-container watcher shrink-wraps the Kasm X framebuffer to the window. There is no permanent desktop margin.

   For an exact fill of the human's browser, use the Kasm menu item **Fit browser to this window**, or the aspect-match helper:

   ```sh
   node scripts/kasm-viewport.js 1280 720
   node scripts/kasm-viewport.js --match-viewer 1002x934
   ```

   The viewer page shows a `viewer WxH` badge on load/resize; click it to copy the size.

5. Stop or clean up.

   ```sh
   ./scripts/browser-instance.sh down review   # keeps volumes/profile
   ./scripts/start.sh down                     # default instance
   ```

   To inspect the running container:

   ```sh
   docker compose ps
   docker compose logs chrome
   docker compose exec chrome pgrep -a Xvnc
   ```

6. Report back with the instance name, the Kasm URL for the human, the Tailscale URL if one was printed, and what changed in the browser. Keep raw CDP URLs internal unless the user specifically needs them; CDP access is full browser control.

## Viewport and display behavior

- Chrome always runs headed on KasmVNC's display. The agent and the human see the same tabs and page.
- The Kasm control bar is the collapsible menu on the left. A pinned **Collapse** option at the top stays always visible when the menu is open (even with subpanels such as Clipboard or Settings open, or when scrolled), and subpanels open clear of the menu and handle tab.
- Its **Fit browser to this window** item replaces the standard Displays entry and resizes Chrome's frame to the human's browser viewport. The menu closes afterwards.
- The control bar tab defaults to the vertical center of the menu and is draggable up/down. Only its triangle rotates on open/close.
- There are no edge/corner resize handles and no Alt+Right resize; the menu item is the only graphical resize. Edge resize was intentionally removed because the borderless window produced a confusing bottom-side cursor.
- The framebuffer is exactly Chrome's frame at rest. KasmVNC uses a fixed mode list, so `scripts/kasm-xrandr-fit.sh` creates a modeline on demand and switches with `xrandr -s WxH`.
- The Kasm client is patched to `scale` mode (aspect-fit, letterbox/pillarbox) rather than asking the server to resize. Do not add client settings that request remote resize.
- The human resizing their own browser window only re-fits the image; it never changes Chrome's window.

## Tailscale

When Tailscale is installed, logged in, and running, expose the Kasm viewer:

```sh
./scripts/tailscale-serve.sh enable 6080
./scripts/tailscale-serve.sh status 6080
./scripts/tailscale-serve.sh disable 6080
```

One forwarder covers both the Kasm UI and the `/fit` endpoint because they share the published port. Tailscale often cannot hairpin from the serving machine itself; test from another tailnet device. Set `TAILSCALE_SERVE=0` to opt out of automatic forwarding in the helper scripts.

## Multi-instance notes

Each helper-created instance is its own Compose project and gets its own CDP port, Kasm port, profile, downloads, and generated MCP config. Read resolved ports with `ports` or from `instances/<name>/.env`; do not hardcode them. The default instance uses `.env`.

## Guardrails

- Leave MCP client config alone for agent-driven tasks. The helper already connects to the browser; editing config or restarting the client disrupts the developer for no benefit.
- Leave headless, channel, executable-path, and auto-connect flags out of Chrome launches. The container owns the display and binary; changing those flags breaks the shared headed browser.
- Keep host ports loopback-only. CDP is full control of cookies and storage, and Kasm has no authentication by default.
- Do not expose the Kasm viewer or CDP through a public tunnel. Use loopback or an authenticated/Tailscale-only forwarder.
- Treat each instance's profile as a separate browser. Avoid sensitive personal sites while remote debugging is enabled.
- For architecture details, manual Compose commands, and security notes, read `README.md`.

## Chrome sandbox modes

`CHROME_SANDBOX=0` (default) passes `--no-sandbox` for container compatibility. `CHROME_SANDBOX=1` enables Chrome's OS sandbox; in this image it normally requires `compose.sandbox.yaml` because Docker's default seccomp profile blocks Chrome's user namespaces. If mode 1 exits with `No usable sandbox!`, set `CHROME_SANDBOX=0` and recreate.

## Troubleshooting

| Symptom | What to check |
|---|---|
| `instance not found` or `not found` from `mcp-call.js` | Start the default with `start.sh up -d`, or create/up the named instance before calling MCP. |
| `create` says the instance already exists | Use `./scripts/browser-instance.sh up <name>`; `create` only initializes new instances. |
| MCP call exits before responding | Confirm the container is up via `docker compose ps` or `browser-instance.sh ports <name>`, then retry `--list-tools`. |
| Port numbers differ from `.env.example` | Expected. Scripts increment occupied ports; use the resolved values. |
| `Bind for 127.0.0.1:<port> failed: port is already allocated` | A concurrent agent claimed the port after allocation. Run `down <name>`, retry `create <name>` with higher preferred ports, and verify with `ports`. |
| Kasm page does not load | Check `docker compose ps` and `docker compose logs chrome`; confirm `HOST_VNC_PORT` maps to container `6900`. |
| Kasm loads but no Chrome | `docker compose exec chrome pgrep -a Xvnc chrome openbox`; tail `~/chrome.log` and `~/kasm-proxy.log`. |
| Fit button says “Resize failed” | Check `curl -s http://127.0.0.1:<KASM_PORT>/health` and the same-origin `/fit` route. Over Tailscale, the viewer and `/fit` must use the same forwarded port. |
| Kasm view is stretched | Rebuild after KasmVNC upgrades; the Dockerfile patches the client resize mode at build time. |
| CDP refused | Container unhealthy; check logs and `curl http://127.0.0.1:<CDP_PORT>/json/version`. |
| `set_viewport` says size does not fit | Raise `SCREEN_WIDTH`/`SCREEN_HEIGHT` and recreate, or use the Kasm fit action. |
| Page cannot reach host service | Use `http://host.docker.internal:<port>/`; on Linux bind the host server to `0.0.0.0`. |
| Tailnet URL times out from the same machine | Test from another tailnet device; Tailscale Serve usually does not hairpin locally. |
