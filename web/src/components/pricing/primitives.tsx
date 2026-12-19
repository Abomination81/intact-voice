"use client";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useId } from "react";
import { cn } from "@/lib/cn";

import { EASE, money } from "./format";

export { EASE, fmtWords, money } from "./format";

/** Pill segmented control with a sliding (layout-animated) thumb. */
export function Segmented<T extends string>({
  options, value, onChange, dark = false, size = "md", label, className,
}: {
  options: { value: T; label: React.ReactNode; badge?: React.ReactNode }[];
  value: T; onChange: (v: T) => void; dark?: boolean; size?: "sm" | "md" | "lg"; label: string; className?: string;
}) {
  const id = useId();
  return (
    <div role="radiogroup" aria-label={label}
      className={cn("relative inline-flex items-center rounded-full p-1", dark ? "bg-white/[.06] ring-1 ring-inset ring-white/10" : "bg-bg-subtle", size === "lg" && "p-1.5", className)}>
      {options.map((o) => {
        const active = o.value === value;
        return (
          <button key={o.value} type="button" role="radio" aria-checked={active} onClick={() => onChange(o.value)}
            className={cn(
              "relative isolate inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-full font-medium transition-colors duration-300 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent",
              size === "lg" && "h-11 px-5 text-[15px] sm:h-12 sm:px-7 sm:text-[16px]",
              size === "md" && "h-10 px-4 text-[14px] sm:px-5 sm:text-[15px]",
              size === "sm" && "h-7 px-3 text-[12.5px]",
              active ? (dark ? "text-night-ink" : "text-ink") : dark ? "text-night-muted hover:text-night-ink" : "text-muted hover:text-ink",
            )}>
            {active && (
              <motion.span layoutId={`seg-${id}`} aria-hidden
                className={cn("absolute inset-0 -z-10 rounded-full", dark ? "bg-white/12 ring-1 ring-inset ring-white/10" : "bg-white shadow-[0_1px_3px_rgba(11,27,63,.12)]")}
                transition={{ type: "spring", stiffness: 420, damping: 34 }} />
            )}
            {o.label}
            {o.badge}
          </button>
        );
      })}
    </div>
  );
}

/**
 * Odometer-style price: each character rolls independently, so "$18.99" → "$15.83" turns over
 * digit by digit. `dir` picks the roll direction (down when the price drops).
 */
export function RollingPrice({ value, dir = 1, className, centsClassName }: {
  value: number; dir?: 1 | -1; className?: string; centsClassName?: string;
}) {
  const reduce = useReducedMotion();
  const text = money(value);
  const [main, cents] = text.split(".");
  const chars = [...main.slice(1)].map((c, i) => ({ c, k: `m${main.length - 1 - i}` }));
  const centChars = cents ? [...cents].map((c, i) => ({ c, k: `c${i}` })) : [];
  const roll = (c: string, k: string, cls?: string) => (
    <span key={k} className={cn("relative inline-flex overflow-hidden", cls)}>
      <AnimatePresence mode="popLayout" initial={false} custom={dir}>
        <motion.span key={c}
          initial={reduce ? false : { y: dir > 0 ? "-85%" : "85%", opacity: 0, filter: "blur(4px)" }}
          animate={{ y: 0, opacity: 1, filter: "blur(0px)" }}
          exit={reduce ? { opacity: 0 } : { y: dir > 0 ? "85%" : "-85%", opacity: 0, filter: "blur(4px)" }}
          transition={{ duration: 0.5, ease: EASE }}>
          {c}
        </motion.span>
      </AnimatePresence>
    </span>
  );
  return (
    <motion.span layout="position" className={cn("inline-flex items-start tabular-nums", className)}>
      {/* Screen readers get the plain price; the rolling characters below are decoration. */}
      <span className="sr-only">{text}</span>
      <span aria-hidden className="mr-0.5 pt-[0.18em] text-[0.5em] tracking-normal">$</span>
      <span aria-hidden className="inline-flex">{chars.map(({ c, k }) => roll(c, k))}</span>
      <AnimatePresence initial={false} mode="popLayout">
        {cents && (
          <motion.span key="cents" aria-hidden className={cn("inline-flex pt-[0.14em] text-[0.5em] tracking-[-0.02em]", centsClassName)}
            initial={reduce ? false : { opacity: 0, x: -6 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -6 }} transition={{ duration: 0.35, ease: EASE }}>
            .{centChars.map(({ c, k }) => roll(c, k))}
          </motion.span>
        )}
      </AnimatePresence>
    </motion.span>
  );
}
