#!/usr/bin/env node
'use strict';

// MCP proxy in front of chrome-devtools-mcp. It forwards the upstream tools
// unchanged and adds viewport tools that resize the real Chrome window, so an
// MCP client and a human watching Kasm always see the same dimensions.

const { spawn } = require('child_process');
const { getViewport, setViewport } = require('./cdp-viewport');

const argv = process.argv.slice(2);
const browserUrlArg = argv.find(arg => arg.startsWith('--browser-url='));
const browserUrl = browserUrlArg
  ? browserUrlArg.slice('--browser-url='.length)
  : process.env.CDP_URL;

if (!browserUrl) {
  console.error('error: --browser-url=<cdp-url> (or CDP_URL) is required');
  process.exit(1);
}

const BUILTIN_TOOLS = [
  {
    name: 'get_viewport',
    description: 'Report the current page viewport, Chrome window, and Kasm screen dimensions. Viewport tools resize the real window so the Kasm view stays in sync.',
    inputSchema: { type: 'object', properties: {} },
  },
  {
    name: 'set_viewport',
    description: 'Resize the visible Chrome window so the page viewport is exactly width x height CSS pixels. The human watching Kasm sees the same resize.',
    inputSchema: {
      type: 'object',
      properties: {
        width: { type: 'integer', minimum: 500, maximum: 8192, description: 'CSS viewport width (Chrome minimum window width is 500px)' },
        height: { type: 'integer', minimum: 1, maximum: 8192, description: 'CSS viewport height' },
      },
      required: ['width', 'height'],
    },
  },
];
const BUILTIN_NAMES = new Set(BUILTIN_TOOLS.map(tool => tool.name));

function write(message) {
  process.stdout.write(`${JSON.stringify(message)}\n`);
}

function errorResult(id, error) {
  return {
    jsonrpc: '2.0',
    id,
    result: {
      content: [{ type: 'text', text: `error: ${error.message}` }],
      isError: true,
    },
  };
}

async function handleBuiltin(message) {
  const { name } = message.params;
  const args = message.params.arguments || {};
  try {
    const result = name === 'get_viewport'
      ? await getViewport(browserUrl)
      : await setViewport(browserUrl, args.width, args.height);
    return {
      jsonrpc: '2.0',
      id: message.id,
      result: { content: [{ type: 'text', text: JSON.stringify(result, null, 2) }] },
    };
  } catch (error) {
    return errorResult(message.id, error);
  }
}

// Forward every chrome-devtools-mcp flag we do not consume ourselves, so
// options such as --slim and --background-new-pages=true keep working in
// generated configs and in mcp-call.js.
const upstreamArgs = argv.filter(arg => !arg.startsWith('--browser-url='));
const mcpArgs = [
  '--yes',
  'chrome-devtools-mcp@latest',
  `--browser-url=${browserUrl}`,
  '--no-usage-statistics',
  ...upstreamArgs,
];

const child = spawn('npx', mcpArgs, { stdio: ['pipe', 'pipe', 'ignore'] });
const listRequestIds = new Set();

function lineReader(onLine) {
  let buffer = '';
  return chunk => {
    buffer += chunk.toString();
    const lines = buffer.split('\n');
    buffer = lines.pop();
    for (const line of lines) {
      if (!line.trim().startsWith('{')) continue;
      try { onLine(JSON.parse(line)); } catch { /* ignore malformed line */ }
    }
  };
}

process.stdin.on('data', lineReader(message => {
  if (message.method === 'tools/list' && message.id !== undefined) {
    listRequestIds.add(message.id);
  }
  if (message.method === 'tools/call' && message.id !== undefined &&
      BUILTIN_NAMES.has(message.params && message.params.name)) {
    handleBuiltin(message).then(write);
    return;
  }
  child.stdin.write(`${JSON.stringify(message)}\n`);
}));

child.stdout.on('data', lineReader(message => {
  if (message.id !== undefined && listRequestIds.has(message.id)) {
    listRequestIds.delete(message.id);
    if (Array.isArray(message.result && message.result.tools)) {
      const names = new Set(message.result.tools.map(tool => tool.name));
      for (const tool of BUILTIN_TOOLS) {
        if (!names.has(tool.name)) message.result.tools.push(tool);
      }
    }
  }
  write(message);
}));

function shutdown() {
  if (!child.killed) child.kill();
}
process.stdin.on('end', shutdown);
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
child.on('exit', code => {
  if (code !== 0 && code !== null) {
    console.error(`chrome-devtools-mcp exited with code ${code}`);
  }
  process.exit(code === null ? 0 : code);
});
