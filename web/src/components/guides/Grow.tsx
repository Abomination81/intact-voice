"use client";
import { useRef } from "react";
import { motion, useInView, useReducedMotion } from "motion/react";

/** A bar that grows from its baseline when scrolled into view (transform only).
 *  The observer watches a full-width wrapper: a scaleX(0) bar has no area to intersect. */
export function GrowBar({ pct, className, delay = 0, title }: { pct: number; className?: string; delay?: number; title?: string }) {
  const reduce = useReducedMotion();
  const ref = useRef<HTMLDivElement>(null);
  const seen = useInView(ref, { once: true, margin: "-40px" });
  return (
    <div ref={ref} className="relative h-full w-full">
      <motion.div
        title={title}
        className={className}
        style={{ width: `${Math.max(pct, 0.8)}%`, transformOrigin: "left center" }}
        initial={reduce ? false : { scaleX: 0 }}
        animate={reduce || seen ? { scaleX: 1 } : { scaleX: 0 }}
        transition={{ duration: 0.9, delay, ease: [0.22, 1, 0.36, 1] }}
      />
    </div>
  );
}

/** Fades a marker in at its position once in view. */
export function Pop({ children, delay = 0, className, style }: { children: React.ReactNode; delay?: number; className?: string; style?: React.CSSProperties }) {
  const reduce = useReducedMotion();
  return (
    <motion.div className={className} style={style}
      initial={reduce ? false : { opacity: 0, scale: 0.6 }}
      whileInView={{ opacity: 1, scale: 1 }}
      viewport={{ once: true, margin: "-60px" }}
      transition={{ duration: 0.6, delay, ease: [0.22, 1, 0.36, 1] }}>
      {children}
    </motion.div>
  );
}
