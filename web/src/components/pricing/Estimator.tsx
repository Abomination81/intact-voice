"use client";
import Link from "next/link";
import { useId, useState } from "react";
import { cn } from "@/lib/cn";
import { brand } from "@/lib/brand";
import { apiPlans, appPlans, overage, overageCost, price, type Billing, type Plan } from "@/lib/plans";
import { signupHref } from "./links";
import { usePricing, type Product } from "./PricingContext";
import { fmtWords, money } from "./primitives";

/** Web app: pieces a month × a typical length. API: words a month. */
const PIECES = [1, 2, 4, 6, 8, 12, 16, 20, 30, 40, 60, 80, 100];
const LENGTHS = [
  { label: "Short post", words: 250 },
  { label: "Newsletter", words: 800 },
  { label: "Blog post", words: 1200 },
] as const;
const API_WORDS = [50_000, 100_000, 150_000, 200_000, 300_000, 400_000, 500_000, 600_000, 800_000, 1_000_000, 1_250_000, 1_500_000];

type Option = { plan: Plan; extra: number; overageUsd: number };
const cost = (o: Option, b: Billing) => price(o.plan, b) + o.overageUsd;

/** Cheapest way to cover `need` words: a plan alone, or a plan plus pay as you go (within the largest monthly cap). */
function cheapest(product: Product, need: number, b: Billing): Option | null {
  const list = product === "app" ? appPlans : apiPlans;
  const maxCap = Math.max(...overage[product].capOptions);
  const options = list
    .map((plan) => {
      const extra = plan.words === null ? 0 : Math.max(0, need - plan.words);
      return { plan, extra, overageUsd: overageCost(plan, extra) };
    })
    .filter((o) => o.overageUsd <= maxCap);
  return options.sort((x, y) => cost(x, b) - cost(y, b))[0] ?? null;
}

/** Compact plan finder: one or two inputs, one answer. */
export function Estimator() {
  const { product, billing } = usePricing();
  const id = useId();
  const [pieces, setPieces] = useState(PIECES.indexOf(12));
  const [len, setLen] = useState(2);
  const [apiIdx, setApiIdx] = useState(API_WORDS.indexOf(400_000));

  const app = product === "app";
  const need = app ? PIECES[pieces] * LENGTHS[len].words : API_WORDS[apiIdx];
  const pick = cheapest(product, need, billing);

  return (
    <div className="grid gap-8 rounded-[24px] border border-line bg-white p-6 sm:p-8 md:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)] md:items-center md:gap-12">
      <div>
        <h2 className="font-display text-[22px] font-bold tracking-[-0.02em] text-ink">Not sure? Estimate your month.</h2>
        {app ? (
          <>
            <label htmlFor={id} className="mt-5 flex items-baseline justify-between gap-4 text-[15px] text-ink-2">
              Pieces a month <span className="font-semibold text-ink tabular-nums">{PIECES[pieces]}</span>
            </label>
            <input id={id} type="range" min={0} max={PIECES.length - 1} value={pieces} onChange={(e) => setPieces(Number(e.target.value))}
              aria-valuetext={`${PIECES[pieces]} pieces a month`} className="mt-3 w-full cursor-pointer accent-accent" />
            <div className="mt-4 flex flex-wrap gap-2" role="group" aria-label="Typical length">
              {LENGTHS.map((l, i) => (
                <button key={l.label} type="button" aria-pressed={len === i} onClick={() => setLen(i)}
                  className={cn("h-9 rounded-full px-3.5 text-[14px] font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent",
                    len === i ? "bg-ink text-white" : "bg-bg-subtle text-ink-2 hover:text-ink")}>
                  {l.label} <span className={len === i ? "text-white/70" : "text-caption"}>· {l.words.toLocaleString("en-US")}</span>
                </button>
              ))}
            </div>
          </>
        ) : (
          <>
            <label htmlFor={id} className="mt-5 flex items-baseline justify-between gap-4 text-[15px] text-ink-2">
              Words rewritten a month <span className="font-semibold text-ink tabular-nums">{fmtWords(need)}</span>
            </label>
            <input id={id} type="range" min={0} max={API_WORDS.length - 1} value={apiIdx} onChange={(e) => setApiIdx(Number(e.target.value))}
              aria-valuetext={`${fmtWords(need)} words a month`} className="mt-3 w-full cursor-pointer accent-accent" />
          </>
        )}
      </div>

      <div aria-live="polite" className="border-t border-line pt-6 md:border-t-0 md:border-l md:pt-0 md:pl-12">
        <p className="text-[13px] text-caption">About {fmtWords(need)} words a month</p>
        {pick ? (
          <>
            <p className="mt-1 font-display text-[28px] font-bold tracking-[-0.025em] text-ink">
              {pick.plan.name}{pick.extra > 0 && <span className="text-[17px] font-semibold text-ink-2"> + {fmtWords(pick.extra)} pay as you go</span>}
            </p>
            <p className="mt-1 text-[15px] text-muted tabular-nums">
              {money(cost(pick, billing))} / month{billing === "annual" ? ", billed yearly" : ""}
            </p>
            <Link href={signupHref(pick.plan, billing)} className="link-more mt-4 text-[15px]">Choose {pick.plan.name} ›</Link>
          </>
        ) : (
          <>
            <p className="mt-1 font-display text-[28px] font-bold tracking-[-0.025em] text-ink">Enterprise</p>
            <a href={`mailto:${brand.supportEmail}`} className="link-more mt-4 text-[15px]">Email us ›</a>
          </>
        )}
      </div>
    </div>
  );
}
