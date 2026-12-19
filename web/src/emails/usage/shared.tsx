/**
 * Shared wording and maths for the usage / upgrade emails. Web app and API differ in a few places
 * (API mentions 402 insufficient_words and the dashboard), so every product-specific phrase lives here.
 */
import { overage, yearly, type Billing, type Plan } from "@/lib/plans";
import type { BaseProps } from "../components/define";
import { getPlan, money, num, perMonth, productOf, rateLabel, upgradeMath, usd } from "../components/format";
import type { FooterOptions } from "../components/Layout";
import { c, ERROR_402, font, routes, url } from "../components/theme";
import { Mono } from "../components/ui";

export type UsageBase = BaseProps & {
  planId: string;
  billing: Billing;
  /** e.g. "Oct 10, 2026" */
  resetsOn: string;
  /** API accounts: the organization name. */
  org?: string;
};

export function usageCtx(p: UsageBase) {
  const plan = getPlan(p.planId);
  const product = productOf(plan);
  const api = product === "api";
  const m = upgradeMath(plan, p.billing);
  return {
    plan,
    product,
    api,
    allowance: plan.words ?? 0,
    resetsShort: p.resetsOn.replace(/, \d{4}$/, ""),
    billingUrl: url(api ? routes.apiBilling : routes.appBilling),
    overageUrl: `${url(api ? routes.apiBilling : routes.appBilling)}#pay-as-you-go`,
    usageUrl: url(api ? routes.apiUsage : routes.appUsage),
    rate: rateLabel(plan),
    caps: (api ? overage.api : overage.app).capOptions,
    who: api ? (p.org ?? "Your organization") : "You",
    next: m.next,
    breakEven: m.breakEven,
    diff: m.diff,
  };
}

export const usageFooter = (p: UsageBase, kind: FooterOptions["kind"] = "usage"): FooterOptions => ({ email: p.email, kind, product: productOf(getPlan(p.planId)) });

export const capList = (caps: readonly number[]) => {
  const s = caps.map((x) => usd(x, false));
  return `${s.slice(0, -1).join(", ")} or ${s[s.length - 1]}`;
};

/** Whole days from a to b ("Oct 8, 2026" style dates). Null if either can't be parsed. */
export const daysBetween = (a: string, b: string) => {
  const x = Date.parse(a), y = Date.parse(b);
  return Number.isNaN(x) || Number.isNaN(y) ? null : Math.round((y - x) / 86_400_000);
};

/** What stops when the words run out, in each product's terms. */
export const pausedLine = (api: boolean, until: string) =>
  api ? `requests to /rewrite and /detect return ${ERROR_402} until ${until}` : `rewrites and detection pause until ${until}`;

/** "Ultra: 30,000 words a month for $32.49/mo, billed annually ($389.90 a year)." */
export function upgradeLine(next: Plan, b: Billing) {
  const words = next.words ? `${num(next.words)} words a month` : "Unlimited words (fair use)";
  return `${words} for ${perMonth(next, b)}${b === "annual" ? ` (${money(yearly(next))} a year)` : ""}`;
}

/** "Past 11,111 extra words in a month, upgrading to Ultra costs less than pay-as-you-go." */
export function breakEvenLine(next: Plan | null, breakEven: number | null) {
  if (!next || breakEven === null) return null;
  return `Past ${num(breakEven)} extra words in a month, upgrading to ${next.name} costs less than pay-as-you-go.`;
}

/** Inline 402 code for HTML. */
export const Code402 = () => <Mono nowrap>{ERROR_402}</Mono>;

/** "12,140 of 15,000 words used" + percent, above a Meter. */
export function MeterLabel({ used, total, percent, tone = "blue" }: { used: number; total: number; percent: number; tone?: "blue" | "orange" }) {
  return (
    <table role="presentation" cellPadding={0} cellSpacing={0} border={0} width="100%" style={{ margin: "22px 0 10px" }}>
      <tbody>
        <tr>
          <td className="e-ink" style={{ fontFamily: font.body, fontSize: 14, lineHeight: "20px", color: c.ink }}>
            <strong style={{ fontWeight: 600 }}>{num(used)}</strong> <span className="e-muted" style={{ color: c.muted }}>of {num(total)} words used</span>
          </td>
          <td align="right" className={tone === "orange" ? "e-orange" : "e-link"} style={{ fontFamily: font.display, fontSize: 15, lineHeight: "20px", fontWeight: 800, color: tone === "orange" ? c.orange : c.blue, textAlign: "right" }}>
            {percent}%
          </td>
        </tr>
      </tbody>
    </table>
  );
}
