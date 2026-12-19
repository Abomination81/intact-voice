"""Authenticated TLS ingress using Vast's official Worker SDK."""
import logging
import os
from vastai import Worker, WorkerConfig, HandlerConfig, BenchmarkConfig, LogActionConfig
from payloads import validate, workload

logging.disable(logging.CRITICAL)  # SDK exceptions may contain payloads/auth data.
if os.environ.get("USE_SSL") != "true" or os.environ.get("UNSECURED", "false").lower() != "false" or not os.environ.get("MASTER_TOKEN"):
    raise RuntimeError("Vast TLS and worker authentication are required")

PARALLEL = int(os.environ.get("HUMANIZE_SLOTS", "1")) > 1  # the model proxy enforces per-lane limits
handlers = [
    HandlerConfig(route=route, allow_parallel_requests=PARALLEL, max_queue_time=30,
                  request_parser=lambda value, r=route: validate(r, value),
                  workload_calculator=lambda value, r=route: workload(r, value))
    for route in ("/score", "/completion", "/health")
]
handlers.append(HandlerConfig(
    route="/benchmark", allow_parallel_requests=False, max_queue_time=30,
    request_parser=lambda value: validate("/benchmark", value),
    workload_calculator=lambda value: workload("/benchmark", value),
    benchmark_config=BenchmarkConfig(dataset=[{}], runs=2, concurrency=1),
))
Worker(WorkerConfig(
    model_server_url="http://127.0.0.1", model_server_port=8081,
    model_log_file="/var/log/intactvoice/model.log", handlers=handlers,
    model_healthcheck_url="http://127.0.0.1:8081/health",
    log_action_config=LogActionConfig(on_load=["INTACTVOICE_MODELS_READY"], on_error=["INTACTVOICE_MODEL_FAILED"]),
)).run()
