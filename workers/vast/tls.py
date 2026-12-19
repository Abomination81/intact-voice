"""Obtain a Vast-signed certificate without exporting private keys or disabling TLS.

Protocol follows vast-ai/base-image's 55-tls-cert-gen.sh. A valid root-signed
certificate is required; no self-signed or plaintext fallback.
"""
import os
from pathlib import Path
import subprocess
import time
import urllib.request

root = Path("/etc/intactvoice-vast-root.crt")
instance = os.environ.get("CONTAINER_ID") or os.environ.get("VAST_CONTAINERLABEL", "").removeprefix("C.")
if not instance.isdigit() or not os.environ.get("MASTER_TOKEN"):
    raise RuntimeError("Vast instance identity and worker token are required")
config = Path("/etc/intactvoice-openssl.cnf")
config.write_text("[req]\ndistinguished_name=dn\nreq_extensions=ext\n[dn]\n[ext]\nbasicConstraints=CA:FALSE\nkeyUsage=digitalSignature,keyEncipherment\nsubjectAltName=IP:0.0.0.0\n")
if not Path("/etc/instance.key").exists():
    subprocess.run(["openssl", "req", "-newkey", "rsa:2048", "-nodes", "-sha256", "-subj", "/CN=jupyter.vast.ai/", "-keyout", "/etc/instance.key", "-out", "/etc/instance.csr", "-config", str(config)], check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    Path("/etc/instance.key").chmod(0o600)
else:
    subprocess.run(["openssl", "req", "-new", "-key", "/etc/instance.key", "-out", "/etc/instance.csr", "-subj", "/CN=jupyter.vast.ai/", "-config", str(config)], check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
for attempt in range(3):
    try:
        with urllib.request.urlopen("https://console.vast.ai/static/jvastai_root.cer", timeout=30) as response:
            root.write_bytes(response.read(64 * 1024))
        request = urllib.request.Request("https://console.vast.ai/api/v0/sign_cert/?instance_id=" + instance, data=Path("/etc/instance.csr").read_bytes(), headers={"Content-Type": "application/octet-stream"})
        with urllib.request.urlopen(request, timeout=30) as response:
            Path("/etc/instance.crt").write_bytes(response.read(64 * 1024))
        subprocess.run(["openssl", "verify", "-CAfile", str(root), "/etc/instance.crt"], check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        cert_key = subprocess.check_output(["openssl", "x509", "-in", "/etc/instance.crt", "-pubkey", "-noout"])
        private_key = subprocess.check_output(["openssl", "pkey", "-in", "/etc/instance.key", "-pubout"], stderr=subprocess.DEVNULL)
        if cert_key != private_key:
            raise ValueError("Certificate does not match")
        break
    except Exception:
        if attempt == 2:
            raise RuntimeError("Vast TLS certificate setup failed") from None
        time.sleep(2 ** attempt)
