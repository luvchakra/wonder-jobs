-- Send feedback (owner, 2026-12-23) keeps members' feedback in contact_messages and lists each member their own:
-- an index for that read, and for account export and deletion, which filter by the same column.
create index if not exists contact_messages_tenant_idx on wonderjobs.contact_messages (tenant_id, created_at desc);
