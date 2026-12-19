import type { Metadata } from "next";
import { pageMeta } from "@/lib/seo";
import { SectionHeading } from "@/components/ui/Section";
import { Reveal } from "@/components/ui/Reveal";
import { QuietCta } from "@/components/guides/QuietCta";
import { ResearchHero } from "@/components/research/ResearchHero";
import { StatGrid } from "@/components/research/StatGrid";
import { Detectors } from "@/components/research/Detectors";
import { MeasuredDifferences } from "@/components/research/MeasuredDifferences";
import { Benchmark, MethodSteps } from "@/components/research/Method";
import { DataSheets } from "@/components/research/DataSheets";
import { ResponsibleUse } from "@/components/research/ResponsibleUse";
import { References } from "@/components/research/sources";

export const metadata: Metadata = pageMeta({
  title: "Research and data sheets",
  path: "/guides/research",
  description: "What the research says about AI writing and about AI detectors: cited findings, how each detector family works and fails, and how we benchmark.",
});

function Section({ id, n, eyebrow, title, lede, tint = false, children }: {
  id: string; n: string; eyebrow: string; title: React.ReactNode; lede?: React.ReactNode; tint?: boolean; children: React.ReactNode;
}) {
  return (
    <section id={id} className={tint ? "scroll-mt-16 bg-bg-subtle py-24 sm:py-32" : "scroll-mt-16 py-24 sm:py-32"}>
      <div className="container-x">
        <div className="grid gap-6 lg:grid-cols-[120px_minmax(0,1fr)]">
          <Reveal><p className="font-mono text-[12px] text-muted lg:pt-2">§ {n}</p></Reveal>
          <SectionHeading eyebrow={eyebrow} title={title} lede={lede} align="left" />
        </div>
        <div className="mt-14">{children}</div>
      </div>
    </section>
  );
}

export default function ResearchPage() {
  return (
    <>
      <ResearchHero />

      <Section id="findings" n="01" eyebrow="Key findings" tint
        title="Twelve numbers worth knowing."
        lede="Published results on how AI text differs from human text, and on how well detectors tell them apart. Each card names its source; the full list is at the end of the page.">
        <StatGrid />
      </Section>

      <Section id="detectors" n="02" eyebrow="How AI detectors work"
        title="Four ways to guess who wrote it."
        lede="Every detector on the market leans on one or more of these families. Each measures something real, and each has a documented way to fail.">
        <Detectors />
      </Section>

      <Section id="differences" n="03" eyebrow="AI vs human" tint
        title="The measured differences."
        lede="The clearest gap isn't vocabulary. It's how the argument is put together, and whether a reader is left with anything to do.">
        <MeasuredDifferences />
      </Section>

      <Section id="method" n="04" eyebrow="How we benchmark"
        title="Measure the misses, not just the hits."
        lede="A detector that is right 95% of the time can still be wrong about most of the people it flags. Our method is built around false positives.">
        <MethodSteps />
        <div className="mt-5"><Benchmark /></div>
      </Section>

      <Section id="data-sheets" n="05" eyebrow="Data sheets" tint
        title="Take it to your next meeting."
        lede="Short PDFs that summarise each topic with full citations. In production now.">
        <DataSheets />
      </Section>

      <Section id="responsible-use" n="06" eyebrow="Responsible use"
        title="Built for writers. Not for cheating."
        lede="We sell to publishers, content teams and people writing in their own voice. Some uses are off the table, whatever plan you're on.">
        <ResponsibleUse />
      </Section>

      <section id="references" className="scroll-mt-16 pb-24 sm:pb-32">
        <div className="container-x">
          <div className="grid gap-6 border-t border-line pt-12 lg:grid-cols-[120px_minmax(0,1fr)]">
            <p className="font-mono text-[12px] text-muted">§ 07</p>
            <div>
              <h2 className="h-title">References</h2>
              <p className="mt-2 max-w-[640px] text-[14px] text-muted">Figures are quoted as published. Where a source reports a range or a platform&apos;s own claim, we say so.</p>
              <div className="mt-8"><References /></div>
            </div>
          </div>
        </div>
      </section>

      <QuietCta title="See the reasons, not just the score."
        body="Detect gives every sentence an AI-detector score and names any pattern it recognises in plain words." />
    </>
  );
}
