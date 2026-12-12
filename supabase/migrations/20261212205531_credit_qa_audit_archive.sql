-- Preserve the complete audit trail when disposable auth identities are removed.
create table credit_private.qa_event_archive(
 original_id uuid primary key, archived_at timestamptz not null default now(),
 campaign text not null, original_event jsonb not null
);
alter table credit_private.qa_event_archive enable row level security;
revoke all on credit_private.qa_event_archive from public,anon,authenticated,service_role;
