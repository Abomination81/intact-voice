"use client";
/** Console UI primitives: cards, pills, segmented controls, switches, modals, drawers, popovers. */
import { AnimatePresence, animate, motion, useMotionValue, useReducedMotion, useTransform } from "motion/react";
import { useCallback, useEffect, useId, useRef, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { ArrowDownRight, ArrowUpRight, Check, CircleAlert, Copy, RotateCcw, X } from "lucide-react";
import type { ApiClientError } from "@/lib/client";
import { cn } from "@/lib/cn";

export const EASE = [0.22, 1, 0.36, 1] as const;
export const SPRING = { type: "spring", stiffness: 520, damping: 38, mass: 0.8 } as const;

/* ---------- surfaces ---------- */

export function Card({ className, children, id }: { className?: string; children: React.ReactNode; id?: string }) {
  return (
    <section id={id} className={cn("min-w-0 rounded-[20px] bg-white hairline shadow-[var(--shadow-card)]", className)}>
      {children}
    </section>
  );
}

export function CardHeader({ title, desc, action, icon: Icon, className }: {
  title: React.ReactNode; desc?: React.ReactNode; action?: React.ReactNode; icon?: React.ComponentType<{ className?: string; strokeWidth?: number }>; className?: string;
}) {
  return (
    <div className={cn("flex flex-wrap items-start justify-between gap-3 px-5 pt-5 sm:px-6", className)}>
      <div className="flex min-w-0 items-start gap-3">
        {Icon && (
          <span className="mt-0.5 grid size-8 shrink-0 place-items-center rounded-[10px] bg-bg-subtle text-ink-2 hairline">
            <Icon className="size-4" strokeWidth={1.75} />
          </span>
        )}
        <div className="min-w-0">
          <h2 className="text-[15px] font-semibold tracking-[-0.01em] text-ink">{title}</h2>
          {desc && <p className="mt-0.5 text-[13px] leading-snug text-muted">{desc}</p>}
        </div>
      </div>
      {action && <div className="flex shrink-0 items-center gap-2">{action}</div>}
    </div>
  );
}

export function PageHeader({ title, desc, actions, eyebrow }: { title: React.ReactNode; desc?: React.ReactNode; actions?: React.ReactNode; eyebrow?: React.ReactNode }) {
  return (
    <div className="mb-6 flex flex-col gap-4 sm:mb-8 sm:flex-row sm:items-end sm:justify-between">
      <div className="min-w-0">
        {eyebrow && <div className="mb-2 text-[12.5px] font-medium text-muted">{eyebrow}</div>}
        <h1 className="font-display text-[26px] font-semibold leading-tight tracking-[-0.025em] text-ink sm:text-[30px]">{title}</h1>
        {desc && <p className="mt-1.5 max-w-[640px] text-[14.5px] leading-relaxed text-muted">{desc}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

/* ---------- buttons (compact console variants) ---------- */

type BtnVariant = "primary" | "accent" | "secondary" | "ghost" | "danger" | "dangerGhost";
const btnStyles: Record<BtnVariant, string> = {
  primary: "bg-ink text-white hover:bg-black shadow-[0_6px_16px_-8px_rgba(0,0,0,.5)]",
  accent: "bg-accent text-white hover:bg-accent-ink",
  secondary: "bg-white text-ink hairline hover:bg-bg-subtle",
  ghost: "text-ink-2 hover:bg-black/[.05] hover:text-ink",
  danger: "bg-[#d92d20] text-white hover:bg-[#b42318]",
  dangerGhost: "text-[#c2381b] hover:bg-ai/10 hover:text-[#b42318]",
};
export function Btn({ variant = "secondary", size = "md", className, children, ...rest }: {
  variant?: BtnVariant; size?: "sm" | "md"; className?: string; children: React.ReactNode;
} & React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      type="button"
      className={cn(
        "inline-flex shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-full font-medium transition-all duration-200 ease-[var(--ease-apple)] active:scale-[.97] disabled:pointer-events-none disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent [&_svg]:size-4 [&_svg]:shrink-0",
        size === "sm" ? "h-8 px-3 text-[13px]" : "h-9 px-4 text-[13.5px]",
        btnStyles[variant], className,
      )}
      {...rest}
    >
      {children}
    </button>
  );
}

export const linkBtn = (variant: BtnVariant = "secondary", size: "sm" | "md" = "md") =>
  cn(
    "inline-flex shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-full font-medium transition-all duration-200 active:scale-[.97] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent [&_svg]:size-4",
    size === "sm" ? "h-8 px-3 text-[13px]" : "h-9 px-4 text-[13.5px]",
    btnStyles[variant],
  );

export function IconBtn({ label, className, children, ...rest }: { label: string; className?: string; children: React.ReactNode } & React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button type="button" aria-label={label} title={label}
      className={cn("inline-grid size-8 shrink-0 place-items-center rounded-full text-ink-2 transition-colors hover:bg-black/[.05] hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-accent [&_svg]:size-4", className)}
      {...rest}>
      {children}
    </button>
  );
}

/* ---------- form controls ---------- */

/** Shared input chrome without size/colour, so callers can set those without class conflicts. */
export const inputBase =
  "rounded-xl text-ink placeholder:text-muted/70 hairline outline-none transition-shadow focus:shadow-[inset_0_0_0_1px_var(--accent),0_0_0_4px_var(--accent-soft)]";
export const inputCls = `${inputBase} h-10 w-full bg-white px-3 text-[14px]`;
export const labelCls = "mb-1.5 block text-[12.5px] font-medium text-ink-2";

export function Field({ label, hint, children, htmlFor }: { label: string; hint?: React.ReactNode; children: React.ReactNode; htmlFor?: string }) {
  return (
    <div>
      <label htmlFor={htmlFor} className={labelCls}>{label}</label>
      {children}
      {hint && <p className="mt-1.5 text-[12px] text-muted">{hint}</p>}
    </div>
  );
}

/** Segmented control with a sliding selection pill. */
export function Segmented<T extends string>({ options, value, onChange, size = "md", className, label }: {
  options: readonly { value: T; label: React.ReactNode }[] | readonly T[]; value: T; onChange: (v: T) => void; size?: "sm" | "md"; className?: string; label?: string;
}) {
  const id = useId();
  const opts = options.map((o) => (typeof o === "string" ? { value: o as T, label: o as React.ReactNode } : o)) as { value: T; label: React.ReactNode }[];
  return (
    <div role="radiogroup" aria-label={label} className={cn("inline-flex max-w-full items-center overflow-x-auto rounded-full bg-black/[.045] p-[3px]", className)}>
      {opts.map((o) => {
        const active = o.value === value;
        return (
          <button key={o.value} type="button" role="radio" aria-checked={active} onClick={() => onChange(o.value)}
            className={cn("relative shrink-0 rounded-full font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-accent",
              size === "sm" ? "h-7 px-2.5 text-[12.5px]" : "h-8 px-3.5 text-[13px]",
              active ? "text-ink" : "text-muted hover:text-ink")}>
            {active && <motion.span layoutId={`seg-${id}`} transition={SPRING} className="absolute inset-0 rounded-full bg-white shadow-[0_1px_2px_rgba(0,0,0,.08),0_2px_8px_-2px_rgba(0,0,0,.08)]" />}
            <span className="relative z-10 inline-flex items-center gap-1.5">{o.label}</span>
          </button>
        );
      })}
    </div>
  );
}

/** iOS-style switch with spring knob. */
export function Switch({ checked, onChange, label, size = "md", tone = "accent" }: { checked: boolean; onChange: (v: boolean) => void; label: string; size?: "sm" | "md"; tone?: "accent" | "human" | "mixed" }) {
  const on = { accent: "bg-accent", human: "bg-human", mixed: "bg-mixed" }[tone];
  const w = size === "sm" ? "w-8 h-[18px]" : "w-10 h-6";
  const k = size === "sm" ? "size-[14px]" : "size-5";
  return (
    <button type="button" role="switch" aria-checked={checked} aria-label={label} onClick={() => onChange(!checked)}
      className={cn("relative inline-flex shrink-0 items-center rounded-full p-[2px] transition-colors duration-300 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent", w, checked ? on : "bg-black/[.12]", checked ? "justify-end" : "justify-start")}>
      <motion.span layout transition={SPRING} className={cn("rounded-full bg-white shadow-[0_1px_3px_rgba(0,0,0,.25)]", k)} />
    </button>
  );
}

/** Range slider with filled track. */
export function Slider({ value, onChange, min = 0, max = 100, step = 1, label, color = "var(--accent)", className }: {
  value: number; onChange: (v: number) => void; min?: number; max?: number; step?: number; label: string; color?: string; className?: string;
}) {
  const p = ((value - min) / (max - min)) * 100;
  return (
    <input type="range" aria-label={label} min={min} max={max} step={step} value={value} onChange={(e) => onChange(Number(e.target.value))}
      className={cn(
        "h-1.5 w-full cursor-pointer appearance-none rounded-full outline-none focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-accent",
        "[&::-webkit-slider-thumb]:size-[18px] [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:bg-white [&::-webkit-slider-thumb]:shadow-[0_0_0_1px_rgba(0,0,0,.08),0_2px_6px_rgba(0,0,0,.2)] [&::-webkit-slider-thumb]:transition-transform active:[&::-webkit-slider-thumb]:scale-110",
        "[&::-moz-range-thumb]:size-[18px] [&::-moz-range-thumb]:rounded-full [&::-moz-range-thumb]:border-0 [&::-moz-range-thumb]:bg-white [&::-moz-range-thumb]:shadow-[0_0_0_1px_rgba(0,0,0,.08),0_2px_6px_rgba(0,0,0,.2)]",
        className,
      )}
      style={{ background: `linear-gradient(to right, ${color} ${p}%, rgba(0,0,0,.08) ${p}%)` }} />
  );
}

/* ---------- pills ---------- */

type Tone = "neutral" | "accent" | "human" | "ai" | "mixed" | "violet";
const toneCls: Record<Tone, string> = {
  neutral: "bg-bg-subtle text-ink-2 hairline",
  accent: "bg-accent-soft text-accent-ink",
  human: "bg-[#e7f7ee] text-[#0b7a3c]",
  ai: "bg-[#fff0eb] text-[#c2381b]",
  mixed: "bg-[#fff6e5] text-[#9a6200]",
  violet: "bg-[#f1edff] text-[#5b3fd6]",
};
export function Pill({ tone = "neutral", children, dot, className }: { tone?: Tone; children: React.ReactNode; dot?: boolean; className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2 py-[3px] text-[11.5px] font-medium leading-none", toneCls[tone], className)}>
      {dot && <span className="size-1.5 rounded-full bg-current opacity-80" />}
      {children}
    </span>
  );
}

export function StatusPill({ status }: { status: number }) {
  const tone: Tone = status < 300 ? "human" : status === 422 ? "mixed" : status < 500 ? "ai" : "ai";
  const text = { 200: "200 OK", 201: "201 Created", 202: "202 Accepted", 402: "402 Words", 422: "422 Fidelity", 429: "429 Limited", 503: "503 Busy" }[status] ?? String(status);
  return <Pill tone={tone} dot className="font-mono tabular-nums">{text}</Pill>;
}

export function MethodPill({ method }: { method: string }) {
  const c = method === "GET" ? "text-human bg-human/10" : method === "DELETE" ? "text-ai bg-ai/10" : "text-accent bg-accent/10";
  return <span className={cn("inline-flex h-5 items-center rounded-md px-1.5 font-mono text-[10.5px] font-semibold tracking-wide", c)}>{method}</span>;
}

export function Delta({ value, invert = false, format = (v: number) => `${Math.abs(v * 100).toFixed(1)}%`, className }: { value: number; invert?: boolean; format?: (v: number) => string; className?: string }) {
  const good = invert ? value < 0 : value >= 0;
  const Icon = value >= 0 ? ArrowUpRight : ArrowDownRight;
  return (
    <span className={cn("inline-flex items-center gap-0.5 rounded-full px-1.5 py-0.5 text-[11.5px] font-medium tabular-nums", good ? "bg-human/10 text-[#0b7a3c]" : "bg-ai/10 text-[#c2381b]", className)}>
      <Icon className="size-3" strokeWidth={2.25} />
      {format(value)}
    </span>
  );
}

export function Kbd({ children, className }: { children: React.ReactNode; className?: string }) {
  return <kbd className={cn("inline-flex h-5 min-w-5 items-center justify-center rounded-[5px] bg-white px-1 font-sans text-[11px] font-medium text-muted shadow-[inset_0_0_0_1px_var(--line),0_1px_0_var(--line)]", className)}>{children}</kbd>;
}

/* ---------- numbers ---------- */

/** Number that eases to each new value. */
export function AnimatedNumber({ value, format = (v: number) => Math.round(v).toLocaleString("en-US"), from, className }: { value: number; format?: (v: number) => string; from?: number; className?: string }) {
  const reduce = useReducedMotion();
  const mv = useMotionValue(from ?? value);
  const fmtRef = useRef(format);
  useEffect(() => { fmtRef.current = format; });
  const text = useTransform(mv, (v) => fmtRef.current(v));
  useEffect(() => {
    const c = animate(mv, value, { duration: reduce ? 0 : 0.9, ease: EASE });
    return () => c.stop();
  }, [mv, value, reduce]);
  return <motion.span className={cn("tabular-nums", className)}>{text}</motion.span>;
}

/* ---------- clipboard ---------- */

export function useCopy() {
  const [copied, setCopied] = useState(false);
  const t = useRef<ReturnType<typeof setTimeout> | null>(null);
  const copy = useCallback(async (v: string) => {
    try { await navigator.clipboard.writeText(v); } catch { /* clipboard may be blocked; still show feedback */ }
    setCopied(true);
    if (t.current) clearTimeout(t.current);
    t.current = setTimeout(() => setCopied(false), 1500);
  }, []);
  useEffect(() => () => { if (t.current) clearTimeout(t.current); }, []);
  return { copied, copy };
}

export function CopyButton({ value, label = "Copy", className, showLabel = false, size = "md", tone = "light" }: { value: string; label?: string; className?: string; showLabel?: boolean; size?: "xs" | "sm" | "md"; tone?: "light" | "dark" }) {
  const { copied, copy } = useCopy();
  return (
    <button type="button" onClick={() => copy(value)} aria-label={copied ? "Copied" : label}
      className={cn("inline-flex shrink-0 items-center gap-1.5 rounded-full text-[12.5px] font-medium transition-colors focus-visible:outline-2 focus-visible:outline-accent",
        size === "xs" ? "h-6 px-1" : size === "sm" ? "h-7 px-1.5" : "h-8 px-2",
        tone === "dark" ? "text-night-muted hover:bg-white/10 hover:text-white" : "text-ink-2 hover:bg-black/[.05] hover:text-ink", className)}>
      <span className="relative grid size-4 place-items-center">
        <AnimatePresence initial={false} mode="popLayout">
          {copied ? (
            <motion.span key="c" initial={{ scale: 0.4, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.4, opacity: 0 }} transition={{ duration: 0.2 }}>
              <Check className="size-4 text-human" strokeWidth={2.25} />
            </motion.span>
          ) : (
            <motion.span key="p" initial={{ scale: 0.4, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.4, opacity: 0 }} transition={{ duration: 0.2 }}>
              <Copy className="size-[15px]" strokeWidth={1.75} />
            </motion.span>
          )}
        </AnimatePresence>
      </span>
      {showLabel && <span>{copied ? "Copied" : label}</span>}
    </button>
  );
}

/* ---------- overlays ---------- */

const subscribe = () => () => {};
export const useIsClient = () => useSyncExternalStore(subscribe, () => true, () => false);

const FOCUSABLE = 'a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])';

/** Focus trap + Esc + scroll lock + focus restore for an open overlay. */
function useOverlay(open: boolean, onClose: () => void, ref: React.RefObject<HTMLElement | null>) {
  const closeRef = useRef(onClose);
  useEffect(() => { closeRef.current = onClose; });
  useEffect(() => {
    if (!open) return;
    const prev = document.activeElement as HTMLElement | null;
    const html = document.documentElement;
    const prevOverflow = html.style.overflow;
    html.style.overflow = "hidden";
    const t = setTimeout(() => {
      const el = ref.current;
      const target = el?.querySelector<HTMLElement>("[data-autofocus]") ?? el?.querySelector<HTMLElement>(FOCUSABLE) ?? el;
      target?.focus();
    }, 30);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") { e.stopPropagation(); closeRef.current(); }
      if (e.key === "Tab" && ref.current) {
        const items = Array.from(ref.current.querySelectorAll<HTMLElement>(FOCUSABLE)).filter((n) => n.offsetParent !== null);
        if (!items.length) return;
        const first = items[0], last = items[items.length - 1];
        if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
      }
    };
    document.addEventListener("keydown", onKey);
    return () => {
      clearTimeout(t);
      document.removeEventListener("keydown", onKey);
      html.style.overflow = prevOverflow;
      prev?.focus?.();
    };
  }, [open, ref]);
}

export function Modal({ open, onClose, title, desc, children, footer, size = "md", icon }: {
  open: boolean; onClose: () => void; title: React.ReactNode; desc?: React.ReactNode; children?: React.ReactNode; footer?: React.ReactNode; size?: "sm" | "md" | "lg"; icon?: React.ReactNode;
}) {
  const isClient = useIsClient();
  const ref = useRef<HTMLDivElement>(null);
  const titleId = useId();
  const reduce = useReducedMotion();
  useOverlay(open, onClose, ref);
  if (!isClient) return null;
  return createPortal(
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-[80] flex items-end justify-center p-0 sm:items-center sm:p-6">
          <motion.div className="absolute inset-0 bg-[rgba(15,17,22,.32)] backdrop-blur-[6px]" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.25 }} onClick={onClose} />
          <motion.div ref={ref} role="dialog" aria-modal="true" aria-labelledby={titleId} tabIndex={-1}
            initial={reduce ? { opacity: 0 } : { opacity: 0, y: 24, scale: 0.97 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={reduce ? { opacity: 0 } : { opacity: 0, y: 16, scale: 0.98 }}
            transition={{ duration: 0.38, ease: EASE }}
            className={cn("relative flex max-h-[92dvh] w-full flex-col overflow-hidden rounded-t-[24px] bg-white shadow-[var(--shadow-float)] outline-none ring-1 ring-black/5 sm:rounded-[24px]",
              size === "sm" ? "sm:max-w-[420px]" : size === "md" ? "sm:max-w-[520px]" : "sm:max-w-[720px]")}>
            <div className="flex items-start gap-3 px-6 pt-6">
              {icon}
              <div className="min-w-0 flex-1">
                <h2 id={titleId} className="font-display text-[19px] font-semibold tracking-[-0.02em] text-ink">{title}</h2>
                {desc && <p className="mt-1 text-[13.5px] leading-relaxed text-muted">{desc}</p>}
              </div>
              <IconBtn label="Close" onClick={onClose} className="-mr-2 -mt-1"><X strokeWidth={1.75} /></IconBtn>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto px-6 py-5">{children}</div>
            {footer && <div className="flex flex-wrap items-center justify-end gap-2 border-t border-line bg-bg-subtle/60 px-6 py-4">{footer}</div>}
          </motion.div>
        </div>
      )}
    </AnimatePresence>,
    document.body,
  );
}

