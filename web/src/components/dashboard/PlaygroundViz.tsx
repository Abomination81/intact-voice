"use client";
/** Visual pieces for the dashboard Playground: span-marked text, sentence heatmaps, word diff, stage timeline, score bars. */
import { motion } from "motion/react";
import { Check, CircleDashed, LoaderCircle, Minus, X } from "lucide-react";
import type { DiffOp } from "contract";
import { cn } from "@/lib/cn";
import { EASE } from "./ui";

export type Sentence = { text: string; start: number; end: number; ai_likelihood: number; calibrated_likelihood?: number; signals: string[]; explanations?: { id: string; label: string; why: string; match?: string }[] };

/* ---------- colours ---------- */

export const verdictTone = (v?: string) => (v === "likely_human" ? "human" : v === "likely_ai" ? "ai" : "mixed") as "human" | "ai" | "mixed";
export const verdictLabel = (v?: string) => (v === "likely_human" ? "Likely human" : v === "likely_ai" ? "Likely AI" : "Mixed");

/** Background for a sentence by AI-likelihood: green → amber → red, stronger as it moves away from the band edge. */
export function heat(p: number) {
  if (p < 0.35) return `rgba(18,161,80,${(0.08 + (0.35 - p) * 0.35).toFixed(3)})`;
  if (p <= 0.7) return `rgba(245,165,36,${(0.14 + (p - 0.35) * 0.4).toFixed(3)})`;
  return `rgba(255,90,54,${(0.16 + (p - 0.7) * 0.6).toFixed(3)})`;
}

/* ---------- span-marked text ---------- */

export type Mark = { start: number; end: number; id: string; className?: string; style?: React.CSSProperties; title?: string; onClick?: () => void; onHover?: (on: boolean) => void };

/** Renders `text` with non-overlapping marks over [start, end) character spans (overlaps keep the first). */
export function MarkedText({ text, marks, className }: { text: string; marks: Mark[]; className?: string }) {
  const sorted = [...marks].filter((m) => m.end > m.start && m.start >= 0 && m.end <= text.length).sort((a, b) => a.start - b.start);
  const out: React.ReactNode[] = [];
  let at = 0;
  for (const m of sorted) {
    if (m.start < at) continue;
    if (m.start > at) out.push(text.slice(at, m.start));
    const interactive = !!m.onClick;
    out.push(
      <mark key={m.id} title={m.title} style={m.style}
        onMouseEnter={() => m.onHover?.(true)} onMouseLeave={() => m.onHover?.(false)} onClick={m.onClick}
        role={interactive ? "button" : undefined} tabIndex={interactive ? 0 : undefined}
        onKeyDown={interactive ? (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); m.onClick!(); } } : undefined}
        className={cn("rounded-[4px] bg-transparent text-inherit transition-[box-shadow,background-color] duration-200", interactive && "cursor-pointer focus-visible:outline-2 focus-visible:outline-accent", m.className)}>
        {text.slice(m.start, m.end)}
      </mark>,
    );
    at = m.end;
  }
  if (at < text.length) out.push(text.slice(at));
  return <p className={cn("whitespace-pre-wrap break-words text-[14.5px] leading-[1.8] text-ink", className)}>{out}</p>;
}

/** Sentence heatmap with hover titles and click-to-select. */
export function Heatmap({ text, sentences, selected, onSelect, calibrated = false }: { text: string; sentences: Sentence[]; selected: number | null; onSelect: (i: number | null) => void; calibrated?: boolean }) {
  return (
    <MarkedText text={text} marks={sentences.map((s, i) => {
      const p = calibrated && s.calibrated_likelihood !== undefined ? s.calibrated_likelihood : s.ai_likelihood;
      return {
        id: `s${i}`, start: s.start, end: s.end, style: { backgroundColor: heat(p) },
        className: cn("px-[1px] [box-decoration-break:clone]", selected === i && "shadow-[0_0_0_2px_var(--ink)]"),
        title: `${Math.round(p * 100)}% AI-likelihood${s.explanations?.length ? " · " + s.explanations.map((x) => x.label).join(", ") : s.signals.length ? " · " + s.signals.join(", ") : ""}`,
        onClick: () => onSelect(selected === i ? null : i),
      };
    })} />
  );
}

