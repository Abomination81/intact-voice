import { FileDown, Clock } from "lucide-react";
import { Reveal } from "@/components/ui/Reveal";
import { Paper } from "./Paper";

const sheets = [
  { code: "01", title: "Detector families and where they fail", desc: "Statistical, classifier, watermark and structure detectors: what each measures and the cited failure rates.", variant: "bars" as const },
  { code: "02", title: "Structure signals in B2B writing", desc: "The five patterns that separate AI and human posts, with rates and a reviewer's checklist.", variant: "table" as const },
  { code: "03", title: "Fidelity: what rewriting tools change", desc: "Why numbers, units, names and links must survive a rewrite, and how a fact check fails closed.", variant: "flow" as const },
  { code: "04", title: "Detect benchmark method", desc: "Held-out corpus, writer calibration and per-group false-positive reporting. Draft.", variant: "line" as const },
];

export function DataSheets() {
  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4 lg:gap-5">
      {sheets.map((s, i) => (
        <Reveal key={s.code} delay={i * 0.07} className="h-full">
          <article className="group flex h-full flex-col rounded-[24px] border border-line bg-white p-4">
            <div className="relative overflow-hidden rounded-2xl bg-bg-subtle px-8 pt-7 pb-0">
              <Paper code={s.code} title={s.title} variant={s.variant}
                className="translate-y-3 transition-transform duration-700 ease-[var(--ease-apple)] group-hover:translate-y-0 group-hover:-rotate-1" />
              <span className="absolute right-3 top-3 inline-flex items-center gap-1 rounded-full bg-white/90 px-2 py-0.5 text-[11px] font-medium text-ink-2 hairline backdrop-blur">
                <Clock className="size-3" strokeWidth={2} /> Coming soon
              </span>
            </div>
            <div className="flex flex-1 flex-col px-2 pt-5 pb-2">
              <p className="font-mono text-[11px] text-muted">DS-{s.code} · PDF</p>
              <h3 className="mt-1.5 text-[16px] font-semibold leading-snug tracking-[-0.01em]">{s.title}</h3>
              <p className="mt-2 text-[13.5px] leading-relaxed text-muted">{s.desc}</p>
              <button type="button" disabled aria-disabled
                className="mt-5 inline-flex h-9 cursor-not-allowed items-center justify-center gap-2 self-start rounded-full bg-bg-subtle px-4 text-[13.5px] font-medium text-muted hairline">
                <FileDown className="size-4" strokeWidth={1.75} /> Download PDF
              </button>
            </div>
          </article>
        </Reveal>
      ))}
    </div>
  );
}