export function Drawer({ open, onClose, title, subtitle, children, footer, side = "right", width = "max-w-[560px]" }: {
  open: boolean; onClose: () => void; title?: React.ReactNode; subtitle?: React.ReactNode; children: React.ReactNode; footer?: React.ReactNode; side?: "left" | "right"; width?: string;
}) {
  const isClient = useIsClient();
  const ref = useRef<HTMLDivElement>(null);
  const titleId = useId();
  const reduce = useReducedMotion();
  useOverlay(open, onClose, ref);
  if (!isClient) return null;
  const x = side === "right" ? "100%" : "-100%";
  return createPortal(
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-[70]">
          <motion.div className="absolute inset-0 bg-[rgba(15,17,22,.24)] backdrop-blur-[3px]" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose} />
          <motion.div ref={ref} role="dialog" aria-modal="true" aria-labelledby={title ? titleId : undefined} aria-label={title ? undefined : "Navigation"} tabIndex={-1}
            initial={reduce ? { opacity: 0 } : { x }} animate={reduce ? { opacity: 1 } : { x: 0 }} exit={reduce ? { opacity: 0 } : { x }}
            transition={{ type: "spring", stiffness: 380, damping: 40 }}
            className={cn("absolute inset-y-0 flex w-full flex-col bg-white shadow-[var(--shadow-float)] outline-none", side === "right" ? "right-0" : "left-0", width)}>
            {title && (
              <div className="flex items-start gap-3 border-b border-line px-5 py-4 sm:px-6">
                <div className="min-w-0 flex-1">
                  <h2 id={titleId} className="truncate text-[16px] font-semibold tracking-[-0.01em] text-ink">{title}</h2>
                  {subtitle && <div className="mt-1 text-[12.5px] text-muted">{subtitle}</div>}
                </div>
                <IconBtn label="Close" onClick={onClose} className="-mr-2"><X strokeWidth={1.75} /></IconBtn>
              </div>
            )}
            <div className="min-h-0 flex-1 overflow-y-auto">{children}</div>
            {footer && <div className="border-t border-line px-5 py-4 sm:px-6">{footer}</div>}
          </motion.div>
        </div>
      )}
    </AnimatePresence>,
    document.body,
  );
}

