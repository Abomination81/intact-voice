import { cn } from "@/lib/cn";
import { brand } from "@/lib/brand";

type Variant = "bars" | "line" | "table" | "flow";

/** A miniature data-sheet page drawn in SVG. Pure markup: safe in server and client components. */
export function Paper({ code, title, variant, className }: { code: string; title: string; variant: Variant; className?: string }) {
  return (
    <div className={cn("relative aspect-[8.5/11] overflow-hidden rounded-[10px] bg-white shadow-[0_1px_1px_rgba(0,0,0,.04),0_12px_32px_-12px_rgba(11,27,63,.25)] ring-1 ring-black/[.06]", className)}>
      <svg viewBox="0 0 170 220" className="absolute inset-0 h-full w-full" aria-hidden>
        <rect x={0} y={0} width={170} height={4} fill="var(--accent)" />
        <text x={14} y={22} fontSize={6} fontFamily="var(--font-mono)" fill="var(--muted)" letterSpacing={0.6}>{brand.name.toUpperCase()} · DATA SHEET {code}</text>
        <foreignObject x={14} y={28} width={142} height={40}>
          <p style={{ fontSize: 10.5, lineHeight: 1.15, fontWeight: 600, letterSpacing: "-0.02em", color: "var(--ink)", margin: 0, fontFamily: "var(--font-sans)" }}>{title}</p>
        </foreignObject>
        {[74, 80, 86].map((y, i) => <rect key={y} x={14} y={y} width={i === 2 ? 90 : 142} height={2.4} rx={1.2} fill="rgba(11,27,63,.12)" />)}
        <g transform="translate(14 98)">
          <rect width={142} height={66} rx={5} fill="#F5F7FC" />
          {variant === "bars" && [18, 34, 26, 48, 40, 56].map((h, i) => (
            <rect key={i} x={12 + i * 21} y={58 - h} width={12} height={h} rx={2} fill={i === 5 ? "var(--accent)" : "rgba(11,27,63,.18)"} />
          ))}
          {variant === "line" && (
            <>
              <path d="M8,54 C30,50 40,30 62,32 S100,14 134,10" fill="none" stroke="var(--accent)" strokeWidth={2} />
              <path d="M8,56 C30,54 50,46 72,44 S110,36 134,34" fill="none" stroke="rgba(11,27,63,.3)" strokeWidth={1.5} strokeDasharray="3 3" />
            </>
          )}
          {variant === "table" && [0, 1, 2, 3, 4].map((r) => (
            <g key={r}>
              <rect x={8} y={8 + r * 11} width={40} height={4} rx={2} fill="rgba(11,27,63,.18)" />
              <rect x={56} y={8 + r * 11} width={[70, 62, 54, 46, 44][r]} height={4} rx={2} fill="var(--ai)" fillOpacity={0.8} />
              <rect x={56} y={13 + r * 11} width={[24, 30, 16, 8, 14][r]} height={3} rx={1.5} fill="var(--human)" fillOpacity={0.8} />
            </g>
          ))}
          {variant === "flow" && [0, 1, 2, 3].map((i) => (
            <g key={i}>
              <rect x={8 + i * 33} y={24} width={26} height={18} rx={4} fill={i === 3 ? "var(--accent)" : "white"} stroke="rgba(11,27,63,.15)" />
              {i < 3 && <path d={`M${36 + i * 33},33 h5`} stroke="rgba(11,27,63,.35)" strokeWidth={1.2} />}
            </g>
          ))}
        </g>
        {[176, 182, 188, 194].map((y, i) => <rect key={y} x={14} y={y} width={i === 3 ? 70 : 142} height={2.4} rx={1.2} fill="rgba(11,27,63,.1)" />)}
        <text x={14} y={211} fontSize={5} fill="var(--muted)" fontFamily="var(--font-mono)">Sources cited inline · v0.1 draft</text>
      </svg>
    </div>
  );
}
