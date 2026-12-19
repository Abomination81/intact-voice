import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ChevronRight, ExternalLink, FlaskConical } from "lucide-react";
import { brand } from "@/lib/brand";
import { guides, getGuide } from "@/lib/guides";
import { ogImageUrl } from "@/lib/seo";
import { LogoIcon } from "@/components/brand/Logo";
import { Reveal } from "@/components/ui/Reveal";
import { Blocks, proseLinks } from "@/components/guides/Blocks";
import { Inline } from "@/components/guides/Inline";
import { GuideToc, ReadingProgress } from "@/components/guides/GuideToc";
import { GuideCard, fmtDate } from "@/components/guides/GuideCard";
import { QuietCta } from "@/components/guides/QuietCta";
import { getGuideBody, relatedGuides } from "@/components/guides/data";
import { resolve } from "@/components/guides/tokens";
import { cn } from "@/lib/cn";

const SITE = `https://${brand.domain}`;
const AUTHOR = `${brand.name} research team`;

export const dynamicParams = false;

export function generateStaticParams() {
  return guides.map((g) => ({ slug: g.slug }));
}

export async function generateMetadata({ params }: PageProps<"/guides/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const g = getGuide(slug);
  if (!g) return {};
  const url = `/guides/${g.slug}`;
  // Share image: the generated /og card with the guide's title (the guides segment has no opengraph-image file, so this is used).
  const images = [{ url: ogImageUrl(g.title, g.category, g.description.length <= 180 ? g.description : undefined), width: 1200, height: 630, alt: g.title }];
  return {
    metadataBase: new URL(SITE),
    title: g.title,
    description: g.description,
    alternates: { canonical: url },
    authors: [{ name: AUTHOR }],
    openGraph: { type: "article", title: g.title, description: g.description, url, images, publishedTime: g.published, modifiedTime: g.updated, authors: [AUTHOR], siteName: brand.name },
    twitter: { card: "summary_large_image", title: g.title, description: g.description, images },
  };
}

const ld = (data: object) => ({ __html: JSON.stringify(data).replace(/</g, "\\u003c") });

