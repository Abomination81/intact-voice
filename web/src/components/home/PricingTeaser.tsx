import Link from "next/link";
import { Reveal } from "@/components/ui/Reveal";
import { cn } from "@/lib/cn";
import { MONTHS_PAID_ANNUAL, WEB_APP_ON_SALE, apiPlans, appPlans, price } from "@/lib/plans";
import { money } from "./home";

const free = 12 - MONTHS_PAID_ANNUAL;
const freeText = `${["no", "one", "two", "three"][free] ?? free} month${free === 1 ? "" : "s"} free`;

/**
 * Home pricing teaser: the web app plans at their annual price per month, Pro marked Recommended. With WEB_APP_ON_SALE
 * off it shows the API plans instead. The full comparison lives on /pricing.
 */
export function PricingTeaser() {
  const plans = WEB_APP_ON_SALE ? appPlans : apiPlans;
  return (
    <section className="py-24 sm:py-32" id="pricing">
      <div className="container-x flex flex-col items-center gap-10">
        <Reveal className="text-center">
          <h2 className="h-display text-balance">Pay for words, not seats.</h2>
          <p className="mt-3.5 text-[17px] text-muted sm:text-[19px]">Billed yearly, {freeText}. Cancel anytime.</p>
        </Reveal>
        <ul className={cn("grid w-full gap-4 sm:grid-cols-2", plans.length === 4 ? "lg:grid-cols-4" : "lg:grid-cols-3")}>
          {plans.map((p, i) => {
            const rec = p.highlight === "recommended";
            return (
              <Reveal as="li" key={p.id} delay={i * 0.06}
                className={cn("flex flex-col gap-2 rounded-[24px] bg-white p-7", rec ? "border-2 border-accent" : "border border-line")}>
                <span className="min-h-[18px] text-[13px] font-semibold text-accent">{rec ? "Recommended" : ""}</span>
                <h3 className="font-display text-[22px] font-bold text-ink">{p.name}</h3>
                <p className="text-[14px] text-caption">
                  <b className="font-display text-[36px] font-extrabold tracking-[-0.03em] text-ink tabular-nums">{money(price(p, "annual"))}</b> / month
                </p>
                <p className="text-[15px] text-muted">{p.words === null ? "Unlimited words, fair use" : `${p.words.toLocaleString("en-US")} words a month`}</p>
              </Reveal>
            );
          })}
        </ul>
        <Link href="/pricing" className="link-more text-[17px]">Compare plans, or see API pricing ›</Link>
      </div>
    </section>
  );
}
