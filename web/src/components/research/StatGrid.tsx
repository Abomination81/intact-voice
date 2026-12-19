"use client";
import { motion, useReducedMotion } from "motion/react";
import { ArrowRight, ShieldAlert } from "lucide-react";
import { CountUp } from "@/components/ui/CountUp";
import { Reveal } from "@/components/ui/Reveal";
import { DemoNote } from "@/components/ui/Section";
import { cn } from "@/lib/cn";
import { SourceLine, type SourceKey } from "./sources";

const EASE = [0.22, 1, 0.36, 1] as const;
const VIEW = { once: true, margin: "-60px" } as const;

function Card({ i, tag, src, dark, className, children }: {
  i: number; tag: string; src: SourceKey; dark?: boolean; className?: string; children: React.ReactNode;
}) {
  return (
    <Reveal delay={(i % 3) * 0.06} className={cn("h-full", className)}>
      <article className={cn(
        "group relative flex h-full flex-col rounded-[24px] p-6 transition-shadow duration-500 sm:p-7",
        dark ? "bg-night text-night-ink ring-1 ring-white/10" : "border border-line bg-white",
      )}>
        <header className="flex items-center justify-between">
          <span className={cn("font-mono text-[11.5px] tabular-nums", dark ? "text-night-muted" : "text-muted")}>{String(i).padStart(2, "0")}</span>
          <span className={cn("rounded-full px-2.5 py-0.5 text-[11.5px] font-medium", dark ? "bg-white/8 text-night-muted ring-1 ring-inset ring-white/10" : "bg-bg-subtle text-ink-2 hairline")}>{tag}</span>
        </header>
        <div className="mt-6 flex flex-1 flex-col">{children}</div>
        <div className={cn("mt-6 border-t pt-3", dark ? "border-white/10" : "border-line")}>
          <SourceLine k={src} dark={dark} />
        </div>
      </article>
    </Reveal>
  );
}

const Big = ({ children, className }: { children: React.ReactNode; className?: string }) => (
  <p className={cn("font-display text-[52px] leading-[0.95] font-semibold tracking-[-0.045em] tabular-nums sm:text-[60px]", className)}>{children}</p>
);
const Caption = ({ children, dark }: { children: React.ReactNode; dark?: boolean }) => (
  <p className={cn("mt-3 max-w-[460px] text-[15px] leading-relaxed", dark ? "text-night-muted" : "text-muted")}>{children}</p>
);

/** "Before → after one paraphrase pass" bars: the second bar collapses from the first value to the second. */
function Drop({ from, to, labels = ["Before", "After one paraphrase pass"], decimals = 1 }: { from: number; to: number; labels?: [string, string]; decimals?: number }) {
  const reduce = useReducedMotion();
  return (
    <div className="mt-auto space-y-2.5 pt-6">
      {[from, to].map((v, i) => (
        <div key={i}>
          <div className="flex justify-between text-[12px] text-muted"><span>{labels[i]}</span><span className="tabular-nums">{v.toFixed(decimals)}%</span></div>
          <div className="mt-1 h-2 overflow-hidden rounded-full bg-black/[.05]">
            <motion.div className={cn("h-full rounded-full", i === 0 ? "bg-ink/80" : "bg-ai")}
              initial={reduce ? false : { width: i === 0 ? "0%" : `${from}%` }} whileInView={{ width: `${Math.max(v, 1.2)}%` }} viewport={VIEW}
              transition={{ duration: i === 0 ? 0.9 : 1.3, delay: i === 0 ? 0.1 : 0.9, ease: EASE }} />
          </div>
        </div>
      ))}
    </div>
  );
}

function DropFigure({ from, to, decimals = 1 }: { from: number; to: number; decimals?: number }) {
  return (
    <p className="flex flex-wrap items-baseline gap-x-2 font-display text-[40px] leading-none font-semibold tracking-[-0.04em] tabular-nums sm:text-[44px]">
      <span className="text-muted/70"><CountUp to={from} decimals={decimals} suffix="%" /></span>
      <ArrowRight className="size-6 self-center text-line-strong" strokeWidth={2} />
      <span className="text-ai"><CountUp to={to} decimals={decimals} suffix="%" duration={2.2} /></span>
    </p>
  );
}

function Waffle({ value }: { value: number }) {
  const reduce = useReducedMotion();
  return (
    <div className="mt-auto grid grid-cols-20 gap-[3px] pt-6" aria-hidden>
      {Array.from({ length: 100 }, (_, i) => (
        <motion.span key={i} className={cn("aspect-square rounded-[2px]", i < value ? "bg-ai" : "bg-black/[.06]")}
          initial={reduce ? false : { opacity: 0, scale: 0.4 }} whileInView={{ opacity: 1, scale: 1 }} viewport={VIEW}
          transition={{ duration: 0.35, delay: (i % 20) * 0.015 + Math.floor(i / 20) * 0.06 }} />
      ))}
    </div>
  );
}

