-- Screen summaries. Each function returns only the totals the page draws, computed
-- under the caller's own row-level security (security invoker). Applying this file is
-- safe more than once. It does not delete rows and it does not insert prices, suppliers,
-- or sample materials.
--
-- To reverse: drop the functions named below and
--   alter table public.company_settings drop column if exists material_units;

alter table public.company_settings
  add column if not exists material_units text[] not null default '{}';

-- Units are edited in General settings. The old check listed the same codes in SQL,
-- so a new unit saved in the app was rejected. Existing rows are left as they are.
alter table public.material_items drop constraint if exists material_items_unit_check;

-- Keep units that are already stored on materials. Does not invent a unit list.
update public.company_settings cs
set material_units = src.units
from (
  select coalesce(array_agg(unit order by unit), '{}') as units
  from (
    select distinct btrim(unit) as unit
    from public.material_items
    where unit is not null and btrim(unit) <> ''
  ) distinct_units
) src
where cs.id = 1
  and cardinality(cs.material_units) = 0;

-- Dashboard and Progress: task counts, per-project progress, and the one notice the
-- dashboard shows. Same numbers the app computed from every task row.
create or replace function public.studio_task_summary(p_today date)
returns jsonb
language sql
stable
security invoker
set search_path = public
as $$
  select jsonb_build_object(
    'total', (select count(*)::int from public.tasks),
    'completed', (select count(*)::int from public.tasks where status = 'completed'),
    'pending', (select count(*)::int from public.tasks where status = 'pending'),
    'in_progress', (select count(*)::int from public.tasks where status = 'in_progress'),
    'delayed', (select count(*)::int from public.tasks where status = 'delayed'),
    'projects', coalesce((
      select jsonb_agg(jsonb_build_object(
        'project_id', g.project_id,
        'total', g.total,
        'avg_percent', g.avg_percent,
        'open_late', g.open_late,
        'next_title', (
          select t.title
          from public.tasks t
          where t.project_id = g.project_id
            and t.status <> 'completed'
            and t.deadline is not null
          order by t.deadline
          limit 1
        )
      ))
      from (
        select
          project_id,
          count(*)::int as total,
          round(avg(coalesce(completion_percent, 0)))::int as avg_percent,
          bool_or(status <> 'completed' and deadline is not null and deadline < p_today) as open_late
        from public.tasks
        group by project_id
      ) g
    ), '[]'::jsonb),
    'overdue', (
      select jsonb_build_object('id', id, 'title', title)
      from public.tasks
      where status <> 'completed' and deadline is not null and deadline < p_today
      order by id
      limit 1
    ),
    'upcoming', (
      select jsonb_build_object('id', id, 'title', title)
      from public.tasks
      where status <> 'completed' and deadline is not null and deadline > p_today
      order by deadline, id
      limit 1
    )
  );
$$;

-- Dashboard materials tile: category count, item count, low stock, and stock value.
-- Reads the existing material_stock view, so the same permission rules apply.
create or replace function public.material_stock_summary()
returns jsonb
language sql
stable
security invoker
set search_path = public
as $$
  select jsonb_build_object(
    'items', count(*)::int,
    'categories', count(distinct category) filter (where category is not null and btrim(category) <> '')::int,
    'low_stock', count(*) filter (
      where active is distinct from false
        and coalesce(available_qty, 0) <= coalesce(minimum_qty, 0)
    )::int,
    'value', coalesce(sum(coalesce(available_qty, 0) * coalesce(unit_cost, 0)), 0)
  )
  from public.material_stock;
$$;

