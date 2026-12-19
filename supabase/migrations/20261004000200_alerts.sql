-- Usage alerts (usage.threshold webhooks) and monthly plan refills.
alter table public.workspaces
  add column alert_thresholds int[] not null default array[80, 100],
  add column alerts_sent int[] not null default '{}',
  add column plan_renews_at timestamptz not null default (now() + interval '1 month');

-- Percent of this period's plan credits used, from the ledger (grants in the period minus what is left).
create or replace function public.plan_used_percent(p_workspace uuid, p_plan_total bigint)
returns int language sql stable as $$
  select case when p_plan_total <= 0 then 0 else
    greatest(0, least(1000, round(100.0 * (p_plan_total - coalesce((select plan_credits from public.credit_balances where workspace_id = p_workspace), 0)) / p_plan_total)))::int end
$$;
