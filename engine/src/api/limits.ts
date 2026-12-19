/**
 * Per-key limits from the plan table: requests per minute, words per minute and concurrent requests. Fixed one-minute
 * windows in memory; each engine process enforces its own share (fine for one API process; move to Postgres or Redis
 * before running several API processes behind a balancer).
 */
type Window = { start: number; requests: number; words: number; inFlight: number };
const windows = new Map<string, Window>();

function win(key: string, now: number): Window {
  let w = windows.get(key);
  const start = Math.floor(now / 60_000) * 60_000;
  if (!w) { w = { start, requests: 0, words: 0, inFlight: 0 }; windows.set(key, w); }
  if (w.start !== start) { w.start = start; w.requests = 0; w.words = 0; }
  return w;
}

export type LimitResult = { ok: true; headers: Record<string, string>; release: () => void } | { ok: false; headers: Record<string, string>; reason: string };

export function take(key: string, limits: { rpm: number; concurrent: number; words_per_min: number }, words: number, now = Date.now()): LimitResult {
  const w = win(key, now);
  const reset = Math.ceil((w.start + 60_000) / 1000);
  const headers = (extra: Record<string, string> = {}) => ({
    "x-ratelimit-limit": String(limits.rpm), "x-ratelimit-remaining": String(Math.max(0, limits.rpm - w.requests)),
    "x-ratelimit-reset": String(reset), "x-wordlimit-remaining": String(Math.max(0, limits.words_per_min - w.words)), ...extra,
  });
  const retry = String(Math.max(1, reset - Math.floor(now / 1000)));
  if (w.requests >= limits.rpm) return { ok: false, headers: headers({ "retry-after": retry }), reason: `More than ${limits.rpm} requests in a minute.` };
  if (words && w.words + words > limits.words_per_min) return { ok: false, headers: headers({ "retry-after": retry }), reason: `More than ${limits.words_per_min} words in a minute.` };
  if (w.inFlight >= limits.concurrent) return { ok: false, headers: headers({ "retry-after": "1" }), reason: `More than ${limits.concurrent} requests at once.` };
  w.requests++; w.words += words; w.inFlight++;
  let released = false;
  return { ok: true, headers: headers(), release: () => { if (!released) { released = true; w.inFlight = Math.max(0, w.inFlight - 1); } } };
}

export function resetLimits() { windows.clear(); }
