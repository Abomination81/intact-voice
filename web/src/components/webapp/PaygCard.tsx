"use client";
/**
 * "Pay as you go" settings card for the web app's Billing page (ported from the design).
 * Presentational only: callers pass the real numbers (from the account) and the handlers.
 */
import { motion } from "motion/react";
import { ArrowUpRight, Coins, TrendingUp } from "lucide-react";
import { usd } from "@/lib/plans";
import { cn } from "@/lib/cn";
import { AnimatedNumber, Btn, Card, EASE, Pill, Segmented, Switch } from "@/components/dashboard/ui";

const int = (v: number) => Math.round(v).toLocaleString("en-US");

export function PaygCard({
  enabled, onToggle, cap, capOptions, onCap, rate, overWords, accrued, capWords, resets, stopNote, breakEven, upgradeName, onUpgrade, className, footer, lockedNote,
}: {
  enabled: boolean; onToggle: (v: boolean) => void;
  cap: number; capOptions: readonly number[]; onCap: (v: number) => void;
  /** USD per 1,000 words. */
  rate: number; overWords: number; accrued: number; capWords: number;
  /** Date the allowance resets, e.g. "Oct 14". */
  resets: string;
  /** What happens with overage off or at the cap, e.g. "requests return 402". */
  stopNote: string;
  breakEven: number | null; upgradeName?: string; onUpgrade?: () => void;
  className?: string; footer?: React.ReactNode;
  /** Why it can't be switched on right now (billing not live, no subscription), shown under the title. */
  lockedNote?: string | null;
}) {
  const share = cap > 0 ? Math.min(1, accrued / cap) : 0;
  const atCap = enabled && overWords >= capWords;
  return (
    <Card className={cn("flex flex-col scroll-mt-24", className)} id="pay-as-you-go">
      <div className="flex items-start gap-3 px-5 pt-5 sm:px-6">
        <span className="mt-0.5 grid size-8 shrink-0 place-items-center rounded-[10px] bg-bg-subtle text-ink-2 hairline"><Coins className="size-4" strokeWidth={1.75} /></span>
        <div className="min-w-0 flex-1">
          <h2 className="text-[15px] font-semibold tracking-[-0.01em] text-ink">Pay as you go</h2>
          <p className="mt-0.5 text-[13px] leading-snug text-muted">Keeps you running past your allowance, up to a monthly cap you set.</p>
          {lockedNote && !enabled && <p className="mt-1 text-[12px] text-[#7a4f00]">{lockedNote}</p>}
        </div>
        <Switch label="Pay as you go" checked={enabled} onChange={onToggle} />
      </div>
      <div className="flex-1 px-5 pt-4 sm:px-6">
        <div className="flex flex-wrap items-center gap-2">
          {enabled
            ? atCap ? <Pill tone="ai" dot>Cap reached</Pill> : <Pill tone="human" dot>On · up to {usd(cap, false)} a month</Pill>
            : <Pill dot>Off</Pill>}
          <span className="text-[12px] text-muted tabular-nums">{usd(rate)} per 1,000 words</span>
        </div>

        <div className="mt-4 flex items-end justify-between gap-3">
          <div>
            <p className="text-[12px] text-muted">This period so far</p>
            <p className="mt-0.5 font-display text-[32px] font-semibold leading-none tracking-[-0.03em] tabular-nums">
              <AnimatedNumber value={accrued} format={(v) => usd(v)} />
            </p>
          </div>
          <p className="pb-0.5 text-right text-[12px] text-muted tabular-nums">
            <span className="font-medium text-ink">{int(overWords)}</span> words over<br />of {int(capWords)} the cap covers
          </p>
        </div>
        <div className="mt-3 h-2 overflow-hidden rounded-full bg-black/[.06]" aria-hidden>
          <motion.div className={cn("h-full rounded-full", atCap ? "bg-ai" : "bg-mixed")} initial={{ width: 0 }} animate={{ width: `${share * 100}%` }} transition={{ duration: 0.9, ease: EASE }} />
        </div>

        <div className="mt-5">
          <p className="mb-2 text-[12.5px] font-medium text-ink-2">Monthly cap</p>
          <Segmented label="Monthly pay-as-you-go cap" size="sm" value={String(cap)} onChange={(v) => onCap(Number(v))}
            options={capOptions.map((c) => ({ value: String(c), label: usd(c, false) }))} />
        </div>

        <p className="mt-4 text-[12px] leading-relaxed text-muted">
          {enabled
            ? <>Billed monthly in arrears, per started 1,000 words. At the cap, {stopNote} until {resets}.</>
            : <>Off: when your allowance runs out, {stopNote} until {resets}. Nothing extra is charged.</>}
        </p>
      </div>

      {breakEven !== null && upgradeName && (
        <div className="mx-5 mb-5 mt-4 rounded-2xl bg-accent-soft/50 p-3.5 ring-1 ring-inset ring-accent/15 sm:mx-6">
          <p className="flex items-start gap-2 text-[12.5px] leading-relaxed text-ink-2">
            <TrendingUp className="mt-0.5 size-3.5 shrink-0 text-accent" strokeWidth={2} />
            <span>Past <b className="font-semibold tabular-nums text-ink">{int(breakEven)}</b> extra words in a month, {upgradeName} costs less than paying as you go.</span>
          </p>
          {onUpgrade && <Btn size="sm" variant="primary" className="ml-5 mt-2.5" onClick={onUpgrade}>Upgrade to {upgradeName}<ArrowUpRight strokeWidth={1.75} /></Btn>}
        </div>
      )}
      {footer}
    </Card>
  );
}
