-- Web app plans (the GUI editor at /app), alongside the API plans. Additive; apply before deploying the matching engine.
--   Model     A workspace holds an API plan (workspaces.plan, unchanged), a web app plan (workspaces.app_plan), or both.
--             Each has its own Stripe subscription, billing period, monthly allowance period and pay-as-you-go setting.
--   Allowance credit_ledger bucket 'app' (the API keeps bucket 'plan'); reserve_app_credits / settle_app_credits mirror
--             reserve_credits / settle_credits and never touch the API allowance.
--   Overage   overage_charges.product separates the two products (app rate $1.50 per started 1,000 words, caps
--             $10/$20/$50/$100, default $20). Not offered on Unlimited.
--   Unlimited grants the fair-use ceiling each month (contract APP_FAIR_USE); the engine lets the bucket go below zero by
--             a bounded overdraft at no charge (lowest queue priority), then pauses until the reset.
--   Jobs/logs jobs.product and requests.product say which product a job or a request belongs to; jobs.priority is the
--             queue priority decided when the job was created (null = from the API plan, as before).
-- The previous engine ignores every new column and keeps working.
set lock_timeout = '5s';

-- ---------------------------------------------------------------- workspaces

alter table public.workspaces
  add column app_plan text not null default 'none' check (app_plan in ('none', 'app-basic', 'app-pro', 'app-ultra', 'app-unlimited')),
  add column app_billing_interval text check (app_billing_interval in ('monthly', 'annual')),
  add column app_subscription_status text,
  add column app_stripe_subscription_id text,
  add column app_plan_renews_at timestamptz not null default (now() + interval '1 month'),
  add column app_period_started_at timestamptz not null default now(),
  add column app_overage_enabled boolean not null default false,
  add column app_overage_cap_usd int not null default 20 check (app_overage_cap_usd in (10, 20, 50, 100));
-- Web app pay as you go needs a paid plan with a word allowance (Unlimited has none to run past).
alter table public.workspaces add constraint workspaces_app_overage_needs_plan check (not app_overage_enabled or app_plan not in ('none', 'app-unlimited'));
create unique index workspaces_app_subscription on public.workspaces(app_stripe_subscription_id) where app_stripe_subscription_id is not null;

-- ---------------------------------------------------------------- ledger: bucket 'app'

alter table public.credit_ledger drop constraint if exists credit_ledger_bucket_check;
alter table public.credit_ledger add constraint credit_ledger_bucket_check check (bucket in ('plan', 'prepaid', 'app'));
alter table public.credit_ledger drop constraint if exists credit_ledger_plan_only;
alter table public.credit_ledger add constraint credit_ledger_plan_only check (bucket in ('plan', 'app')) not valid;

-- Same columns as before, plus app_credits at the end (may be negative only on Unlimited, within the fair-use overdraft).
create or replace view public.credit_balances with (security_invoker = true) as
  select w.id as workspace_id,
         coalesce(sum(l.credits) filter (where l.bucket = 'plan'), 0)::bigint as plan_credits,
         coalesce(sum(l.credits) filter (where l.bucket = 'prepaid'), 0)::bigint as prepaid_credits,
         coalesce(sum(l.credits) filter (where l.bucket = 'app'), 0)::bigint as app_credits
  from public.workspaces w left join public.credit_ledger l on l.workspace_id = w.id
  group by w.id;

-- ---------------------------------------------------------------- products on overage, jobs and request logs

alter table public.overage_charges add column product text not null default 'api' check (product in ('api', 'app'));
alter table public.jobs
  add column product text not null default 'api' check (product in ('api', 'app')),
  add column priority smallint;
alter table public.requests
  add column product text not null default 'api' check (product in ('api', 'app')),
  -- The rewrite's platform preset (blog, linkedin, …): an option, never text. Shown in the web app's Activity.
  add column platform text check (platform is null or platform in ('blog', 'x', 'thread', 'linkedin', 'email', 'generic'));
create index requests_ws_product on public.requests(workspace_id, product, created_at desc);

-- ---------------------------------------------------------------- allowance functions for the web app

-- Monthly reset of the web app allowance: expire what is left (or clear an Unlimited overdraft), grant the plan's words,
-- start a new web app allowance (and overage) period. The API allowance is untouched.
create or replace function public.refill_app_plan(p_workspace uuid, p_credits bigint)
returns void language plpgsql as $$
declare v_left bigint;
begin
  perform pg_advisory_xact_lock(hashtext(p_workspace::text));
  select app_credits into v_left from public.credit_balances where workspace_id = p_workspace;
  if coalesce(v_left, 0) <> 0 then
    insert into public.credit_ledger(workspace_id, bucket, kind, credits, note) values (p_workspace, 'app', 'expire', -v_left, 'unused web app words');
  end if;
  if p_credits > 0 then
    insert into public.credit_ledger(workspace_id, bucket, kind, credits, note) values (p_workspace, 'app', 'grant', p_credits, 'web app plan refill');
  end if;
  update public.workspaces set app_period_started_at = now() where id = p_workspace;
