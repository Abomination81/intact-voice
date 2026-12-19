"use client";
import { animate, useInView, useReducedMotion } from "motion/react";
import { useEffect, useRef, useState } from "react";
import { DemoNote } from "@/components/ui/Section";
import { Reveal } from "@/components/ui/Reveal";
import { brand } from "@/lib/brand";
import { benchmarkSummary } from "./home";

const EASE = [0.22, 1, 0.36, 1] as const;

function Count({ to, run, delay = 0, decimals = 0 }: { to: number; run: boolean; delay?: number; decimals?: number }) {
  const [v, setV] = useState(0);
  const reduce = useReducedMotion();
  useEffect(() => {
    if (!run || reduce) return;
    const c = animate(0, to, { duration: 1.4, delay, ease: EASE, onUpdate: (x) => setV(+x.toFixed(decimals)) });
    return () => c.stop();
  }, [run, to, delay, decimals, reduce]);
  return <>{reduce ? to : v}</>;
}

/** "Tested on the detectors people use": average before → after, then one tile per detector. */
export function ProofBand() {
  const ref = useRef<HTMLDivElement>(null);
  const inView = useInView(ref, { once: true, margin: "-80px" });
  const sum = benchmarkSummary();
  if (!sum) return null;
  const { rows, avgBefore, avgAfter, tested, placeholder } = sum;

  return (
    <section className="bg-bg-subtle py-24 sm:py-32" id="detectors">
      <div className="container-x flex flex-col items-center gap-5 text-center sm:gap-7">
        <Reveal><h2 className="h-display max-w-[760px] text-balance">Tested on the detectors people use.</h2></Reveal>

        <div ref={ref}>
          <p className="sr-only">Average AI-detector score: {avgBefore}% on the unedited AI draft, {avgAfter}% after {brand.name}.</p>
          <p aria-hidden className="flex items-baseline justify-center gap-3 font-display leading-none font-extrabold tracking-[-0.04em] tabular-nums sm:gap-5">
            <span className="text-[64px] text-ai sm:text-[96px] lg:text-[120px]"><Count to={avgBefore} run={inView} />%</span>
            <span className="text-[30px] text-[#B0B4BE] sm:text-[48px]">→</span>
            <span className="text-[64px] text-human sm:text-[96px] lg:text-[120px]"><Count to={avgAfter} run={inView} delay={0.7} decimals={1} />%</span>
          </p>
        </div>
        <p className="text-[15px] text-muted sm:text-[19px]">Average AI-detector score, unedited AI draft vs after {brand.name}.</p>
        {placeholder && <DemoNote>Placeholder · not real results</DemoNote>}

        {/* phone: a list */}
        <ul className="w-full rounded-[20px] bg-white px-[18px] py-1 text-left sm:hidden">
          {rows.map((r) => (
            <li key={r.detector} className="flex items-center justify-between gap-3 border-b border-line py-3 last:border-b-0">
              <span className="text-[15px] font-semibold text-ink">{r.detector}</span>
              <span className="text-[14px] text-caption tabular-nums">
                {r.before}% → <b className="font-display text-[18px] font-extrabold text-human">{r.after}%</b>
              </span>
            </li>
          ))}
        </ul>

        {/* tablet and up: tiles */}
        <ul className="hidden w-full grid-cols-4 gap-3 sm:grid lg:grid-cols-7">
          {rows.map((r, i) => (
            <Reveal as="li" key={r.detector} delay={i * 0.05} className="flex flex-col items-center gap-1.5 rounded-[16px] bg-white px-3.5 py-[18px]">
              <span className="text-[14px] font-semibold text-ink">{r.detector}</span>
              <span className="font-display text-[28px] leading-tight font-extrabold tracking-[-0.02em] text-human tabular-nums">{r.after}%</span>
              <span className="text-[12.5px] text-caption tabular-nums">from {r.before}%</span>
            </Reveal>
          ))}
        </ul>

        <p className="max-w-[640px] text-[12px] leading-relaxed text-caption sm:text-[13px]">
          Our tests, {tested}. Scores vary by text and detectors change, so every rewrite shows you its score instead of us promising one.
        </p>
      </div>
    </section>
  );
}
