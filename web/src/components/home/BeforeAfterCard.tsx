"use client";
import { animate, motion, useInView, useMotionValue, useReducedMotion, useTransform } from "motion/react";
import { useEffect, useRef, useState } from "react";
import { Check } from "lucide-react";
import { cn } from "@/lib/cn";
import { draftSentences, markSignals, realRun } from "./content";

/** Fired by WatchDemoButton: scroll to the card and replay it from the start. */
export const DEMO_PLAY_EVENT = "iv:demo-play";

const EASE = [0.22, 1, 0.36, 1] as const;
const ORANGE = "#C2410C";
const GREEN = "#0A7A50";

/** The real run from content.ts: the full AI draft and what the engine returned, with its measured scores. */
const BEFORE = Math.round(realRun.before * 100);
const AFTER = Math.round(realRun.after * 100);
const kept = realRun.facts.filter((f) => realRun.output.includes(f));
const outputParas = realRun.output.split("\n\n");

/**
 * Hero product shot: an AI draft with its AI-ish phrases marked, next to the same line rewritten in a writer's voice.
 * Plays once when it scrolls into view: phrases light up and the draft is scored, then the rewrite fades in and its
 * score counts down. Real data: one production run, dated in the caption. Reduced motion shows the final frame.
 */
export function BeforeAfterCard() {
  const reduce = !!useReducedMotion();
  const ref = useRef<HTMLDivElement>(null);
  const inView = useInView(ref, { once: true, margin: "-10% 0px" });
  const [run, setRun] = useState(0);
  const [step, setStep] = useState(0);

  useEffect(() => {
    const play = () => { setStep(0); setRun((r) => r + 1); };
    window.addEventListener(DEMO_PLAY_EVENT, play);
    return () => window.removeEventListener(DEMO_PLAY_EVENT, play);
  }, []);

  useEffect(() => {
    if (reduce || (!inView && run === 0)) return;
    const ts = [setTimeout(() => setStep(1), 350), setTimeout(() => setStep(2), 2100), setTimeout(() => setStep(3), 3500)];
    return () => ts.forEach(clearTimeout);
  }, [inView, run, reduce]);

  const s = reduce ? 3 : step;
  let flag = 0;

  return (
    <div ref={ref} id="demo" className="mx-auto w-full max-w-[1040px] scroll-mt-28 text-left"
      role="group" aria-label={`A real rewrite: an AI draft with an AI-detector score of ${BEFORE}%, rewritten to ${AFTER}% with every fact kept`}>
      <div className="grid gap-3.5 md:grid-cols-2 md:gap-0 md:overflow-hidden md:rounded-[24px] md:border md:border-line md:bg-white md:shadow-[var(--shadow-float)]">
        {/* the AI draft */}
        <div className="flex flex-col gap-3 rounded-[20px] border border-line bg-white p-5 md:gap-[18px] md:rounded-none md:border-0 md:border-r md:p-8">
          <div className="flex items-baseline justify-between gap-3">
            <span className="text-[12px] font-semibold tracking-[0.06em] text-caption uppercase md:text-[13px]">Your AI draft</span>
            <span className="flex items-baseline gap-2 text-[12px] text-caption md:text-[13px]">
              <span className="max-md:sr-only">AI-detector score</span>
              <Score value={s >= 1 ? BEFORE : null} from={0} className="text-[22px] md:text-[28px]" />
            </span>
          </div>
          <p className="text-[16px] leading-[1.6] text-ink-2 md:text-[18px] md:leading-[1.65]">
            {draftSentences.map((sent, si) => (
              <span key={si}>
                {markSignals(sent.draft).map((part, i) => {
                  if (part.signal < 0) return <span key={i}>{part.t}</span>;
                  const n = flag++;
                  return (
                    <motion.span key={i} className="rounded-[4px] px-[3px] py-px [box-decoration-break:clone] [-webkit-box-decoration-break:clone]" initial={false}
                      animate={{ backgroundColor: s >= 1 ? "rgba(194,65,12,.12)" : "rgba(194,65,12,0)" }}
                      transition={{ duration: 0.5, delay: s === 1 ? 0.3 + n * 0.35 : 0 }}>
                      {part.t}
                    </motion.span>
                  );
                })}{si < draftSentences.length - 1 ? " " : ""}
              </span>
            ))}
          </p>
        </div>

        {/* the rewrite */}
        <div className="flex flex-col gap-3 rounded-[20px] bg-bg-subtle p-5 md:gap-[18px] md:rounded-none md:bg-[#FBFBFD] md:p-8">
          <div className="flex items-baseline justify-between gap-3">
            <span className="text-[12px] font-semibold tracking-[0.06em] text-ink uppercase md:text-[13px]">Rewritten</span>
            <span className="flex items-baseline gap-2 text-[12px] text-caption md:text-[13px]">
              <span className="max-md:sr-only">AI-detector score</span>
              <Score value={s >= 2 ? AFTER : null} from={BEFORE} className="text-[22px] md:text-[28px]" />
            </span>
          </div>
          <motion.div className="flex flex-col gap-3 text-[16px] leading-[1.6] text-ink md:text-[18px] md:leading-[1.65]" initial={false}
            animate={{ opacity: s >= 2 ? 1 : 0.28 }} transition={{ duration: 0.8, ease: EASE }}>
            {outputParas.map((para, i) => <p key={i}>{para}</p>)}
          </motion.div>
          <div className="flex flex-wrap gap-1.5 md:gap-2">
            {[...kept.map((f) => `${f} kept`), "Fact check passed"].map((t, i) => (
              <motion.span key={t} initial={false}
                animate={{ opacity: s >= 3 ? 1 : 0, scale: s >= 3 ? 1 : 0.9 }}
                transition={{ duration: 0.35, delay: s === 3 ? i * 0.15 : 0, ease: EASE }}
                className="inline-flex items-center gap-1 rounded-full bg-[#E6F4EE] px-2.5 py-1.5 text-[12.5px] font-semibold text-[#075E3D] md:text-[13px]">
                <Check className="size-3.5" strokeWidth={2.75} aria-hidden />{t}
              </motion.span>
            ))}
          </div>
        </div>
      </div>

      <p className="mt-4 flex flex-wrap items-center justify-center gap-2 text-center text-[13px] text-caption">
        One real rewrite, {realRun.date}: {realRun.settings}. AI-detector scores from IntactVoice Detect. Results vary by draft; yours shows its own.
      </p>
    </div>
  );
}

/** An AI-detector score that counts to `value` from `from`, shifting from orange to green as it falls. */
function Score({ value, from, className }: { value: number | null; from: number; className?: string }) {
  const reduce = useReducedMotion();
  const mv = useMotionValue(value ?? from);
  useEffect(() => {
    if (value === null) { mv.set(from); return; }
    if (reduce) { mv.set(value); return; }
    const c = animate(mv, value, { duration: 1.3, ease: [0.65, 0, 0.35, 1] });
    return () => c.stop();
  }, [mv, value, from, reduce]);
  const color = useTransform(mv, [0, 30, 60, 100], [GREEN, GREEN, ORANGE, ORANGE]);
  const text = useTransform(mv, (v) => `${Math.round(v)}%`);
  return (
    <b className={cn("font-display leading-none font-extrabold tracking-[-0.03em] tabular-nums", className)}>
      {value === null ? <span className="text-line-strong">—</span> : <motion.span style={{ color }}>{text}</motion.span>}
    </b>
  );
}
