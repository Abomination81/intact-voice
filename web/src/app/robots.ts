import type { MetadataRoute } from "next";
import { absoluteUrl, aiBots, privateCrawlPaths } from "@/lib/seo";

/**
 * Public pages are open to every crawler, AI included; the software is closed to all of them.
 *
 * AI crawlers (training and answer bots) are listed with the same rules as `*` on purpose: blocking the
 * training crawlers would keep our guides and docs out of AI models' knowledge and out of AI answers.
 * What we protect is the product itself (/app, /dashboard, /account, /auth, /api/auth/, /dev/), which is also
 * reserved from text and data mining in /.well-known/tdmrep.json and noindexed via headers in next.config.ts.
 */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      { userAgent: "*", allow: "/", disallow: privateCrawlPaths },
      { userAgent: aiBots, allow: "/", disallow: privateCrawlPaths },
    ],
    sitemap: absoluteUrl("/sitemap.xml"),
  };
}
