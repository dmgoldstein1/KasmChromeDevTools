#!/usr/bin/env node
'use strict';

// Read and change the real Chrome window size over CDP. Resizing the window
// (rather than applying Emulation.setDeviceMetricsOverride) keeps the page
// viewport and the Kasm view showing the same thing.

const REQUEST_TIMEOUT_MS = 10000;
const PAGE_METRICS_EXPR = [
  'JSON.stringify({',
  '  width: innerWidth,',
  '  height: innerHeight,',
  '  outerWidth: outerWidth,',
  '  outerHeight: outerHeight,',
  '  dpr: devicePixelRatio,',
  '  screenWidth: screen.width,',
  '  screenHeight: screen.height',
  '})',
].join('\n');

function parseCdpBaseUrl(cdpUrl) {
  let parsed;
  try {
    parsed = new URL(cdpUrl);
  } catch {
    throw new Error(`invalid CDP_URL: ${cdpUrl}`);
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error(`CDP_URL must use http: or https: (got ${parsed.protocol})`);
  }
  return parsed;
}

function assertNodeVersion() {
  if (typeof WebSocket === 'undefined' || typeof fetch === 'undefined') {
    throw new Error('Node.js 22 or newer is required for viewport tools');
  }
}

function checkResponse(response, method) {
  if (response.error) {
    throw new Error(`${method}: ${response.error.message || JSON.stringify(response.error)}`);
  }
  return response.result;
}

async function connect(cdpUrl) {
  assertNodeVersion();

  const baseUrl = parseCdpBaseUrl(cdpUrl);
  let version;
  try {
    const response = await fetch(new URL('/json/version', baseUrl));
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    version = await response.json();
  } catch (error) {
    throw new Error(`cannot reach CDP at ${cdpUrl}: ${error.message}`);
  }
  if (!version.webSocketDebuggerUrl) {
    throw new Error(`CDP at ${cdpUrl} did not provide a webSocketDebuggerUrl`);
  }

  const ws = new WebSocket(version.webSocketDebuggerUrl);
  const pending = new Map();
  let nextId = 0;

  await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('timed out opening CDP WebSocket')), REQUEST_TIMEOUT_MS);
    ws.addEventListener('open', () => { clearTimeout(timer); resolve(); }, { once: true });
    ws.addEventListener('error', () => { clearTimeout(timer); reject(new Error('CDP WebSocket error')); }, { once: true });
  });

  ws.addEventListener('message', event => {
    let message;
    try { message = JSON.parse(event.data); } catch { return; }
    if (!message.id || !pending.has(message.id)) return;
    const { resolve, reject, timer } = pending.get(message.id);
    clearTimeout(timer);
    pending.delete(message.id);
    if (message.error) reject(new Error(message.error.message || JSON.stringify(message.error)));
    else resolve(message);
  });

  function call(method, params = {}, sessionId) {
    return new Promise((resolve, reject) => {
      const id = ++nextId;
      const timer = setTimeout(() => {
        pending.delete(id);
        reject(new Error(`${method} timed out`));
      }, REQUEST_TIMEOUT_MS);
      pending.set(id, { resolve, reject, timer });
      ws.send(JSON.stringify({ id, method, params, ...(sessionId ? { sessionId } : {}) }));
    });
  }

  function close() {
    for (const { timer } of pending.values()) clearTimeout(timer);
    pending.clear();
    ws.close();
  }

  return { call, close };
}

async function attachToFirstPage(connection) {
  const targets = checkResponse(await connection.call('Target.getTargets'), 'Target.getTargets');
  const page = targets.targetInfos.find(
    target => target.type === 'page' && !target.url.startsWith('chrome://'),
  );
  if (!page) throw new Error('no page target is open; navigate the browser first');
  const attached = checkResponse(
    await connection.call('Target.attachToTarget', { targetId: page.targetId, flatten: true }),
    'Target.attachToTarget',
  );
  return { targetId: page.targetId, sessionId: attached.sessionId };
}

async function evaluateJson(connection, sessionId, expression) {
  const result = checkResponse(
    await connection.call('Runtime.evaluate', {
      expression,
      returnByValue: true,
      awaitPromise: true,
    }, sessionId),
    'Runtime.evaluate',
  );
  if (result.exceptionDetails) {
    throw new Error(result.exceptionDetails.text || 'Runtime.evaluate failed');
  }
  return JSON.parse(result.result.value);
}

