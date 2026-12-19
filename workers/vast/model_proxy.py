"""Loopback-only model router. Only the authenticated Vast PyWorker is exposed."""
import asyncio
import json
import os
from pathlib import Path
from aiohttp import ClientSession, ClientTimeout, web
from payloads import BENCHMARK_TEXT, MAX_BODY, validate

DETECT = "http://127.0.0.1:8711"
HUMANIZE = "http://127.0.0.1:8080"
READY_LOG = Path("/var/log/intactvoice/model.log")
DETECTORS = {"meld", "vanguard", "desklib"}


async def app_factory():
    session = ClientSession(timeout=ClientTimeout(total=600))
    # Separate lanes: the humanizer accepts as many concurrent completions as llama-server has slots; the detectors
    # run one batch at a time on their own lane, so a detector call never waits behind a long rewrite.
    slots = max(1, min(8, int(os.environ.get("HUMANIZE_SLOTS", "1"))))
    lanes = {"/completion": asyncio.Semaphore(slots), "/score": asyncio.Semaphore(1), "/benchmark": asyncio.Semaphore(1)}
    loaded = False
    READY_LOG.parent.mkdir(parents=True, exist_ok=True)
    READY_LOG.write_text("")

    async def ready():
        nonlocal loaded
        try:
            async with asyncio.timeout(3):
                async with session.get(DETECT + "/health") as response:
                    d = await response.json()
                    detect_ready = response.status == 200 and DETECTORS <= set(d.get("loaded", []))
                async with session.get(HUMANIZE + "/health") as response:
                    h = await response.json()
                    humanize_ready = response.status == 200 and (h.get("status") == "ok" or h.get("ok") is True)
            if detect_ready and humanize_ready:
                if not loaded:
                    READY_LOG.write_text("INTACTVOICE_MODELS_READY\n")
                    loaded = True
                return True
        except Exception:
            pass
        return False

    async def health(_):
        ok = await ready()
        return web.json_response({"ok": ok}, status=200 if ok else 503)

    async def forward(route, payload):
        target = DETECT if route == "/score" else HUMANIZE
        async with session.post(target + route, json=payload) as response:
            if response.status != 200:
                return response.status, {"error": "model_request_failed"}
            return 200, await response.json()

    async def invoke(request):
        try:
            payload = validate(request.path, await request.json())
        except web.HTTPRequestEntityTooLarge:
            return web.json_response({"error": "body_too_large"}, status=413)
        except (ValueError, TypeError, KeyError):
            return web.json_response({"error": "invalid_request"}, status=400)
        try:
            async with asyncio.timeout(600), lanes[request.path]:
                if request.path == "/benchmark":
                    status, _ = await forward("/score", {"texts": [BENCHMARK_TEXT], "sentences": False, "detectors": list(DETECTORS)})
                    if status != 200:
                        return web.json_response({"error": "benchmark_failed"}, status=503)
                    pf = json.loads(Path("/opt/intactvoice/prompt_format.json").read_text())
                    status, _ = await forward("/completion", {"prompt": pf["instr"] + "\n\n" + BENCHMARK_TEXT + pf["sep"], "n_predict": 128})
                    return web.json_response({"ok": status == 200}, status=status)
                status, body = await forward(request.path, payload)
                return web.json_response(body, status=status)
        except Exception:
            return web.json_response({"error": "model_unavailable"}, status=503)

    async def monitor():
        while True:
            await ready()
            await asyncio.sleep(1)

    async def lifecycle(_):
        task = asyncio.create_task(monitor())
        yield
        task.cancel()
        await asyncio.gather(task, return_exceptions=True)
        await session.close()

    app = web.Application(client_max_size=MAX_BODY)
    app.router.add_get("/health", health)
    app.router.add_post("/health", health)
    for path in ("/score", "/completion", "/benchmark"):
        app.router.add_post(path, invoke)
    app.cleanup_ctx.append(lifecycle)
    return app


if __name__ == "__main__":
    web.run_app(app_factory(), host="127.0.0.1", port=8081, access_log=None, handler_cancellation=True)
