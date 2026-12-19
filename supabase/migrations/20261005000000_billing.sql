-- Stripe billing: customer and subscription per workspace; processed webhook events (each applied once).
alter table public.workspaces
  add column stripe_customer_id text unique,
  add column stripe_subscription_id text;

create table public.stripe_events (
  id text primary key,
  type text not null,
  workspace_id uuid references public.workspaces(id) on delete set null,
  received_at timestamptz not null default now()
);
alter table public.stripe_events enable row level security;

-- Prepaid top-up: credits never expire (bucket 'prepaid').
create or replace function public.topup_credits(p_workspace uuid, p_credits bigint, p_note text)
returns void language sql as $$
  insert into public.credit_ledger(workspace_id, bucket, kind, credits, note) values (p_workspace, 'prepaid', 'topup', p_credits, p_note);
$$;
