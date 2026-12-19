import { Check, X } from "lucide-react";
import { rewriteResult } from "@/lib/api-examples";

/** Plain names for the traits a voice profile measures (keys from the rewrite result's voice_match). */
const LABEL: Record<string, string> = {
  sentence_length_mean: "Words per sentence",
  sentence_length_sd: "Sentence length swing",
  uses_em_dash: "Em dashes",
  contractions_per_100_words: "Contractions per 100 words",
  first_person_per_100_words: "“I” and “we” per 100 words",
  reading_grade: "Reading grade",
};

const fmt = (v: number | boolean) => (typeof v === "boolean" ? (v ? "Yes" : "None") : String(v));

/** One example rewrite's voice match: the writer's measured habits vs the rewrite, trait by trait. */
export function VoiceTraits() {
  const vm = rewriteResult.voice_match;
  const rows = vm.traits.filter((t) => LABEL[t.trait]);
  return (
    <div className="rounded-[24px] border border-line bg-white p-5 sm:p-7">
      <div className="flex items-baseline justify-between gap-3">
        <p className="text-[13px] font-medium text-caption">Voice match · example</p>
        <p className="font-display text-[28px] leading-none font-extrabold tabular-nums text-human">{Math.round(vm.score * 100)}%</p>
      </div>
      <table className="mt-5 w-full text-left text-[14px]">
        <thead>
          <tr className="text-[12px] text-caption">
            <th className="pb-2 font-medium">Trait</th>
            <th className="pb-2 text-right font-medium">Your samples</th>
            <th className="pb-2 text-right font-medium">Rewrite</th>
            <th className="w-8 pb-2"><span className="sr-only">Match</span></th>
          </tr>
        </thead>
        <tbody>
          {rows.map((t) => (
            <tr key={t.trait} className="border-t border-line">
              <td className="py-2.5 pr-2 text-ink">{LABEL[t.trait]}</td>
              <td className="py-2.5 text-right font-mono text-[13px] text-muted tabular-nums">{fmt(t.target)}</td>
              <td className="py-2.5 text-right font-mono text-[13px] text-ink tabular-nums">{fmt(t.output)}</td>
              <td className="py-2.5 text-right">
                {t.ok
                  ? <Check aria-label="Match" className="ml-auto size-4 text-human" strokeWidth={2.5} />
                  : <X aria-label="Off target" className="ml-auto size-4 text-ai" strokeWidth={2.5} />}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
