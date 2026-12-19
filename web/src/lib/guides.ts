import { brand } from "./brand";

/**
 * Guides registry (/guides). Owned by the guides content; read by the sitemap, nav and footer.
 * Each guide's body lives in src/content/guides/<slug>.ts (generated from the Markdown drafts in
 * /IntactVoice/drafts by drafts/build-guides.mjs) and is looked up by slug.
 */
export type GuideMeta = {
  slug: string;
  title: string;
  description: string;   // meta description, ≤ 160 chars
  published: string;     // ISO date
  updated: string;       // ISO date
  readingMinutes: number;
  category: string;
};

/** URL-safe form of the product name, used where a slug or body text names the product. */
export const brandSlug = brand.name.toLowerCase().replace(/[^a-z0-9]+/g, "-");

/** Replaces the {{brand}} / {{brandslug}} tokens stored in guide data. */
export const withBrand = (s: string) => s.split("{{brand}}").join(brand.name).split("{{brandslug}}").join(brandSlug);

export const guides: GuideMeta[] = [
  {
    slug: "does-google-penalize-ai-content",
    title: "Does Google penalize AI content? What Google actually says",
    description: "Google's own documentation on AI-generated content, scaled content abuse and helpful content, with dates and links, and what moves rankings.",
    published: "2026-10-04", updated: "2026-10-04", readingMinutes: 7, category: "Search",
  },
  {
    slug: "how-readers-spot-ai-writing",
    title: "How readers spot AI writing: the structural tells",
    description: "The habits that give AI copy away, measured: restated closes, summary sections, announced theses. Plus what human posts have that AI drafts lack.",
    published: "2026-10-04", updated: "2026-10-04", readingMinutes: 6, category: "Writing",
  },
  {
    slug: "why-ai-content-sounds-the-same",
    title: "Why every brand starts to sound the same with AI",
    description: "AI help makes each draft better and the whole set more alike, and models now write more like each other than like people. What stays yours.",
    published: "2026-10-04", updated: "2026-10-04", readingMinutes: 5, category: "Writing",
  },
  {
    slug: "ai-rewrite-changed-my-facts",
    title: "When a rewrite changes your facts: how to check AI edits",
    description: "AI rewrites and humanizers can turn 14 days into 14 weeks. A field-by-field method to check numbers, units, names, links and modal verbs.",
    published: "2026-10-04", updated: "2026-10-04", readingMinutes: 5, category: "Editing",
  },
  {
    slug: "how-ai-detectors-work",
    title: "Why AI detectors disagree, and what they actually measure",
    description: "Statistical tools, trained classifiers, watermarks, structure and expert readers each measure something different. Why scores are signals, not proof.",
    published: "2026-10-04", updated: "2026-10-04", readingMinutes: 7, category: "Detection",
  },
  {
    slug: `${brandSlug}-vs-naturalwrite`,
    title: `${brand.name} vs NaturalWrite: a fair comparison`,
    description: `API prices, word limits, API design and data handling for ${brand.name} and NaturalWrite, from each company's public pages, dated, including where NaturalWrite wins.`,
    published: "2026-10-04", updated: "2026-10-07", readingMinutes: 6, category: "Comparison",
  },
];

export const getGuide = (slug: string) => guides.find((g) => g.slug === slug);
