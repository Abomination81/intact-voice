/**
 * Shared pieces of the free-try follow-up emails (welcome-trial, trial-nudge, trial-done, voice, proof, last).
 * Sent by the lifecycle cron (src/app/api/cron/lifecycle) and the sign-in route (src/app/api/lifecycle/start); the engine
 * decides who gets which, when (engine/src/lifecycle.ts). Props are the address, an optional first name, the signed
 * unsubscribe link and numbers about the free try: never any text the customer sent.
 * Prices come from lib/plans.ts, detector results from lib/benchmarks.ts, limits from the contract.
 */
import { APP_TRIAL, type TrialStatus } from "contract";
import { appPlans, MONTHS_PAID_ANNUAL, price, usd, type Plan } from "@/lib/plans";
import type { BaseProps } from "../components/define";
import { demoUser } from "../components/demo";
import type { FooterOptions } from "../components/Layout";
import { routes, url } from "../components/theme";

export type FollowUpProps = BaseProps & {
  /** The signed one-click unsubscribe page for this person. */
  unsubscribeUrl: string;
};

export const followUpFooter = (p: FollowUpProps): FooterOptions => ({ email: p.email, kind: "lifecycle", product: "app", unsubscribeUrl: p.unsubscribeUrl });

export const TRIAL_WORDS = APP_TRIAL.words;
const plan = (id: string): Plan => {
  const p = appPlans.find((x) => x.id === id);
  if (!p) throw new Error(`Unknown web app plan: ${id}`);
  return p;
};
export const basic = plan("basic");
export const pro = plan("pro");
/** "$7.49": the lowest monthly-equivalent price (Basic, billed yearly). */
export const fromPrice = usd(price(basic, "annual"));
/** Months free on yearly billing ("2"). */
export const monthsFree = 12 - MONTHS_PAID_ANNUAL;
/** A plan card's voice count: "1", "3", "10" or "Unlimited". */
export const voiceCount = (p: Plan) => p.kpis.find((k) => k.label === "Voices")?.value ?? "";
/** "1 voice", "3 voices", "unlimited voices". */
export const voicesOf = (p: Plan) => {
  const v = voiceCount(p);
  return v === "1" ? "1 voice" : /^\d+$/.test(v) ? `${v} voices` : "unlimited voices";
};
export const wordsOf = (p: Plan) => (p.words === null ? "Unlimited words (fair use)" : `${p.words.toLocaleString("en-US")} words a month`);

export const editorUrl = url(routes.appEditor);
export const plansUrl = url(routes.appPlans);
export const DATA_LINE = "Your text is deleted after each job.";

/** Demo values for /dev/emails. */
export const demoFollowUp: FollowUpProps = { email: demoUser.email, firstName: demoUser.firstName, unsubscribeUrl: url(`${routes.unsubscribe}?token=demo`) };
export type { TrialStatus };
