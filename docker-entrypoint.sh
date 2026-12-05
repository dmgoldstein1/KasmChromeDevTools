#!/bin/sh
set -eu

: "${DISPLAY:=:99}"
: "${SCREEN_WIDTH:=2560}"
: "${SCREEN_HEIGHT:=1440}"
: "${CHROME_PROFILE:=/home/browser/profile}"
: "${CHROME_SANDBOX:=0}"
: "${KASM_PORT:=6901}"
: "${INSTANCE_NAME:=default}"
: "${BROWSER_INSTANCE_ID:=}"

display_number="${DISPLAY#:}"
mkdir -p /tmp/.X11-unix
rm -f "/tmp/.X${display_number}-lock" "/tmp/.X11-unix/X${display_number}"
rm -f "$CHROME_PROFILE/SingletonLock" "$CHROME_PROFILE/SingletonSocket" "$CHROME_PROFILE/SingletonCookie"
rm -f "$HOME/.vnc/${DISPLAY}.pid" "$HOME/.vnc/${DISPLAY}.log" 2>/dev/null || true

# Stable logical identity (survives container rebuilds in the profile volume)
# plus a per-start generation and the Docker container ID. The viewer exposes
# this at /identity so long-running agents can tell a rebuild from a different
# instance.
identity_profile="$CHROME_PROFILE/.browser-identity.json"
profile_id=""
profile_generation=""
if [ -f "$identity_profile" ]; then
  profile_id="$(sed -n 's/.*"instance_id"[[:space:]]*:[[:space:]]*"\([^"]*\)".*/\1/p' "$identity_profile" | head -1)"
  profile_generation="$(sed -n 's/.*"generation"[[:space:]]*:[[:space:]]*\([0-9][0-9]*\).*/\1/p' "$identity_profile" | head -1)"
fi
if [ -z "$BROWSER_INSTANCE_ID" ]; then
  if [ -n "$profile_id" ]; then
    BROWSER_INSTANCE_ID="$profile_id"
  elif command -v openssl >/dev/null 2>&1; then
    BROWSER_INSTANCE_ID="$(openssl rand -hex 16)"
  else
    BROWSER_INSTANCE_ID="$(date +%s)-$$"
  fi
fi
export BROWSER_INSTANCE_ID
generation=1
case "$profile_generation" in
  ''|*[!0-9]*) ;;
  *) generation=$((profile_generation + 1)) ;;
esac
if [ -n "$profile_id" ] && [ "$profile_id" != "$BROWSER_INSTANCE_ID" ]; then
  echo "warning: profile identity belongs to instance $profile_id; using $BROWSER_INSTANCE_ID" >&2
  generation=1
fi

container_id="$(cat /etc/hostname 2>/dev/null || printf 'unknown')"
started_at="$(date -u +%Y-%m-%dT%H:%M:%SZ)"
chrome_version="$(chrome --version 2>/dev/null || printf 'unknown')"
safe_name="$(printf '%s' "$INSTANCE_NAME" | tr -d '\\"')"
safe_chrome="$(printf '%s' "$chrome_version" | tr -d '\\"')"
identity_json="$(printf '%s\n' \
  '{' \
  "  \"instance_name\": \"$safe_name\"," \
  "  \"instance_id\": \"$BROWSER_INSTANCE_ID\"," \
  "  \"container_id\": \"$container_id\"," \
  "  \"generation\": $generation," \
  "  \"started_at\": \"$started_at\"," \
  "  \"chrome_version\": \"$safe_chrome\"" \
  '}')"
printf '%s\n' "$identity_json" > "$identity_profile"
printf '%s\n' "$identity_json" > "$HOME/.browser-identity.json"
echo "Browser instance $BROWSER_INSTANCE_ID ($INSTANCE_NAME) generation $generation, container $container_id" >&2


# KasmVNC is the X server + web client. No Xvfb/x11vnc/websockify needed.
# -disableBasicAuth gives direct browser access with no login prompt.
# Bind loopback-only; auth is handled elsewhere (loopback publish + tailnet).
mkdir -p "$HOME/.vnc"
# Undecorated Chrome: no title bar, buttons, border, or edge resize. In this
# single-window appliance the only graphical resize is the Kasm control-bar
# "Fit browser to this window" item; the agent can still set arbitrary sizes
# over CDP. Removing the border also removes openbox's invisible bottom-edge
# resize cursor (the stray down-arrow glyph).
mkdir -p "$HOME/.config/openbox"
if [ ! -f "$HOME/.config/openbox/rc.xml" ]; then
  cp /etc/xdg/openbox/rc.xml "$HOME/.config/openbox/rc.xml"
fi
if ! grep -q 'Chromium-browser' "$HOME/.config/openbox/rc.xml"; then
  python3 - "$HOME/.config/openbox/rc.xml" <<'PY'
import sys
path = sys.argv[1]
rule = '''  <application class="Chromium-browser*">
    <decor>no</decor>
    <focus>yes</focus>
    <position force="yes">
      <x>0</x>
      <y>0</y>
    </position>
  </application>
'''
with open(path) as f:
    content = f.read()
