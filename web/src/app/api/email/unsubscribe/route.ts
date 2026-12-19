/**
 * One-click unsubscribe for the free-try follow-up emails.
 *   POST ?token=…  RFC 8058: mail apps post `List-Unsubscribe=One-Click` here (the List-Unsubscribe header) and the
 *                  unsubscribe page posts here too. Unsubscribes at once; no sign-in, no further step.
 *   GET  ?token=…  A link opened in a browser (or a mail scanner following it) only shows the page with one button, so a
 *                  scanner can't unsubscribe anyone by accident.
 * The token is `<user id>.<signature>`, signed and verified by the engine; it holds no email address.
 */
import { cronSecret, engine } from "@/lib/lifecycle";

export const dynamic = "force-dynamic";

const tokenOf = (request: Request) => new URL(request.url).searchParams.get("token")?.slice(0, 200) ?? "";
const headers = { "Cache-Control": "no-store", "X-Robots-Tag": "noindex" };

export async function POST(request: Request) {
  const token = tokenOf(request);
  if (!token) return Response.json({ ok: false, error: "This unsubscribe link is incomplete." }, { status: 400, headers });
  if (!cronSecret()) return Response.json({ ok: false, error: "Unsubscribing isn't available right now. Reply to any of our emails and we'll do it by hand." }, { status: 503, headers });
  try {
    const r = await engine<{ ok: boolean }>("unsubscribe", { token });
    return r.ok
      ? Response.json({ ok: true }, { headers })
      : Response.json({ ok: false, error: "This unsubscribe link isn't valid. Reply to any of our emails and we'll do it by hand." }, { status: 400, headers });
  } catch (e) {
    console.error(`[unsubscribe] ${(e as Error).message}`);
    return Response.json({ ok: false, error: "Something went wrong. Try again in a minute, or reply to any of our emails." }, { status: 502, headers });
  }
}

export function GET(request: Request) {
  const page = new URL("/unsubscribe", request.url);
  const token = tokenOf(request);
  if (token) page.searchParams.set("token", token);
  return Response.redirect(page, 303);
}
