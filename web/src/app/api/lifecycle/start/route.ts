/**
 * Called by /auth/callback (and the consent step) after every sign-in, without waiting for an answer. Answers 202 at
 * once; afterwards it tells the engine who signed in (the Supabase access token, which the engine verifies), the
 * country from the hosting edge and the marketing-email choice, and sends the welcome email (T1) if this is a new
 * account's first sign-in. The country decides the consent rule (lib/regions.ts): EU/EEA/UK/CH sign-ups are opted in
 * only by ticking the box; elsewhere follow-up emails are on by default with a notice and an unsubscribe link.
 */
import { after } from "next/server";
import { deliver, engine, cronSecret, type LifecycleEmail } from "@/lib/lifecycle";
import { edgeCountry, marketingConsentRequired } from "@/lib/regions";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

export async function POST(request: Request) {
  const headers = { "Cache-Control": "no-store" };
  const token = /^Bearer\s+(.+)$/i.exec(request.headers.get("authorization") ?? "")?.[1]?.trim();
  if (!token || token.length > 8192) return Response.json({ error: "Sign in first." }, { status: 401, headers });
  let body: { marketing?: unknown; source?: unknown } = {};
  try { body = (await request.json()) as typeof body; } catch { /* no body: no choice was shown */ }
  const marketing = typeof body.marketing === "boolean" ? body.marketing : null;
  const source = marketing === true ? (body.source === "consent_step" ? "consent_step" : "signup_checkbox") : null;
  const country = edgeCountry(request.headers);
  if (!cronSecret()) return Response.json({ queued: false }, { status: 202, headers });

  after(async () => {
    try {
      const r = await engine<{ email: LifecycleEmail | null }>("start", { access_token: token, country, consent_required: marketingConsentRequired(country), marketing, source });
      if (r.email) await deliver([r.email]);
    } catch (e) {
      // The hourly cron retries an unsent welcome; nothing else depends on this.
      console.error(`[lifecycle start] ${(e as Error).message}`);
    }
  });
  return Response.json({ queued: true }, { status: 202, headers });
}