export function HeatLegend() {
  return (
    <div className="flex flex-wrap items-center gap-3 text-[11.5px] text-muted">
      {[["Likely human", heat(0.1)], ["Mixed", heat(0.55)], ["Likely AI", heat(0.9)]].map(([l, c]) => (
        <span key={l} className="inline-flex items-center gap-1.5"><span className="h-3 w-5 rounded-[3px] ring-1 ring-inset ring-black/5" style={{ background: c }} />{l}</span>
      ))}
    </div>
  );
}

/** Detail for one selected sentence: score and the named signals with their explanations. */
export function SentenceDetail({ s, onClose }: { s: Sentence; onClose: () => void }) {
  return (
    <motion.div initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.25, ease: EASE }} className="rounded-2xl bg-bg-subtle/80 p-3.5 hairline">
      <div className="flex items-start justify-between gap-3">
        <p className="text-[12.5px] text-muted">Sentence · <b className="font-semibold tabular-nums text-ink">{Math.round(s.ai_likelihood * 100)}%</b> AI-likelihood{s.calibrated_likelihood !== undefined && <> · calibrated <b className="font-semibold tabular-nums text-ink">{Math.round(s.calibrated_likelihood * 100)}%</b></>}</p>
        <button type="button" onClick={onClose} aria-label="Close sentence detail" className="grid size-6 place-items-center rounded-full text-muted hover:bg-black/[.05] hover:text-ink"><X className="size-3.5" /></button>
      </div>
      <p className="mt-1 text-[13px] italic text-ink-2">“{s.text}”</p>
      {s.explanations?.length ? (
        <ul className="mt-2.5 space-y-2">
          {s.explanations.map((x, i) => (
            <li key={x.id + i} className="text-[12.5px]">
              <span className="font-medium text-ink">{x.label}</span>{x.match && <> · <code className="rounded bg-white px-1 font-mono text-[11.5px] text-[#c2381b] hairline">{x.match}</code></>}
              <p className="text-muted">{x.why}</p>
            </li>
          ))}
        </ul>
      ) : s.signals.length ? <p className="mt-2 font-mono text-[12px] text-ink-2">{s.signals.join(" · ")}</p> : <p className="mt-2 text-[12.5px] text-muted">No named signals in this sentence; the score comes from the detectors.</p>}
    </motion.div>
  );
}

/* ---------- word diff ---------- */

export function DiffView({ ops }: { ops: DiffOp[] }) {
  const del = "rounded-[3px] bg-[#ffe9e3] px-[1px] text-[#b42318] line-through decoration-[#b42318]/50";
  const ins = "rounded-[3px] bg-[#e3f7ea] px-[1px] text-[#0b7a3c]";
  return (
    <p className="whitespace-pre-wrap break-words text-[14.5px] leading-[1.8] text-ink">
      {ops.map((o, i) => o.op === "equal" ? <span key={i}>{o.text}</span>
        : o.op === "insert" ? <ins key={i} className={cn(ins, "no-underline")}>{o.text}</ins>
          : o.op === "delete" ? <del key={i} className={del}>{o.text}</del>
            : <span key={i}><del className={del}>{o.from}</del><ins className={cn(ins, "no-underline")}>{o.to}</ins></span>)}
    </p>
  );
}

/* ---------- pipeline timeline ---------- */

export type StageState = { status: "pending" | "active" | "done" | "skipped"; done?: number; total?: number; ms?: number; note?: string };

