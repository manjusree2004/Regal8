-- Phase 1 foundation: organisation, flexible permissions, and application settings.
-- Run once in the Supabase SQL editor. Safe to run again.
-- Does not insert departments, designations, permission rows, or setting values.
-- Does not change existing profile rows, roles, or row-level security on current tables.

do $$ begin
  create type public.permission_capability as enum ('view', 'create', 'edit', 'delete', 'approve', 'manage');
exception when duplicate_object then null;
end $$;

do $$ begin
  create type public.setting_data_type as enum ('text', 'number', 'boolean', 'json');
exception when duplicate_object then null;
end $$;

create table if not exists public.departments (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  active boolean not null default true,
  created_by uuid references public.profiles (id) on delete set null,
  updated_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint departments_name_chk check (char_length(btrim(name)) between 1 and 80)
);

create table if not exists public.designations (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  active boolean not null default true,
  created_by uuid references public.profiles (id) on delete set null,
  updated_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint designations_name_chk check (char_length(btrim(name)) between 1 and 80)
);

create unique index if not exists departments_name_lower_idx on public.departments (lower(btrim(name)));
create unique index if not exists designations_name_lower_idx on public.designations (lower(btrim(name)));

alter table public.profiles
  add column if not exists employee_code text,
  add column if not exists department_id uuid,
  add column if not exists designation_id uuid,
  add column if not exists reports_to uuid,
  add column if not exists updated_by uuid;

do $$ begin
  alter table public.profiles
    add constraint profiles_department_id_fkey
    foreign key (department_id) references public.departments (id) on delete set null;
exception when duplicate_object then null;
end $$;

do $$ begin
  alter table public.profiles
    add constraint profiles_designation_id_fkey
    foreign key (designation_id) references public.designations (id) on delete set null;
exception when duplicate_object then null;
end $$;

do $$ begin
  alter table public.profiles
    add constraint profiles_reports_to_fkey
    foreign key (reports_to) references public.profiles (id) on delete set null;
exception when duplicate_object then null;
end $$;

do $$ begin
  alter table public.profiles
    add constraint profiles_updated_by_fkey
    foreign key (updated_by) references public.profiles (id) on delete set null;
exception when duplicate_object then null;
end $$;

alter table public.profiles drop constraint if exists profiles_employee_code_len;
alter table public.profiles
  add constraint profiles_employee_code_len
  check (employee_code is null or char_length(btrim(employee_code)) between 1 and 40);

create unique index if not exists profiles_employee_code_uidx
  on public.profiles (lower(btrim(employee_code)))
  where employee_code is not null and btrim(employee_code) <> '';

create index if not exists profiles_department_idx on public.profiles (department_id);
create index if not exists profiles_designation_idx on public.profiles (designation_id);
create index if not exists profiles_reports_to_idx on public.profiles (reports_to);

create table if not exists public.permission_definitions (
  id uuid primary key default gen_random_uuid(),
  module_key text not null,
  capability public.permission_capability not null,
  label text not null,
  description text,
  active boolean not null default true,
  created_by uuid references public.profiles (id) on delete set null,
  updated_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint permission_definitions_module_chk check (module_key ~ '^[a-z][a-z0-9_]{1,40}$'),
  constraint permission_definitions_label_chk check (char_length(btrim(label)) between 1 and 80)
);

create unique index if not exists permission_definitions_module_capability_uidx
  on public.permission_definitions (module_key, capability);

create table if not exists public.role_permission_grants (
  id uuid primary key default gen_random_uuid(),
  role public.user_role not null,
  permission_id uuid not null references public.permission_definitions (id) on delete cascade,
  granted boolean not null default true,
  updated_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (role, permission_id)
);

create index if not exists role_permission_grants_role_idx on public.role_permission_grants (role);

