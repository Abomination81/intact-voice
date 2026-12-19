import { apiPlans, appPlans, isApiPlan, nextPlan, overageRate, price, upgradeBreakEven, usd, yearly, type Billing, type Plan } from "@/lib/plans";
import type { Product } from "./theme";

export { usd };

/** Look up a plan by id. Throws on an unknown id so a typo never ships a blank price. */
export function getPlan(id: string): Plan {
  const p = [...appPlans, ...apiPlans].find((x) => x.id === id);
  if (!p) throw new Error(`Unknown plan id: ${id}`);
  return p;
}

export const productOf = (p: Plan): Product => (isApiPlan(p) ? "api" : "app");
/** Currency without ".00" on whole amounts: "$3,890", "$389.90". */
export const money = (n: number) => usd(n, !Number.isInteger(Math.round(n * 100) / 100));
export const num = (n: number) => Math.round(n).toLocaleString("en-US");
export const pct = (used: number, total: number) => Math.min(100, Math.round((used / total) * 100));

/** "$15.83/mo, billed annually" or "$18.99/mo". */
export const perMonth = (p: Plan, b: Billing) => `${usd(price(p, b))}/mo${b === "annual" ? ", billed annually" : ""}`;
/** What one charge for the plan costs: the yearly total on annual billing. */
export const charge = (p: Plan, b: Billing) => (b === "annual" ? yearly(p) : p.monthly);
export const billingLabel = (b: Billing) => (b === "annual" ? "Annual" : "Monthly");

/** "$1.50 per 1,000 words" */
export const rateLabel = (p: Plan) => {
  const r = overageRate(p);
  return r === null ? "Not available" : `${usd(r)} per 1,000 words`;
};

/** Everything the upgrade and pay-as-you-go emails need about the step up. */
export function upgradeMath(p: Plan, b: Billing) {
  const next = nextPlan(p);
  return {
    next,
    rate: overageRate(p),
    breakEven: upgradeBreakEven(p, b),
    /** Monthly-equivalent price difference between the next plan and this one. */
    diff: next ? price(next, b) - price(p, b) : null,
  };
}

/** Words a cap buys at this plan's rate (rounded down to whole thousands, since billing is per started 1,000). */
export const wordsForCap = (p: Plan, cap: number) => {
  const r = overageRate(p);
  return r === null ? 0 : Math.floor(cap / r) * 1000;
};

/** "sk_live_••••a1F9": the key's environment prefix and last 4 characters, never more. */
export const maskKey = (prefix: string, last4: string) => `${prefix}••••${last4.slice(-4)}`;
