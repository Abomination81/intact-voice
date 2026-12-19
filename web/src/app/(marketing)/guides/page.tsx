import type { Metadata } from "next";
import { pageMeta } from "@/lib/seo";
import { brand } from "@/lib/brand";
import { guides } from "@/lib/guides";
import { Reveal } from "@/components/ui/Reveal";
import { LinkCard, GuideMetaLine, artFor } from "@/components/guides/GuideCard";
import { QuietCta } from "@/components/guides/QuietCta";

const SITE = `https://${brand.domain}`;

export const metadata: Metadata = pageMeta({
  title: "Guides: AI writing, detectors and search",
  path: "/guides",
  eyebrow: "Guides",
  description: "Plain, sourced guides on how readers spot AI copy, why detectors disagree, what Google says about AI content, and how to check a rewrite's facts.",
});

/** The two standing guides, shown first. */
const standing = [
  { href: "/guides/research", art: "Research", category: "Research", title: "What the research says about AI writing and detectors",
    description: "Published numbers on how AI text differs from human text, and where detectors get it wrong." },
  { href: "/guides/writing-guide", art: "Guide", category: "Writing guide", title: "Give your AI better instructions",
    description: "Instructions to paste into your AI before it drafts, so the draft needs less rewriting." },
];

export default function GuidesIndex() {
  const list = {
    "@context": "https://schema.org",
    "@type": "ItemList",
    itemListElement: [
      ...standing.map((s) => ({ url: `${SITE}${s.href}`, name: s.title })),
      ...guides.map((g) => ({ url: `${SITE}/guides/${g.slug}`, name: g.title })),
    ].map((item, i) => ({ "@type": "ListItem", position: i + 1, ...item })),
  };

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(list).replace(/</g, "\\u003c") }} />
      <section className="container-x pt-16 pb-14 sm:pt-24 sm:pb-20">
        <Reveal><p className="eyebrow">Guides</p></Reveal>
        <Reveal delay={0.05}>
          <h1 className="h-display mt-5 max-w-[820px] text-balance">Plain answers about AI writing.</h1>
        </Reveal>
        <Reveal delay={0.1}>
          <p className="lede mt-6 max-w-[640px]">
            Detectors, search and editing, built on published research and the platforms&apos; own documents. Every claim carries a source and a date.
          </p>
        </Reveal>
      </section>

      <section className="container-x pb-24 sm:pb-32" aria-label="All guides">
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {standing.map((s, i) => (
            <Reveal key={s.href} delay={i * 0.05} className="h-full"><LinkCard {...s} /></Reveal>
          ))}
          {guides.map((g, i) => (
            <Reveal key={g.slug} delay={Math.min(i + standing.length, 5) * 0.05} className="h-full">
              <LinkCard href={`/guides/${g.slug}`} art={artFor(g)} category={g.category} title={g.title} meta={<GuideMetaLine g={g} />} />
            </Reveal>
          ))}
        </div>
      </section>

      <QuietCta body={<>{brand.name} rewrites drafts toward your own habits and checks the facts against the source.</>} />
    </>
  );
}
