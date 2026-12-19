#!/usr/bin/env python3
"""Starts the colocated GPU backends inside one container and reports readiness.

  llama-server  12B humanizer (pinned GGUF), 127.0.0.1:8080, HUMANIZE_PARALLEL slots x HUMANIZE_CTX context
  detect        workers/detect/server.py, 127.0.0.1:8711, all three detectors resident on CUDA
  pod gateway   workers/pod-gateway/pod_gateway.py (direct mode), one authenticated front for both

Models live under MODELS_DIR (/models: a persistent volume, a RunPod network volume symlinked there, or baked into the
image). With FETCH_MODELS_ON_BOOT=1 and missing weights, deploy/fetch-models.sh downloads the pinned revisions once
(under a file lock, so several workers sharing a volume do not download twice). Download time on a running worker is
billed by the provider; prefer baking or a pre-filled volume.

Logs: every backend writes to MODEL_LOG (default /var/log/intactvoice/model.log, truncated per start). READY_LINE marks
"backends loaded", FATAL_LINE an unrecoverable error. (The Vast worker image is separate: workers/vast/, deploy/VAST-SETUP.md.)

VRAM (UNVERIFIED on an RTX 5090, 32 GB): humanizer Q8_0 weights ~12.7 GB + KV cache for 4 x 8192 tokens + three
detectors ~4-8 GB. Measure at 1/2/4 slots during the paid evaluation; lower HUMANIZE_PARALLEL if memory is tight.
"""
from __future__ import annotations

import json
import os
import subprocess
import sys
import threading
import time
import urllib.request
from pathlib import Path

ROOT = Path(os.environ.get("WORKER_ROOT", Path(__file__).resolve().parents[1]))  # .../workers
MODELS_DIR = Path(os.environ.get("MODELS_DIR", "/models"))
GGUF = MODELS_DIR / "gguf" / "humanizer-12b-Q8_0.gguf"
MODEL_LOG = Path(os.environ.get("MODEL_LOG", "/var/log/intactvoice/model.log"))
LLAMA_SERVER = os.environ.get("LLAMA_SERVER", "llama-server")
PARALLEL = int(os.environ.get("HUMANIZE_PARALLEL", "4"))
CTX = int(os.environ.get("HUMANIZE_CTX", "8192"))
FETCH_SCRIPT = os.environ.get("FETCH_MODELS_SCRIPT", "/deploy/fetch-models.sh")
READY_LINE = "IntactVoice backends ready"
FATAL_LINE = "IntactVoice backend fatal"

HUMANIZE_URL = "http://127.0.0.1:8080"
DETECT_URL = "http://127.0.0.1:8711"
GATEWAY_URL = f"http://127.0.0.1:{os.environ.get('GATEWAY_PORT', '18000')}"

procs: dict[str, subprocess.Popen] = {}
_log_lock = threading.Lock()


def log(line: str):
    with _log_lock:
        with MODEL_LOG.open("a") as f:
            f.write(line + "\n")
    print(line, flush=True)


def ensure_models():
    if GGUF.exists():
        return
    if os.environ.get("FETCH_MODELS_ON_BOOT", "0") != "1":
        log(f"{FATAL_LINE}: model weights missing under {MODELS_DIR} and FETCH_MODELS_ON_BOOT is not 1")
        sys.exit(3)
    MODELS_DIR.mkdir(parents=True, exist_ok=True)
    lock = MODELS_DIR / ".fetch.lock"
    # flock serialises concurrent first boots on a shared volume; the second worker finds the files present.
    cmd = ["flock", str(lock), "bash", "-c", f'test -f "{GGUF}" || bash "{FETCH_SCRIPT}"']
    env = {**os.environ, "MODELS_DIR": str(MODELS_DIR), "DETECT_DIR": str(ROOT / "detect"), "HF_HOME": str(MODELS_DIR / "hf")}
    with MODEL_LOG.open("a") as out:
        if subprocess.call(cmd, env=env, stdout=out, stderr=subprocess.STDOUT) != 0 or not GGUF.exists():
            log(f"{FATAL_LINE}: pinned model download failed")
            sys.exit(3)


def _spawn(name: str, cmd: list[str], env: dict | None = None):
    out = MODEL_LOG.open("a")
    procs[name] = subprocess.Popen(cmd, stdout=out, stderr=subprocess.STDOUT, env={**os.environ, **(env or {})})


def _healthy(url: str) -> bool:
    try:
        with urllib.request.urlopen(url + "/health", timeout=3) as r:
            return r.status == 200
    except Exception:
        return False


def start(gateway: bool, gateway_host: str = "127.0.0.1"):
    MODEL_LOG.parent.mkdir(parents=True, exist_ok=True)
    MODEL_LOG.write_text("")  # current run only (no stale "ready" lines)
    ensure_models()
    _spawn("humanize", [LLAMA_SERVER, "-m", str(GGUF), "-c", str(CTX * PARALLEL), "-np", str(PARALLEL), "-ngl", "99", "--host", "127.0.0.1", "--port", "8080"])
    _spawn("detect", [sys.executable, str(ROOT / "detect" / "server.py")],
           {"DETECT_HOST": "127.0.0.1", "DETECT_PORT": "8711", "DETECT_RESIDENT": "1", "DETECT_DEVICE": os.environ.get("DETECT_DEVICE", "cuda"), "HF_HOME": str(MODELS_DIR / "hf"), "HF_HUB_OFFLINE": "1"})
    if gateway:
        _spawn("gateway", [sys.executable, str(ROOT / "pod-gateway" / "pod_gateway.py")], {"GATEWAY_HOST": gateway_host})
    threading.Thread(target=_watch, daemon=True).start()


def _watch():
    while True:
        for name, p in list(procs.items()):
            if p.poll() is not None:
                log(f"{FATAL_LINE}: {name} exited with code {p.returncode}")
                return
        time.sleep(2)


def wait_ready(timeout: float = float(os.environ.get("WORKER_BOOT_TIMEOUT", "900"))) -> bool:
    deadline = time.time() + timeout
    urls = [HUMANIZE_URL, DETECT_URL] + ([GATEWAY_URL] if "gateway" in procs else [])
    while time.time() < deadline:
        if any(p.poll() is not None for p in procs.values()):
            return False
        if all(_healthy(u) for u in urls):
            log(READY_LINE)
            return True
        time.sleep(2)
    log(f"{FATAL_LINE}: backends not healthy within {int(timeout)}s")
    return False


def main():
    """`supervisor.py direct`: backends + authenticated pod gateway on 0.0.0.0 (rented Pod behind TLS)."""
    os.environ["GATEWAY_REQUIRE_TOKEN"] = "1"
    start(gateway=True, gateway_host="0.0.0.0")
    if not wait_ready():
        sys.exit(4)
    while all(p.poll() is None for p in procs.values()):
        time.sleep(5)
    sys.exit(5)


if __name__ == "__main__":
    main()
