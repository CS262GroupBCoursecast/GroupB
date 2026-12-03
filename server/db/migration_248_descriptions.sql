-- Crunch Week migration: showing what an assignment is about (issue #248, option c).
--
-- Two additions, neither of which touches existing rows:
--
--  1. tasks.description: a short "what it is about" line. Empty for the many
--     assignments a syllabus gives no description for; filled from a matched
--     Moodle event's DESCRIPTION when the student accepts an enrichment.
--  2. calendar_enrichments: which Moodle event lent its description to which
--     existing task, so the same event is not offered again. It is kept apart
--     from calendar_imports on purpose: an enrichment did NOT create a task,
--     so it must not be read by the moved/removed diff (#166), which treats
--     every calendar_imports row as a task it could move or delete.
--
-- Run it once in the Supabase SQL editor, after migration_165 (#165). Safe to
-- run twice: every statement checks first. Everything runs in one transaction.
--
-- The same column and table are in schema.sql and reset.sql, so building from
-- scratch gives the same database. src/__tests__/sql-files.test.ts checks that.

begin;

-- ---------------------------------------------------------------------------
-- tasks.description: what an assignment is about (#248). Nullable; empty means
-- nobody has filled it in, which is the common case for syllabus assignments.
-- ---------------------------------------------------------------------------
alter table tasks add column if not exists description text;

-- ---------------------------------------------------------------------------
-- calendar_enrichments: one row per Moodle event whose description was copied
-- onto an EXISTING task (#248). event_uid is Moodle's id; task_id is the task
-- it described. Deleting a student deletes theirs.
-- ---------------------------------------------------------------------------
create table if not exists calendar_enrichments (
  user_id   text not null references "user" ("id") on delete cascade,
  event_uid text not null check (length(btrim(event_uid)) > 0),
  task_id   text not null,
  primary key (user_id, event_uid)
);

-- Row Level Security, as on the other tables: on, with no policies, so the
-- public key is refused. The server's secret key bypasses it.
alter table calendar_enrichments enable row level security;

commit;
