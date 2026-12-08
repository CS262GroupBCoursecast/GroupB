-- Issue #258: Clear original demonstration attendance values.
-- Preserve the course catalog, assignments, enrollments and schema.
-- Only change rows whose values match the original sample seed.

begin;

update courses
set attendance_allowed = null,
    attendance_used = null
where
    (id = 'cs262' and attendance_allowed = 4 and attendance_used = 1)
 or (id = 'cs336' and attendance_allowed = 3 and attendance_used = 0)
 or (id = 'phil153' and attendance_allowed = 2 and attendance_used = 2)
 or (id = 'stat243' and attendance_allowed = 3 and attendance_used = 1);

commit;
