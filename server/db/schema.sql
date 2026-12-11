-- Crunch Week database schema (Supabase 3/7).
--
-- Creates the tables from docs/design/DATABASE_DESIGN.md (the four live tables, Better
-- Auth's four login tables, enrollments, and the course tables for the AI
-- screens), with their keys and rules. Run it once on an empty project in the Supabase SQL editor, then run
-- seed.sql. To start over, run reset.sql first. See server/README.md.
--
-- The rules (CHECK constraints) match the validation in server/src/app.ts and
-- the client, so the database never rejects a value the API accepted.
--
-- Everything runs in one transaction: if any statement fails, nothing is created.

begin;

-- ---------------------------------------------------------------------------
-- semester: one row holds the whole semester (Semester in server/src/types.ts).
-- ---------------------------------------------------------------------------
create table semester (
  id              text primary key,  -- fixed sentinel, 'fall-2026'
  label           text not null,
  current_week    int not null check (current_week between 1 and 15)
);

-- The app shows a single semester. Every row indexes to the same value (true),
-- so a second row breaks the unique index and is refused.
create unique index semester_one_row on semester ((true));

-- ---------------------------------------------------------------------------
-- courses (Course). attendance { allowed, used } | null becomes two columns
-- that are both empty or both set.
-- ---------------------------------------------------------------------------
create table courses (
  id                 text primary key,  -- e.g. 'cs262'
  code               text not null unique,
  code_key           text not null,
  name               text not null,
  attendance_allowed int check (attendance_allowed >= 0),
  attendance_used    int check (attendance_used >= 0),
  constraint attendance_both_or_neither
    check ((attendance_allowed is null) = (attendance_used is null)),
  constraint courses_code_length check (char_length(btrim(code)) between 1 and 40 and char_length(code) <= 40),
  constraint courses_name_length check (char_length(btrim(name)) between 1 and 200 and char_length(name) <= 200),
  constraint courses_code_key_present check (char_length(code_key) > 0)
);

create unique index courses_code_key_unique on courses (code_key);

