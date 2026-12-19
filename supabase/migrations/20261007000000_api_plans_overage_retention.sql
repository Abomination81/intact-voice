-- Launch pricing and data handling (October 2026). Apply before deploying the matching engine.
--   Plans      API plans only (api-basic / api-pro / api-ultra), monthly or annual; 'none' until a subscription starts.
--              No free plan, no free grant, no prepaid top-ups.
--   Overage    opt-in pay as you go with a monthly spend cap; one overage_charges row per job, billed in arrears.
--   Retention  request logs never keep bodies; finished job inputs are cleared; results are kept only until delivered
--              or fetched (60 minutes at most); webhook payload copies go after delivery or 60 minutes; idempotency
--              keeps key -> job id + hash for 24 hours, never text; raw voice samples are never stored.
set lock_timeout = '5s';

-- ---------------------------------------------------------------- plans

alter table public.workspaces drop constraint if exists workspaces_plan_check;
update public.workspaces set plan = case plan when 'starter' then 'api-basic' when 'growth' then 'api-pro' when 'scale' then 'api-ultra' else 'none' end
  where plan not in ('none', 'api-basic', 'api-pro', 'api-ultra');
alter table public.workspaces alter column plan set default 'none';
alter table public.workspaces add constraint workspaces_plan_check check (plan in ('none', 'api-basic', 'api-pro', 'api-ultra'));

alter table public.workspaces
  add column billing_interval text check (billing_interval in ('monthly', 'annual')),
  add column subscription_status text,
  -- Start of the current monthly allowance period (annual plans also reset monthly). Overage is grouped by it.
  add column period_started_at timestamptz not null default now(),
  add column overage_enabled boolean not null default false,
  add column overage_cap_usd int not null default 100 check (overage_cap_usd in (50, 100, 250, 500, 1000));
-- Pay as you go needs a paid plan.
alter table public.workspaces add constraint workspaces_overage_needs_plan check (not overage_enabled or plan <> 'none');

-- No prepaid credits any more: expire any leftover balance, then refuse new prepaid rows.
insert into public.credit_ledger (workspace_id, bucket, kind, credits, note)
  select workspace_id, 'prepaid', 'expire', -prepaid_credits, 'prepaid top-ups discontinued' from public.credit_balances where prepaid_credits <> 0;
alter table public.credit_ledger add constraint credit_ledger_plan_only check (bucket = 'plan') not valid;
drop function if exists public.topup_credits(uuid, bigint, text);

-- A new workspace has no plan and no words. Test keys still work (simulated, never billed).
create or replace function public.ensure_workspace(p_owner uuid, p_name text default 'My workspace')
returns uuid language plpgsql as $$
declare v_id uuid;
begin
  select id into v_id from public.workspaces where owner_id = p_owner;
  if v_id is not null then return v_id; end if;
  insert into public.workspaces(owner_id, name) values (p_owner, p_name)
    on conflict (owner_id) do nothing returning id into v_id;
  if v_id is null then select id into v_id from public.workspaces where owner_id = p_owner; end if;
  return v_id;
end $$;

-- Monthly reset: expire what is left, grant the plan's words, start a new allowance (and overage) period.
create or replace function public.refill_plan(p_workspace uuid, p_credits bigint)
returns void language plpgsql as $$
declare v_left bigint;
begin
  perform pg_advisory_xact_lock(hashtext(p_workspace::text));
  select plan_credits into v_left from public.credit_balances where workspace_id = p_workspace;
  if coalesce(v_left, 0) <> 0 then
    insert into public.credit_ledger(workspace_id, bucket, kind, credits, note) values (p_workspace, 'plan', 'expire', -v_left, 'unused plan words');
  end if;
  if p_credits > 0 then
    insert into public.credit_ledger(workspace_id, bucket, kind, credits, note) values (p_workspace, 'plan', 'grant', p_credits, 'plan refill');
  end if;
  update public.workspaces set period_started_at = now() where id = p_workspace;
end $$;

-- ---------------------------------------------------------------- overage

