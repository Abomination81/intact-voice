import { guideBodies } from "@/content/guides";
import { guides, withBrand, type GuideMeta } from "@/lib/guides";

export const getGuideBody = (slug: string) => guideBodies.find((b) => withBrand(b.slug) === slug);

/** Related guides for a body, resolved to registry entries (falls back to the next guides in the list). */
export function relatedGuides(slug: string, related: string[]): GuideMeta[] {
  const picked = related.map((r) => guides.find((g) => g.slug === withBrand(r))).filter((g): g is GuideMeta => !!g && g.slug !== slug);
  const rest = guides.filter((g) => g.slug !== slug && !picked.includes(g));
  return [...picked, ...rest].slice(0, 3);
}
