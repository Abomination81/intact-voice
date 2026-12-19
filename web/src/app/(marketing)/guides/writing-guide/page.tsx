import type { Metadata } from "next";
import Link from "next/link";
import { Bot, ClipboardCopy } from "lucide-react";
import { brand } from "@/lib/brand";
import { pageMeta } from "@/lib/seo";
import { guideGroups, guidePrompt, guideUrlPath } from "@/lib/writingGuide";
import { Reveal } from "@/components/ui/Reveal";
import { SectionHeading } from "@/components/ui/Section";
import { CopyBox } from "@/components/product/CopyBox";
import { QuietCta } from "@/components/guides/QuietCta";

export const metadata: Metadata = pageMeta({
  title: "AI writing guide",
  path: "/guides/writing-guide",
  description: `Instructions to give your AI so its drafts need less rewriting: what we learned about how detectors read structure, wording and format. ${brand.name}.`,
});

export default function WritingGuidePage() {
  const link = `https://${brand.domain}${guideUrlPath}`;
  return (
    <>
      <section>
        <div className="container-x pt-16 pb-14 sm:pt-24 sm:pb-20">
          <Reveal>
            <nav aria-label="Breadcrumb" className="text-[13px] text-caption">
              <Link href="/guides" className="transition-colors hover:text-ink">Guides</Link> <span aria-hidden>›</span> <span className="text-ink-2">Writing guide</span>
            </nav>
          </Reveal>
          <Reveal delay={0.05}>
            <h1 className="h-display mt-5 max-w-[820px]">Give your AI better instructions.</h1>
          </Reveal>
          <Reveal delay={0.1}>
            <p className="lede mt-6 max-w-[640px]">
              The less a draft looks like a template, the less a rewrite has to change. These are the habits detectors notice most, written as
              instructions your AI can follow.
            </p>
          </Reveal>
        </div>
      </section>

      <section className="pb-24 sm:pb-32">
        <div className="container-x grid gap-4 lg:grid-cols-2">
          <Reveal className="h-full">
            <div className="flex h-full flex-col rounded-[24px] border border-line bg-white p-6 sm:p-8">
              <span className="grid size-10 place-items-center rounded-xl bg-bg-subtle text-ink"><Bot className="size-5" strokeWidth={1.75} /></span>
              <h2 className="mt-5 font-display text-[22px] font-semibold tracking-[-0.02em]">Give your AI this link</h2>
              <p className="mt-2 text-[15px] leading-relaxed text-muted">Paste it into ChatGPT, Claude or any assistant that can read web pages, with a line like &quot;Follow this guide when you write for me.&quot; It is plain text written for an AI to follow.</p>
              <CopyBox className="mt-5" value={link} label="guide link" />
              <p className="mt-4 text-[13px] leading-relaxed text-caption">Assistants that cannot browse: use the short version, or paste the full guide from the link.</p>
            </div>
          </Reveal>
          <Reveal delay={0.06} className="h-full">
            <div className="flex h-full flex-col rounded-[24px] border border-line bg-white p-6 sm:p-8">
              <span className="grid size-10 place-items-center rounded-xl bg-bg-subtle text-ink"><ClipboardCopy className="size-5" strokeWidth={1.75} /></span>
              <h2 className="mt-5 font-display text-[22px] font-semibold tracking-[-0.02em]">Or paste the short version</h2>
              <p className="mt-2 text-[15px] leading-relaxed text-muted">For custom instructions, a project prompt or a system prompt when the assistant cannot open links.</p>
              <CopyBox className="mt-4" value={guidePrompt()} label="short instructions" mono={false} multiline />
            </div>
          </Reveal>
        </div>
      </section>

      {guideGroups.map((g, gi) => (
        <section key={g.id} id={g.id} className={gi % 2 === 0 ? "scroll-mt-16 bg-bg-subtle py-24 sm:py-32" : "scroll-mt-16 py-24 sm:py-32"}>
          <div className="container-x">
            <SectionHeading eyebrow={`${String(gi + 1).padStart(2, "0")} · ${g.title}`} title={`${g.title}.`} lede={g.intro} align="left" />
            <ol className="mt-12 grid gap-4 lg:grid-cols-2">
              {g.rules.map((r, i) => (
                <Reveal key={i} delay={Math.min(i, 4) * 0.04} className="h-full">
                  <li className="flex h-full flex-col rounded-[24px] border border-line bg-white p-6">
                    <p className="text-[16px] font-medium leading-snug text-ink">{r.rule}</p>
                    {r.example && <p className="mt-3 text-[15px] leading-relaxed text-ink-2">{r.example}</p>}
                    <p className="mt-auto pt-4 text-[13px] leading-relaxed text-caption"><span className="font-medium text-ink-2">Why: </span>{r.why}</p>
                  </li>
                </Reveal>
              ))}
            </ol>
          </div>
        </section>
      ))}

      <section className="py-24 sm:py-32">
        <div className="container-x max-w-[760px]">
          <Reveal>
            <h2 className="h-title">This guide helps. The rewrite does the rest.</h2>
            <p className="mt-3 text-[17px] leading-relaxed text-muted">
              Following it gives the rewrite a cleaner starting point. It does not replace it: the rewrite rebuilds structure and wording and checks
              the facts against your draft. Some formats tend to be flagged whatever you do; see the{" "}
              <Link href="/docs/guides/rewrite-a-blog-post#flagged-content" className="text-accent hover:underline">docs guide</Link>.
            </p>
          </Reveal>
        </div>
      </section>

      <QuietCta title="Rewrite with your facts locked." />
    </>
  );
}