-- Finance: the sums, the owner-book figures, and the newest 40 rows of each kind per
-- project. The page still shows those 40; the counts stay the full totals.
create or replace function public.finance_board()
returns jsonb
language sql
stable
security invoker
set search_path = public
as $$
  select jsonb_build_object(
    'extra_by_project', coalesce((
      select jsonb_agg(jsonb_build_object('project_id', project_id, 'total', total))
      from (
        select project_id, sum(total) as total
        from public.expenses
        where daily_report_id is null
          and approval_status = 'approved'
          and description is distinct from 'Owner books'
        group by project_id
      ) s
    ), '[]'::jsonb),
    'books', coalesce((
      select jsonb_agg(jsonb_build_object('project_id', project_id, 'receipt_ref', receipt_ref))
      from (
        select distinct on (project_id) project_id, receipt_ref
        from public.expenses
        where description = 'Owner books' and daily_report_id is null
        order by project_id, created_at desc, id desc
      ) b
    ), '[]'::jsonb),
    'expense_counts', coalesce((
      select jsonb_agg(jsonb_build_object('project_id', project_id, 'n', n))
      from (
        select project_id, count(*)::int as n
        from public.expenses
        where description is distinct from 'Owner books'
        group by project_id
      ) c
    ), '[]'::jsonb),
    'receipt_counts', coalesce((
      select jsonb_agg(jsonb_build_object('project_id', project_id, 'n', n))
      from (
        select project_id, count(*)::int as n
        from public.client_receipts
        group by project_id
      ) c
    ), '[]'::jsonb),
    'paid_counts', coalesce((
      select jsonb_agg(jsonb_build_object('project_id', project_id, 'n', n))
      from (
        select project_id, count(*)::int as n
        from public.payment_requests
        where status = 'paid'
        group by project_id
      ) c
    ), '[]'::jsonb),
    'paid_totals', coalesce((
      select jsonb_agg(jsonb_build_object('project_id', project_id, 'total', total))
      from (
        select project_id, sum(coalesce(paid_amount, amount, 0)) as total
        from public.payment_requests
        where status = 'paid'
        group by project_id
      ) s
    ), '[]'::jsonb),
    'recent_expenses', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', id, 'expense_date', expense_date, 'category', category, 'total', total,
        'description', description, 'receipt_path', receipt_path, 'project_id', project_id,
        'approval_status', approval_status, 'daily_report_id', daily_report_id, 'created_at', created_at
      ))
      from (
        select id, expense_date, category, total, description, receipt_path, project_id, approval_status, daily_report_id, created_at
        from (
          select
            e.id, e.expense_date, e.category, e.total, e.description, e.receipt_path, e.project_id,
            e.approval_status, e.daily_report_id, e.created_at,
            row_number() over (partition by e.project_id order by e.created_at desc, e.id desc) as rn
          from public.expenses e
          where e.description is distinct from 'Owner books'
        ) ranked
        where rn <= 40
      ) picked
    ), '[]'::jsonb),
    'recent_receipts', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', id, 'received_on', received_on, 'total', total, 'method', method,
        'reference', reference, 'project_id', project_id, 'created_at', created_at
      ))
      from (
        select id, received_on, total, method, reference, project_id, created_at
        from (
          select
            r.id, r.received_on, r.total, r.method, r.reference, r.project_id, r.created_at,
            row_number() over (partition by r.project_id order by r.created_at desc, r.id desc) as rn
          from public.client_receipts r
        ) ranked
        where rn <= 40
      ) picked
    ), '[]'::jsonb),
    'recent_paid', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', id, 'code', code, 'title', title, 'amount', amount, 'paid_amount', paid_amount,
        'paid_on', paid_on, 'project_id', project_id, 'created_at', created_at, 'confirmed_at', confirmed_at
      ))
      from (
        select id, code, title, amount, paid_amount, paid_on, project_id, created_at, confirmed_at
        from (
          select
            p.id, p.code, p.title, p.amount, p.paid_amount, p.paid_on, p.project_id, p.created_at, p.confirmed_at,
            row_number() over (
              partition by p.project_id
              order by coalesce(p.confirmed_at, p.created_at) desc, p.id desc
            ) as rn
          from public.payment_requests p
          where p.status = 'paid'
        ) ranked
        where rn <= 40
      ) picked
    ), '[]'::jsonb)
  );
$$;

-- Reports: current task and snag counts. These are the live status mix, not rows
-- that fall inside the report dates (a task has no "happened on" date in that mix).
create or replace function public.task_status_counts(p_project uuid default null)
returns jsonb
language sql
stable
security invoker
set search_path = public
as $$
  select coalesce(jsonb_agg(jsonb_build_object('project_id', project_id, 'status', status, 'n', n)), '[]'::jsonb)
  from (
    select project_id, status, count(*)::int as n
    from public.tasks
    where p_project is null or project_id = p_project
    group by project_id, status
  ) s;
$$;

create or replace function public.snag_status_counts(p_project uuid default null)
returns jsonb
language sql
stable
security invoker
set search_path = public
as $$
  select coalesce(jsonb_agg(jsonb_build_object('project_id', project_id, 'status', status, 'n', n)), '[]'::jsonb)
  from (
    select project_id, status, count(*)::int as n
    from public.snags
    where p_project is null or project_id = p_project
    group by project_id, status
  ) s;
$$;

-- Allocation: issued and returned quantities, summed per project and material.
create or replace function public.material_issue_return_sums(p_project uuid default null)
returns table (project_id uuid, material_item_id uuid, issued numeric, returned numeric)
language sql
stable
security invoker
set search_path = public
as $$
  select
    t.project_id,
    t.material_item_id,
    coalesce(sum(t.quantity) filter (where t.kind = 'issue'), 0) as issued,
    coalesce(sum(t.quantity) filter (where t.kind = 'return'), 0) as returned
  from public.material_transactions t
  where t.project_id is not null
    and t.kind in ('issue', 'return')
    and (p_project is null or t.project_id = p_project)
  group by t.project_id, t.material_item_id;
$$;

-- Inventory: movement totals per material and kind, without each transaction row.
create or replace function public.material_item_movement_sums()
returns table (material_item_id uuid, kind text, quantity numeric)
language sql
stable
security invoker
set search_path = public
as $$
  select t.material_item_id, t.kind, sum(t.quantity) as quantity
  from public.material_transactions t
  group by t.material_item_id, t.kind;
$$;

revoke all on function public.studio_task_summary(date) from public;
revoke all on function public.material_stock_summary() from public;
revoke all on function public.finance_board() from public;
revoke all on function public.task_status_counts(uuid) from public;
revoke all on function public.snag_status_counts(uuid) from public;
revoke all on function public.material_issue_return_sums(uuid) from public;
revoke all on function public.material_item_movement_sums() from public;

grant execute on function public.studio_task_summary(date) to authenticated;
grant execute on function public.material_stock_summary() to authenticated;
grant execute on function public.finance_board() to authenticated;
grant execute on function public.task_status_counts(uuid) to authenticated;
grant execute on function public.snag_status_counts(uuid) to authenticated;
grant execute on function public.material_issue_return_sums(uuid) to authenticated;
grant execute on function public.material_item_movement_sums() to authenticated;
