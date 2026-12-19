#!/usr/bin/env bash
# One-time (and after a revision bump): download every pinned model into the shared models volume.
#   docker compose -f deploy/docker-compose.workers.yml --env-file deploy/.env run --rm --no-deps detect bash /deploy/fetch-models.sh
# Also used by the serverless GPU image (deploy/gpu-worker.Dockerfile): at build with BAKE_MODELS=1, or on first boot
# with FETCH_MODELS_ON_BOOT=1 (workers/serverless/supervisor.py). MODELS_DIR (default /models) and DETECT_DIR (the
# directory holding server.py; default: the current directory) make it usable in both layouts.
set -euo pipefail
MODELS_DIR="${MODELS_DIR:-/models}"
export HF_HOME="${HF_HOME:-$MODELS_DIR/hf}"
cd "${DETECT_DIR:-$PWD}"
python server.py --fetch-only
MODELS_DIR="$MODELS_DIR" python - <<'PY'
import os
from huggingface_hub import hf_hub_download
models = os.environ["MODELS_DIR"]
# local_dir puts the file at $MODELS_DIR/gguf/<name> directly (no second copy of 12.7 GB).
p = hf_hub_download("jialinyyzz/humanizer", "humanizer-12b-Q8_0.gguf", revision="4845f89d6750e5baac7baa644a7ffedc3a86b969", local_dir=f"{models}/gguf")
for filename in ("LICENSE", "NOTICE", "README.md"):
    hf_hub_download("jialinyyzz/humanizer", filename, revision="4845f89d6750e5baac7baa644a7ffedc3a86b969", local_dir=f"{models}/licenses/humanizer")
print({"gguf": p})
PY
