"use client";
/** Console-specific visualisations that the shared Charts module doesn't cover. */
import { motion, useInView } from "motion/react";
import { useRef, useState } from "react";
import { Sparkline } from "@/components/charts/Charts";
import { cn } from "@/lib/cn";
import { AnimatedNumber, Delta, EASE } from "./ui";

export function Legend({ items, className }: { items: { label: string; color: string; dashed?: boolean }[]; className?: string }) {
  return (
    <div className={cn("flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[12.5px] text-muted", className)}>
      {items.map((i) => (
        <span key={i.label} className="inline-flex items-center gap-1.5">
          {i.dashed ? (
            <svg width="16" height="4" aria-hidden><line x1="0" x2="16" y1="2" y2="2" stroke={i.color} strokeWidth="2" strokeDasharray="3 3" /></svg>
          ) : (
            <span className="size-2 rounded-[3px]" style={{ background: i.color }} />
          )}
          {i.label}
        </span>
      ))}
    </div>
  );
}

export function KpiTile({ label, value, format, delta, deltaInvert, deltaFormat, series, color = "var(--accent)", foot, className, icon: Icon }: {
  label: string; value: number; format: (v: number) => string; delta?: number; deltaInvert?: boolean; deltaFormat?: (v: number) => string;
  series?: number[]; color?: string; foot?: React.ReactNode; className?: string; icon?: React.ComponentType<{ className?: string; strokeWidth?: number }>;
}) {
  return (
    <motion.div whileHover={{ y: -2 }} transition={{ duration: 0.25, ease: EASE }}
      className={cn("group relative flex min-w-0 flex-col overflow-hidden rounded-[20px] bg-white p-4 hairline shadow-[var(--shadow-card)] sm:p-5", className)}>
      <div className="flex items-center justify-between gap-2">
        <p className="inline-flex min-w-0 items-center gap-1.5 truncate text-[12.5px] font-medium text-muted">
          {Icon && <Icon className="size-3.5 shrink-0" strokeWidth={1.75} />}
          {label}
        </p>
        {delta !== undefined && <Delta value={delta} invert={deltaInvert} format={deltaFormat} />}
      </div>
      <p className="mt-2 font-display text-[24px] font-semibold leading-none tracking-[-0.025em] text-ink sm:text-[27px]">
        <AnimatedNumber value={value} from={0} format={format} />
      </p>
      <div className="mt-auto flex items-end justify-between gap-2 pt-3">
        <p className="min-w-0 text-[11.5px] leading-snug text-muted max-sm:hidden">{foot}</p>
        {series && series.length > 1 && <div className="w-[88px] shrink-0 opacity-90 [&>svg]:h-8! [&>svg]:w-full!"><Sparkline values={series} color={color} /></div>}
      </div>
    </motion.div>
  );
}

/**
 * Cumulative usage against the plan quota, with an end-of-period projection.
 * `values` are cumulative per elapsed day; `days` is the full period length.
 */
