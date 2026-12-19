"""Exercise the real private HTTP boundary without GPUs, credentials or spending."""
import asyncio
import unittest
from types import SimpleNamespace
from aiohttp.test_utils import TestClient, TestServer
from gateway import VastBackend, create_app
from payloads import MAX_BODY, validate


class FakeBackend:
    def __init__(self):
        self.calls = []
        self.is_ready = False
        self.failed = False
        self.block = None

    async def ready(self):
        return self.is_ready

    async def request(self, route, payload):
        self.calls.append(route)
        if self.failed:
            raise RuntimeError("secret-and-customer-text-must-never-escape")
        if self.block:
            await self.block.wait()
        return 200, {"ok": True} if route == "/health" else {"results": []}


class GatewayTests(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self):
        self.backend = FakeBackend()
        self.client = TestClient(TestServer(create_app(self.backend, max_inflight=1)))
        await self.client.start_server()

    async def asyncTearDown(self):
        await self.client.close()

    async def test_passive_health_never_recruits_a_worker(self):
        response = await self.client.get("/detect/health")
        self.assertEqual(response.status, 503)
        self.assertEqual(self.backend.calls, [])
        self.assertEqual((await self.client.get("/liveness")).status, 200)

    async def test_sdk_idle_and_working_workers_are_ready_without_waking_them(self):
        for status in ("idle", "working", "READY", "created", "model_loading", "unavail"):
            async def workers():
                return [SimpleNamespace(status=status)]
            backend = VastBackend(object(), "unit")
            backend.endpoint = SimpleNamespace(get_workers=workers)
            self.assertEqual(await backend.ready(), status in ("idle", "working", "READY"))

    async def test_prepare_explicitly_wakes_capacity(self):
        response = await self.client.post("/detect/prepare", json={})
        self.assertEqual(response.status, 200)
        self.assertEqual(self.backend.calls, ["/health"])

    async def test_slow_prepare_returns_pending_and_polls_one_shared_wake(self):
        self.backend.block = asyncio.Event()
        first = await self.client.post("/detect/prepare", json={})
        self.assertEqual(first.status, 202)
        self.assertEqual(await first.json(), {"ok": False, "status": "warming"})
        self.assertEqual(self.backend.calls, ["/health"])
        self.backend.block.set()
        final = await self.client.post("/detect/prepare", json={})
        self.assertEqual(final.status, 200)
        self.assertEqual(self.backend.calls, ["/health"])

    async def test_unavailable_standby_is_replaced_only_after_provider_confirms_lost_gpu(self):
        calls = []
        async def control(method, instance_id, body=None):
            calls.append((method, instance_id, body))
            if method == "GET":
                return {"instances": {"id": instance_id, "label": "unit:1:2", "gpu_name": "RTX 5090",
                                      "actual_status": "exited", "intended_status": "stopped"}}
            if method == "PUT":
                return {"success": False, "error": "resources_unavailable"}
            return {"success": True}
        async def workers():
            return [SimpleNamespace(id=7, status="unavail"), SimpleNamespace(id=8, status="ready")]
        backend = VastBackend(object(), "unit", instance_control=control)
        await backend.recover_cold_workers(SimpleNamespace(get_workers=workers))
        self.assertEqual([c[0] for c in calls], ["GET", "PUT", "DELETE"])
        self.assertTrue(all(c[1] == 7 for c in calls))

    async def test_recovery_preserves_running_foreign_and_resumable_workers(self):
        for foreign, running, resumable in [(True, False, False), (False, True, False), (False, False, True)]:
            calls = []
            async def control(method, instance_id, body=None):
                calls.append(method)
                if method == "GET":
                    return {"instances": {"id": instance_id, "label": "other:1:2" if foreign else "unit:1:2",
                        "gpu_name": "RTX 5090", "actual_status": "running" if running else "exited",
                        "intended_status": "stopped"}}
                return {"success": resumable}
            async def workers():
                return [SimpleNamespace(id=7, status="unavail")]
            await VastBackend(object(), "unit", instance_control=control).recover_cold_workers(SimpleNamespace(get_workers=workers))
            self.assertNotIn("DELETE", calls)
            self.assertEqual(calls, ["GET", "PUT"] if resumable else ["GET"])

    async def test_worker_metadata_outage_does_not_block_normal_preparation(self):
        async def workers():
            raise RuntimeError("provider secret must not escape")
        class Client:
            def queue_endpoint_request(self, **_):
                async def result():
                    return {"ok": True, "status": 200, "response": {"ok": True}}
                return result()
        backend = VastBackend(Client(), "unit")
        backend.endpoint = SimpleNamespace(get_workers=workers)
        self.assertEqual(await backend.request("/health", {}), (200, {"ok": True}))

    async def test_invalid_and_oversized_bodies_do_no_paid_work(self):
        for payload in ([], {"texts": [""]}, {"texts": ["ok"], "url": "https://example.com"}):
            self.assertEqual((await self.client.post("/detect/score", json=payload)).status, 400)
        response = await self.client.post("/detect/score", data='x' * (MAX_BODY + 1), headers={"Content-Type": "application/json"})
        self.assertEqual(response.status, 413)
        self.assertEqual(self.backend.calls, [])

    async def test_wrong_methods_and_paths_do_no_work(self):
        self.assertEqual((await self.client.get("/detect/score")).status, 405)
        self.assertEqual((await self.client.post("/unload", json={})).status, 404)
        self.assertEqual(self.backend.calls, [])

    async def test_provider_errors_are_sanitized_and_retryable(self):
        self.backend.failed = True
        response = await self.client.post("/detect/prepare", json={})
        self.assertEqual(response.status, 503)
        self.assertEqual(await response.json(), {"error": "worker_unavailable"})

    async def test_gateway_applies_backpressure(self):
        self.backend.block = asyncio.Event()
        first = asyncio.create_task(self.client.post("/detect/score", json={"texts": ["text"]}))
        while not self.backend.calls:
            await asyncio.sleep(0)
        second = await self.client.post("/detect/score", json={"texts": ["text"]})
        self.assertEqual(second.status, 503)
        self.assertEqual(second.headers["Retry-After"], "5")
        self.backend.block.set()
        self.assertEqual((await first).status, 200)

    async def test_sdk_routing_credentials_are_removed(self):
        class Client:
            def queue_endpoint_request(self, **_):
                async def result():
                    return {"ok": True, "status": 200, "auth_data": "do-not-return", "response": {"content": "A rewrite", "stop_type": "eos", "internal": "do-not-return"}}
                return result()
        backend = VastBackend(Client(), "unit")
        backend.endpoint = object()
        status, result = await backend.request("/completion", {"prompt": "text", "n_predict": 128})
        self.assertEqual(status, 200)
        self.assertEqual(result, {"content": "A rewrite", "stop_type": "eos"})

    async def test_sampling_limits_reject_unbounded_output(self):
        for limit in (0, -1, 32769, True):
            with self.assertRaises(ValueError):
                validate("/completion", {"prompt": "text", "n_predict": limit})
        with self.assertRaises(ValueError):
            validate("/completion", {"prompt": "text", "n_predict": 128, "temperature": float("nan")})


if __name__ == "__main__":
    unittest.main()
