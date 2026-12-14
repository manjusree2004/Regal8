-- Speed with large data. Same answers, fewer function calls.
-- Before: the row-security rules and the material views called permission functions
-- (is_admin, member_flag, can_view_materials, ...) once for EVERY row read, and the stock view
-- summed every item's history separately. With thousands of rows that made Finance and
-- Materials take seconds. Now each check runs once per query: the person's own project ids are
-- read once and rows are matched against that list, and stock is summed in one pass.
-- Who can see what does not change (scripts/check-speed-at-volume.mjs compares the answers).

-- The projects where the signed-in, active person has the given flag. Same test as
-- member_flag(project, flag), but for all projects at once.
create or replace function public.my_project_ids(flag text)
returns setof uuid
language sql
stable
security definer
set search_path = public
as $$
  select pm.project_id
  from public.project_members pm
  join public.profiles p on p.id = pm.user_id
  where pm.user_id = auth.uid()
    and p.active = true
    and case flag
      when 'can_view' then pm.can_view
      when 'can_edit' then pm.can_edit
      when 'can_approve' then pm.can_approve
      when 'can_view_wages' then pm.can_view_wages
      when 'can_view_costs' then pm.can_view_costs
      when 'can_update_tasks' then pm.can_update_tasks
      when 'can_view_own_attendance' then pm.can_view_own_attendance
      when 'can_upload' then pm.can_upload
      else false
    end;
$$;

-- Row rules on the tables that grow every day. "(select f())" is worked out once per query.
drop policy if exists expenses_select on public.expenses;
create policy expenses_select on public.expenses for select to authenticated
  using ((select public.is_admin()) or project_id in (select public.my_project_ids('can_view_costs')));
drop policy if exists expenses_write on public.expenses;
create policy expenses_write on public.expenses for all to authenticated
  using ((select public.is_admin()) or project_id in (select public.my_project_ids('can_edit')))
  with check ((select public.is_admin()) or project_id in (select public.my_project_ids('can_edit')));

drop policy if exists receipts_select on public.client_receipts;
create policy receipts_select on public.client_receipts for select to authenticated
  using ((select public.is_admin()) or project_id in (select public.my_project_ids('can_view_costs')));

drop policy if exists tasks_select on public.tasks;
create policy tasks_select on public.tasks for select to authenticated
  using ((select public.is_admin()) or project_id in (select public.my_project_ids('can_view')));

drop policy if exists attendance_select on public.attendance;
create policy attendance_select on public.attendance for select to authenticated
  using ((select public.is_admin()) or project_id in (select public.my_project_ids('can_view')));
drop policy if exists attendance_write on public.attendance;
create policy attendance_write on public.attendance for all to authenticated
  using ((select public.is_admin()) or project_id in (select public.my_project_ids('can_edit')))
  with check ((select public.is_admin()) or project_id in (select public.my_project_ids('can_edit')));

drop policy if exists reports_select on public.daily_reports;
create policy reports_select on public.daily_reports for select to authenticated
  using ((select public.is_admin()) or project_id in (select public.my_project_ids('can_view')));

drop policy if exists material_txn_select on public.material_transactions;
create policy material_txn_select on public.material_transactions for select to authenticated
  using ((select public.can_view_materials()));

-- Stock list: permission checks once, balances summed in one pass (was one sum per item).
create or replace view public.material_stock
with (security_invoker = false, security_barrier = true) as
with me as materialized (
  select
    public.can_view_materials() as view_ok,
    public.can_see_material_money() as money_ok,
    public.can_see_suppliers() as suppliers_ok,
    public.is_admin() or public.can_record_materials() as all_projects
),
balance as (
  select t.material_item_id, sum(public.material_signed_qty(t.kind, t.quantity)) as qty
  from public.material_transactions t
  group by t.material_item_id
)
select
  i.id, i.code, i.name, i.category, i.unit, i.minimum_qty,
  i.storage_location, i.notes, i.specification, i.active, i.project_id,
  case when me.money_ok then i.unit_cost else null end as unit_cost,
  case when me.suppliers_ok then i.supplier_id else null end as supplier_id,
  case when me.suppliers_ok then s.name else null end as supplier_name,
  coalesce(b.qty, 0)::numeric as available_qty
from public.material_items i
cross join me
left join public.suppliers s on s.id = i.supplier_id
left join balance b on b.material_item_id = i.id
where me.view_ok
  and (
    i.project_id is null
    or me.all_projects
    or i.project_id in (select public.my_project_ids('can_view'))
  );

-- Stock history: permission checks once per query instead of per row.
create or replace view public.material_ledger
with (security_invoker = false, security_barrier = true) as
with me as materialized (
  select
    public.can_view_materials() as view_ok,
    public.can_see_material_money() as money_ok,
    public.can_see_suppliers() as suppliers_ok,
    public.is_admin() or public.can_record_materials() as all_projects
)
select
  t.id, t.material_item_id, t.project_id, t.kind, t.quantity, t.txn_date,
  t.reference, t.notes, t.created_at, t.created_by,
  i.name as material_name, i.code as material_code, i.unit,
  p.name as project_name,
  actor.full_name as actor_name,
  case when me.money_ok then t.unit_cost else null end as unit_cost,
  case when me.money_ok then t.amount else null end as amount,
  case when me.suppliers_ok then sup.name else null end as supplier_name
from public.material_transactions t
cross join me
join public.material_items i on i.id = t.material_item_id
left join public.projects p on p.id = t.project_id
left join public.suppliers sup on sup.id = t.supplier_id
left join public.profiles actor on actor.id = t.created_by
where me.view_ok
  and (
    t.project_id is null
    or me.all_projects
    or t.project_id in (select public.my_project_ids('can_view'))
  );

-- Indexes for the newest-first lists.
create index if not exists material_transactions_date_idx on public.material_transactions (txn_date desc);
create index if not exists expenses_created_idx on public.expenses (created_at desc);
create index if not exists expenses_report_idx on public.expenses (daily_report_id);
create index if not exists attendance_report_idx on public.attendance (daily_report_id);

-- Projects page: the counts on each card, worked out in the database instead of downloading
-- every task, stock move, member, expense and receipt. Runs with the caller's own rights, so
-- each person counts only the rows they could read before.
create or replace function public.project_card_counts()
returns table (project_id uuid, tasks_total integer, tasks_done integer, material_issues integer, people integer, finance_rows integer)
language sql
stable
security invoker
set search_path = public
as $$
  select
    p.id,
    (select count(*)::integer from public.tasks t where t.project_id = p.id),
    (select count(*)::integer from public.tasks t where t.project_id = p.id and t.status = 'completed'),
    (select count(*)::integer from public.material_ledger l where l.project_id = p.id and l.kind = 'issue'),
    (select count(*)::integer from public.project_members m where m.project_id = p.id),
    (select count(*)::integer from public.expenses e where e.project_id = p.id and e.description is distinct from 'Owner books')
      + (select count(*)::integer from public.client_receipts c where c.project_id = p.id)
  from public.projects p;
$$;
grant execute on function public.project_card_counts() to authenticated;
