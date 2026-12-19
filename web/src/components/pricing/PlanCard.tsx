"use client";
import { Check } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { cn } from "@/lib/cn";
import { isApiPlan, price, saved, yearly, type Billing, type Plan } from "@/lib/plans";
import { allowanceLine, cardLines, enterprise, tagline } from "./content";
import { signupHref } from "./links";
import { money, RollingPrice } from "./primitives";

type CardProps = {
  name: string; tagline: string; recommended?: boolean;
  price: React.ReactNode; was?: string; billed: string; saved?: string;
  allowance: string; lines: string[];
  cta: { label: string; href: string };
};

/** One plan card: badge, name, tagline, price, allowance, three lines and one button (filled only when recommended). */
function Card({ name, tagline, recommended = false, price, was, billed, saved, allowance, lines, cta }: CardProps) {
  return (
    <article className={cn("flex h-full flex-col rounded-[24px] bg-white p-7", recommended ? "border-2 border-accent" : "border border-line")}>
      <p className="min-h-[18px] text-[13px] font-semibold text-accent">{recommended ? "Recommended" : ""}</p>
      <h3 className="mt-2 font-display text-[24px] font-bold tracking-[-0.02em] text-ink">{name}</h3>
      <p className="mt-1.5 text-[15px] leading-snug text-muted lg:min-h-[44px]">{tagline}</p>
      <div className="mt-5 flex flex-wrap items-baseline gap-x-2 gap-y-1">
        <span className="font-display text-[44px] leading-none font-extrabold tracking-[-0.035em] text-ink">{price}</span>
        <span className="text-[14px] text-caption">/ month</span>
      </div>
      <p className="mt-2 text-[13px] text-caption">
        {was && <><s className="tabular-nums text-caption"><span className="sr-only">was </span>{was}<span className="sr-only"> a month</span></s>{" · "}</>}{billed}
      </p>
      <p className="mt-1 min-h-[18px] text-[13px] font-medium text-ink">{saved ? `Save ${saved} a year` : ""}</p>
      <p className="mt-5 border-y border-line py-3.5 text-[17px] font-semibold text-ink">{allowance}</p>
      <ul className="mt-4 mb-7 space-y-2.5">
        {lines.map((l) => (
          <li key={l} className="flex gap-2.5 text-[15px] leading-snug text-ink-2">
            <Check className="mt-0.5 size-4 shrink-0 text-caption" strokeWidth={2.25} aria-hidden />
            {l}
          </li>
        ))}
      </ul>
      <Button href={cta.href} variant={recommended ? "primary" : "secondary"} className="mt-auto w-full">{cta.label}</Button>
    </article>
  );
}

export function PlanCard({ plan, billing }: { plan: Plan; billing: Billing }) {
  const annual = billing === "annual";
  return (
    <Card
      name={plan.name}
      tagline={tagline(plan)}
      recommended={plan.highlight === "recommended"}
      price={<RollingPrice value={price(plan, billing)} dir={annual ? 1 : -1} />}
      was={annual ? money(plan.monthly) : undefined}
      billed={annual ? `${money(yearly(plan))} billed yearly` : "Billed monthly"}
      saved={annual ? money(saved(plan)) : undefined}
      allowance={allowanceLine(plan)}
      lines={cardLines(plan)}
      cta={{ label: isApiPlan(plan) ? "Get an API key" : `Start ${plan.name}`, href: signupHref(plan, billing) }}
    />
  );
}

export function EnterpriseCard() {
  return (
    <Card name={enterprise.name} tagline={enterprise.tagline} price="Custom" billed="Priced by contract"
      allowance="Custom volume" lines={enterprise.lines} cta={{ label: "Email us", href: enterprise.href }} />
  );
}
