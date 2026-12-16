# Agent instructions

Kasm-Browser-For-Agents provides a headed Chrome for Testing browser with a no-auth **Kasm**
web client that can be created and driven entirely from an agent prompt.

- Start the default browser with `./scripts/start.sh up -d`, or an isolated one with `./scripts/browser-instance.sh create <name>`. Occupied ports are incremented automatically.
- Drive any instance with `node scripts/mcp-call.js <instance|default> <tool> '<json-args>'`. Run `node scripts/mcp-call.js <instance|default> --list-tools` to discover tool names.
- Show the human the Kasm URL from `./scripts/browser-instance.sh ports <name>` (or `.env` for the default instance) if they want to watch. That command also prints the Tailscale URL when Tailscale Serve is running.
- Before long work, or when a CDP call fails, run `./scripts/instance-identity.sh <name|default>` (or `browser-instance.sh ensure <name>`). Compare `instance_id` and `container_id`/`generation`: a changed container/generation with the same `instance_id` means the browser was rebuilt; resume with the persisted profile. A changed `instance_id` means a different logical instance. Do not hunt for old container IDs.
- Do not ask the developer to edit MCP config or restart their MCP client for these tasks. See the portable `SKILL.md` at the repo root (or the tool-specific copies in `.opencode/skill/browser-instance/` and `.claude/skills/browser-instance/`) for full details.
- Chrome resolves target URLs inside its container. Use `http://host.docker.internal:<port>/` for a server on the host, and attach another container with `./scripts/connect-server.sh <name|default> attach <container> <port>` before using its container name. See "Reaching the app under test" in `README.md`.
- Control the viewport with `node scripts/mcp-call.js <name|default> set_viewport '{"width":1280,"height":720}'`; `get_viewport` reads it. This resizes the real Chrome window and shrink-wraps the Kasm framebuffer. The human can resize graphically with the Kasm control-bar item **Fit browser to this window**; there are no window edges to drag.
