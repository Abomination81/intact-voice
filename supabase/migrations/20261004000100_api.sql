-- Idempotency, test/live separation for voices, per-job billing kind, and workspace bootstrap.

alter table public.voices add column env text not null default 'live' check (env in ('test', 'live'));
alter table public.jobs add column billing_kind text check (billing_kind in ('rewrite', 'detect'));

create table public.idempotency_keys (
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  key text not null,
  env text not null,
  request_hash text not null,
  status int,
  response jsonb,
  created_at timestamptz not null default now(),
  primary key (workspace_id, env, key)
);
alter table public.idempotency_keys enable row level security;

-- One workspace per user with the free plan grant. Called by the engine on first dashboard visit (idempotent).
create or replace function public.ensure_workspace(p_owner uuid, p_name text default 'My workspace')
returns uuid language plpgsql as $$
declare v_id uuid;
begin
  select id into v_id from public.workspaces where owner_id = p_owner;
  if v_id is not null then return v_id; end if;
  insert into public.workspaces(owner_id, name) values (p_owner, p_name)
    on conflict (owner_id) do nothing returning id into v_id;
  if v_id is null then select id into v_id from public.workspaces where owner_id = p_owner; return v_id; end if;
  insert into public.credit_ledger(workspace_id, bucket, kind, credits, note) values (v_id, 'plan', 'grant', 10000, 'free plan');
  return v_id;
end $$;

-- Monthly refill: expire what is left of the plan bucket and grant the plan amount again.
create or replace function public.refill_plan(p_workspace uuid, p_credits bigint)
returns void language plpgsql as $$
declare v_left bigint;
begin
  perform pg_advisory_xact_lock(hashtext(p_workspace::text));
  select plan_credits into v_left from public.credit_balances where workspace_id = p_workspace;
  if coalesce(v_left, 0) > 0 then
    insert into public.credit_ledger(workspace_id, bucket, kind, credits, note) values (p_workspace, 'plan', 'expire', -v_left, 'unused plan credits');
  end if;
  insert into public.credit_ledger(workspace_id, bucket, kind, credits, note) values (p_workspace, 'plan', 'grant', p_credits, 'plan refill');
end $$;
