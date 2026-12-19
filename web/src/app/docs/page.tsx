import type { Metadata } from "next";
import Link from "next/link";
import {
  ArrowRight, PenLine, ScanSearch, FingerprintPattern, ShieldCheck, LayoutTemplate, Webhook, SlidersHorizontal,
  OctagonAlert, Gauge, ScrollText, Rocket, Braces, FileText,
} from "lucide-react";
import { Code } from "@/components/code/Code";
import { Reveal } from "@/components/ui/Reveal";
import { Card, CardGrid } from "@/components/docs/Blocks";
import { SearchTrigger } from "@/components/docs/SearchTrigger";
import { PageFooter } from "@/components/docs/PageFooter";
import { getEndpoint, samples } from "@/lib/api";
import { brand } from "@/lib/brand";
import { pageMeta } from "@/lib/seo";

export const metadata: Metadata = pageMeta({
  title: `${brand.name} Docs`,
  absolute: true,
  path: "/docs",
  description: `Move drafts toward a writer's habits and phrases with every fact checked, and score AI-likelihood with the reasons attached.`,
  og: false, // src/app/docs/opengraph-image.tsx
});

const sections = [
  {
    title: "Explore the APIs",
    cards: [
      { href: "/docs/api/rewrite", title: "Rewrite API", icon: PenLine, accent: "#7fb2ff", desc: "Move a draft toward a writer's habits and phrases. Numbers, names and links locked." },
      { href: "/docs/api/detect", title: "Detect API", icon: ScanSearch, accent: "#ff8a70", desc: "Sentence-level AI signals with the reasons attached, optionally calibrated to a writer." },
      { href: "/docs/api/voices-create", title: "Voices", icon: FingerprintPattern, accent: "#b39dff", desc: "Learn a writer from 2 to 50 samples (1,200+ words) and reuse the profile on every call." },
    ],
  },
  {
    title: "Core concepts",
    cards: [
      { href: "/docs/concepts/fidelity", title: "Fidelity checks", icon: ShieldCheck, accent: "#4ad08a", desc: "How a change like “14 days” to “14 weeks” is caught, and how strict mode fails closed." },
      { href: "/docs/concepts/detection-signals", title: "Detection signals", icon: ScanSearch, accent: "#f5a524", desc: "Signals, not verdicts: what a score means and what it doesn't." },
      { href: "/docs/concepts/platforms", title: "Platforms", icon: LayoutTemplate, accent: "#7fb2ff", desc: "Blog, X, threads, LinkedIn and email presets." },
    ],
  },
  {
    title: "Guides",
    cards: [
      { href: "/docs/guides/rewrite-a-blog-post", title: "Rewrite a blog post end-to-end", icon: FileText, accent: "#7fb2ff", desc: "Voice, rewrite, fidelity handling and editor review." },
      { href: "/docs/guides/async-jobs-and-webhooks", title: "Async jobs & webhooks", icon: Webhook, accent: "#b39dff", desc: "Background jobs and signed callbacks." },
      { href: "/docs/guides/calibrating-detection", title: "Calibrating detection", icon: SlidersHorizontal, accent: "#4ad08a", desc: "Score against a writer's own baseline." },
    ],
  },
];

const resources = [
  { href: "/docs/errors", title: "Errors", icon: OctagonAlert },
  { href: "/docs/rate-limits", title: "Rate limits", icon: Gauge },
  { href: "/docs/changelog", title: "Changelog", icon: ScrollText },
];

