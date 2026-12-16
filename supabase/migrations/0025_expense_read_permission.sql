-- Reading an expense is separate from editing one.
-- expenses_write was "for all", and in Postgres that includes select. A supervisor with
-- can_edit but not can_view_costs could therefore read every expense amount, including
-- owner-book rows, even though the finance screen hid them.
-- Select stays on expenses_select (admin, or can_view_costs). Insert, update, and delete
-- stay with admin or can_edit.
-- Safe to run again. Does not change expense rows.

drop policy if exists expenses_write on public.expenses;
drop policy if exists expenses_insert on public.expenses;
drop policy if exists expenses_update on public.expenses;
drop policy if exists expenses_delete on public.expenses;

create policy expenses_insert on public.expenses
  for insert to authenticated
  with check ((select public.is_admin()) or project_id in (select public.my_project_ids('can_edit')));

create policy expenses_update on public.expenses
  for update to authenticated
  using ((select public.is_admin()) or project_id in (select public.my_project_ids('can_edit')))
  with check ((select public.is_admin()) or project_id in (select public.my_project_ids('can_edit')));

create policy expenses_delete on public.expenses
  for delete to authenticated
  using ((select public.is_admin()) or project_id in (select public.my_project_ids('can_edit')));
