#!/usr/bin/env node
// Print the first available loopback TCP port at or after the preferred port.
// Usage: find-free-port.js <preferred-port> [comma,separated,excluded,ports]

const net = require('net');

const preferred = Number(process.argv[2]);
if (!Number.isInteger(preferred) || preferred < 1 || preferred > 65535) {
  console.error(`invalid preferred port: ${process.argv[2]}`);
  process.exit(1);
}

const excluded = new Set(
  (process.argv[3] || '')
    .split(',')
    .filter(Boolean)
    .map(Number),
);

function isFree(port) {
  return new Promise(resolve => {
    const server = net.createServer();
    server.once('error', () => resolve(false));
    server.once('listening', () => server.close(() => resolve(true)));
    server.listen(port, '127.0.0.1');
  });
}

(async () => {
  for (let port = preferred; port <= 65535; port++) {
    if (!excluded.has(port) && await isFree(port)) {
      console.log(port);
      return;
    }
  }
  console.error(`no free port found at or after ${preferred}`);
  process.exit(1);
})();
