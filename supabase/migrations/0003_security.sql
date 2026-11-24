-- Applied once in the Supabase SQL editor on 6 Nov 2026.
-- Do not run this file again. It records the security changes already made
-- on Regal-8 Production: tighter views, hidden wage columns, and no direct
-- calls to notify_user, log_activity, or material_balance from the API.

revoke execute on function public.notify_user(uuid, text, text, text, text, text) from public, anon, authenticated;
revoke execute on function public.log_activity(uuid, text, uuid, text, text) from public, anon, authenticated;
revoke execute on function public.material_balance(uuid, uuid) from public, anon;

create or replace function public.material_balance(item uuid, except_id uuid)
returns numeric
language sql
stable
security definer
set search_path = public
as $$
  select case
    when public.can_view_materials() then coalesce((
      select sum(public.material_signed_qty(kind, quantity))
      from public.material_transactions
      where material_item_id = item
        and (except_id is null or id <> except_id)
    ), 0)
    else null
  end
$$;

create or replace view public.material_stock
with (security_invoker = false, security_barrier = true) as
select
  i.id, i.code, i.name, i.category, i.unit, i.minimum_qty,
  i.storage_location, i.notes, i.active, i.project_id,
  case when public.can_see_material_money() then i.unit_cost else null end as unit_cost,
  case when public.can_see_suppliers() then i.supplier_id else null end as supplier_id,
  case when public.can_see_suppliers() then s.name else null end as supplier_name,
  public.material_balance(i.id, null) as available_qty
from public.material_items i
left join public.suppliers s on s.id = i.supplier_id
where public.can_view_materials()
  and (
    i.project_id is null
    or public.is_admin()
    or public.can_record_materials()
    or public.is_project_member(i.project_id)
  );

create or replace view public.material_ledger
with (security_invoker = false, security_barrier = true) as
select
  t.id, t.material_item_id, t.project_id, t.kind, t.quantity, t.txn_date,
  t.reference, t.notes, t.created_at,
  i.name as material_name, i.code as material_code, i.unit,
  p.name as project_name,
  case when public.can_see_material_money() then t.unit_cost else null end as unit_cost,
  case when public.can_see_material_money() then t.amount else null end as amount,
  case when public.can_see_suppliers() then sup.name else null end as supplier_name
from public.material_transactions t
join public.material_items i on i.id = t.material_item_id
left join public.projects p on p.id = t.project_id
left join public.suppliers sup on sup.id = t.supplier_id
where public.can_view_materials()
  and (
    t.project_id is null
    or public.is_admin()
    or public.can_record_materials()
    or public.is_project_member(t.project_id)
  );

create or replace view public.attendance_for_user
with (security_invoker = false, security_barrier = true) as
select
  a.id, a.daily_report_id, a.project_id, a.worker_id, a.work_date, a.status,
  a.time_in, a.time_out, a.regular_hours, a.overtime_hours, a.remarks,
  case
    when public.is_admin() or public.member_flag(a.project_id, 'can_view_wages')
      or (public.member_flag(a.project_id, 'can_view_own_attendance')
          and exists (select 1 from public.workers w where w.id = a.worker_id and w.user_id = auth.uid()))
    then a.wage_type else null
  end as wage_type,
  case
    when public.is_admin() or public.member_flag(a.project_id, 'can_view_wages')
      or (public.member_flag(a.project_id, 'can_view_own_attendance')
          and exists (select 1 from public.workers w where w.id = a.worker_id and w.user_id = auth.uid()))
    then a.wage_rate else null
  end as wage_rate,
  case
    when public.is_admin() or public.member_flag(a.project_id, 'can_view_wages')
      or (public.member_flag(a.project_id, 'can_view_own_attendance')
          and exists (select 1 from public.workers w where w.id = a.worker_id and w.user_id = auth.uid()))
    then a.final_wage else null
  end as final_wage
from public.attendance a
where public.is_admin() or public.is_project_member(a.project_id);

create or replace view public.project_money_summary
with (security_invoker = false, security_barrier = true) as
select
  p.id as project_id,
  coalesce((select sum(a.final_wage) from public.attendance a join public.daily_reports r on r.id = a.daily_report_id where a.project_id = p.id and r.status = 'approved'), 0) as labour_cost,
  coalesce((select sum(m.amount) from public.material_movements m join public.daily_reports r on r.id = m.daily_report_id where m.project_id = p.id and r.status = 'approved'), 0)
    + coalesce((select sum(t.amount) from public.material_transactions t where t.project_id = p.id and t.kind = 'issue'), 0) as material_cost,
  coalesce((select sum(u.rental_cost) from public.equipment_usage u join public.daily_reports r on r.id = u.daily_report_id where u.project_id = p.id and r.status = 'approved'), 0) as equipment_cost,
  coalesce((select sum(e.amount_net) from public.expenses e join public.daily_reports r on r.id = e.daily_report_id where e.project_id = p.id and r.status = 'approved'), 0) as other_cost,
  coalesce((select sum(e.vat_amount) from public.expenses e join public.daily_reports r on r.id = e.daily_report_id where e.project_id = p.id and r.status = 'approved'), 0) as expense_vat,
  coalesce((select sum(c.total) from public.client_receipts c where c.project_id = p.id), 0) as cash_in
from public.projects p
where public.is_admin() or public.member_flag(p.id, 'can_view_costs');

revoke select on public.attendance from authenticated;
grant select (
  id, daily_report_id, project_id, worker_id, work_date, status,
  time_in, time_out, regular_hours, overtime_hours, remarks, created_by, created_at, updated_at
) on public.attendance to authenticated;

revoke select on public.workers from authenticated;
grant select (
  id, code, full_name, phone, trade, status, user_id, notes, created_by, created_at, updated_at
) on public.workers to authenticated;

revoke select on public.material_movements from authenticated;
grant select (
  id, daily_report_id, project_id, material_item_id, opening_qty, received_qty,
  used_qty, closing_qty, delivery_date, delivery_ref, created_by, created_at
) on public.material_movements to authenticated;
