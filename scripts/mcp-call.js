#!/usr/bin/env node
// Call a Chrome DevTools MCP tool against a browser instance from this repo.
// Usage: mcp-call.js <instance|default> <tool|--list-tools> [json-arguments]
//
// This talks directly to the instance's CDP endpoint through browser-mcp.js,
// so the developer does not need to edit their MCP client config or restart
// the client. The proxy adds get_viewport/set_viewport tools.

const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');

const root = path.resolve(__dirname, '..');
const instancesDir = path.join(root, 'instances');
const INSTANCE_NAME_RE = /^[a-z0-9][a-z0-9_-]*$/;
const [target = 'default', tool, rawArgs = '{}'] = process.argv.slice(2);

function usage() {
  console.error('Usage: mcp-call.js <instance|default> <tool|--list-tools> [json-arguments]');
  process.exit(1);
}

if (!tool) usage();

function readEnv(file) {
  const values = {};
  for (const line of fs.readFileSync(file, 'utf8').split('\n')) {
    const match = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)=(.*)$/);
    if (!match) continue;
    let value = match[2].trim();
    if ((value.startsWith('"') && value.endsWith('"')) ||
        (value.startsWith("'") && value.endsWith("'"))) {
      value = value.slice(1, -1);
    }
    values[match[1]] = value;
  }
  return values;
}

function resolveEnvFile(instanceName) {
  if (instanceName === 'default' || instanceName === '.') {
    return path.join(root, '.env');
  }
  if (!INSTANCE_NAME_RE.test(instanceName)) {
    console.error(`error: invalid instance name '${instanceName}'`);
    process.exit(1);
  }
  const resolved = path.resolve(instancesDir, instanceName, '.env');
  if (!resolved.startsWith(instancesDir + path.sep)) {
    console.error(`error: invalid instance name '${instanceName}'`);
    process.exit(1);
  }
  return resolved;
}

const envFile = resolveEnvFile(target);

if (!fs.existsSync(envFile)) {
  console.error(
    `error: ${envFile} not found. Start the instance first with ` +
    'scripts/start.sh up -d (default) or scripts/browser-instance.sh create <name>.',
  );
  process.exit(1);
}

const env = readEnv(envFile);
const url = process.env.CDP_URL || (env.HOST_CDP_PORT ? `http://127.0.0.1:${env.HOST_CDP_PORT}` : '');
if (!url) {
  console.error(`error: HOST_CDP_PORT is not set in ${envFile} and CDP_URL is empty`);
  process.exit(1);
}

let args;
try {
  args = JSON.parse(rawArgs);
} catch (error) {
  console.error(`error: invalid JSON arguments: ${error.message}`);
  process.exit(1);
}

const child = spawn(
  process.execPath,
  [
    path.join(__dirname, 'browser-mcp.js'),
    `--browser-url=${url}`,
    '--slim',
  ],
  { stdio: ['pipe', 'pipe', 'ignore'] },
);

let buffer = '';
let finished = false;

const timeout = setTimeout(() => {
  if (!finished) {
    finished = true;
    child.kill();
    console.error(`error: MCP call to ${url} timed out`);
    process.exit(1);
  }
}, 30000);

function send(message) {
  child.stdin.write(`${JSON.stringify(message)}\n`);
}

function finish(message) {
  finished = true;
  clearTimeout(timeout);
  console.log(JSON.stringify(message, null, 2));
  child.kill();
  process.exit(message.error ? 1 : 0);
}

function handleMessage(message) {
  if (message.id === 1 && message.result) {
    send({ jsonrpc: '2.0', method: 'notifications/initialized' });
    if (tool === '--list-tools' || tool === 'tools/list') {
      send({ jsonrpc: '2.0', id: 2, method: 'tools/list', params: {} });
    } else {
      send({
        jsonrpc: '2.0',
        id: 2,
        method: 'tools/call',
        params: { name: tool, arguments: args },
      });
    }
    return;
  }
  if (message.id === 2) {
    finish(message.result ?? message.error ?? message);
  }
}

child.stdout.on('data', chunk => {
  buffer += chunk.toString();
  const lines = buffer.split('\n');
  buffer = lines.pop();
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed.startsWith('{')) continue;
    let message;
    try {
      message = JSON.parse(trimmed);
    } catch {
      continue;
    }
    handleMessage(message);
  }
});

child.on('exit', code => {
  if (finished) return;
  finished = true;
  clearTimeout(timeout);
  console.error(`error: chrome-devtools-mcp exited with code ${code} before responding`);
  process.exit(1);
});

send({
  jsonrpc: '2.0',
  id: 1,
  method: 'initialize',
  params: {
    protocolVersion: '2025-03-26',
    capabilities: {},
    clientInfo: { name: 'browser-instance-helper', version: '1.0.0' },
  },
});
