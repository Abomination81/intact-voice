# RunPod / rented-Pod GPU worker image: 12B humanizer (llama.cpp llama-server) + three detectors (PyTorch) on ONE GPU,
# selected at run time by WORKER_MODE=runpod|direct (workers/serverless/entrypoint.sh). Vast.ai has its own image:
# deploy/vast-worker.Dockerfile (deploy/VAST-SETUP.md).
#
# NOT BUILT OR RUN YET: build, CUDA/driver compatibility on an RTX 5090, VRAM fit (see workers/serverless/supervisor.py)
# and both provider integrations are unverified until the approved paid evaluation. Record image digests afterwards.
#
#   docker build -f deploy/gpu-worker.Dockerfile -t intactvoice-gpu-worker .                     # weights on a volume
#   docker build -f deploy/gpu-worker.Dockerfile --build-arg BAKE_MODELS=1 -t intactvoice-gpu-worker:baked .   # ~20 GB more
#
# Model storage options (pins: humanizer jialinyyzz/humanizer@4845f89d...; detectors in workers/detect/server.py):
#   BAKE_MODELS=1         weights inside the image (/models). Fastest cold start; RunPod pulls images while
#                         "Initializing" (unbilled). Large image push/pull.
#   persistent volume     mount at /models (or MODELS_DIR=/runpod-volume/models on a RunPod network volume) and run
#                         deploy/fetch-models.sh once, or set FETCH_MODELS_ON_BOOT=1 (first boot downloads under a lock;
#                         that download time is billed on a running worker).
# The container receives no database, Stripe or OpenAI credentials. Only GATEWAY_TOKEN (direct mode) is a secret.

# llama.cpp CUDA server build. TODO: pin by digest after the first successful hardware test (tag moves).
FROM ghcr.io/ggml-org/llama.cpp:server-cuda AS llama

FROM nvidia/cuda:12.8.1-cudnn-runtime-ubuntu24.04
ARG BAKE_MODELS=0
ENV DEBIAN_FRONTEND=noninteractive PIP_BREAK_SYSTEM_PACKAGES=1 PYTHONUNBUFFERED=1 \
    MODELS_DIR=/models HF_HOME=/models/hf HF_HUB_DISABLE_TELEMETRY=1 \
    LLAMA_SERVER=/opt/llama/llama-server LD_LIBRARY_PATH=/opt/llama \
    HUMANIZE_PARALLEL=4 HUMANIZE_CTX=8192 GATEWAY_PORT=18000 WORKER_MODE=runpod
RUN apt-get update && apt-get install -y --no-install-recommends python3 python3-pip python-is-python3 util-linux libgomp1 libcurl4 ca-certificates \
    && rm -rf /var/lib/apt/lists/*
# llama-server and its shared libraries from the official image (verify the path /app on the pinned digest).
COPY --from=llama /app /opt/llama
# CUDA 12.8 PyTorch wheels (Blackwell / sm_120 support); same torch line as deploy/detect.Dockerfile.
RUN pip install --no-cache-dir torch==2.9.1 --index-url https://download.pytorch.org/whl/cu128
WORKDIR /worker
COPY workers/detect/requirements.txt detect/requirements.txt
COPY workers/serverless/requirements-runpod.txt serverless/
RUN pip install --no-cache-dir -r detect/requirements.txt -r serverless/requirements-runpod.txt
COPY workers/detect/*.py detect/
COPY workers/humanize/prompt_format.json humanize/
COPY workers/pod-gateway/pod_gateway.py pod-gateway/
COPY workers/serverless/*.py workers/serverless/entrypoint.sh serverless/
COPY deploy/fetch-models.sh /deploy/fetch-models.sh
RUN if [ "$BAKE_MODELS" = "1" ]; then DETECT_DIR=/worker/detect bash /deploy/fetch-models.sh; fi
# 18000 = pod gateway (direct mode only; RunPod mode exposes nothing, the handler pulls jobs).
EXPOSE 18000
ENTRYPOINT ["bash", "/worker/serverless/entrypoint.sh"]
