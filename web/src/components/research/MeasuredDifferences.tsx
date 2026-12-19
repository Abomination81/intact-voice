"use client";
import { motion, useReducedMotion } from "motion/react";
import { CountUp } from "@/components/ui/CountUp";
import { Reveal } from "@/components/ui/Reveal";
import { DemoNote } from "@/components/ui/Section";
import { cn } from "@/lib/cn";
import { Ref, SourceLine } from "./sources";

const EASE = [0.22, 1, 0.36, 1] as const;
const VIEW = { once: true, margin: "-60px" } as const;

const patterns = [
  { label: "No way for the reader to act", ai: 97, human: 38 },
  { label: "Thesis announced up front", ai: 93, human: 51 },
  { label: "Summary section", ai: 88, human: 27 },
  { label: "Close restates the thesis", ai: 77, human: 12 },
  { label: "Old-versus-new framing", ai: 76, human: 26 },
];

export function MeasuredDifferences() {
  return (
    <div className="space-y-4 lg:space-y-5">
      {/* Table 1: structure patterns */}
      <Reveal>
        <div className="rounded-[28px] bg-white p-6 shadow-[var(--shadow-card)] hairline sm:p-8">
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
            <div>
              <p className="font-mono text-[11px] uppercase tracking-[0.12em] text-muted">Table 1 · Structure</p>
              <h3 className="mt-2 text-[22px] font-semibold tracking-[-0.02em]">Share of B2B posts showing each pattern<Ref k="sitefire" /></h3>
            </div>
            <div className="flex gap-4 text-[12.5px] text-muted">
              <span className="inline-flex items-center gap-1.5"><span className="size-2.5 rounded-[3px] bg-ai" /> AI posts</span>
              <span className="inline-flex items-center gap-1.5"><span className="size-2.5 rounded-[3px] bg-human" /> Human posts</span>
            </div>
          </div>

          <div className="mt-8 hidden grid-cols-[minmax(0,1.1fr)_minmax(0,2fr)_5.5rem] gap-6 border-b border-line pb-2 text-[11.5px] uppercase tracking-[0.08em] text-muted md:grid">
            <span>Pattern</span><span>Share of posts</span><span className="text-right">AI ÷ human</span>
          </div>
          <ul>
            {patterns.map((p, i) => (
              <li key={p.label} className="grid gap-x-6 gap-y-3 border-b border-line py-5 last:border-0 md:grid-cols-[minmax(0,1.1fr)_minmax(0,2fr)_5.5rem] md:items-center">
                <div className="flex items-baseline justify-between gap-3 md:block">
                  <p className="text-[15px] font-medium text-ink">{p.label}</p>
                  <p className="font-display text-[18px] font-semibold tabular-nums text-ink md:hidden">{(p.ai / p.human).toFixed(1)}×</p>
                </div>
                <div className="space-y-1.5">
                  <Bar value={p.ai} color="bg-ai" delay={i * 0.08} />
                  <Bar value={p.human} color="bg-human" delay={i * 0.08 + 0.12} />
                </div>
                <p className="hidden text-right font-display text-[22px] font-semibold tracking-[-0.02em] tabular-nums md:block">
                  <CountUp to={p.ai / p.human} decimals={1} suffix="×" />
                </p>
              </li>
            ))}
          </ul>
          <SourceLine k="sitefire" className="mt-4" />
        </div>
      </Reveal>

      {/* Table 2: phrase habits (cited) */}
      <div className="grid gap-4 md:grid-cols-2 lg:gap-5">
        <Reveal className="h-full">
          <Habit title="Trailing “-ing” analysis clauses" fig={5.3} decimals={1} src="reinhart" n="Table 2a · Grammar"
            example={<>Revenue rose 12% in Q3<span className="rounded bg-ai/10 px-0.5 text-[#B03A0B]">, highlighting the strength of the new strategy</span>.</>}
            note="GPT-4o, relative to the human rate." />
        </Reveal>
        <Reveal delay={0.06} className="h-full">
          <Habit title="“Delves”" fig={28} decimals={0} src="kobak" n="Table 2b · Vocabulary"
            example={<>This review <span className="rounded bg-ai/10 px-0.5 text-[#B03A0B]">delves</span> into the mechanisms underlying…</>}
            note="2024 PubMed abstracts, relative to the expected rate." />
        </Reveal>
      </div>

      {/* Table 3: rhythm, range, specifics (illustrative shapes) */}
      <Reveal>
        <div className="rounded-[28px] bg-bg-subtle p-6 hairline sm:p-8">
          <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
            <div>
              <p className="font-mono text-[11px] uppercase tracking-[0.12em] text-muted">Table 3 · Rhythm, range and specifics</p>
              <h3 className="mt-2 text-[22px] font-semibold tracking-[-0.02em]">What a reader feels before they can name it</h3>
            </div>
            <DemoNote>Illustration, not measured data</DemoNote>
          </div>
          <div className="mt-8 grid gap-4 lg:grid-cols-3">
            <MiniPanel title="Sentence-length spread" body="Default model prose keeps sentences in a narrow band. People swing from four words to forty.">
              <Strip />
            </MiniPanel>
            <MiniPanel title="Emotional range" body="Default model prose stays level and upbeat. People get annoyed, wry, unsure, then certain.">
              <Range />
            </MiniPanel>
            <MiniPanel title="Specifics" body="Default model prose generalises. People name the client, the date, the number, the street.">
              <Specifics />
            </MiniPanel>
          </div>
        </div>
      </Reveal>
    </div>
  );
}