-- ---------------------------------------------------------------------------
-- tasks (Task). A course with tasks cannot be deleted (on delete restrict),
-- so no work disappears without someone deciding to remove it.
-- ---------------------------------------------------------------------------
create table tasks (
  user_id         text not null,  -- foreign key added after the login table exists
  id              text not null,  -- e.g. '262-2', unique within this student
  course_id       text not null references courses (id) on delete restrict,
  title           text not null,
  -- What the assignment is about (#248). Empty for the many syllabus
  -- assignments with no description; filled from a matched Moodle event.
  description     text,
  -- Must match client/src/lib/categories.ts. Empty means not classified.
  category        text check (category in ('exam', 'project', 'problemSet', 'reading', 'writing', 'homework')),
  -- Up to the longest semester (#320); the server checks the student's own length.
  due_week        int not null check (due_week between 1 and 30),
  -- Empty means nobody has estimated it. Same limits as MAX_ESTIMATE_HOURS.
  estimated_hours numeric check (estimated_hours is null or (estimated_hours > 0 and estimated_hours <= 100)),
  -- Work cannot spread back before week 1.
  spread_weeks    int not null default 1 check (spread_weeks >= 1 and spread_weeks <= due_week),
  done            boolean not null default false,
  primary key (user_id, id)
);

create index tasks_course_id_idx on tasks (course_id);  -- GET /tasks?courseId=

-- ---------------------------------------------------------------------------
-- reviews (Review, US-22). The database makes the id, in the same
-- 'review-1', 'review-2' form the in-memory server uses, so the data layer
-- inserts a review without an id and reads the new one back.
-- ---------------------------------------------------------------------------
create sequence review_id_seq;

create table reviews (
  id         text primary key default 'review-' || nextval('review_id_seq'),
  course_id  text not null references courses (id) on delete restrict,
  title      text not null,
  hours      numeric not null check (hours > 0 and hours <= 100),
  comment    text not null default '',
  created_at timestamptz not null default now()
);

alter sequence review_id_seq owned by reviews.id;  -- dropped with the table

create index reviews_course_id_idx on reviews (course_id);  -- GET /courses/:id/reviews

-- ---------------------------------------------------------------------------
-- Better Auth's tables (US-20, US-21; docs/design/LOGIN_DESIGN.md). Better Auth keeps
-- accounts and sessions here, with its own column names (camelCase, so they
-- are quoted). Its "user" table is our table of students: there is only one
-- table of users. Ids are text, like our other ids.
-- ---------------------------------------------------------------------------
create table "user" (
  "id"            text primary key,
  "name"          text not null,
  "email"         text not null unique,
  "emailVerified" boolean not null default false,
  "image"         text,
  "createdAt"     timestamptz not null default now(),
  "updatedAt"     timestamptz not null default now()
);

create table "session" (
  "id"        text primary key,
  "expiresAt" timestamptz not null,
  "token"     text not null unique,
  "createdAt" timestamptz not null default now(),
  "updatedAt" timestamptz not null default now(),
  "ipAddress" text,
  "userAgent" text,
  "userId"    text not null references "user" ("id") on delete cascade
);

create table "account" (
  "id"                    text primary key,
  "accountId"             text not null,
  "providerId"            text not null,  -- 'credential' for email and password
  "userId"                text not null references "user" ("id") on delete cascade,
  "accessToken"           text,
  "refreshToken"          text,
  "idToken"               text,
  "accessTokenExpiresAt"  timestamptz,
  "refreshTokenExpiresAt" timestamptz,
  "scope"                 text,
  "password"              text,           -- the hashed password, never the password
  "createdAt"             timestamptz not null default now(),
  "updatedAt"             timestamptz not null default now()
);

create table "verification" (
  "id"         text primary key,
  "identifier" text not null,
  "value"      text not null,
  "expiresAt"  timestamptz not null,
  "createdAt"  timestamptz not null default now(),
  "updatedAt"  timestamptz not null default now()
);

create index "session_userId_idx"         on "session" ("userId");
create index "account_userId_idx"         on "account" ("userId");
create index "verification_identifier_idx" on "verification" ("identifier");

-- ---------------------------------------------------------------------------
-- enrollments: which student takes which course. A student and a course can
-- be paired once. Deleting a student removes their enrollments; a course that
-- students take cannot be deleted, like a course with tasks or reviews.
-- ---------------------------------------------------------------------------
create table enrollments (
  user_id   text not null references "user" ("id") on delete cascade,
  course_id text not null references courses (id) on delete restrict,
  primary key (user_id, course_id)
);

create index enrollments_course_id_idx on enrollments (course_id);  -- who takes a course

-- ---------------------------------------------------------------------------
-- course_checkins: each student's latest answer to "Is this course still on
-- schedule?" (screen 2), and when they gave it. One row per student and
-- course: a new answer replaces the last. Deleting a student or a course
-- deletes their answers.
-- ---------------------------------------------------------------------------
create table course_checkins (
  user_id     text not null references "user" ("id") on delete cascade,
  course_id   text not null references courses (id) on delete cascade,
  answer      text not null check (answer in ('on-schedule', 'changed', 'none-of-these')),
  answered_at timestamptz not null default now(),
  primary key (user_id, course_id)
);

create index course_checkins_course_id_idx on course_checkins (course_id);  -- answers about a course

-- ---------------------------------------------------------------------------
-- week_hours: a student's hours for one week, replacing their weekly number
-- that week (#148). Same limits as the weekly hours (US-32): whole hours
-- from 1 to 80. No row means the weekly number applies.
-- ---------------------------------------------------------------------------
create table week_hours (
  user_id text not null references "user" ("id") on delete cascade,
  week    int not null check (week between 1 and 30),
  hours   int not null check (hours between 1 and 80),
  primary key (user_id, week)
);

-- ---------------------------------------------------------------------------
-- calendar_links: one Moodle calendar export link per student (#164). A new
-- link replaces the old. Only https links are stored; the server checks the
-- host before saving. Deleting a student deletes their link.
-- ---------------------------------------------------------------------------
create table calendar_links (
  user_id  text primary key references "user" ("id") on delete cascade,
  url      text not null check (url like 'https://%'),
  saved_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- calendar_imports: one row per Moodle event a student added as a task
-- (#165). event_uid is Moodle's id for the event; task_id is the task it
-- became; due_week is its week when added. Deleting a student deletes theirs.
-- ---------------------------------------------------------------------------
create table calendar_imports (
  user_id   text not null references "user" ("id") on delete cascade,
  event_uid text not null check (length(btrim(event_uid)) > 0),
  task_id   text not null,
  due_week  int not null check (due_week between 1 and 30),
  primary key (user_id, event_uid)
);

-- ---------------------------------------------------------------------------
-- calendar_enrichments: one row per Moodle event whose description was copied
-- onto an EXISTING task (#248 option c). Kept apart from calendar_imports: an
-- enrichment created no task, so the moved/removed diff (#166) must not treat
-- it as one. Deleting a student deletes theirs.
-- ---------------------------------------------------------------------------
create table calendar_enrichments (
  user_id   text not null references "user" ("id") on delete cascade,
  event_uid text not null check (length(btrim(event_uid)) > 0),
  task_id   text not null,
  primary key (user_id, event_uid)
);

-- ---------------------------------------------------------------------------
-- calendar_skips: one row per Moodle event a student removed while reviewing
-- (#254), so it is not offered again. Kept apart from calendar_imports: a
-- skipped event created no task, so the moved/removed diff (#166) must not
-- treat it as one. Deleting a student deletes theirs.
-- ---------------------------------------------------------------------------
create table calendar_skips (
  user_id    text not null references "user" ("id") on delete cascade,
  event_uid  text not null check (length(btrim(event_uid)) > 0),
  skipped_at timestamptz not null default now(),
  primary key (user_id, event_uid)
);

-- Login tables now exist, so tasks can reference the student who owns them.
alter table tasks add constraint tasks_user_id_fkey
  foreign key (user_id) references "user" (id) on delete cascade;

-- Each student chooses their own weekly capacity; no row means fifteen hours.
-- The application starts at week 1 until the student sets a start date.
-- Each student can set a semester length from 1 to 30 weeks (#320).
create table if not exists student_settings (
  user_id             text primary key references "user" (id) on delete cascade,
  weekly_capacity     numeric not null check (weekly_capacity > 0),
  semester_start_date date,
  semester_weeks      int not null default 15 check (semester_weeks between 1 and 30)
);

-- A sample is copied all at once, only when the account has no courses or tasks.
-- Lock the student row so two concurrent requests cannot both see an empty account.
create or replace function load_sample_semester(p_user_id text, p_course_ids text[], p_tasks jsonb, p_weekly_capacity numeric)
returns boolean
language plpgsql
set search_path = public
as $$
begin
  perform id from "user" where id = p_user_id for update;
  if not found then
    raise foreign_key_violation using message = 'Student does not exist';
  end if;
  if exists (select 1 from enrollments where user_id = p_user_id)
     or exists (select 1 from tasks where user_id = p_user_id) then
    return false;
  end if;

  insert into enrollments (user_id, course_id)
    select p_user_id, course_id from unnest(p_course_ids) as sample(course_id);
  insert into tasks (user_id, id, course_id, title, category, due_week, estimated_hours, spread_weeks, done)
    select p_user_id, t.id, t.course_id, t.title, t.category, t.due_week, t.estimated_hours, t.spread_weeks, t.done
    from jsonb_to_recordset(p_tasks) as t(
      id text, course_id text, title text, category text, due_week int,
      estimated_hours numeric, spread_weeks int, done boolean
    );
  -- The server supplies DEFAULT_WEEKLY_CAPACITY; keep hours the student already chose.
  insert into student_settings (user_id, weekly_capacity) values (p_user_id, p_weekly_capacity)
    on conflict (user_id) do nothing;
  return true;
end;
$$;

-- The session-checked server may copy a sample; a public client may not.
revoke execute on function load_sample_semester(text, text[], jsonb, numeric) from public, anon, authenticated;
grant execute on function load_sample_semester(text, text[], jsonb, numeric) to service_role;

-- Literal substring matching avoids treating user punctuation as wildcards.
create or replace function search_course_catalog(p_user_id text, p_code_query text, p_name_query text)
returns table (id text, code text, name text, attendance_allowed int, attendance_used int, enrolled boolean)
language sql stable
set search_path = public
as $$
  select c.id, c.code, c.name, c.attendance_allowed, c.attendance_used,
    exists (select 1 from enrollments e where e.user_id = p_user_id and e.course_id = c.id)
  from courses c
  where (p_code_query <> '' and strpos(c.code_key, p_code_query) > 0)
     or strpos(lower(c.name), lower(p_name_query)) > 0
  order by case when p_code_query <> '' and c.code_key = p_code_query then 0
                when p_code_query <> '' and starts_with(c.code_key, p_code_query) then 1 else 2 end,
    c.code_key collate "C", c.id
  limit 10;
$$;

-- A unique-index collision waits for the winner, then returns its course without
-- enrolling this caller. A readable-id collision tries the next suffix instead.
-- Course creation and enrollment run in the same transaction and roll back together.
create or replace function create_catalog_course(
  p_user_id text, p_code text, p_name text, p_code_key text, p_id_base text
)
returns table (created boolean, id text, code text, name text, attendance_allowed int, attendance_used int)
language plpgsql
set search_path = public
as $$
declare
  existing courses%rowtype;
  saved courses%rowtype;
  candidate text := p_id_base;
  suffix int := 2;
begin
  select c.* into existing from courses c where c.code_key = p_code_key;
  if found then
    return query select false, existing.id, existing.code, existing.name, existing.attendance_allowed, existing.attendance_used;
    return;
  end if;
  loop
    begin
      insert into courses (id, code, name, code_key)
        values (candidate, p_code, p_name, p_code_key) returning courses.* into saved;
      exit;
    exception when unique_violation then
      select c.* into existing from courses c where c.code_key = p_code_key;
      if found then
        return query select false, existing.id, existing.code, existing.name, existing.attendance_allowed, existing.attendance_used;
        return;
      end if;
      candidate := p_id_base || '-' || suffix;
      suffix := suffix + 1;
    end;
  end loop;
  insert into enrollments (user_id, course_id) values (p_user_id, saved.id);
  return query select true, saved.id, saved.code, saved.name, saved.attendance_allowed, saved.attendance_used;
end;
$$;

-- The checked server supplies the student id; public clients cannot call these.
revoke execute on function search_course_catalog(text, text, text) from public, anon, authenticated;
grant execute on function search_course_catalog(text, text, text) to service_role;
revoke execute on function create_catalog_course(text, text, text, text, text) from public, anon, authenticated;
grant execute on function create_catalog_course(text, text, text, text, text) to service_role;

-- Issue #116: Generate syllabus task IDs atomically per student.
-- Run this migration before deploying the matching SupabaseStore change.

create or replace function add_student_tasks(
  p_user_id text,
  p_tasks jsonb
)
returns setof tasks
language plpgsql
set search_path = public
as $$
declare
  input_task record;
  candidate text;
  suffix int;
  saved tasks%rowtype;
begin
  if p_tasks is null
     or jsonb_typeof(p_tasks) <> 'array'
     or jsonb_array_length(p_tasks) = 0 then
    raise exception 'Tasks must be a nonempty array';
  end if;

  -- Serialize task creation for this student until the transaction ends.
  perform pg_advisory_xact_lock(
    hashtextextended(p_user_id, 116)
  );

  for input_task in
    select value as task
    from jsonb_array_elements(p_tasks)
  loop
    if not exists (
      select 1
      from enrollments e
      where e.user_id = p_user_id
        and e.course_id = input_task.task->>'courseId'
    ) then
      raise exception 'Student is not enrolled in course';
    end if;

    suffix := 1;

    loop
      candidate := (input_task.task->>'courseId') || '-syl-' || suffix;

      exit when not exists (
        select 1
        from tasks t
        where t.user_id = p_user_id and t.id = candidate
      );

      suffix := suffix + 1;
    end loop;

    insert into tasks (
      user_id, id, course_id, title, due_week, estimated_hours
    )
    values (
      p_user_id,
      candidate,
      input_task.task->>'courseId',
      input_task.task->>'title',
      (input_task.task->>'dueWeek')::int,
      (input_task.task->>'estimatedHours')::numeric
    )
    returning * into saved;

    return next saved;
  end loop;
end;
$$;

-- Only the trusted server may call this function.
revoke execute on function add_student_tasks(text, jsonb)
  from public, anon, authenticated;

grant execute on function add_student_tasks(text, jsonb)
  to service_role;

-- ---------------------------------------------------------------------------
-- Row Level Security. Supabase serves every table in this schema to anyone
-- with the project's public (publishable) key, which is not a secret. Turning
-- RLS on with no policies refuses all of those requests. The server uses the
-- secret key, which bypasses RLS, so the app is not affected. Better Auth
-- connects with DATABASE_URL (the postgres role), which bypasses it too.
-- Per-user policies are not needed yet: the server decides what a student sees.
-- ---------------------------------------------------------------------------
alter table student_settings enable row level security;
alter table semester enable row level security;
alter table courses  enable row level security;
alter table tasks    enable row level security;
alter table reviews  enable row level security;
alter table "user"         enable row level security;
alter table "session"      enable row level security;
alter table "account"      enable row level security;
alter table "verification" enable row level security;
alter table enrollments    enable row level security;
alter table course_checkins enable row level security;
alter table week_hours      enable row level security;
alter table calendar_links  enable row level security;
alter table calendar_imports enable row level security;

alter table calendar_imports add column if not exists due_date date;

-- The settings change and its task moves commit together. A missing date or a
-- date outside the semester leaves the saved task in its previous week.
create or replace function reflow_calendar_imports() returns trigger
language plpgsql
set search_path = public
as $$
declare
  first_monday date;
begin
  if new.semester_start_date is null then
    return new;
  end if;
  if tg_op = 'UPDATE' and new.semester_start_date is not distinct from old.semester_start_date then
    return new;
  end if;
  first_monday := date_trunc('week', new.semester_start_date::timestamp)::date;

  with moved as (
    update tasks as task
    set due_week = (entry.due_date - first_monday) / 7 + 1,
        spread_weeks = least(task.spread_weeks, (entry.due_date - first_monday) / 7 + 1)
    from calendar_imports as entry
    where task.user_id = new.user_id
      and entry.user_id = task.user_id
      and entry.task_id = task.id
      and entry.due_date >= first_monday
      and (entry.due_date - first_monday) / 7 + 1 <= new.semester_weeks
    returning entry.event_uid, task.due_week
  )
  update calendar_imports as entry
  set due_week = moved.due_week
  from moved
  where entry.user_id = new.user_id and entry.event_uid = moved.event_uid;

  return new;
end;
$$;

drop trigger if exists reflow_calendar_imports on student_settings;
create trigger reflow_calendar_imports
after insert or update of semester_start_date on student_settings
for each row execute function reflow_calendar_imports();

alter table calendar_enrichments enable row level security;
alter table calendar_skips enable row level security;

-- #305: clear one student's semester atomically, keeping their identity and reusable settings.
create or replace function start_new_semester(p_user_id text)
returns void
language plpgsql
set search_path = public
as $$
begin
  -- Match add_student_tasks' lock, then serialize with load_sample_semester.
  perform pg_advisory_xact_lock(hashtextextended(p_user_id, 116));
  perform id from "user" where id = p_user_id for update;
  if not found then
    raise foreign_key_violation using message = 'Student does not exist';
  end if;

  delete from calendar_imports where user_id = p_user_id;
  delete from calendar_enrichments where user_id = p_user_id;
  delete from calendar_skips where user_id = p_user_id;
  delete from course_checkins where user_id = p_user_id;
  delete from week_hours where user_id = p_user_id;
  delete from tasks where user_id = p_user_id;
  delete from enrollments where user_id = p_user_id;
  update student_settings set semester_start_date = null where user_id = p_user_id;
  -- No exception handler: any error rolls back the entire RPC.
end;
$$;

revoke execute on function start_new_semester(text) from public, anon, authenticated;
grant execute on function start_new_semester(text) to service_role;

commit;
