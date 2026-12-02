-- Live pages: open screens refresh when another person adds or changes a record.
-- Before this, only public.notifications was in the realtime publication (0011), so a task
-- added by one person appeared for everyone else only after a reload.
--
-- The app (components/studio-shell.tsx, liveTables) listens for changes on these tables and
-- re-reads the open page. Realtime applies each table's row-level security per listener, so a
-- person only hears about rows they are allowed to read. No data is sent to the page from
-- the event itself; the page re-reads through the normal queries.
--
-- Safe to run more than once: tables already in the publication are skipped.
do $$
declare
  t text;
begin
  foreach t in array array[
    'tasks', 'task_updates', 'projects', 'project_members', 'attendance', 'daily_reports',
    'documents', 'expenses', 'client_receipts', 'material_items', 'material_transactions'
  ] loop
    if to_regclass('public.' || t) is not null and not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t
    ) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end $$;
