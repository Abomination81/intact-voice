import { notFound } from "next/navigation";
import { renderEmail } from "@/lib/email/render";
import { supabaseTemplates } from "@/lib/email/supabase";

/**
 * Dev only: an auth email rendered with Supabase's Go-template variables ({{ .ConfirmationURL }}, {{ .Email }} …)
 * in place of the real values, ready to paste into Supabase → Authentication → Emails. See EMAILS.md §5.
 * Plain text by default so the source can be copied as-is; `?view=1` renders it.
 */
export async function GET(req: Request, ctx: RouteContext<"/dev/emails/supabase/[id]">) {
  if (process.env.NODE_ENV === "production") notFound();
  const { id } = await ctx.params;
  const t = supabaseTemplates.find((x) => x.id === id);
  if (!t) notFound();
  const r = await renderEmail(t.id, t.props as never);
  const view = new URL(req.url).searchParams.get("view") === "1";
  return new Response(r.html, {
    headers: {
      "content-type": view ? "text/html; charset=utf-8" : "text/plain; charset=utf-8",
      "x-robots-tag": "noindex",
      // Header values must be ASCII; the subjects are.
      "x-email-subject": r.subject,
    },
  });
}
