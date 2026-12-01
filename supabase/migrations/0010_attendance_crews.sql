-- A site line can stand for one person or a whole trade.
-- headcount is how many people that line covers.
-- wage_scope 'each' means the entered rate is for one person and is multiplied by headcount.
-- wage_scope 'all' means the entered rate is already the total for the line.

alter table public.attendance
  add column if not exists headcount integer not null default 1,
  add column if not exists wage_scope text not null default 'each';

alter table public.attendance drop constraint if exists attendance_headcount_check;
alter table public.attendance
  add constraint attendance_headcount_check check (headcount >= 1 and headcount <= 500);

alter table public.attendance drop constraint if exists attendance_wage_scope_check;
alter table public.attendance
  add constraint attendance_wage_scope_check check (wage_scope in ('each', 'all'));

grant select (headcount, wage_scope) on public.attendance to authenticated;

create or replace function public.prepare_attendance()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  settings public.company_settings%rowtype;
  worked numeric := 0;
  worker_wage_type public.wage_type;
  worker_wage_rate numeric;
  people integer := greatest(coalesce(new.headcount, 1), 1);
begin
  if auth.uid() is not null then
    perform public.assert_report_editable(new.daily_report_id, new.edit_reason);
  end if;
  select * into settings from public.company_settings where id = 1;

  if new.wage_overridden and not public.is_admin() then
    raise exception 'Only an admin can override a wage';
  end if;

  if not new.wage_overridden then
    select w.wage_type, w.wage_rate
      into worker_wage_type, worker_wage_rate
    from public.workers w
    where w.id = new.worker_id;
    if worker_wage_type is null then
      raise exception 'Choose a saved worker';
    end if;
    new.wage_type := worker_wage_type;
    new.wage_rate := worker_wage_rate;
  end if;

  if new.status in ('absent', 'leave', 'sick_leave') then
    new.time_in := null;
    new.time_out := null;
    new.regular_hours := 0;
    new.overtime_hours := 0;
  elsif new.time_in is not null and new.time_out is not null then
    if new.time_out <= new.time_in then
      raise exception 'Check-out must be after check-in';
    end if;
    worked := extract(epoch from (new.time_out - new.time_in)) / 3600.0;
    new.regular_hours := round(least(worked, settings.standard_hours), 2);
    new.overtime_hours := round(greatest(worked - settings.standard_hours, 0), 2);
  end if;

  new.calculated_wage := public.calculate_wage(
    new.wage_type::text,
    new.wage_rate,
    new.status::text,
    new.regular_hours,
    new.overtime_hours,
    settings.standard_hours,
    settings.ot_multiplier
  );

  if coalesce(new.wage_scope, 'each') = 'each' then
    new.calculated_wage := round(new.calculated_wage * people, 2);
  end if;

  if not new.wage_overridden then
    new.final_wage := new.calculated_wage;
  end if;

  if tg_op = 'UPDATE' and (
    old.final_wage is distinct from new.final_wage
    or old.status is distinct from new.status
    or old.overtime_hours is distinct from new.overtime_hours
    or old.headcount is distinct from new.headcount
  ) then
    insert into public.record_revisions (project_id, record_type, record_id, before_value, after_value, reason, changed_by)
    values (
      new.project_id,
      'attendance',
      new.id,
      jsonb_build_object('status', old.status, 'final_wage', old.final_wage, 'overtime_hours', old.overtime_hours, 'headcount', old.headcount),
      jsonb_build_object('status', new.status, 'final_wage', new.final_wage, 'overtime_hours', new.overtime_hours, 'headcount', new.headcount),
      nullif(new.edit_reason, ''),
      auth.uid()
    );
  end if;

  new.edit_reason := null;
  new.updated_at := now();
  return new;
end;
$$;

drop view if exists public.attendance_for_user;
create view public.attendance_for_user
with (security_invoker = false, security_barrier = true) as
select
  a.id, a.daily_report_id, a.project_id, a.worker_id, a.work_date, a.status,
  a.time_in, a.time_out, a.regular_hours, a.overtime_hours, a.remarks, a.supervisor_note,
  a.headcount, a.wage_scope,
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

grant select on public.attendance_for_user to authenticated;
