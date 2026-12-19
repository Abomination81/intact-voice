import { Check, Info, TriangleAlert, Sparkle } from "lucide-react";
import type { Block } from "@/content/guides/types";
import { cn } from "@/lib/cn";
import { Inline } from "./Inline";
import { figures } from "./figures";
import { resolve } from "./tokens";

/** Typography for running text: links, code and bold inside any block. */
export const proseLinks =
  "[&_a]:font-medium [&_a]:text-accent-ink [&_a]:underline [&_a]:decoration-accent/30 [&_a]:decoration-[1.5px] [&_a]:underline-offset-[3px] [&_a:hover]:decoration-accent " +
  "[&_code]:rounded-md [&_code]:bg-bg-subtle [&_code]:px-1.5 [&_code]:py-0.5 [&_code]:font-mono [&_code]:text-[0.86em] [&_code]:text-ink [&_code]:ring-1 [&_code]:ring-line [&_code]:break-words " +
  "[&_strong]:font-semibold [&_strong]:text-ink";

const calloutTone = {
  note: { box: "bg-accent-soft/70 ring-accent/15", icon: Info, iconCls: "text-accent" },
  caution: { box: "bg-[#FEF4E2] ring-mixed/25", icon: TriangleAlert, iconCls: "text-[#92560A]" },
  key: { box: "bg-[#E3F3EC] ring-human/20", icon: Sparkle, iconCls: "text-human" },
} as const;

export function Blocks({ blocks }: { blocks: Block[] }) {
  return <>{blocks.map((b, i) => <BlockView key={i} b={b} />)}</>;
}

function BlockView({ b }: { b: Block }) {
  switch (b.kind) {
    case "p":
      return <p className="mt-5 text-[17px] leading-[1.75] text-ink-2 first:mt-0"><Inline text={b.text} /></p>;
    case "h3":
      return <h3 className="mt-10 font-display text-[19px] font-semibold tracking-[-0.01em] text-ink">{resolve(b.text)}</h3>;
    case "list":
      return b.ordered ? (
        <ol className="mt-6 space-y-4">
          {b.items.map((it, i) => (
            <li key={i} className="flex gap-4 text-[17px] leading-[1.7] text-ink-2">
              <span aria-hidden className="mt-[3px] grid size-6 shrink-0 place-items-center rounded-full bg-ink font-mono text-[11.5px] font-medium text-white">{i + 1}</span>
              <span className="min-w-0"><Inline text={it} /></span>
            </li>
          ))}
        </ol>
      ) : (
        <ul className="mt-5 space-y-2.5">
          {b.items.map((it, i) => (
            <li key={i} className="flex gap-3.5 text-[17px] leading-[1.7] text-ink-2">
              <span aria-hidden className="mt-[11px] size-1.5 shrink-0 rounded-full bg-accent/70" />
              <span className="min-w-0"><Inline text={it} /></span>
            </li>
          ))}
        </ul>
      );
    case "checklist":
      return (
        <div className="mt-7 rounded-3xl bg-bg-subtle p-5 ring-1 ring-line sm:p-7">
          <p className="flex items-center justify-between font-mono text-[11.5px] uppercase tracking-[0.12em] text-muted">
            <span>Checklist</span><span>{b.items.length} checks</span>
          </p>
          <ul className="mt-4 divide-y divide-line">
            {b.items.map((it, i) => (
              <li key={i} className="flex gap-3.5 py-3.5 text-[16px] leading-[1.65] text-ink-2 first:pt-1 last:pb-0">
                <span aria-hidden className="mt-[3px] grid size-[22px] shrink-0 place-items-center rounded-md bg-white ring-1 ring-line-strong">
                  <Check className="size-3.5 text-human" strokeWidth={2.25} />
                </span>
                <span className="min-w-0"><Inline text={it} /></span>
              </li>
            ))}
          </ul>
        </div>
      );
    case "callout": {
      const t = calloutTone[b.tone];
      const Icon = t.icon;
      return (
        <aside className={cn("mt-7 flex gap-4 rounded-2xl p-5 ring-1 sm:p-6", t.box)}>
          <Icon className={cn("mt-0.5 size-5 shrink-0", t.iconCls)} strokeWidth={1.75} aria-hidden />
          <div className="min-w-0">
            {b.title && <p className="font-display text-[16px] font-semibold text-ink">{resolve(b.title)}</p>}
            {b.text.map((p, i) => <p key={i} className={cn("text-[15.5px] leading-[1.65] text-ink-2", (b.title || i > 0) && "mt-1.5")}><Inline text={p} /></p>)}
          </div>
        </aside>
      );
    }
    case "table":
      return (
        <figure className="mt-8">
          <div className="overflow-x-auto rounded-2xl bg-white ring-1 ring-line [scrollbar-width:thin]">
            <table className={cn("w-full border-collapse text-left text-[14px] leading-[1.5]", b.head.length === 3 && "min-w-[480px]", b.head.length > 3 && "min-w-[600px]")}>
              <thead>
                <tr className="bg-bg-subtle">
                  {b.head.map((h, i) => (
                    <th key={i} scope="col" className={cn("border-b border-line px-4 py-3 align-bottom text-[12px] font-medium tracking-wide text-muted", h.length < 14 && "whitespace-nowrap")}>{h ? <Inline text={h} /> : <span className="sr-only">Item</span>}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {b.rows.map((r, i) => (
                  <tr key={i} className="border-b border-line last:border-0">
                    {r.map((c, j) => j === 0
                      ? <th key={j} scope="row" className="px-4 py-3 align-top font-medium text-ink">{c ? <Inline text={c} /> : null}</th>
                      : <td key={j} className="px-4 py-3 align-top text-ink-2 tabular-nums">{c ? <Inline text={c} /> : null}</td>)}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {b.caption && <figcaption className="mt-2.5 text-[12.5px] leading-relaxed text-muted"><Inline text={b.caption} /></figcaption>}
        </figure>
      );
    case "figure": {
      const F = figures[b.id];
      return F ? <div className="mt-8"><F /></div> : null;
    }
  }
}