assert '</applications>' in content, 'no </applications> in rc.xml'
content = content.replace('</applications>', rule + '</applications>', 1)
with open(path, 'w') as f:
    f.write(content)
print('openbox: added undecorated Chromium rule')
PY
fi
# No invisible 1px frame: keepBorder=no removes the edge openbox used to show
# the bottom-side resize cursor. Also drop Alt+Right resize so the Kasm menu is
# the only graphical resize.
python3 - "$HOME/.config/openbox/rc.xml" <<'PY'
import re
import sys
path = sys.argv[1]
with open(path) as f:
    content = f.read()

if '<keepBorder>' in content:
    content = re.sub(r'<keepBorder>.*?</keepBorder>', '<keepBorder>no</keepBorder>', content, count=1)
else:
    assert '</theme>' in content, 'no </theme> in rc.xml'
    content = content.replace('</theme>', '  <keepBorder>no</keepBorder>\n</theme>', 1)

content = re.sub(
    r'\s*<mousebind button="A-Right" action="Drag">\s*'
    r'<action name="Resize"/>\s*</mousebind>\s*',
    '\n',
    content,
    count=1,
)

with open(path, 'w') as f:
    f.write(content)
print('openbox: borderless Chrome; edge/Alt+Right resize disabled')
PY
# Skip KasmVNC's desktop-environment selector: we provide our own xstartup
# (openbox). Without this file it prompts interactively and hangs with no TTY.
touch "$HOME/.vnc/.de-was-selected"
cat > "$HOME/.vnc/xstartup" <<'EOF'
#!/bin/sh
xset -dpms 2>/dev/null || true
xset s off 2>/dev/null || true
exec openbox-session
EOF
chmod +x "$HOME/.vnc/xstartup"

# Shrink-wrap watcher: keep the X framebuffer exactly the Chrome frame. There
# is no edge-drag margin or resize affordance; the Kasm menu (or the agent's
# kasm-viewport.js) changes the size.
fit_viewport_loop() {
  stable_geo=""
  stable_n=0
  while true; do
    sleep 2
    # Suspended while kasm-viewport.js drives (it manages the screen itself).
    if [ -f "$HOME/.vnc/.viewport-lock" ]; then
      stable_geo=""; stable_n=0
      continue
    fi
    frame="$(/usr/local/bin/kasm-chrome-frame 2>/dev/null || true)"
    if [ -z "$frame" ]; then
      stable_geo=""; stable_n=0
      continue
    fi
    geo="$frame"
    cur="$(DISPLAY=:99 xrandr 2>/dev/null | grep -o 'current [0-9][0-9]* x [0-9][0-9]*' | grep -o '[0-9][0-9]* x [0-9][0-9]*' | tr -d ' ')"
    # NOTE: the current-resolution line, not the *-marked mode line — custom
    # modes list their name there (e.g. kasm_500x1282_60), not WxH.
    # Validate before any arithmetic: a transient xrandr/xwininfo failure
    # yields empty/garbage, and under `set -eu` that would kill this
    # background loop silently. Skip the cycle instead.
    case "$geo:$cur" in
      [0-9]*x[0-9]*:[0-9]*x[0-9]*) ;;
      *) stable_geo=""; stable_n=0; continue ;;
    esac
    if [ "$geo" = "$cur" ]; then
      stable_geo=""; stable_n=0
      continue
    fi
    # Ignore <=8px shrink (border rounding, 1px jitter): a mode switch for a
    # few pixels is not worth it. A frame LARGER than the screen clips pixels,
    # so always fix that.
    gw="${geo%%x*}"; gh="${geo##*x}"
    cw="${cur%%x*}"; ch="${cur##*x}"
    dw=$((gw - cw)); dh=$((gh - ch))
    adw=${dw#-}; adh=${dh#-}
    if { [ "$dw" -le 0 ] && [ "$dh" -le 0 ] && [ "$adw" -le 8 ] && [ "$adh" -le 8 ]; }; then
      stable_geo=""; stable_n=0
      continue
    fi
    if [ "$geo" = "$stable_geo" ]; then
      stable_n=$((stable_n + 1))
    else
      stable_geo="$geo"
      stable_n=0
    fi
    if [ "$stable_n" -ge 1 ]; then
      /usr/local/bin/kasm-xrandr-fit "$geo" 2>/dev/null || true
      stable_geo=""
      stable_n=0
    fi
  done
}
fit_viewport_loop &

# Self-signed cert for KasmVNC's web endpoint (loopback-only; TLS terminates here
# in plain HTTP mode with -sslOnly=0, but the server still requires readable
# cert files — the system snakeoil key is not readable by the browser user).
if [ ! -f "$HOME/.vnc/self.pem" ]; then
  openssl req -x509 -newkey rsa:2048 \
    -keyout "$HOME/.vnc/self.key" -out "$HOME/.vnc/self.crt" \
    -days 3650 -nodes -subj "/CN=localhost" 2>/dev/null
  cat "$HOME/.vnc/self.crt" "$HOME/.vnc/self.key" > "$HOME/.vnc/self.pem"
fi

