#!/usr/bin/env node
// Set the Kasm Chrome viewport AND shrink-wrap the X framebuffer around it,
// so the Kasm web client aspect-fits mostly-Chrome instead of mostly-desktop.
// Usage:
//   kasm-viewport.js <width> <height>        (CSS viewport pixels, min width 500)
//   kasm-viewport.js --match-viewer <WxH>    (keep current width; pick the height
//                                             whose frame aspect matches the
//                                             human's browser viewport, so the
//                                             viewer fills with zero bands)
// Env: CDP_URL (default http://127.0.0.1:9225)
//
// Flow: read current viewport+screen over CDP; if the requested window does not
// fit the screen, grow the screen first (the generic set_viewport refuses to
// resize into a smaller screen); set the viewport; then shrink-wrap the screen
// to the resulting window. Human drag-resizes are picked up by the in-container
// watcher instead (same xrandr helper, reactive).
'use strict';

const { spawnSync } = require('child_process');
const path = require('path');

const root = path.resolve(__dirname, '..', '..');
const cdp = require(path.join(root, 'scripts', 'cdp-viewport.js'));

const kasmDir = __dirname;
const cdpUrl = process.env.CDP_URL || 'http://127.0.0.1:9225';
// The framebuffer is always exactly the Chrome frame (no edge-drag margin).
const growMargin = 0;

function xrandrExec(args) {
  const r = spawnSync(
    'docker',
    ['compose', 'exec', '-T', 'chrome', ...args],
    { cwd: kasmDir, encoding: 'utf8', timeout: 60000 },
  );
  return (r.stdout || '') + (r.stderr || '');
}

function xrandrFit(geo) {
  const r = spawnSync(
    'docker',
    ['compose', 'exec', '-T', 'chrome', '/usr/local/bin/kasm-xrandr-fit', geo],
    { cwd: kasmDir, encoding: 'utf8', timeout: 60000 },
  );
  if (r.status !== 0) {
    throw new Error(`kasm-xrandr-fit ${geo} failed: ${(r.stderr || r.stdout || '').trim()}`);
  }
}

function chromeFrame() {
  const out = xrandrExec(['/usr/local/bin/kasm-chrome-frame']).trim();
  const m = out.match(/^(\d+)x(\d+)$/);
  if (!m) throw new Error(`cannot read Chrome frame size: ${out.slice(0, 200)}`);
  return { width: Number(m[1]), height: Number(m[2]) };
}

function lock() { xrandrExec(['sh', '-c', 'touch "$HOME/.vnc/.viewport-lock"']); }
function unlock() { xrandrExec(['sh', '-c', 'rm -f "$HOME/.vnc/.viewport-lock"']); }

function mcpSetViewport(width, height) {
  const r = spawnSync(
    process.execPath,
    [path.join(root, 'scripts', 'mcp-call.js'), 'default', 'set_viewport',
      JSON.stringify({ width, height })],
    { encoding: 'utf8', timeout: 60000, env: { ...process.env, CDP_URL: cdpUrl } },
  );
  if (r.status !== 0) {
    throw new Error(`set_viewport failed: ${(r.stderr || r.stdout || '').trim().slice(0, 500)}`);
  }
  return JSON.parse(r.stdout);
}

async function main() {
  const matchViewer = process.argv[2] === '--match-viewer';
  let viewer = null;
  let width;
  let height;

  if (matchViewer) {
    const m = /^(\d+)x(\d+)$/.exec(process.argv[3] || '');
    if (!m) {
      console.error('Usage: kasm-viewport.js --match-viewer <viewerW>x<viewerH>');
      process.exit(1);
    }
    viewer = { width: Number(m[1]), height: Number(m[2]) };
  } else {
    width = Number(process.argv[2]);
    height = Number(process.argv[3]);
    if (!Number.isInteger(width) || !Number.isInteger(height)) {
      console.error('Usage: kasm-viewport.js <width> <height>');
      process.exit(1);
    }
  }

  lock();
  try {
    const cur = await cdp.getViewport(cdpUrl);
    const frame = chromeFrame();
    const chromeW = cur.window.width - cur.width;
    const chromeH = cur.window.height - cur.height;
    // Frame extents live outside Chrome's own size; the framebuffer must
    // include them or the outer border/titlebar gets clipped.
    const extW = frame.width - cur.window.width;
    const extH = frame.height - cur.window.height;

    if (matchViewer) {
      // Keep the current viewport width; choose the height whose framebuffer
      // (frame + margin) has the viewer's aspect. formula:
      //   (frameW + m) / (frameH + m) = vw / vh
      width = cur.width;
      const frameW = width + chromeW + extW;
      const frameH = (frameW + growMargin) * viewer.height / viewer.width - growMargin;
      height = Math.round(frameH - chromeH - extH);
      if (height < 1) height = 1;
      if (height > 8192) height = 8192;
    }

    // +2px slack: scrollbars appearing/vanishing between the measure and the
    // resize can shift Chrome's offsets by a pixel; shrink-wrap corrects after.
    const needW = width + chromeW + extW + growMargin + 2;
    const needH = height + chromeH + extH + growMargin + 2;
    if (needW > cur.screen.width || needH > cur.screen.height) {
      console.error(`growing screen to ${needW}x${needH} first`);
      xrandrFit(`${needW}x${needH}`);
    }

    const res = mcpSetViewport(width, height);
    if (res.isError) {
      throw new Error(res.content.map(c => c.text).join('\n'));
    }
    const fitted = chromeFrame();
    xrandrFit(`${fitted.width + growMargin}x${fitted.height + growMargin}`);
    const fresh = await cdp.getViewport(cdpUrl);
    console.log(JSON.stringify(fresh, null, 2));
  } finally {
    unlock();
  }
}

main().catch(error => { console.error(`error: ${error.message}`); process.exit(1); });

// Never leave the watcher suspended if this process is interrupted.
for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP']) {
  process.on(signal, () => {
    try { unlock(); } catch { /* container may be gone */ }
    process.exit(1);
  });
}
