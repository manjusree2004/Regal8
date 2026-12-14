-- Face IN / OUT attendance (Phase 2).
-- A supervisor's phone at the site scans each worker: random liveness challenge (blink + show N
-- fingers), face matched to the worker's enrolled face, GPS inside the site circle, time taken
-- from the server clock. Only the server (service role) writes face records, so a face-verified
-- time cannot be typed in or edited from the browser.

-- Site pin: the circle a check-in must fall inside. Owner / Admin sets it.
alter table public.projects
  add column if not exists site_lat double precision,
  add column if not exists site_lng double precision,
  add column if not exists site_radius_m integer not null default 150;
alter table public.projects drop constraint if exists projects_site_radius_check;
alter table public.projects
  add constraint projects_site_radius_check check (site_radius_m between 30 and 2000);

-- Enrolled faces. The descriptor is biometric data: no browser role can read or write this table;
-- the server reads it with the service key only to compare.
create table if not exists public.worker_faces (
  worker_id uuid primary key references public.workers (id) on delete cascade,
  descriptor real[] not null,
  photo_path text,
  consent_at timestamptz not null,
  enrolled_by uuid references public.profiles (id),
  enrolled_at timestamptz not null default now()
);
alter table public.worker_faces enable row level security;
revoke all on public.worker_faces from anon, authenticated;

-- One-time challenges handed to the phone. Unused ones expire after 90 seconds.
create table if not exists public.face_challenges (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects (id) on delete cascade,
  issued_to uuid not null references public.profiles (id) on delete cascade,
  purpose text not null check (purpose in ('check', 'enrol')),
  fingers integer not null check (fingers between 1 and 5),
  expires_at timestamptz not null,
  used_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists face_challenges_issued_idx on public.face_challenges (issued_to, created_at desc);
alter table public.face_challenges enable row level security;
revoke all on public.face_challenges from anon, authenticated;

-- Every scan, accepted or refused, is kept as evidence (photo, place, scores, reason).
create table if not exists public.face_checks (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects (id) on delete cascade,
  worker_id uuid references public.workers (id) on delete set null,
  direction text check (direction in ('in', 'out')),
  result text not null check (result in ('accepted', 'refused')),
  reason text,
  checked_at timestamptz not null default now(),
  work_date date not null,
  clock_time time not null,
  lat double precision,
  lng double precision,
  accuracy_m integer,
  distance_m integer,
  match_score real,
  runner_up_score real,
  live_score real,
  real_score real,
  fingers integer,
  photo_path text,
  scanned_by uuid references public.profiles (id),
  challenge_id uuid references public.face_challenges (id) on delete set null
);
create index if not exists face_checks_project_idx on public.face_checks (project_id, work_date);
alter table public.face_checks enable row level security;
revoke all on public.face_checks from anon, authenticated;
grant select on public.face_checks to authenticated;
drop policy if exists face_checks_select on public.face_checks;
create policy face_checks_select on public.face_checks for select to authenticated
  using (public.is_admin() or public.member_flag(project_id, 'can_edit'));

-- Attendance rows remember which scan set their IN and OUT time.
alter table public.attendance
  add column if not exists face_in_check uuid references public.face_checks (id) on delete set null,
  add column if not exists face_out_check uuid references public.face_checks (id) on delete set null;

-- From a browser session (auth.uid() set) a face link can never be added or changed, and a
-- face-verified time can never be changed. Only an Owner / Admin may delete such a row.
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
    if new.face_in_check is not null or new.face_out_check is not null then
      raise exception 'Face check-in is recorded by the face scanner only';
    end if;
    return new;
  end if;
  if new.face_in_check is distinct from old.face_in_check or new.face_out_check is distinct from old.face_out_check then
    raise exception 'Face check-in is recorded by the face scanner only';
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

drop trigger if exists attendance_face_guard on public.attendance;
create trigger attendance_face_guard before insert or update or delete on public.attendance
  for each row execute function public.guard_face_attendance();

-- Expose the face links through the view the app reads.
drop view if exists public.attendance_for_user;
create view public.attendance_for_user
with (security_invoker = false, security_barrier = true) as
select
  a.id, a.daily_report_id, a.project_id, a.worker_id, a.work_date, a.status,
  a.time_in, a.time_out, a.regular_hours, a.overtime_hours, a.remarks, a.supervisor_note,
  a.headcount, a.wage_scope, a.face_in_check, a.face_out_check,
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
