-- #321: run after migration_165_calendar_imports and migration_259_semester_start.
begin;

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
      -- #320: use the student's semester length once it is stored.
      and (entry.due_date - first_monday) / 7 + 1 <= 15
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

commit;
