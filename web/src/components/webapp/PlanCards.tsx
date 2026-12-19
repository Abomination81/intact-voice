"use client";
/** The web app's plan grid (ported from the design). Prices come from plans.ts. */
import { motion } from "motion/react";
import { Building2, Check, Sparkles } from "lucide-react";
import { price, saved, usd, words, yearly, type Billing, type Plan } from "@/lib/plans";
import { cn } from "@/lib/cn";
import { AnimatedNumber, Btn, EASE, Pill, Segmented } from "@/components/dashboard/ui";

export function BillingToggle({ value, onChange, className }: { value: Billing; onChange: (b: Billing) => void; className?: string }) {
  return (
    <Segmented label="Billing cycle" value={value} onChange={onChange} className={className}
      options={[
        { value: "annual", label: <>Annual <span className="rounded-full bg-human/12 px-1.5 text-[10.5px] font-semibold text-[#0A7A50]">2 months free</span></> },
        { value: "monthly", label: "Monthly" },
      ]} />
  );
}

/** Monthly-equivalent price with the monthly price crossed out when billed annually. */
export function PriceTag({ plan, billing, size = "md", dark = false }: { plan: Plan; billing: Billing; size?: "md" | "lg"; dark?: boolean }) {
  return (
    <div>
      <p className={cn("flex flex-wrap items-baseline gap-x-2 font-display font-semibold leading-none tracking-[-0.03em] tabular-nums", size === "lg" ? "text-[34px]" : "text-[28px]")}>
        <AnimatedNumber value={price(plan, billing)} format={(v) => usd(v)} />
        <span className={cn("text-[13px] font-normal tracking-normal", dark ? "text-night-muted" : "text-muted")}>/mo</span>
        {billing === "annual" && <s className={cn("text-[14px] font-medium tracking-normal", dark ? "text-night-muted/80" : "text-muted/80")}>{usd(plan.monthly)}</s>}
      </p>
      <p className={cn("mt-1.5 text-[12px] tabular-nums", dark ? "text-night-muted" : "text-muted")}>
        {billing === "annual" ? <>Billed {usd(yearly(plan))} yearly · save {usd(saved(plan))}</> : <>Billed monthly · cancel anytime</>}
      </p>
    </div>
  );
}

export function PlanCards({ plans, currentId, pickedId, billing, onChoose, enterprise, unit = "words / month" }: {
  plans: Plan[]; currentId: string; pickedId?: string | null; billing: Billing; onChoose: (p: Plan) => void;
  enterprise?: { name: string; blurb: string; points: string[]; onContact: () => void }; unit?: string;
}) {
  const currentIdx = plans.findIndex((p) => p.id === currentId);
  return (
    <div className={cn("grid gap-4 sm:grid-cols-2", plans.length + (enterprise ? 1 : 0) >= 4 ? "xl:grid-cols-4" : "xl:grid-cols-3")}>
      {plans.map((p, i) => {
        const current = p.id === currentId;
        return (
          <motion.div key={p.id} whileHover={{ y: -3 }} transition={{ duration: 0.25, ease: EASE }}
            className={cn("relative flex flex-col rounded-[20px] bg-white p-5 shadow-[var(--shadow-card)]", current ? "ring-2 ring-accent" : pickedId === p.id ? "ring-2 ring-violet" : "hairline")}>
            <div className="flex items-center justify-between gap-2">
              <p className="text-[15px] font-semibold text-ink">{p.name}</p>
              {current ? <Pill tone="accent">Current</Pill> : pickedId === p.id ? <Pill tone="violet">Your pick</Pill> : p.highlight === "recommended" ? <Pill tone="violet"><Sparkles className="size-3" />Recommended</Pill> : p.highlight === "best-value" ? <Pill tone="human">Best value</Pill> : null}
            </div>
            <p className="mt-1 text-[12.5px] leading-snug text-muted">{p.tagline}</p>
            <div className="mt-4"><PriceTag plan={p} billing={billing} /></div>
            <p className="mt-4 rounded-xl bg-bg-subtle/80 px-3 py-2 text-[13px] font-medium tabular-nums text-ink">
              {p.words === null ? "Unlimited words (fair use)" : <>{p.words.toLocaleString("en-US")} {unit}</>}
            </p>
            <ul className="mt-4 space-y-2">
              {p.kpis.filter((k) => k.label !== "Words").map((k) => (
                <li key={k.label} className="flex items-center justify-between gap-2 text-[12.5px]"><span className="text-muted">{k.label}</span><span className="font-medium tabular-nums text-ink-2">{k.value}</span></li>
              ))}
            </ul>
            <ul className="mt-4 space-y-2 border-t border-line pt-4">
              {p.inherits && <li className="text-[12px] font-medium text-muted">Everything in {p.inherits}, plus</li>}
              {p.features.slice(0, 4).map((f) => <li key={f} className="flex items-start gap-2 text-[12.5px] leading-snug text-ink-2"><Check className="mt-0.5 size-3.5 shrink-0 text-human" strokeWidth={2.5} />{f}</li>)}
            </ul>
            <div className="mt-auto pt-5">
              <Btn variant={current ? "secondary" : i > currentIdx ? "primary" : "secondary"} disabled={current} className="w-full" onClick={() => onChoose(p)}>
                {current ? "Current plan" : currentIdx < 0 ? `Choose ${p.name}` : i > currentIdx ? `Upgrade to ${p.name}` : `Switch to ${p.name}`}
              </Btn>
            </div>
          </motion.div>
        );
      })}
      {enterprise && (
        <motion.div whileHover={{ y: -3 }} transition={{ duration: 0.25, ease: EASE }}
          className="relative flex flex-col overflow-hidden rounded-[20px] bg-night p-5 text-night-ink shadow-[var(--shadow-card)]">
          <div className="relative flex items-center gap-2">
            <Building2 className="size-4 text-[#9DB0FF]" strokeWidth={1.75} />
            <p className="text-[15px] font-semibold">{enterprise.name}</p>
          </div>
          <p className="relative mt-4 font-display text-[28px] font-semibold leading-none tracking-[-0.03em]">Custom</p>
          <p className="relative mt-1.5 text-[12px] text-night-muted">Volume above {words(1_000_000)} words / month</p>
          <p className="relative mt-4 text-[12.5px] leading-relaxed text-night-muted">{enterprise.blurb}</p>
          <ul className="relative mt-4 space-y-2 border-t border-white/10 pt-4">
            {enterprise.points.map((f) => <li key={f} className="flex items-start gap-2 text-[12.5px] text-night-ink/90"><Check className="mt-0.5 size-3.5 shrink-0 text-[#4ade80]" strokeWidth={2.5} />{f}</li>)}
          </ul>
          <div className="relative mt-auto pt-5">
            <button type="button" onClick={enterprise.onContact}
              className="inline-flex h-9 w-full items-center justify-center rounded-full bg-white text-[13.5px] font-medium text-ink transition-colors hover:bg-white/90 active:scale-[.97] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white">
              Contact sales
            </button>
          </div>
        </motion.div>
      )}
    </div>
  );
}
