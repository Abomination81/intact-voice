"use client";
import { useState } from "react";
import { Check, Copy } from "lucide-react";
import { cn } from "@/lib/cn";

/** A value with a copy button: a link or a block of text. */
export function CopyBox({ value, label, mono = true, multiline = false, className }: { value: string; label: string; mono?: boolean; multiline?: boolean; className?: string }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try { await navigator.clipboard.writeText(value); setCopied(true); setTimeout(() => setCopied(false), 1400); } catch { /* clipboard blocked */ }
  };
  return (
    <div className={cn("relative rounded-2xl bg-white hairline", className)}>
      <div className={cn("pr-28 text-[13.5px] text-ink", multiline ? "whitespace-pre-wrap px-4 py-4 leading-relaxed" : "break-all px-4 py-3 leading-relaxed", mono && "font-mono text-[12.5px]")}>{value}</div>
      <button type="button" onClick={() => void copy()} aria-label={`Copy ${label}`}
        className="absolute right-2 top-2 inline-flex h-8 items-center gap-1.5 rounded-xl bg-ink px-3 text-[12.5px] font-medium text-white transition-opacity hover:opacity-90 focus-visible:outline-2 focus-visible:outline-accent">
        {copied ? <Check className="size-3.5" strokeWidth={2.5} /> : <Copy className="size-3.5" strokeWidth={2} />}{copied ? "Copied" : "Copy"}
      </button>
    </div>
  );
}
