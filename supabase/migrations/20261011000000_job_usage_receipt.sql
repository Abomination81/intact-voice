-- Additive metadata only: result deletion must not remove the usage receipt before HTTP logging.
-- Deploy before the new engine; old engines ignore this nullable field. No customer text is stored.
set lock_timeout = '5s';
alter table public.jobs add column words_processed integer check (words_processed >= 0);
-- Rollback after reverting the engine: alter table public.jobs drop column words_processed;
