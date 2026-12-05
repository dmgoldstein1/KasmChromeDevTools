#!/usr/bin/env python3
"""Resize endpoint behind the same-origin proxy.

The viewer's "Fit CfT to this window" button posts {width,height} to /fit on the
same port as the Kasm page; the Go proxy forwards /fit here. Bound to loopback:
only the proxy can reach it, and publishing/forwarding the viewer port is enough
for Tailscale too.

GET  /health             -> {"ok": true}
POST /fit {width,height} -> {"ok": true, "frame": "WxH"}
"""
import json
import os
import subprocess
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

FIT = "/usr/local/bin/kasm-fit-window"
IDENTITY = os.path.expanduser("~/.browser-identity.json")


class Handler(BaseHTTPRequestHandler):
    server_version = "kasm-fit/1.0"

    def _json(self, code, payload):
        body = json.dumps(payload).encode()
        self.send_response(code)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_OPTIONS(self):
        self.send_response(204)
        self.end_headers()

    def do_GET(self):
        if self.path == "/health":
            self._json(200, {"ok": True})
        elif self.path == "/identity":
            try:
                with open(IDENTITY) as f:
                    data = json.load(f)
                data["status"] = "running"
                self._json(200, data)
            except (OSError, ValueError) as exc:
                self._json(503, {"ok": False, "error": str(exc)})
        else:
            self._json(404, {"ok": False, "error": "not found"})

    def do_POST(self):
        if self.path != "/fit":
            self._json(404, {"ok": False, "error": "not found"})
            return
        try:
            length = int(self.headers.get("Content-Length", "0"))
            if length <= 0 or length > 4096:
                raise ValueError("bad length")
            data = json.loads(self.rfile.read(length))
            w = int(data["width"])
            h = int(data["height"])
        except (ValueError, KeyError, TypeError):
            self._json(400, {"ok": False, "error": "expected JSON {width,height}"})
            return
        if not (500 <= w <= 8192 and 400 <= h <= 8192):
            self._json(400, {"ok": False, "error": "size out of range"})
            return
        try:
            proc = subprocess.run(
                [FIT, f"{w}x{h}"],
                capture_output=True, text=True, timeout=30, check=False,
            )
        except (OSError, subprocess.SubprocessError) as exc:
            self._json(500, {"ok": False, "error": str(exc)})
            return
        if proc.returncode != 0:
            self._json(500, {"ok": False, "error": (proc.stderr or proc.stdout).strip()[:300]})
            return
        self._json(200, {"ok": True, "frame": proc.stdout.strip().splitlines()[-1]})

    def log_message(self, format, *args):  # pylint: disable=redefined-builtin
        print("kasm-fit: " + (format % args), flush=True)


if __name__ == "__main__":
    ThreadingHTTPServer(("127.0.0.1", 6902), Handler).serve_forever()