function Bar({ value, color, delay }: { value: number; color: string; delay: number }) {
  const reduce = useReducedMotion();
  return (
    <div className="flex items-center gap-3">
      <div className="h-3 flex-1 overflow-hidden rounded-full bg-black/[.05]">
        <motion.div className={cn("h-full rounded-full", color)} initial={reduce ? false : { width: 0 }} whileInView={{ width: `${value}%` }} viewport={VIEW}
          transition={{ duration: 1.1, delay, ease: EASE }} />
      </div>
      <span className="w-10 text-right text-[13px] font-medium tabular-nums text-ink-2">{value}%</span>
    </div>
  );
}

function Habit({ title, fig, decimals, src, n, example, note }: {
  title: string; fig: number; decimals: number; src: "reinhart" | "kobak"; n: string; example: React.ReactNode; note: string;
}) {
  return (
    <div className="flex h-full flex-col rounded-[28px] bg-white p-6 shadow-[var(--shadow-card)] hairline sm:p-8">
      <p className="font-mono text-[11px] uppercase tracking-[0.12em] text-muted">{n}</p>
      <div className="mt-4 flex items-end justify-between gap-4">
        <h3 className="text-[18px] font-semibold tracking-[-0.01em]">{title}</h3>
        <p className="font-display text-[44px] leading-none font-semibold tracking-[-0.04em] text-ai tabular-nums"><CountUp to={fig} decimals={decimals} suffix="×" /></p>
      </div>
      <p className="mt-1 text-[13px] text-muted">{note}</p>
      <blockquote className="mt-6 rounded-2xl bg-bg-subtle p-4 text-[15px] leading-relaxed text-ink-2">
        {example}
        <span className="mt-2 block text-[11px] text-muted">Example sentence, for illustration</span>
      </blockquote>
      <SourceLine k={src} className="mt-auto pt-5" />
    </div>
  );
}

function MiniPanel({ title, body, children }: { title: string; body: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col rounded-2xl bg-white p-5 hairline">
      <p className="text-[15px] font-semibold">{title}</p>
      <p className="mt-1 text-[13.5px] leading-relaxed text-muted">{body}</p>
      <div className="mt-5">{children}</div>
    </div>
  );
}

