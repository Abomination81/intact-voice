import type { Metadata } from "next";
import { brand } from "@/lib/brand";

/**
 * Search and sharing helpers. Every public page builds its metadata through `pageMeta` so titles,
 * descriptions, canonical URLs and Open Graph / Twitter tags stay consistent.
 * Absolute URLs come from `metadataBase` (set in the root layout from `siteUrl`).
 */
export const siteUrl = `https://${brand.domain}`;
export const absoluteUrl = (path = "/") => new URL(path, siteUrl).toString();

/** Default social copy, used by the root layout and the generated share images. */
export const defaultTitle = `${brand.name}: Rewrite and Detect APIs`;
export const defaultDescription =
  "Two APIs for teams that publish under a real name. Rewrite moves AI-generated drafts toward a writer's own habits and phrases and checks every fact. Detect scores AI-likelihood sentence by sentence and explains why.";

type PageMetaInput = {
  /** Page title; the root template adds " · Brand". Pass `absolute` to skip the template. */
  title: string;
  absolute?: boolean;
  description: string;
  /** Canonical path, e.g. "/pricing". */
  path: string;
  /** Open Graph type. Articles (guides) pass "article". */
  type?: "website" | "article";
  publishedTime?: string;
  modifiedTime?: string;
  noindex?: boolean;
  /** Small label on the generated share image, e.g. "Docs". */
  eyebrow?: string;
  /** Share-image overrides; `false` when the segment has its own opengraph-image file (which would otherwise be replaced). */
  og?: { title?: string; subtitle?: string } | false;
};

/** URL of the generated share image (src/app/og). Segments with their own opengraph-image file override it. */
export const ogImageUrl = (title: string, eyebrow?: string, subtitle?: string) =>
  `/og?${new URLSearchParams({ title, ...(eyebrow ? { eyebrow } : {}), ...(subtitle ? { subtitle } : {}) })}`;

/**
 * Per-page metadata with canonical, Open Graph and Twitter tags.
 * The share image defaults to the generated /og card; an `opengraph-image` file in the same segment takes priority.
 */
export function pageMeta({ title, absolute, description, path, type = "website", publishedTime, modifiedTime, noindex, eyebrow, og }: PageMetaInput): Metadata {
  const fullTitle = absolute ? title : `${title} · ${brand.name}`;
  const sub = og ? og.subtitle : undefined;
  const images = og === false ? undefined
    : [{ url: ogImageUrl(og?.title ?? title, eyebrow, sub ?? (description.length <= 180 ? description : undefined)), width: 1200, height: 630, alt: fullTitle }];
  return {
    title: absolute ? { absolute: title } : title,
    description,
    alternates: { canonical: path },
    openGraph: {
      type,
      url: path,
      siteName: brand.name,
      title: fullTitle,
      description,
      locale: "en_US",
      ...(images ? { images } : {}),
      ...(type === "article" ? { publishedTime, modifiedTime } : {}),
    },
    twitter: { card: "summary_large_image", title: fullTitle, description, ...(images ? { images } : {}) },
    ...(noindex ? { robots: { index: false, follow: false } } : {}),
  };
}

/** Metadata for signed-in surfaces: never indexed, never followed. */
export const privateMeta: Metadata = { robots: { index: false, follow: false, nocache: true } };

/**
 * Major AI crawlers, listed in robots.txt with exactly the same rules as `*` so the intent is explicit:
 * public pages (marketing, guides, research, docs, legal, status, pricing, API overview) are open to them,
 * the software is closed to everyone.
 * Blocking the training crawlers here would keep our guides out of AI models' knowledge and answers,
 * so they are deliberately allowed. To block one, give it its own `Disallow: /` group in robots.ts.
 */
export const aiBots = [
  // training and dataset crawlers
  "GPTBot", "ClaudeBot", "anthropic-ai", "Google-Extended", "Applebot-Extended", "CCBot", "meta-externalagent",
  "Amazonbot", "Bytespider", "cohere-ai",
  // AI search and answer bots that cite and link back
  "OAI-SearchBot", "ChatGPT-User", "Claude-SearchBot", "Claude-User", "PerplexityBot", "Perplexity-User",
];

/**
 * The software: the signed-in dashboard, auth flows that carry one-time tokens, and dev tools.
 * Closed to every crawler, noindexed by header (next.config.ts) and reserved from text and data mining
 * (/.well-known/tdmrep.json). /login and /signup stay public and indexable.
 * The web app has no API route handlers today; if one is added (e.g. /api/...), list it here.
 * Keep next.config.ts `softwarePaths` in step (it can't import from src).
 */
export const softwarePaths = ["/dashboard", "/app", "/account", "/auth", "/reset-password", "/forgot-password", "/dev"];
export const privateCrawlPaths = softwarePaths.map((p) => (p === "/dev" ? `${p}/` : p));
