"use client";
/**
 * Small "i" button that explains a setting. Opens on hover or keyboard focus (desktop) and on tap (touch);
 * closes on Escape, on tapping outside, or when the pointer leaves. The panel is text, readable by screen readers.
 */
import { useEffect, useId, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Info } from "lucide-react";
import { cn } from "@/lib/cn";

export function InfoTip({ label, children, align = "left", className }: { label: string; children: React.ReactNode; align?: "left" | "right"; className?: string }) {
  const [open, setOpen] = useState(false);
  const [pinned, setPinned] = useState(false);
  const id = useId();
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") { setOpen(false); setPinned(false); } };
    const onDown = (e: PointerEvent) => { if (!ref.current?.contains(e.target as Node)) { setOpen(false); setPinned(false); } };
    window.addEventListener("keydown", onKey);
    window.addEventListener("pointerdown", onDown);
    return () => { window.removeEventListener("keydown", onKey); window.removeEventListener("pointerdown", onDown); };
  }, [open]);
  return (
    <span ref={ref} className={cn("relative inline-flex align-middle", className)}
      onMouseEnter={() => setOpen(true)} onMouseLeave={() => { if (!pinned) setOpen(false); }}>
      <button type="button" aria-label={`About ${label}`} aria-expanded={open} aria-describedby={open ? id : undefined}
        onFocus={() => setOpen(true)} onBlur={() => { if (!pinned) setOpen(false); }}
        onClick={() => { setPinned((p) => !p); setOpen((o) => !pinned || !o); }}
        className="grid size-5 place-items-center rounded-full text-muted transition-colors hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-accent">
        <Info className="size-3.5" strokeWidth={2} />
      </button>
      <AnimatePresence>
        {open && (
          <motion.span id={id} role="tooltip" initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 4 }} transition={{ duration: 0.15 }}
            className={cn("absolute top-full z-50 mt-2 block w-[min(340px,calc(100vw-48px))] rounded-2xl bg-white p-4 text-left text-[12.5px] leading-relaxed font-normal text-ink-2 shadow-[0_18px_40px_-14px_rgba(11,27,63,.35)] hairline",
              align === "right" ? "right-0" : "left-0")}>
            {children}
          </motion.span>
        )}
      </AnimatePresence>
    </span>
  );
}

/** Two-column rows for an InfoTip: a bold term and its explanation. */
export function TipRows({ rows }: { rows: [React.ReactNode, React.ReactNode][] }) {
  return (
    <span className="mt-2 grid gap-1.5">
      {rows.map(([k, v], i) => (
        <span key={i} className="grid grid-cols-[84px_1fr] gap-2"><b className="font-semibold text-ink">{k}</b><span>{v}</span></span>
      ))}
    </span>
  );
}
