-- Core schema for the Rewrite / Detect / Voices API.
-- The engine connects as a privileged role (bypasses RLS). Dashboard reads through the engine.
-- RLS is enabled everywhere with owner-only policies so a leaked anon key exposes nothing.

create table public.workspaces (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  name text not null default 'My workspace',
  plan text not null default 'free' check (plan in ('free', 'starter', 'growth', 'scale')),
  retention_days int not null default 30 check (retention_days in (0, 30)),
  webhook_secret text not null default ('whsec_' || encode(gen_random_bytes(24), 'base64')),
  hard_limit boolean not null default true,
  created_at timestamptz not null default now()
);
create unique index workspaces_owner on public.workspaces(owner_id);

create table public.api_keys (
  id text primary key,
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  name text not null,
  env text not null check (env in ('test', 'live')),
  prefix text not null,
  hash text not null unique,
  scopes text[] not null default array['rewrite', 'detect', 'voices', 'usage'],
  rpm int not null default 60,
  monthly_word_cap int,
  created_at timestamptz not null default now(),
  last_used_at timestamptz,
  revoked_at timestamptz
);
create index api_keys_workspace on public.api_keys(workspace_id);

-- Credits: signed rows. bucket 'plan' refreshes monthly; 'prepaid' never expires.
create table public.credit_ledger (
  id bigserial primary key,
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  bucket text not null check (bucket in ('plan', 'prepaid')),
  kind text not null check (kind in ('grant', 'reserve', 'settle', 'release', 'topup', 'expire')),
  credits bigint not null,
  job_id text,
  note text,
  created_at timestamptz not null default now()
);
create index credit_ledger_ws on public.credit_ledger(workspace_id, created_at);

create view public.credit_balances as
  select w.id as workspace_id,
         coalesce(sum(l.credits) filter (where l.bucket = 'plan'), 0)::bigint as plan_credits,
         coalesce(sum(l.credits) filter (where l.bucket = 'prepaid'), 0)::bigint as prepaid_credits
  from public.workspaces w left join public.credit_ledger l on l.workspace_id = w.id
  group by w.id;

-- Reserve credits before work starts: plan first, then prepaid. Fails (returns false) when short and hard_limit is on.
create or replace function public.reserve_credits(p_workspace uuid, p_credits bigint, p_job text)
returns boolean language plpgsql as $$
declare v_plan bigint; v_pre bigint; v_hard boolean; take_plan bigint; take_pre bigint;
begin
  perform pg_advisory_xact_lock(hashtext(p_workspace::text));
  select plan_credits, prepaid_credits into v_plan, v_pre from public.credit_balances where workspace_id = p_workspace;
  select hard_limit into v_hard from public.workspaces where id = p_workspace;
  if v_hard and coalesce(v_plan, 0) + coalesce(v_pre, 0) < p_credits then return false; end if;
  take_plan := least(greatest(coalesce(v_plan, 0), 0), p_credits);
  take_pre := p_credits - take_plan;
  if take_plan > 0 then insert into public.credit_ledger(workspace_id, bucket, kind, credits, job_id) values (p_workspace, 'plan', 'reserve', -take_plan, p_job); end if;
  if take_pre > 0 then insert into public.credit_ledger(workspace_id, bucket, kind, credits, job_id) values (p_workspace, 'prepaid', 'reserve', -take_pre, p_job); end if;
  return true;
end $$;

-- Settle a job: refund the reservation and charge the actual amount (0 for failed fidelity), same buckets.
create or replace function public.settle_credits(p_workspace uuid, p_job text, p_actual bigint)
returns void language plpgsql as $$
declare r record; remaining bigint := p_actual; charge bigint;
begin
  perform pg_advisory_xact_lock(hashtext(p_workspace::text));
  for r in select bucket, -sum(credits) as reserved from public.credit_ledger
           where workspace_id = p_workspace and job_id = p_job and kind = 'reserve' group by bucket order by bucket = 'prepaid' loop
    charge := least(r.reserved, remaining);
    insert into public.credit_ledger(workspace_id, bucket, kind, credits, job_id, note)
      values (p_workspace, r.bucket, 'release', r.reserved, p_job, 'release reservation');
    if charge > 0 then
      insert into public.credit_ledger(workspace_id, bucket, kind, credits, job_id) values (p_workspace, r.bucket, 'settle', -charge, p_job);
    end if;
    remaining := remaining - charge;
  end loop;
  if remaining > 0 then
    insert into public.credit_ledger(workspace_id, bucket, kind, credits, job_id, note) values (p_workspace, 'plan', 'settle', -remaining, p_job, 'over reservation');
  end if;
