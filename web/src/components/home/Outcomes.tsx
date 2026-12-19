import { Check } from "lucide-react";
import { LIMITS } from "contract";
import { Reveal } from "@/components/ui/Reveal";
import { draftScore } from "./content";
import { lockedFacts, personaById } from "./personas";

const chip = "inline-flex items-center gap-1 rounded-full px-2.5 py-1.5 text-[13px]";
const after = personaById("founder").after;

/** A style habit a voice profile picks up (example chips, not measurements). */
const habits = ["short sentences", "lowercase", "no em dashes"];

const outcomes: { title: string; body: string; visual: React.ReactNode }[] = [
  {
    title: "Your voice, learned.",
    body: `Give it up to ${LIMITS.voice_max_samples} things you wrote. It learns your habits and writes that way.`,
    visual: <div className="flex flex-wrap gap-2">{habits.map((h) => <span key={h} className={`${chip} bg-bg-subtle text-ink-2`}>{h}</span>)}</div>,
  },
  {
    title: "Every fact, kept.",
    body: "Numbers, dates, links and names are checked. If one would change, you aren't charged.",
    visual: (
      <div className="flex flex-wrap gap-2">
        {lockedFacts.map((f) => (
          <span key={f.value} className={`${chip} bg-[#E6F4EE] text-[#075E3D]`}>
            <Check className="size-3.5" strokeWidth={2.75} aria-hidden />{f.type === "link" ? "link" : f.value}
          </span>
        ))}
      </div>
    ),
  },
  {
    title: "The score, shown.",
    body: "See the AI-detector score before and after, sentence by sentence, with the reason for each flag.",
    visual: (
      <div className="flex flex-col gap-1.5 py-[7px]">
        <span className="block h-2 rounded-full bg-[#F1E3DA]"><span className="block h-2 rounded-full bg-ai" style={{ width: `${draftScore * 100}%` }} /></span>
        <span className="block h-2 rounded-full bg-[#E3EFE9]"><span className="block h-2 rounded-full bg-human" style={{ width: `${Math.max(after * 100, 3)}%` }} /></span>
      </div>
    ),
  },
];

/** Three outcomes, each with a small visual on top. */
export function Outcomes() {
  return (
    <section className="py-24 sm:py-32" id="product">
      <div className="container-x">
        <Reveal><h2 className="h-display mx-auto max-w-[760px] text-center text-balance">Sounds like you. Says what you said.</h2></Reveal>
        <div className="mt-12 grid gap-4 sm:mt-14 md:grid-cols-3 md:gap-5">
          {outcomes.map((o, i) => (
            <Reveal key={o.title} delay={i * 0.08} className="flex flex-col gap-3.5 rounded-[24px] border border-line bg-white p-7 sm:p-9">
              <div aria-hidden>{o.visual}</div>
              <h3 className="mt-2 font-display text-[24px] font-bold tracking-[-0.02em] text-ink sm:text-[26px]">{o.title}</h3>
              <p className="text-[17px] leading-[1.55] text-muted">{o.body}</p>
            </Reveal>
          ))}
        </div>
      </div>
    </section>
  );
}