create table public.overage_charges (
  job_id text primary key,
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  period_start timestamptz not null,
  words bigint not null check (words > 0),
  amount_cents int not null check (amount_cents >= 0),
  state text not null default 'reserved' check (state in ('reserved', 'charged', 'released')),
  created_at timestamptz not null default now(),
  invoiced_at timestamptz,
  stripe_invoice_id text
);
create index overage_charges_period on public.overage_charges(workspace_id, period_start);
create index overage_charges_unbilled on public.overage_charges(workspace_id, period_start) where state = 'charged' and invoiced_at is null;
alter table public.overage_charges enable row level security;
create policy "owner reads overage" on public.overage_charges for select using (workspace_id in (select id from public.workspaces where owner_id = auth.uid()));

-- Reserve allowance words before any work: plan words first, then (only if pay as you go is on) overage, and only
-- while this period's charges plus this request stay within the cap. False = refuse with 402; nothing is held.
drop function if exists public.reserve_credits(uuid, bigint, text);
create or replace function public.reserve_credits(p_workspace uuid, p_credits bigint, p_job text, p_cents_per_1k int default 55)
returns boolean language plpgsql as $$
declare v_plan bigint; w record; take_plan bigint; over bigint; cost bigint; accrued bigint;
begin
  if p_credits < 0 then raise exception 'credits must be nonnegative'; end if;
  perform pg_advisory_xact_lock(hashtext(p_workspace::text));
  if exists (select 1 from public.credit_ledger where workspace_id = p_workspace and job_id = p_job and kind = 'reserve')
    or exists (select 1 from public.overage_charges where job_id = p_job) then return true; end if;
  select plan, overage_enabled, overage_cap_usd, period_started_at into w from public.workspaces where id = p_workspace;
  if not found then return false; end if;
  select plan_credits into v_plan from public.credit_balances where workspace_id = p_workspace;
  take_plan := least(greatest(coalesce(v_plan, 0), 0), p_credits);
  over := p_credits - take_plan;
  if over > 0 then
    if w.plan = 'none' or not w.overage_enabled then return false; end if;
    cost := ceil(over / 1000.0)::bigint * p_cents_per_1k;
    select coalesce(sum(amount_cents), 0) into accrued from public.overage_charges
      where workspace_id = p_workspace and period_start = w.period_started_at and state <> 'released';
    if accrued + cost > w.overage_cap_usd::bigint * 100 then return false; end if;
    insert into public.overage_charges(job_id, workspace_id, period_start, words, amount_cents) values (p_job, p_workspace, w.period_started_at, over, cost);
  end if;
  if take_plan > 0 then
    insert into public.credit_ledger(workspace_id, bucket, kind, credits, job_id) values (p_workspace, 'plan', 'reserve', -take_plan, p_job);
  end if;
  return true;
end $$;

-- Settle once: release the reservation, charge what the job actually used (0 when it failed), plan words first.
-- Overage that was not used is released; overage that was used becomes a charge for this period.
drop function if exists public.settle_credits(uuid, text, bigint);
create or replace function public.settle_credits(p_workspace uuid, p_job text, p_actual bigint, p_cents_per_1k int default 55)
returns void language plpgsql as $$
declare reserved_plan bigint; o record; charge_plan bigint; over bigint;
begin
  if p_actual < 0 then raise exception 'actual credits must be nonnegative'; end if;
  perform pg_advisory_xact_lock(hashtext(p_workspace::text));
  if exists (select 1 from public.credit_ledger where workspace_id = p_workspace and job_id = p_job and kind in ('release', 'settle'))
    or exists (select 1 from public.overage_charges where job_id = p_job and state <> 'reserved') then return; end if;
  select coalesce(-sum(credits), 0) into reserved_plan from public.credit_ledger
    where workspace_id = p_workspace and job_id = p_job and kind = 'reserve' and bucket = 'plan';
  select * into o from public.overage_charges where job_id = p_job and workspace_id = p_workspace for update;
  charge_plan := least(reserved_plan, p_actual);
  over := p_actual - charge_plan;
  if reserved_plan > 0 then
    insert into public.credit_ledger(workspace_id, bucket, kind, credits, job_id, note) values (p_workspace, 'plan', 'release', reserved_plan, p_job, 'release reservation');
    if charge_plan > 0 then insert into public.credit_ledger(workspace_id, bucket, kind, credits, job_id) values (p_workspace, 'plan', 'settle', -charge_plan, p_job); end if;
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

