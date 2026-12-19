import type { Metadata } from "next";
import Link from "next/link";
import { LIMITS } from "contract";
import { brand } from "@/lib/brand";
import { pageMeta } from "@/lib/seo";
import { appPlans, price, usd } from "@/lib/plans";
import { Button } from "@/components/ui/Button";
import { Reveal } from "@/components/ui/Reveal";
import { RewriteHeroVisual } from "@/components/product/RewriteHeroVisual";
import { VoiceTraits } from "@/components/product/VoiceTraits";
import { FactChips } from "@/components/product/FactChips";
import { DetectPlayground } from "@/components/product/DetectPlayground";
import { deepPlans } from "@/components/product/planFacts";
import { FREE_TRY_WORDS } from "@/components/home/home";

export const metadata: Metadata = pageMeta({
  title: "Product: rewrite AI drafts in your voice",
  path: "/product",
  og: false, // this segment has its own opengraph-image
  description: `${brand.name} rewrites AI drafts so they sound like you, keeps every fact, and shows the AI-detector score before and after, sentence by sentence.`,
});

const MAX_SAMPLES = LIMITS.voice_max_samples;
const MIN_WORDS = LIMITS.voice_min_words.toLocaleString("en-US");
const fromPrice = usd(Math.min(...appPlans.map((p) => price(p, "annual"))));
const deepFrom = deepPlans(appPlans)[0];

const traits = ["Sentence length, and how much it swings", "Punctuation, like em dashes and questions", "Contractions and first person", "How you open and how you sign off"];

const platforms = [
  { t: "LinkedIn", d: "Written as a LinkedIn post. Headings removed." },
  { t: "X", d: "Written as an X post. Start from a short draft." },
  { t: "Blog", d: "Headings kept on posts of 400 words or more." },
  { t: "Email", d: "Written as an email body." },
];
const strengths = [
  { t: "Light", d: "Edits the wording. Your structure stays." },
  { t: "Standard", d: "Rewritten from your facts with a new plan." },
  { t: "Deep", d: `More rewrites to choose from, for heavy AI drafts. On ${deepFrom} and up.` },
];

function Heading({ title, lede }: { title: string; lede: React.ReactNode }) {
  return (
    <Reveal>
      <h2 className="h-display text-balance">{title}</h2>
      <p className="lede mt-5 max-w-[620px]">{lede}</p>
    </Reveal>
  );
}

