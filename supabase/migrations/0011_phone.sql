-- Phone alerts, and a task assignment notice that opens the task.

alter table public.notifications add column if not exists pushed_at timestamptz;

create table if not exists public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  created_at timestamptz not null default now()
);

alter table public.push_subscriptions enable row level security;

drop policy if exists push_subscriptions_own on public.push_subscriptions;
create policy push_subscriptions_own on public.push_subscriptions
  for all to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

grant select, insert, update, delete on public.push_subscriptions to authenticated;

create or replace function public.record_task_insert()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.task_updates (task_id, status, completion_percent, remarks, created_by)
  values (new.id, new.status, new.completion_percent, new.remarks, auth.uid());
  if new.assignee_id is not null and new.assignee_id is distinct from auth.uid() then
    perform public.notify_user(
      new.assignee_id,
      'task',
      'A task was assigned to you',
      new.title,
      '/tasks/' || new.id::text,
      'task-assigned:' || new.id::text || ':' || new.assignee_id::text
    );
  end if;
  return new;
end;
$$;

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

  if new.assignee_id is not null
    and new.assignee_id is distinct from old.assignee_id
    and new.assignee_id is distinct from auth.uid() then
    perform public.notify_user(
      new.assignee_id,
      'task',
      'A task was assigned to you',
      new.title,
      '/tasks/' || new.id::text,
      'task-assigned:' || new.id::text || ':' || new.assignee_id::text
    );
  end if;

  new.updated_at := now();
  return new;
end;
$$;

do $$
begin
  alter publication supabase_realtime add table public.notifications;
exception
  when duplicate_object then null;
  when undefined_object then null;
end $$;
