"use client";
/**
 * The web app allowance as the pages show it, derived from the real account (GET /app/v1/account) and plans.ts.
 * Nothing here is invented: with no account (service not reachable) the hook returns null and pages say so.
 */
import { appPlanFor, fairUse, nextPlan, overage, upgradeBreakEven, type Billing, type Plan } from "@/lib/plans";
import type { AppAccount } from "@/lib/client";
import { useApp } from "./context";

export const APP_RATE = overage.app.per1k;
/** Words a cap pays for, billed per started 1,000. */
export const capWords = (cap: number, rate: number = APP_RATE) => Math.floor(cap / rate) * 1000;

export const dateOf = (unix: number, opts: Intl.DateTimeFormatOptions = { month: "short", day: "numeric" }) => new Date(unix * 1000).toLocaleDateString("en-US", opts);

export type Allowance = ReturnType<typeof allowanceOf>;

export function allowanceOf(a: AppAccount) {
  const plan: Plan | null = appPlanFor(a.plan);
  const billing: Billing = a.billing ?? "monthly";
  const unlimited = a.allowance.unlimited;
  const { total, used, left } = a.allowance;
  const o = a.overage;
  const capRoomUsd = Math.max(0, o.cap_usd - o.accrued_usd);
  const paygRoom = o.enabled ? capWords(capRoomUsd, o.rate_per_1k) : 0;
  const pauseAt = a.fair_use?.pause_at ?? fairUse.pauseAt;
  // The free try (contract APP_TRIAL): one rewrite of up to 300 words without a plan. Absent from older engines.
  const trial = a.trial ?? null;
  const onTrial = a.plan === "none" && !!trial?.eligible;
  return {
    account: a,
    plan,
    hasPlan: a.plan !== "none",
    trial,
    /** No plan, and the free rewrite is still unused: the editor runs one rewrite of up to `trialLeft` words. */
    onTrial,
    trialLeft: onTrial ? trial!.words_left : 0,
    billing,
    next: plan ? nextPlan(plan) : null,
    /** Extra words a month past which the next plan costs less than pay as you go. */
    breakEven: plan ? upgradeBreakEven(plan, billing) : null,
    unlimited,
    total, used, left,
    /** Share of the allowance used; for Unlimited, of the fair-use ceiling. */
    ratio: unlimited ? used / Math.max(1, a.fair_use?.words ?? fairUse.words) : total ? used / total : 0,
    reached: !unlimited && a.plan !== "none" && left <= 0,
    enabled: o.enabled,
    cap: o.cap_usd,
    rate: o.rate_per_1k,
    overWords: o.words_over,
    accrued: o.accrued_usd,
    capWords: capWords(o.cap_usd, o.rate_per_1k),
    /** Under one more started 1,000 words of room: the next run past the allowance would be refused. */
    capReached: o.enabled && capRoomUsd < o.rate_per_1k,
    /** Words that can still be spent this period without a 402 (Unlimited: until the fair-use pause). */
    available: a.plan === "none" ? 0 : unlimited ? Math.max(0, pauseAt - used) : left + paygRoom,
    fairUseOver: !!a.fair_use?.over,
    paused: !!a.fair_use?.paused,
    resets: dateOf(a.renews),
    resetsLong: dateOf(a.renews, { month: "long", day: "numeric", year: "numeric" }),
    periodStart: dateOf(a.period_start),
  };
}

/** The allowance for the signed-in workspace, or null while loading / when the service isn't reachable. */
export function useAllowance() {
  const { account } = useApp();
  return account ? allowanceOf(account) : null;
}
