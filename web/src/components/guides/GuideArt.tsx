import { cn } from "@/lib/cn";

/** Cover art for a guide card: a flat #F5F5F7 tile with a simple ink and blue line drawing. Picked by category. */
export function GuideArt({ category, className }: { category: string; className?: string }) {
  return (
    <div aria-hidden className={cn("relative overflow-hidden bg-bg-subtle", className)}>
      <svg viewBox="0 0 320 180" className="absolute inset-0 h-full w-full" preserveAspectRatio="xMidYMid meet"
        fill="none" stroke={INK} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        {art[category] ?? art.Writing}
      </svg>
    </div>
  );
}

const INK = "#0B1B3F";
const BLUE = "#2B5BFF";

const art: Record<string, React.ReactNode> = {
  // A page of uneven lines.
  Writing: (
    <g>
      <rect x="100" y="30" width="120" height="120" rx="12" />
      {[0, 1, 2, 3, 4].map((i) => (
        <path key={i} d={`M118 ${56 + i * 16}H${[200, 186, 204, 170, 192][i]}`} stroke={i === 2 ? BLUE : INK} />
      ))}
    </g>
  ),
  // Scattered marks pulled toward one point.
  Sameness: (
    <g>
      {Array.from({ length: 12 }, (_, i) => {
        const a = (i / 12) * Math.PI * 2;
        return <path key={i} d={`M${160 + Math.cos(a) * 66} ${90 + Math.sin(a) * 52}L${160 + Math.cos(a) * 26} ${90 + Math.sin(a) * 20}`} />;
      })}
      <circle cx="160" cy="90" r="10" stroke={BLUE} />
    </g>
  ),
  // A changed fact.
  Editing: (
    <g fontFamily="var(--font-geist-mono), monospace">
      <rect x="54" y="46" width="212" height="36" rx="10" />
      <rect x="54" y="98" width="212" height="36" rx="10" />
      <text x="72" y="69" fontSize="14" fill={INK} stroke="none">Escalate after 14 days</text>
      <text x="72" y="121" fontSize="14" fill={INK} stroke="none">Escalate after 14 <tspan fill={BLUE}>weeks</tspan></text>
      <path d="M196 125H250" stroke={BLUE} />
    </g>
  ),
  // Two meters that disagree.
  Detection: (
    <g>
      {[{ y: 64, x: 228 }, { y: 116, x: 98 }].map((m, i) => (
        <g key={i}>
          <path d={`M76 ${m.y}H244`} />
          <circle cx={m.x} cy={m.y} r="8" fill="#F5F5F7" stroke={i ? BLUE : INK} />
        </g>
      ))}
    </g>
  ),
  // Search box and a dated timeline.
  Search: (
    <g>
      <rect x="62" y="40" width="196" height="36" rx="18" />
      <circle cx="84" cy="58" r="7" stroke={BLUE} />
      <path d="M89 63l6 6" stroke={BLUE} />
      <path d="M70 124H250" />
      {[70, 115, 160, 205, 250].map((x, i) => <circle key={x} cx={x} cy="124" r="5" fill="#F5F5F7" stroke={i === 4 ? BLUE : INK} />)}
    </g>
  ),
  // Two columns side by side.
  Comparison: (
    <g>
      <rect x="64" y="34" width="88" height="112" rx="12" />
      <rect x="168" y="34" width="88" height="112" rx="12" />
      {[0, 1, 2].map((i) => (
        <g key={i}>
          <path d={`M80 ${64 + i * 26}H${[112, 124, 134][i]}`} stroke={BLUE} />
          <path d={`M184 ${64 + i * 26}H${[220, 230, 240][i]}`} />
        </g>
      ))}
    </g>
  ),
  // A short bar chart with a source mark.
  Research: (
    <g>
      <path d="M80 140H240" />
      {[0, 1, 2, 3].map((i) => (
        <path key={i} d={`M${104 + i * 36} 140V${[96, 72, 108, 56][i]}`} strokeWidth="10" stroke={i === 3 ? BLUE : INK} strokeLinecap="butt" />
      ))}
      <path d="M100 40h40" />
    </g>
  ),
  // A prompt box with a cursor.
  Guide: (
    <g>
      <rect x="70" y="48" width="180" height="84" rx="14" />
      <path d="M92 76H200M92 94H170" />
      <path d="M92 112H128" stroke={BLUE} />
      <path d="M134 104V120" stroke={BLUE} />
    </g>
  ),
};
