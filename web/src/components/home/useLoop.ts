"use client";
import { useInView, useReducedMotion } from "motion/react";
import { useEffect, useRef, useState } from "react";

/**
 * Steps an index 0..count-1 on an interval while the element is on screen.
 * With reduced motion it parks on `restIndex` (defaults to the last step).
 */
export function useLoop<T extends Element = HTMLDivElement>(count: number, interval: number, restIndex = count - 1) {
  const ref = useRef<T>(null);
  const inView = useInView(ref, { margin: "-10% 0px" });
  const reduce = useReducedMotion();
  const [i, setI] = useState(0);
  useEffect(() => {
    if (reduce || !inView) return;
    const t = setInterval(() => setI((v) => (v + 1) % count), interval);
    return () => clearInterval(t);
  }, [reduce, inView, count, interval]);
  return { ref, index: reduce ? restIndex : i, inView, reduce: !!reduce };
}
