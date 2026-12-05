#!/bin/sh
# Print the outer (window-manager frame) size of the Chrome window as WxH.
# The human drags this frame's edges; the framebuffer must match it or the
# titlebar/borders get clipped. Falls back to the client size when the WM
# reports no _NET_FRAME_EXTENTS (e.g. undecorated).
set -eu
: "${DISPLAY:=:99}"

line="$(DISPLAY="$DISPLAY" xwininfo -root -tree 2>/dev/null | grep -m1 'Chromium-browser')"
[ -n "$line" ] || exit 1
wid="$(printf '%s\n' "$line" | awk '{print $1}')"
geo="$(printf '%s\n' "$line" | grep -o '[0-9][0-9]*x[0-9][0-9]*+[0-9][0-9]*+[0-9][0-9]*' | head -1 | cut -d+ -f1)"
[ -n "$geo" ] || exit 1

ext="$(DISPLAY="$DISPLAY" xprop -id "$wid" _NET_FRAME_EXTENTS 2>/dev/null \
  | sed -n 's/.*= \([0-9][0-9]*\), \([0-9][0-9]*\), \([0-9][0-9]*\), \([0-9][0-9]*\).*/\1 \2 \3 \4/p')"
if [ -z "$ext" ]; then
  printf '%s\n' "$geo"
  exit 0
fi

IFS=' ' read -r left right top bottom <<EOF
$ext
EOF
w="${geo%%x*}"; h="${geo##*x}"
printf '%sx%s\n' "$((w + left + right))" "$((h + top + bottom))"
