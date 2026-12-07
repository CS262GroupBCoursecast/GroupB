-- Crunch Week migration: remember the Moodle events a student removed (issue #254).
--
-- Adds one table, calendar_skips: the calendar events a student removed while
-- reviewing their Moodle calendar, so the next import does not offer them
-- again and Forecast does not count them as new. It is kept apart from
-- calendar_imports on purpose: a skipped event created no task, so it must
-- not be read by the moved/removed diff (#166), which treats every
-- calendar_imports row as a task it could move or delete. A student can still
-- bring a skipped event back; adding it deletes its row here.
--
-- It does NOT touch any other table, so saved data stays. Run it once in the
-- Supabase SQL editor, after migration_165 (#165), because it points at "user".
-- Safe to run twice: every statement checks first. Everything runs in one
-- transaction: if any statement fails, nothing is created.
--
-- The same table is in schema.sql and reset.sql, so building from scratch
-- gives the same database. src/__tests__/sql-files.test.ts checks that.

begin;

-- ---------------------------------------------------------------------------
-- calendar_skips: one row per Moodle event a student removed while reviewing
-- (#254). event_uid is Moodle's id for the event; skipped_at is when. Deleting
-- a student deletes theirs.
-- ---------------------------------------------------------------------------
create table if not exists calendar_skips (
  user_id    text not null references "user" ("id") on delete cascade,
  event_uid  text not null check (length(btrim(event_uid)) > 0),
  skipped_at timestamptz not null default now(),
  primary key (user_id, event_uid)
);

-- Row Level Security, as on the other tables: on, with no policies, so the
-- public key is refused. The server's secret key bypasses it.
alter table calendar_skips enable row level security;

commit;
