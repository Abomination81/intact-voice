"use client";
import { AnimatePresence, MotionConfig, motion } from "motion/react";
import { useState } from "react";
import { verdictFor } from "contract";
import { cn } from "@/lib/cn";
import { detectDoc, heat, heatBg, type ScoredSentence } from "@/components/home/detectContent";

const EASE = [0.22, 1, 0.36, 1] as const;

type Sample = { id: string; label: string; sentences: ScoredSentence[]; structure: boolean };
const SAMPLES: Sample[] = [
  { id: "ai", label: "AI draft", sentences: detectDoc, structure: true },
  { id: "polished", label: "AI-polished", structure: false,
    sentences: [
      { text: "Our support queue doubled after the pricing change, and most tickets asked the same question.", score: 0.34, calibrated: 0.18 },
      { text: "We wrote one help article that answered it and pinned it to the top of the chat widget.", score: 0.29, calibrated: 0.14 },
      { text: "This strategic approach not only streamlined our workflow but also significantly enhanced customer satisfaction.", score: 0.91, calibrated: 0.86, signal: "Inflation frame",
        why: "Claims a big effect in abstract words, with nothing the reader can check." },
      { text: "Tickets fell by about a third within two weeks.", score: 0.22, calibrated: 0.09 },
      { text: "Moving forward, we remain committed to leveraging proactive communication to deliver exceptional experiences.", score: 0.94, calibrated: 0.9, signal: "Hype vocabulary",
        why: "Words AI drafts overuse, like “leveraging” and “exceptional”. People skim past them." },
    ] },
  { id: "human", label: "Human", structure: false,
    sentences: [
      { text: "We lost our biggest customer in March.", score: 0.12, calibrated: 0.05 },
      { text: "Not to a competitor: they built it themselves, in six weeks, with two engineers.", score: 0.18, calibrated: 0.08 },
      { text: "I spent a weekend angry about it.", score: 0.09, calibrated: 0.04 },
      { text: "Then I read their changelog and realised they'd shipped the three features we kept pushing to next quarter.", score: 0.21, calibrated: 0.1 },
      { text: "So that's the roadmap now.", score: 0.07, calibrated: 0.03 },
    ] },
];

const verdictTone: Record<string, string> = {
  likely_human: "bg-[#E3F3EC] text-[#0A7A50]", mixed: "bg-[#FEF4E2] text-[#92560A]", likely_ai: "bg-[#FCEDE5] text-[#B03A0B]",
};
const verdictLabel: Record<string, string> = { likely_human: "Likely human", mixed: "Mixed", likely_ai: "Likely AI" };

/** First sentence worth explaining (a named signal or a reason), else the first. */
const firstFlag = (s: Sample) => Math.max(0, s.sentences.findIndex((x) => x.signal || x.why));

/** Sentence-level AI-detector scores on three samples, with the named signal and a plain reason for the selected sentence. */
export function DetectPlayground() {
  const [sid, setSid] = useState(SAMPLES[0].id);
  const sample = SAMPLES.find((s) => s.id === sid)!;
  const [sel, setSel] = useState(firstFlag(sample));
  const mean = sample.sentences.reduce((a, s) => a + s.score, 0) / sample.sentences.length;
  const overall = Math.min(0.99, mean + (sample.structure ? 0.2 : 0));
  const verdict = verdictFor(overall);
  const cur = sample.sentences[Math.min(sel, sample.sentences.length - 1)];
  const reason = cur.why ?? (cur.score < 0.5 ? "Reads in a normal human range. Nothing here needs fixing." : "No pattern named here. The score comes from the detectors.");

  const pick = (id: string) => { const s = SAMPLES.find((x) => x.id === id)!; setSid(id); setSel(firstFlag(s)); };

  return (
    <MotionConfig reducedMotion="user">
      <div className="overflow-hidden rounded-[24px] border border-line bg-white shadow-[var(--shadow-float)]">
        <div className="flex flex-col gap-4 border-b border-line p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
          <div className="flex w-fit gap-1 rounded-full bg-bg-subtle p-1" role="radiogroup" aria-label="Sample text">
            {SAMPLES.map((s) => (
              <button key={s.id} role="radio" aria-checked={sid === s.id} onClick={() => pick(s.id)}
                className={cn("relative rounded-full px-3 py-1.5 text-[13px] font-medium transition-colors sm:px-3.5", sid === s.id ? "text-ink" : "text-caption hover:text-ink")}>
                {sid === s.id && <motion.span layoutId="dp-sample" className="absolute inset-0 rounded-full bg-white ring-1 ring-line" transition={{ duration: 0.4, ease: EASE }} />}
                <span className="relative">{s.label}</span>
              </button>
            ))}
          </div>
          <div className="flex items-center gap-3">
            <span className="text-[13px] text-caption">AI-detector score</span>
            <span className="font-display text-[28px] leading-none font-extrabold tabular-nums" style={{ color: heat(overall) }}>{Math.round(overall * 100)}%</span>
            <span className={cn("rounded-full px-2 py-0.5 text-[12px] font-medium", verdictTone[verdict])}>{verdictLabel[verdict] ?? verdict}</span>
          </div>
        </div>

        <div className="grid lg:grid-cols-[minmax(0,1.35fr)_minmax(0,.65fr)]">
          <ul className="space-y-1 p-3 sm:p-5" aria-label="Sentences">
            {sample.sentences.map((s, i) => (
              <li key={`${sid}-${i}`}>
                <button onClick={() => setSel(i)} aria-pressed={sel === i}
                  className={cn("grid w-full grid-cols-[36px_1fr] items-start gap-3 rounded-xl p-1.5 text-left transition-colors", sel === i ? "ring-1 ring-line-strong" : "hover:bg-bg-subtle")}>
                  <span className="mt-[3px] rounded-md py-0.5 text-center font-mono text-[11px] font-medium tabular-nums text-white" style={{ backgroundColor: heat(s.score) }}>{Math.round(s.score * 100)}</span>
                  <span className="rounded-lg px-2 py-0.5 text-[14.5px] leading-[1.6] text-ink-2" style={{ backgroundColor: heatBg(s.score) }}>
                    {s.text}
                    {s.signal && <span className="ml-1.5 inline-flex translate-y-[-1px] rounded-full bg-ink px-2 py-[1px] align-middle text-[11px] font-medium text-white">{s.signal}</span>}
                  </span>
                </button>
              </li>
            ))}
          </ul>

          <div className="border-t border-line bg-bg-subtle p-5 sm:p-6 lg:border-t-0 lg:border-l">
            <p className="text-[12px] font-medium text-caption">Why this sentence scores {Math.round(cur.score * 100)}</p>
            <AnimatePresence mode="wait">
              <motion.div key={`${sid}-${sel}`} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -4 }} transition={{ duration: 0.3, ease: EASE }}>
                <p className="mt-3 font-display text-[19px] font-bold tracking-[-0.01em] text-ink">{cur.signal ?? (cur.score < 0.5 ? "No signal" : "No named signal")}</p>
                <p className="mt-2 text-[15px] leading-relaxed text-muted">{reason}</p>
              </motion.div>
            </AnimatePresence>
            <p className="mt-6 text-[12px] text-caption">Tap any sentence. Example scores on sample text.</p>
          </div>
        </div>
      </div>
    </MotionConfig>
  );
}
