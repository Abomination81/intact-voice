import type { Field } from "@/lib/api";
import { cn } from "@/lib/cn";

/** One parameter / response field: name, type pill, required badge, default, description, enum options. */
export function ParamRow({ f, compact = false }: { f: Field; compact?: boolean }) {
  return (
    <div className={compact ? "py-3" : "py-5"}>
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1.5">
        <code className={cn("font-mono font-semibold text-night-ink", compact ? "text-[13px]" : "text-[14px]")}>{f.name}</code>
        <span className="rounded-md bg-white/[.06] px-1.5 py-0.5 font-mono text-[11.5px] text-night-muted">{f.type}</span>
        {f.required && <span className="rounded-md bg-ai/12 px-1.5 py-0.5 text-[11.5px] font-medium text-[#ff8a70]">required</span>}
        {f.default !== undefined && (
          <span className="text-[12px] text-night-muted">default: <code className="font-mono text-night-ink/80">{f.default}</code></span>
        )}
      </div>
      <p className={cn("mt-2 leading-relaxed text-night-ink/75", compact ? "text-[13.5px]" : "text-[14.5px]")}>{f.desc}</p>
      {f.enum && (
        <div className="mt-2.5 flex flex-wrap items-center gap-1.5 text-[12.5px] text-night-muted">
          <span>Available options:</span>
          {f.enum.map((v) => (
            <code key={v} className={cn("rounded-md px-1.5 py-0.5 font-mono text-[12px] ring-1 ring-inset",
              v === f.default ? "bg-accent/12 text-[#8fbcff] ring-accent/25" : "bg-white/[.04] text-night-ink/80 ring-white/[.08]")}>{v}</code>
          ))}
        </div>
      )}
    </div>
  );
}
