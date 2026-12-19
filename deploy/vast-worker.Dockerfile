# One 32 GB 5090: detectors + pinned Q8 humanizer, one inference slot initially.
# Build natively on amd64. Model weights download into persistent /models at boot.
FROM nvidia/cuda:12.8.1-devel-ubuntu22.04 AS llama
RUN apt-get update && apt-get install -y --no-install-recommends git cmake build-essential ca-certificates libcurl4-openssl-dev && rm -rf /var/lib/apt/lists/*
ARG LLAMA_REVISION=5e03bdd8700948b9c41c54dd1b00f28a2aebc03f
RUN git init /src && cd /src && git remote add origin https://github.com/ggml-org/llama.cpp && git fetch --depth 1 origin "$LLAMA_REVISION" && git checkout FETCH_HEAD && cmake -B build -DGGML_CUDA=ON -DGGML_NATIVE=OFF -DCMAKE_CUDA_ARCHITECTURES=120 -DGGML_CUDA_NCCL=OFF -DBUILD_SHARED_LIBS=OFF -DLLAMA_CURL=ON -DLLAMA_BUILD_TESTS=OFF && cmake --build build --config Release --target llama-server -j2
FROM pytorch/pytorch:2.9.1-cuda12.8-cudnn9-runtime
# llama-server is a separate native process, so it needs the pinned PyTorch image's CUDA library paths.
ENV LD_LIBRARY_PATH=/opt/conda/lib:/opt/conda/lib/python3.11/site-packages/nvidia/cuda_runtime/lib:/opt/conda/lib/python3.11/site-packages/nvidia/cublas/lib:/opt/conda/lib/python3.11/site-packages/torch/lib:/usr/local/cuda/lib64:${LD_LIBRARY_PATH}
RUN apt-get update && apt-get install -y --no-install-recommends libgomp1 libcurl4 openssl ca-certificates && rm -rf /var/lib/apt/lists/*
COPY --from=llama /src/build/bin/llama-server /usr/local/bin/llama-server
COPY --from=llama /src/LICENSE /usr/local/share/licenses/llama.cpp/LICENSE
WORKDIR /opt/intactvoice
COPY workers/detect/requirements.txt /tmp/detect-requirements.txt
COPY workers/vast/requirements.txt /tmp/vast-requirements.txt
RUN pip install --no-cache-dir -r /tmp/detect-requirements.txt -r /tmp/vast-requirements.txt
COPY workers/detect/*.py detect/
COPY workers/vast/*.py ./
COPY workers/humanize/prompt_format.json ./
ENV HF_HOME=/models/hf HF_HUB_DISABLE_TELEMETRY=1 DETECT_HOST=127.0.0.1 DETECT_PORT=8711 DETECT_RESIDENT=1 DETECT_DEVICE=cuda USE_SSL=true UNSECURED=false WORKER_PORT=3000 WORKER_HTTP_PORT=3001 VAST_LOG_LEVEL=critical
EXPOSE 3000
CMD ["python", "/opt/intactvoice/start.py"]
