"""CPU-only, private Docker-network gateway. Holds the Vast key; GPUs do not.

Health is passive. POST /detect/prepare explicitly wakes capacity before Luna.
Customer payloads and SDK metadata/auth_data must never enter logs or responses.
"""
import asyncio
import json
import logging
import os
import time
from aiohttp import ClientSession, ClientTimeout, web
from payloads import MAX_BODY, validate, workload

os.environ["VAST_LOG_LEVEL"] = "critical"
logging.disable(logging.CRITICAL)  # Suppress child loggers too, including SDK error URLs.


class VastBackend:
    def __init__(self, client, name, instance_control=None):
        self.client, self.name = client, name
        self.endpoint = None
        self.endpoint_lock = asyncio.Lock()
        self.instance_control = instance_control or self.control_instance

    async def control_instance(self, method, instance_id, body=None):
        # Only the CPU gateway has this account key. Never forward provider responses to callers or logs.
        async with ClientSession(headers={"Authorization": "Bearer " + self.client.api_key},
                                 timeout=ClientTimeout(total=15)) as session:
            async with session.request(method, f"https://console.vast.ai/api/v0/instances/{instance_id}/",
                                       json=body, allow_redirects=False) as response:
                if response.status != 200:
                    raise RuntimeError("Instance control unavailable")
                return await response.json()

    async def recover_cold_workers(self, endpoint):
        # Stopped marketplace GPUs can be taken by another renter. The router can keep waiting on that cached
        # worker indefinitely; release only our inactive cache-only worker after Vast confirms it cannot resume.
        for worker in (await endpoint.get_workers())[:2]:
            if worker.status.lower() not in ("stopped", "unavail"):
                continue
            result = await self.instance_control("GET", worker.id)
            instance = result.get("instances", result)
            if isinstance(instance, list):
                instance = instance[0] if len(instance) == 1 else {}
            if not isinstance(instance, dict) or instance.get("id") != worker.id:
                continue
            if (instance.get("label", "").startswith(self.name + ":")
                    and instance.get("gpu_name") == "RTX 5090"
                    and instance.get("actual_status") in ("exited", "stopped")
                    and instance.get("intended_status") == "stopped"):
                resumed = await self.instance_control("PUT", worker.id, {"state": "running"})
                if resumed.get("success") is False and resumed.get("error") == "resources_unavailable":
                    removed = await self.instance_control("DELETE", worker.id)
                    if removed.get("success") is True:
                        print(json.dumps({"event": "gpu.worker.replaced", "instance_id": worker.id,
                                          "reason": "resources_unavailable"}), flush=True)

    async def get_endpoint(self):
        async with self.endpoint_lock:
            if self.endpoint is None:
                async with asyncio.timeout(20):
                    self.endpoint = await self.client.get_endpoint(name=self.name)
            return self.endpoint

    async def ready(self):
        async with asyncio.timeout(1.5):
            endpoint = await self.get_endpoint()
            workers = await endpoint.get_workers()
            return any(w.status.lower() in ("ready", "idle", "working") for w in workers)

    async def request(self, route, payload):
        endpoint = await self.get_endpoint()
        if route == "/health":
            try:
                await self.recover_cold_workers(endpoint)
            except Exception as error:
                # Worker metadata can be rate limited independently of routing. It must not block preparation.
                print(json.dumps({"event": "gpu.worker.recovery_check_failed",
                                  "error_type": type(error).__name__}), flush=True)
        async with asyncio.timeout(900):
            result = await self.client.queue_endpoint_request(
                endpoint=endpoint, worker_route=route, worker_payload=payload,
                cost=workload(route, payload), timeout=890, worker_timeout=600,
                retry=True, max_retries=3,
            )
        status = result.get("status")
        if not result.get("ok"):
            return (400 if status in (400, 413, 422) else 503), {"error": "worker_request_failed"}
        body = result.get("response")
        if not isinstance(body, dict):
            raise ValueError("Invalid worker response")
        # Never expose the SDK wrapper, which contains routing credentials.
        if route == "/health":
            if body.get("ok") is not True:
                return 503, {"error": "worker_not_ready"}
            return 200, {"ok": True}
        if route == "/score":
            if not isinstance(body.get("results"), list) or len(body["results"]) != len(payload["texts"]):
                raise ValueError("Invalid detector response")
            return 200, {k: body[k] for k in ("results", "ms", "revisions") if k in body}
        if not isinstance(body.get("content"), str):
            raise ValueError("Invalid completion response")
        return 200, {k: body[k] for k in ("content", "stop_type", "stopped_limit") if k in body}