# Pre-write KasmVNC config so first run does not generate snakeoil defaults
# (unreadable by this user) and does not prompt for desktop selection.
# NOTE: interface 0.0.0.0 binds inside the container only; compose publishes
# the port on host loopback (127.0.0.1), so external access is still loopback-only.
# allow_resize=false + allow_client_to_override=false decouple the server
# framebuffer from the human's browser size: viewer resizes only re-scale
# (letterbox/pillarbox) instead of changing the X display.
cat > "$HOME/.vnc/kasmvnc.yaml" <<EOF
network:
  interface: 0.0.0.0
  protocol: http
  websocket_port: ${KASM_PORT}
  ssl:
    require_ssl: false
    pem_certificate: ${HOME}/.vnc/self.crt
    pem_key: ${HOME}/.vnc/self.key
desktop:
  resolution:
    width: ${SCREEN_WIDTH}
    height: ${SCREEN_HEIGHT}
  allow_resize: false
runtime_configuration:
  allow_client_to_override_kasm_server_settings: false
EOF

# KasmVNC prompts interactively for a write-access user on first start.
# Answer "2" (Start without a user) to every prompt since browser access is
# unauthenticated by design here (-disableBasicAuth, loopback-only).
# -AcceptSetDesktopSize=0 refuses viewer-driven framebuffer resizes, so the
# human resizing their browser only re-scales (letterbox/pillarbox) instead of
# changing Chrome's viewport. Chrome's viewport is changed explicitly: by the
# agent via CDP set_viewport, or by the human dragging Chrome's edges in openbox.
# -AllowOverride omits `desktop` so clients cannot override server settings.
yes 2 | vncserver "$DISPLAY" \
  -geometry "${SCREEN_WIDTH}x${SCREEN_HEIGHT}" \
  -depth 24 \
  -websocketPort "$KASM_PORT" \
  -httpd /usr/share/kasmvnc/www \
  -interface 0.0.0.0 \
  -disableBasicAuth \
  -sslOnly=0 \
  -cert "$HOME/.vnc/self.pem" \
  -AcceptSetDesktopSize=0 \
  -AllowOverride AcceptPointerEvents,SendCutText,AcceptCutText,SendPrimary \
  -BlacklistThreshold=0 \
  -FrameRate 60 \
  -DynamicQualityMin=7 \
  -DynamicQualityMax=9 &

# Wait for the Kasm X socket before starting Chrome/openbox dependants.
attempt=0
while [ ! -S "/tmp/.X11-unix/X${display_number}" ]; do
  attempt=$((attempt + 1))
  if [ "$attempt" -ge 100 ]; then
    echo "error: KasmVNC did not create display $DISPLAY" >&2
    exit 1
  fi
  sleep 0.1
done

# Chrome binds CDP to loopback; socat bridges it for Docker publishing.
socat TCP-LISTEN:9223,bind=0.0.0.0,fork,reuseaddr TCP:127.0.0.1:9222 &

# Viewer "Fit CfT to this window" button endpoint. Loopback-only via compose;
# resizes Chrome's frame to the browser's viewport and shrink-wraps the screen.
python3 /usr/local/bin/kasm-control.py >"$HOME/kasm-control.log" 2>&1 &
# Same-origin front door: serves the viewer and /fit on one published port.
/usr/local/bin/kasm-proxy >"$HOME/kasm-proxy.log" 2>&1 &

case "$CHROME_SANDBOX" in
  0|false|no|off|"")
    set -- --no-sandbox
    echo "Chrome sandbox disabled (--no-sandbox)" >&2
    ;;
  1|true|yes|on)
    set --
    echo "Chrome sandbox enabled (CHROME_SANDBOX=$CHROME_SANDBOX)" >&2
    ;;
  *)
    echo "error: CHROME_SANDBOX must be 0 or 1 (got '$CHROME_SANDBOX')" >&2
    exit 1
    ;;
esac

# Intentionally word-split EXTRA_CHROME_ARGS as space-separated CLI flags.
# shellcheck disable=SC2086
chrome \
  "$@" \
  --user-data-dir="$CHROME_PROFILE" \
  --remote-debugging-address=127.0.0.1 \
  --remote-debugging-port=9222 \
  '--remote-allow-origins=*' \
  --no-first-run \
  --no-default-browser-check \
  --password-store=basic \
  --force-dark-mode \
  --enable-features=WebUIDarkMode \
  --window-position=0,0 \
  --window-size="${SCREEN_WIDTH},${SCREEN_HEIGHT}" \
  ${EXTRA_CHROME_ARGS:-} \
  about:blank >"$HOME/chrome.log" 2>&1 &
chrome_pid=$!

cleanup() {
  trap - TERM INT EXIT
  pids="$(jobs -p)"
  if [ -n "$pids" ]; then
    printf '%s\n' "$pids" | while IFS= read -r pid; do
      [ -n "$pid" ] && kill "$pid" 2>/dev/null || true
    done
  fi
  vncserver -kill "$DISPLAY" 2>/dev/null || true
}
trap cleanup TERM INT EXIT

wait "$chrome_pid"
