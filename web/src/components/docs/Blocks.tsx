/**
 * Server-safe building blocks for docs content (Mintlify-style): callouts, steps, card grids,
 * tables, method pills, placeholder tags. No hooks, so they render in server components.
 */
import Link from "next/link";
import { ArrowRight, Info, Lightbulb, TriangleAlert, OctagonAlert, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/cn";
import type { Method } from "@/lib/docs/nav";

/* ---------- Prose ---------- */

/** Typography for long-form docs on dark surfaces. Applied once on the article wrapper. */
export const prose = cn(
  "text-[15.5px] leading-[1.75] text-night-ink/80",
  "[&_p]:my-4 [&_p:first-child]:mt-0",
  "[&_a:not([data-card])]:font-medium [&_a:not([data-card])]:text-[#7fb2ff] [&_a:not([data-card])]:underline [&_a:not([data-card])]:decoration-[#7fb2ff]/30 [&_a:not([data-card])]:underline-offset-4 [&_a:not([data-card]):hover]:decoration-[#7fb2ff]",
  "[&_strong]:font-semibold [&_strong]:text-night-ink",
  "[&_ul]:my-4 [&_ul]:list-disc [&_ul]:space-y-1.5 [&_ul]:pl-5 [&_ol]:my-4 [&_ol]:list-decimal [&_ol]:space-y-1.5 [&_ol]:pl-5 [&_li]:pl-1 [&_li::marker]:text-night-muted",
  "[&_:not(pre)>code]:rounded-md [&_:not(pre)>code]:bg-white/[.07] [&_:not(pre)>code]:px-1.5 [&_:not(pre)>code]:py-0.5 [&_:not(pre)>code]:font-mono [&_:not(pre)>code]:text-[0.86em] [&_:not(pre)>code]:text-night-ink [&_:not(pre)>code]:ring-1 [&_:not(pre)>code]:ring-inset [&_:not(pre)>code]:ring-white/[.06]",
);

export function H2({ id, children, level = 2 }: { id: string; children: React.ReactNode; level?: 2 | 3 }) {
  const Tag = level === 2 ? "h2" : "h3";
  return (
    <Tag id={id} className={cn(
      "group relative font-display font-semibold tracking-[-0.02em] text-night-ink",
      level === 2 ? "mt-14 mb-4 text-[24px] leading-tight" : "mt-10 mb-3 text-[18px] leading-snug",
    )}>
      <a href={`#${id}`} data-card className="absolute top-1/2 -left-6 hidden -translate-y-1/2 rounded p-1 text-night-muted opacity-0 transition-opacity group-hover:opacity-100 focus-visible:opacity-100 md:block" aria-label={`Link to ${typeof children === "string" ? children : "section"}`}>
        <svg viewBox="0 0 16 16" className="size-3.5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round"><path d="M3 6h10M3 10h10M6.5 2.5 5 13.5M11 2.5 9.5 13.5" /></svg>
      </a>
      {children}
    </Tag>
  );
}

/* ---------- Callouts ---------- */

const calloutTone: Record<"note" | "tip" | "warning" | "danger", { icon: LucideIcon; cls: string; icn: string; label: string }> = {
  note: { icon: Info, cls: "border-[#7fb2ff]/20 bg-[#0a6cff]/[.08]", icn: "text-[#7fb2ff]", label: "Note" },
  tip: { icon: Lightbulb, cls: "border-human/25 bg-human/[.08]", icn: "text-[#4ad08a]", label: "Tip" },
  warning: { icon: TriangleAlert, cls: "border-mixed/25 bg-mixed/[.08]", icn: "text-mixed", label: "Warning" },
  danger: { icon: OctagonAlert, cls: "border-ai/25 bg-ai/[.08]", icn: "text-[#ff8a70]", label: "Important" },
};

export function Callout({ type = "note", title, children }: { type?: keyof typeof calloutTone; title?: string; children: React.ReactNode }) {
  const t = calloutTone[type];
  return (
    <div role="note" className={cn("my-6 flex gap-3 rounded-2xl border px-4 py-3.5 text-[14.5px] leading-[1.65]", t.cls)}>
      <t.icon className={cn("mt-[3px] size-[18px] shrink-0", t.icn)} strokeWidth={1.75} aria-hidden />
      <div className="min-w-0 [&_p]:my-2 [&_p:first-child]:mt-0 [&_p:last-child]:mb-0">
        <p className="sr-only">{t.label}: </p>
        {title && <p className="!mb-1 font-semibold text-night-ink">{title}</p>}
        {children}
      </div>
    </div>
  );
}
export const Note = (p: { title?: string; children: React.ReactNode }) => <Callout type="note" {...p} />;
export const Tip = (p: { title?: string; children: React.ReactNode }) => <Callout type="tip" {...p} />;
export const Warning = (p: { title?: string; children: React.ReactNode }) => <Callout type="warning" {...p} />;

/* ---------- Steps ---------- */

export function Steps({ items }: { items: { title: string; body: React.ReactNode }[] }) {
  return (
    <ol className="!my-8 !list-none !space-y-0 !pl-0">
      {items.map((s, i) => (
        <li key={s.title} className="relative !pl-12 pb-8 last:pb-0">
          {i < items.length - 1 && <span aria-hidden className="absolute top-9 bottom-1 left-[15px] w-px bg-white/10" />}
          <span aria-hidden className="absolute top-0.5 left-0 grid size-8 place-items-center rounded-full bg-night-3 font-mono text-[13px] font-semibold text-night-ink ring-1 ring-white/10">{i + 1}</span>
          <p className="!mt-0 !mb-2 pt-1 text-[16px] font-semibold text-night-ink">{s.title}</p>
          <div className="[&>*:last-child]:mb-0">{s.body}</div>
        </li>
      ))}
    </ol>
  );
}

/* ---------- Cards ---------- */

export function Card({ href, title, icon: Icon, children, accent = "#7fb2ff" }: { href: string; title: string; icon?: LucideIcon; children?: React.ReactNode; accent?: string }) {
  return (
    <Link href={href} data-card
      className="group relative flex flex-col overflow-hidden rounded-2xl border border-night-line bg-night-2/60 p-5 no-underline transition-all duration-300 ease-[var(--ease-apple)] hover:-translate-y-0.5 hover:border-white/15 hover:bg-night-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent">
      {Icon && (
        <span className="mb-4 grid size-9 place-items-center rounded-xl bg-white/[.05] ring-1 ring-inset ring-white/10" style={{ color: accent }}>
          <Icon className="size-[18px]" strokeWidth={1.75} />
        </span>
      )}
      <span className="flex items-center gap-1.5 text-[15px] font-semibold text-night-ink">
        {title}
        <ArrowRight className="size-3.5 -translate-x-1 opacity-0 transition-all duration-300 group-hover:translate-x-0 group-hover:opacity-100" />
      </span>
      {children && <span className="mt-1.5 text-[14px] leading-relaxed text-night-muted">{children}</span>}
    </Link>
  );
}

export function CardGrid({ children, cols = 2 }: { children: React.ReactNode; cols?: 2 | 3 }) {
  return <div className={cn("my-6 grid gap-3 sm:grid-cols-2", cols === 3 && "lg:grid-cols-3")}>{children}</div>;
}

/* ---------- Tables ---------- */

export function DocTable({ head, rows, className }: { head: React.ReactNode[]; rows: React.ReactNode[][]; className?: string }) {
  return (
    <div className={cn("my-6 overflow-x-auto rounded-2xl border border-night-line", className)}>
      <table className="w-full min-w-[520px] border-collapse text-left text-[14px]">
        <thead>
          <tr className="bg-white/[.03]">
            {head.map((h, i) => <th key={i} scope="col" className="border-b border-night-line px-4 py-2.5 text-[12.5px] font-semibold tracking-wide text-night-muted">{h}</th>)}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i} className="border-b border-night-line transition-colors last:border-0 hover:bg-white/[.02]">
              {r.map((c, j) => <td key={j} className={cn("px-4 py-3 align-top leading-relaxed", j === 0 ? "text-night-ink" : "text-night-ink/75")}>{c}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/* ---------- Pills & tags ---------- */

const methodTone: Record<Method, string> = {
  GET: "bg-human/15 text-[#4ad08a] ring-human/25",
  POST: "bg-accent/18 text-[#7fb2ff] ring-accent/30",
  DELETE: "bg-ai/15 text-[#ff8a70] ring-ai/25",
};
export function MethodPill({ method, size = "md", className }: { method: Method; size?: "xs" | "md"; className?: string }) {
  return (
    <span className={cn(
      "inline-flex shrink-0 items-center justify-center rounded-md font-mono font-semibold ring-1 ring-inset",
      size === "xs" ? "h-[18px] min-w-[38px] px-1 text-[9.5px] tracking-wide" : "h-6 px-2 text-[11.5px] tracking-wide",
      methodTone[method], className,
    )}>{method === "DELETE" ? "DEL" : method}</span>
  );
}

/** Dark-surface marker for placeholder numbers and policies (the docs equivalent of <DemoNote />). */
export function Placeholder({ children = "Placeholder", className }: { children?: React.ReactNode; className?: string }) {
  return <span className={cn("inline-flex items-center gap-1 rounded-md bg-mixed/12 px-1.5 py-0.5 align-middle font-mono text-[10.5px] font-medium uppercase tracking-wider text-mixed ring-1 ring-inset ring-mixed/20", className)}>{children}</span>;
}

export function Source({ children }: { children: React.ReactNode }) {
  return <span className="mt-1 block text-[12px] leading-snug text-night-muted">Source: {children}</span>;
}

export function Kbd({ children, className }: { children: React.ReactNode; className?: string }) {
  return <kbd className={cn("inline-flex h-5 min-w-5 items-center justify-center rounded-[5px] border border-white/10 bg-white/[.06] px-1 font-sans text-[11px] font-medium text-night-muted", className)}>{children}</kbd>;
}

/** Field name in tables (monospace, bright). */
export const F = ({ children }: { children: React.ReactNode }) => <code className="font-mono text-[13px] text-night-ink">{children}</code>;
