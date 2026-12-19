/**
 * Read-only helpers over @/lib/plans for the product pages, so plan facts (rate limits, voices, deep mode)
 * come from the single source of truth. Works for both products: pass apiPlans or appPlans.
 */
import { apiPlans, appPlans, DETECT_RATIO, isApiPlan, type Plan } from "@/lib/plans";

/** A KPI value from a plan card, e.g. kpi(plan, "Rate limit") → "60 req/min". */
export const kpi = (p: Plan, label: string) => p.kpis.find((k) => k.label === label)?.value ?? "–";

/** Whether a plan (or any plan it inherits from) lists a feature matching `re`. */
export function hasFeature(p: Plan, re: RegExp): boolean {
  const list = isApiPlan(p) ? apiPlans : appPlans;
  for (let cur: Plan | undefined = p; cur; cur = list.find((x) => x.name === cur!.inherits)) {
    if (cur.features.some((f) => re.test(f))) return true;
  }
  return false;
}
export const hasDeep = (p: Plan) => hasFeature(p, /\bdeep\b/i);
export const deepPlans = (list: Plan[]) => list.filter(hasDeep).map((p) => p.name);

/** Words scanned per word of allowance on Detect (DETECT_RATIO 0.2 → 5). */
export const DETECT_WORDS_PER_UNIT = Math.round(1 / DETECT_RATIO);

/** "Basic API 3, Pro API 15 and Ultra API unlimited" */
export const voiceLimits = (list: Plan[]) => joinAnd(list.map((p) => `${p.name} ${kpi(p, "Voices").replace(/^Unlimited$/, "unlimited")}`));

/** "Basic API 60 req/min, Pro API 180 req/min and Ultra API 600 req/min" */
export const rateLimits = (list: Plan[]) => joinAnd(list.map((p) => `${p.name} ${kpi(p, "Rate limit")}`));

/** Join names as "A, B and C". */
export const joinAnd = (xs: string[]) => (xs.length < 2 ? xs.join("") : `${xs.slice(0, -1).join(", ")} and ${xs[xs.length - 1]}`);
