"use client";
import { motion, useInView, useReducedMotion } from "motion/react";
import { useEffect, useRef, useState } from "react";
import { DemoNote } from "@/components/ui/Section";
import { cn } from "@/lib/cn";
import { lockedFacts, personas, splitLocked } from "./personas";

const EASE = [0.22, 1, 0.36, 1] as const;
const textOf = (p: (typeof personas)[number]) => p.standard.join(p.lines ? "\n" : " ");
const and = (xs: string[]) => (xs.length < 2 ? xs.join("") : `${xs.slice(0, -1).join(", ")} and ${xs.at(-1)}`);

/**
 * "One draft. Four voices.": the demo draft rewritten as each example persona (personas.ts). Cycles on its own while on
 * screen until the visitor picks a voice. All four texts share one grid cell, so switching never changes the height.
 */
export function VoiceSwitcher() {
  const reduce = !!useReducedMotion();
  const ref = useRef<HTMLDivElement>(null);
  const inView = useInView(ref, { margin: "-20% 0px" });
  const [who, setWho] = useState(0);
  const [picked, setPicked] = useState(false);
  const tabs = useRef<(HTMLButtonElement | null)[]>([]);

  useEffect(() => {
    if (reduce || picked || !inView) return;
    const t = setInterval(() => setWho((i) => (i + 1) % personas.length), 5000);
    return () => clearInterval(t);
  }, [reduce, picked, inView]);

  const pick = (i: number, focus = false) => {
    setPicked(true);
    setWho(i);
    if (focus) tabs.current[i]?.focus();
  };
  const onKey = (e: React.KeyboardEvent, i: number) => {
    const n = personas.length;
    const to = e.key === "ArrowRight" ? (i + 1) % n : e.key === "ArrowLeft" ? (i - 1 + n) % n : e.key === "Home" ? 0 : e.key === "End" ? n - 1 : -1;
    if (to >= 0) { e.preventDefault(); pick(to, true); }
  };

  return (
    <div ref={ref} className="flex w-full flex-col items-center gap-8 sm:gap-9">
      <div role="tablist" aria-label="Example voice"
        className="flex max-w-full flex-wrap justify-center gap-1.5 rounded-[28px] border border-line bg-white p-[5px] sm:rounded-full">
        {personas.map((p, i) => {
          const on = i === who;
          return (
            <button key={p.id} ref={(el) => { tabs.current[i] = el; }} type="button" role="tab" id={`voice-tab-${p.id}`}
              aria-selected={on} aria-controls="voice-panel" tabIndex={on ? 0 : -1}
              onClick={() => pick(i)} onKeyDown={(e) => onKey(e, i)}
              className={cn("relative rounded-full px-4 py-2.5 text-[14px] font-semibold transition-colors duration-300 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent sm:px-[18px] sm:text-[15px]",
                on ? "text-white" : "text-ink-2 hover:text-ink")}>
              {on && <motion.span layoutId="voice-pill" className="absolute inset-0 rounded-full bg-night" transition={{ duration: reduce ? 0 : 0.45, ease: EASE }} />}
              <span className="relative">{p.name}</span>
            </button>
          );
        })}
      </div>

      <div id="voice-panel" role="tabpanel" aria-labelledby={`voice-tab-${personas[who].id}`} aria-live={picked ? "polite" : "off"}
        className="grid w-full max-w-[820px] rounded-[24px] bg-white p-6 text-left sm:p-10">
        {personas.map((p, i) => {
          const on = i === who;
          const text = textOf(p);
          const kept = lockedFacts.filter((f) => text.includes(f.value)).map((f) => f.value);
          return (
            <motion.div key={p.id} className="flex flex-col gap-4 [grid-area:1/1]" aria-hidden={!on} initial={false}
              animate={{ opacity: on ? 1 : 0, y: on ? 0 : 6 }} transition={{ duration: reduce ? 0 : 0.45, ease: EASE }}
              style={{ visibility: on ? "visible" : "hidden" }}>
              <span className="text-[12px] font-semibold tracking-[0.06em] text-caption uppercase sm:text-[13px]">{p.name} · {p.style}</span>
              <p className={cn("text-[19px] leading-[1.55] text-ink sm:text-[22px]", p.lines && "whitespace-pre-line")}>
                {splitLocked(text).map((r, j) => r.fact >= 0
                  ? <span key={j} className="rounded-[4px] bg-[#E6F4EE] px-[3px] text-[#075E3D] [box-decoration-break:clone]">{r.t}</span>
                  : <span key={j}>{r.t}</span>)}
              </p>
              <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[14px] text-caption">
                <span>AI-detector score <b className="font-semibold text-human">{Math.round(p.after * 100)}%</b> · {and(kept)} kept</span>
                <DemoNote>Example</DemoNote>
              </p>
            </motion.div>
          );
        })}
      </div>
    </div>
  );
}
