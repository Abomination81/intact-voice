-- Launch uses prepaid credits only. Every workspace must stop at its balance.
set lock_timeout = '5s';
update public.workspaces set hard_limit = true where not hard_limit;
alter table public.workspaces add constraint workspaces_prepaid_only check (hard_limit);

create or replace function public.reserve_credits(p_workspace uuid, p_credits bigint, p_job text)
returns boolean language plpgsql as $$
declare v_plan bigint; v_pre bigint; take_plan bigint; take_pre bigint;
begin
  if p_credits < 0 then raise exception 'credits must be nonnegative'; end if;
  perform pg_advisory_xact_lock(hashtext(p_workspace::text));
  if exists (select 1 from public.credit_ledger where workspace_id = p_workspace and job_id = p_job and kind = 'reserve') then return true; end if;
  select plan_credits, prepaid_credits into v_plan, v_pre from public.credit_balances where workspace_id = p_workspace;
  if not found or coalesce(v_plan, 0) + coalesce(v_pre, 0) < p_credits then return false; end if;
  take_plan := least(greatest(coalesce(v_plan, 0), 0), p_credits);
  take_pre := p_credits - take_plan;
  if take_plan > 0 then insert into public.credit_ledger(workspace_id, bucket, kind, credits, job_id) values (p_workspace, 'plan', 'reserve', -take_plan, p_job); end if;
  if take_pre > 0 then insert into public.credit_ledger(workspace_id, bucket, kind, credits, job_id) values (p_workspace, 'prepaid', 'reserve', -take_pre, p_job); end if;
  return true;
end $$;

-- A restarted job may settle again. A workspace lock and the existing ledger
-- receipt ensure that its reservation is released and charged exactly once.
create or replace function public.settle_credits(p_workspace uuid, p_job text, p_actual bigint)
returns void language plpgsql as $$
declare r record; remaining bigint := p_actual; charge bigint;
begin
  if p_actual < 0 then raise exception 'actual credits must be nonnegative'; end if;
  perform pg_advisory_xact_lock(hashtext(p_workspace::text));
  if exists (select 1 from public.credit_ledger where workspace_id = p_workspace and job_id = p_job and kind in ('release', 'settle')) then return; end if;
  for r in select bucket, -sum(credits) as reserved from public.credit_ledger
           where workspace_id = p_workspace and job_id = p_job and kind = 'reserve' group by bucket order by bucket = 'prepaid' loop
    charge := least(r.reserved, remaining);
    insert into public.credit_ledger(workspace_id, bucket, kind, credits, job_id, note)
      values (p_workspace, r.bucket, 'release', r.reserved, p_job, 'release reservation');
    if charge > 0 then insert into public.credit_ledger(workspace_id, bucket, kind, credits, job_id) values (p_workspace, r.bucket, 'settle', -charge, p_job); end if;
    remaining := remaining - charge;
  end loop;
  if remaining > 0 then raise exception 'actual credits exceed reservation'; end if;
end $$;
