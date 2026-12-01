-- Speed: the dashboard added up money and progress in the app by downloading every row of
-- client_receipts, expenses and completed task_updates (thousands of rows once the studio has
-- a year of records). This function returns only the totals, computed inside the database.
--
-- SECURITY INVOKER (the default for SQL functions): it runs as the signed-in person, so
-- row-level security filters exactly the rows that person could read before. The totals are
-- the same numbers the app computed, just without shipping the rows.
--
-- The app calls it when present and falls back to the old row-by-row reads when it is not,
-- so applying this migration is optional and safe at any time. Safe to run more than once.
create or replace function public.dashboard_totals(p_since date)
returns jsonb
language sql
stable
security invoker
set search_path = public
as $$
  select jsonb_build_object(
    'receipts_by_project', coalesce((
      select jsonb_agg(jsonb_build_object('project_id', r.project_id, 'total', r.total) order by r.project_id)
      from (
        select project_id, sum(total) as total
        from public.client_receipts
        group by project_id
      ) r
    ), '[]'::jsonb),
    'expenses_total', coalesce((select sum(total) from public.expenses), 0),
    'completed_by_month', coalesce((
      select jsonb_agg(jsonb_build_object('month', m.month, 'count', m.n) order by m.month)
      from (
        select to_char(created_at at time zone 'UTC', 'YYYY-MM') as month, count(*) as n
        from public.task_updates
        where status = 'completed' and created_at >= p_since
        group by 1
      ) m
    ), '[]'::jsonb)
  );
$$;

revoke all on function public.dashboard_totals(date) from public;
grant execute on function public.dashboard_totals(date) to authenticated;
