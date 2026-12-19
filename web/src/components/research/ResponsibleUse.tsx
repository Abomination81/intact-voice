import { Check, X, Gauge, Handshake, Lock } from "lucide-react";
import { Reveal } from "@/components/ui/Reveal";
import { brand } from "@/lib/brand";

const forItems = [
  "Publishers and editors checking drafts before they ship",
  "SEO and content teams keeping several writers' voices distinct",
  "Founders and executives writing in their own voice, faster",
  "Agencies writing in each client's voice",
  "Product teams adding review signals to their own tools",
];
const notItems = [
  "Students, schools and universities, or any coursework, exam or assessment",
  "Government bodies, or getting around any government or licensing requirement",
  "Treating a Detect score as proof of who wrote something",
  "Disciplining students or staff on a score alone",
  "Hiding that content was machine-made where the law requires disclosure",
];
const principles = [
  { icon: Gauge, title: "Signals, not verdicts", body: "Detect returns likelihoods sentence by sentence, with any pattern it recognises named in plain words. A person makes the call." },
  { icon: Handshake, title: "Voices you control", body: "A voice profile is built from the samples you give it. Delete it any time." },
  { icon: Lock, title: "Facts checked", body: "Numbers, units, dates and links are checked in code, and an AI review checks names, quotes and claims. Under strict fidelity, the default, a change fails the call and lists it in changed_facts." },
];

export function ResponsibleUse() {
  return (
    <div className="space-y-4 lg:space-y-5">
      <div className="grid gap-4 md:grid-cols-2 lg:gap-5">
        <Reveal className="h-full">
          <div className="h-full rounded-[28px] bg-white p-6 shadow-[var(--shadow-card)] hairline sm:p-8">
            <p className="inline-flex items-center gap-2 text-[13px] font-medium uppercase tracking-[0.08em] text-[#0A7A50]">
              <span className="grid size-5 place-items-center rounded-full bg-human text-white"><Check className="size-3" strokeWidth={3} /></span> What {brand.name} is for
            </p>
            <ul className="mt-6 space-y-3.5">
              {forItems.map((t) => (
                <li key={t} className="flex gap-3 text-[15px] leading-snug text-ink-2"><Check className="mt-0.5 size-4 shrink-0 text-human" strokeWidth={2.25} />{t}</li>
              ))}
            </ul>
          </div>
        </Reveal>
        <Reveal delay={0.06} className="h-full">
          <div className="h-full rounded-[28px] bg-white p-6 shadow-[var(--shadow-card)] hairline sm:p-8">
            <p className="inline-flex items-center gap-2 text-[13px] font-medium uppercase tracking-[0.08em] text-[#B03A0B]">
              <span className="grid size-5 place-items-center rounded-full bg-ai text-white"><X className="size-3" strokeWidth={3} /></span> What it is not for
            </p>
            <ul className="mt-6 space-y-3.5">
              {notItems.map((t) => (
                <li key={t} className="flex gap-3 text-[15px] leading-snug text-ink-2"><X className="mt-0.5 size-4 shrink-0 text-ai" strokeWidth={2.25} />{t}</li>
              ))}
            </ul>
          </div>
        </Reveal>
      </div>

      <Reveal>
        <div className="relative overflow-hidden rounded-[28px] bg-night p-6 text-night-ink ring-1 ring-white/10 sm:p-10">
          <div className="relative grid gap-8 md:grid-cols-3">
            {principles.map((p) => {
              const Icon = p.icon;
              return (
                <div key={p.title}>
                  <span className="grid size-10 place-items-center rounded-xl bg-white/8 text-[#9DB0FF] ring-1 ring-inset ring-white/10"><Icon className="size-5" strokeWidth={1.75} /></span>
                  <h3 className="mt-4 text-[17px] font-semibold tracking-[-0.01em]">{p.title}</h3>
                  <p className="mt-2 text-[14.5px] leading-relaxed text-night-muted">{p.body}</p>
                </div>
              );
            })}
          </div>
          <p className="relative mt-8 border-t border-white/10 pt-5 text-[13px] text-night-muted">
            Use outside these lines breaks our terms and ends access. Questions about a use case? Write to {brand.supportEmail}.
          </p>
        </div>
      </Reveal>
    </div>
  );
}
