/**
 * Signed webhooks as documented: `Webhook-Signature: t=<unix>,v1=<hex HMAC-SHA256 of "{t}.{raw body}">` with the
 * workspace's whsec_ secret, plus `Webhook-Id`. Deliveries are rows, so a restart never loses one. Failed attempts
 * retry with backoff (30s, 1m, 2m, 5m, 10m, 20m: the last attempt starts about 38 minutes after the first) and then
 * stop as failed. Every attempt fits inside the 60 minutes a payload copy may be kept; a 2xx deletes the copy and the
 * job's stored result.
 */
import { createHmac, timingSafeEqual } from "node:crypto";
import { claimDueDeliveries, markDelivery } from "../db.ts";

export const RETRY_SCHEDULE_S = [30, 60, 120, 300, 600, 1200];
/** A payload copy is deleted after this long whether or not it was delivered. */
export const PAYLOAD_TTL_S = 60 * 60;

export function sign(secret: string, raw: string, t = Math.floor(Date.now() / 1000)) {
  return `t=${t},v1=${createHmac("sha256", secret).update(`${t}.${raw}`).digest("hex")}`;
}

/** The receiver side, used by tests and the docs examples. */
export function verify(secret: string, raw: string, header: string, toleranceS = 300, now = Math.floor(Date.now() / 1000)): boolean {
  const parts = Object.fromEntries(header.split(",").map((p) => p.split("=", 2) as [string, string]));
  const t = Number(parts.t);
  if (!t || Math.abs(now - t) > toleranceS || !parts.v1) return false;
  const expected = Buffer.from(createHmac("sha256", secret).update(`${t}.${raw}`).digest("hex"));
  const got = Buffer.from(parts.v1);
  return expected.length === got.length && timingSafeEqual(expected, got);
}

/** Only public http(s) targets in live mode; localhost is allowed when the engine runs locally. */
export function allowedTarget(url: string, allowLocal: boolean): boolean {
  let u: URL;
  try { u = new URL(url); } catch { return false; }
  if (!/^https?:$/.test(u.protocol)) return false;
  if (allowLocal) return true;
  if (u.protocol !== "https:") return false;
  const h = u.hostname;
  return !(h === "localhost" || h.endsWith(".localhost") || /^(127\.|10\.|192\.168\.|169\.254\.|0\.)/.test(h) || /^172\.(1[6-9]|2\d|3[01])\./.test(h) || h === "[::1]" || h.endsWith(".internal"));
}

export async function deliverDue(fetchFn: typeof fetch = fetch, allowLocal = true): Promise<number> {
  const due = await claimDueDeliveries();
  await Promise.all(due.map(async (d) => {
    if (!allowedTarget(d.url, allowLocal)) { await markDelivery(d.id, false, null, "target not allowed", null); return; }
    const raw = JSON.stringify(d.payload);
    let status: number | null = null, err: string | null = null;
    try {
      const res = await fetchFn(d.url, {
        method: "POST", body: raw, redirect: "manual", signal: AbortSignal.timeout(10_000),
        headers: { "content-type": "application/json", "webhook-id": String((d.payload as { id?: string }).id ?? d.id), "webhook-signature": sign(d.secret, raw), "user-agent": "writing-api-webhooks/1" },
      });
      status = res.status;
      await res.body?.cancel().catch(() => {});
    } catch (e) { err = (e as Error).message.slice(0, 200); }
    const ok = status !== null && status >= 200 && status < 300;
    const next = ok ? null : RETRY_SCHEDULE_S[d.attempts] ?? null;
    await markDelivery(d.id, ok, status, ok ? null : err ?? `HTTP ${status}`, next);
  }));
  return due.length;
}