create table if not exists public.app_settings (
  id uuid primary key default gen_random_uuid(),
  setting_key text not null,
  setting_value text not null,
  description text,
  data_type public.setting_data_type not null,
  active boolean not null default true,
  updated_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint app_settings_key_chk check (setting_key ~ '^[a-z][a-z0-9_]{1,48}$'),
  constraint app_settings_secret_chk check (setting_key !~* '(secret|password|passwd|token|api_key|apikey|service_role|credential)'),
  constraint app_settings_value_chk check (char_length(setting_value) between 1 and 4000),
  constraint app_settings_description_chk check (description is null or char_length(description) <= 300)
);

create unique index if not exists app_settings_key_uidx on public.app_settings (setting_key);

create table if not exists public.configuration_history (
  id uuid primary key default gen_random_uuid(),
  kind text not null,
  record_key text not null,
  action text not null,
  summary text not null,
  previous_value text,
  new_value text,
  actor_id uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  constraint configuration_history_kind_chk check (kind in ('user', 'department', 'designation', 'setting', 'permission', 'grant')),
  constraint configuration_history_action_chk check (action in ('created', 'updated', 'activated', 'deactivated', 'removed'))
);

create index if not exists configuration_history_created_idx on public.configuration_history (created_at desc);
create index if not exists configuration_history_kind_idx on public.configuration_history (kind, created_at desc);

create or replace function public.guard_profile_update()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  cursor_id uuid;
  next_id uuid;
  steps integer;
begin
  if new.employee_code is not null then
    new.employee_code := nullif(btrim(new.employee_code), '');
  end if;

  if auth.uid() is not null and not public.is_admin() then
    if new.role is distinct from old.role or new.active is distinct from old.active or new.id is distinct from old.id then
      raise exception 'Only an admin can change role or access';
    end if;
    if new.employee_code is distinct from old.employee_code
      or new.department_id is distinct from old.department_id
      or new.designation_id is distinct from old.designation_id
      or new.reports_to is distinct from old.reports_to
      or new.updated_by is distinct from old.updated_by then
      raise exception 'Only an admin can change organisation details';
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

  if new.reports_to is not null then
    if new.reports_to = new.id then
      raise exception 'A person cannot report to themselves';
    end if;
    cursor_id := new.reports_to;
    steps := 0;
    while cursor_id is not null and steps < 30 loop
      if cursor_id = new.id then
        raise exception 'That reporting line would loop';
      end if;
      select p.reports_to into next_id from public.profiles p where p.id = cursor_id;
      cursor_id := next_id;
      steps := steps + 1;
    end loop;
    if cursor_id is not null then
      raise exception 'That reporting line is too long to check';
    end if;
  end if;

  new.updated_at := now();
  if auth.uid() is not null then
    new.updated_by := auth.uid();
  end if;
  return new;
end;
$$;

drop trigger if exists profiles_guard on public.profiles;
create trigger profiles_guard
  before update on public.profiles
  for each row execute function public.guard_profile_update();

create or replace function public.touch_org_row()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if tg_table_name in ('departments', 'designations') then
    new.name := btrim(new.name);
  elsif tg_table_name = 'app_settings' then
    new.setting_key := lower(btrim(new.setting_key));
  elsif tg_table_name = 'permission_definitions' then
    new.module_key := lower(btrim(new.module_key));
    new.label := btrim(new.label);
  end if;
  new.updated_at := now();
  if auth.uid() is not null then
    new.updated_by := auth.uid();
  end if;
  return new;
end;
$$;

drop trigger if exists departments_touch on public.departments;
create trigger departments_touch before insert or update on public.departments
  for each row execute function public.touch_org_row();

drop trigger if exists designations_touch on public.designations;
create trigger designations_touch before insert or update on public.designations
  for each row execute function public.touch_org_row();

drop trigger if exists app_settings_touch on public.app_settings;
create trigger app_settings_touch before insert or update on public.app_settings
  for each row execute function public.touch_org_row();

