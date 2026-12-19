"use client";
import { useEffect, useState } from "react";
import { cn } from "@/lib/cn";

/** Sticky contents list with scroll-spy for long legal pages. `footer` renders under it inside the sticky column. */
export function LegalToc({ items, footer }: { items: { id: string; label: string }[]; footer?: React.ReactNode }) {
  const [active, setActive] = useState(items[0]?.id);
  useEffect(() => {
    const els = items.map((i) => document.getElementById(i.id)).filter(Boolean) as HTMLElement[];
    const io = new IntersectionObserver((entries) => {
      const visible = entries.filter((e) => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
      if (visible[0]) setActive(visible[0].target.id);
    }, { rootMargin: "-90px 0px -65% 0px" });
    els.forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, [items]);
  return (
    <nav aria-label="Contents" className="hidden lg:block">
      <div className="sticky top-24 max-h-[calc(100vh-7rem)] overflow-y-auto overscroll-contain pb-6 [scrollbar-width:thin]">
        <p className="text-[12px] font-medium uppercase tracking-wider text-muted">Contents</p>
        <ul className="mt-3 space-y-1 border-l border-line">
          {items.map((i) => (
            <li key={i.id}>
              <a href={`#${i.id}`} className={cn("-ml-px block border-l py-1.5 pl-3 text-[13px] leading-snug transition-colors",
                active === i.id ? "border-accent font-medium text-ink" : "border-transparent text-muted hover:text-ink")}>{i.label}</a>
            </li>
          ))}
        </ul>
        {footer}
      </div>
    </nav>
  );
}