export function QuotaChart({ values, days, quota, projected, labels, format, height = 240 }: {
  values: number[]; days: number; quota: number; projected: number; labels: string[]; format: (v: number) => string; height?: number;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const inView = useInView(ref, { once: true, margin: "-40px" });
  const [hover, setHover] = useState<number | null>(null);
  const W = 800, H = height, P = 6;
  const max = Math.max(projected, quota) * 1.12;
  const x = (i: number) => P + (i / (days - 1)) * (W - P * 2);
  const y = (v: number) => H - P - (v / max) * (H - P * 2);
  const pts = values.map((v, i) => [x(i), y(v)] as const);
  const line = pts.map((p, i) => `${i ? "L" : "M"}${p[0]},${p[1]}`).join(" ");
  const area = `${line} L${pts.at(-1)![0]},${H} L${pts[0][0]},${H} Z`;
  const last = values.length - 1;
  const proj = `M${x(last)},${y(values[last])} L${x(days - 1)},${y(projected)}`;
  const rate = (projected - values[last]) / (days - 1 - last);
  const crossI = values[last] >= quota ? last : last + (quota - values[last]) / rate;
  const qY = (y(quota) / H) * 100;

  return (
    <div ref={ref} className="relative" style={{ height }}>
      <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className="absolute inset-0 size-full overflow-visible" aria-hidden
        onMouseMove={(e) => {
          const r = e.currentTarget.getBoundingClientRect();
          const i = Math.round((((e.clientX - r.left) / r.width) * W - P) / (W - P * 2) * (days - 1));
          setHover(i >= 0 && i < values.length ? i : null);
        }}
        onMouseLeave={() => setHover(null)}>
        <defs>
          <linearGradient id="qc-fill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="var(--accent)" stopOpacity="0.22" />
            <stop offset="1" stopColor="var(--accent)" stopOpacity="0" />
          </linearGradient>
        </defs>
        {[0.25, 0.5, 0.75].map((g) => <line key={g} x1="0" x2={W} y1={H * g} y2={H * g} stroke="rgba(16,24,40,.06)" strokeDasharray="3 5" vectorEffect="non-scaling-stroke" />)}
        {crossI < days - 1 && <rect x={x(crossI)} y={0} width={W - x(crossI)} height={y(quota)} fill="var(--mixed)" opacity={0.06} />}
        <line x1="0" x2={W} y1={y(quota)} y2={y(quota)} stroke="var(--ink)" strokeOpacity={0.55} strokeDasharray="6 5" strokeWidth={1.25} vectorEffect="non-scaling-stroke" />
        <motion.path d={area} fill="url(#qc-fill)" initial={{ opacity: 0 }} animate={inView ? { opacity: 1 } : {}} transition={{ duration: 1, delay: 0.3 }} />
        <motion.path d={line} fill="none" stroke="var(--accent)" strokeWidth={2.25} strokeLinejoin="round" vectorEffect="non-scaling-stroke"
          initial={{ pathLength: 0 }} animate={inView ? { pathLength: 1 } : {}} transition={{ duration: 1.3, ease: EASE }} />
        <motion.path d={proj} fill="none" stroke="var(--mixed)" strokeWidth={2} strokeDasharray="2 6" strokeLinecap="round" vectorEffect="non-scaling-stroke"
          initial={{ opacity: 0 }} animate={inView ? { opacity: 1 } : {}} transition={{ duration: 0.6, delay: 1.2 }} />
        {hover !== null && <line x1={x(hover)} x2={x(hover)} y1={0} y2={H} stroke="rgba(16,24,40,.15)" vectorEffect="non-scaling-stroke" />}
      </svg>
      {/* HTML overlays keep text crisp regardless of aspect ratio */}
      <span className="pointer-events-none absolute right-0 -translate-y-full pb-1 text-[11px] font-medium text-ink-2" style={{ top: `${qY}%` }}>
        Plan · {format(quota)}
      </span>
      <motion.span initial={{ opacity: 0, scale: 0.6 }} animate={inView ? { opacity: 1, scale: 1 } : {}} transition={{ delay: 1.4, duration: 0.4 }}
        className="pointer-events-none absolute size-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-white ring-2 ring-mixed"
        style={{ left: `${(x(days - 1) / W) * 100}%`, top: `${(y(projected) / H) * 100}%` }} />
      <motion.span initial={{ opacity: 0 }} animate={inView ? { opacity: 1 } : {}} transition={{ delay: 1.5 }}
        className="pointer-events-none absolute -translate-x-full -translate-y-1/2 whitespace-nowrap rounded-md bg-[#fff6e5] px-1.5 py-0.5 pr-2 text-[11px] font-medium text-[#9a6200] tabular-nums"
        style={{ left: `calc(${(x(days - 1) / W) * 100}% - 10px)`, top: `${(y(projected) / H) * 100}%` }}>
        Projected {format(projected)}
      </motion.span>
      <motion.span initial={{ opacity: 0, scale: 0.6 }} animate={inView ? { opacity: 1, scale: 1 } : {}} transition={{ delay: 1.1, duration: 0.4 }}
        className="pointer-events-none absolute size-3 -translate-x-1/2 -translate-y-1/2 rounded-full bg-accent ring-4 ring-accent/20"
        style={{ left: `${(x(values.length - 1) / W) * 100}%`, top: `${(y(values.at(-1)!) / H) * 100}%` }} />
      {hover !== null && (
        <div className="pointer-events-none absolute top-2 rounded-lg bg-white px-2.5 py-1.5 text-[12px] shadow-lg hairline"
          style={{ left: `clamp(0px, calc(${(x(hover) / W) * 100}% - 70px), calc(100% - 150px))` }}>
          <p className="text-muted">{labels[hover]}</p>
          <p className="font-medium tabular-nums text-ink">{format(values[hover])} used</p>
          <p className="tabular-nums text-muted">{((values[hover] / quota) * 100).toFixed(0)}% of plan</p>
        </div>
      )}
    </div>
  );
}

/** Six-axis trait fingerprint. */
export function Radar({ values, labels, size = 180, color = "var(--accent)", showLabels = false }: { values: number[]; labels?: readonly string[]; size?: number; color?: string; showLabels?: boolean }) {
  const ref = useRef<SVGSVGElement>(null);
  const inView = useInView(ref, { once: true });
  const c = size / 2, R = size / 2 - (showLabels ? 34 : 8);
  const n = values.length;
  const pt = (i: number, r: number) => {
    const a = (Math.PI * 2 * i) / n - Math.PI / 2;
    return [c + Math.cos(a) * r, c + Math.sin(a) * r] as const;
  };
  const poly = values.map((v, i) => pt(i, R * v).join(",")).join(" ");
  return (
    <svg ref={ref} viewBox={`0 0 ${size} ${size}`} width="100%" style={{ maxWidth: size }} className="overflow-visible" aria-hidden>
      {[0.33, 0.66, 1].map((k) => (
        <polygon key={k} points={values.map((_, i) => pt(i, R * k).join(",")).join(" ")} fill="none" stroke="rgba(16,24,40,.08)" />
      ))}
      {values.map((_, i) => { const [x2, y2] = pt(i, R); return <line key={i} x1={c} y1={c} x2={x2} y2={y2} stroke="rgba(16,24,40,.06)" />; })}
      <motion.g style={{ transformOrigin: `${c}px ${c}px` }} initial={{ scale: 0.2, opacity: 0 }} animate={inView ? { scale: 1, opacity: 1 } : {}} transition={{ duration: 0.9, ease: EASE }}>
        <polygon points={poly} fill={color} fillOpacity={0.14} stroke={color} strokeWidth={1.75} strokeLinejoin="round" />
        {values.map((v, i) => { const [x2, y2] = pt(i, R * v); return <circle key={i} cx={x2} cy={y2} r={2.5} fill="#fff" stroke={color} strokeWidth={1.5} />; })}
      </motion.g>
      {showLabels && labels?.map((l, i) => {
        const [lx, ly] = pt(i, R + 16);
        return <text key={l} x={lx} y={ly} textAnchor={Math.abs(lx - c) < 4 ? "middle" : lx > c ? "start" : "end"} dominantBaseline="middle" className="fill-muted text-[9.5px]">{l}</text>;
      })}
    </svg>
  );
}