drop trigger if exists permission_definitions_touch on public.permission_definitions;
create trigger permission_definitions_touch before insert or update on public.permission_definitions
  for each row execute function public.touch_org_row();

drop trigger if exists role_permission_grants_touch on public.role_permission_grants;
create trigger role_permission_grants_touch before insert or update on public.role_permission_grants
  for each row execute function public.touch_org_row();

create or replace function public.log_profile_configuration()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  actor uuid := coalesce(auth.uid(), new.updated_by);
  changes text[] := array[]::text[];
begin
  if tg_op = 'INSERT' then
    insert into public.configuration_history (kind, record_key, action, summary, new_value, actor_id)
    values ('user', new.id::text, 'created', new.full_name, case when new.active then 'active' else 'inactive' end, actor);
    return new;
  end if;

  if new.full_name is distinct from old.full_name then changes := changes || array['name']; end if;
  if new.email is distinct from old.email then changes := changes || array['email']; end if;
  if new.phone is distinct from old.phone then changes := changes || array['phone']; end if;
  if new.employee_code is distinct from old.employee_code then changes := changes || array['employee id']; end if;
  if new.department_id is distinct from old.department_id then changes := changes || array['department']; end if;
  if new.designation_id is distinct from old.designation_id then changes := changes || array['designation']; end if;
  if new.reports_to is distinct from old.reports_to then changes := changes || array['reports to']; end if;
  if new.active is distinct from old.active then changes := changes || array['account status']; end if;
  if new.role is distinct from old.role then changes := changes || array['role']; end if;
  if cardinality(changes) = 0 then
    return new;
  end if;

  insert into public.configuration_history (kind, record_key, action, summary, previous_value, new_value, actor_id)
  values (
    'user',
    new.id::text,
    'updated',
    new.full_name || ': ' || array_to_string(changes, ', '),
    case when new.active is distinct from old.active then case when old.active then 'active' else 'inactive' end else null end,
    case when new.active is distinct from old.active then case when new.active then 'active' else 'inactive' end else null end,
    actor
  );
  return new;
end;
$$;

drop trigger if exists profiles_configuration_history on public.profiles;
create trigger profiles_configuration_history
  after insert or update on public.profiles
  for each row execute function public.log_profile_configuration();

create or replace function public.log_catalogue_configuration()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  kind text := case when tg_table_name = 'departments' then 'department' else 'designation' end;
  actor uuid := coalesce(auth.uid(), new.updated_by);
begin
  if tg_op = 'INSERT' then
    insert into public.configuration_history (kind, record_key, action, summary, new_value, actor_id)
    values (kind, new.id::text, 'created', new.name, case when new.active then 'active' else 'inactive' end, actor);
    return new;
  end if;
  if new.name is not distinct from old.name and new.active is not distinct from old.active then
    return new;
  end if;
  insert into public.configuration_history (kind, record_key, action, summary, previous_value, new_value, actor_id)
  values (
    kind,
    new.id::text,
    case
      when new.active is distinct from old.active and new.name is not distinct from old.name
        then case when new.active then 'activated' else 'deactivated' end
      else 'updated'
    end,
    new.name,
    old.name || ' · ' || case when old.active then 'active' else 'inactive' end,
    new.name || ' · ' || case when new.active then 'active' else 'inactive' end,
    actor
  );
  return new;
end;
$$;

drop trigger if exists departments_configuration_history on public.departments;
create trigger departments_configuration_history
  after insert or update on public.departments
  for each row execute function public.log_catalogue_configuration();

drop trigger if exists designations_configuration_history on public.designations;
create trigger designations_configuration_history
  after insert or update on public.designations
  for each row execute function public.log_catalogue_configuration();

