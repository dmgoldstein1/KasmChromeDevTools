# syntax=docker/dockerfile:1

# Tiny same-origin front door: serves the Kasm UI and /fit on one port.
FROM golang:1.26.11-alpine AS proxy
WORKDIR /src
COPY scripts/kasm-proxy.go .
RUN CGO_ENABLED=0 go build -trimpath -ldflags="-s -w" -o /kasm-proxy kasm-proxy.go

FROM debian:trixie-slim

SHELL ["/bin/bash", "-o", "pipefail", "-c"]

ARG TARGETARCH
ARG CHROME_VERSION=158.0.8127.88
ARG KASMVNC_VERSION=1.5.2

ENV DEBIAN_FRONTEND=noninteractive \
    DISPLAY=:99 \
    CHROME_PROFILE=/home/browser/profile \
    SCREEN_WIDTH=2560 \
    SCREEN_HEIGHT=1440

# Bump (or pass --build-arg APT_UPGRADE_EPOCH=YYYY-MM-DD) to pull fresh
# Debian security updates even when the base image digest is unchanged.
ARG APT_UPGRADE_EPOCH=2026-12-04

# KasmVNC + Chrome runtime. KasmVNC is the X server, so no Xvfb/x11vnc/websockify.
# Debian runtime packages are intentionally unpinned so trixie-security patches
# are picked up automatically without breaking builds when Debian supersedes old revisions.
# hadolint ignore=DL3008
RUN : "${APT_UPGRADE_EPOCH}" && apt-get update \
 && apt-get install -y --no-install-recommends \
      ca-certificates \
      curl \
      perl \
      tar \
      unzip \
      socat \
      procps \
      openssl \
      xdotool \
      dbus-x11 \
      x11-xserver-utils \
      x11-utils \
      openbox \
      fonts-liberation \
      libasound2t64 \
      libatk-bridge2.0-0 \
      libatk1.0-0 \
      libcairo2 \
      libcups2 \
      libdrm2 \
      libgbm1 \
      libnspr4 \
      libnss3 \
      libpango-1.0-0 \
      libx11-6 \
      libx11-xcb1 \
      libxcb1 \
      libxcomposite1 \
      libxdamage1 \
      libxext6 \
      libxfixes3 \
      libxkbcommon0 \
      libxrandr2 \
      libxshmfence1 \
 && apt-get upgrade -y \
 && rm -rf /var/lib/apt/lists/* \
 && install -d -o root -g root -m 1777 /tmp/.X11-unix \
 && install -d -o root -g root /var/lib/openbox \
 && printf '%s\n' \
   '<?xml version="1.0" encoding="UTF-8"?>' \
   '<openbox_menu xmlns="http://openbox.org/">' \
   '  <menu id="root-menu" label="Openbox" />' \
   '</openbox_menu>' > /var/lib/openbox/debian-menu.xml

# KasmVNC server (trixie build, arch-selected). ~2MB, provides X + web client.
# NOTE: do not execute kasmvncserver/vncserver during build — the Perl launcher
# prompts via TextUI and hangs forever with no TTY. Verify files only.
RUN set -eux; \
    case "$TARGETARCH" in \
      amd64) KASM_ARCH=amd64 ;; \
      arm64) KASM_ARCH=arm64 ;; \
      *) echo "Unsupported TARGETARCH: $TARGETARCH" >&2; exit 1 ;; \
    esac; \
    curl -fsSL "https://github.com/kasmtech/KasmVNC/releases/download/v${KASMVNC_VERSION}/kasmvncserver_debian_trixie_${KASMVNC_VERSION}_${KASM_ARCH}.deb" -o /tmp/kasmvnc.deb; \
    apt-get update; \
    apt-get install -y --no-install-recommends /tmp/kasmvnc.deb; \
    apt-get upgrade -y; \
    rm -f /tmp/kasmvnc.deb; \
    rm -rf /var/lib/apt/lists/*; \
    test -x /usr/bin/kasmvncserver; \
    test -f /usr/share/kasmvnc/www/index.html; \
    dpkg -l kasmvncserver

# Default the web client's resize mode to "scale" (aspect-fit with
# letterbox/pillarbox) instead of upstream's "remote". "remote" asks the
# server to resize the desktop to match the viewer; this server refuses
# (-AcceptSetDesktopSize=0, desktop.allow_resize=false), the client then
# disables scaling entirely and stretches the framebuffer to fill the window
# (distorted aspect; parts unusable on odd window sizes). "scale" never
# requests a server resize and aspect-fits the fixed framebuffer instead, so
# viewer resizes only re-fit and the agent/human-owned Chrome viewport is
# never distorted. Verified at build time; re-check on KasmVNC upgrades.
RUN set -eux; \
    count=0; \
    for www_js in /usr/share/kasmvnc/www/assets/ui-*.js; do \
      count=$((count + 1)); \
      test "$(grep -o 'initSetting("resize","remote")' "$www_js" | wc -l)" = 1; \
      sed -i 's/initSetting("resize","remote")/initSetting("resize","scale")/' "$www_js"; \
      test "$(grep -o 'initSetting("resize","scale")' "$www_js" | wc -l)" = 1; \
      ! grep -q 'initSetting("resize","remote")' "$www_js"; \
    done; \
    test "$count" = 1

# Viewer-size badge: non-layout overlay showing the human's viewport size, so
# the aspect can be matched exactly with kasm-viewport.js --match-viewer.
COPY scripts/kasm-viewer-size.js /usr/share/kasmvnc/www/viewer-size.js
RUN set -eux; \
    test -f /usr/share/kasmvnc/www/viewer-size.js; \
    grep -q '</body>' /usr/share/kasmvnc/www/index.html; \
    sed -i 's#</body>#<script src="viewer-size.js"></script></body>#' /usr/share/kasmvnc/www/index.html; \
    grep -q 'viewer-size.js' /usr/share/kasmvnc/www/index.html

# Chrome for Testing, pinned.
RUN set -eux; \
    case "$TARGETARCH" in \
      amd64) PLATFORM=linux64 ;; \
      arm64) PLATFORM=linux-arm64 ;; \
      *) echo "Unsupported TARGETARCH: $TARGETARCH" >&2; exit 1 ;; \
    esac; \
    curl -fsSL "https://storage.googleapis.com/chrome-for-testing-public/${CHROME_VERSION}/${PLATFORM}/chrome-${PLATFORM}.zip" -o /tmp/chrome.zip; \
    unzip -q /tmp/chrome.zip -d /opt/cft; \
    rm -f /tmp/chrome.zip; \
    ln -s "/opt/cft/chrome-${PLATFORM}/chrome" /usr/local/bin/chrome; \
    /usr/local/bin/chrome --version

RUN useradd --create-home --uid 1000 --shell /bin/sh browser \
 && mkdir -p /home/browser/profile /home/browser/Downloads /home/browser/.vnc \
 && chown -R browser:browser /home/browser

COPY docker-entrypoint.sh /usr/local/bin/docker-entrypoint.sh
COPY scripts/kasm-xrandr-fit.sh /usr/local/bin/kasm-xrandr-fit
COPY scripts/kasm-chrome-frame.sh /usr/local/bin/kasm-chrome-frame
COPY scripts/kasm-fit-window.sh /usr/local/bin/kasm-fit-window
COPY scripts/kasm-control.py /usr/local/bin/kasm-control.py
COPY --from=proxy /kasm-proxy /usr/local/bin/kasm-proxy
RUN chmod 0755 /usr/local/bin/docker-entrypoint.sh /usr/local/bin/kasm-xrandr-fit /usr/local/bin/kasm-chrome-frame /usr/local/bin/kasm-fit-window /usr/local/bin/kasm-control.py /usr/local/bin/kasm-proxy

USER browser
WORKDIR /home/browser

ENTRYPOINT ["/usr/local/bin/docker-entrypoint.sh"]
