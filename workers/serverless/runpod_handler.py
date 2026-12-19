#!/usr/bin/env python3
"""RunPod Serverless handler for the colocated IntactVoice GPU worker (humanize + detect on one GPU).

Docs (checked 2026-10-05): handler functions https://docs.runpod.io/serverless/workers/handler-functions,
concurrent handlers (concurrency_modifier) https://docs.runpod.io/serverless/workers/concurrent-handler.
Models load once at container start, outside the handler (RunPod bills from "Running", which includes this load).

Job input (sent by engine/src/workers/providers/runpod.ts):
  {"kind": "humanize", "body": <llama-server /completion JSON>}
  {"kind": "detect",   "body": {"texts": [...], "detectors": [...], "sentences": bool}}
Output envelope (always a COMPLETED job, so the engine can classify the backend status):
  {"ok": true, "body": <backend JSON>} | {"ok": false, "status": <http status>, "error": "<message>"}
Unexpected exceptions propagate: RunPod marks the job FAILED and the engine treats that as a retryable worker failure.
Request bodies (customer text) are never logged.
"""
from __future__ import annotations

import asyncio
import json
import os
import sys
import urllib.error
import urllib.request
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import supervisor  # noqa: E402

import runpod  # noqa: E402  (pinned in requirements-runpod.txt)

BACKENDS = {"humanize": supervisor.HUMANIZE_URL + "/completion", "detect": supervisor.DETECT_URL + "/score"}
CONCURRENCY = int(os.environ.get("RUNPOD_CONCURRENCY", os.environ.get("HUMANIZE_PARALLEL", "4")))
TIMEOUT = 15 * 60


def _post(url: str, body: dict) -> dict:
    req = urllib.request.Request(url, data=json.dumps(body).encode(), method="POST", headers={"Content-Type": "application/json"})
    try:
        with urllib.request.urlopen(req, timeout=TIMEOUT) as r:
            return {"ok": True, "body": json.loads(r.read() or b"null")}
    except urllib.error.HTTPError as e:
        try:
            err = json.loads(e.read() or b"{}").get("error", "")
        except Exception:
            err = ""
        return {"ok": False, "status": e.code, "error": str(err)[:300]}
    except (urllib.error.URLError, ConnectionError, TimeoutError):
        return {"ok": False, "status": 503, "error": "backend not ready"}


async def handler(job):
    data = job.get("input") or {}
    kind, body = data.get("kind"), data.get("body")
    if kind not in BACKENDS or not isinstance(body, dict):
        return {"ok": False, "status": 400, "error": "input must be {kind: humanize|detect, body: {...}}"}
    return await asyncio.to_thread(_post, BACKENDS[kind], body)


def concurrency(_current: int) -> int:
    # llama-server batches HUMANIZE_PARALLEL slots; the detect server serialises internally. Unverified on a 5090.
    return CONCURRENCY


if __name__ == "__main__":
    supervisor.start(gateway=False)
    if not supervisor.wait_ready():
        sys.exit(4)  # RunPod marks the worker unhealthy and retries; repeated failures scale the endpoint down
    runpod.serverless.start({"handler": handler, "concurrency_modifier": concurrency})
