# MELD + Vanguard + desklib, resident on the GPU (~8 GB). Weights are pinned by revision and cached in the models volume.
FROM pytorch/pytorch:2.9.1-cuda12.8-cudnn9-runtime
WORKDIR /worker
COPY workers/detect/requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY workers/detect/*.py ./
ENV HF_HOME=/models/hf DETECT_HOST=0.0.0.0 DETECT_PORT=8711 DETECT_RESIDENT=1 DETECT_DEVICE=cuda HF_HUB_DISABLE_TELEMETRY=1
EXPOSE 8711
HEALTHCHECK --interval=30s --timeout=5s --start-period=180s CMD python -c "import urllib.request;urllib.request.urlopen('http://127.0.0.1:8711/health',timeout=4)"
CMD ["python", "server.py"]
