begin;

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
