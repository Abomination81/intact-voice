"""Bounded, allowlisted payloads shared by the private CPU gateway and GPU proxy."""
import math

MAX_BODY = 1024 * 1024
BENCHMARK_TEXT = (
    "Our team reviewed the draft on Monday. We kept the facts, shortened the introduction, "
    "and made the examples easier to follow. The next version is ready for review."
)


def validate(route, value):
    if not isinstance(value, dict):
        raise ValueError("Expected a JSON object")
    if route in ("/health", "/benchmark"):
        if value:
            raise ValueError("Expected an empty object")
        return {}
    if route == "/score":
        if set(value) - {"texts", "detectors", "sentences"}:
            raise ValueError("Unknown field")
        texts = value.get("texts")
        if not isinstance(texts, list) or not 1 <= len(texts) <= 64:
            raise ValueError("Expected 1 to 64 texts")
        if any(not isinstance(t, str) or not t.strip() or len(t) > 300_000 for t in texts):
            raise ValueError("Invalid text")
        detectors = value.get("detectors", ["meld", "vanguard", "desklib"])
        if not isinstance(detectors, list) or not detectors or len(detectors) > 3 or any(d not in ("meld", "vanguard", "desklib") for d in detectors):
            raise ValueError("Invalid detectors")
        if type(value.get("sentences", False)) is not bool:
            raise ValueError("Invalid sentences flag")
        return {"texts": texts, "detectors": detectors, "sentences": value.get("sentences", False)}
    if route != "/completion":
        raise ValueError("Unknown route")
    allowed = {"prompt", "n_predict", "temperature", "top_p", "top_k", "min_p", "repeat_penalty", "cache_prompt"}
    if set(value) - allowed:
        raise ValueError("Unknown field")
    prompt = value.get("prompt")
    if not isinstance(prompt, str) or not prompt.strip() or len(prompt) > 300_000:
        raise ValueError("Invalid prompt")
    tokens = value.get("n_predict")
    if type(tokens) is not int or not 1 <= tokens <= 32_768:
        raise ValueError("Invalid output limit")
    for name, low, high in [("temperature", 0, 2), ("top_p", 0, 1), ("min_p", 0, 1), ("repeat_penalty", 0, 2)]:
        if name in value and (type(value[name]) not in (int, float) or not math.isfinite(value[name]) or not low <= value[name] <= high):
            raise ValueError("Invalid sampling value")
    if "top_k" in value and (type(value["top_k"]) is not int or not 0 <= value["top_k"] <= 100):
        raise ValueError("Invalid sampling value")
    if "cache_prompt" in value and type(value["cache_prompt"]) is not bool:
        raise ValueError("Invalid cache flag")
    return value


def workload(route, payload):
    # A starting estimate in character/token units, to be calibrated on the paid GPU test.
    if route == "/completion":
        return max(1, len(payload["prompt"]) / 4 + payload["n_predict"])
    if route == "/score":
        return max(1, sum(len(t) for t in payload["texts"]) / 4 * len(payload["detectors"]) * (2 if payload["sentences"] else 1))
    return 1 if route == "/health" else len(BENCHMARK_TEXT) + 128
