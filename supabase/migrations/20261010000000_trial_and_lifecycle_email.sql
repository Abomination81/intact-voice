-- The web app free try and the follow-up email sequence (October 2026). Additive. Apply BEFORE deploying the matching
-- engine (billing.ts calls public.on_plan_purchased() when a plan starts; the previous engine ignores everything here).
--   Free try   One rewrite of up to 300 input words (contract APP_TRIAL) per account, lifetime, for accounts that signed in
--              with Google or Microsoft (auth.identities provider google / azure). Granted once per normalized email
--              address ever: trial_grants keeps an HMAC of the address (the key stays on the engine) and survives account
--              deletion (user_id is set null). The words sit in the web app bucket ('app') while the workspace has no
--              web app plan, so the existing settle_app_credits() settles a free-try job exactly like a paid one: a
--              fidelity-failed rewrite charges nothing and leaves the try unused. A charged free rewrite ends the try
--              (finish_trial); buying any plan ends it too (on_plan_purchased; refill_app_plan already expires the bucket).
--   Emails     email_lifecycle: one row per new account (created on first sign-in), the steps sent, the next send time,
--              marketing consent (with its source, time and signup country) and unsubscribe/stop state. The website's
--              cron route claims due rows through the engine with a lease (FOR UPDATE SKIP LOCKED), so nothing double-sends.
--              Rows go with the account (on delete cascade). Never holds any text a customer sent.
set lock_timeout = '5s';

-- ---------------------------------------------------------------- free try state

alter table public.workspaces
  add column trial_granted_at timestamptz,
  -- When the one free rewrite was charged (drives the "trial done" email).
  add column trial_used_at timestamptz,
  -- When the try stopped being usable: used, or a plan was bought first.
  add column trial_ended_at timestamptz;

-- A job paid for by the free try (web app rewrites only).
alter table public.jobs add column trial boolean not null default false;

-- One free try per email address, ever. email_hash = hex HMAC-SHA256 of the normalized address (lower case; for Gmail,
-- dots and +tags removed; elsewhere +tags removed), keyed by a server secret, so the table alone can't be reversed with a
-- list of addresses. Nothing else about the person is kept once the account is deleted.
create table public.trial_grants (
  email_hash text primary key check (email_hash ~ '^[0-9a-f]{64}$'),
  user_id uuid references auth.users(id) on delete set null,
  granted_at timestamptz not null default now()
);
alter table public.trial_grants enable row level security;
revoke all on table public.trial_grants from anon, authenticated;

-- Grants the free try once: no plan (now or ever), a Google or Microsoft identity with a confirmed email, and an email
-- address that never had one. Returns granted | has_plan | had_plan | needs_oauth | email_used | no_workspace.
create or replace function public.grant_trial(p_workspace uuid, p_email_hash text, p_words int)
returns text language plpgsql as $$
declare w record; n int;
begin
  if p_words <= 0 then raise exception 'trial words must be positive'; end if;
  perform pg_advisory_xact_lock(hashtext(p_workspace::text));
  select owner_id, plan, app_plan, trial_granted_at, stripe_subscription_id, app_stripe_subscription_id into w from public.workspaces where id = p_workspace;
  if not found then return 'no_workspace'; end if;
  if w.trial_granted_at is not null then return 'granted'; end if;
  if w.plan <> 'none' or w.app_plan <> 'none' or w.stripe_subscription_id is not null or w.app_stripe_subscription_id is not null then return 'has_plan'; end if;
  if exists (select 1 from public.stripe_events where workspace_id = p_workspace and type = 'checkout.session.completed') then return 'had_plan'; end if;
  if not exists (
    select 1 from auth.identities i join auth.users u on u.id = i.user_id
    where i.user_id = w.owner_id and i.provider in ('google', 'azure') and u.email_confirmed_at is not null
  ) then return 'needs_oauth'; end if;
  insert into public.trial_grants (email_hash, user_id) values (p_email_hash, w.owner_id) on conflict (email_hash) do nothing;
  get diagnostics n = row_count;
  if n = 0 then return 'email_used'; end if;
  update public.workspaces set trial_granted_at = now() where id = p_workspace;
  insert into public.credit_ledger (workspace_id, bucket, kind, credits, note) values (p_workspace, 'app', 'grant', p_words, 'free try');
  return 'granted';
end $$;

-- Holds free-try words for one rewrite. ok | no_trial | busy (a free rewrite is already running) | too_long.
-- The words come from the 'app' bucket, which holds only free-try words while the workspace has no web app plan.
create or replace function public.reserve_trial_credits(p_workspace uuid, p_credits bigint, p_job text)
returns text language plpgsql as $$
declare w record; v_left bigint;
begin
  if p_credits <= 0 then raise exception 'credits must be positive'; end if;
  perform pg_advisory_xact_lock(hashtext(p_workspace::text));
  if exists (select 1 from public.credit_ledger where workspace_id = p_workspace and job_id = p_job and kind = 'reserve') then return 'ok'; end if;
  select plan, app_plan, trial_granted_at, trial_ended_at into w from public.workspaces where id = p_workspace;
  if not found or w.trial_granted_at is null or w.trial_ended_at is not null or w.plan <> 'none' or w.app_plan <> 'none' then return 'no_trial'; end if;
  -- One free rewrite at a time: an open reservation (not yet released or settled) blocks a second one. Reservations
  -- older than the job deadline (120 minutes, plus margin) are ignored; the job runner has failed those jobs.
  if exists (
    select 1 from public.credit_ledger r where r.workspace_id = p_workspace and r.bucket = 'app' and r.kind = 'reserve' and r.created_at > now() - interval '3 hours'
      and not exists (select 1 from public.credit_ledger x where x.workspace_id = p_workspace and x.job_id = r.job_id and x.kind in ('release', 'settle'))
  ) then return 'busy'; end if;
  select app_credits into v_left from public.credit_balances where workspace_id = p_workspace;
  if coalesce(v_left, 0) < p_credits then return 'too_long'; end if;
  insert into public.credit_ledger (workspace_id, bucket, kind, credits, job_id) values (p_workspace, 'app', 'reserve', -p_credits, p_job);
  return 'ok';