create or replace function public.log_app_setting_configuration()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  actor uuid := coalesce(auth.uid(), new.updated_by);
begin
  if tg_op = 'UPDATE'
    and new.setting_key is not distinct from old.setting_key
    and new.setting_value is not distinct from old.setting_value
    and new.description is not distinct from old.description
    and new.data_type is not distinct from old.data_type
    and new.active is not distinct from old.active then
    return new;
  end if;
  insert into public.configuration_history (kind, record_key, action, summary, previous_value, new_value, actor_id)
  values (
    'setting',
    coalesce(new.id::text, old.id::text),
    case
      when tg_op = 'INSERT' then 'created'
      when new.active is distinct from old.active and new.active then 'activated'
      when new.active is distinct from old.active and not new.active then 'deactivated'
      else 'updated'
    end,
    new.setting_key,
    case when tg_op = 'UPDATE' then old.setting_value else null end,
    new.setting_value,
    actor
  );
  return new;
end;
$$;

drop trigger if exists app_settings_configuration_history on public.app_settings;
create trigger app_settings_configuration_history
  after insert or update on public.app_settings
  for each row execute function public.log_app_setting_configuration();

create or replace function public.log_permission_configuration()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  actor uuid := coalesce(auth.uid(), new.updated_by);
begin
  if tg_op = 'UPDATE'
    and new.module_key is not distinct from old.module_key
    and new.capability is not distinct from old.capability
    and new.label is not distinct from old.label
    and new.description is not distinct from old.description
    and new.active is not distinct from old.active then
    return new;
  end if;
  insert into public.configuration_history (kind, record_key, action, summary, previous_value, new_value, actor_id)
  values (
    'permission',
    new.id::text,
    case
      when tg_op = 'INSERT' then 'created'
      when new.active is distinct from old.active and new.active then 'activated'
      when new.active is distinct from old.active and not new.active then 'deactivated'
      else 'updated'
    end,
    new.module_key || ' · ' || new.capability::text,
    case when tg_op = 'UPDATE' then old.label else null end,
    new.label,
    actor
  );
  return new;
end;
$$;

drop trigger if exists permission_definitions_configuration_history on public.permission_definitions;
create trigger permission_definitions_configuration_history
  after insert or update on public.permission_definitions
  for each row execute function public.log_permission_configuration();

create or replace function public.log_grant_configuration()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  row public.role_permission_grants := case when tg_op = 'DELETE' then old else new end;
  actor uuid := coalesce(auth.uid(), row.updated_by);
begin
  insert into public.configuration_history (kind, record_key, action, summary, new_value, actor_id)
  values (
    'grant',
    row.role::text || ':' || row.permission_id::text,
    case when tg_op = 'DELETE' then 'removed' else 'created' end,
    row.role::text,
    case when tg_op = 'DELETE' then 'removed' else 'granted' end,
    actor
  );
  if tg_op = 'DELETE' then
    return old;
  end if;
  return new;
end;
$$;

drop trigger if exists role_permission_grants_configuration_history on public.role_permission_grants;
create trigger role_permission_grants_configuration_history
  after insert or delete on public.role_permission_grants
  for each row execute function public.log_grant_configuration();

create or replace function public.list_studio_roles()
returns setof text
language sql
stable
security definer
set search_path = public
as $$
  select e.enumlabel::text
  from pg_enum e
  join pg_type t on t.oid = e.enumtypid
  join pg_namespace n on n.oid = t.typnamespace
  where n.nspname = 'public' and t.typname = 'user_role'
  order by e.enumsortorder;
$$;

create or replace function public.list_permission_capabilities()
returns setof text
language sql
stable
security definer
set search_path = public
as $$
  select e.enumlabel::text
  from pg_enum e
  join pg_type t on t.oid = e.enumtypid
  join pg_namespace n on n.oid = t.typnamespace
  where n.nspname = 'public' and t.typname = 'permission_capability'
  order by e.enumsortorder;
$$;

