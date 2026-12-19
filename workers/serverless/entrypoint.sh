#!/usr/bin/env bash
# Colocated IntactVoice GPU worker (humanize + detect on one GPU) for RunPod and rented Pods. WORKER_MODE:
#   runpod  RunPod Serverless queue worker (runpod_handler.py)
#   direct  rented Pod/instance: backends + bearer-authenticated pod gateway on 0.0.0.0:GATEWAY_PORT (put TLS in front)
# Vast.ai uses its own worker image and CPU-side gateway: deploy/vast-worker.Dockerfile, workers/vast/, deploy/VAST-SETUP.md.
# Models: MODELS_DIR (default /models). A RunPod network volume mounts at /runpod-volume; use MODELS_DIR=/runpod-volume/models.
# This container never receives database, Stripe or OpenAI credentials.
set -euo pipefail
cd /worker/serverless
case "${WORKER_MODE:-runpod}" in
  runpod) exec python3 runpod_handler.py ;;
  direct) exec python3 supervisor.py direct ;;
  *) echo "unknown WORKER_MODE ${WORKER_MODE}" >&2; exit 2 ;;
esac