export function StageTimeline({ stages, order }: { stages: Record<string, StageState>; order: readonly string[] }) {
  return (
    <ol className="grid grid-cols-2 gap-2 sm:grid-cols-5">
      {order.map((name, i) => {
        const s = stages[name] ?? { status: "pending" };
        const pct = s.total ? Math.min(1, (s.done ?? 0) / s.total) : null;
        return (
          <motion.li key={name} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.03 }}
            className={cn("relative overflow-hidden rounded-xl px-3 py-2 text-[12.5px] transition-colors",
              s.status === "active" ? "bg-accent-soft text-accent-ink ring-1 ring-inset ring-accent/30" : s.status === "done" ? "bg-[#e7f7ee] text-[#0b7a3c]" : s.status === "skipped" ? "bg-bg-subtle text-muted/70" : "bg-bg-subtle text-muted")}>
            <span className="flex items-center gap-1.5">
              {s.status === "active" ? <LoaderCircle className="size-3.5 animate-spin" /> : s.status === "done" ? <Check className="size-3.5" strokeWidth={2.5} /> : s.status === "skipped" ? <Minus className="size-3.5" /> : <CircleDashed className="size-3.5" />}
              <span className="font-medium">{name}</span>
              {s.ms !== undefined && s.status === "done" && <span className="ml-auto font-mono text-[11px] opacity-80">{s.ms >= 1000 ? `${(s.ms / 1000).toFixed(1)}s` : `${s.ms}ms`}</span>}
            </span>
            {s.total ? <span className="mt-0.5 block font-mono text-[11px] tabular-nums opacity-80">{s.done ?? 0}/{s.total}</span> : s.note ? <span className="mt-0.5 block truncate text-[11px] opacity-80" title={s.note}>{s.note}</span> : null}
            {pct !== null && s.status === "active" && <motion.span className="absolute inset-x-0 bottom-0 h-[3px] origin-left bg-accent" animate={{ scaleX: pct }} transition={{ duration: 0.4 }} />}
          </motion.li>
        );
      })}
    </ol>
  );
}

/* ---------- score bars ---------- */

/** Per-detector bars, optionally before → after. */
export function DetectorBars({ before, after }: { before: Record<string, number>; after?: Record<string, number> | null }) {
  const names = Array.from(new Set([...Object.keys(before), ...Object.keys(after ?? {})])).sort();
  if (!names.length) return <p className="text-[12.5px] text-muted">No per-detector scores in this response.</p>;
  return (
    <ul className="space-y-3">
      {names.map((n, i) => (
        <li key={n}>
          <div className="flex items-baseline justify-between text-[12.5px]">
            <span className="font-mono text-ink-2">{n}</span>
            <span className="tabular-nums text-muted">{before[n] !== undefined ? `${Math.round(before[n] * 100)}%` : "—"}{after && <> → <b className="font-semibold text-ink">{after[n] !== undefined ? `${Math.round(after[n] * 100)}%` : "—"}</b></>}</span>
          </div>
          <div className="mt-1 space-y-1">
            <div className="h-1.5 overflow-hidden rounded-full bg-black/[.06]"><motion.div className="h-full rounded-full" style={{ background: after ? "rgba(16,24,40,.28)" : barColor(before[n] ?? 0) }} initial={{ width: 0 }} animate={{ width: `${(before[n] ?? 0) * 100}%` }} transition={{ duration: 0.8, delay: i * 0.05, ease: EASE }} /></div>
            {after && <div className="h-1.5 overflow-hidden rounded-full bg-black/[.06]"><motion.div className="h-full rounded-full" style={{ background: barColor(after[n] ?? 0) }} initial={{ width: 0 }} animate={{ width: `${(after[n] ?? 0) * 100}%` }} transition={{ duration: 0.8, delay: 0.2 + i * 0.05, ease: EASE }} /></div>}
          </div>
        </li>
      ))}
    </ul>
  );
}
const barColor = (p: number) => (p < 0.35 ? "var(--human)" : p <= 0.7 ? "var(--mixed)" : "var(--ai)");

export function OkIcon({ ok }: { ok: boolean }) {
  return (
    <span className={cn("grid size-5 shrink-0 place-items-center rounded-full text-white", ok ? "bg-human" : "bg-mixed")}>
      {ok ? <Check className="size-3" strokeWidth={3} /> : <X className="size-3" strokeWidth={3} />}
    </span>
  );
}
