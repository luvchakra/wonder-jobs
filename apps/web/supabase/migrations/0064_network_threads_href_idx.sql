-- Discussions about a course (owner, 2026-12-23: communities linked with Find and courses): the course page reads the
-- discussions that carry it, by `href`. Most discussions carry nothing, so the index leaves those out.
create index if not exists network_threads_href_idx on wonderjobs.network_threads (href, last_activity_at desc) where href is not null;
