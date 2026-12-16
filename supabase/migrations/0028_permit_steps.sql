-- Permit tracker: where each project stands on the building permit steps listed in
-- lib/permit-process.ts (step_no is that list's number). Adds one new table, two functions, and a
-- "permits" folder for the files attached to steps. No existing row is changed. Safe to run again.
-- Reversal: drop function save_permit_step, drop function permit_steps_for, drop table permit_steps.

create table if not exists public.permit_steps (
  project_id uuid not null references public.projects (id) on delete cascade,
  step_no smallint not null check (step_no between 1 and 99),
  state text not null default 'not_started' check (state in ('not_started', 'in_progress', 'done', 'not_needed')),
  due_on date,
  done_on date,
  reference text check (length(reference) <= 80),
  note text check (length(note) <= 500),
  fee_paid numeric(12, 2) check (fee_paid >= 0),
  document_id uuid references public.documents (id) on delete set null,
  updated_by uuid references public.profiles (id),
  updated_at timestamptz not null default now(),
  primary key (project_id, step_no),
  check ((state = 'done') = (done_on is not null))
);
create index if not exists permit_steps_document_idx on public.permit_steps (document_id) where document_id is not null;

-- Nobody reads or writes the table itself from the app: the two functions below hold the rules.
alter table public.permit_steps enable row level security;
revoke all on public.permit_steps from anon, authenticated;

-- Read: anyone on the project. The fee is left empty for an account that may not see costs.
create or replace function public.permit_steps_for(p_project uuid)
returns table (
  step_no smallint, state text, due_on date, done_on date, reference text, note text, fee_paid numeric,
  document_id uuid, document_title text, updated_by_name text, updated_at timestamptz
)
language sql
stable
security definer
set search_path = public
as $$
  select s.step_no, s.state, s.due_on, s.done_on, s.reference, s.note,
    case when public.can_see_costs(s.project_id) then s.fee_paid end,
    s.document_id, d.title, u.full_name, s.updated_at
  from public.permit_steps s
  left join public.documents d on d.id = s.document_id
  left join public.profiles u on u.id = s.updated_by
  where s.project_id = p_project and (public.is_admin() or public.is_project_member(p_project))
  order by s.step_no;
$$;

-- Write: an Owner / Admin, or a member of the project who can edit it.
create or replace function public.save_permit_step(
  p_project uuid, p_step integer, p_state text, p_due date default null, p_done date default null,
  p_reference text default null, p_note text default null, p_document uuid default null, p_fee numeric default null
) returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  today date := (now() at time zone 'Asia/Dubai')::date;
  finished date := case when p_state = 'done' then coalesce(p_done, today) end;
  costs boolean := public.can_see_costs(p_project);
  before_state text;
begin
  if not (public.is_admin() or public.member_flag(p_project, 'can_edit')) then
    raise exception 'Your account cannot change permits on this project';
  end if;
  if finished > today then
    raise exception 'The done date cannot be in the future';
  end if;
  if p_document is not null and not exists (select 1 from public.documents d where d.id = p_document and d.project_id = p_project) then
    raise exception 'Choose a file saved on this project';
  end if;
  select s.state into before_state from public.permit_steps s where s.project_id = p_project and s.step_no = p_step;
  insert into public.permit_steps as s (project_id, step_no, state, due_on, done_on, reference, note, document_id, fee_paid, updated_by, updated_at)
  values (p_project, p_step, p_state, p_due, finished, nullif(btrim(p_reference), ''), nullif(btrim(p_note), ''), p_document,
    case when costs then p_fee end, auth.uid(), now())
  on conflict (project_id, step_no) do update set
    state = excluded.state, due_on = excluded.due_on, done_on = excluded.done_on, reference = excluded.reference,
    note = excluded.note, document_id = excluded.document_id,
    -- Someone who cannot see the fee must not wipe it by saving the rest.
    fee_paid = case when costs then excluded.fee_paid else s.fee_paid end,
    updated_by = excluded.updated_by, updated_at = excluded.updated_at;
  if before_state is distinct from p_state then
    perform public.log_activity(p_project, 'permit', null, p_state, 'Permit step ' || p_step);
  end if;
end;
$$;

revoke all on function public.permit_steps_for(uuid) from public, anon;
revoke all on function public.save_permit_step(uuid, integer, text, date, date, text, text, uuid, numeric) from public, anon;
grant execute on function public.permit_steps_for(uuid) to authenticated;
grant execute on function public.save_permit_step(uuid, integer, text, date, date, text, text, uuid, numeric) to authenticated;

insert into public.studio_options (list_key, name)
select 'document_category', 'permits'
where not exists (select 1 from public.studio_options where list_key = 'document_category' and lower(name) = 'permits');
