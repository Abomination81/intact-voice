/**
 * Plans and prices: single source of truth for the website (pricing page, API page, dashboards, docs, emails).
 * The billing engine's plan tables live in contract/src (PLANS for the API, APP_PLANS for the web app); keep them in step.
 * Two products, sold separately (a workspace can hold one plan of each):
 *  - App plans: the web app at /app (paste in, rewrite, check, copy out). Checkout ids are "app-" + id ("app-pro").
 *  - API plans: programmatic access for pipelines, CMSs and products.
 * Both products are on sale: the API host is live and the engine has all eight STRIPE_PRICE_APP_* prices. The pricing
 * page opens on the web app (the cheaper everyday product) and the API is one tab away (/pricing#api).
 * WEB_APP_ON_SALE is on by default; NEXT_PUBLIC_WEB_APP_ON_SALE=false is an emergency switch that hides the web app
 * plans from the pricing page, the home page and the nav (the web app keeps working for anyone who has a plan).
 * The web app includes one free 300-word rewrite. Annual billing = 10 months' price for 12 months (2 months free), selected by default.
 * Words are the unit: 1 rewritten word = 1 word of allowance; Detect uses 1 word per 5 words scanned.
 * API plan features must be enforced by the engine (contract PLANS: rpm, voices, deep, calibrate, queue priority).
 * No SLA, audit log, team roles or batch endpoint exists yet, so none is listed.
 */
import { APP_FAIR_USE } from "contract";

export type Billing = "annual" | "monthly";
export const WEB_APP_ON_SALE = process.env.NEXT_PUBLIC_WEB_APP_ON_SALE !== "false";
export const MONTHS_PAID_ANNUAL = 10;
export const DETECT_RATIO = 0.2;

export type Plan = {
  id: string;
  name: string;
  monthly: number;               // USD per month, billed monthly
  words: number | null;          // monthly word allowance; null = unlimited (fair use)
  tagline: string;               // one-line positioning
  bestFor: string;               // who it's for
  kpis: { label: string; value: string }[]; // outcome-style numbers shown on the card
  features: string[];
  inherits?: string;             // "Everything in X, plus"
  highlight?: "recommended" | "best-value";
};

export const appPlans: Plan[] = [
  {
    id: "basic", name: "Basic", monthly: 8.99, words: 5_000,
    tagline: "For the occasional post that has to sound like you.",
    bestFor: "Freelancers, consultants and founders posting a few times a month",
    kpis: [{ label: "Blog posts", value: "≈ 6 / mo" }, { label: "LinkedIn posts", value: "≈ 25 / mo" }, { label: "Voices", value: "1" }],
    features: ["Rewrite in the web editor", "AI detection with sentence-level reasons", "Fact check on every rewrite", "Blog, X, LinkedIn and email presets", "Copy-ready output", "Your text is deleted after the job"],
  },
  {
    id: "pro", name: "Pro", monthly: 18.99, words: 15_000, highlight: "recommended",
    tagline: "For people who publish every week.",
    bestFor: "Marketers, creators and small teams with a weekly content calendar",
    kpis: [{ label: "Blog posts", value: "≈ 18 / mo" }, { label: "LinkedIn posts", value: "≈ 75 / mo" }, { label: "Voices", value: "3" }],
    inherits: "Basic",
    features: ["Deep rewrite mode for heavy AI drafts", "3 voice profiles", "Before/after detection report"],
  },
  {
    id: "ultra", name: "Ultra", monthly: 38.99, words: 30_000,
    tagline: "For long-form and several voices.",
    bestFor: "Agencies, ghostwriters and editors handling more than one writer",
    kpis: [{ label: "Blog posts", value: "≈ 36 / mo" }, { label: "Long-form guides", value: "≈ 12 / mo" }, { label: "Voices", value: "10" }],
    inherits: "Pro",
    features: ["10 voice profiles", "Faster processing queue", "Priority support"],
  },
  {
    id: "unlimited", name: "Unlimited", monthly: 78.99, words: null, highlight: "best-value",
    tagline: "For daily, high-volume publishing.",
    bestFor: "Content leads and in-house teams who never want to count words",
    kpis: [{ label: "Words", value: "Unlimited*" }, { label: "Voices", value: "Unlimited" }, { label: "Queue", value: "Fastest" }],
    inherits: "Ultra",
    features: ["Unlimited words (fair use)", "Unlimited voice profiles", "Fastest processing", "Early access to new features"],
  },
];

export const apiPlans: Plan[] = [
  {
    id: "api-basic", name: "Basic API", monthly: 89, words: 200_000,
    tagline: "Automate one publishing workflow.",
    bestFor: "Small sites, side projects and a single CMS integration",
    kpis: [{ label: "Articles", value: "≈ 230 / mo" }, { label: "Rate limit", value: "60 req/min" }, { label: "Voices", value: "3" }],
    features: ["REST API: Rewrite + Detect", "Light and standard strength", "Fact check and 422 fail-closed", "Usage dashboard, alert thresholds and usage webhook", "Email support"],
  },
  {
    id: "api-pro", name: "Pro API", monthly: 189, words: 600_000, highlight: "recommended",
    tagline: "For content teams shipping every day.",
    bestFor: "SEO teams, content sites and agencies running several pipelines",
    kpis: [{ label: "Articles", value: "≈ 700 / mo" }, { label: "Rate limit", value: "180 req/min" }, { label: "Voices", value: "15" }],
    inherits: "Basic API",
    features: ["Deep mode for heavy AI drafts", "Detect calibrated to a writer", "15 voice profiles", "Priority email support"],
  },
  {
    id: "api-ultra", name: "Ultra API", monthly: 389, words: 1_000_000, highlight: "best-value",
    tagline: "For high-volume and product integrations.",
    bestFor: "Platforms, publishers and tools embedding rewrite and detection",
    kpis: [{ label: "Articles", value: "≈ 1,150 / mo" }, { label: "Rate limit", value: "600 req/min" }, { label: "Voices", value: "Unlimited" }],
    inherits: "Pro API",
    features: ["Highest queue priority", "Unlimited voice profiles", "Priority support"],
  },
];

