/**
 * Dashboard helpers: formatters, colours, date utilities and the static product updates card.
 * Every number on the dashboard comes from the engine API (see `@/lib/client`); nothing here is demo data.
 */
import { CREDIT, PLANS, type WorkspacePlan } from "contract";
import { apiPlans, price, type Billing } from "@/lib/plans";
import type { UsageDay } from "@/lib/client";

export const RATES = CREDIT;
export const SERIES = { rewrite: "var(--accent)", detect: "var(--violet)", voices: "var(--mixed)", other: "#c7c9d1" } as const;

export const PLAN_LABEL: Record<WorkspacePlan, string> = { none: "No plan", "api-basic": "Basic API", "api-pro": "Pro API", "api-ultra": "Ultra API" };
/** Plan facts for the dashboard: engine limits (contract) plus the website's prices (lib/plans). */
export const planInfo = (plan: WorkspacePlan, billing: Billing | null = "monthly") => {
  const site = apiPlans.find((p) => p.id === plan);
  return { ...PLANS[plan], name: PLAN_LABEL[plan], site, monthly: site?.monthly ?? 0, price: site ? price(site, billing ?? "monthly") : 0 };
};

export const announcements = [
  { tag: "New", title: "Detect can now calibrate to a voice baseline", body: "On Pro API and Ultra API, pass calibrate_to with a voice_id to add a calibrated score relative to that writer's own samples.", date: "Oct 2", href: "/docs/changelog" },
  { tag: "API", title: "return_diff on /rewrite", body: "Get a word-level diff of every change with return_diff or include: [\"diff\"], ready for your editor UI.", date: "Sep 24", href: "/docs/api/rewrite" },
  { tag: "Policy", title: "EU AI Act Article 50 now applies", body: "Transparency duties apply from 2 Aug 2026. Our guide covers labelling.", date: "Aug 2", href: "/docs" },
];

/* ---------- dates (UTC, YYYY-MM-DD like the API) ---------- */

export const isoDay = (d: Date) => d.toISOString().slice(0, 10);
export const today = () => isoDay(new Date());
export const addDays = (day: string, n: number) => isoDay(new Date(Date.parse(day + "T00:00:00Z") + n * 86_400_000));
export const dayLabel = (day: string) => new Date(day + "T00:00:00Z").toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
export const daysBetween = (a: string, b: string) => Math.round((Date.parse(b + "T00:00:00Z") - Date.parse(a + "T00:00:00Z")) / 86_400_000);

/** "2 min ago" style, from unix seconds. */
export function ago(unix: number | null | undefined, now = Date.now()) {
  if (!unix) return "Never";
  const s = Math.max(0, Math.round(now / 1000 - unix));
  if (s < 45) return "Just now";
  if (s < 3600) return `${Math.round(s / 60)} min ago`;
  if (s < 86_400) return `${Math.round(s / 3600)} hr ago`;
  if (s < 2 * 86_400) return "Yesterday";
  if (s < 30 * 86_400) return `${Math.round(s / 86_400)} days ago`;
  return dateLabel(unix);
}
export const dateLabel = (unix: number) => new Date(unix * 1000).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
export const timeLabel = (unix: number) => new Date(unix * 1000).toLocaleTimeString("en-US", { hour12: false });
export const dateTimeLabel = (unix: number) => new Date(unix * 1000).toLocaleString("en-US", { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false });

/* ---------- usage maths ---------- */

export const sumBy = <T,>(rows: T[], f: (r: T) => number) => rows.reduce((s, r) => s + f(r), 0);
export const dayWords = (d: UsageDay) => d.rewrite_words + d.detect_words;
export const dayErrors = (d: UsageDay) => d.errors_422 + d.errors_429 + d.errors_4xx + d.errors_5xx;
export function median(xs: number[]) {
  if (!xs.length) return 0;
  const s = [...xs].sort((a, b) => a - b);
  return s[Math.floor(s.length / 2)];
}
export const change = (a: number, b: number) => (b ? (a - b) / b : 0);

/** Endpoint names in request logs and usage buckets, shown as paths. */
export const ENDPOINT_PATHS: Record<string, { method: string; path: string; color: string }> = {
  rewrite: { method: "POST", path: "/v1/rewrite", color: SERIES.rewrite },
  detect: { method: "POST", path: "/v1/detect", color: SERIES.detect },
  voices: { method: "POST", path: "/v1/voices", color: SERIES.voices },
  jobs: { method: "GET", path: "/v1/jobs/{id}", color: SERIES.other },
  usage: { method: "GET", path: "/v1/usage", color: SERIES.other },
};

/** Compact formatters (tabular). */
export const fmt = {
  int: (v: number) => Math.round(v).toLocaleString("en-US"),
  compact: (v: number) => Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: v >= 1e6 ? 2 : 1 }).format(v),
  pct: (v: number, d = 1) => `${(v * 100).toFixed(d)}%`,
  ms: (v: number) => (v >= 1000 ? `${(v / 1000).toFixed(2)}s` : `${Math.round(v)}ms`),
  usd: (v: number) => v.toLocaleString("en-US", { style: "currency", currency: "USD" }),
};