export default async function GuidePage({ params }: PageProps<"/guides/[slug]">) {
  const { slug } = await params;
  const g = getGuide(slug);
  const body = getGuideBody(slug);
  if (!g || !body) notFound();

  const toc = body.sections.map((s) => ({ id: s.id, title: resolve(s.title) }));
  if (body.faq.length) toc.push({ id: "questions", title: "Questions people ask" });
  toc.push({ id: "sources", title: "Sources" });
  const related = relatedGuides(slug, body.related);
  const url = `${SITE}/guides/${g.slug}`;

  const article = {
    "@context": "https://schema.org",
    "@type": "Article",
    headline: g.title,
    description: g.description,
    datePublished: g.published,
    dateModified: g.updated,
    wordCount: body.wordCount,
    articleSection: g.category,
    mainEntityOfPage: { "@type": "WebPage", "@id": url },
    url,
    author: { "@type": "Organization", name: AUTHOR, url: `${SITE}/guides/research` },
    publisher: { "@type": "Organization", name: brand.name, url: SITE, logo: { "@type": "ImageObject", url: `${SITE}/icon.svg` } },
    citation: body.sources.filter((s) => s.url.startsWith("http")).map((s) => s.url),
  };
  const faq = body.faq.length ? {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: body.faq.map((f) => ({ "@type": "Question", name: resolve(f.q), acceptedAnswer: { "@type": "Answer", text: f.a.map((p) => resolve(p).replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")).join(" ") } })),
  } : null;

  return (
    <>
      <ReadingProgress />
      <script type="application/ld+json" dangerouslySetInnerHTML={ld(article)} />
      {faq && <script type="application/ld+json" dangerouslySetInnerHTML={ld(faq)} />}

      <header>
        <div className="container-x pt-12 pb-12 sm:pt-20 sm:pb-16">
          <Reveal>
            <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-[13px] text-muted">
              <Link href="/guides" className="transition-colors hover:text-ink">Guides</Link>
              <ChevronRight className="size-3.5" strokeWidth={1.75} aria-hidden />
              <span className="text-ink-2">{g.category}</span>
            </nav>
          </Reveal>
          <Reveal delay={0.05}>
            <h1 className="mt-5 max-w-[900px] font-display text-[34px] leading-[1.08] font-semibold tracking-[-0.03em] text-balance text-ink sm:text-[48px] lg:text-[56px]">{g.title}</h1>
          </Reveal>
          <Reveal delay={0.1}>
            <p className="mt-6 max-w-[720px] text-[18px] leading-[1.55] text-muted sm:text-[20px]">{resolve(body.dek)}</p>
          </Reveal>
          <Reveal delay={0.15}>
            <div className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-3 border-t border-line pt-5 text-[13.5px]">
              <div className="flex items-center gap-2.5">
                <LogoIcon className="size-8 rounded-[9px]" />
                <div>
                  <p className="font-medium text-ink">{AUTHOR}</p>
                  <p className="text-[12.5px] text-muted">Sources checked {fmtDate(g.updated)}</p>
                </div>
              </div>
              <dl className="flex flex-wrap gap-x-6 gap-y-1 text-[13px]">
                <div className="flex gap-1.5"><dt className="text-muted">Published</dt><dd className="text-ink-2"><time dateTime={g.published}>{fmtDate(g.published)}</time></dd></div>
                <div className="flex gap-1.5"><dt className="text-muted">Updated</dt><dd className="text-ink-2"><time dateTime={g.updated}>{fmtDate(g.updated)}</time></dd></div>
                <div className="flex gap-1.5"><dt className="text-muted">Reading time</dt><dd className="text-ink-2">{g.readingMinutes} min</dd></div>
              </dl>
            </div>
          </Reveal>
        </div>
      </header>

      <div className="container-x grid gap-12 pb-20 lg:grid-cols-[minmax(0,1fr)_230px] lg:gap-16 sm:pb-28">
        <article className={cn("min-w-0 max-w-[68ch]", proseLinks)}>
          <details className="group mb-10 rounded-2xl bg-bg-subtle ring-1 ring-line lg:hidden">
            <summary className="flex cursor-pointer list-none items-center justify-between px-4 py-3 text-[14px] font-medium text-ink [&::-webkit-details-marker]:hidden">
              On this page <ChevronRight className="size-4 text-muted transition-transform group-open:rotate-90" strokeWidth={1.75} aria-hidden />
            </summary>
            <ol className="space-y-1 border-t border-line px-4 py-3 text-[14px]">
              {toc.map((t) => <li key={t.id}><a href={`#${t.id}`} className="block py-1 text-ink-2 no-underline! hover:text-accent">{t.title}</a></li>)}
            </ol>
          </details>

          <div className="[&>p:first-child]:text-[19px] [&>p:first-child]:leading-[1.65] [&>p:first-child]:text-ink">
            <Blocks blocks={body.intro} />
          </div>

          {body.sections.map((s, i) => (
            <section key={s.id} id={s.id} className="scroll-mt-24">
              <h2 className="mt-16 flex items-baseline gap-3 font-display text-[26px] leading-[1.2] font-semibold tracking-[-0.02em] text-ink sm:text-[30px]">
                <span className="font-mono text-[13px] font-medium tracking-normal text-caption tabular-nums" aria-hidden>{String(i + 1).padStart(2, "0")}</span>
                <span>{resolve(s.title)}</span>
              </h2>
              <div className="mt-5"><Blocks blocks={s.blocks} /></div>
            </section>
          ))}

          {body.faq.length > 0 && (
            <section id="questions" className="scroll-mt-24">
              <h2 className="mt-16 font-display text-[26px] leading-[1.2] font-semibold tracking-[-0.02em] text-ink sm:text-[30px]">Questions people ask</h2>
              <div className="mt-6 divide-y divide-line rounded-2xl ring-1 ring-line">
                {body.faq.map((f) => (
                  <details key={f.q} className="group px-5 py-1">
                    <summary className="flex cursor-pointer list-none items-start justify-between gap-4 py-4 text-[16px] font-medium text-ink [&::-webkit-details-marker]:hidden">
                      {resolve(f.q)}
                      <ChevronRight className="mt-1 size-4 shrink-0 text-muted transition-transform duration-300 group-open:rotate-90" strokeWidth={1.75} aria-hidden />
                    </summary>
                    <div className="pb-5">
                      {f.a.map((p, i) => <p key={i} className="mt-2 text-[15.5px] leading-[1.7] text-ink-2 first:mt-0"><Inline text={p} /></p>)}
                    </div>
                  </details>
                ))}
              </div>
            </section>
          )}

          <section id="sources" className="scroll-mt-24">
            <h2 className="mt-16 font-display text-[22px] font-semibold tracking-[-0.02em] text-ink">Sources</h2>
            <p className="mt-2 text-[14px] text-muted">Dates are each source&apos;s publication or last-updated date, or the day we read it.</p>
            <ol className="mt-5 space-y-0 border-t border-line">
              {body.sources.map((s, i) => (
                <li key={i} className="flex gap-3 border-b border-line py-3.5">
                  <span className="w-6 shrink-0 pt-px font-mono text-[12px] text-caption tabular-nums">{i + 1}</span>
                  <div className="min-w-0 text-[14px] leading-relaxed">
                    {s.url ? (
                      s.url.startsWith("/")
                        ? <Link href={s.url} className="font-medium">{resolve(s.title)}</Link>
                        : <a href={s.url} target="_blank" rel="noopener noreferrer" className="font-medium break-words">{resolve(s.title)}<ExternalLink className="ml-1 inline size-3 -translate-y-px" strokeWidth={2} aria-hidden /></a>
                    ) : (
                      <span className="inline-flex items-center gap-1.5 font-medium text-ink"><FlaskConical className="size-3.5 text-ink" strokeWidth={1.75} aria-hidden />{resolve(s.title)}</span>
                    )}
                    {(s.publisher || s.date) && <p className="text-muted">{[resolve(s.publisher), s.date].filter(Boolean).join(" · ")}</p>}
                    {s.note && <p className="text-muted">{resolve(s.note)}</p>}
                  </div>
                </li>
              ))}
            </ol>
          </section>
        </article>

        <aside className="hidden lg:block">
          <div className="sticky top-28">
            <GuideToc items={toc} />
            <div className="mt-8 rounded-2xl bg-bg-subtle p-4 text-[12.5px] leading-relaxed text-muted ring-1 ring-line">
              <p className="font-medium text-ink">{body.sources.length} sources</p>
              <p className="mt-1">Every figure links to where it came from. Where evidence is thin, the guide says so.</p>
            </div>
          </div>
        </aside>
      </div>

      <section className="border-t border-line bg-bg-subtle py-24 sm:py-32">
        <div className="container-x">
          <div className="flex items-end justify-between gap-4">
            <h2 className="font-display text-[24px] font-semibold tracking-[-0.02em] text-ink sm:text-[28px]">Keep reading</h2>
            <Link href="/guides" className="link-more text-[15px]">All guides ›</Link>
          </div>
          <div className="mt-8 grid gap-5 md:grid-cols-3">
            {related.map((r) => <GuideCard key={r.slug} g={r} compact />)}
          </div>
        </div>
      </section>

      <div className="pt-24 sm:pt-32">
        <QuietCta title="Rewrite with your facts locked." />
      </div>
    </>
  );
}
