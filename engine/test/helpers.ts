/** Test fixtures shared by the suites (not a test file itself). */
import { randomUUID } from "node:crypto";
import { APP_PLANS, PLANS, type AppPlanId, type BillingPeriod, type PlanId } from "contract";
import * as db from "../src/db.ts";

export async function newUser(prefix: string) {
  const id = randomUUID();
  await db.sql`insert into auth.users (id, instance_id, aud, role, email, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
    values (${id}, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', ${`${prefix}-${id}@example.test`}, '{}', '{}', now(), now())`;
  return id;
}

/** Puts a workspace on a plan with a fresh allowance, as a paid checkout would (no Stripe). */
export async function givePlan(wsId: string, plan: PlanId, billing: BillingPeriod = "monthly", opts: { subscription?: string | null; overage?: boolean; capUsd?: number } = {}) {
  await db.sql`update workspaces set plan = ${plan}, billing_interval = ${billing}, stripe_subscription_id = ${opts.subscription ?? null},
    subscription_status = ${opts.subscription ? "active" : null}, overage_enabled = ${opts.overage ?? false}, overage_cap_usd = ${opts.capUsd ?? 100} where id = ${wsId}`;
  await db.sql`select public.refill_plan(${wsId}::uuid, ${PLANS[plan].words}::bigint)`;
  return (await db.getWorkspace(wsId))!;
}

/** Spends plan words down to `left` (a settled job), so the next request needs overage. */
export async function spendTo(wsId: string, left: number) {
  const { plan_words } = await db.balance(wsId);
  if (plan_words <= left) return;
  const job = "job_spend_" + randomUUID();
  await db.reserveCredits(wsId, plan_words - left, job);
  await db.settleCredits(wsId, job, plan_words - left);
}

/**
 * Deletes a test user (cascading to its workspace). Suites run in parallel and one creates a trigger on credit_ledger,
 * which can deadlock with a cascading delete; retry those.
 */
export async function deleteUser(id: string) {
  for (let attempt = 0; ; attempt++) {
    try { await db.sql`delete from auth.users where id = ${id}`; return; }
    catch (e) { if ((e as { code?: string }).code !== "40P01" || attempt >= 4) throw e; await new Promise((r) => setTimeout(r, 200 * (attempt + 1))); }
  }
}

/** Puts a workspace on a web app plan with a fresh web app allowance, as a paid checkout would (no Stripe). */
export async function giveAppPlan(wsId: string, plan: AppPlanId, billing: BillingPeriod = "monthly", opts: { subscription?: string | null; overage?: boolean; capUsd?: number } = {}) {
  await db.sql`update workspaces set app_plan = ${plan}, app_billing_interval = ${billing}, app_stripe_subscription_id = ${opts.subscription ?? null},
    app_subscription_status = ${opts.subscription ? "active" : null}, app_overage_enabled = ${opts.overage ?? false}, app_overage_cap_usd = ${opts.capUsd ?? 20},
    app_plan_renews_at = now() + interval '1 month' where id = ${wsId}`;
  await db.sql`select public.refill_app_plan(${wsId}::uuid, ${APP_PLANS[plan].words}::bigint)`;
  return (await db.getWorkspace(wsId))!;
}

/** Spends web app words down to `left` (negative = into Unlimited's fair-use overdraft) with a settled job. */
export async function spendAppTo(wsId: string, left: number, overdraft = 0) {
  const { left: now } = await db.appAllowance(wsId);
  if (now <= left) return;
  const job = "job_appspend_" + randomUUID();
  if (!(await db.reserveAppCredits(wsId, now - left, job, overdraft))) throw new Error("spendAppTo: reservation refused");
  await db.settleAppCredits(wsId, job, now - left);
}
