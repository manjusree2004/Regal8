-- Sick leave pays nothing and clears hours, same as other leave.
-- A supervisor on the project can set a site worker's rate. The attendance
-- trigger copies that rate onto the day unless an admin has overridden it.

create or replace function public.calculate_wage(
  p_wage_type text,
  p_rate numeric,
  p_status text,
  p_regular_hours numeric,
  p_overtime_hours numeric,
  p_standard_hours numeric,
  p_ot_multiplier numeric
) returns numeric
language plpgsql
stable
as $$
declare
  standard_hours numeric := greatest(coalesce(p_standard_hours, 8), 0.01);
  multiplier numeric := coalesce(p_ot_multiplier, 1.25);
  rate numeric := coalesce(p_rate, 0);
  regular_hours numeric := coalesce(p_regular_hours, 0);
  overtime_hours numeric := coalesce(p_overtime_hours, 0);
begin
  if p_status in ('absent', 'leave', 'sick_leave') then
    return 0;
  end if;
  if p_wage_type = 'fixed' then
    return round(rate, 2);
  end if;
  if p_wage_type = 'hourly' then
    return round((regular_hours * rate) + (overtime_hours * rate * multiplier), 2);
  end if;
  return round(
    (case when p_status = 'half_day' then rate / 2 else rate end)
    + (overtime_hours * (rate / standard_hours) * multiplier),
    2
  );
end;
$$;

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

  if not new.wage_overridden then
    new.final_wage := new.calculated_wage;
  end if;

  if tg_op = 'UPDATE' and (
    old.final_wage is distinct from new.final_wage
    or old.status is distinct from new.status
    or old.overtime_hours is distinct from new.overtime_hours
  ) then
    insert into public.record_revisions (project_id, record_type, record_id, before_value, after_value, reason, changed_by)
    values (
      new.project_id,
      'attendance',
      new.id,
      jsonb_build_object('status', old.status, 'final_wage', old.final_wage, 'overtime_hours', old.overtime_hours),
      jsonb_build_object('status', new.status, 'final_wage', new.final_wage, 'overtime_hours', new.overtime_hours),
      nullif(new.edit_reason, ''),
      auth.uid()
    );
  end if;

  new.edit_reason := null;
  new.updated_at := now();
  return new;
end;
$$;

drop policy if exists workers_project_editor on public.workers;
create policy workers_project_editor on public.workers
  for update to authenticated
  using (
    exists (
      select 1 from public.worker_projects wp
      where wp.worker_id = workers.id
        and public.member_flag(wp.project_id, 'can_edit')
    )
  )
  with check (
    exists (
      select 1 from public.worker_projects wp
      where wp.worker_id = workers.id
        and public.member_flag(wp.project_id, 'can_edit')
    )
  );
