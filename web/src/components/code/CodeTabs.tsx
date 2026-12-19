"use client";
import { useState } from "react";
import { Check, Copy } from "lucide-react";
import { motion } from "motion/react";
import { cn } from "@/lib/cn";

export type RenderedTab = { label: string; code: string; html: string };

/** Pre-highlighted (server) code in a tabbed, copyable panel. `tone` matches surrounding surface. */
export function CodeTabs({ tabs, title, tone = "dark", className, id = "code" }: {
  tabs: RenderedTab[]; title?: string; tone?: "dark" | "light"; className?: string; id?: string;
}) {
  const [i, setI] = useState(0);
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    await navigator.clipboard.writeText(tabs[i].code);
    setCopied(true); setTimeout(() => setCopied(false), 1400);
  };
  const dark = tone === "dark";
  return (
    <div className={cn("overflow-hidden rounded-2xl", dark ? "bg-[#0d1117] ring-1 ring-white/10" : "bg-white hairline", className)}>
      <div className={cn("flex items-center justify-between border-b px-3", dark ? "border-white/8" : "border-line")}>
        <div className="flex items-center">
          {title && <span className={cn("mr-3 py-2.5 pl-1 text-[12.5px] font-medium", dark ? "text-night-muted" : "text-muted")}>{title}</span>}
          {tabs.map((t, j) => (
            <button key={t.label} onClick={() => setI(j)}
              className={cn("relative px-3 py-2.5 text-[12.5px] font-medium transition-colors",
                j === i ? (dark ? "text-white" : "text-ink") : (dark ? "text-night-muted hover:text-white" : "text-muted hover:text-ink"))}>
              {t.label}
              {j === i && <motion.span layoutId={`tab-${id}`} className="absolute inset-x-2 -bottom-px h-[2px] rounded-full bg-accent" />}
            </button>
          ))}
        </div>
        <button onClick={copy} aria-label="Copy code" className={cn("rounded-md p-1.5 transition-colors", dark ? "text-night-muted hover:bg-white/10 hover:text-white" : "text-muted hover:bg-black/5")}>
          {copied ? <Check className="size-3.5 text-human" /> : <Copy className="size-3.5" />}
        </button>
      </div>
      <div className="code-body max-h-[460px] overflow-auto p-4 text-[13px] leading-[1.7] [&_pre]:!bg-transparent [&_pre]:font-mono" dangerouslySetInnerHTML={{ __html: tabs[i].html }} />
    </div>
  );
}
