import { notFound } from "next/navigation";
import { brand } from "@/lib/brand";
import { demoEntries, type TemplateId } from "@/lib/email/registry";
import { localizeAssets, renderEmail } from "@/lib/email/render";

/** Dev only: one demo email as a standalone page. `?format=text` for the plain-text part. */
export async function GET(req: Request, ctx: RouteContext<"/dev/emails/raw/[key]">) {
  if (process.env.NODE_ENV === "production") notFound();
  const { key } = await ctx.params;
  const entry = demoEntries().find((e) => e.key === key);
  if (!entry) notFound();
  const r = await renderEmail(entry.id as TemplateId, entry.props as never);
  const format = new URL(req.url).searchParams.get("format");
  if (format === "text") return new Response(r.text, { headers: { "content-type": "text/plain; charset=utf-8", "x-robots-tag": "noindex" } });
  return new Response(localizeAssets(r.html, `https://${brand.domain}`), { headers: { "content-type": "text/html; charset=utf-8", "x-robots-tag": "noindex" } });
}