def create_app(backend, max_inflight=4):
    inflight = 0
    health_at, health_ok = 0, False
    prepare_task = None
    prepare_done_at = 0

    def preparation_finished(_task):
        nonlocal prepare_done_at
        prepare_done_at = time.monotonic()

    async def health(_request):
        nonlocal health_at, health_ok
        if time.monotonic() - health_at > 5:
            try:
                health_ok = await backend.ready()
            except Exception:
                health_ok = False
            health_at = time.monotonic()
        return web.json_response({"ok": health_ok}, status=200 if health_ok else 503)

    async def invoke(request):
        nonlocal inflight, prepare_task
        route = {"/detect/score": "/score", "/humanize/completion": "/completion", "/detect/prepare": "/health"}[request.path]
        try:
            payload = validate(route, await request.json())
        except web.HTTPRequestEntityTooLarge:
            return web.json_response({"error": "body_too_large"}, status=413)
        except (ValueError, TypeError, KeyError):
            return web.json_response({"error": "invalid_request"}, status=400)
        if inflight >= max_inflight:
            return web.json_response({"error": "worker_busy"}, status=503, headers={"Retry-After": "5"})
        inflight += 1
        try:
            if route == "/health":
                if prepare_task is None or (prepare_task.done() and time.monotonic() - prepare_done_at > 5):
                    prepare_task = asyncio.create_task(backend.request(route, payload))
                    prepare_task.add_done_callback(preparation_finished)
                try:
                    status, body = await asyncio.wait_for(asyncio.shield(prepare_task), timeout=2)
                except asyncio.TimeoutError:
                    # Pollable preparation avoids an HTTP connection sitting silent for a multi-minute cold start.
                    return web.json_response({"ok": False, "status": "warming"}, status=202)
            else:
                status, body = await backend.request(route, payload)
            return web.json_response(body, status=status)
        except Exception:
            # SDK errors can include a URL with credentials or a customer payload.
            return web.json_response({"error": "worker_unavailable"}, status=503)
        finally:
            inflight -= 1

    async def cleanup(_app):
        if prepare_task and not prepare_task.done():
            prepare_task.cancel()
            await asyncio.gather(prepare_task, return_exceptions=True)

    app = web.Application(client_max_size=MAX_BODY)
    for path in ("/detect/health", "/humanize/health"):
        app.router.add_get(path, health)
    for path in ("/detect/score", "/humanize/completion", "/detect/prepare"):
        app.router.add_post(path, invoke)
    async def liveness(_):
        return web.json_response({"ok": True})
    app.router.add_get("/liveness", liveness)
    app.on_cleanup.append(cleanup)
    return app


async def main_app():
    from vastai import Serverless
    name = os.environ.get("VAST_ENDPOINT_NAME")
    if not name or not os.environ.get("VAST_API_KEY"):
        raise RuntimeError("VAST_ENDPOINT_NAME and VAST_API_KEY are required")
    client = Serverless(debug=False, connection_limit=16, default_request_timeout=900)
    app = create_app(VastBackend(client, name), max_inflight=max(1, min(32, int(os.environ.get("GATEWAY_MAX_INFLIGHT", "4")))))
    async def close(_):
        await client.close()
    app.on_cleanup.append(close)
    return app


if __name__ == "__main__":
    web.run_app(main_app(), host="0.0.0.0", port=8712, access_log=None, handler_cancellation=True)
