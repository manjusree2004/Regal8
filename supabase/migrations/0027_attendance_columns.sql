-- Attendance lets signed-in people read only the columns named in a grant (0003 keeps wages out that way).
-- 0026 added these two without naming them, so a supervisor's daily list was refused.
-- The row rules are unchanged: nobody sees a line they could not see before.
grant select (verification, exception_id) on public.attendance to authenticated;
