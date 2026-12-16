-- Verified attendance (Phase 1): permanent worker IDs, enrolment status, random head-movement
-- checks, a two-step "verify, then mark", and manual exceptions that an Owner / Admin reviews.
-- Nothing is deleted: old worker codes, Emirates ID rows and scan records stay as they are.

-- 1. Worker ID: made by the database (WRK-001, the numbering from 0001), never typed, never changed.
create or replace function public.guard_worker_identity()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'INSERT' then
    -- A blank code is numbered by the workers_code trigger, which runs after this one. Only a
    -- restore from backup (no signed-in user) may bring a code with it.
    if auth.uid() is not null then
      new.code := '';
      new.face_status := 'not_enrolled';
    end if;
    return new;
  end if;
  if new.code is distinct from old.code then
    raise exception 'A Worker ID cannot be changed';
  end if;
  if auth.uid() is not null and new.face_status is distinct from old.face_status then
    raise exception 'Face enrolment is recorded by the scanner only';
  end if;
  return new;
end;
$$;

-- 2. Enrolment status.
alter table public.workers add column if not exists face_status text not null default 'not_enrolled';
alter table public.workers drop constraint if exists workers_face_status_check;
alter table public.workers add constraint workers_face_status_check
  check (face_status in ('not_enrolled', 'in_progress', 'enrolled', 'failed', 'unavailable'));
update public.workers w set face_status = 'enrolled'
  where face_status <> 'enrolled' and exists (select 1 from public.worker_faces f where f.worker_id = w.id);
grant select (face_status) on public.workers to authenticated;
-- The name sorts before workers_code, so a typed code is cleared before numbering.
drop trigger if exists guard_worker_identity on public.workers;
create trigger guard_worker_identity before insert or update on public.workers
  for each row execute function public.guard_worker_identity();

-- 3. Who enrolled, replaced or removed a face, and when. No face data is kept here.
create table if not exists public.worker_identity_log (
  id uuid primary key default gen_random_uuid(),
  worker_id uuid not null references public.workers (id) on delete cascade,
  project_id uuid references public.projects (id) on delete set null,
  action text not null check (action in ('enrolled', 'replaced', 'failed', 'removed')),
  detail text,
  done_by uuid references public.profiles (id),
  done_at timestamptz not null default now()
);
create index if not exists worker_identity_log_idx on public.worker_identity_log (worker_id, done_at desc);
alter table public.worker_identity_log enable row level security;
revoke all on public.worker_identity_log from anon, authenticated;
grant select on public.worker_identity_log to authenticated;
drop policy if exists worker_identity_log_select on public.worker_identity_log;
create policy worker_identity_log_select on public.worker_identity_log for select to authenticated
  using ((select public.is_admin()));

-- 4. Random movements replace the finger count. The worker is chosen before the camera opens.
alter table public.face_challenges alter column fingers drop not null;
alter table public.face_challenges
  add column if not exists steps text[],
  add column if not exists worker_id uuid references public.workers (id) on delete cascade;
alter table public.face_checks
  add column if not exists outcome text,
  add column if not exists steps text[],
  add column if not exists marked_at timestamptz;
alter table public.face_checks drop constraint if exists face_checks_outcome_check;
alter table public.face_checks add constraint face_checks_outcome_check
  check (outcome in ('verified', 'liveness_failed', 'face_mismatch', 'inconclusive', 'location', 'blocked'));
create index if not exists face_checks_worker_idx on public.face_checks (worker_id, checked_at desc);

-- 5. Manual exceptions. Only the server writes them; nothing is counted until it is approved.
create table if not exists public.attendance_exceptions (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects (id) on delete cascade,
  worker_id uuid not null references public.workers (id) on delete restrict,
  work_date date not null,
  status public.attendance_status not null check (status in ('present', 'half_day')),
  time_in time not null,
  time_out time,
  reason text not null check (length(btrim(reason)) >= 5),
  state text not null default 'pending' check (state in ('pending', 'approved', 'refused')),
  requested_by uuid not null references public.profiles (id),
  requested_at timestamptz not null default now(),
  decided_by uuid references public.profiles (id),
  decided_at timestamptz,
  decision_note text,
  check (time_out is null or time_out > time_in)
);
create unique index if not exists attendance_exceptions_one_open
  on public.attendance_exceptions (project_id, worker_id, work_date) where state = 'pending';
