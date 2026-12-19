"use client";
import { AnimatePresence, motion, useInView } from "motion/react";
import { useRef, useState } from "react";
import { Sigma, Fingerprint, KeyRound, ListTree, TriangleAlert, CircleCheck, ArrowUpRight } from "lucide-react";
import { cn } from "@/lib/cn";
import { ClassifierDiagram, PerplexityDiagram, StructureDiagram, WatermarkDiagram } from "./DetectorDiagrams";
import { Ref, type SourceKey } from "./sources";

const EASE = [0.22, 1, 0.36, 1] as const;

type Point = { fig: string; text: string; k?: SourceKey; good?: boolean };
const families: {
  id: string; name: string; sub: string; icon: typeof Sigma; Diagram: () => React.ReactElement;
  measures: string; points: Point[]; take: string;
}[] = [
  {
    id: "statistical", name: "Statistical", sub: "Predictability (perplexity)", icon: Sigma, Diagram: PerplexityDiagram,
    measures: "How predictable each word is to a language model. When nearly every next word is the obvious one, the text reads as machine-made.",
    points: [
      { fig: "61%", text: "of essays by non-native English writers flagged as AI. Careful, plain prose is predictable too.", k: "liang" },
      { fig: "70.3% → 4.6%", text: "DetectGPT's detection rate at 1% false positives after one paraphrase pass.", k: "krishna" },
    ],
    take: "We treat predictability as one weak signal, never as a verdict on its own.",
  },
  {
    id: "classifier", name: "Trained classifiers", sub: "Default-assistant fingerprint", icon: Fingerprint, Diagram: ClassifierDiagram,
    measures: "A model trained on labelled examples learns what a chatbot's default voice looks like: its stock phrases, hedges and rhythm.",
    points: [
      { fig: "97% → 3%", text: "a leading detector's flag rate after per-author fine-tuning. Move off the default voice and the fingerprint fades.", k: "chakrabarty" },
      { fig: "43–65%", text: "of human texts flagged after “extremely minor” AI polishing.", k: "saha" },
    ],
    take: "We show which habits fired in which sentence, so a person can check the call.",
  },
  {
    id: "watermark", name: "Watermarks", sub: "Keyed token patterns", icon: KeyRound, Diagram: WatermarkDiagram,
    measures: "The generating model quietly favours words from a secret list. Whoever holds the key can test whether a text carries that bias.",
    points: [
      { fig: "66.5% → 1.5%", text: "SynthID watermark detection after one paraphrase pass.", k: "damage" },
      { fig: "Key-bound", text: "A watermark only exists if the generator added one, and only the key holder can check for it." },
    ],
    take: "Useful provenance when it's there. Its absence proves nothing about who wrote a text.",
  },
  {
    id: "structure", name: "Structure", sub: "How the argument is organised", icon: ListTree, Diagram: StructureDiagram,
    measures: "Not words but shape: a thesis announced up front, an old-versus-new frame, a summary section, a close that repeats the opening, nothing for the reader to do next.",
    points: [
      { fig: "96.1", text: "macro-F1 after the AI rewords its own posts (97.0 before). Paraphrase doesn't change the outline.", k: "slopshape", good: true },
      { fig: "51%", text: "of human posts also announce their thesis up front. Any one pattern is normal; the combination is what's telling.", k: "sitefire" },
    ],
    take: "Structure findings quote the words that show the pattern, when there are any, alongside phrase and rhythm signals.",
  },
];

