import type { Metadata } from "next";
import Link from "next/link";
import { brand } from "@/lib/brand";
import { pageMeta } from "@/lib/seo";
import { getEndpoint, samples } from "@/lib/api";
import { rewriteResult } from "@/lib/api-examples";
import { apiEnterprise, apiPlans, MONTHS_PAID_ANNUAL, price, usd } from "@/lib/plans";
import { kpi } from "@/components/product/planFacts";
import { Code } from "@/components/code/Code";
import { Button } from "@/components/ui/Button";
import { Reveal } from "@/components/ui/Reveal";
import { cn } from "@/lib/cn";

export const metadata: Metadata = pageMeta({
  title: "Developers: Rewrite and Detect API",
  path: "/developers",
  og: false, // this segment has its own opengraph-image
  description: `The ${brand.name} API: send a draft, get it back in your writer's voice, fact-checked and scored, on a signed webhook. Async jobs, strict fact checks, every AI-detector score in JSON.`,
});

/** Test keys need an account but no plan: sign up, then create one on the keys page. */
const KEY_HREF = "/signup?next=/dashboard/keys";

const points = [
  { t: "Async by default.", d: <>Every rewrite returns <code className="font-mono text-[15px] text-ink">202</code> and a job. The result arrives on an HMAC-signed webhook, or poll the job. An <code className="font-mono text-[15px] text-ink">Idempotency-Key</code> stops a retry from billing twice.</> },
  { t: "Facts fail closed.", d: <>With strict fidelity, if a number, date, link or name would change, you get a <code className="font-mono text-[15px] text-ink">422</code> that names the fact. Nothing is billed.</> },
  { t: "Every score, in JSON.", d: "Before and after AI-detector scores, each detector's score, flagged sentences with reasons, the fact checks and voice match. The same data as the web app." },
];

const s = rewriteResult.summary;
const resultExcerpt = {
  text: rewriteResult.text,
  summary: {
    ai_likelihood_before: s.ai_likelihood_before,
    ai_likelihood_after: s.ai_likelihood_after,
    verdict_after: s.verdict_after,
    fidelity_status: s.fidelity_status,
    facts_kept: s.facts_kept,
    facts_changed: s.facts_changed,
    voice_match: s.voice_match,
    words_billed: s.words_billed,
  },
};

const freeMonths = 12 - MONTHS_PAID_ANNUAL;
const n = (x: number) => x.toLocaleString("en-US");

export default function DevelopersPage() {
  const rewrite = getEndpoint("rewrite")!;
  return (
    <>
      {/* Hero */}
      <section className="pt-24 pb-12 sm:pt-32 sm:pb-16">
        <div className="container-x flex flex-col items-center text-center">
          <Reveal><h1 className="h-hero max-w-[900px] text-balance">The rewrite and detection API.</h1></Reveal>
          <Reveal delay={0.08}>
            <p className="lede mx-auto mt-6 max-w-[640px] text-balance">Send a draft. Get it back in your writer&apos;s voice, fact-checked and scored, on a signed webhook.</p>
          </Reveal>
          <Reveal delay={0.16}>
            <div className="mt-9 flex flex-col items-center gap-5 sm:flex-row sm:gap-7">
              <Button href={KEY_HREF} size="lg">Get an API key</Button>
              <Link href="/docs" className="link-more text-[17px]">Read the docs ›</Link>
            </div>
          </Reveal>
        </div>
      </section>

      {/* Request and result */}
      <section className="pb-24 sm:pb-32" aria-label="Example request and result">
        <div className="container-x grid gap-4 lg:grid-cols-2">
          <Reveal className="min-w-0">
            <p className="mb-3 text-[13px] font-medium text-caption">Request · <span className="font-mono">POST /v1/rewrite</span></p>
            <Code tabs={samples(rewrite)} id="dev-req" className="bg-night! ring-0!" />
          </Reveal>
          <Reveal delay={0.08} className="min-w-0">
            <p className="mb-3 text-[13px] font-medium text-caption">Result · <span className="font-mono">GET /v1/jobs/{"{id}"}</span> (excerpt)</p>
            <Code tone="light" tabs={[{ label: "JSON", lang: "json", code: JSON.stringify(resultExcerpt, null, 2) }]} id="dev-res" />
          </Reveal>
        </div>
      </section>

      {/* Three points */}
      <section className="bg-bg-subtle py-24 sm:py-32">
        <div className="container-x grid gap-10 md:grid-cols-3">
          {points.map((p, i) => (
            <Reveal key={p.t} delay={i * 0.06}>
              <h2 className="font-display text-[24px] font-bold tracking-[-0.02em] text-ink">{p.t}</h2>
              <p className="mt-3 text-[17px] leading-[1.55] text-muted">{p.d}</p>
            </Reveal>
          ))}
        </div>
      </section>

      {/* API plans */}
      <section className="py-24 sm:py-32" id="plans">
        <div className="container-x flex flex-col items-center">
          <Reveal className="text-center">
            <h2 className="h-display">API plans.</h2>
            <p className="mt-4 text-[18px] text-muted">Billed yearly, {freeMonths === 2 ? "two" : freeMonths} months free. Test keys return sample results and use no words.</p>
          </Reveal>
          <div className="mt-12 grid w-full gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {apiPlans.map((p, i) => {
              const rec = p.highlight === "recommended";
              return (
                <Reveal key={p.id} delay={i * 0.05}
                  className={cn("flex flex-col gap-2 rounded-[24px] bg-white p-7", rec ? "border-2 border-accent" : "border border-line")}>
                  <span className="min-h-[18px] text-[13px] font-semibold text-accent">{rec ? "Recommended" : ""}</span>
                  <span className="font-display text-[22px] font-bold text-ink">{p.name}</span>
                  <span>
                    <b className="font-display text-[36px] font-extrabold tracking-[-0.03em] text-ink">{usd(price(p, "annual"))}</b>{" "}
                    <span className="text-[14px] text-caption">/ month</span>
                  </span>
                  <span className="text-[15px] text-muted">{n(p.words ?? 0)} words a month</span>
                  <span className="text-[15px] text-muted">{kpi(p, "Rate limit").replace("req/min", "requests / min")}</span>
                </Reveal>
              );
            })}
            <Reveal delay={apiPlans.length * 0.05} className="flex flex-col gap-2 rounded-[24px] border border-line bg-white p-7">
              <span className="min-h-[18px]" />
              <span className="font-display text-[22px] font-bold text-ink">{apiEnterprise.name}</span>
              <b className="font-display text-[36px] font-extrabold tracking-[-0.03em] text-ink">Custom</b>
              <span className="text-[15px] text-muted">{apiEnterprise.points[0]}</span>
              <span className="text-[15px] text-muted">Custom rate limits, invoice billing</span>
            </Reveal>
          </div>
          <Link href="/pricing#api" className="link-more mt-10 text-[17px]">Compare API plans ›</Link>
        </div>
      </section>

      {/* Final band */}
      <section className="bg-night py-24 sm:py-32">
        <div className="container-x flex flex-col items-center gap-7 text-center">
          <Reveal><h2 className="h-display max-w-[820px] text-balance text-white">Wire it up with a test key today.</h2></Reveal>
          <Reveal delay={0.08} className="flex flex-col items-center gap-5">
            <Button href={KEY_HREF} size="lg">Get an API key</Button>
            <Link href="/docs" className="inline-flex items-center gap-1 text-[16px] font-medium text-night-muted transition-colors hover:text-white">Read the docs ›</Link>
          </Reveal>
        </div>
      </section>
    </>
  );
}
