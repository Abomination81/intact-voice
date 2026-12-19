#!/usr/bin/env python3
"""stdin JSON {"text", "platform", "source"?} -> stdout JSON from the vendored slopless check.py (generic profile)."""
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
import check  # noqa: E402

req = json.load(sys.stdin)
platform = req.get("platform") or "blog"
if platform not in ("x", "thread", "linkedin", "blog"):
    platform = "blog"
print(json.dumps(check.check(req["text"], platform, req.get("source"))))
