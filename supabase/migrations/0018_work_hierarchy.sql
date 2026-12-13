-- Construction task hierarchy. No sample rows.
-- Project → work stage → activity → daily work item → site update.
-- Existing tasks and task_updates are left in place.

create table if not exists public.work_stages (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects (id) on delete cascade,
  title text not null,
  status public.task_status not null default 'pending',
  planned_days integer check (planned_days is null or planned_days >= 0),
  start_date date,
  due_date date,
  sort_order integer not null default 0,
  created_by uuid references public.profiles (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.work_activities (
  id uuid primary key default gen_random_uuid(),
  stage_id uuid not null references public.work_stages (id) on delete cascade,
  title text not null,
  assignee_id uuid references public.profiles (id),
  status public.task_status not null default 'pending',
  completion_percent integer not null default 0 check (completion_percent between 0 and 100),
  planned_days integer check (planned_days is null or planned_days >= 0),
  start_date date,
  due_date date,
  sort_order integer not null default 0,
  created_by uuid references public.profiles (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.daily_work_items (
  id uuid primary key default gen_random_uuid(),
  activity_id uuid not null references public.work_activities (id) on delete cascade,
  title text not null,
  assignee_id uuid references public.profiles (id),
  planned_date date,
  due_date date,
  status public.task_status not null default 'pending',
  quantity numeric(12, 2) check (quantity is null or quantity >= 0),
  unit text,
  description text,
  progress_percent integer not null default 0 check (progress_percent between 0 and 100),
  remarks text,
  sort_order integer not null default 0,
  created_by uuid references public.profiles (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.site_updates (
  id uuid primary key default gen_random_uuid(),
  item_id uuid not null references public.daily_work_items (id) on delete cascade,
  update_date date not null default current_date,
  title text not null,
  notes text,
  workers_count integer check (workers_count is null or workers_count >= 0),
  work_hours numeric(8, 2) check (work_hours is null or work_hours >= 0),
  created_by uuid references public.profiles (id),
  created_at timestamptz not null default now()
);

create index if not exists work_stages_project_idx on public.work_stages (project_id, sort_order);
create index if not exists work_activities_stage_idx on public.work_activities (stage_id, sort_order);
create index if not exists daily_work_items_activity_idx on public.daily_work_items (activity_id, sort_order);
create index if not exists site_updates_item_idx on public.site_updates (item_id, update_date desc);

alter table public.work_stages enable row level security;
alter table public.work_activities enable row level security;
alter table public.daily_work_items enable row level security;
alter table public.site_updates enable row level security;

drop policy if exists work_stages_select on public.work_stages;
drop policy if exists work_stages_insert on public.work_stages;
drop policy if exists work_stages_update on public.work_stages;
drop policy if exists work_stages_delete on public.work_stages;
create policy work_stages_select on public.work_stages for select to authenticated
  using (public.is_admin() or public.is_project_member(project_id));
create policy work_stages_insert on public.work_stages for insert to authenticated
  with check (public.is_admin() or public.member_flag(project_id, 'can_edit'));
create policy work_stages_update on public.work_stages for update to authenticated
  using (public.is_admin() or public.member_flag(project_id, 'can_edit'))
  with check (public.is_admin() or public.member_flag(project_id, 'can_edit'));
create policy work_stages_delete on public.work_stages for delete to authenticated
  using (public.is_admin() or public.member_flag(project_id, 'can_edit'));

drop policy if exists work_activities_select on public.work_activities;
drop policy if exists work_activities_write on public.work_activities;
create policy work_activities_select on public.work_activities for select to authenticated
  using (exists (
    select 1 from public.work_stages s
    where s.id = work_activities.stage_id
      and (public.is_admin() or public.is_project_member(s.project_id))
  ));
create policy work_activities_write on public.work_activities for all to authenticated
  using (exists (
    select 1 from public.work_stages s
    where s.id = work_activities.stage_id
      and (public.is_admin() or public.member_flag(s.project_id, 'can_edit'))
  ))
  with check (exists (
    select 1 from public.work_stages s
    where s.id = work_activities.stage_id
      and (public.is_admin() or public.member_flag(s.project_id, 'can_edit'))
  ));

drop policy if exists daily_work_items_select on public.daily_work_items;
drop policy if exists daily_work_items_write on public.daily_work_items;
create policy daily_work_items_select on public.daily_work_items for select to authenticated
  using (exists (
    select 1 from public.work_activities a
    join public.work_stages s on s.id = a.stage_id
    where a.id = daily_work_items.activity_id
      and (public.is_admin() or public.is_project_member(s.project_id))
  ));
create policy daily_work_items_write on public.daily_work_items for all to authenticated
  using (exists (
    select 1 from public.work_activities a
    join public.work_stages s on s.id = a.stage_id
    where a.id = daily_work_items.activity_id
      and (public.is_admin() or public.member_flag(s.project_id, 'can_edit'))
  ))
  with check (exists (
    select 1 from public.work_activities a
    join public.work_stages s on s.id = a.stage_id
    where a.id = daily_work_items.activity_id
      and (public.is_admin() or public.member_flag(s.project_id, 'can_edit'))
  ));

drop policy if exists site_updates_select on public.site_updates;
drop policy if exists site_updates_write on public.site_updates;
create policy site_updates_select on public.site_updates for select to authenticated
  using (exists (
    select 1 from public.daily_work_items i
    join public.work_activities a on a.id = i.activity_id
    join public.work_stages s on s.id = a.stage_id
    where i.id = site_updates.item_id
      and (public.is_admin() or public.is_project_member(s.project_id))
  ));
create policy site_updates_write on public.site_updates for all to authenticated
  using (exists (
    select 1 from public.daily_work_items i
    join public.work_activities a on a.id = i.activity_id
    join public.work_stages s on s.id = a.stage_id
    where i.id = site_updates.item_id
      and (public.is_admin() or public.member_flag(s.project_id, 'can_edit'))
  ))
  with check (exists (
    select 1 from public.daily_work_items i
    join public.work_activities a on a.id = i.activity_id
    join public.work_stages s on s.id = a.stage_id
    where i.id = site_updates.item_id
      and (public.is_admin() or public.member_flag(s.project_id, 'can_edit'))
  ));

grant select, insert, update, delete on public.work_stages to authenticated;
grant select, insert, update, delete on public.work_activities to authenticated;
grant select, insert, update, delete on public.daily_work_items to authenticated;
grant select, insert, update, delete on public.site_updates to authenticated;
