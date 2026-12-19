#!/usr/bin/env python3
"""Pod gateway: one HTTP front for the two GPU backends inside a RunPod/rented-Pod worker container (stdlib only).

Not to be confused with workers/vast/gateway.py, the CPU-side Vast gateway that holds the Vast key on the API host.

  POST /completion -> llama-server /completion  (12B humanizer)
  POST /score      -> detect worker /score       (MELD, Vanguard, desklib)
  GET  /health     -> 200 {"ok": true} when both backends answer /health, else 503 (no auth, no details)

Used as the "direct" provider endpoint on a rented Pod/instance (WORKER_MODE=direct): bind 0.0.0.0 behind the
provider's TLS proxy or Caddy, with GATEWAY_TOKEN set (the engine sends it as a bearer token; GATEWAY_REQUIRE_TOKEN=1
refuses to start without it).

Environment: GATEWAY_HOST (127.0.0.1), GATEWAY_PORT (18000), GATEWAY_TOKEN, GATEWAY_REQUIRE_TOKEN,
HUMANIZE_BACKEND (http://127.0.0.1:8080), DETECT_BACKEND (http://127.0.0.1:8711).
The GPU side receives no database, Stripe or OpenAI credentials; it never needs them.
"""
from __future__ import annotations

import hmac
import json
import os
import sys
import urllib.error
import urllib.request
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

HOST = os.environ.get("GATEWAY_HOST", "127.0.0.1")
PORT = int(os.environ.get("GATEWAY_PORT", "18000"))
TOKEN = os.environ.get("GATEWAY_TOKEN", "")
REQUIRE_TOKEN = os.environ.get("GATEWAY_REQUIRE_TOKEN", "0") == "1"
BACKENDS = {
    "/completion": os.environ.get("HUMANIZE_BACKEND", "http://127.0.0.1:8080") + "/completion",
    "/score": os.environ.get("DETECT_BACKEND", "http://127.0.0.1:8711") + "/score",
}
HEALTH = [os.environ.get("HUMANIZE_BACKEND", "http://127.0.0.1:8080") + "/health", os.environ.get("DETECT_BACKEND", "http://127.0.0.1:8711") + "/health"]
MAX_BODY = 4 * 1024 * 1024
TIMEOUT = 15 * 60


def backends_healthy() -> bool:
    for url in HEALTH:
        try:
            with urllib.request.urlopen(url, timeout=3) as r:
                if r.status != 200:
                    return False
        except Exception:
            return False
    return True


def forward(url: str, body: bytes) -> tuple[int, bytes]:
    req = urllib.request.Request(url, data=body, method="POST", headers={"Content-Type": "application/json"})
    try:
        with urllib.request.urlopen(req, timeout=TIMEOUT) as r:
            return r.status, r.read()
    except urllib.error.HTTPError as e:
        return e.code, e.read() or b"{}"
    except Exception:
        # Backend still loading or crashed: retryable for the engine (it fails over or defers).
        return 503, json.dumps({"error": "backend not ready"}).encode()


class Handler(BaseHTTPRequestHandler):
    def _send(self, code: int, data: bytes):
        self.send_response(code)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def log_message(self, fmt, *args):  # never log request bodies (customer text) or headers (bearer token)
        pass

    def _authorized(self) -> bool:
        if not TOKEN:
            return True
        got = self.headers.get("Authorization", "")
        return hmac.compare_digest(got.encode(), f"Bearer {TOKEN}".encode())

    def do_GET(self):
        if self.path == "/health":
            ok = backends_healthy()
            return self._send(200 if ok else 503, json.dumps({"ok": ok}).encode())
        self._send(404, b'{"error":"not found"}')

    def do_POST(self):
        url = BACKENDS.get(self.path)
        if not url:
            return self._send(404, b'{"error":"not found"}')
        if not self._authorized():
            return self._send(401, b'{"error":"unauthorized"}')
        n = int(self.headers.get("Content-Length") or 0)
        if n > MAX_BODY:
            return self._send(413, b'{"error":"body too large"}')
        status, data = forward(url, self.rfile.read(n))
        self._send(status, data)


def main():
    if REQUIRE_TOKEN and not TOKEN:
        print(json.dumps({"gateway": "refusing to start: GATEWAY_REQUIRE_TOKEN=1 but GATEWAY_TOKEN is empty"}), flush=True)
        sys.exit(2)
    srv = ThreadingHTTPServer((HOST, PORT), Handler)
    print(json.dumps({"gateway": "listening", "host": HOST, "port": PORT, "auth": bool(TOKEN)}), flush=True)
    srv.serve_forever()


if __name__ == "__main__":
    main()
