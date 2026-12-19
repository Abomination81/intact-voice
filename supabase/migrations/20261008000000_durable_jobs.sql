-- Durable jobs for elastic GPU workers and several engine processes: job leases with fencing tokens, saved pipeline
-- steps (so a retry does not pay again for Luna or GPU calls that already finished) and once-only settlement.
-- Additive. Apply before deploying the lease-aware engine; the previous engine ignores the new columns.
set lock_timeout = '5s';

-- ---------------------------------------------------------------- leases
-- lease_token increases on every claim. Every write a job runner makes (progress, events, steps, voice, settlement,
-- result) checks it, so a process that lost its lease (stalled, partitioned, or presumed dead) cannot write any more.
alter table public.jobs
  add column lease_owner text,
  add column lease_token bigint not null default 0,
  add column lease_expires_at timestamptz,
  add column settled_at timestamptz,
  -- Waits for GPU capacity (cold starts, outages, in-doubt provider requests). Separate from retry_count, which counts
  -- attempts that failed (crashes, lease expiries, internal failures) and is bounded by JOB_MAX_ATTEMPTS; waiting
  -- for capacity is bounded only by the job deadline.
  add column defer_count integer not null default 0 check (defer_count >= 0);

-- Jobs left running by the pre-lease engine become reclaimable at once.
update public.jobs set lease_expires_at = now() where status = 'running' and lease_expires_at is null;

create index jobs_lease_expiry on public.jobs(lease_expires_at) where status = 'running';
create index jobs_open_age on public.jobs(created_at) where status in ('queued', 'running');

-- ---------------------------------------------------------------- saved steps
-- One row per paid or slow external call made inside a job. Holds customer text (inputs are hashed, outputs are
-- stored), so rows are deleted with the job's input when the job finishes; enforce_retention() sweeps leftovers.
-- ref/output use json (not jsonb) so a replayed output is byte-identical to the original, key order included.
create table public.job_steps (
  job_id text not null references public.jobs(id) on delete cascade,
  step_key text not null,
  kind text not null,
  status text not null default 'started' check (status in ('started', 'ref_saved', 'done', 'failed')),
  ref json,
  output json,
  error jsonb,
  usage jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (job_id, step_key)
);
create index job_steps_created on public.job_steps(created_at);
-- Engine only (connects as the owner). No policies: anon and signed-in users can never read saved steps.
alter table public.job_steps enable row level security;
revoke all on table public.job_steps from anon, authenticated;

-- ---------------------------------------------------------------- once-only settlement
-- settle_credits() is already idempotent per job through the ledger. settled_at records it on the job row as well,
-- written in the same transaction as the result, and the engine settles only while it is null.
update public.jobs set settled_at = completed_at where status in ('succeeded', 'failed') and settled_at is null;

-- ---------------------------------------------------------------- retention
-- Same as 20261007000000 plus saved steps: none survive their job's end, and none outlive the 120-minute default job
-- deadline by more than a day even if the engine stopped (belt and braces; the engine deletes them on finish).
create or replace function public.enforce_retention() returns jsonb language plpgsql as $$
declare n_inputs int; n_results int; n_payloads int; n_samples int; n_idem int; n_logs int; n_steps int; n_old_steps int;
begin
  update public.requests set request_body = null, response_body = null where request_body is not null or response_body is not null;
  get diagnostics n_logs = row_count;
  update public.jobs set request = '{}'::jsonb where status in ('succeeded', 'failed') and request <> '{}'::jsonb;
  get diagnostics n_inputs = row_count;
  delete from public.job_steps s using public.jobs j where j.id = s.job_id and j.status in ('succeeded', 'failed');
  get diagnostics n_steps = row_count;
  delete from public.job_steps where created_at < now() - interval '26 hours';
  get diagnostics n_old_steps = row_count;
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
  return jsonb_build_object('logs', n_logs, 'inputs', n_inputs, 'results', n_results, 'samples', n_samples, 'payloads', n_payloads,
    'idempotency', n_idem, 'steps', n_steps + n_old_steps);
end $$;
revoke all on function public.enforce_retention() from public, anon, authenticated;

-- Rollback (after restoring the previous engine): restore enforce_retention() from 20261007000000, then
-- drop table public.job_steps; drop index public.jobs_lease_expiry, public.jobs_open_age;
-- alter table public.jobs drop column lease_owner, drop column lease_token, drop column lease_expires_at, drop column settled_at,
--   drop column defer_count;