end $$;

create table public.voices (
  id text primary key,
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  name text not null,
  status text not null default 'processing' check (status in ('processing', 'ready', 'failed')),
  samples int not null,
  words int not null,
  platforms text[] not null default '{}',
  traits jsonb,
  baseline jsonb,
  style_card jsonb,
  error text,
  created_at timestamptz not null default now(),
  deleted_at timestamptz
);
create index voices_ws on public.voices(workspace_id) where deleted_at is null;

create table public.voice_samples (
  id bigserial primary key,
  voice_id text not null references public.voices(id) on delete cascade,
  idx int not null,
  body text not null,
  words int not null
);

create table public.jobs (
  id text primary key,
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  key_id text references public.api_keys(id) on delete set null,
  env text not null default 'live' check (env in ('test', 'live')),
  type text not null check (type in ('rewrite', 'detection', 'voice')),
  status text not null default 'queued' check (status in ('queued', 'running', 'succeeded', 'failed')),
  request jsonb not null,
  result jsonb,
  error jsonb,
  progress jsonb,
  webhook_url text,
  estimated_seconds int,
  credits_reserved bigint not null default 0,
  created_at timestamptz not null default now(),
  started_at timestamptz,
  completed_at timestamptz
);
create index jobs_queue on public.jobs(created_at) where status = 'queued';
create index jobs_ws on public.jobs(workspace_id, created_at desc);

create table public.job_events (
  id bigserial primary key,
  job_id text not null references public.jobs(id) on delete cascade,
  type text not null,
  stage text,
  data jsonb,
  created_at timestamptz not null default now()
);
create index job_events_job on public.job_events(job_id, id);

create table public.requests (
  id text primary key,
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  key_id text references public.api_keys(id) on delete set null,
  env text not null default 'live',
  method text not null,
  path text not null,
  endpoint text not null,
  status int not null,
  words_billed int not null default 0,
  duration_ms int not null default 0,
  job_id text,
  error_code text,
  request_body jsonb,
  response_body jsonb,
  created_at timestamptz not null default now()
);
create index requests_ws on public.requests(workspace_id, created_at desc);
create index requests_key_recent on public.requests(key_id, created_at);

create table public.webhook_endpoints (
  id text primary key,
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  url text not null,
  events text[] not null default array['job.succeeded', 'job.failed'],
  enabled boolean not null default true,
  created_at timestamptz not null default now()
);

create table public.webhook_deliveries (
  id text primary key,
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  endpoint_id text references public.webhook_endpoints(id) on delete cascade,
  url text not null,
  event_type text not null,
  payload jsonb not null,
  attempts int not null default 0,
  status text not null default 'pending' check (status in ('pending', 'delivered', 'failed')),
  last_status int,
  last_error text,
  next_attempt_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  delivered_at timestamptz
);
create index webhook_due on public.webhook_deliveries(next_attempt_at) where status = 'pending';

-- Row level security: owners can read their own workspace's rows. All writes go through the engine.
alter table public.workspaces enable row level security;
alter table public.api_keys enable row level security;
alter table public.credit_ledger enable row level security;
alter table public.voices enable row level security;
alter table public.voice_samples enable row level security;
alter table public.jobs enable row level security;
alter table public.job_events enable row level security;
alter table public.requests enable row level security;
alter table public.webhook_endpoints enable row level security;
alter table public.webhook_deliveries enable row level security;

create policy "owner reads workspace" on public.workspaces for select using (owner_id = auth.uid());
create policy "owner reads keys" on public.api_keys for select using (workspace_id in (select id from public.workspaces where owner_id = auth.uid()));
create policy "owner reads ledger" on public.credit_ledger for select using (workspace_id in (select id from public.workspaces where owner_id = auth.uid()));
create policy "owner reads voices" on public.voices for select using (workspace_id in (select id from public.workspaces where owner_id = auth.uid()));
create policy "owner reads jobs" on public.jobs for select using (workspace_id in (select id from public.workspaces where owner_id = auth.uid()));
create policy "owner reads requests" on public.requests for select using (workspace_id in (select id from public.workspaces where owner_id = auth.uid()));
create policy "owner reads webhooks" on public.webhook_endpoints for select using (workspace_id in (select id from public.workspaces where owner_id = auth.uid()));
-- voice_samples, job_events and webhook_deliveries: no client policies (engine only).

alter view public.credit_balances set (security_invoker = true);
