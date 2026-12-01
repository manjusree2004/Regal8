-- REGAL 8 core database. One company. Accounts, projects, daily operations, money, files, and history.
-- Run this once in the Supabase SQL editor. It does not create a second company.

create type public.user_role as enum ('admin', 'client_rep', 'supervisor', 'employee');
create type public.project_status as enum ('planning', 'active', 'on_hold', 'completed', 'archived');
create type public.task_status as enum ('pending', 'in_progress', 'completed', 'delayed');
create type public.task_priority as enum ('low', 'medium', 'high');
create type public.attendance_status as enum ('present', 'absent', 'leave', 'half_day');
create type public.wage_type as enum ('daily', 'hourly', 'fixed');
create type public.report_status as enum ('draft', 'submitted', 'under_review', 'approved', 'rejected', 'returned');
create type public.expense_category as enum ('transportation', 'fuel', 'food', 'tools', 'miscellaneous');
create type public.payment_method as enum ('cash', 'transfer', 'cheque');
create type public.equipment_ownership as enum ('owned', 'rented');
create type public.rental_unit as enum ('hour', 'day');
create type public.document_category as enum (
  'drawings', 'plans', 'interior', 'contracts', 'quotations', 'invoices',
  'bills', 'receipts', 'photographs', 'reports', 'people'
);

create table public.company_settings (
  id integer primary key default 1 check (id = 1),
  studio_name text not null default 'REGAL 8',
  currency text not null default 'AED',
  vat_rate numeric(6, 4) not null default 0.05 check (vat_rate >= 0 and vat_rate <= 1),
  standard_hours numeric(4, 2) not null default 8 check (standard_hours > 0 and standard_hours <= 24),
  ot_multiplier numeric(4, 2) not null default 1.25 check (ot_multiplier >= 1 and ot_multiplier <= 5),
  updated_at timestamptz not null default now()
);

