"use client";
import { motion, useInView } from "motion/react";
import { useId, useMemo, useRef, useState } from "react";
import { cn } from "@/lib/cn";

const EASE = [0.22, 1, 0.36, 1] as const;

function pathFrom(values: number[], w: number, h: number, max: number, pad = 4) {
  const step = (w - pad * 2) / Math.max(1, values.length - 1);
  const pts = values.map((v, i) => [pad + i * step, h - pad - (v / max) * (h - pad * 2)] as const);
  // Smooth with a simple cardinal spline
  let d = `M${pts[0][0]},${pts[0][1]}`;
  for (let i = 1; i < pts.length; i++) {
    const [x0, y0] = pts[i - 1], [x1, y1] = pts[i];
    const cx = (x0 + x1) / 2;
    d += ` C${cx},${y0} ${cx},${y1} ${x1},${y1}`;
  }
  return { d, pts };
}

/** Animated area chart with hover readout. Works on light and dark surfaces. */
export function AreaChart({ series, labels, height = 220, color = "var(--accent)", dark = false, format = (v: number) => v.toLocaleString(), className, secondary }: {
  series: number[]; labels?: string[]; height?: number; color?: string; dark?: boolean; format?: (v: number) => string; className?: string;
  secondary?: { values: number[]; color: string; label: string };
}) {
  const ref = useRef<SVGSVGElement>(null);
  const inView = useInView(ref, { once: true, margin: "-60px" });
  const id = useId().replace(/:/g, "");
  const W = 800, H = height;
  const max = Math.max(...series, ...(secondary?.values ?? [0])) * 1.12 || 1;
  const { d, pts } = useMemo(() => pathFrom(series, W, H, max), [series, H, max]);
  const sec = useMemo(() => (secondary ? pathFrom(secondary.values, W, H, max) : null), [secondary, H, max]);
  const [hover, setHover] = useState<number | null>(null);
  const grid = dark ? "rgba(255,255,255,.06)" : "rgba(11,27,63,.06)";

  return (
    <div className={cn("relative", className)}>
      <svg ref={ref} viewBox={`0 0 ${W} ${H}`} className="w-full overflow-visible" preserveAspectRatio="none" style={{ height }}
        onMouseMove={(e) => {
          const r = e.currentTarget.getBoundingClientRect();
          const x = ((e.clientX - r.left) / r.width) * W;
          setHover(Math.max(0, Math.min(series.length - 1, Math.round(((x - 4) / (W - 8)) * (series.length - 1)))));
        }}
        onMouseLeave={() => setHover(null)}>
        <defs>
          <linearGradient id={`ag-${id}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor={color} stopOpacity={dark ? 0.35 : 0.22} />
            <stop offset="1" stopColor={color} stopOpacity="0" />
          </linearGradient>
        </defs>
        {[0.25, 0.5, 0.75].map((g) => <line key={g} x1="0" x2={W} y1={H * g} y2={H * g} stroke={grid} strokeDasharray="3 5" />)}
        <motion.path d={`${d} L${pts.at(-1)![0]},${H} L${pts[0][0]},${H} Z`} fill={`url(#ag-${id})`}
          initial={{ opacity: 0 }} animate={inView ? { opacity: 1 } : {}} transition={{ duration: 1.2, delay: 0.4 }} />
        {sec && (
          <motion.path d={sec.d} fill="none" stroke={secondary!.color} strokeWidth={1.75} strokeDasharray="4 5" vectorEffect="non-scaling-stroke"
            initial={{ pathLength: 0 }} animate={inView ? { pathLength: 1 } : {}} transition={{ duration: 1.6, ease: EASE, delay: 0.2 }} />
        )}
        <motion.path d={d} fill="none" stroke={color} strokeWidth={2.25} vectorEffect="non-scaling-stroke" strokeLinecap="round"
          initial={{ pathLength: 0 }} animate={inView ? { pathLength: 1 } : {}} transition={{ duration: 1.6, ease: EASE }} />
        {hover !== null && (
          <g>
            <line x1={pts[hover][0]} x2={pts[hover][0]} y1={0} y2={H} stroke={dark ? "rgba(255,255,255,.18)" : "rgba(11,27,63,.15)"} vectorEffect="non-scaling-stroke" />
            <circle cx={pts[hover][0]} cy={pts[hover][1]} r={4.5} fill={dark ? "#0B1B3F" : "#fff"} stroke={color} strokeWidth={2} vectorEffect="non-scaling-stroke" />
          </g>
        )}
      </svg>
      {hover !== null && (
        <div className={cn("pointer-events-none absolute top-2 rounded-lg px-2.5 py-1.5 text-[12px] shadow-lg", dark ? "bg-night-3 text-night-ink ring-1 ring-white/10" : "bg-white text-ink hairline")}
          style={{ left: `clamp(0px, calc(${(pts[hover][0] / W) * 100}% - 60px), calc(100% - 140px))` }}>
          {labels?.[hover] && <p className={dark ? "text-night-muted" : "text-muted"}>{labels[hover]}</p>}
          <p className="font-medium tabular-nums">{format(series[hover])}</p>
          {secondary && <p className="tabular-nums" style={{ color: secondary.color }}>{secondary.label}: {format(secondary.values[hover])}</p>}
        </div>
      )}
    </div>
  );
}

export function Sparkline({ values, color = "var(--accent)", className }: { values: number[]; color?: string; className?: string }) {
  const max = Math.max(...values) * 1.1 || 1;
  const { d } = pathFrom(values, 120, 36, max, 2);
  return (
    <svg viewBox="0 0 120 36" className={cn("h-9 w-[120px]", className)}>
      <motion.path d={d} fill="none" stroke={color} strokeWidth={1.75} strokeLinecap="round"
        initial={{ pathLength: 0 }} whileInView={{ pathLength: 1 }} viewport={{ once: true }} transition={{ duration: 1.2, ease: EASE }} />
    </svg>
  );
}

/** Vertical bars, stacked optional. */
export function Bars({ data, height = 180, dark = false, className }: {
  data: { label: string; parts: { value: number; color: string }[] }[]; height?: number; dark?: boolean; className?: string;
}) {
  const max = Math.max(...data.map((d) => d.parts.reduce((s, p) => s + p.value, 0))) * 1.1 || 1;
  return (
    <div className={cn("flex items-end gap-[6px]", className)} style={{ height }}>
      {data.map((d, i) => (
        <div key={d.label + i} className="group relative flex h-full flex-1 flex-col justify-end">
          {d.parts.map((p, j) => (
            <motion.div key={j} className={cn("w-full first:rounded-t-[5px]", j === d.parts.length - 1 && "rounded-b-[2px]")} style={{ background: p.color }}
              initial={{ height: 0 }} whileInView={{ height: `${(p.value / max) * 100}%` }} viewport={{ once: true }}
              transition={{ duration: 0.9, delay: i * 0.02, ease: EASE }} />
          ))}
          <span className={cn("pointer-events-none absolute -top-7 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-md px-1.5 py-0.5 text-[11px] opacity-0 transition-opacity group-hover:opacity-100", dark ? "bg-night-3 text-night-ink" : "bg-ink text-white")}>
            {d.parts.reduce((s, p) => s + p.value, 0).toLocaleString()}
          </span>
        </div>
      ))}
    </div>
  );
}

/** Semi-circular gauge, 0..1. Colors shift human → mixed → ai. */
export function Gauge({ value, size = 220, label = "AI likelihood", dark = false, animate: anim = true }: { value: number; size?: number; label?: string; dark?: boolean; animate?: boolean }) {
  const r = 90, c = Math.PI * r;
  const color = value < 0.35 ? "var(--human)" : value < 0.65 ? "var(--mixed)" : "var(--ai)";
  return (
    <div className="relative" style={{ width: size, height: size * 0.62 }}>
      <svg viewBox="0 0 220 130" className="w-full">
        <path d="M20 115 A90 90 0 0 1 200 115" fill="none" stroke={dark ? "rgba(255,255,255,.08)" : "#E8ECF5"} strokeWidth="14" strokeLinecap="round" />
        <motion.path d="M20 115 A90 90 0 0 1 200 115" fill="none" stroke={color} strokeWidth="14" strokeLinecap="round"
          strokeDasharray={c} initial={{ strokeDashoffset: c }} animate={{ strokeDashoffset: c * (1 - value) }}
          transition={{ duration: anim ? 1.4 : 0, ease: EASE }} />
      </svg>
      <div className="absolute inset-x-0 bottom-0 text-center">
        <p className={cn("font-display text-[34px] font-semibold tabular-nums tracking-tight", dark ? "text-night-ink" : "text-ink")}>{Math.round(value * 100)}%</p>
        <p className={cn("text-[12px]", dark ? "text-night-muted" : "text-muted")}>{label}</p>
      </div>
    </div>
  );
}

/** Thin horizontal meter for tables and cards. */
export function Meter({ value, color = "var(--accent)", className }: { value: number; color?: string; className?: string }) {
  return (
    <div className={cn("h-1.5 w-full overflow-hidden rounded-full bg-black/[.06]", className)}>
      <motion.div className="h-full rounded-full" style={{ background: color }} initial={{ width: 0 }} whileInView={{ width: `${Math.min(100, value * 100)}%` }} viewport={{ once: true }} transition={{ duration: 1.1, ease: EASE }} />
    </div>
  );
}
