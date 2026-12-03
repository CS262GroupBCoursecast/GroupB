-- #259: each student can say when their semester started, so the app can work
-- out which week it is now and place Moodle assignments in the right weeks.
-- Run on an existing database after migration_own_semester.sql.
-- Repeating this transaction keeps every date already saved.
begin;

alter table student_settings add column if not exists semester_start_date date;

commit;