/** Lightweight anchored menu. */
export function Popover({ trigger, children, align = "end", className, label }: {
  trigger: (p: { open: boolean; toggle: () => void; props: React.ButtonHTMLAttributes<HTMLButtonElement> }) => React.ReactNode;
  children: (close: () => void) => React.ReactNode; align?: "start" | "end"; className?: string; label: string;
}) {
  const [open, setOpen] = useState(false);
  const wrap = useRef<HTMLDivElement>(null);
  const id = useId();
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => { if (!wrap.current?.contains(e.target as Node)) setOpen(false); };
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => { document.removeEventListener("mousedown", onDown); document.removeEventListener("keydown", onKey); };
  }, [open]);
  const close = () => setOpen(false);
  return (
    <div ref={wrap} className="relative">
      {trigger({ open, toggle: () => setOpen((o) => !o), props: { "aria-expanded": open, "aria-haspopup": "menu", "aria-controls": id, onClick: () => setOpen((o) => !o) } })}
      <AnimatePresence>
        {open && (
          <motion.div id={id} role="menu" aria-label={label}
            initial={{ opacity: 0, y: -6, scale: 0.98 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: -4, scale: 0.98 }} transition={{ duration: 0.18, ease: EASE }}
            className={cn("absolute top-[calc(100%+6px)] z-50 min-w-[220px] origin-top rounded-2xl bg-white p-1.5 shadow-[var(--shadow-float)] ring-1 ring-black/[.06]", align === "end" ? "right-0" : "left-0", className)}>
            {children(close)}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

export const menuItemCls = "flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-left text-[13.5px] text-ink-2 transition-colors hover:bg-bg-subtle hover:text-ink focus-visible:bg-bg-subtle focus-visible:outline-none [&_svg]:size-4 [&_svg]:text-muted";

/* ---------- tables ---------- */

export const th = "whitespace-nowrap px-4 py-2.5 text-left text-[11.5px] font-medium uppercase tracking-[0.06em] text-muted first:pl-5 last:pr-5 sm:first:pl-6 sm:last:pr-6";
export const td = "whitespace-nowrap px-4 py-3 text-[13.5px] text-ink-2 tabular-nums first:pl-5 last:pr-5 sm:first:pl-6 sm:last:pr-6";
export const trCls = "border-t border-line/70 transition-colors hover:bg-bg-subtle/60";

export function TableWrap({ children, className }: { children: React.ReactNode; className?: string }) {
  return <div className={cn("-mx-px overflow-x-auto", className)}><table className="w-full min-w-max border-collapse">{children}</table></div>;
}

/** Circular progress ring. */
export function Ring({ value, projected, size = 148, stroke = 12, children }: { value: number; projected?: number; size?: number; stroke?: number; children?: React.ReactNode }) {
  const r = (size - stroke) / 2, c = 2 * Math.PI * r;
  const v = Math.min(1, value);
  const p = projected ? Math.min(1, projected) : 0;
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }}>
      <svg viewBox={`0 0 ${size} ${size}`} className="-rotate-90" width={size} height={size} aria-hidden>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="#eef0f4" strokeWidth={stroke} />
        {projected !== undefined && (
          <motion.circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--mixed)" strokeOpacity={0.45} strokeWidth={stroke} strokeLinecap="round" strokeDasharray="2 5"
            initial={{ pathLength: 0 }} animate={{ pathLength: p }} transition={{ duration: 1.6, ease: EASE, delay: 0.5 }} />
        )}
        <motion.circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--accent)" strokeWidth={stroke} strokeLinecap="round"
          strokeDasharray={c} initial={{ strokeDashoffset: c }} animate={{ strokeDashoffset: c * (1 - v) }} transition={{ duration: 1.3, ease: EASE }} />
      </svg>
      <div className="absolute inset-0 grid place-items-center text-center">{children}</div>
    </div>
  );
}

