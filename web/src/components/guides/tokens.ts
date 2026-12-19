import { appPlans, apiPlans, price, yearly, usd, overage, MONTHS_PAID_ANNUAL } from "@/lib/plans";
import { dataPolicy } from "@/lib/policy";
import { withBrand } from "@/lib/guides";

/** Whole-dollar amounts without cents ($89), everything else with cents ($8.99). */
export const money = (n: number) => usd(n, !Number.isInteger(n));

/**
 * Resolves the tokens guide text uses so prices and policy figures always come from plans.ts / policy.ts:
 *   {{brand}} {{brandslug}}
 *   {{app:<planId>:monthly|yearly|annual}}  {{api:<planId>:monthly|yearly|annual}}
 *   {{kpi:<planId>:<kpi label>}}  {{overage:app|api}}  {{annualFree}}  {{monthsPaid}}  {{ttl}}
 * Unknown tokens are left visible so a typo shows up on the page.
 */
export function resolve(s: string): string {
  return withBrand(s).replace(/\{\{([^}]+)\}\}/g, (whole, key: string) => {
    const [kind, id, field] = key.split(":");
    const plan = [...appPlans, ...apiPlans].find((p) => p.id === id);
    if ((kind === "app" || kind === "api") && plan) {
      if (field === "monthly") return money(plan.monthly);
      if (field === "yearly") return money(Math.round(yearly(plan) * 100) / 100);
      if (field === "annual") return money(Math.round(price(plan, "annual") * 100) / 100);
    }
    if (kind === "kpi" && plan) return plan.kpis.find((k) => k.label === field)?.value ?? whole;
    if (kind === "overage" && (id === "app" || id === "api")) return money(overage[id].per1k);
    if (key === "annualFree") return `${12 - MONTHS_PAID_ANNUAL} months free`;
    if (key === "monthsPaid") return String(MONTHS_PAID_ANNUAL);
    if (key === "ttl") return String(dataPolicy.jobResultTtlMinutes);
    return whole;
  });
}
