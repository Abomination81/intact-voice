"use client";
import { useEffect, useState } from "react";
import { motion, useReducedMotion } from "motion/react";
import { AlignLeft } from "lucide-react";
import { cn } from "@/lib/cn";

export type TocItem = { id: string; title: string; level: 2 | 3 };

/** "On this page" with scroll-spy: the active heading is the last one scrolled past the header. */
export function Toc({ items }: { items: TocItem[] }) {
  const [active, setActive] = useState<string | null>(null);
  const reduce = useReducedMotion();

  useEffect(() => {
    if (!items.length) return;
    let frame = 0;
    const update = () => {
      frame = 0;
      const offset = 150;
      let current: string | null = items[0].id;
      for (const it of items) {
        const el = document.getElementById(it.id);
        if (el && el.getBoundingClientRect().top - offset <= 0) current = it.id;
      }
      // At the very bottom, the last heading wins even if it never reaches the offset line.
      if (window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 4) current = items[items.length - 1].id;
      setActive(current);
    };
    const schedule = () => { if (!frame) frame = requestAnimationFrame(update); };
    schedule();
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule);
    return () => { cancelAnimationFrame(frame); window.removeEventListener("scroll", schedule); window.removeEventListener("resize", schedule); };
  }, [items]);

  if (!items.length) return null;
  return (
    <nav aria-label="On this page" className="text-[13.5px]">
      <p className="mb-3 flex items-center gap-2 font-medium text-night-ink"><AlignLeft className="size-3.5 text-night-muted" strokeWidth={1.75} aria-hidden />On this page</p>
      <ul className="relative border-l border-night-line">
        {items.map((it) => {
          const on = active === it.id;
          return (
            <li key={it.id} className="relative">
              {on && <motion.span layoutId="toc-active" aria-hidden transition={reduce ? { duration: 0 } : { type: "spring", stiffness: 500, damping: 40 }} className="absolute top-0 bottom-0 -left-px w-[2px] rounded-full bg-[#5b9dff]" />}
              <a href={`#${it.id}`}
                className={cn("block py-1.5 leading-snug transition-colors duration-200", it.level === 3 ? "pl-7" : "pl-4",
                  on ? "text-[#8fbcff]" : "text-night-muted hover:text-night-ink")}>
                {it.title}
              </a>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