export function Detectors() {
  const [active, setActive] = useState(0);
  const ref = useRef<HTMLDivElement>(null);
  const inView = useInView(ref, { once: true, margin: "-120px" });
  const f = families[active];

  return (
    <div ref={ref} className="grid gap-4 lg:grid-cols-[300px_minmax(0,1fr)] lg:gap-5">
      <div role="tablist" aria-label="Detector families" aria-orientation="vertical" className="grid grid-cols-2 gap-2 lg:grid-cols-1 lg:content-start">
        {families.map((fam, i) => {
          const on = i === active;
          const Icon = fam.icon;
          return (
            <button key={fam.id} role="tab" id={`tab-${fam.id}`} aria-selected={on} aria-controls={`panel-${fam.id}`} type="button"
              onClick={() => setActive(i)}
              className={cn("group relative isolate rounded-2xl p-3.5 text-left transition-colors duration-300 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent sm:p-4", !on && "hover:bg-bg-subtle")}>
              {on && <motion.span layoutId="det-tab" className="absolute inset-0 -z-10 rounded-2xl bg-white shadow-[var(--shadow-card)] ring-1 ring-line" transition={{ type: "spring", stiffness: 380, damping: 34 }} />}
              <div className="flex items-start gap-3">
                <span className={cn("grid size-9 shrink-0 place-items-center rounded-xl transition-colors duration-300", on ? "bg-ink text-white" : "bg-bg-subtle text-ink-2 hairline")}>
                  <Icon className="size-[18px]" strokeWidth={1.75} />
                </span>
                <div className="min-w-0">
                  <p className="font-mono text-[10.5px] text-muted">0{i + 1}</p>
                  <p className={cn("text-[14.5px] font-medium leading-tight", on ? "text-ink" : "text-ink-2")}>{fam.name}</p>
                  <p className="mt-0.5 hidden text-[12.5px] leading-snug text-muted sm:block">{fam.sub}</p>
                </div>
              </div>
            </button>
          );
        })}
      </div>

      <div className="relative overflow-hidden rounded-[28px] bg-white shadow-[var(--shadow-card)] hairline">
        <AnimatePresence mode="wait" initial={false}>
          <motion.div key={f.id} role="tabpanel" id={`panel-${f.id}`} aria-labelledby={`tab-${f.id}`}
            initial={{ opacity: 0, y: 12, filter: "blur(4px)" }} animate={{ opacity: 1, y: 0, filter: "blur(0px)" }} exit={{ opacity: 0, y: -8, filter: "blur(4px)" }}
            transition={{ duration: 0.45, ease: EASE }}>
            <div className="relative border-b border-line bg-bg-subtle/70 px-4 pt-8 pb-6 sm:px-8">
              <div className="relative flex items-center justify-between gap-3">
                <p className="font-mono text-[11px] uppercase tracking-[0.12em] text-muted">Fig. 2.{active + 1} · {f.name}</p>
                <p className="text-[11.5px] text-muted">Schematic, not to scale</p>
              </div>
              <div className="relative mt-5 min-h-[200px]">{inView && <f.Diagram />}</div>
            </div>
            <div className="grid gap-8 p-6 sm:p-8 md:grid-cols-2">
              <div>
                <p className="text-[12px] font-medium uppercase tracking-[0.1em] text-muted">What it measures</p>
                <p className="mt-3 text-[16px] leading-relaxed text-ink-2">{f.measures}</p>
                <p className="mt-6 flex gap-2 rounded-2xl bg-accent-soft/60 p-4 text-[14px] leading-relaxed text-accent-ink">
                  <ArrowUpRight className="mt-0.5 size-4 shrink-0" strokeWidth={2} />
                  <span>{f.take}</span>
                </p>
              </div>
              <div>
                <p className="text-[12px] font-medium uppercase tracking-[0.1em] text-muted">Where it holds and where it breaks</p>
                <ul className="mt-3 space-y-4">
                  {f.points.map((p, i) => (
                    <motion.li key={p.fig} initial={{ opacity: 0, x: 10 }} animate={{ opacity: 1, x: 0 }} transition={{ duration: 0.5, delay: 0.15 + i * 0.1, ease: EASE }}
                      className="flex gap-3">
                      <span className={cn("mt-1 grid size-6 shrink-0 place-items-center rounded-full", p.good ? "bg-human/12 text-human" : "bg-ai/10 text-ai")}>
                        {p.good ? <CircleCheck className="size-3.5" strokeWidth={2} /> : <TriangleAlert className="size-3.5" strokeWidth={2} />}
                      </span>
                      <div>
                        <p className="font-display text-[24px] leading-tight font-semibold tracking-[-0.025em] tabular-nums">{p.fig}{p.k && <Ref k={p.k} />}</p>
                        <p className="mt-1 text-[14px] leading-relaxed text-muted">{p.text}</p>
                      </div>
                    </motion.li>
                  ))}
                </ul>
              </div>
            </div>
          </motion.div>
        </AnimatePresence>
      </div>
    </div>
  );
}
