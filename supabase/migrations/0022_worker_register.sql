-- Worker register (Phase 2): freelance / contract, contact, Emirates ID, days worked.
-- From here a worker joins the attendance list only through an accepted face + Emirates ID
-- check-in. The browser can no longer add an attendance line; only the server's scanner can.

alter table public.workers
  add column if not exists engagement text,
  add column if not exists agreed_days integer,
  add column if not exists joined_on date,
  add column if not exists nationality text,
  add column if not exists emergency_contact text;
alter table public.workers drop constraint if exists workers_engagement_check;
alter table public.workers add constraint workers_engagement_check check (engagement in ('freelance', 'contract'));
alter table public.workers drop constraint if exists workers_agreed_days_check;
alter table public.workers add constraint workers_agreed_days_check check (agreed_days between 1 and 3650);
grant select (engagement, agreed_days, joined_on, nationality, emergency_contact) on public.workers to authenticated;

-- Emirates ID: no browser role can read or write this table, only the server. One ID, one worker.
create table if not exists public.worker_ids (
  worker_id uuid primary key references public.workers (id) on delete cascade,
  emirates_id text not null unique check (emirates_id ~ '^784[0-9]{12}$'),
  expires_on date,
  photo_path text,
  saved_by uuid references public.profiles (id),
  saved_at timestamptz not null default now()
);
alter table public.worker_ids enable row level security;
revoke all on public.worker_ids from anon, authenticated;

-- Evidence on every scan: did the Emirates ID digits match the worker whose face was seen?
alter table public.face_checks add column if not exists id_ok boolean;

-- Days each worker of a project has worked: on this project and with the company.
create or replace function public.worker_days(target_project uuid)
returns table (worker_id uuid, days_here integer, days_total integer)
language sql
stable
security definer
set search_path = public
as $$
  select wp.worker_id,
    (count(distinct a.work_date) filter (where a.project_id = target_project))::integer,
    count(distinct a.work_date)::integer
  from public.worker_projects wp
  left join public.attendance a on a.worker_id = wp.worker_id and a.status in ('present', 'half_day')
  where wp.project_id = target_project
    and ((select public.is_admin()) or (select public.is_project_member(target_project)))
  group by wp.worker_id;
$$;
revoke all on function public.worker_days(uuid) from public, anon;
grant execute on function public.worker_days(uuid) to authenticated;
create index if not exists attendance_worker_day_idx on public.attendance (worker_id, work_date);

create or replace function public.guard_face_attendance()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    return coalesce(new, old);
  end if;
  if tg_op = 'DELETE' then
    if (old.face_in_check is not null or old.face_out_check is not null) and not public.is_admin() then
      raise exception 'Face-verified attendance can only be removed by an Owner / Admin';
    end if;
    return old;
  end if;
  if tg_op = 'INSERT' then
    raise exception 'A worker joins the attendance list only after a face and Emirates ID check-in';
  end if;
  if new.worker_id is distinct from old.worker_id or new.project_id is distinct from old.project_id or new.work_date is distinct from old.work_date then
    raise exception 'An attendance line cannot be moved to another worker, project or day';
  end if;
  if new.face_in_check is distinct from old.face_in_check or new.face_out_check is distinct from old.face_out_check then
    raise exception 'Face check-in is recorded by the face scanner only';
  end if;
  if (old.face_in_check is not null or old.face_out_check is not null) and new.headcount is distinct from old.headcount then
    raise exception 'A face check-in counts one person';
  end if;
  if old.face_in_check is not null and new.status in ('present', 'half_day') and new.time_in is distinct from old.time_in then
    raise exception 'The IN time was set by a face check and cannot be changed';
  end if;
  if old.face_out_check is not null and new.status in ('present', 'half_day') and new.time_out is distinct from old.time_out then
    raise exception 'The OUT time was set by a face check and cannot be changed';
  end if;
  return new;
end;
$$;
