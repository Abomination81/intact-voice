"use client";
import { motion, useReducedMotion, useScroll, useTransform } from "motion/react";
import { useRef } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/Button";
import { Reveal } from "@/components/ui/Reveal";
import { Paper } from "./Paper";
import { sources } from "./sources";

const EASE = [0.22, 1, 0.36, 1] as const;

export function ResearchHero() {
  const ref = useRef<HTMLElement>(null);
  const reduce = useReducedMotion();
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start start", "end start"] });
  const yBack = useTransform(scrollYProgress, [0, 1], [0, reduce ? 0 : -40]);
  const yFront = useTransform(scrollYProgress, [0, 1], [0, reduce ? 0 : -110]);
  const sheets = [
    { code: "02", title: "Structure signals in B2B writing", variant: "table" as const, rot: -9, dx: -20, y: 26, z: yBack },
    { code: "03", title: "Fidelity: what rewriting tools change", variant: "flow" as const, rot: 8, dx: 20, y: 36, z: yBack },
    { code: "01", title: "Detector families and where they fail", variant: "bars" as const, rot: -1.5, dx: 0, y: 0, z: yFront },
  ];
  const count = Object.keys(sources).length;

  return (
    <section ref={ref} className="relative overflow-hidden">
      <div className="container-x grid items-center gap-14 pt-16 pb-20 sm:pt-24 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] lg:pb-28">
        <div>
          <Reveal><p className="eyebrow">Guides · Research</p></Reveal>
          <Reveal delay={0.05}>
            <h1 className="h-display mt-5 max-w-[640px]">
              What the research says about AI writing and detectors.
            </h1>
          </Reveal>
          <Reveal delay={0.1}>
            <p className="lede mt-6 max-w-[560px]">
              Published numbers on how AI text differs from human text, and where detectors get it wrong. Every figure names its source.
            </p>
          </Reveal>
          <Reveal delay={0.15}>
            <dl className="mt-8 flex flex-wrap gap-x-8 gap-y-3 border-t border-line pt-5 text-[13px]">
              <div><dt className="text-muted">Cited sources</dt><dd className="mt-0.5 font-display text-[22px] font-semibold tabular-nums">{count}</dd></div>
              <div><dt className="text-muted">Detector families</dt><dd className="mt-0.5 font-display text-[22px] font-semibold tabular-nums">4</dd></div>
              <div><dt className="text-muted">Last reviewed</dt><dd className="mt-0.5 font-display text-[22px] font-semibold">Oct 2026</dd></div>
            </dl>
          </Reveal>
          <Reveal delay={0.2} className="mt-9 flex flex-wrap items-center gap-x-6 gap-y-3">
            <Button href="#findings" size="lg">Read the findings</Button>
            <Link href="#detectors" className="link-more text-[16px]">How detectors work ›</Link>
          </Reveal>
        </div>

        <div className="relative mx-auto h-[340px] w-full max-w-[460px] sm:h-[440px]" aria-hidden>
          {sheets.map((s, i) => (
            <motion.div key={s.code} style={{ y: s.z, left: `${50 + s.dx}%` }} className="absolute top-4 w-[52%] -translate-x-1/2 sm:w-[48%]">
              <motion.div
                initial={reduce ? false : { opacity: 0, y: 60, rotate: 0 }}
                animate={{ opacity: 1, y: s.y, rotate: s.rot }}
                transition={{ duration: 1.1, delay: 0.25 + i * 0.12, ease: EASE }}>
                <motion.div animate={reduce ? {} : { y: [0, -8, 0] }} transition={{ duration: 6 + i, repeat: Infinity, ease: "easeInOut", delay: i * 0.8 }}>
                  <Paper code={s.code} title={s.title} variant={s.variant} />
                </motion.div>
              </motion.div>
            </motion.div>
          ))}
        </div>
      </div>
    </section>
  );
}
