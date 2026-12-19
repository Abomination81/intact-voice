import { Reveal } from "@/components/ui/Reveal";

const steps = [
  { title: "Paste your draft", body: "From ChatGPT, Claude or anywhere else." },
  { title: "Pick a voice and a platform", body: "Your voice, and LinkedIn, X, blog or email." },
  { title: "Copy the rewrite", body: "Fact-checked and scored, ready to post." },
];

/** "Paste. Pick. Publish.": the how, after the what. */
export function HowItWorks() {
  return (
    <section className="py-24 sm:py-32" id="how-it-works">
      <div className="container-x">
        <Reveal><h2 className="h-display text-center">Paste. Pick. Publish.</h2></Reveal>
        <ol className="mt-12 grid gap-10 sm:mt-14 md:grid-cols-3">
          {steps.map((s, i) => (
            <Reveal as="li" key={s.title} delay={i * 0.08} className="flex flex-col gap-2.5">
              <span aria-hidden className="font-display text-[40px] leading-none font-extrabold text-ink">{i + 1}</span>
              <h3 className="mt-1 text-[21px] font-semibold text-ink">{s.title}</h3>
              <p className="text-[17px] leading-[1.55] text-muted">{s.body}</p>
            </Reveal>
          ))}
        </ol>
      </div>
    </section>
  );
}
