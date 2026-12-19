/**
 * Vercel Cron (web/vercel.json, hourly): sends the free-try follow-up emails that are due (T2–T6, a late T3, and
 * retries of anything that failed, the welcome included). Authorized by `Authorization: Bearer ${CRON_SECRET}`, which
 * Vercel Cron sends automatically when CRON_SECRET is set on the project.
 * The engine claims due rows with a lease (FOR UPDATE SKIP LOCKED), so overlapping runs never take the same email;
 * each send carries an idempotency key, so a crash between sending and reporting can't deliver twice within a day.
 */
import { brand } from "@/lib/brand";
import { cronAuthorized, cronSecret, deliver, engine, type LifecycleEmail } from "@/lib/lifecycle";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** Stop claiming new batches after this long, leaving time to send and report the last one. */
const BUDGET_MS = 35_000;
const BATCH = 20;

export async function GET(request: Request) {
  const headers = { "Cache-Control": "no-store", "X-Robots-Tag": "noindex" };
  if (!cronSecret()) return Response.json({ error: "CRON_SECRET is not set." }, { status: 503, headers });
  if (!cronAuthorized(request.headers.get("authorization"))) return Response.json({ error: "Unauthorized." }, { status: 401, headers });
  // T2–T6 are marketing email: CAN-SPAM requires a valid postal address in each one. Until brand.legal.mailingAddress
  // is set, claim nothing (due rows wait; after an outage only the latest due step is sent, so nothing bursts later).
  if (!brand.legal.mailingAddress.trim()) return Response.json({ paused: "No postal mailing address set (lib/brand.ts brand.legal.mailingAddress).", sent: 0 }, { headers });
  const started = Date.now();
  let sent = 0, failed = 0, batches = 0;
  try {
    while (Date.now() - started < BUDGET_MS) {
      const { data } = await engine<{ data: LifecycleEmail[] }>("claim", { limit: BATCH });
      if (!data.length) break;
      const r = await deliver(data);
      sent += r.sent; failed += r.failed; batches++;
      if (data.length < BATCH) break;
    }
  } catch (e) {
    console.error(`[lifecycle cron] ${(e as Error).message}`);
    return Response.json({ error: "The engine could not be reached.", sent, failed, batches }, { status: 502, headers });
  }
  return Response.json({ sent, failed, batches }, { headers });
}
