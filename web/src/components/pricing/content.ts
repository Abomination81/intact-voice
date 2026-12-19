import { LIMITS } from "contract";
import { hasDeep, hasFeature, kpi } from "@/components/product/planFacts";
import { brand } from "@/lib/brand";
import {
  WEB_APP_ON_SALE, apiEnterprise, apiPlans, appPlans, DETECT_RATIO, fairUse, overage, price, usd, words, type Plan,
} from "@/lib/plans";
import { money } from "./format";
import type { Product } from "./PricingContext";

/**
 * Pricing page copy and table data for both products. Every price, allowance, rate and limit comes from @/lib/plans
 * (and LIMITS from contract), so the page can't drift from billing.
 */

export const plansFor = (p: Product): Plan[] => (p === "app" ? appPlans : apiPlans);

const fmtInt = (n: number) => n.toLocaleString("en-US");
const plural = (v: string, one: string, many: string) => `${v} ${v === "1" ? one : many}`;
const rpm = (p: Plan) => kpi(p, "Rate limit").replace(/\s*req\/min$/, "");
const apiTop = apiPlans[apiPlans.length - 1];

/** Short card taglines (the long ones in plans.ts stay for structured data and other pages). */
const taglines: Record<string, string> = {
  basic: "A few posts a month.",
  pro: "Publishing every week.",
  ultra: "Long-form and several writers.",
  unlimited: "Daily, high-volume publishing.",
  "api-basic": "One publishing workflow.",
  "api-pro": "Content teams shipping daily.",
  "api-ultra": "Products and high volume.",
};
export const tagline = (p: Plan) => taglines[p.id] ?? p.tagline;

/** The three lines under a card's word allowance, from the plan's KPIs and features. */
export function cardLines(p: Plan): string[] {
  const voices = plural(kpi(p, "Voices"), "voice", "voices");
  switch (p.id) {
    case "basic": return [voices, "Light and standard rewrites", "Blog, X, LinkedIn and email"];
    case "pro": return [voices, "Deep rewrite for heavy AI drafts", "Before and after report"];
    case "ultra": return [voices, "Faster queue", "Priority support"];
    case "unlimited": return [voices, "Fastest queue", "Early access to new features"];
    case "api-basic": return [`${rpm(p)} requests / min`, voices, "Rewrite and Detect"];
    case "api-pro": return [`${rpm(p)} requests / min`, voices, "Deep mode"];
    case "api-ultra": return [`${rpm(p)} requests / min`, voices, "Highest queue priority"];
    default: return [voices, ...p.features.slice(0, 2)];
  }
}

export const allowanceLine = (p: Plan) => (p.words === null ? "Unlimited words, fair use" : `${fmtInt(p.words)} words / month`);

export const enterprise = {
  name: apiEnterprise.name,
  tagline: `Above ${words(apiTop.words)} words a month.`,
  lines: apiEnterprise.points.slice(1, 4),
  href: `mailto:${brand.supportEmail}`,
};

/* ---------- Notes under the cards ---------- */
export const shared: Record<Product, string> = {
  app: `Your voice from up to ${LIMITS.voice_max_samples} samples, a fact check on every rewrite, the AI-detector score sentence by sentence, and your text deleted after each job.`,
  api: "Rewrite and Detect over REST, a fact check that fails closed (422, not billed), AI-detector scores before and after, signed webhooks, and a usage dashboard with alerts.",
};

export const overageNote: Record<Product, string> = {
  app: `Run out? Upgrade, or switch on pay as you go at ${usd(overage.app.per1k)} per 1,000 words with a monthly cap you set. Off by default. Unlimited has no overage.`,
  api: `Run out? Upgrade, or switch on pay as you go at ${usd(overage.api.per1k)} per 1,000 words with a monthly cap you set. Off by default.`,
};

export const firstFree = `Your first 300 words are free. Then from ${money(price(appPlans[0], "annual"))} a month.`;

/* ---------- Compare tables (6 rows each) ---------- */
export type Cell = string | boolean;
export type CompareRow = { label: string; values: Cell[] };

const deep = (list: Plan[]) => list.map(hasDeep);

export const compare: Record<Product, { cols: string[]; rows: CompareRow[]; note?: string }> = {
  app: {
    cols: appPlans.map((p) => p.name),
    rows: [
      { label: "Words / month", values: appPlans.map((p) => (p.words === null ? "Unlimited*" : words(p.words))) },
      { label: "Voices", values: appPlans.map((p) => kpi(p, "Voices")) },
      { label: "Deep rewrite", values: deep(appPlans) },
      { label: "Before and after report", values: appPlans.map((p) => hasFeature(p, /before\/after/i)) },
      { label: "Queue", values: ["Standard", "Standard", "Faster", "Fastest"] },
      { label: "Support", values: ["Email", "Email", "Priority", "Priority"] },
    ],
    note: "*Fair use applies.",
  },
  api: {
    cols: [...apiPlans.map((p) => p.name.replace(" API", "")), apiEnterprise.name],
    rows: [
      { label: "Words / month", values: [...apiPlans.map((p) => words(p.words)), "Custom"] },
      { label: "Requests / min", values: [...apiPlans.map(rpm), "Custom"] },
      { label: "Voices", values: [...apiPlans.map((p) => kpi(p, "Voices")), "By contract"] },
      { label: "Deep mode", values: [...deep(apiPlans), "By contract"] },
      { label: "Detect calibrated to a writer", values: [...apiPlans.map((p) => hasFeature(p, /calibrated/i)), "By contract"] },
      { label: "Support", values: ["Email", "Priority email", "Priority", "By contract"] },
    ],
  },
};

/* ---------- Billing FAQ ---------- */
const perDetect = Math.round(1 / DETECT_RATIO);
const payg = WEB_APP_ON_SALE
  ? `${usd(overage.app.per1k)} per 1,000 words in the web app, ${usd(overage.api.per1k)} on the API`
  : `${usd(overage.api.per1k)} per 1,000 words`;

export const faqs: { q: string; a: string }[] = [
  {
    q: "What counts as a word?",
    a: `Each word you rewrite counts as one. Detect counts one word for every ${perDetect} it scans. Voice profiles aren't billed.`,
  },
  {
    q: "What happens when I run out?",
    a: `${WEB_APP_ON_SALE ? "Rewrites pause, and API requests stop with HTTP 402," : "Requests stop with HTTP 402"} until your words reset next month. To keep going, upgrade or switch on pay as you go (${payg}, up to a cap you set).`,
  },
  {
    q: "Can I change plans?",
    a: "Yes, anytime, from Billing. Your words reset every month on monthly and yearly plans alike.",
  },
  {
    q: "Can I cancel?",
    a: "Anytime. Your plan runs to the end of the period you paid for. There are no refunds for partial periods.",
  },
  {
    q: "Am I charged if a fact would change?",
    a: "No. If a number, date, link, name or claim would change, the rewrite stops and isn't billed. On the API that's a 422.",
  },
  ...(WEB_APP_ON_SALE ? [{
    q: "What does fair use mean on Unlimited?",
    a: `Past ${fmtInt(fairUse.words)} words in a month, rewrites keep going at the lowest queue priority. At ${fmtInt(fairUse.pauseAt)} they pause until your words reset.`,
  }] : []),
];