export const apiEnterprise = {
  name: "Enterprise",
  blurb: "Custom volume and rate limits, invoice billing, and a security questionnaire on request.",
  points: ["Volume pricing above 1M words", "Custom rate limits", "Invoice billing", "Security questionnaire on request"],
};

/**
 * Pay-as-you-go overage: what happens when a plan's monthly words run out.
 * The customer chooses: upgrade, or switch overage on (opt-in, off by default) with a monthly spend cap.
 * With overage off, or once the cap is reached, rewrites stop until the reset (API: 402 insufficient_words).
 * Billed monthly in arrears, per 1,000 words (rounded up per request), on monthly and annual plans alike.
 * Detect counts 1 word per 5 scanned, same as the allowance.
 *
 * Pricing rule: cheap, but never cheaper than upgrading. Each rate is above every plan's own
 * per-word price and above the marginal price of moving up a tier (monthly and annual), so buying
 * the next tier's extra words as overage always costs more than upgrading.
 *   Web app $1.50/1k  vs  Basic→Pro +$10/10k ($1.00/1k), Pro→Ultra +$20/15k ($1.33/1k), plans $1.27–$1.80/1k
 *   API     $0.55/1k  vs  Basic→Pro +$100/400k ($0.25/1k), Pro→Ultra +$200/400k ($0.50/1k), plans $0.32–$0.45/1k
 * Unlimited (web app) has no overage. Enterprise is priced by contract.
 */
export const overage = {
  app: { per1k: 1.5, defaultCap: 20, capOptions: [10, 20, 50, 100] },
  api: { per1k: 0.55, defaultCap: 100, capOptions: [50, 100, 250, 500, 1000] },
} as const;

export const isApiPlan = (p: Plan) => p.id.startsWith("api-");
/** The id checkout, signup links and the engine use: API ids as they are, web app ids prefixed ("app-pro"). */
export const checkoutId = (p: Plan) => (isApiPlan(p) ? p.id : `app-${p.id}`);
/** The web app plan for a checkout id ("app-pro"), or null. */
export const appPlanFor = (id: string | null | undefined) => (id?.startsWith("app-") ? appPlans.find((p) => `app-${p.id}` === id) ?? null : null);
/**
 * Unlimited is unlimited within fair use (contract APP_FAIR_USE, enforced by the engine): past `words` in a month runs
 * keep going at the lowest queue priority; at `pauseAt` they pause until the monthly reset. Disclosed wherever
 * Unlimited is sold.
 */
export const fairUse = { words: APP_FAIR_USE.words, pauseAt: APP_FAIR_USE.words * APP_FAIR_USE.pause_multiple } as const;
export const fairUseNote = `Fair use: past ${fairUse.words.toLocaleString("en-US")} words in a month, rewrites keep going at the lowest queue priority; at ${fairUse.pauseAt.toLocaleString("en-US")} they pause until your words reset. Write to support if you need more.`;
export const overageRate = (p: Plan) => (p.words === null ? null : isApiPlan(p) ? overage.api.per1k : overage.app.per1k);
/** Cost of `extra` words over the allowance (billed per started 1,000). */
export const overageCost = (p: Plan, extra: number) => {
  const r = overageRate(p);
  return r === null || extra <= 0 ? 0 : Math.ceil(extra / 1000) * r;
};
/** The next plan up in the same product, or null at the top. */
export const nextPlan = (p: Plan) => {
  const list = isApiPlan(p) ? apiPlans : appPlans;
  const i = list.findIndex((x) => x.id === p.id);
  return i >= 0 && i < list.length - 1 ? list[i + 1] : null;
};
/** Extra words past which upgrading to the next plan is cheaper than paying overage this month. */
export const upgradeBreakEven = (p: Plan, b: Billing) => {
  const n = nextPlan(p), r = overageRate(p);
  if (!n || r === null) return null;
  return Math.floor(((price(n, b) - price(p, b)) / r) * 1000);
};

// Round from integer cents so Pro's $189.90/year displays $15.83/month, as Stripe does.
const monthlyCents = (p: Plan) => Math.round(p.monthly * 100);
export const price = (p: Plan, b: Billing) => Math.round(monthlyCents(p) * (b === "annual" ? MONTHS_PAID_ANNUAL / 12 : 1)) / 100;
export const yearly = (p: Plan) => monthlyCents(p) * MONTHS_PAID_ANNUAL / 100;
export const saved = (p: Plan) => monthlyCents(p) * (12 - MONTHS_PAID_ANNUAL) / 100;
export const usd = (n: number, cents = true) =>
  n.toLocaleString("en-US", { style: "currency", currency: "USD", minimumFractionDigits: cents ? 2 : 0, maximumFractionDigits: cents ? 2 : 0 });
export const words = (n: number | null) => (n === null ? "Unlimited" : n >= 1_000_000 ? `${n / 1_000_000}M` : `${n / 1000}k`);
