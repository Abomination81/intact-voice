"use client";
import { useEffect, useState } from "react";
import { motion, useReducedMotion, useScroll, useSpring } from "motion/react";
import { cn } from "@/lib/cn";

export type TocEntry = { id: string; title: string };

function useActive(items: TocEntry[]) {
  const [active, setActive] = useState<string | null>(items[0]?.id ?? null);
  useEffect(() => {
    let frame = 0;
    const update = () => {
      frame = 0;
      let current = items[0]?.id ?? null;
      for (const it of items) {
        const el = document.getElementById(it.id);
        if (el && el.getBoundingClientRect().top - 140 <= 0) current = it.id;
      }
      if (window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 4) current = items[items.length - 1]?.id ?? current;
      setActive(current);
    };
    const schedule = () => { if (!frame) frame = requestAnimationFrame(update); };
    schedule();
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule);
    return () => { cancelAnimationFrame(frame); window.removeEventListener("scroll", schedule); window.removeEventListener("resize", schedule); };
  }, [items]);
  return active;
}

/** Sticky "On this page" for desktop, with scroll-spy. */
export function GuideToc({ items }: { items: TocEntry[] }) {
  const active = useActive(items);
  const reduce = useReducedMotion();
  return (
    <nav aria-label="On this page" className="text-[13.5px]">
      <p className="mb-3 font-mono text-[11px] uppercase tracking-[0.14em] text-muted">On this page</p>
      <ul className="relative border-l border-line">
        {items.map((it) => {
          const on = active === it.id;
          return (
            <li key={it.id} className="relative">
              {on && <motion.span layoutId="guide-toc" aria-hidden transition={reduce ? { duration: 0 } : { type: "spring", stiffness: 500, damping: 40 }}
                className="absolute top-0 bottom-0 -left-px w-[2px] rounded-full bg-accent" />}
              <a href={`#${it.id}`} aria-current={on ? "location" : undefined}
                className={cn("block py-1.5 pl-4 leading-snug transition-colors duration-200", on ? "font-medium text-ink" : "text-muted hover:text-ink")}>
                {it.title}
              </a>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

/** Thin progress bar fixed to the top of the viewport. */
export function ReadingProgress() {
  const { scrollYProgress } = useScroll();
  const reduce = useReducedMotion();
  const x = useSpring(scrollYProgress, { stiffness: 200, damping: 40, mass: 0.3 });
  return <motion.div aria-hidden style={{ scaleX: reduce ? scrollYProgress : x, transformOrigin: "0 50%" }} className="fixed inset-x-0 top-0 z-[60] h-[2px] bg-accent" />;
}
