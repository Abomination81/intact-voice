import { Reveal } from "@/components/ui/Reveal";
import { dataPolicy } from "@/lib/policy";
import { benchmarkSummary } from "./home";

const sum = benchmarkSummary();
const detectorCount = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten"];

/** Home FAQ. Also fed to the page's FAQPage JSON-LD, so answers stay plain strings. */
export const homeFaqs: { q: string; a: string }[] = [
  {
    q: "Will it pass AI detectors?",
    a: `${sum && !sum.placeholder
      ? `In our tests the average AI-detector score dropped from ${sum.avgBefore}% to ${sum.avgAfter}% across ${detectorCount[sum.rows.length] ?? sum.rows.length} detectors. `
      : ""}Detectors differ and change, so every rewrite shows you its score instead of us promising one.`,
  },
  {
    q: "Will it change my facts?",
    a: "No. Numbers, dates, links and names are checked against your draft. If one would change, the rewrite stops and you aren't charged.",
  },
  {
    q: "Do you keep my writing?",
    a: `Your text is deleted after each job. ${dataPolicy.training}`,
  },
  {
    q: "Can I cancel?",
    a: "Anytime, in Billing. Your plan runs to the end of the period you paid for.",
  },
];

export function HomeFaq() {
  return (
    <section className="border-t border-line py-24 sm:py-32" id="faq">
      <div className="mx-auto w-full max-w-[860px] px-5 sm:px-8">
        <Reveal><h2 className="text-center font-display text-[32px] font-extrabold tracking-[-0.03em] text-ink sm:text-[48px]">Questions.</h2></Reveal>
        <div className="mt-8 sm:mt-10">
          {homeFaqs.map((f) => (
            <div key={f.q} className="flex flex-col gap-2 border-b border-line py-6">
              <h3 className="text-[18px] font-semibold text-ink sm:text-[19px]">{f.q}</h3>
              <p className="text-[16px] leading-[1.55] text-muted sm:text-[17px]">{f.a}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
