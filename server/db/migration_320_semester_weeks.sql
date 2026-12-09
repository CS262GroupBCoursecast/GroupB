-- #320: each student can say how many weeks their semester has, from 1 to 30
-- (15 when they have not said). Weeks that were limited to 15 can now go to
-- 30, the longest semester allowed; the server checks each student's own
-- length before saving. Run on an existing database after
-- migration_259_semester_start.sql. Repeating this transaction changes nothing
-- further and keeps every length already saved.
begin;

alter table student_settings add column if not exists semester_weeks int not null default 15;
alter table student_settings drop constraint if exists student_settings_semester_weeks_check;
alter table student_settings add constraint student_settings_semester_weeks_check check (semester_weeks between 1 and 30);

alter table tasks drop constraint if exists tasks_due_week_check;
alter table tasks add constraint tasks_due_week_check check (due_week between 1 and 30);

alter table week_hours drop constraint if exists week_hours_week_check;
alter table week_hours add constraint week_hours_week_check check (week between 1 and 30);

alter table calendar_imports drop constraint if exists calendar_imports_due_week_check;
alter table calendar_imports add constraint calendar_imports_due_week_check check (due_week between 1 and 30);

commit;
