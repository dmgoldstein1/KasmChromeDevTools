#!/bin/sh
# Resize the Chrome window so its outer FRAME is exactly WxH pixels (the
# human browser's viewport size), then shrink-wrap the framebuffer to it.
# This is the "fill my browser" action behind the viewer button.
set -eu
: "${DISPLAY:=:99}"
: "${KASM_RESIZE_HEADROOM:=800}"

target="${1:?usage: kasm-fit-window WxH}"
tw="${target%%x*}"; th="${target##*x}"
case "$tw$th" in *[!0-9]*|'') echo "error: bad size '$target'" >&2; exit 1;; esac
[ "$tw" -ge 500 ] || tw=500
[ "$th" -ge 400 ] || th=400

# Keep the shrink-wrap watcher out of the way while we resize in steps.
lock="$HOME/.vnc/.viewport-lock"
mkdir -p "$HOME/.vnc"
touch "$lock"
trap 'rm -f "$lock"' EXIT INT TERM

line="$(DISPLAY="$DISPLAY" xwininfo -root -tree 2>/dev/null | grep -m1 'Chromium-browser')"
[ -n "$line" ] || { echo "error: Chrome window not found" >&2; exit 1; }
wid="$(printf '%s\n' "$line" | awk '{print $1}')"
cgeo="$(printf '%s\n' "$line" | grep -o '[0-9][0-9]*x[0-9][0-9]*+[0-9][0-9]*+[0-9][0-9]*' | head -1 | cut -d+ -f1)"
cw0="${cgeo%%x*}"; ch0="${cgeo##*x}"

frame="$(/usr/local/bin/kasm-chrome-frame)"
fw="${frame%%x*}"; fh="${frame##*x}"
extW=$((fw - cw0)); extH=$((fh - ch0))

# Grow the screen first so openbox can honour the requested frame size.
growW=$((tw + KASM_RESIZE_HEADROOM))
growH=$((th + KASM_RESIZE_HEADROOM))
cur="$(DISPLAY="$DISPLAY" xrandr 2>/dev/null | grep -o 'current [0-9][0-9]* x [0-9][0-9]*' | grep -o '[0-9][0-9]* x [0-9][0-9]*' | tr -d ' ')"
sw="${cur%%x*}"; sh="${cur##*x}"
[ "$growW" -gt "$sw" ] || growW="$sw"
[ "$growH" -gt "$sh" ] || growH="$sh"
/usr/local/bin/kasm-xrandr-fit "${growW}x${growH}" 2>/dev/null || true

# The window is undecorated, so the client size is the frame minus its 1px
# border. xdotool sets the client size; openbox adds the border back.
cw=$((tw - extW)); ch=$((th - extH))
[ "$cw" -ge 500 ] || cw=500
[ "$ch" -ge 300 ] || ch=300
DISPLAY="$DISPLAY" xdotool windowsize --sync "$wid" "$cw" "$ch"

for _ in 1 2 3 4 5 6 7 8 9 10; do
  sleep 0.15
  newframe="$(/usr/local/bin/kasm-chrome-frame 2>/dev/null || true)"
  [ -n "$newframe" ] && [ "$newframe" = "${tw}x${th}" ] && break
done
newframe="$(/usr/local/bin/kasm-chrome-frame)"
/usr/local/bin/kasm-xrandr-fit "$newframe" 2>/dev/null || true
printf '%s\n' "$newframe"