export default function ProductPage() {
  return (
    <>
      {/* Hero */}
      <section className="pt-24 pb-24 sm:pt-32 sm:pb-32">
        <div className="container-x">
          <div className="flex flex-col items-center text-center">
            <Reveal><h1 className="h-hero max-w-[960px] text-balance">Rewrite AI drafts. See the score.</h1></Reveal>
            <Reveal delay={0.08}>
              <p className="lede mx-auto mt-6 max-w-[640px] text-balance">Paste a draft and get it back in your voice, with every fact kept and the AI-detector score before and after.</p>
            </Reveal>
            <Reveal delay={0.16} className="mt-9 flex flex-col items-center gap-4">
              <div className="flex flex-col items-center gap-5 sm:flex-row sm:gap-7">
                <Button href="/#try" size="lg">Try it free</Button>
                <Link href="/pricing" className="link-more text-[17px]">See pricing ›</Link>
              </div>
              <p className="text-[13px] text-caption">Your first {FREE_TRY_WORDS} words are free.</p>
            </Reveal>
          </div>
          <div className="mt-16 sm:mt-20">
            <RewriteHeroVisual />
            <p className="mt-5 text-center text-[13px] text-caption">Example output on sample text.</p>
          </div>
        </div>
      </section>

      {/* Voices */}
      <section id="voices" className="scroll-mt-16 bg-bg-subtle py-24 sm:py-32">
        <div className="container-x grid items-center gap-12 lg:grid-cols-2 lg:gap-16">
          <div>
            <Heading title="Your voice, learned."
              lede={`Give it up to ${MAX_SAMPLES} things you wrote, at least ${MIN_WORDS} words in total. It measures how you write and applies it to every rewrite.`} />
            <Reveal delay={0.08}>
              <ul className="mt-8 space-y-3">
                {traits.map((t) => (
                  <li key={t} className="border-t border-line pt-3 text-[17px] text-ink">{t}</li>
                ))}
              </ul>
            </Reveal>
          </div>
          <Reveal delay={0.1} className="min-w-0"><VoiceTraits /></Reveal>
        </div>
      </section>

      {/* Facts */}
      <section id="facts" className="scroll-mt-16 py-24 sm:py-32">
        <div className="container-x grid items-center gap-12 lg:grid-cols-2 lg:gap-16">
          <Heading title="Every fact, kept."
            lede="Numbers, units, dates and links are checked in code. Names, quotes and claims get a review for meaning. In strict mode, the default, a changed fact fails the rewrite and you aren't charged." />
          <Reveal delay={0.1} className="min-w-0"><FactChips /></Reveal>
        </div>
      </section>

      {/* Detect */}
      <section id="detect" className="scroll-mt-16 bg-bg-subtle py-24 sm:py-32">
        <div className="container-x">
          <Heading title="See why it reads as AI."
            lede="Every sentence gets its own AI-detector score, and any pattern we recognise is named with a plain reason." />
          <Reveal delay={0.1} className="mt-12"><DetectPlayground /></Reveal>
        </div>
      </section>

      {/* Platforms and strength */}
      <section id="platforms" className="scroll-mt-16 py-24 sm:py-32">
        <div className="container-x">
          <Heading title="Made for where it's going." lede="Pick the platform and how far the rewrite goes." />
          <Reveal delay={0.08}>
            <dl className="mt-12 grid gap-x-8 gap-y-6 sm:grid-cols-2 lg:grid-cols-4">
              {platforms.map((p) => (
                <div key={p.t} className="border-t border-line pt-4">
                  <dt className="font-display text-[20px] font-bold text-ink">{p.t}</dt>
                  <dd className="mt-1 text-[15px] leading-relaxed text-muted">{p.d}</dd>
                </div>
              ))}
            </dl>
          </Reveal>
          <Reveal delay={0.12}>
            <dl className="mt-10 grid gap-x-8 gap-y-6 sm:grid-cols-3">
              {strengths.map((s) => (
                <div key={s.t} className="border-t border-line pt-4">
                  <dt className="font-display text-[20px] font-bold text-ink">{s.t}</dt>
                  <dd className="mt-1 text-[15px] leading-relaxed text-muted">{s.d}</dd>
                </div>
              ))}
            </dl>
          </Reveal>
        </div>
      </section>

      {/* For developers */}
      <section className="bg-bg-subtle py-16 sm:py-20">
        <div className="container-x flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="font-display text-[24px] font-bold tracking-[-0.02em] text-ink">For developers.</h2>
            <p className="mt-1 text-[17px] text-muted">The same rewrite and detection, as an API with signed webhooks.</p>
          </div>
          <Link href="/developers" className="link-more shrink-0 text-[17px]">See the API ›</Link>
        </div>
      </section>

      {/* Final band */}
      <section className="bg-night py-24 sm:py-32">
        <div className="container-x flex flex-col items-center gap-6 text-center">
          <Reveal><h2 className="h-display max-w-[820px] text-balance text-white">Your next post, in your voice.</h2></Reveal>
          <Reveal delay={0.08} className="flex flex-col items-center gap-5">
            <p className="text-[17px] text-night-muted">Try a {FREE_TRY_WORDS}-word rewrite free. Then from {fromPrice} a month.</p>
            <Button href="/#try" size="lg">Try it free</Button>
          </Reveal>
        </div>
      </section>
    </>
  );
}