insert into public.company_settings (id) values (1);

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  full_name text not null,
  email text,
  phone text,
  role public.user_role not null default 'employee',
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.clients (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  contact_name text,
  phone text,
  email text,
  address text,
  notes text,
  created_by uuid references public.profiles (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create sequence public.project_code_seq;
create sequence public.worker_code_seq;

create table public.projects (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  name text not null,
  client_id uuid not null references public.clients (id) on delete restrict,
  location text,
  site_address text,
  description text,
  start_date date,
  expected_completion date,
  completed_on date,
  status public.project_status not null default 'planning',
  budget numeric(14, 2) check (budget is null or budget >= 0),
  cover_path text,
  created_by uuid references public.profiles (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.project_members (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  assignment text not null check (assignment in ('supervisor', 'client_rep', 'employee')),
  can_view boolean not null default true,
  can_edit boolean not null default false,
  can_approve boolean not null default false,
  can_view_wages boolean not null default false,
  can_view_costs boolean not null default false,
  can_update_tasks boolean not null default false,
  can_view_own_attendance boolean not null default false,
  can_upload boolean not null default false,
  created_at timestamptz not null default now(),
  unique (project_id, user_id)
);

create table public.deadline_changes (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects (id) on delete cascade,
  previous_date date,
  new_date date,
  reason text not null,
  changed_by uuid references public.profiles (id),
  created_at timestamptz not null default now()
);

create table public.tasks (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects (id) on delete cascade,
  title text not null,
  description text,
  assignee_id uuid references public.profiles (id),
  priority public.task_priority not null default 'medium',
  start_date date,
  deadline date,
  status public.task_status not null default 'pending',
  completion_percent integer not null default 0 check (completion_percent between 0 and 100),
  remarks text,
  created_by uuid references public.profiles (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.task_updates (
  id uuid primary key default gen_random_uuid(),
  task_id uuid not null references public.tasks (id) on delete cascade,
  status public.task_status not null,
  completion_percent integer not null,
  remarks text,
  created_by uuid references public.profiles (id),
  created_at timestamptz not null default now()
);

create table public.workers (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  full_name text not null,
  phone text,
  trade text,
  wage_type public.wage_type not null default 'daily',
  wage_rate numeric(12, 2) not null default 0 check (wage_rate >= 0),
  status text not null default 'active' check (status in ('active', 'inactive')),
  user_id uuid unique references public.profiles (id),
  notes text,
  created_by uuid references public.profiles (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.worker_projects (
  worker_id uuid not null references public.workers (id) on delete cascade,
  project_id uuid not null references public.projects (id) on delete cascade,
  primary key (worker_id, project_id)
);

create table public.daily_reports (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects (id) on delete cascade,
  report_date date not null,
  status public.report_status not null default 'draft',
  delay_note text,
  next_day_plan text,
  submitted_by uuid references public.profiles (id),
  submitted_at timestamptz,
  reviewed_by uuid references public.profiles (id),
  reviewed_at timestamptz,
  review_note text,
  revised boolean not null default false,
  created_by uuid references public.profiles (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (project_id, report_date)
);

create table public.attendance (
  id uuid primary key default gen_random_uuid(),
  daily_report_id uuid not null references public.daily_reports (id) on delete cascade,
  project_id uuid not null references public.projects (id) on delete cascade,
  worker_id uuid not null references public.workers (id) on delete restrict,
  work_date date not null,
  status public.attendance_status not null,
  time_in time,
  time_out time,
  regular_hours numeric(6, 2) not null default 0 check (regular_hours >= 0),
  overtime_hours numeric(6, 2) not null default 0 check (overtime_hours >= 0),
  wage_type public.wage_type not null,
  wage_rate numeric(12, 2) not null check (wage_rate >= 0),
  calculated_wage numeric(12, 2) not null default 0,
  final_wage numeric(12, 2) not null default 0,
  wage_overridden boolean not null default false,
  edit_reason text,
  remarks text,
  created_by uuid references public.profiles (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (project_id, worker_id, work_date)
);

create table public.work_progress (
  id uuid primary key default gen_random_uuid(),
  daily_report_id uuid not null references public.daily_reports (id) on delete cascade,
  project_id uuid not null references public.projects (id) on delete cascade,
  task_id uuid references public.tasks (id) on delete set null,
  area text,
  activity text not null,
  work_completed text,
  completion_percent integer not null default 0 check (completion_percent between 0 and 100),
  issues text,
  remarks text,
  next_day_plan text,
  edit_reason text,
  created_by uuid references public.profiles (id),
  created_at timestamptz not null default now()
);

create table public.material_items (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects (id) on delete cascade,
  name text not null,
  category text,
  unit text not null,
  unit_cost numeric(12, 2) not null default 0 check (unit_cost >= 0),
  supplier text,
  minimum_qty numeric(12, 2) not null default 0 check (minimum_qty >= 0),
  created_by uuid references public.profiles (id),
  created_at timestamptz not null default now()
);

create table public.material_movements (
  id uuid primary key default gen_random_uuid(),
  daily_report_id uuid not null references public.daily_reports (id) on delete cascade,
  project_id uuid not null references public.projects (id) on delete cascade,
  material_item_id uuid not null references public.material_items (id) on delete restrict,
  opening_qty numeric(12, 2) not null default 0 check (opening_qty >= 0),
  received_qty numeric(12, 2) not null default 0 check (received_qty >= 0),
  used_qty numeric(12, 2) not null default 0 check (used_qty >= 0),
  closing_qty numeric(12, 2) generated always as (opening_qty + received_qty - used_qty) stored,
  unit_cost numeric(12, 2) not null default 0 check (unit_cost >= 0),
  amount numeric(14, 2) generated always as (round(used_qty * unit_cost, 2)) stored,
  supplier text,
  delivery_date date,
  delivery_ref text,
  edit_reason text,
  created_by uuid references public.profiles (id),
  created_at timestamptz not null default now(),
  check (opening_qty + received_qty >= used_qty)
);

create table public.equipment_items (
  id uuid primary key default gen_random_uuid(),
  project_id uuid references public.projects (id) on delete cascade,
  name text not null,
  category text,
  ownership public.equipment_ownership not null,
  provider text,
  purchase_price numeric(14, 2) check (purchase_price is null or purchase_price >= 0),
  rental_rate numeric(12, 2) not null default 0 check (rental_rate >= 0),
  rental_unit public.rental_unit not null default 'hour',
  created_by uuid references public.profiles (id),
  created_at timestamptz not null default now()
);

create table public.equipment_usage (
  id uuid primary key default gen_random_uuid(),
  daily_report_id uuid not null references public.daily_reports (id) on delete cascade,
  project_id uuid not null references public.projects (id) on delete cascade,
  equipment_item_id uuid not null references public.equipment_items (id) on delete restrict,
  site text,
  quantity numeric(12, 2) not null default 1 check (quantity > 0),
  duration numeric(12, 2) not null check (duration >= 0),
  rental_unit public.rental_unit not null,
  rate numeric(12, 2) not null check (rate >= 0),
  rental_start date,
  rental_end date,
  rental_cost numeric(14, 2) not null default 0,
  edit_reason text,
  created_by uuid references public.profiles (id),
  created_at timestamptz not null default now()
);

create table public.expenses (
  id uuid primary key default gen_random_uuid(),
  daily_report_id uuid references public.daily_reports (id) on delete cascade,
  project_id uuid not null references public.projects (id) on delete cascade,
  expense_date date not null,
  category public.expense_category not null,
  amount_net numeric(14, 2) not null check (amount_net >= 0),
  vat_applicable boolean not null default true,
  vat_rate numeric(6, 4) not null default 0.05,
  vat_amount numeric(14, 2) generated always as (
    case when vat_applicable then round(amount_net * vat_rate, 2) else 0 end
  ) stored,
  total numeric(14, 2) generated always as (
    amount_net + case when vat_applicable then round(amount_net * vat_rate, 2) else 0 end
  ) stored,
  description text,
  receipt_path text,
  receipt_ref text,
  submitted_by uuid references public.profiles (id),
  approval_status public.report_status not null default 'draft',
  edit_reason text,
  created_at timestamptz not null default now()
);

create table public.client_receipts (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects (id) on delete cascade,
  client_id uuid not null references public.clients (id) on delete restrict,
  received_on date not null,
  amount_net numeric(14, 2) not null check (amount_net >= 0),
  vat_applicable boolean not null default false,
  vat_rate numeric(6, 4) not null default 0.05,
  vat_amount numeric(14, 2) generated always as (
    case when vat_applicable then round(amount_net * vat_rate, 2) else 0 end
  ) stored,
  total numeric(14, 2) generated always as (
    amount_net + case when vat_applicable then round(amount_net * vat_rate, 2) else 0 end
  ) stored,
  method public.payment_method not null,
  reference text,
  note text,
  edit_reason text,
  created_by uuid references public.profiles (id),
  created_at timestamptz not null default now()
);

create table public.documents (
  id uuid primary key default gen_random_uuid(),
  project_id uuid references public.projects (id) on delete cascade,
  category public.document_category not null,
  title text not null,
  current_path text,
  version_number integer not null default 1,
  archived boolean not null default false,
  created_by uuid references public.profiles (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.document_versions (
  id uuid primary key default gen_random_uuid(),
  document_id uuid not null references public.documents (id) on delete cascade,
  version_number integer not null,
  file_path text not null,
  file_name text not null,
  note text,
  uploaded_by uuid references public.profiles (id),
  created_at timestamptz not null default now(),
  unique (document_id, version_number)
);

create table public.activity_events (
  id uuid primary key default gen_random_uuid(),
  project_id uuid references public.projects (id) on delete cascade,
  record_type text not null,
  record_id uuid,
  action text not null,
  actor_id uuid references public.profiles (id),
  note text,
  created_at timestamptz not null default now()
);

create table public.record_revisions (
  id uuid primary key default gen_random_uuid(),
  project_id uuid references public.projects (id) on delete cascade,
  record_type text not null,
  record_id uuid not null,
  before_value jsonb,
  after_value jsonb,
  reason text,
  changed_by uuid references public.profiles (id),
  created_at timestamptz not null default now()
);

create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  kind text not null,
  title text not null,
  body text,
  link text,
  dedupe_key text,
  read_at timestamptz,
  created_at timestamptz not null default now()
);

create unique index notifications_dedupe on public.notifications (user_id, dedupe_key) where dedupe_key is not null;
create index project_members_user_idx on public.project_members (user_id);
create index projects_client_idx on public.projects (client_id);
create index tasks_project_idx on public.tasks (project_id);
create index attendance_project_idx on public.attendance (project_id, work_date);
create index activity_project_idx on public.activity_events (project_id, created_at desc);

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
  if p_status in ('absent', 'leave') then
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

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and role = 'admin' and active = true
  );
$$;

create or replace function public.member_flag(target_project uuid, flag text)
returns boolean
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  allowed boolean := false;
begin
  select case flag
    when 'can_view' then pm.can_view
    when 'can_edit' then pm.can_edit
    when 'can_approve' then pm.can_approve
    when 'can_view_wages' then pm.can_view_wages
    when 'can_view_costs' then pm.can_view_costs
    when 'can_update_tasks' then pm.can_update_tasks
    when 'can_view_own_attendance' then pm.can_view_own_attendance
    when 'can_upload' then pm.can_upload
    else false
  end into allowed
  from public.project_members pm
  join public.profiles p on p.id = pm.user_id
  where pm.project_id = target_project
    and pm.user_id = auth.uid()
    and p.active = true;
  return coalesce(allowed, false);
end;
$$;

create or replace function public.is_project_member(target_project uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.member_flag(target_project, 'can_view');
$$;

create or replace function public.can_see_costs(target_project uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.is_admin() or public.member_flag(target_project, 'can_view_costs');
$$;

create or replace function public.log_activity(
  p_project uuid,
  p_type text,
  p_record uuid,
  p_action text,
  p_note text
) returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.activity_events (project_id, record_type, record_id, action, actor_id, note)
  values (p_project, p_type, p_record, p_action, auth.uid(), p_note);
end;
$$;

create or replace function public.notify_user(
  p_user uuid,
  p_kind text,
  p_title text,
  p_body text,
  p_link text,
  p_key text
) returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.notifications (user_id, kind, title, body, link, dedupe_key)
  values (p_user, p_kind, p_title, p_body, p_link, p_key)
  on conflict (user_id, dedupe_key) where dedupe_key is not null do nothing;
end;
$$;

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, full_name, email)
  values (
    new.id,
    coalesce(new.raw_user_meta_data ->> 'full_name', split_part(new.email, '@', 1), 'New user'),
    new.email
  );
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

create or replace function public.assign_project_code()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.code is null or btrim(new.code) = '' then
    new.code := 'PRJ-' || lpad(nextval('public.project_code_seq')::text, 3, '0');
  end if;
  return new;
end;
$$;

create trigger projects_code before insert on public.projects
  for each row execute function public.assign_project_code();

create or replace function public.assign_worker_code()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.code is null or btrim(new.code) = '' then
    new.code := 'WRK-' || lpad(nextval('public.worker_code_seq')::text, 3, '0');
  end if;
  return new;
end;
$$;

create trigger workers_code before insert on public.workers
  for each row execute function public.assign_worker_code();

create or replace function public.guard_profile_update()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is not null and not public.is_admin() then
    if new.role is distinct from old.role or new.active is distinct from old.active or new.id is distinct from old.id then
      raise exception 'Only an admin can change role or access';
    end if;
    if old.id is distinct from auth.uid() then
      raise exception 'You can only update your own profile';
    end if;
  end if;

  if old.role = 'admin' and (new.role is distinct from 'admin' or new.active = false) then
    if (
      select count(*) from public.profiles
      where role = 'admin' and active = true and id <> old.id
    ) = 0 then
      raise exception 'The last admin cannot be deactivated or demoted';
    end if;
  end if;

  new.updated_at := now();
  return new;
end;
$$;

create trigger profiles_guard before update on public.profiles
  for each row execute function public.guard_profile_update();

create or replace function public.track_deadline()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.expected_completion is distinct from old.expected_completion then
    insert into public.deadline_changes (project_id, previous_date, new_date, reason, changed_by)
    values (
      new.id,
      old.expected_completion,
      new.expected_completion,
      coalesce(nullif(current_setting('app.deadline_reason', true), ''), 'Deadline updated'),
      auth.uid()
    );
  end if;
  new.updated_at := now();
  return new;
end;
$$;

create trigger projects_deadline before update on public.projects
  for each row execute function public.track_deadline();

create or replace function public.guard_report_status()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    if tg_op = 'UPDATE' then
      new.updated_at := now();
    end if;
    return new;
  end if;

  if tg_op = 'INSERT' then
    if not (public.is_admin() or public.member_flag(new.project_id, 'can_edit')) then
      raise exception 'You cannot open a daily report for this project';
    end if;
    perform public.log_activity(new.project_id, 'daily_report', new.id, 'created', new.report_date::text);
    return new;
  end if;

  if new.status is distinct from old.status then
    if old.status in ('draft', 'returned') and new.status = 'submitted' then
      if not (public.is_admin() or public.member_flag(new.project_id, 'can_edit')) then
        raise exception 'You cannot submit this report';
      end if;
      if exists (
        select 1 from public.projects
        where id = new.project_id
          and expected_completion < new.report_date
          and status not in ('completed', 'archived')
      ) and coalesce(btrim(new.delay_note), '') = '' then
        raise exception 'Add a delay note before submitting an overdue project';
      end if;
      new.submitted_by := auth.uid();
      new.submitted_at := now();
      perform public.log_activity(new.project_id, 'daily_report', new.id, 'submitted', new.review_note);
    elsif old.status = 'submitted' and new.status = 'under_review' then
      if not (public.is_admin() or public.member_flag(new.project_id, 'can_approve')) then
        raise exception 'You cannot review this report';
      end if;
    elsif old.status in ('submitted', 'under_review') and new.status in ('approved', 'rejected', 'returned') then
      if not (public.is_admin() or public.member_flag(new.project_id, 'can_approve')) then
        raise exception 'You cannot decide this report';
      end if;
      new.reviewed_by := auth.uid();
      new.reviewed_at := now();
      perform public.log_activity(new.project_id, 'daily_report', new.id, new.status::text, new.review_note);
    elsif old.status = 'approved' and new.status = 'returned' and public.is_admin() then
      if coalesce(btrim(new.review_note), '') = '' then
        raise exception 'A reason is required to reopen an approved day';
      end if;
      new.revised := true;
      perform public.log_activity(new.project_id, 'daily_report', new.id, 'returned', new.review_note);
    else
      raise exception 'That status change is not allowed';
    end if;
  end if;

  if old.status not in ('draft', 'returned') and not public.is_admin() then
    raise exception 'This day is locked';
  end if;

  new.updated_at := now();
  return new;
end;
$$;

create trigger daily_reports_guard before insert or update on public.daily_reports
  for each row execute function public.guard_report_status();

create or replace function public.assert_report_editable(p_report uuid, p_reason text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  report public.daily_reports%rowtype;
begin
  select * into report from public.daily_reports where id = p_report;
  if report.id is null then
    raise exception 'Daily report not found';
  end if;
  if report.status in ('draft', 'returned') then
    if public.is_admin() or public.member_flag(report.project_id, 'can_edit') then
      return;
    end if;
    raise exception 'You cannot edit this day';
  end if;
  if public.is_admin() and coalesce(btrim(p_reason), '') <> '' then
    return;
  end if;
  raise exception 'This day is locked. An admin can change it with a reason.';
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
begin
  if auth.uid() is not null then
    perform public.assert_report_editable(new.daily_report_id, new.edit_reason);
  end if;
  select * into settings from public.company_settings where id = 1;

  if tg_op = 'UPDATE' and new.wage_overridden and not public.is_admin() then
    raise exception 'Only an admin can override a wage';
  end if;

  if new.status in ('absent', 'leave') then
    new.time_in := null;
    new.time_out := null;
    new.regular_hours := 0;
    new.overtime_hours := 0;
  elsif new.time_in is not null and new.time_out is not null then
    if new.time_out <= new.time_in then
      raise exception 'Check-out must be after check-in';
    end if;
    worked := extract(epoch from (new.time_out - new.time_in)) / 3600.0;
    if new.regular_hours + new.overtime_hours > worked + 0.05 then
      raise exception 'Hours cannot exceed the time on site';
    end if;
    if new.regular_hours = 0 and new.overtime_hours = 0 then
      new.regular_hours := least(worked, settings.standard_hours);
      new.overtime_hours := greatest(worked - settings.standard_hours, 0);
    end if;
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

create trigger attendance_prepare before insert or update on public.attendance
  for each row execute function public.prepare_attendance();

create or replace function public.prepare_equipment_usage()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  owned public.equipment_ownership;
begin
  if auth.uid() is not null then
    perform public.assert_report_editable(new.daily_report_id, new.edit_reason);
  end if;
  select ownership into owned from public.equipment_items where id = new.equipment_item_id;
  if owned = 'owned' then
    new.rental_cost := 0;
  else
    new.rental_cost := round(new.quantity * new.duration * new.rate, 2);
  end if;
  if tg_op = 'UPDATE' and old.rental_cost is distinct from new.rental_cost then
    insert into public.record_revisions (project_id, record_type, record_id, before_value, after_value, reason, changed_by)
    values (
      new.project_id, 'equipment_usage', new.id,
      jsonb_build_object('rental_cost', old.rental_cost),
      jsonb_build_object('rental_cost', new.rental_cost),
      nullif(new.edit_reason, ''), auth.uid()
    );
  end if;
  new.edit_reason := null;
  return new;
end;
$$;

create trigger equipment_usage_prepare before insert or update on public.equipment_usage
  for each row execute function public.prepare_equipment_usage();

create or replace function public.guard_movement()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  minimum_qty numeric;
  item_name text;
begin
  if auth.uid() is not null then
    perform public.assert_report_editable(new.daily_report_id, new.edit_reason);
  end if;
  if tg_op = 'UPDATE' and (
    old.used_qty is distinct from new.used_qty or old.received_qty is distinct from new.received_qty
  ) then
    insert into public.record_revisions (project_id, record_type, record_id, before_value, after_value, reason, changed_by)
    values (
      new.project_id, 'material_movement', new.id,
      jsonb_build_object('received', old.received_qty, 'used', old.used_qty),
      jsonb_build_object('received', new.received_qty, 'used', new.used_qty),
      nullif(new.edit_reason, ''), auth.uid()
    );
  end if;
  new.edit_reason := null;
  return new;
end;
$$;

create trigger movements_guard before insert or update on public.material_movements
  for each row execute function public.guard_movement();

create or replace function public.guard_progress()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is not null then
    perform public.assert_report_editable(new.daily_report_id, new.edit_reason);
  end if;
  new.edit_reason := null;
  return new;
end;
$$;

create trigger progress_guard before insert or update on public.work_progress
  for each row execute function public.guard_progress();

create or replace function public.guard_expense()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  report_status public.report_status;
begin
  if tg_op = 'UPDATE'
    and old.amount_net is not distinct from new.amount_net
    and old.category is not distinct from new.category
    and new.approval_status is distinct from old.approval_status then
    return new;
  end if;
  if auth.uid() is null then
    return new;
  end if;
  if new.daily_report_id is not null then
    perform public.assert_report_editable(new.daily_report_id, new.edit_reason);
    select status into report_status from public.daily_reports where id = new.daily_report_id;
    new.approval_status := report_status;
  elsif not public.is_admin() then
    raise exception 'Only an admin can record an expense outside a daily report';
  end if;
  if tg_op = 'UPDATE' and old.amount_net is distinct from new.amount_net then
    insert into public.record_revisions (project_id, record_type, record_id, before_value, after_value, reason, changed_by)
    values (
      new.project_id, 'expense', new.id,
      jsonb_build_object('amount_net', old.amount_net),
      jsonb_build_object('amount_net', new.amount_net),
      nullif(new.edit_reason, ''), auth.uid()
    );
  end if;
  new.edit_reason := null;
  return new;
end;
$$;

create trigger expenses_guard before insert or update on public.expenses
  for each row execute function public.guard_expense();

create or replace function public.sync_expense_status()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.status is distinct from old.status then
    update public.expenses set approval_status = new.status where daily_report_id = new.id;
  end if;
  return new;
end;
$$;

create trigger reports_sync_expenses after update of status on public.daily_reports
  for each row execute function public.sync_expense_status();

create or replace function public.record_task_insert()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.task_updates (task_id, status, completion_percent, remarks, created_by)
  values (new.id, new.status, new.completion_percent, new.remarks, auth.uid());
  if new.assignee_id is not null and auth.uid() is not null then
    perform public.notify_user(
      new.assignee_id, 'task', 'A task was assigned to you', new.title,
      '/projects/' || new.project_id || '/tasks', 'task-' || new.id::text
    );
  end if;
  return new;
end;
$$;

create trigger tasks_insert_history after insert on public.tasks
  for each row execute function public.record_task_insert();

create or replace function public.record_task_update()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    new.updated_at := now();
    return new;
  end if;

  if not public.is_admin() and not public.member_flag(new.project_id, 'can_edit') then
    if not (public.member_flag(new.project_id, 'can_update_tasks') and old.assignee_id = auth.uid()) then
      raise exception 'You cannot update this task';
    end if;
    if new.title is distinct from old.title
      or new.project_id is distinct from old.project_id
      or new.assignee_id is distinct from old.assignee_id
      or new.priority is distinct from old.priority
      or new.deadline is distinct from old.deadline then
      raise exception 'You can update the status, progress, and remarks only';
    end if;
  end if;

  if new.status is distinct from old.status
    or new.completion_percent is distinct from old.completion_percent
    or new.remarks is distinct from old.remarks then
    insert into public.task_updates (task_id, status, completion_percent, remarks, created_by)
    values (new.id, new.status, new.completion_percent, new.remarks, auth.uid());
  end if;
  new.updated_at := now();
  return new;
end;
$$;

create trigger tasks_history before update on public.tasks
  for each row execute function public.record_task_update();

create or replace function public.guard_notification_update()
returns trigger
language plpgsql
as $$
begin
  if new.user_id is distinct from old.user_id
    or new.title is distinct from old.title
    or new.body is distinct from old.body
    or new.kind is distinct from old.kind then
    raise exception 'Only the read mark can change';
  end if;
  return new;
end;
$$;

create trigger notifications_guard before update on public.notifications
  for each row execute function public.guard_notification_update();

create or replace view public.project_money_summary as
select
  p.id as project_id,
  coalesce((
    select sum(a.final_wage) from public.attendance a
    join public.daily_reports r on r.id = a.daily_report_id
    where a.project_id = p.id and r.status = 'approved'
  ), 0) as labour_cost,
  coalesce((
    select sum(m.amount) from public.material_movements m
    join public.daily_reports r on r.id = m.daily_report_id
    where m.project_id = p.id and r.status = 'approved'
  ), 0) as material_cost,
  coalesce((
    select sum(u.rental_cost) from public.equipment_usage u
    join public.daily_reports r on r.id = u.daily_report_id
    where u.project_id = p.id and r.status = 'approved'
  ), 0) as equipment_cost,
  coalesce((
    select sum(e.amount_net) from public.expenses e
    join public.daily_reports r on r.id = e.daily_report_id
    where e.project_id = p.id and r.status = 'approved'
  ), 0) as other_cost,
  coalesce((
    select sum(e.vat_amount) from public.expenses e
    join public.daily_reports r on r.id = e.daily_report_id
    where e.project_id = p.id and r.status = 'approved'
  ), 0) as expense_vat,
  coalesce((
    select sum(c.total) from public.client_receipts c where c.project_id = p.id
  ), 0) as cash_in
from public.projects p
where public.is_admin() or public.member_flag(p.id, 'can_view_costs');

create or replace view public.attendance_for_user as
select
  a.id, a.daily_report_id, a.project_id, a.worker_id, a.work_date, a.status,
  a.time_in, a.time_out, a.regular_hours, a.overtime_hours, a.remarks,
  case
    when public.is_admin()
      or public.member_flag(a.project_id, 'can_view_wages')
      or (
        public.member_flag(a.project_id, 'can_view_own_attendance')
        and exists (select 1 from public.workers w where w.id = a.worker_id and w.user_id = auth.uid())
      )
    then a.wage_type else null
  end as wage_type,
  case
    when public.is_admin()
      or public.member_flag(a.project_id, 'can_view_wages')
      or (
        public.member_flag(a.project_id, 'can_view_own_attendance')
        and exists (select 1 from public.workers w where w.id = a.worker_id and w.user_id = auth.uid())
      )
    then a.wage_rate else null
  end as wage_rate,
  case
    when public.is_admin()
      or public.member_flag(a.project_id, 'can_view_wages')
      or (
        public.member_flag(a.project_id, 'can_view_own_attendance')
        and exists (select 1 from public.workers w where w.id = a.worker_id and w.user_id = auth.uid())
      )
    then a.final_wage else null
  end as final_wage
from public.attendance a
where public.is_admin() or public.is_project_member(a.project_id);

alter table public.company_settings enable row level security;
alter table public.profiles enable row level security;
alter table public.clients enable row level security;
alter table public.projects enable row level security;
alter table public.project_members enable row level security;
alter table public.deadline_changes enable row level security;
alter table public.tasks enable row level security;
alter table public.task_updates enable row level security;
alter table public.workers enable row level security;
alter table public.worker_projects enable row level security;
alter table public.daily_reports enable row level security;
alter table public.attendance enable row level security;
alter table public.work_progress enable row level security;
alter table public.material_items enable row level security;
alter table public.material_movements enable row level security;
alter table public.equipment_items enable row level security;
alter table public.equipment_usage enable row level security;
alter table public.expenses enable row level security;
alter table public.client_receipts enable row level security;
alter table public.documents enable row level security;
alter table public.document_versions enable row level security;
alter table public.activity_events enable row level security;
alter table public.record_revisions enable row level security;
alter table public.notifications enable row level security;

grant usage on schema public to authenticated;
grant select, update on public.company_settings to authenticated;
grant select, update on public.profiles to authenticated;
grant select, insert, update, delete on public.clients to authenticated;
grant select, insert, update, delete on public.projects to authenticated;
grant select, insert, update, delete on public.project_members to authenticated;
grant select on public.deadline_changes to authenticated;
grant select, insert, update, delete on public.tasks to authenticated;
grant select on public.task_updates to authenticated;
grant select, insert, update, delete on public.workers to authenticated;
grant select, insert, delete on public.worker_projects to authenticated;
grant select, insert, update on public.daily_reports to authenticated;
grant select, insert, update, delete on public.attendance to authenticated;
grant select, insert, update, delete on public.work_progress to authenticated;
grant select, insert, update, delete on public.material_items to authenticated;
grant select, insert, update, delete on public.material_movements to authenticated;
grant select, insert, update, delete on public.equipment_items to authenticated;
grant select, insert, update, delete on public.equipment_usage to authenticated;
grant select, insert, update, delete on public.expenses to authenticated;
grant select, insert, update, delete on public.client_receipts to authenticated;
grant select, insert, update, delete on public.documents to authenticated;
grant select, insert on public.document_versions to authenticated;
grant select on public.activity_events to authenticated;
grant select on public.record_revisions to authenticated;
grant select, update on public.notifications to authenticated;
grant select on public.project_money_summary to authenticated;
grant select on public.attendance_for_user to authenticated;
grant usage, select on public.project_code_seq to authenticated;
grant usage, select on public.worker_code_seq to authenticated;
grant execute on function public.calculate_wage(text, numeric, text, numeric, numeric, numeric, numeric) to authenticated;

create policy settings_select on public.company_settings for select to authenticated using (true);
create policy settings_update on public.company_settings for update to authenticated
  using (public.is_admin()) with check (public.is_admin());

create policy profiles_select on public.profiles for select to authenticated
  using (id = auth.uid() or public.is_admin() or exists (
    select 1 from public.project_members mine
    join public.project_members theirs on theirs.project_id = mine.project_id
    where mine.user_id = auth.uid() and theirs.user_id = profiles.id
  ));
create policy profiles_update on public.profiles for update to authenticated
  using (id = auth.uid() or public.is_admin())
  with check (id = auth.uid() or public.is_admin());

create policy clients_select on public.clients for select to authenticated
  using (
    public.is_admin()
    or exists (
      select 1 from public.projects p
      where p.client_id = clients.id and public.is_project_member(p.id)
    )
  );
create policy clients_write on public.clients for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

create policy projects_select on public.projects for select to authenticated
  using (public.is_admin() or public.is_project_member(id));
create policy projects_write on public.projects for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

create policy members_select on public.project_members for select to authenticated
  using (public.is_admin() or public.is_project_member(project_id) or user_id = auth.uid());
create policy members_write on public.project_members for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

create policy deadlines_select on public.deadline_changes for select to authenticated
  using (public.is_admin() or public.is_project_member(project_id));

create policy tasks_select on public.tasks for select to authenticated
  using (public.is_admin() or public.is_project_member(project_id));
create policy tasks_insert on public.tasks for insert to authenticated
  with check (public.is_admin() or public.member_flag(project_id, 'can_edit'));
create policy tasks_update on public.tasks for update to authenticated
  using (
    public.is_admin()
    or public.member_flag(project_id, 'can_edit')
    or (assignee_id = auth.uid() and public.member_flag(project_id, 'can_update_tasks'))
  )
  with check (
    public.is_admin()
    or public.member_flag(project_id, 'can_edit')
    or (assignee_id = auth.uid() and public.member_flag(project_id, 'can_update_tasks'))
  );
create policy tasks_delete on public.tasks for delete to authenticated
  using (public.is_admin() or public.member_flag(project_id, 'can_edit'));

create policy task_updates_select on public.task_updates for select to authenticated
  using (exists (
    select 1 from public.tasks t
    where t.id = task_updates.task_id
      and (public.is_admin() or public.is_project_member(t.project_id))
  ));

create policy workers_select on public.workers for select to authenticated
  using (
    public.is_admin()
    or created_by = auth.uid()
    or user_id = auth.uid()
    or exists (
      select 1 from public.worker_projects wp
      where wp.worker_id = workers.id and public.is_project_member(wp.project_id)
    )
  );
create policy workers_write on public.workers for all to authenticated
  using (public.is_admin() or created_by = auth.uid())
  with check (public.is_admin() or created_by = auth.uid());

create policy worker_projects_select on public.worker_projects for select to authenticated
  using (public.is_admin() or public.is_project_member(project_id));
create policy worker_projects_write on public.worker_projects for all to authenticated
  using (public.is_admin() or public.member_flag(project_id, 'can_edit'))
  with check (public.is_admin() or public.member_flag(project_id, 'can_edit'));

create policy reports_select on public.daily_reports for select to authenticated
  using (public.is_admin() or public.is_project_member(project_id));
create policy reports_insert on public.daily_reports for insert to authenticated
  with check (public.is_admin() or public.member_flag(project_id, 'can_edit'));
create policy reports_update on public.daily_reports for update to authenticated
  using (
    public.is_admin()
    or public.member_flag(project_id, 'can_edit')
    or public.member_flag(project_id, 'can_approve')
  )
  with check (
    public.is_admin()
    or public.member_flag(project_id, 'can_edit')
    or public.member_flag(project_id, 'can_approve')
  );

create policy attendance_select on public.attendance for select to authenticated
  using (public.is_admin() or public.is_project_member(project_id));
create policy attendance_write on public.attendance for all to authenticated
  using (public.is_admin() or public.member_flag(project_id, 'can_edit'))
  with check (public.is_admin() or public.member_flag(project_id, 'can_edit'));

create policy progress_select on public.work_progress for select to authenticated
  using (public.is_admin() or public.is_project_member(project_id));
create policy progress_write on public.work_progress for all to authenticated
  using (public.is_admin() or public.member_flag(project_id, 'can_edit'))
  with check (public.is_admin() or public.member_flag(project_id, 'can_edit'));

create policy materials_select on public.material_items for select to authenticated
  using (public.is_admin() or public.is_project_member(project_id));
create policy materials_write on public.material_items for all to authenticated
  using (public.is_admin() or public.member_flag(project_id, 'can_edit'))
  with check (public.is_admin() or public.member_flag(project_id, 'can_edit'));

create policy movements_select on public.material_movements for select to authenticated
  using (public.is_admin() or public.is_project_member(project_id));
create policy movements_write on public.material_movements for all to authenticated
  using (public.is_admin() or public.member_flag(project_id, 'can_edit'))
  with check (public.is_admin() or public.member_flag(project_id, 'can_edit'));

create policy equipment_select on public.equipment_items for select to authenticated
  using (
    project_id is null
    or public.is_admin()
    or public.is_project_member(project_id)
  );
create policy equipment_write on public.equipment_items for all to authenticated
  using (public.is_admin() or (project_id is not null and public.member_flag(project_id, 'can_edit')))
  with check (public.is_admin() or (project_id is not null and public.member_flag(project_id, 'can_edit')));

create policy usage_select on public.equipment_usage for select to authenticated
  using (public.is_admin() or public.is_project_member(project_id));
create policy usage_write on public.equipment_usage for all to authenticated
  using (public.is_admin() or public.member_flag(project_id, 'can_edit'))
  with check (public.is_admin() or public.member_flag(project_id, 'can_edit'));

create policy expenses_select on public.expenses for select to authenticated
  using (public.can_see_costs(project_id));
create policy expenses_write on public.expenses for all to authenticated
  using (public.is_admin() or public.member_flag(project_id, 'can_edit'))
  with check (public.is_admin() or public.member_flag(project_id, 'can_edit'));

create policy receipts_select on public.client_receipts for select to authenticated
  using (public.can_see_costs(project_id));
create policy receipts_write on public.client_receipts for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

create policy documents_select on public.documents for select to authenticated
  using (
    public.is_admin()
    or (project_id is not null and public.is_project_member(project_id))
  );
create policy documents_write on public.documents for all to authenticated
  using (
    public.is_admin()
    or (project_id is not null and (public.member_flag(project_id, 'can_upload') or public.member_flag(project_id, 'can_edit')))
  )
  with check (
    public.is_admin()
    or (project_id is not null and (public.member_flag(project_id, 'can_upload') or public.member_flag(project_id, 'can_edit')))
  );

create policy versions_select on public.document_versions for select to authenticated
  using (exists (
    select 1 from public.documents d
    where d.id = document_versions.document_id
      and (public.is_admin() or (d.project_id is not null and public.is_project_member(d.project_id)))
  ));
create policy versions_insert on public.document_versions for insert to authenticated
  with check (exists (
    select 1 from public.documents d
    where d.id = document_versions.document_id
      and (
        public.is_admin()
        or public.member_flag(d.project_id, 'can_upload')
        or public.member_flag(d.project_id, 'can_edit')
      )
  ));

create policy activity_select on public.activity_events for select to authenticated
  using (
    public.is_admin()
    or (project_id is not null and public.is_project_member(project_id))
    or actor_id = auth.uid()
  );

create policy revisions_select on public.record_revisions for select to authenticated
  using (
    public.is_admin()
    or (project_id is not null and public.member_flag(project_id, 'can_view_costs'))
  );

create policy notifications_select on public.notifications for select to authenticated
  using (user_id = auth.uid() or public.is_admin());
create policy notifications_update on public.notifications for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
