# Optional Vast workers

The engine can send model requests to [a private gateway](../workers/vast/gateway.py). The gateway uses the Vast SDK to reach an endpoint you operate. Use the private direct mode in [the worker guide](README.md) if you already have GPUs.

The example [worker image](vast-worker.Dockerfile) targets CUDA architecture 120. Build for your own hardware. The recovery logic in the gateway also targets a specific GPU class. Review it before adapting the deployment. The gateway expects the endpoint name in `VAST_ENDPOINT_NAME` and the provider credential in `VAST_API_KEY`. Supply them at runtime to the gateway only.

Keep port 8712 private. For a gateway named `vast-gateway` use `GPU_PROVIDER=vast`, `DETECT_URL=http://vast-gateway:8712/detect` and `HUMANIZE_URL=http://vast-gateway:8712/humanize` on the engine. Set GPU mode and disable local spawning. Model calls and preparation requests can start billable workers. Configure spending and worker limits with your provider first.