create or replace function public.list_setting_data_types()
returns setof text
language sql
stable
security definer
set search_path = public
as $$
  select e.enumlabel::text
  from pg_enum e
  join pg_type t on t.oid = e.enumtypid
  join pg_namespace n on n.oid = t.typnamespace
  where n.nspname = 'public' and t.typname = 'setting_data_type'
  order by e.enumsortorder;
$$;

revoke all on function public.list_studio_roles() from public;
revoke all on function public.list_permission_capabilities() from public;
revoke all on function public.list_setting_data_types() from public;
grant execute on function public.list_studio_roles() to authenticated;
grant execute on function public.list_permission_capabilities() to authenticated;
grant execute on function public.list_setting_data_types() to authenticated;

alter table public.departments enable row level security;
alter table public.designations enable row level security;
alter table public.permission_definitions enable row level security;
alter table public.role_permission_grants enable row level security;
alter table public.app_settings enable row level security;
alter table public.configuration_history enable row level security;

drop policy if exists departments_select on public.departments;
create policy departments_select on public.departments for select to authenticated using (true);
drop policy if exists departments_insert on public.departments;
create policy departments_insert on public.departments for insert to authenticated with check (public.is_admin());
drop policy if exists departments_update on public.departments;
create policy departments_update on public.departments for update to authenticated
  using (public.is_admin()) with check (public.is_admin());

drop policy if exists designations_select on public.designations;
create policy designations_select on public.designations for select to authenticated using (true);
drop policy if exists designations_insert on public.designations;
create policy designations_insert on public.designations for insert to authenticated with check (public.is_admin());
drop policy if exists designations_update on public.designations;
create policy designations_update on public.designations for update to authenticated
  using (public.is_admin()) with check (public.is_admin());

drop policy if exists permission_definitions_select on public.permission_definitions;
create policy permission_definitions_select on public.permission_definitions for select to authenticated using (public.is_admin());
drop policy if exists permission_definitions_insert on public.permission_definitions;
create policy permission_definitions_insert on public.permission_definitions for insert to authenticated with check (public.is_admin());
drop policy if exists permission_definitions_update on public.permission_definitions;
create policy permission_definitions_update on public.permission_definitions for update to authenticated
  using (public.is_admin()) with check (public.is_admin());

drop policy if exists role_permission_grants_select on public.role_permission_grants;
create policy role_permission_grants_select on public.role_permission_grants for select to authenticated using (public.is_admin());
drop policy if exists role_permission_grants_insert on public.role_permission_grants;
create policy role_permission_grants_insert on public.role_permission_grants for insert to authenticated with check (public.is_admin());
drop policy if exists role_permission_grants_delete on public.role_permission_grants;
create policy role_permission_grants_delete on public.role_permission_grants for delete to authenticated using (public.is_admin());

drop policy if exists app_settings_select on public.app_settings;
create policy app_settings_select on public.app_settings for select to authenticated using (true);
drop policy if exists app_settings_insert on public.app_settings;
create policy app_settings_insert on public.app_settings for insert to authenticated with check (public.is_admin());
drop policy if exists app_settings_update on public.app_settings;
create policy app_settings_update on public.app_settings for update to authenticated
  using (public.is_admin()) with check (public.is_admin());

drop policy if exists configuration_history_select on public.configuration_history;
create policy configuration_history_select on public.configuration_history for select to authenticated using (public.is_admin());

revoke all on public.departments from anon, public;
revoke all on public.designations from anon, public;
revoke all on public.permission_definitions from anon, public;
revoke all on public.role_permission_grants from anon, public;
revoke all on public.app_settings from anon, public;
revoke all on public.configuration_history from anon, public;

grant usage on schema public to authenticated;

grant select, insert, update on public.departments to authenticated;
grant select, insert, update on public.designations to authenticated;
grant select, insert, update on public.permission_definitions to authenticated;
grant select, insert, delete on public.role_permission_grants to authenticated;
grant select, insert, update on public.app_settings to authenticated;
grant select on public.configuration_history to authenticated;
