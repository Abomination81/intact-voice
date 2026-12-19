#!/usr/bin/env python3
"""Detect worker: a long-running HTTP server for the local AI-text detectors.

Models (pinned revisions, weights only, no downloaded code executed):
  meld      anon-review-meld-2026/meld            token-level, 1% FPR threshold, MIT
  vanguard  ShantanuT01/vanguard-ai-text-detector ModernBERT-large classifier, MIT
  desklib   desklib/ai-text-detector-v1.01        DeBERTa-v3-large classifier, MIT

Memory modes (DETECT_RESIDENT):
  1  keep every model loaded (GPU server)
  0  keep at most ONE model in memory and swap on demand (development: one local model at a time)
POST /unload frees everything, so the engine can start the 12B humanizer afterwards.

Endpoints
  GET  /health
  POST /score   {"texts": [...], "detectors": ["meld","vanguard","desklib"], "sentences": false}
  POST /unload
"""
from __future__ import annotations

import gc
import json
import math
import os
import re
import sys
import threading
import time
import traceback
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

import torch
import torch.nn as nn
from huggingface_hub import snapshot_download
from transformers import AutoConfig, AutoModel, AutoModelForSequenceClassification, AutoTokenizer, PreTrainedModel

sys.path.insert(0, str(Path(__file__).parent))
from meld_model import MeldScorer  # noqa: E402

PORT = int(os.environ.get("DETECT_PORT", "8711"))
HOST = os.environ.get("DETECT_HOST", "127.0.0.1")  # 0.0.0.0 only inside a container network
RESIDENT = os.environ.get("DETECT_RESIDENT", "0") == "1"
DEVICE = os.environ.get("DETECT_DEVICE") or ("cuda" if torch.cuda.is_available() else "mps" if torch.backends.mps.is_available() else "cpu")
# Backbones run in bfloat16 on GPUs (about half the memory, faster); the small scoring heads stay float32. bfloat16 keeps
# float32's range, so no overflow. Set DETECT_DTYPE=float32 to restore full precision everywhere.
DTYPE = {"bfloat16": torch.bfloat16, "float16": torch.float16, "float32": torch.float32}[
    os.environ.get("DETECT_DTYPE") or ("bfloat16" if DEVICE in ("cuda", "mps") else "float32")]
WEIGHT_PATTERNS = ["*.json", "*.safetensors", "*.model", "tokenizer*", "spm.model", "merges.txt", "vocab.*", "LICENSE*", "NOTICE*", "README.md"]
MODELS = {
    "meld": {"repo": "anon-review-meld-2026/meld", "revision": "8990324abd92e1fa17072f6887ea1e5c1cef5abc", "license": "MIT"},
    "vanguard": {"repo": "ShantanuT01/vanguard-ai-text-detector", "revision": "823061be63b90f2b42f64ac1e1f82772e872533b", "license": "MIT"},
    "desklib": {"repo": "desklib/ai-text-detector-v1.01", "revision": "5fdea974cd4287c61674951ec78803aa274e2fb7", "license": "MIT"},
}
ALL = list(MODELS)
MAX_BODY = 4 * 1024 * 1024


def fetch(name: str) -> str:
    m = MODELS[name]
    return snapshot_download(m["repo"], revision=m["revision"], allow_patterns=WEIGHT_PATTERNS)


def empty_cache():
    gc.collect()
    if DEVICE == "mps":
        torch.mps.empty_cache()
    elif DEVICE == "cuda":
        torch.cuda.empty_cache()


# ---------------------------------------------------------------- sentence segmentation with offsets

_SENT_END = re.compile(r"(?<=[.!?])[\"')\]]*\s+(?=[\"'(\[]?[A-Z0-9$])")


def split_sentences(text: str) -> list[tuple[int, int]]:
    """Character spans of sentences. Line breaks also end a sentence (social posts, headings)."""
    spans = []
    for line in re.finditer(r"[^\n]+", text):
        a0 = line.start()
        seg = line.group(0)
        cuts = [0] + [m.end() for m in _SENT_END.finditer(seg)] + [len(seg)]
        for i in range(len(cuts) - 1):
            piece = seg[cuts[i]:cuts[i + 1]]
            lead = len(piece) - len(piece.lstrip())
            body = piece.strip()
            if body and re.search(r"[A-Za-z0-9]", body):
                s = a0 + cuts[i] + lead
                spans.append((s, s + len(body)))
    return spans


# ---------------------------------------------------------------- detectors

class _DesklibNet(PreTrainedModel):
    """desklib's published architecture: mean-pooled DeBERTa + one-logit head (MIT)."""
    config_class = AutoConfig

    def __init__(self, config):
        super().__init__(config)
        self.model = AutoModel.from_config(config)
        self.classifier = nn.Linear(config.hidden_size, 1)
        self.post_init()

    def forward(self, input_ids, attention_mask=None, **_):
        h = self.model(input_ids, attention_mask=attention_mask)[0].float()
        m = attention_mask.unsqueeze(-1).expand(h.size()).float()
        return self.classifier((h * m).sum(1) / m.sum(1).clamp(min=1e-9))


