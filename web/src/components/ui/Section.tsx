import { cn } from "@/lib/cn";
import { Reveal } from "./Reveal";

export function SectionHeading({ eyebrow, title, lede, align = "center", dark = false, className }: {
  eyebrow?: string; title: React.ReactNode; lede?: React.ReactNode; align?: "center" | "left"; dark?: boolean; className?: string;
}) {
  return (
    <div className={cn("max-w-[760px]", align === "center" && "mx-auto text-center", className)}>
      {eyebrow && <Reveal><p className={cn("eyebrow", dark && "text-[#9DB0FF]")}>{eyebrow}</p></Reveal>}
      <Reveal delay={0.05}><h2 className={cn("h-display mt-3", dark && "text-night-ink")}>{title}</h2></Reveal>
      {lede && <Reveal delay={0.1}><p className={cn("lede mt-5", dark && "text-night-muted")}>{lede}</p></Reveal>}
    </div>
  );
}

export function Badge({ children, tone = "neutral", className }: { children: React.ReactNode; tone?: "neutral" | "accent" | "human" | "ai" | "mixed" | "night"; className?: string }) {
  const t = {
    neutral: "bg-bg-subtle text-ink-2 hairline",
    accent: "bg-accent-soft text-accent-ink",
    human: "bg-[#E3F3EC] text-[#0A7A50]",
    ai: "bg-[#FCEDE5] text-[#B03A0B]",
    mixed: "bg-[#FEF4E2] text-[#92560A]",
    night: "bg-white/8 text-night-muted ring-1 ring-inset ring-white/10",
  }[tone];
  return <span className={cn("inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[12px] font-medium", t, className)}>{children}</span>;
}

/** Visible marker for numbers that are demo/illustrative, so placeholders are never mistaken for claims. */
export function DemoNote({ className, children = "Illustrative data" }: { className?: string; children?: React.ReactNode }) {
  return <span className={cn("inline-flex items-center gap-1 rounded-md bg-mixed/12 px-1.5 py-0.5 font-mono text-[10.5px] uppercase tracking-wider text-[#92560A]", className)}>{children}</span>;
}