end $$;

-- Reserve web app words before any work: the allowance first (down to -p_overdraft, Unlimited only, never charged), then
-- pay-as-you-go words if it is on and the charge stays within this period's cap. False = refuse (402); nothing held.
create or replace function public.reserve_app_credits(p_workspace uuid, p_credits bigint, p_job text, p_cents_per_1k int default 150, p_overdraft bigint default 0)
returns boolean language plpgsql as $$
declare v_app bigint; w record; take_app bigint; over bigint; cost bigint; accrued bigint;
begin
  if p_credits < 0 or p_overdraft < 0 then raise exception 'credits must be nonnegative'; end if;
  perform pg_advisory_xact_lock(hashtext(p_workspace::text));
  if exists (select 1 from public.credit_ledger where workspace_id = p_workspace and job_id = p_job and kind = 'reserve')
    or exists (select 1 from public.overage_charges where job_id = p_job) then return true; end if;
  select app_plan, app_overage_enabled, app_overage_cap_usd, app_period_started_at into w from public.workspaces where id = p_workspace;
  if not found or w.app_plan = 'none' then return false; end if;
  select app_credits into v_app from public.credit_balances where workspace_id = p_workspace;
  take_app := least(greatest(coalesce(v_app, 0) + p_overdraft, 0), p_credits);
  over := p_credits - take_app;
  if over > 0 then
    if w.app_plan = 'app-unlimited' or not w.app_overage_enabled then return false; end if;
    cost := ceil(over / 1000.0)::bigint * p_cents_per_1k;
    select coalesce(sum(amount_cents), 0) into accrued from public.overage_charges
      where workspace_id = p_workspace and product = 'app' and period_start = w.app_period_started_at and state <> 'released';
    if accrued + cost > w.app_overage_cap_usd::bigint * 100 then return false; end if;
    insert into public.overage_charges(job_id, workspace_id, period_start, words, amount_cents, product) values (p_job, p_workspace, w.app_period_started_at, over, cost, 'app');
  end if;
  if take_app > 0 then
    insert into public.credit_ledger(workspace_id, bucket, kind, credits, job_id) values (p_workspace, 'app', 'reserve', -take_app, p_job);
  end if;
  return true;
end $$;

-- Settle once: release the reservation and charge what the job actually used (0 when it failed), allowance first;
-- pay-as-you-go words that were not used are released.
create or replace function public.settle_app_credits(p_workspace uuid, p_job text, p_actual bigint, p_cents_per_1k int default 150)
returns void language plpgsql as $$
declare reserved bigint; o record; charge bigint; over bigint;
begin
  if p_actual < 0 then raise exception 'actual credits must be nonnegative'; end if;
  perform pg_advisory_xact_lock(hashtext(p_workspace::text));
  if exists (select 1 from public.credit_ledger where workspace_id = p_workspace and job_id = p_job and kind in ('release', 'settle'))
    or exists (select 1 from public.overage_charges where job_id = p_job and state <> 'reserved') then return; end if;
  select coalesce(-sum(credits), 0) into reserved from public.credit_ledger
    where workspace_id = p_workspace and job_id = p_job and kind = 'reserve' and bucket = 'app';
  select * into o from public.overage_charges where job_id = p_job and workspace_id = p_workspace for update;
  charge := least(reserved, p_actual);
  over := p_actual - charge;
  if reserved > 0 then
    insert into public.credit_ledger(workspace_id, bucket, kind, credits, job_id, note) values (p_workspace, 'app', 'release', reserved, p_job, 'release reservation');
    if charge > 0 then insert into public.credit_ledger(workspace_id, bucket, kind, credits, job_id) values (p_workspace, 'app', 'settle', -charge, p_job); end if;
  end if;
  if o.job_id is not null then
    if over > o.words then raise exception 'actual credits exceed reservation'; end if;
    if over = 0 then
      update public.overage_charges set state = 'released' where job_id = p_job;
    else
      update public.overage_charges set state = 'charged', words = over, amount_cents = ceil(over / 1000.0)::int * p_cents_per_1k where job_id = p_job;
    end if;
  elsif over > 0 then
    raise exception 'actual credits exceed reservation';
  end if;
end $$;

revoke all on function public.refill_app_plan(uuid, bigint) from public, anon, authenticated;
revoke all on function public.reserve_app_credits(uuid, bigint, text, int, bigint) from public, anon, authenticated;
revoke all on function public.settle_app_credits(uuid, text, bigint, int) from public, anon, authenticated;

-- Rollback (only before any web app plan, app ledger row or app overage exists): deploy the previous engine, then
-- drop the three functions, the added columns and index, and restore the previous credit_balances view and constraints.