end $$;

-- After a charged free rewrite (called by the engine in the job's settling transaction): the try is used, the rest of
-- its words expire, and the "trial done" email is due in about an hour.
create or replace function public.finish_trial(p_workspace uuid)
returns void language plpgsql as $$
declare w record; v_left bigint;
begin
  perform pg_advisory_xact_lock(hashtext(p_workspace::text));
  select owner_id, app_plan, trial_used_at into w from public.workspaces where id = p_workspace;
  if not found or w.trial_used_at is not null then return; end if;
  update public.workspaces set trial_used_at = now(), trial_ended_at = coalesce(trial_ended_at, now()) where id = p_workspace;
  if w.app_plan = 'none' then
    select app_credits into v_left from public.credit_balances where workspace_id = p_workspace;
    if coalesce(v_left, 0) > 0 then
      insert into public.credit_ledger (workspace_id, bucket, kind, credits, note) values (p_workspace, 'app', 'expire', -v_left, 'free try used');
    end if;
  end if;
  update public.email_lifecycle set next_send_at = least(coalesce(next_send_at, 'infinity'::timestamptz), now() + interval '1 hour')
    where user_id = w.owner_id and stopped_at is null and unsubscribed_at is null;
end $$;

-- A plan started (API or web app, from billing.ts in the webhook's transaction): the free try ends (its words expire)
-- and the follow-up emails stop for good.
create or replace function public.on_plan_purchased(p_workspace uuid)
returns void language plpgsql as $$
declare w record; v_left bigint;
begin
  perform pg_advisory_xact_lock(hashtext(p_workspace::text));
  select owner_id, app_plan, trial_granted_at into w from public.workspaces where id = p_workspace;
  if not found then return; end if;
  if w.trial_granted_at is not null then
    update public.workspaces set trial_ended_at = coalesce(trial_ended_at, now()) where id = p_workspace;
    if w.app_plan = 'none' then
      select app_credits into v_left from public.credit_balances where workspace_id = p_workspace;
      if coalesce(v_left, 0) > 0 then
        insert into public.credit_ledger (workspace_id, bucket, kind, credits, note) values (p_workspace, 'app', 'expire', -v_left, 'free try ended: plan bought');
      end if;
    end if;
  end if;
  update public.email_lifecycle set stopped_at = now(), stop_reason = 'purchased', next_send_at = null, claim_token = null, claimed_until = null
    where user_id = w.owner_id and stopped_at is null;
end $$;

-- ---------------------------------------------------------------- follow-up emails

create table public.email_lifecycle (
  user_id uuid primary key references auth.users(id) on delete cascade,
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  -- Sequence start (first sign-in); scheduled steps are counted from here.
  created_at timestamptz not null default now(),
  -- The last email sent, and every step sent so far.
  step text not null default 'none' check (step in ('none', 'welcome', 'nudge', 'trial_done', 'voice', 'proof', 'last')),
  sent_steps text[] not null default '{}',
  last_sent_at timestamptz,
  -- When the engine next looks at this row (null = nothing scheduled).
  next_send_at timestamptz,
  -- Marketing consent. EU/EEA/UK/CH sign-ups: only an explicit tick (signup_checkbox / consent_step). Elsewhere: on by
  -- default with a notice at signup (default_notice). The welcome email (transactional) does not need it.
  marketing_opt_in boolean not null default false,
  consent_required boolean not null default true,
  consent_source text check (consent_source in ('signup_checkbox', 'consent_step', 'default_notice')),
  consent_at timestamptz,
  -- Two-letter country from the hosting edge at sign-up, kept as the record of which consent rule applied.
  signup_country text check (signup_country ~ '^[A-Z]{2}$'),
  unsubscribed_at timestamptz,
  stopped_at timestamptz,
  stop_reason text check (stop_reason in ('purchased', 'unsubscribed', 'finished', 'undeliverable')),
  -- Lease while the website sends: only the holder of claim_token may record the result.
  claim_token uuid,
  claimed_until timestamptz,
  attempts int not null default 0,
  -- The email provider's error code and message only; never content.
  last_error text
);
create index email_lifecycle_due on public.email_lifecycle(next_send_at) where stopped_at is null and unsubscribed_at is null;
alter table public.email_lifecycle enable row level security;
revoke all on table public.email_lifecycle from anon, authenticated;

revoke all on function public.grant_trial(uuid, text, int) from public, anon, authenticated;
revoke all on function public.reserve_trial_credits(uuid, bigint, text) from public, anon, authenticated;
revoke all on function public.finish_trial(uuid) from public, anon, authenticated;
revoke all on function public.on_plan_purchased(uuid) from public, anon, authenticated;

-- Rollback (deploy the previous engine first): drop the four functions and both tables, then
-- alter table public.workspaces drop column trial_granted_at, drop column trial_used_at, drop column trial_ended_at;
-- alter table public.jobs drop column trial;
-- Keep public.trial_grants if any free try was granted, or the one-per-address rule resets.
