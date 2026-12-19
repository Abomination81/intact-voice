"use client";
import { motion, useInView, useReducedMotion } from "motion/react";
import { useRef } from "react";
import { Database, UserCheck, ShieldCheck, FileWarning, Check } from "lucide-react";
import { Reveal } from "@/components/ui/Reveal";

const EASE = [0.22, 1, 0.36, 1] as const;

const steps = [
  { icon: Database, title: "Held-out human corpus", body: "Writing we never train on: native and non-native authors, lightly edited drafts, technical and casual registers. It's where false positives hide." },
  { icon: UserCheck, title: "Calibrate to the writer", body: "Add a score relative to the same writer's known samples, not an imagined average human. A plain writer is allowed to stay plain." },
  { icon: ShieldCheck, title: "Fidelity checks", body: "Every rewrite is checked against its source: numbers, units, dates and links in code, names, quotes and claims by an AI review. Under strict fidelity, the default, a change fails the call instead of shipping." },
  { icon: FileWarning, title: "Report false positives", body: "False-positive rates per group at fixed thresholds, published next to detection rates. Never a single accuracy number." },
];

export function MethodSteps() {
  const ref = useRef<HTMLOListElement>(null);
  const inView = useInView(ref, { once: true, margin: "-80px" });
  const reduce = useReducedMotion();
  return (
    <ol ref={ref} className="relative grid gap-4 md:grid-cols-2 lg:grid-cols-4 lg:gap-5">
      <motion.span aria-hidden className="absolute left-[12.5%] right-[12.5%] top-[44px] hidden h-px origin-left bg-line-strong lg:block"
        initial={reduce ? false : { scaleX: 0 }} animate={inView ? { scaleX: 1 } : {}} transition={{ duration: 1.4, ease: EASE, delay: 0.2 }} />
      {steps.map((s, i) => {
        const Icon = s.icon;
        return (
          <motion.li key={s.title} className="relative rounded-[24px] bg-white p-6 shadow-[var(--shadow-card)] hairline"
            initial={reduce ? false : { opacity: 0, y: 20 }} animate={inView ? { opacity: 1, y: 0 } : {}} transition={{ duration: 0.7, delay: 0.15 + i * 0.12, ease: EASE }}>
            <div className="flex items-center justify-between">
              <span className="relative z-10 grid size-11 place-items-center rounded-2xl bg-ink text-white ring-8 ring-white">
                <Icon className="size-5" strokeWidth={1.75} />
              </span>
              <span className="font-mono text-[12px] text-muted">Step {i + 1}</span>
            </div>
            <h3 className="mt-5 text-[17px] font-semibold tracking-[-0.01em]">{s.title}</h3>
            <p className="mt-2 text-[14px] leading-relaxed text-muted">{s.body}</p>
          </motion.li>
        );
      })}
    </ol>
  );
}

const report = [
  { t: "Corpus make-up", d: "Which human and AI texts are in the held-out set, and how they were kept out of training." },
  { t: "False positives by group", d: "Native and non-native writers, lightly edited drafts and technical writing, each at fixed thresholds." },
  { t: "Generic vs calibrated", d: "The same texts scored with and without the writer's own baseline, side by side." },
  { t: "One paraphrase pass", d: "How much detection drops after a single rewording, the test word-level detectors fail." },
  { t: "Fidelity error rate", d: "How often a rewrite changes a number, unit, name or link, and how often the check catches it." },
];

export function Benchmark() {
  return (
    <Reveal>
      <div className="overflow-hidden rounded-[28px] bg-white shadow-[var(--shadow-card)] hairline">
        <div className="flex flex-col gap-3 border-b border-line p-6 sm:flex-row sm:items-center sm:justify-between sm:px-8">
          <div>
            <p className="font-mono text-[11px] uppercase tracking-[0.12em] text-muted">Fig. 4 · Detect benchmark</p>
            <h3 className="mt-1.5 text-[20px] font-semibold tracking-[-0.015em]">What our benchmark report will show</h3>
          </div>
          <span className="inline-flex items-center gap-2 self-start rounded-full bg-bg-subtle px-3 py-1 text-[12px] font-medium text-ink-2 hairline sm:self-center">
            <span className="size-1.5 rounded-full bg-mixed" /> In progress, not yet published
          </span>
        </div>
        <ol className="grid gap-px bg-line sm:grid-cols-2 lg:grid-cols-5">
          {report.map((r, i) => (
            <li key={r.t} className="bg-white p-6">
              <span className="grid size-7 place-items-center rounded-full bg-accent-soft text-accent"><Check className="size-3.5" strokeWidth={2.5} /></span>
              <p className="mt-4 text-[15px] font-semibold text-ink"><span className="mr-1.5 font-mono text-[12px] text-muted">{i + 1}</span>{r.t}</p>
              <p className="mt-1.5 text-[13.5px] leading-relaxed text-muted">{r.d}</p>
            </li>
          ))}
        </ol>
        <p className="border-t border-line bg-bg-subtle/70 px-6 py-3 text-[12px] text-muted sm:px-8">
          We&apos;ll publish the numbers here, good or bad, with the corpus description and thresholds. Until then, the figures on this page are from the cited studies.
        </p>
      </div>
    </Reveal>
  );
}
