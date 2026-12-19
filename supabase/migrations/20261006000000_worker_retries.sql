-- Apply before deploying the retry-aware engine. Additive; no production rows exist yet.
set lock_timeout = '5s';
alter table public.jobs add column next_attempt_at timestamptz not null default now();
alter table public.jobs add column retry_count integer not null default 0 check (retry_count >= 0);
create index jobs_due on public.jobs(next_attempt_at, created_at) where status = 'queued';
-- Rollback after restoring the prior engine: drop index public.jobs_due;
-- alter table public.jobs drop column next_attempt_at, drop column retry_count;
