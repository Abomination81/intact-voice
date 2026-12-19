import { ogImage } from "@/components/seo/og";

/**
 * Share image for pages without their own opengraph-image file (pageMeta points here).
 * Text only, length-capped; no personal data ever goes in these query strings.
 */
export async function GET(req: Request) {
  const q = new URL(req.url).searchParams;
  const cap = (v: string | null, n: number) => (v ?? "").slice(0, n) || undefined;
  return ogImage({ title: cap(q.get("title"), 110) ?? "IntactVoice", eyebrow: cap(q.get("eyebrow"), 40), subtitle: cap(q.get("subtitle"), 180) });
}
