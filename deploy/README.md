# Model workers

The engine supports local processes or a pool of HTTP workers. Local previews require neither.

## Local processes

Create a Python environment, install PyTorch for your hardware, then install the remaining packages from the repository root.

```sh
python3 -m venv .venv
. .venv/bin/activate
python -m pip install torch
python -m pip install -r workers/detect/requirements.txt
```

For a CUDA build, follow the [PyTorch installer](https://pytorch.org/get-started/locally/) for the appropriate wheel. For rewriting, also install a compatible [llama-server](https://github.com/ggml-org/llama.cpp/tree/master/tools/server) on PATH. The first model request downloads pinned snapshots from Hugging Face. Allow space for the 12B Q8 model, three detectors and caches. See [model licenses](MODEL-LICENSES.md).

In local mode the engine switches between the detector and generator to limit memory use. Keep the Python environment active when running the CLI. Set `PYTHON` to an absolute interpreter path if needed. To use an existing copy of the pinned GGUF, set `HUMANIZE_GGUF` to its absolute path.

## Private GPU hosts

For workers you already run, set the following in the engine’s local environment. Replace the example endpoints with your private addresses.

```dotenv
ENGINE_MODE=gpu
GPU_PROVIDER=private
DETECT_SPAWN=0
HUMANIZE_SPAWN=0
DETECT_URL=http://127.0.0.1:8711
HUMANIZE_URL=http://127.0.0.1:8080
```

The [Compose example](docker-compose.workers.yml) targets a private Linux GPU host with an NVIDIA container runtime and a Tailscale address. It exposes all visible GPUs to each service by default. Review the context size, slot count and device assignments before starting it. Keep the worker ports private.

### Two independent GPUs

Run a separate generator on each device and give each instance its own port. You can also duplicate the detector or share one detector across both generators. The example below uses two generators and one detector, all on the engine host.

Save the example as `deploy/config/workers.json` and set `WORKER_ENDPOINTS_FILE` to the absolute path. Set `HUMANIZE_PARALLEL=2` to allow two generation calls per job. Start conservatively and measure peak memory on each card.

```json
[
  {"name":"first","provider":"direct","kinds":["humanize"],"urls":{"humanize":"http://127.0.0.1:8080"},"maxInFlight":1},
  {"name":"second","provider":"direct","kinds":["humanize"],"urls":{"humanize":"http://127.0.0.1:8081"},"maxInFlight":1},
  {"name":"scores","provider":"direct","kinds":["detect"],"urls":{"detect":"http://127.0.0.1:8711"},"maxInFlight":1}
]
```

The [pool](../engine/src/workers/pool.ts) sends each generation request to one available worker. This arrangement keeps a model copy on each GPU. It does not pool GPU memory. The settings are a starting point, with no dual-3090 benchmark.

## Hosting

Use [the production validator](../engine/src/config.ts) as the configuration reference. For Postgres supply `DATABASE_URL`, or set `DATABASE_HOST`, `DATABASE_USER` and `SUPABASE_DB_PASSWORD` together. Production connections verify TLS. Set `DATABASE_CA_PATH` to a mounted CA certificate if the default trust store does not include your provider.

The deployment files are templates. They contain no provider accounts, deployment jobs or model weights. [Vast](VAST-SETUP.md) and RunPod are optional. No paid infrastructure is provisioned automatically by the local preview.