class Classifier:
    """Shared windowing for the two sequence classifiers."""
    max_len = 512

    def _logits(self, enc):
        raise NotImplementedError

    @torch.no_grad()
    def probs(self, texts: list[str]) -> list[float]:
        out = []
        for i in range(0, len(texts), 8):
            enc = self.tok(texts[i:i + 8], truncation=True, max_length=self.max_len, padding=True, return_tensors="pt").to(DEVICE)
            out += torch.sigmoid(self._logits(enc).float()).view(-1).cpu().tolist()
        return out

    def doc(self, text: str) -> dict:
        ids = self.tok(text, add_special_tokens=False)["input_ids"]
        win = self.max_len - 2
        step = max(1, win * 2 // 3)
        chunks = [self.tok.decode(ids[s:s + win]) for s in range(0, max(1, len(ids) - win // 8), step)] or [text]
        ps = self.probs(chunks)
        return {"p_ai": sum(ps) / len(ps), "windows": [round(p, 4) for p in ps]}


class Desklib(Classifier):
    max_len = 768

    def __init__(self):
        d = fetch("desklib")
        self.tok = AutoTokenizer.from_pretrained(d)
        self.model = _DesklibNet.from_pretrained(d).to(DEVICE).eval()
        self.model.model.to(DTYPE)  # backbone only; pooling and the classifier stay float32

    def _logits(self, enc):
        return self.model(**{k: v for k, v in enc.items() if k in ("input_ids", "attention_mask")})


class Vanguard(Classifier):
    max_len = 2048

    def __init__(self):
        d = fetch("vanguard")
        self.tok = AutoTokenizer.from_pretrained(d)
        self.model = AutoModelForSequenceClassification.from_pretrained(d, trust_remote_code=False).to(DEVICE, dtype=DTYPE).eval()

    def _logits(self, enc):
        return self.model(**enc).logits[:, 0]


class Meld:
    def __init__(self):
        self.s = MeldScorer(fetch("meld"), DEVICE)
        self.s.model.backbone.to(DTYPE)  # token scoring heads stay float32 (meld_model casts hidden states to float)

    def doc(self, text: str) -> dict:
        r = self.s.score(text)
        return {"p_ai": r["p_ai"], "score": r["score"], "flagged": r["flagged"], "family": r["family"], "task": r["task"]}

    def spans(self, text: str, spans):
        return self.s.span_scores(text, spans)


FACTORIES = {"meld": Meld, "vanguard": Vanguard, "desklib": Desklib}
loaded: dict[str, object] = {}
lock = threading.Lock()


def get(name: str):
    if name not in loaded:
        if not RESIDENT:
            loaded.clear(); empty_cache()
        t = time.time()
        loaded[name] = FACTORIES[name]()
        print(json.dumps({"loaded": name, "seconds": round(time.time() - t, 1), "device": DEVICE, "dtype": str(DTYPE).replace("torch.", "")}), flush=True)
    return loaded[name]


def score(texts: list[str], detectors: list[str], sentences: bool) -> list[dict]:
    results = [{"doc": {}, "sentences": None} for _ in texts]
    if sentences:
        for r, t in zip(results, texts):
            r["sentences"] = [{"start": a, "end": b, "text": t[a:b], "scores": {}} for a, b in split_sentences(t)]
    # Detector-major order: each model is loaded once per request, which matters in one-model mode.
    for name in detectors:
        model = get(name)
        for r, t in zip(results, texts):
            r["doc"][name] = model.doc(t)
            if not sentences or not r["sentences"]:
                continue
            sents = r["sentences"]
            if name == "meld":
                vals = model.spans(t, [(s["start"], s["end"]) for s in sents])
            else:
                # Classifiers were trained on passages, not single sentences: score a 3-sentence window around each one.
                windows = [t[sents[max(0, i - 1)]["start"]:sents[min(len(sents) - 1, i + 1)]["end"]] for i in range(len(sents))]
                vals = model.probs(windows)
            for s, v in zip(sents, vals):
                if v is not None:
                    s["scores"][name] = round(float(v), 4)
    return results


class Handler(BaseHTTPRequestHandler):
    def _send(self, code: int, body: dict):
        data = json.dumps(body).encode()
        self.send_response(code)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def log_message(self, fmt, *args):  # keep stdout for structured lines only
        pass

    def do_GET(self):
        if self.path == "/health":
            return self._send(200, {"ok": True, "device": DEVICE, "dtype": str(DTYPE).replace("torch.", ""), "resident": RESIDENT, "loaded": list(loaded), "models": MODELS})
        self._send(404, {"error": "not found"})

    def do_POST(self):
        try:
            n = int(self.headers.get("Content-Length") or 0)
            if n > MAX_BODY:
                return self._send(413, {"error": "body too large"})
            req = json.loads(self.rfile.read(n) or b"{}")
            if self.path == "/unload":
                with lock:
                    loaded.clear(); empty_cache()
                return self._send(200, {"ok": True})
            if self.path != "/score":
                return self._send(404, {"error": "not found"})
            texts = req.get("texts")
            dets = req.get("detectors") or ALL
            if not isinstance(texts, list) or not texts or not all(isinstance(t, str) and t.strip() for t in texts):
                return self._send(400, {"error": "texts must be a non-empty list of non-empty strings"})
            if any(d not in FACTORIES for d in dets):
                return self._send(400, {"error": f"unknown detector; use {ALL}"})
            t0 = time.time()
            with lock:
                results = score(texts, dets, bool(req.get("sentences")))
            self._send(200, {"results": results, "ms": int((time.time() - t0) * 1000), "revisions": {d: MODELS[d]["revision"] for d in dets}})
        except Exception as e:  # never let one bad request kill the worker
            traceback.print_exc()
            self._send(500, {"error": f"{type(e).__name__}: {e}"})


def main():
    if "--fetch-only" in sys.argv:  # warm the pinned weights into HF_HOME (deploy step), then exit
        for name in ALL:
            print(json.dumps({"fetched": name, "path": fetch(name)}), flush=True)
        return
    srv = ThreadingHTTPServer((HOST, PORT), Handler)
    print(json.dumps({"listening": PORT, "device": DEVICE, "dtype": str(DTYPE).replace("torch.", ""), "resident": RESIDENT}), flush=True)
    if RESIDENT:
        for name in ALL:
            get(name)
    srv.serve_forever()


if __name__ == "__main__":
    main()
