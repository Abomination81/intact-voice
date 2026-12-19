import { APP_TRIAL } from "contract";
import { apiPlans, appPlans, price, usd } from "@/lib/plans";
import { visibleBenchmarks } from "@/lib/benchmarks";

/** Prices and shared copy for the home page. Prices always come from lib/plans.ts (annual, per month). */
export const money = (n: number) => usd(n, Math.round(n * 100) % 100 !== 0);

/** Cheapest web app plan, billed yearly, per month ("$7.49"). */
export const appFrom = money(Math.min(...appPlans.map((p) => price(p, "annual"))));
/** Cheapest API plan, billed yearly, per month ("$74.17"). */
export const apiFrom = money(Math.min(...apiPlans.map((p) => price(p, "annual"))));

/** The one free rewrite every new web app account gets (owner, Oct 2026). */
export const FREE_TRY_WORDS = APP_TRIAL.words;

/** Microcopy under every "Try it free" button. */
export const ctaNote = `${FREE_TRY_WORDS} words free with Google or Microsoft sign-in. No card needed. Then from ${appFrom} a month.`;

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
/** "Oct 2026" → "October 2026" (left as is if it doesn't parse). */
const longMonth = (t: string) => {
  const [m, y] = t.split(" ");
  const full = MONTHS.find((x) => x.slice(0, 3).toLowerCase() === m?.slice(0, 3).toLowerCase());
  return full && y ? `${full} ${y}` : t;
};

/** Averages of the third-party detector results in lib/benchmarks.ts, for the proof band and the FAQ. */
export function benchmarkSummary() {
  const rows = visibleBenchmarks();
  if (rows.length === 0) return null;
  const avgBefore = Math.round(rows.reduce((s, r) => s + r.before, 0) / rows.length);
  const avgAfter = +(rows.reduce((s, r) => s + r.after, 0) / rows.length).toFixed(1);
  return { rows, avgBefore, avgAfter, tested: longMonth(rows[0].tested), placeholder: rows.some((r) => r.placeholder) };
}