create index if not exists attendance_exceptions_project_idx on public.attendance_exceptions (project_id, work_date desc);
alter table public.attendance_exceptions enable row level security;
revoke all on public.attendance_exceptions from anon, authenticated;
grant select on public.attendance_exceptions to authenticated;
drop policy if exists attendance_exceptions_select on public.attendance_exceptions;
create policy attendance_exceptions_select on public.attendance_exceptions for select to authenticated
  using ((select public.is_admin()) or project_id in (select public.my_project_ids('can_edit')));

-- 6. Every attendance line says how it was verified.
alter table public.attendance
  add column if not exists verification text not null default 'none',
  add column if not exists exception_id uuid references public.attendance_exceptions (id) on delete set null;
alter table public.attendance drop constraint if exists attendance_verification_check;
alter table public.attendance add constraint attendance_verification_check check (verification in ('none', 'face', 'manual'));
alter table public.attendance disable trigger user;
update public.attendance set verification = 'face' where face_in_check is not null and verification = 'none';
alter table public.attendance enable trigger user;
create index if not exists attendance_project_day_idx on public.attendance (project_id, work_date desc);

create or replace function public.guard_attendance_verification()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then return coalesce(new, old); end if;
  if tg_op = 'DELETE' then
    if old.exception_id is not null and not public.is_admin() then
      raise exception 'Manually verified attendance can only be removed by an Owner / Admin';
    end if;
    return old;
  end if;
  if new.verification is distinct from old.verification or new.exception_id is distinct from old.exception_id then
    raise exception 'Verification is recorded by the scanner or an approved exception only';
  end if;
  if old.status in ('absent', 'leave', 'sick_leave') and new.status in ('present', 'half_day') then
    raise exception 'A worker marked away needs a face check or an approved exception to be present';
  end if;
  if old.exception_id is not null and not public.is_admin()
     and (new.time_in is distinct from old.time_in or new.status is distinct from old.status) then
    raise exception 'This line came from an approved exception. Only an Owner / Admin can change it';
  end if;
  return new;
end;
$$;
drop trigger if exists attendance_verification_guard on public.attendance;
create trigger attendance_verification_guard before update or delete on public.attendance
  for each row execute function public.guard_attendance_verification();

-- 7. History with its filters, read through the same project rules as the sheet.
create or replace function public.attendance_history(
  p_project uuid default null, p_worker uuid default null, p_from date default null, p_to date default null,
  p_status text default null, p_verification text default null, p_limit integer default 100, p_offset integer default 0
) returns table (
  id uuid, project_id uuid, project_name text, worker_id uuid, worker_name text, worker_code text, work_date date,
  status text, time_in time, time_out time, hours numeric, verification text, verified_at timestamptz, reason text, total bigint
)
language sql
stable
security definer
set search_path = public
as $$
  select a.id, a.project_id, p.name, a.worker_id, w.full_name, w.code, a.work_date, a.status::text, a.time_in, a.time_out,
    a.regular_hours + a.overtime_hours, a.verification, f.checked_at, e.reason, count(*) over ()
  from public.attendance a
  join public.projects p on p.id = a.project_id
  join public.workers w on w.id = a.worker_id
  left join public.face_checks f on f.id = a.face_in_check
  left join public.attendance_exceptions e on e.id = a.exception_id
  where ((select public.is_admin()) or a.project_id in (select public.my_project_ids('can_edit')) or w.user_id = (select auth.uid()))
    and (p_project is null or a.project_id = p_project)
    and (p_worker is null or a.worker_id = p_worker)
    and (p_from is null or a.work_date >= p_from)
    and (p_to is null or a.work_date <= p_to)
    and (p_status is null or a.status::text = p_status)
    and (p_verification is null or a.verification = p_verification)
  order by a.work_date desc, w.full_name, a.id
  limit least(greatest(p_limit, 1), 1000) offset greatest(p_offset, 0);
$$;
revoke all on function public.attendance_history(uuid, uuid, date, date, text, text, integer, integer) from public, anon;
grant execute on function public.attendance_history(uuid, uuid, date, date, text, text, integer, integer) to authenticated;