function Pair({ values, labels, colors = ["bg-human", "bg-ai"] }: { values: [number, number]; labels: [string, string]; colors?: [string, string] }) {
  const max = Math.max(...values);
  return (
    <div className="mt-auto flex items-end gap-3 pt-6" aria-hidden>
      {values.map((v, i) => (
        <div key={i} className="flex flex-1 flex-col gap-1.5">
          <div className="relative h-24 rounded-lg bg-black/[.04]">
            <motion.div className={cn("absolute inset-x-0 bottom-0 rounded-lg", colors[i])}
              initial={{ height: 0 }} whileInView={{ height: `${Math.max(4, (v / max) * 100)}%` }} viewport={VIEW}
              transition={{ duration: 1.1, delay: 0.2 + i * 0.2, ease: EASE }} />
          </div>
          <span className="text-[11.5px] text-muted">{labels[i]}</span>
        </div>
      ))}
    </div>
  );
}

function ReadersPlot() {
  const rows = [
    { label: "Heavy AI users", hit: 92.7, fp: 4.0 },
    { label: "Everyone else", hit: 56.7, fp: 51.7 },
  ];
  return (
    <div className="mt-auto pt-8">
      <div className="relative">
        <div className="absolute inset-y-0 left-1/2 border-l border-dashed border-white/20" aria-hidden />
        <span className="absolute -top-5 left-1/2 -translate-x-1/2 text-[10.5px] uppercase tracking-wider text-night-muted">Chance</span>
        {rows.map((r, i) => (
          <div key={r.label} className="relative mb-5 last:mb-0">
            <p className="mb-2 text-[12px] text-night-muted">{r.label}</p>
            <div className="relative h-2 rounded-full bg-white/[.06]">
              <motion.span className="absolute top-1/2 h-px bg-white/25" style={{ left: `${Math.min(r.fp, r.hit)}%`, width: `${Math.abs(r.hit - r.fp)}%` }}
                initial={{ scaleX: 0 }} whileInView={{ scaleX: 1 }} viewport={VIEW} transition={{ duration: 0.8, delay: 0.5 + i * 0.2 }} />
              <motion.span className="absolute top-1/2 size-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-ai ring-4 ring-night"
                initial={{ left: "50%", opacity: 0 }} whileInView={{ left: `${r.fp}%`, opacity: 1 }} viewport={VIEW} transition={{ duration: 1.1, delay: 0.3 + i * 0.2, ease: EASE }} />
              <motion.span className="absolute top-1/2 size-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-[#5ea0ff] ring-4 ring-night"
                initial={{ left: "50%", opacity: 0 }} whileInView={{ left: `${r.hit}%`, opacity: 1 }} viewport={VIEW} transition={{ duration: 1.1, delay: 0.3 + i * 0.2, ease: EASE }} />
            </div>
          </div>
        ))}
        <div className="mt-3 flex justify-between font-mono text-[10.5px] text-night-muted"><span>0%</span><span>100%</span></div>
      </div>
      <div className="mt-4 flex flex-wrap gap-4 text-[12px] text-night-muted">
        <span className="inline-flex items-center gap-1.5"><span className="size-2 rounded-full bg-[#5ea0ff]" /> AI articles caught</span>
        <span className="inline-flex items-center gap-1.5"><span className="size-2 rounded-full bg-ai" /> Human articles wrongly flagged</span>
      </div>
    </div>
  );
}

function RangeBar({ lo, hi }: { lo: number; hi: number }) {
  return (
    <div className="mt-auto pt-8">
      <div className="relative h-2 rounded-full bg-black/[.05]">
        <motion.div className="absolute inset-y-0 rounded-full bg-ai" style={{ left: `${lo}%`, width: `${hi - lo}%` }}
          initial={{ scaleX: 0, opacity: 0 }} whileInView={{ scaleX: 1, opacity: 1 }} viewport={VIEW} transition={{ duration: 1, delay: 0.2, ease: EASE }} />
        {[lo, hi].map((v) => (
          <span key={v} className="absolute -top-6 -translate-x-1/2 font-mono text-[11px] text-ink-2" style={{ left: `${v}%` }}>{v}%</span>
        ))}
      </div>
      <div className="mt-2 flex justify-between font-mono text-[10.5px] text-muted"><span>0%</span><span>human texts flagged</span><span>100%</span></div>
    </div>
  );
}

