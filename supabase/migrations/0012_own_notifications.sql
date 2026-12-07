-- Each person only reads alerts addressed to them.
-- Admins were able to see every notification, so a task assigned to a
-- supervisor also appeared on the admin bell.

drop policy if exists notifications_select on public.notifications;
create policy notifications_select on public.notifications
  for select to authenticated
  using (user_id = auth.uid());
