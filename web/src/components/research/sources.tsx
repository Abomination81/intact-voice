import { cn } from "@/lib/cn";

/** Numbered reference list. Citation strings are taken verbatim from the build brief. */
export const sources = {
  slopshape: { n: 1, cite: "SlopShape v3, arXiv 2609.15369, Sept 2026", note: "Structure-only classifier on B2B blog posts; macro-F1 before and after the model rewords its own posts." },
  sitefire: { n: 2, cite: "Sitefire / SlopShape", note: "Share of AI and human posts showing each structural pattern." },
  russell: { n: 3, cite: "Russell, Karpinska & Iyyer, ACL 2025", note: "Human readers as detectors; heavy AI users versus everyone else." },
  liang: { n: 4, cite: "Liang et al., 2023", note: "Perplexity-based detectors on essays by non-native English writers." },
  krishna: { n: 5, cite: "Krishna et al., NeurIPS 2023", note: "Effect of one paraphrase pass on DetectGPT at a 1% false-positive rate." },
  damage: { n: 6, cite: "DAMAGE authors' test", note: "Effect of one paraphrase pass on a text watermark (SynthID)." },
  saha: { n: 7, cite: "Saha & Feizi, APT-Eval 2025", note: "Human texts with “extremely minor” AI polishing, scored by leading detectors." },
  reinhart: { n: 8, cite: "Reinhart et al., PNAS 2025", note: "Grammatical and rhetorical features of model text versus human text." },
  kobak: { n: 9, cite: "Kobak et al., Science Advances 2025", note: "Excess vocabulary in 2024 PubMed abstracts." },
  linkedin: { n: 10, cite: "LinkedIn, via TechCrunch", note: "“Seems like AI slop” report, launched 30 Jul 2026; reach figure as stated by LinkedIn." },
  chakrabarty: { n: 11, cite: "Chakrabarty et al., 2025", note: "Per-author fine-tuning and a leading detector's flag rate." },
  euact: { n: 12, cite: "EU AI Act, Article 50", note: "Transparency obligations for AI-generated content apply from 2 Aug 2026." },
  lab: { n: 13, cite: "IntactVoice lab test, Oct 2026", note: "A commercial humanizer's raw output changed \u201c14 days\u201d to \u201c14 weeks\u201d in our small test. The kind of fact change the check is built to catch." },
} as const;
export type SourceKey = keyof typeof sources;

export function Ref({ k, dark = false }: { k: SourceKey; dark?: boolean }) {
  const s = sources[k];
  return (
    <a href={`#ref-${s.n}`} aria-label={`Reference ${s.n}: ${s.cite}`}
      className={cn("ml-0.5 align-super font-mono text-[0.62em] font-medium no-underline transition-colors", dark ? "text-[#9DB0FF] hover:text-white" : "text-accent hover:text-accent-ink")}>
      [{s.n}]
    </a>
  );
}

/** Small "Source:" line used under every headline figure. */
export function SourceLine({ k, dark = false, className }: { k: SourceKey; dark?: boolean; className?: string }) {
  const s = sources[k];
  return (
    <p className={cn("text-[11.5px] leading-snug", dark ? "text-night-muted" : "text-muted", className)}>
      <span className={cn("font-mono", dark ? "text-[#9DB0FF]" : "text-accent")}>[{s.n}]</span> {s.cite}
    </p>
  );
}

export function References() {
  return (
    <ol className="grid gap-x-10 gap-y-4 md:grid-cols-2">
      {Object.values(sources).map((s) => (
        <li key={s.n} id={`ref-${s.n}`} className="flex scroll-mt-24 gap-3 border-t border-line pt-4 target:bg-accent-soft/40">
          <span className="w-6 shrink-0 font-mono text-[12px] text-accent">[{s.n}]</span>
          <div>
            <p className="text-[14px] font-medium text-ink">{s.cite}</p>
            <p className="mt-0.5 text-[13px] leading-relaxed text-muted">{s.note}</p>
          </div>
        </li>
      ))}
    </ol>
  );
}
