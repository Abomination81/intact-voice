FROM python:3.12-slim
WORKDIR /gateway
COPY workers/vast/requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY workers/vast/gateway.py workers/vast/payloads.py ./
RUN useradd --system --uid 10001 gateway
USER gateway
EXPOSE 8712
HEALTHCHECK --interval=30s --timeout=5s CMD python -c "import urllib.request;urllib.request.urlopen('http://127.0.0.1:8712/liveness',timeout=4)"
CMD ["python", "gateway.py"]
