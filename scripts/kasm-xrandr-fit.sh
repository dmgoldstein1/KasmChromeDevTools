#!/bin/sh
# Shrink-wrap (or grow) the Kasm X framebuffer to a WxH window size.
# Idempotent: safe to re-run for the same or ±1px sizes (Chrome's offsets can
# drift by a pixel when scrollbars appear/vanish). KasmVNC only offers fixed
# modes via xrandr, so build a modeline on demand (VNC ignores the timings).
# Usage: kasm-xrandr-fit 500x1282
set -eu

: "${DISPLAY:=:99}"
geo="${1:?usage: kasm-xrandr-fit WxH}"
w="${geo%%x*}"
h="${geo##*x}"
case "$w$h" in *[!0-9]*|'') echo "error: bad geometry '$geo'" >&2; exit 1;; esac
if [ "$w" -lt 32 ] || [ "$h" -lt 32 ]; then
  echo "error: geometry '$geo' below X minimum 32x32" >&2; exit 1
fi

xrandr_query() { DISPLAY="$DISPLAY" xrandr 2>/dev/null; }
# Parse the "current W x H" line, not the *-marked mode line: custom modes show
# their name there (e.g. kasm_500x1282_60), not the resolution.
current="$(xrandr_query | grep -o 'current [0-9][0-9]* x [0-9][0-9]*' | grep -o '[0-9][0-9]* x [0-9][0-9]*' | tr -d ' ')"
if [ "$current" = "${w}x${h}" ]; then exit 0; fi

output="$(xrandr_query | awk '/ connected/{print $1; exit}')"
if [ -z "$output" ]; then echo "error: no connected output" >&2; exit 1; fi

# Custom size: create the mode (ignoring already-exists from a previous run
# in this X server lifetime) and attach it. The actual switch below uses
# `xrandr -s WxH`, which viewers survive; the explicit
# `--output VNC-0 --mode NAME` path was observed to drop connected viewers.
mode="kasm_${w}x${h}_60"
if ! xrandr_query | grep -q "^ *${w}x${h} "; then
  clock="$(awk -v w="$w" -v h="$h" 'BEGIN { printf "%.2f", w*h*60*1.35/1000000 }')"
  DISPLAY="$DISPLAY" xrandr --newmode "$mode" "$clock" \
    "$w" "$((w+40))" "$((w+90))" "$((w+160))" \
    "$h" "$((h+3))" "$((h+13))" "$((h+38))" -hsync +vsync 2>/dev/null || true
  DISPLAY="$DISPLAY" xrandr --addmode "$output" "$mode" 2>/dev/null || true
fi
DISPLAY="$DISPLAY" xrandr -s "${w}x${h}" 2>/dev/null || \
  DISPLAY="$DISPLAY" xrandr --output "$output" --mode "$mode"