async function browserWindow(connection, targetId) {
  const info = checkResponse(
    await connection.call('Browser.getWindowForTarget', { targetId }),
    'Browser.getWindowForTarget',
  );
  const bounds = checkResponse(
    await connection.call('Browser.getWindowBounds', { windowId: info.windowId }),
    'Browser.getWindowBounds',
  ).bounds;
  return { windowId: info.windowId, bounds };
}

function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

async function getViewport(cdpUrl) {
  const connection = await connect(cdpUrl);
  try {
    const { targetId, sessionId } = await attachToFirstPage(connection);
    const page = await evaluateJson(connection, sessionId, PAGE_METRICS_EXPR);
    const { bounds } = await browserWindow(connection, targetId);
    return {
      width: page.width,
      height: page.height,
      window: { width: bounds.width, height: bounds.height },
      screen: { width: page.screenWidth, height: page.screenHeight },
      deviceScaleFactor: page.dpr,
    };
  } finally {
    connection.close();
  }
}

async function setViewport(cdpUrl, width, height) {
  if (!Number.isInteger(width) || width < 500 || width > 8192) {
    throw new Error('width must be an integer between 500 and 8192 (Chrome minimum window width)');
  }
  if (!Number.isInteger(height) || height < 1 || height > 8192) {
    throw new Error('height must be an integer between 1 and 8192');
  }

  const connection = await connect(cdpUrl);
  try {
    const { targetId, sessionId } = await attachToFirstPage(connection);
    let page = await evaluateJson(connection, sessionId, PAGE_METRICS_EXPR);

    // The window is larger than the page viewport because of Chrome's toolbar,
    // window decorations, and any visible scrollbars. Add those offsets back
    // so the requested size is the CSS viewport, not the outer window size.
    const chromeWidth = page.outerWidth - page.width;
    const chromeHeight = page.outerHeight - page.height;
    const windowWidth = width + chromeWidth;
    const windowHeight = height + chromeHeight;
    if (windowWidth > page.screenWidth || windowHeight > page.screenHeight) {
      throw new Error(
        `viewport ${width}x${height} needs a ${windowWidth}x${windowHeight} window, ` +
        `but the Kasm screen is ${page.screenWidth}x${page.screenHeight}. ` +
        'Increase SCREEN_WIDTH/SCREEN_HEIGHT and recreate the instance.',
      );
    }

    const { windowId } = await browserWindow(connection, targetId);
    checkResponse(
      await connection.call('Browser.setWindowBounds', {
        windowId,
        bounds: { width: windowWidth, height: windowHeight, windowState: 'normal' },
      }),
      'Browser.setWindowBounds',
    );

    // Chrome applies window bounds asynchronously; wait for the page to settle.
    for (let attempt = 0; attempt < 20; attempt += 1) {
      await sleep(100);
      page = await evaluateJson(connection, sessionId, PAGE_METRICS_EXPR);
      if (page.width === width && page.height === height) break;
    }
    if (page.width !== width || page.height !== height) {
      throw new Error(
        `Chrome clamped the viewport to ${page.width}x${page.height}; ` +
        `requested ${width}x${height}. Check the Kasm screen size and Chrome's minimum window size.`,
      );
    }
    const { bounds } = await browserWindow(connection, targetId);
    return {
      width: page.width,
      height: page.height,
      window: { width: bounds.width, height: bounds.height },
      screen: { width: page.screenWidth, height: page.screenHeight },
      deviceScaleFactor: page.dpr,
    };
  } finally {
    connection.close();
  }
}

module.exports = { getViewport, setViewport };

if (require.main === module) {
  const [cdpUrl = 'http://127.0.0.1:9222', command = 'get', w, h] = process.argv.slice(2);
  const action = command === 'set'
    ? setViewport(cdpUrl, Number(w), Number(h))
    : getViewport(cdpUrl);
  action.then(result => console.log(JSON.stringify(result, null, 2)))
    .catch(error => { console.error(`error: ${error.message}`); process.exit(1); });
}
