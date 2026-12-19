"use client";
/** Tiny client-side highlighter for JSON / curl, for drawers and the playground (the shared <Code> is server-only). */
import { cn } from "@/lib/cn";
import { CopyButton } from "./ui";

const TOKEN = /("(?:\\.|[^"\\])*"(\s*:)?|\b(?:true|false|null)\b|-?\d+(?:\.\d+)?(?:e[+-]?\d+)?|'[^']*'|\$\w+|--?[a-zA-Z-]+|\bcurl\b)/g;

function highlight(code: string) {
  const out: React.ReactNode[] = [];
  let last = 0, k = 0;
  for (const m of code.matchAll(TOKEN)) {
    const i = m.index ?? 0;
    if (i > last) out.push(code.slice(last, i));
    const t = m[0];
    let cls = "text-[#79c0ff]";
    if (t.startsWith('"')) cls = m[2] ? "text-[#7ee0c5]" : "text-[#a5d6ff]";
    else if (t.startsWith("'")) cls = "text-[#a5d6ff]";
    else if (t === "true" || t === "false" || t === "null") cls = "text-[#ff9bce]";
    else if (t.startsWith("$")) cls = "text-[#ffa657]";
    else if (t.startsWith("-") && /[a-z]/i.test(t)) cls = "text-[#d2a8ff]";
    else if (t === "curl") cls = "text-[#ffa657]";
    out.push(<span key={k++} className={cls}>{t}</span>);
    last = i + t.length;
  }
  if (last < code.length) out.push(code.slice(last));
  return out;
}

export function CodeBlock({ code, title, className, maxH = "max-h-[420px]", actions }: { code: string; title?: React.ReactNode; className?: string; maxH?: string; actions?: React.ReactNode }) {
  return (
    <div className={cn("overflow-hidden rounded-2xl bg-[#0d1117] ring-1 ring-white/10", className)}>
      <div className="flex items-center justify-between gap-2 border-b border-white/[.08] py-1.5 pl-4 pr-1.5">
        <span className="truncate text-[12px] font-medium text-night-muted">{title}</span>
        <div className="flex items-center gap-1">
          {actions}
          <CopyButton value={code} label="Copy code" tone="dark" />
        </div>
      </div>
      <pre className={cn("overflow-auto p-4 font-mono text-[12.5px] leading-[1.7] text-[#e6edf3]", maxH)}><code>{highlight(code)}</code></pre>
    </div>
  );
}
