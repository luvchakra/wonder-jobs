-- Résumé files uploaded on careers pages (WORKS-36, 2026-12-24). Anyone can apply there without an account, so what
-- they may store in a day is limited: the check reads the newest files' sizes and times, never the files.
-- Additive: one column (null on files kept before it) and one index.
alter table wonderjobs.job_application_files add column if not exists size_bytes integer;
create index if not exists job_application_files_created_idx on wonderjobs.job_application_files (created_at desc);
notify pgrst, 'reload schema';