export default function DocsOverview() {
  const rewrite = getEndpoint("rewrite")!;
  return (
    <div className="px-5 pt-8 pb-20 sm:px-8 lg:px-12 lg:pt-12">
      <div className="mx-auto max-w-[1060px]">
        {/* Hero */}
        <section className="relative overflow-hidden rounded-[28px] border border-night-line bg-night-2 px-6 py-12 sm:px-10 sm:py-16">
          <div className="relative">
            <Reveal y={12}>
              <span className="inline-flex items-center gap-2 rounded-full bg-white/[.06] px-3 py-1 text-[12.5px] font-medium text-night-ink/85 ring-1 ring-inset ring-white/10">
                <span className="size-1.5 rounded-full bg-[#4ad08a]" />API v1 · preview
              </span>
            </Reveal>
            <Reveal delay={0.05} y={16}>
              <h1 className="mt-5 max-w-[720px] font-display text-[38px] leading-[1.05] font-semibold tracking-[-0.035em] text-night-ink sm:text-[52px]">
                Build with {brand.name}.{" "}
                <span className="text-night-muted">Your voice, facts locked.</span>
              </h1>
            </Reveal>
            <Reveal delay={0.1} y={16}>
              <p className="mt-5 max-w-[600px] text-[17px] leading-relaxed text-night-muted">
                Two APIs and one profile. Move drafts toward a writer&apos;s habits and phrases so they sound more human and more like them, with numbers, dates and links
                checked in code and names and claims checked by a model review. Score AI-likelihood sentence by sentence, with the patterns behind it named.
              </p>
            </Reveal>
            <Reveal delay={0.15} y={16}>
              <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:items-center">
                <SearchTrigger placeholder="Search guides, endpoints, error codes…" />
              </div>
              <div className="mt-5 flex flex-wrap gap-2.5">
                <Link href="/docs/quickstart" className="group inline-flex h-10 items-center gap-2 rounded-full bg-accent px-5 text-[14px] font-medium text-white transition-all duration-300 hover:bg-[#2a80ff]">
                  <Rocket className="size-4" strokeWidth={1.75} />Quickstart<ArrowRight className="size-3.5 transition-transform duration-300 group-hover:translate-x-0.5" />
                </Link>
                <Link href="/docs/api" className="inline-flex h-10 items-center gap-2 rounded-full bg-white/[.06] px-5 text-[14px] font-medium text-night-ink ring-1 ring-inset ring-white/10 transition-colors hover:bg-white/[.1]">
                  <Braces className="size-4" strokeWidth={1.75} />API reference
                </Link>
              </div>
            </Reveal>
          </div>
        </section>

        {/* Developer quickstart */}
        <Reveal>
          <section className="mt-14 grid items-start gap-8 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)] lg:gap-10">
            <div>
              <h2 className="font-display text-[26px] font-semibold tracking-[-0.02em] text-night-ink">Developer quickstart</h2>
              <p className="mt-3 text-[15.5px] leading-relaxed text-night-muted">One request rewrites a draft in a saved voice. The finished job returns the text, a summary, the fact check and before/after detection scores.</p>
              <ol className="mt-6 space-y-4">
                {[
                  ["Create a test key", <>Keys start with <code className="rounded bg-white/[.07] px-1 font-mono text-[0.88em] text-night-ink">sk_test_</code> and are never billed.</>],
                  ["Send a draft to /rewrite", <>Pick a <code className="rounded bg-white/[.07] px-1 font-mono text-[0.88em] text-night-ink">platform</code> and, optionally, a voice.</>],
                  ["Read fidelity.status", <>Under strict fidelity (the default) a changed fact fails the job with <code className="rounded bg-white/[.07] px-1 font-mono text-[0.88em] text-night-ink">fidelity_failed</code> and isn&apos;t billed.</>],
                ].map(([t, d], i) => (
                  <li key={i} className="flex gap-3.5">
                    <span className="grid size-7 shrink-0 place-items-center rounded-full bg-night-3 font-mono text-[12px] font-semibold text-night-ink ring-1 ring-white/10">{i + 1}</span>
                    <div><p className="text-[15px] font-medium text-night-ink">{t}</p><p className="mt-0.5 text-[14px] leading-relaxed text-night-muted">{d}</p></div>
                  </li>
                ))}
              </ol>
              <Link href="/docs/quickstart" className="group mt-7 inline-flex items-center gap-1.5 text-[14.5px] font-medium text-[#8fbcff]">
                Read the quickstart<ArrowRight className="size-3.5 transition-transform duration-300 group-hover:translate-x-0.5" />
              </Link>
            </div>
            <div className="min-w-0">
              <Code id="overview-qs" tabs={samples(rewrite)} />
              <div className="mt-3 flex flex-wrap items-center gap-2 font-mono text-[12px]">
                <span className="rounded-lg bg-human/12 px-2 py-1 text-[#4ad08a] ring-1 ring-inset ring-human/20">fidelity.status: &quot;pass&quot;</span>
                <span className="rounded-lg bg-white/[.04] px-2 py-1 text-night-muted ring-1 ring-inset ring-white/10">14 days → 14 days ✓</span>
                <span className="rounded-lg bg-white/[.04] px-2 py-1 text-night-muted ring-1 ring-inset ring-white/10">ai_likelihood 0.91 → 0.14</span>
              </div>
            </div>
          </section>
        </Reveal>

        {sections.map((s) => (
          <Reveal key={s.title}>
            <section className="mt-14">
              <h2 className="font-display text-[20px] font-semibold tracking-[-0.015em] text-night-ink">{s.title}</h2>
              <CardGrid cols={3}>
                {s.cards.map((c) => <Card key={c.href} href={c.href} title={c.title} icon={c.icon} accent={c.accent}>{c.desc}</Card>)}
              </CardGrid>
            </section>
          </Reveal>
        ))}

        <Reveal>
          <section className="mt-14">
            <h2 className="font-display text-[20px] font-semibold tracking-[-0.015em] text-night-ink">Resources</h2>
            <div className="mt-5 grid grid-cols-2 gap-3 md:grid-cols-4">
              {resources.map((r) => (
                <Link key={r.href} href={r.href} className="group flex items-center gap-3 rounded-2xl border border-night-line px-4 py-3.5 text-[14.5px] font-medium text-night-ink transition-all duration-300 hover:-translate-y-0.5 hover:border-white/15 hover:bg-white/[.02]">
                  <r.icon className="size-4 text-night-muted transition-colors group-hover:text-[#8fbcff]" strokeWidth={1.75} />{r.title}
                </Link>
              ))}
            </div>
          </section>
        </Reveal>

        <PageFooter href="/docs" />
      </div>
    </div>
  );
}
