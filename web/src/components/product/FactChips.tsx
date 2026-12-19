import { Check, X } from "lucide-react";
import { demoLink } from "@/components/home/content";

const inCode = ["Numbers", "Units", "Dates", "Links"];
const reviewed = ["Names", "Quotes", "Claims"];

const kept = ["14 days", "$32,960", demoLink];

function Chips({ label, items }: { label: string; items: string[] }) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <span className="w-full text-[12px] font-medium text-caption sm:w-36">{label}</span>
      {items.map((t) => <span key={t} className="rounded-full bg-bg-subtle px-3 py-1 text-[13px] font-medium text-ink">{t}</span>)}
    </div>
  );
}

/** What the fact check covers, and how one example rewrite came out: three facts kept, one change caught. */
export function FactChips() {
  return (
    <div className="rounded-[24px] border border-line bg-white p-5 sm:p-7">
      <div className="space-y-3">
        <Chips label="Checked in code" items={inCode} />
        <Chips label="Reviewed for meaning" items={reviewed} />
      </div>
      <div className="mt-6 border-t border-line pt-5">
        <p className="text-[12px] font-medium text-caption">One rewrite · example</p>
        <ul className="mt-3 flex flex-wrap gap-2">
          {kept.map((f) => (
            <li key={f} className="inline-flex max-w-full items-center gap-1.5 rounded-full bg-[#E3F3EC] px-3 py-1 font-mono text-[12.5px] break-all text-human">
              <Check className="size-3.5 shrink-0" strokeWidth={3} />{f}
            </li>
          ))}
          <li className="inline-flex items-center gap-1.5 rounded-full bg-[#FCEDE5] px-3 py-1 font-mono text-[12.5px] text-[#B03A0B]">
            <X className="size-3.5 shrink-0" strokeWidth={3} />14 days → 14 weeks
          </li>
        </ul>
        <p className="mt-4 text-[14px] leading-relaxed text-muted">
          <b className="font-semibold text-ink">Strict:</b> the rewrite fails and you aren&apos;t charged.{" "}
          <b className="font-semibold text-ink">Standard:</b> you get the text with the change flagged.
        </p>
      </div>
    </div>
  );
}