function StructureBars() {
  return (
    <div className="mt-auto space-y-3 pt-8">
      {[{ l: "Original posts", v: 97.0 }, { l: "After the AI rewords its own posts", v: 96.1 }].map((r, i) => (
        <div key={r.l}>
          <div className="flex justify-between text-[12px] text-muted"><span>{r.l}</span><span className="tabular-nums text-ink-2">{r.v.toFixed(1)}</span></div>
          <div className="mt-1 h-2.5 overflow-hidden rounded-full bg-black/[.05]">
            <motion.div className="h-full rounded-full bg-ink" initial={{ width: 0 }} whileInView={{ width: `${r.v}%` }} viewport={VIEW}
              transition={{ duration: 1.3, delay: 0.2 + i * 0.15, ease: EASE }} />
          </div>
        </div>
      ))}
      <p className="pt-1 text-[12px] text-muted">Macro-F1, 0–100. Rewording barely moves it.</p>
    </div>
  );
}

function FidelityDiff() {
  return (
    <div className="grid gap-3 md:grid-cols-[1fr_auto_1fr] md:items-center">
      <div className="rounded-2xl bg-bg-subtle p-4 hairline">
        <p className="font-mono text-[10.5px] uppercase tracking-wider text-muted">Source</p>
        <p className="mt-2 text-[15px] leading-relaxed text-ink-2">Returns are accepted within <mark className="rounded bg-human/15 px-1 text-[#0A7A50]">14 days</mark> of delivery.</p>
      </div>
      <ArrowRight className="mx-auto size-5 rotate-90 text-line-strong md:rotate-0" />
      <div className="relative rounded-2xl bg-white p-4 ring-1 ring-ai/40">
        <p className="font-mono text-[10.5px] uppercase tracking-wider text-muted">Humanizer output</p>
        <p className="mt-2 text-[15px] leading-relaxed text-ink-2">
          We accept returns within{" "}
          <span className="relative mx-0.5 inline-block">
            <mark className="rounded bg-ai/12 px-1 text-[#B03A0B]">14 weeks</mark>
            <motion.span className="pointer-events-none absolute -inset-y-0.5 -inset-x-0.5 rounded-md ring-2 ring-ai" initial={{ opacity: 0, scale: 1.4 }} whileInView={{ opacity: 1, scale: 1 }} viewport={VIEW} transition={{ duration: 0.6, delay: 0.6, ease: EASE }} />
          </span>{" "}of delivery.
        </p>
        <motion.p initial={{ opacity: 0, y: 6 }} whileInView={{ opacity: 1, y: 0 }} viewport={VIEW} transition={{ duration: 0.5, delay: 1 }}
          className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-ai/10 px-2.5 py-1 text-[12px] font-medium text-[#B03A0B]">
          <ShieldAlert className="size-3.5" strokeWidth={2} /> Fact changed · a fact check would block this
        </motion.p>
      </div>
    </div>
  );
}

export function StatGrid() {
  return (
    <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-12 lg:gap-5">
      <Card i={1} tag="Structure" src="slopshape" className="md:col-span-2 lg:col-span-6">
        <Big><CountUp to={97.0} decimals={1} /><span className="ml-2 text-[22px] font-medium tracking-[-0.01em] text-muted">macro-F1</span></Big>
        <Caption>Structure alone, with no word choice at all, separates AI from human B2B blog posts. After the AI rewords its own posts, it still scores 96.1.</Caption>
        <StructureBars />
      </Card>

      <Card i={2} tag="Readers" src="russell" dark className="md:col-span-2 lg:col-span-6">
        <Big className="text-night-ink"><CountUp to={92.7} decimals={1} suffix="%" /></Big>
        <Caption dark>Readers who use AI heavily caught AI articles 92.7% of the time, with 4.0% false positives. Everyone else was at chance: 56.7% caught, 51.7% false positives.</Caption>
        <ReadersPlot />
      </Card>

      <Card i={3} tag="Bias" src="liang" className="lg:col-span-4">
        <Big className="text-ai"><CountUp to={61} suffix="%" /></Big>
        <Caption>of essays by non-native English writers were flagged as AI by perplexity-based detectors.</Caption>
        <Waffle value={61} />
      </Card>

      <Card i={4} tag="Paraphrase" src="krishna" className="lg:col-span-4">
        <DropFigure from={70.3} to={4.6} />
        <Caption>DetectGPT&apos;s detection rate at 1% false positives, before and after one paraphrase pass.</Caption>
        <Drop from={70.3} to={4.6} />
      </Card>

      <Card i={5} tag="Watermarks" src="damage" className="lg:col-span-4">
        <DropFigure from={66.5} to={1.5} />
        <Caption>Detection of a text watermark (SynthID) before and after one paraphrase pass.</Caption>
        <Drop from={66.5} to={1.5} />
      </Card>

      <Card i={6} tag="Polishing" src="saha" className="lg:col-span-4">
        <Big><span className="text-muted/70">43–</span><CountUp to={65} suffix="%" /></Big>
        <Caption>of human-written texts were flagged by leading detectors after “extremely minor” AI polishing.</Caption>
        <RangeBar lo={43} hi={65} />
      </Card>

      <Card i={7} tag="Fine-tuning" src="chakrabarty" className="lg:col-span-4">
        <DropFigure from={97} to={3} decimals={0} />
        <Caption>A leading detector&apos;s flag rate, before and after per-author fine-tuning.</Caption>
        <Drop from={97} to={3} decimals={0} labels={["Before", "After per-author fine-tuning"]} />
      </Card>

      <Card i={8} tag="Grammar" src="reinhart" className="lg:col-span-4">
        <Big><CountUp to={5.3} decimals={1} suffix="×" /></Big>
        <Caption>GPT-4o uses trailing “-ing” analysis clauses (“…, highlighting the need for…”) at 5.3 times the human rate.</Caption>
        <Pair values={[1, 5.3]} labels={["Human rate", "GPT-4o"]} />
      </Card>

      <Card i={9} tag="Vocabulary" src="kobak" className="lg:col-span-4">
        <Big><CountUp to={28} suffix="×" /></Big>
        <Caption>“Delves” appeared at 28 times its expected rate in 2024 PubMed abstracts.</Caption>
        <Pair values={[1, 28]} labels={["Expected rate", "2024 abstracts"]} />
      </Card>

      <Card i={10} tag="Platforms" src="linkedin" className="lg:col-span-4">
        <Big><span className="text-muted/70">~</span><CountUp to={40} suffix="%" /></Big>
        <Caption>fewer views for posts flagged with LinkedIn&apos;s “seems like AI slop” report, according to LinkedIn. The report launched 30 Jul 2026.</Caption>
        <Pair values={[100, 60]} labels={["Unflagged", "Flagged, ~40% fewer views"]} colors={["bg-ink/80", "bg-ai"]} />
      </Card>

      <Card i={11} tag="Regulation" src="euact" className="md:col-span-2 lg:col-span-4">
        <Big className="text-[44px] sm:text-[48px]">2 Aug 2026</Big>
        <Caption>EU AI Act Article 50 transparency duties for AI-generated content start to apply.</Caption>
        <Timeline />
      </Card>

      <Card i={12} tag="Fidelity" src="lab" className="md:col-span-2 lg:col-span-12">
        <div className="grid gap-8 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.4fr)] lg:items-center">
          <div>
            <Big className="text-[40px] sm:text-[48px]">“14 days” <span className="text-line-strong">→</span> <span className="text-ai">“14 weeks”</span></Big>
            <Caption>A rewriting tool can quietly change a duration like this. Rewording is cheap; changing a fact is expensive. That&apos;s why every rewrite here is checked against its source.</Caption>
          </div>
          <div>
            <FidelityDiff />
            <DemoNote className="mt-3">Example sentence, for illustration</DemoNote>
          </div>
        </div>
      </Card>
    </div>
  );
}

function Timeline() {
  const marks = [{ l: "2 Aug", t: "Article 50 applies", p: 58, hot: true }, { l: "4 Oct", t: "Today", p: 76 }];
  return (
    <div className="mt-auto pt-10" aria-hidden>
      <div className="relative h-px bg-line-strong">
        <motion.div className="absolute inset-y-0 left-0 bg-accent" initial={{ width: 0 }} whileInView={{ width: "76%" }} viewport={VIEW} transition={{ duration: 1.4, ease: EASE }} />
        {marks.map((m) => (
          <div key={m.l} className="absolute top-0" style={{ left: `${m.p}%` }}>
            <span className={cn("absolute left-0 top-0 block -translate-x-1/2 -translate-y-1/2 rounded-full", m.hot ? "size-3 bg-accent ring-4 ring-accent/20" : "size-2 bg-ink-2")} />
            <p className={cn("absolute top-3 left-0 -translate-x-1/2 whitespace-nowrap text-center text-[11px]", m.hot ? "font-medium text-ink" : "text-muted")}>{m.l}<span className="block text-[10.5px] font-normal text-muted">{m.t}</span></p>
          </div>
        ))}
      </div>
      <div className="mt-11 flex justify-between font-mono text-[10.5px] text-muted"><span>Jan 2026</span><span>Dec 2026</span></div>
    </div>
  );
}
