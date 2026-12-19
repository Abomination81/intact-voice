import type { MetadataRoute } from "next";
import { absoluteUrl } from "@/lib/seo";
import { guides } from "@/lib/guides";
import { docPages, apiHref } from "@/lib/docs/nav";
import { endpoints } from "@/lib/api";

type Entry = MetadataRoute.Sitemap[number];
const page = (path: string, priority: number, changeFrequency: Entry["changeFrequency"] = "monthly", lastModified?: string): Entry => ({
  url: absoluteUrl(path),
  changeFrequency,
  priority,
  ...(lastModified ? { lastModified } : {}),
});

/**
 * Every public route. Docs come from the docs registry and guides from src/lib/guides.ts, so new pages appear automatically.
 * The software (src/lib/seo.ts `softwarePaths`: /dashboard, auth resets, /dev) is never listed.
 */
export default function sitemap(): MetadataRoute.Sitemap {
  const marketing = [
    page("/", 1, "weekly"),
    page("/pricing", 0.9, "weekly"),
    page("/product", 0.9),
    page("/developers", 0.9),
    page("/guides", 0.7, "weekly", guides.map((g) => g.updated || g.published).sort().at(-1)),
    page("/guides/research", 0.7),
    page("/guides/writing-guide", 0.8, "monthly"),
    page("/about", 0.5),
    page("/status", 0.4, "daily"),
    page("/signup", 0.3, "yearly"),
    page("/login", 0.2, "yearly"),
  ];
  const legal = ["/legal", "/legal/terms", "/legal/privacy", "/legal/refunds", "/legal/data", "/legal/cookies", "/legal/acceptable-use"]
    .map((p) => page(p, 0.3, "yearly"));
  const guidePages = guides.map((g) => page(`/guides/${g.slug}`, 0.6, "monthly", g.updated || g.published));
  const docs = docPages.map((d) => page(d.href, d.href === "/docs" ? 0.8 : 0.6));
  const reference = endpoints.map((e) => page(apiHref(e), 0.5));
  return [...marketing, ...guidePages, ...docs, ...reference, ...legal];
}
