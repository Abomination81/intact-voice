"use client";
import { animate, useInView, useMotionValue, useTransform, motion } from "motion/react";
import { useEffect, useRef } from "react";

export function CountUp({ to, decimals = 0, prefix = "", suffix = "", duration = 1.6, className }: {
  to: number; decimals?: number; prefix?: string; suffix?: string; duration?: number; className?: string;
}) {
  const ref = useRef<HTMLSpanElement>(null);
  const inView = useInView(ref, { once: true, margin: "-40px" });
  const mv = useMotionValue(0);
  const text = useTransform(mv, (v) => prefix + v.toLocaleString("en-US", { minimumFractionDigits: decimals, maximumFractionDigits: decimals }) + suffix);
  useEffect(() => { if (inView) animate(mv, to, { duration, ease: [0.22, 1, 0.36, 1] }); }, [inView, mv, to, duration]);
  return <motion.span ref={ref} className={className}>{text}</motion.span>;
}