export function Empty({ icon: Icon, title, desc, action }: { icon: React.ComponentType<{ className?: string; strokeWidth?: number }>; title: string; desc?: string; action?: React.ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center px-6 py-14 text-center">
      <span className="grid size-11 place-items-center rounded-2xl bg-bg-subtle hairline"><Icon className="size-5 text-muted" strokeWidth={1.75} /></span>
      <p className="mt-3 text-[14.5px] font-medium text-ink">{title}</p>
      {desc && <p className="mt-1 max-w-[320px] text-[13px] text-muted">{desc}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

/* ---------- loading and errors ---------- */

export function Skeleton({ className }: { className?: string }) {
  return <span aria-hidden className={cn("block animate-pulse rounded-lg bg-black/[.06]", className)} />;
}

/** Placeholder table rows while a list loads. */
export function SkeletonRows({ rows = 5, cols = 5 }: { rows?: number; cols?: number }) {
  return (
    <>
      {Array.from({ length: rows }, (_, i) => (
        <tr key={i} className="border-t border-line/70">
          {Array.from({ length: cols }, (_, j) => <td key={j} className={td}><Skeleton className={cn("h-3.5", j === 0 ? "w-32" : "w-16")} /></td>)}
        </tr>
      ))}
    </>
  );
}

/** An API error in the documented shape: message, code, request id, optional retry. */
export function ErrorNote({ error, onRetry, className, title }: { error: ApiClientError; onRetry?: () => void; className?: string; title?: string }) {
  return (
    <div role="alert" className={cn("flex items-start gap-3 rounded-2xl bg-[#fff4f0] p-4 text-[13px] ring-1 ring-inset ring-ai/20", className)}>
      <CircleAlert className="mt-0.5 size-4 shrink-0 text-[#c2381b]" strokeWidth={1.75} />
      <div className="min-w-0 flex-1">
        <p className="font-medium text-[#8f2a12]">{title ?? (error.code === "overloaded" ? "The models are busy" : error.code === "network_error" ? "Can't reach the API" : "Request failed")}</p>
        <p className="mt-0.5 leading-relaxed text-[#8f2a12]/90">{error.message}</p>
        <p className="mt-1.5 flex flex-wrap gap-x-3 gap-y-1 font-mono text-[11.5px] text-[#8f2a12]/70">
          {error.status > 0 && <span>HTTP {error.status}</span>}
          <span>{error.code}</span>
          {error.param && <span>param: {error.param}</span>}
          {error.request_id && <span>{error.request_id}</span>}
        </p>
      </div>
      {onRetry && (
        <button type="button" onClick={onRetry} className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full bg-white px-3 text-[12.5px] font-medium text-ink-2 hairline hover:text-ink">
          <RotateCcw className="size-3.5" strokeWidth={1.75} />Retry
        </button>
      )}
    </div>
  );
}