const aiLens = [16, 18, 17, 19, 15, 18, 20, 17, 16, 19, 18, 17];
const huLens = [4, 22, 9, 31, 14, 6, 38, 12, 19, 7, 26, 11];

function Strip() {
  return (
    <svg viewBox="0 0 260 92" className="w-full" role="img" aria-label="Illustrative sentence lengths: AI sentences cluster between 15 and 20 words; human sentences range from 4 to 38.">
      {[{ y: 26, lens: aiLens, c: "var(--ai)", l: "AI" }, { y: 66, lens: huLens, c: "var(--human)", l: "Human" }].map((r, ri) => (
        <g key={r.l}>
          <text x={0} y={r.y + 4} fontSize={10.5} fill="var(--muted)">{r.l}</text>
          <line x1={44} x2={256} y1={r.y} y2={r.y} stroke="var(--line)" />
          {r.lens.map((v, i) => (
            <motion.circle key={i} cy={r.y} r={4.5} fill={r.c} fillOpacity={0.75}
              initial={{ cx: 44 + 17 * 5.3, opacity: 0 }} whileInView={{ cx: 44 + v * 5.3, opacity: 1 }} viewport={VIEW}
              transition={{ duration: 0.9, delay: ri * 0.2 + i * 0.03, ease: EASE }} />
          ))}
        </g>
      ))}
      <text x={44} y={90} fontSize={9.5} fill="var(--muted)">0</text>
      <text x={256} y={90} fontSize={9.5} fill="var(--muted)" textAnchor="end">40 words</text>
    </svg>
  );
}

function Range() {
  const ai = "M0,40 C20,38 40,36 60,38 S100,40 120,37 S160,36 180,38 S220,39 260,37";
  const hu = "M0,44 C20,20 40,62 60,30 S100,70 120,22 S160,58 180,14 S220,66 260,34";
  return (
    <svg viewBox="0 0 260 92" className="w-full" role="img" aria-label="Illustrative tone over a text: a flat line for AI, a varied line for a human writer.">
      <line x1={0} x2={260} y1={40} y2={40} stroke="var(--line)" strokeDasharray="3 4" />
      <motion.path d={hu} fill="none" stroke="var(--human)" strokeWidth={2} strokeLinecap="round" initial={{ pathLength: 0 }} whileInView={{ pathLength: 1 }} viewport={VIEW} transition={{ duration: 1.6, ease: EASE, delay: 0.2 }} />
      <motion.path d={ai} fill="none" stroke="var(--ai)" strokeWidth={2} strokeLinecap="round" initial={{ pathLength: 0 }} whileInView={{ pathLength: 1 }} viewport={VIEW} transition={{ duration: 1.6, ease: EASE }} />
      <text x={0} y={90} fontSize={9.5} fill="var(--muted)">start of text</text>
      <text x={260} y={90} fontSize={9.5} fill="var(--muted)" textAnchor="end">end</text>
    </svg>
  );
}

function Specifics() {
  const ai = ["a client", "recently", "significant growth", "many teams"];
  const hu = ["the Leeds office", "3 March", "£41,200", "invoice #2291"];
  return (
    <div className="grid grid-cols-2 gap-3 text-[12.5px]">
      {[{ l: "AI", items: ai, cls: "bg-ai/8 text-[#B03A0B]" }, { l: "Human", items: hu, cls: "bg-human/10 text-[#0A7A50]" }].map((c, ci) => (
        <div key={c.l}>
          <p className="mb-2 text-[10.5px] uppercase tracking-wider text-muted">{c.l}</p>
          <ul className="space-y-1.5">
            {c.items.map((t, i) => (
              <motion.li key={t} className={cn("truncate rounded-lg px-2 py-1", c.cls)} initial={{ opacity: 0, y: 6 }} whileInView={{ opacity: 1, y: 0 }} viewport={VIEW}
                transition={{ duration: 0.5, delay: ci * 0.15 + i * 0.06 }}>{t}</motion.li>
            ))}
          </ul>
        </div>
      ))}
    </div>
  );
}
