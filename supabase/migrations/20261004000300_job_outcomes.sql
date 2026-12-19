-- Async outcomes on the request log, so Logs and error charts include jobs that fail after the 202.
alter table public.requests
  add column job_status text,
  add column job_error_code text,
  add column job_duration_ms int;
create index requests_job on public.requests(job_id) where job_id is not null;
