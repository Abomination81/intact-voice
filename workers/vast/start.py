"""Start all GPU services; terminate siblings if any child exits. No customer logs."""
import os
from pathlib import Path
import signal
import subprocess
import sys
import time
from huggingface_hub import hf_hub_download

ROOT = Path("/opt/intactvoice")
# Humanizer parallel slots and context per slot (llama-server splits -c evenly across -np slots).
# Pieces are <=150 words, so a slot needs ~1-2k tokens; 4096 per slot leaves headroom. Measured on a 5090 2026-10-06.
SLOTS = max(1, min(8, int(os.environ.get("HUMANIZE_SLOTS", "1"))))
CTX_PER_SLOT = max(2048, min(16384, int(os.environ.get("HUMANIZE_CTX_PER_SLOT", "8192"))))
children = []


def shutdown(*_, code=0):
    for p in children:
        if p.poll() is None:
            p.terminate()
    deadline = time.monotonic() + 15
    for p in children:
        try:
            p.wait(timeout=max(0.1, deadline - time.monotonic()))
        except subprocess.TimeoutExpired:
            p.kill()
    raise SystemExit(code)


if __name__ == "__main__":
    signal.signal(signal.SIGTERM, shutdown)
    signal.signal(signal.SIGINT, shutdown)
    if any(os.environ.get(k) for k in ("VAST_API_KEY", "DATABASE_URL", "SUPABASE_DB_PASSWORD", "OPENAI_API_KEY", "STRIPE_SECRET_KEY")):
        raise RuntimeError("CPU application credentials must not be placed on a GPU worker")
    # TLS is signed by the Vast console; a signing failure stops startup.
    subprocess.run([sys.executable, str(ROOT / "tls.py")], check=True)
    revision = "4845f89d6750e5baac7baa644a7ffedc3a86b969"
    model = hf_hub_download("jialinyyzz/humanizer", "humanizer-12b-Q8_0.gguf", revision=revision, local_dir="/models/gguf")
    for filename in ("LICENSE", "NOTICE", "README.md"):
        hf_hub_download("jialinyyzz/humanizer", filename, revision=revision, local_dir="/models/licenses/humanizer")
    # Download detectors before loading either model server. Fetch-only uses no ML inference.
    subprocess.run([sys.executable, str(ROOT / "detect/server.py"), "--fetch-only"], check=True, stdout=subprocess.DEVNULL)
    commands = [
        [sys.executable, str(ROOT / "detect/server.py")],
        ["/usr/local/bin/llama-server", "-m", model, "-c", str(SLOTS * CTX_PER_SLOT), "-np", str(SLOTS), "-ngl", "99", "--host", "127.0.0.1", "--port", "8080", "--no-webui", "--log-disable"],
        [sys.executable, str(ROOT / "model_proxy.py")],
        [sys.executable, str(ROOT / "worker.py")],
    ]
    Path("/var/log/intactvoice").mkdir(parents=True, exist_ok=True)
    Path("/var/log/intactvoice/model.log").write_text("")
    for command in commands:
        children.append(subprocess.Popen(command, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL))
    print('{"event":"gpu_services_started"}', flush=True)
    while True:
        if any(p.poll() is not None for p in children):
            Path("/var/log/intactvoice/model.log").write_text("INTACTVOICE_MODEL_FAILED\n")
            print('{"event":"gpu_service_failed"}', flush=True)
            shutdown(code=1)
        time.sleep(1)