-- ---------------------------------------------------------------- retention

-- Request logs: metadata only. The engine never writes bodies; the constraint makes sure nothing else can.
update public.requests set request_body = null, response_body = null where request_body is not null or response_body is not null;
alter table public.requests add constraint requests_metadata_only check (request_body is null and response_body is null);
-- The "keep log bodies for 30 days" workspace option is gone.
update public.workspaces set retention_days = 0 where retention_days <> 0;
alter table public.workspaces drop constraint if exists workspaces_retention_days_check;
alter table public.workspaces alter column retention_days set default 0;
alter table public.workspaces add constraint workspaces_no_log_bodies check (retention_days = 0);

-- Job results are deleted once delivered (webhook 2xx), fetched (GET /v1/jobs/{id}, SSE or a sync response) or
-- 60 minutes after the job finished.
alter table public.jobs
  add column result_deleted_at timestamptz,
  add column result_deleted_reason text check (result_deleted_reason in ('fetched', 'delivered', 'expired'));
create index jobs_results_held on public.jobs(completed_at) where result_deleted_at is null and status in ('succeeded', 'failed');

-- A job error without customer text (changed_facts quote the source and output).
create or replace function public.text_free_error(e jsonb) returns jsonb language sql immutable as $$
  select case when e is null then null else jsonb_strip_nulls(jsonb_build_object('type', e->'type', 'code', e->'code', 'message', e->'message', 'request_id', e->'request_id', 'doc_url', e->'doc_url')) end
$$;

alter table public.webhook_deliveries add column job_id text;
create index webhook_deliveries_job on public.webhook_deliveries(job_id) where job_id is not null;

-- Idempotency: key -> job id + request hash; response bodies only for text-free replies (202 job/voice views).
alter table public.idempotency_keys add column job_id text;
update public.idempotency_keys set response = null where coalesce(status, 0) <> 202;

-- Raw voice samples are never stored; the job input that carries them is cleared when the profile is built.
delete from public.voice_samples;

-- Everything the cleanup enforces, in one place. The engine calls this every minute; pg_cron (when available) every
-- five minutes as a backstop, so cleanup does not depend on the API process running.
create or replace function public.enforce_retention() returns jsonb language plpgsql as $$
declare n_inputs int; n_results int; n_payloads int; n_samples int; n_idem int; n_logs int;
begin
  update public.requests set request_body = null, response_body = null where request_body is not null or response_body is not null;
  get diagnostics n_logs = row_count;
  update public.jobs set request = '{}'::jsonb where status in ('succeeded', 'failed') and request <> '{}'::jsonb;
  get diagnostics n_inputs = row_count;
  update public.jobs set result = null, error = public.text_free_error(error), result_deleted_at = now(), result_deleted_reason = 'expired'
    where status in ('succeeded', 'failed') and result_deleted_at is null and completed_at < now() - interval '60 minutes';
  get diagnostics n_results = row_count;
  delete from public.voice_samples;
  get diagnostics n_samples = row_count;
  update public.webhook_deliveries set payload = '{}'::jsonb,
      status = case when status = 'pending' then 'failed' else status end,
      last_error = case when status = 'pending' then 'Payload deleted after 60 minutes.' else last_error end
    where payload <> '{}'::jsonb and (status <> 'pending' or created_at < now() - interval '60 minutes');
  get diagnostics n_payloads = row_count;
  update public.idempotency_keys set response = null where response is not null and coalesce(status, 0) <> 202;
  delete from public.idempotency_keys where created_at < now() - interval '24 hours';
  get diagnostics n_idem = row_count;
  return jsonb_build_object('logs', n_logs, 'inputs', n_inputs, 'results', n_results, 'samples', n_samples, 'payloads', n_payloads, 'idempotency', n_idem);
end $$;
revoke all on function public.enforce_retention() from public, anon, authenticated;

do $$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    create extension if not exists pg_cron;
    perform cron.schedule('intactvoice-retention', '*/5 * * * *', 'select public.enforce_retention()');
  end if;
exception when others then
  raise notice 'pg_cron backstop not scheduled (%); the engine still runs retention every minute.', sqlerrm;
end $$;

-- Rollback (only before any overage or plan rows exist): restore the previous engine, then reverse these statements.
