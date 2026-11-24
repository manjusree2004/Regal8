-- Run once after 0006_material_return_rules.sql.
-- Adds building configuration, square metres, payment-request details,
-- snag records, and indexes. It does not delete or rewrite existing rows.

alter table public.projects add column if not exists building_config text;

alter table public.material_items drop constraint if exists material_items_unit_check;
alter table public.material_items
  add constraint material_items_unit_check
  check (unit in ('bag', 'kg', 'tonne', 'litre', 'metre', 'square_foot', 'cubic_foot', 'piece', 'square_metre'));

update public.company_settings
set material_categories = (
  select coalesce(array_agg(distinct category order by category), '{}')
  from (
    select unnest(material_categories) as category
    union
    select unnest(array[
      'Blocks', 'Cement', 'Tiles', 'Stair tiles', 'Spot lights',
      'Chandlier', 'LED strips', 'Mirrors', 'Bathroom fixtures'
    ])
    union
    select btrim(category) from public.material_items
    where category is not null and btrim(category) <> ''
  ) categories
  where category is not null and btrim(category) <> ''
)
where id = 1;

alter table public.payment_requests add column if not exists title text;
alter table public.payment_requests add column if not exists expense_category text;
alter table public.payment_requests add column if not exists request_on date default current_date;
alter table public.payment_requests add column if not exists attachment_path text;

create or replace function public.guard_payment_request()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  actor uuid := auth.uid();
  actor_role text;
  self_ok boolean := false;
begin
  if actor is not null then
    select role::text into actor_role from public.profiles where id = actor and active;
  end if;
  select allow_self_approval into self_ok from public.company_settings where id = 1;

  if tg_op = 'INSERT' then
    if actor is null or actor_role not in ('admin', 'supervisor', 'employee') then
      raise exception 'This account cannot request a payment';
    end if;
    if new.requester_id is distinct from actor and not public.is_admin() then
      raise exception 'You can only request a payment as yourself';
    end if;
    if new.recipient_id is null then
      raise exception 'Choose who should receive this request';
    end if;
    if new.recipient_id = new.requester_id and not coalesce(self_ok, false) then
      raise exception 'Choose someone else. Company policy does not allow you to decide your own request';
    end if;
    if new.status is distinct from 'pending' then
      raise exception 'A new request starts as pending';
    end if;
    if new.code is null or btrim(new.code) = '' then
      new.code := 'PAY-' || lpad(nextval('public.payment_request_seq')::text, 4, '0');
    end if;
    if new.request_on is null then
      new.request_on := current_date;
    end if;
    new.paid_amount := null;
    new.paid_on := null;
    new.payment_method := null;
    new.payment_reference := null;
    new.proof_path := null;
    new.payer_id := null;
    new.confirmed_by := null;
    new.confirmed_at := null;
    new.decided_by := null;
    new.decided_at := null;
    new.created_at := now();
    new.updated_at := now();
    return new;
  end if;

  if actor is null then
    raise exception 'Sign in is required';
  end if;

  if new.code is distinct from old.code
    or new.requester_id is distinct from old.requester_id
    or new.created_at is distinct from old.created_at then
    raise exception 'This part of the request cannot change';
  end if;

  if new.attachment_path is distinct from old.attachment_path and old.status = 'pending' then
    if actor is distinct from old.requester_id and not public.is_admin() then
      raise exception 'Only the requester can attach a document to this request';
    end if;
  end if;

  if new.amount is distinct from old.amount
    or new.reason is distinct from old.reason
    or new.title is distinct from old.title
    or new.expense_category is distinct from old.expense_category
    or new.project_id is distinct from old.project_id
    or new.recipient_id is distinct from old.recipient_id
    or new.due_on is distinct from old.due_on
    or new.request_on is distinct from old.request_on then
    if old.status <> 'pending' then
      raise exception 'This request can no longer be edited';
    end if;
    if actor is distinct from old.requester_id and not public.is_admin() then
      raise exception 'Only the requester can edit this request';
    end if;
  end if;

  if new.proof_path is distinct from old.proof_path
    or new.paid_amount is distinct from old.paid_amount
    or new.paid_on is distinct from old.paid_on
    or new.payment_method is distinct from old.payment_method
    or new.payment_reference is distinct from old.payment_reference
    or new.payer_id is distinct from old.payer_id then
    if old.status not in ('approved', 'processing') and new.status is distinct from 'paid' then
      raise exception 'Approve the request before recording a payment';
    end if;
    if actor is distinct from new.recipient_id and not public.is_admin() then
      raise exception 'Only the person asked to pay, or an admin, can record the payment';
    end if;
    if actor = new.requester_id and not coalesce(self_ok, false) then
      raise exception 'Company policy does not allow you to record your own request';
    end if;
  end if;

  if new.status is distinct from old.status then
    if old.status in ('paid', 'rejected', 'cancelled') then
      raise exception 'This request is already closed';
    end if;

    if new.status = 'cancelled' then
      if actor is distinct from new.requester_id and not public.is_admin() then
        raise exception 'Only the requester or an admin can cancel this request';
      end if;
    elsif new.status in ('approved', 'rejected', 'processing', 'paid') then
      if not (
        (old.status = 'pending' and new.status in ('approved', 'rejected', 'processing'))
        or (old.status = 'approved' and new.status in ('processing', 'rejected', 'paid'))
        or (old.status = 'processing' and new.status = 'paid')
      ) then
        raise exception 'That status change is not allowed';
      end if;
      if actor is distinct from new.recipient_id and not public.is_admin() then
        raise exception 'Only the person asked to pay, or an admin, can decide this request';
      end if;
      if actor = new.requester_id and not coalesce(self_ok, false) then
        raise exception 'Company policy does not allow you to decide your own request';
      end if;
      if new.status in ('approved', 'rejected', 'processing') and old.status = 'pending' then
        new.decided_by := actor;
        new.decided_at := coalesce(new.decided_at, now());
      end if;
      if new.status = 'paid' then
        if coalesce(btrim(new.proof_path), '') = '' then
          raise exception 'Upload the payment screenshot before marking this request paid';
        end if;
        if new.paid_on is null or coalesce(new.paid_amount, 0) <= 0 or coalesce(btrim(new.payment_method), '') = '' then
          raise exception 'Enter the amount, date, and method before marking this request paid';
        end if;
        new.payer_id := coalesce(new.payer_id, actor);
        new.confirmed_by := actor;
        new.confirmed_at := now();
      end if;
    else
      raise exception 'That status change is not allowed';
    end if;
  end if;

  new.updated_at := now();
  return new;
end;
$$;

create or replace function public.audit_payment_request()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  event_action text;
  person uuid;
begin
  if tg_op = 'INSERT' then
    insert into public.payment_request_events (request_id, actor_id, action, to_status, note)
    values (new.id, coalesce(auth.uid(), new.requester_id), 'created', 'pending', new.reason);
    insert into public.notifications (user_id, kind, title, body, link, dedupe_key)
    select p.id,
      'payment_request',
      'Payment request ' || new.code,
      coalesce(new.title || ' · ', '') || 'Amount ' || trim(to_char(new.amount, 'FM999999990.00')) || '. No money has been transferred.',
      '/finance/payments/' || new.id::text,
      'payment:' || new.id::text || ':pending'
    from public.profiles p
    where p.active
      and p.id <> new.requester_id
      and (p.id = new.recipient_id or p.role = 'admin')
    on conflict (user_id, dedupe_key) where dedupe_key is not null do nothing;
    return new;
  end if;

  if new.status is distinct from old.status or new.proof_path is distinct from old.proof_path then
    event_action := case
      when new.status is distinct from old.status then new.status::text
      else 'proof_uploaded'
    end;
    insert into public.payment_request_events (request_id, actor_id, action, from_status, to_status, note)
    values (new.id, auth.uid(), event_action, old.status::text, new.status::text, nullif(new.decision_note, ''));

    foreach person in array array[new.requester_id, new.recipient_id]
    loop
      if person is not null and person is distinct from auth.uid() then
        insert into public.notifications (user_id, kind, title, body, link, dedupe_key)
        values (
          person,
          'payment_request',
          'Payment ' || new.code || ' · ' || replace(event_action, '_', ' '),
          case
            when new.status = 'paid' then 'The payment was recorded with a screenshot. REGAL 8 did not move the money.'
            else 'Open the request to review the latest update.'
          end,
          '/finance/payments/' || new.id::text,
          'payment:' || new.id::text || ':' || event_action || ':' || to_char(clock_timestamp(), 'YYYYMMDDHH24MISSMS')
        );
      end if;
    end loop;
  end if;
  return new;
end;
$$;

do $$
begin
  if not exists (select 1 from pg_type where typname = 'snag_status') then
    create type public.snag_status as enum (
      'reported', 'assigned', 'in_progress', 'rectification_submitted',
      'under_review', 'rework_required', 'resolved', 'closed'
    );
  end if;
  if not exists (select 1 from pg_type where typname = 'snag_priority') then
    create type public.snag_priority as enum ('low', 'medium', 'high', 'critical');
  end if;
end $$;

create sequence if not exists public.snag_code_seq;

create table if not exists public.snags (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects (id) on delete cascade,
  task_id uuid unique references public.tasks (id) on delete set null,
  code text not null unique,
  title text not null,
  description text,
  location text,
  category text,
  priority public.snag_priority not null default 'medium',
  status public.snag_status not null default 'reported',
  reported_on date not null default current_date,
  reported_by uuid references public.profiles (id),
  assignee_id uuid references public.profiles (id),
  target_date date,
  remarks text,
  created_by uuid references public.profiles (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.snag_files (
  id uuid primary key default gen_random_uuid(),
  snag_id uuid not null references public.snags (id) on delete cascade,
  file_path text not null,
  file_name text not null,
  kind text not null check (kind in ('reference', 'rectification', 'document')),
  uploaded_by uuid references public.profiles (id),
  created_at timestamptz not null default now()
);

create table if not exists public.snag_comments (
  id uuid primary key default gen_random_uuid(),
  snag_id uuid not null references public.snags (id) on delete cascade,
  body text not null,
  created_by uuid references public.profiles (id),
  created_at timestamptz not null default now()
);

create table if not exists public.snag_events (
  id uuid primary key default gen_random_uuid(),
  snag_id uuid not null references public.snags (id) on delete cascade,
  action text not null,
  from_status text,
  to_status text,
  note text,
  actor_id uuid references public.profiles (id),
  created_at timestamptz not null default now()
);

create index if not exists snags_project_status_idx on public.snags (project_id, status, target_date);
create index if not exists snag_files_snag_idx on public.snag_files (snag_id, created_at);
create index if not exists tasks_project_status_idx on public.tasks (project_id, status);
create index if not exists expenses_project_date_idx on public.expenses (project_id, expense_date);
create index if not exists attendance_worker_date_idx on public.attendance (worker_id, work_date);

create or replace function public.guard_snag()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  actor uuid := auth.uid();
  editor boolean := public.is_admin() or public.member_flag(new.project_id, 'can_edit');
begin
  if tg_op = 'INSERT' then
    if actor is null or not editor then
      raise exception 'You cannot open a snag on this project';
    end if;
    if exists (select 1 from public.profiles where id = actor and role = 'client_rep') then
      raise exception 'A client representative cannot create a snag';
    end if;
    if new.code is null or btrim(new.code) = '' then
      new.code := 'SNG-' || lpad(nextval('public.snag_code_seq')::text, 3, '0');
    end if;
    new.reported_by := coalesce(new.reported_by, actor);
    new.created_by := actor;
    if new.assignee_id is not null and new.status = 'reported' then
      new.status := 'assigned';
    end if;
    if new.status not in ('reported', 'assigned') then
      raise exception 'A new snag starts as reported';
    end if;
    new.created_at := now();
    new.updated_at := now();
    return new;
  end if;

  if new.project_id is distinct from old.project_id or new.code is distinct from old.code then
    raise exception 'The project and snag number cannot change';
  end if;

  if new.status is distinct from old.status then
    if not (
      (old.status = 'reported' and new.status = 'assigned')
      or (old.status = 'assigned' and new.status = 'in_progress')
      or (old.status = 'in_progress' and new.status in ('rectification_submitted', 'under_review'))
      or (old.status = 'rectification_submitted' and new.status = 'under_review')
      or (old.status = 'under_review' and new.status in ('resolved', 'rework_required'))
      or (old.status = 'rework_required' and new.status = 'in_progress')
      or (old.status = 'resolved' and new.status = 'closed')
      or (old.status = 'closed' and new.status = 'rework_required' and public.is_admin())
    ) then
      raise exception 'That snag status change is not allowed';
    end if;
    if new.status in ('resolved', 'closed', 'rework_required') then
      if actor = new.assignee_id and not public.is_admin() then
        raise exception 'Someone other than the assigned person has to review this snag';
      end if;
      if not (public.is_admin() or public.member_flag(new.project_id, 'can_edit') or public.member_flag(new.project_id, 'can_approve')) then
        raise exception 'An authorised reviewer has to decide this snag';
      end if;
    end if;
    if new.status = 'under_review' and old.status = 'rectification_submitted' and not editor and not public.member_flag(new.project_id, 'can_approve') then
      raise exception 'An authorised reviewer has to move this snag into review';
    end if;
    if new.status in ('in_progress', 'rectification_submitted') and actor is distinct from new.assignee_id and not editor then
      raise exception 'Only the assigned person or a supervisor can update this snag';
    end if;
  end if;

  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists snags_guard on public.snags;
create trigger snags_guard before insert or update on public.snags
  for each row execute function public.guard_snag();

create or replace function public.audit_snag()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'INSERT' then
    insert into public.snag_events (snag_id, action, to_status, actor_id, note)
    values (new.id, 'created', new.status::text, auth.uid(), new.title);
    return new;
  end if;
  if new.status is distinct from old.status or new.assignee_id is distinct from old.assignee_id then
    insert into public.snag_events (snag_id, action, from_status, to_status, actor_id, note)
    values (new.id, new.status::text, old.status::text, new.status::text, auth.uid(), nullif(new.remarks, ''));
    if new.assignee_id is not null and new.assignee_id is distinct from auth.uid() then
      insert into public.notifications (user_id, kind, title, body, link, dedupe_key)
      values (
        new.assignee_id,
        'snag',
        'Snag ' || new.code,
        new.title,
        '/projects/' || new.project_id::text || '/snags/' || new.id::text,
        'snag:' || new.id::text || ':' || new.status::text || ':' || to_char(clock_timestamp(), 'YYYYMMDDHH24MISSMS')
      );
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists snags_audit on public.snags;
create trigger snags_audit after insert or update on public.snags
  for each row execute function public.audit_snag();

alter table public.snags enable row level security;
alter table public.snag_files enable row level security;
alter table public.snag_comments enable row level security;
alter table public.snag_events enable row level security;

drop policy if exists snags_select on public.snags;
drop policy if exists snags_insert on public.snags;
drop policy if exists snags_update on public.snags;
create policy snags_select on public.snags for select to authenticated
  using (public.is_admin() or public.is_project_member(project_id) or assignee_id = auth.uid());
create policy snags_insert on public.snags for insert to authenticated
  with check (public.is_admin() or public.member_flag(project_id, 'can_edit'));
create policy snags_update on public.snags for update to authenticated
  using (public.is_admin() or public.member_flag(project_id, 'can_edit') or public.member_flag(project_id, 'can_approve') or assignee_id = auth.uid())
  with check (public.is_admin() or public.member_flag(project_id, 'can_edit') or public.member_flag(project_id, 'can_approve') or assignee_id = auth.uid());

drop policy if exists snag_files_select on public.snag_files;
drop policy if exists snag_files_insert on public.snag_files;
create policy snag_files_select on public.snag_files for select to authenticated
  using (exists (
    select 1 from public.snags s
    where s.id = snag_files.snag_id
      and (public.is_admin() or public.is_project_member(s.project_id) or s.assignee_id = auth.uid())
  ));
create policy snag_files_insert on public.snag_files for insert to authenticated
  with check (exists (
    select 1 from public.snags s
    where s.id = snag_files.snag_id
      and (public.is_admin() or public.member_flag(s.project_id, 'can_edit') or s.assignee_id = auth.uid())
  ));

drop policy if exists snag_comments_select on public.snag_comments;
drop policy if exists snag_comments_insert on public.snag_comments;
create policy snag_comments_select on public.snag_comments for select to authenticated
  using (exists (
    select 1 from public.snags s
    where s.id = snag_comments.snag_id
      and (public.is_admin() or public.is_project_member(s.project_id) or s.assignee_id = auth.uid())
  ));
create policy snag_comments_insert on public.snag_comments for insert to authenticated
  with check (exists (
    select 1 from public.snags s
    join public.profiles p on p.id = auth.uid()
    where s.id = snag_comments.snag_id
      and p.role <> 'client_rep'
      and (public.is_admin() or public.member_flag(s.project_id, 'can_edit') or s.assignee_id = auth.uid())
  ));

drop policy if exists snag_events_select on public.snag_events;
create policy snag_events_select on public.snag_events for select to authenticated
  using (exists (
    select 1 from public.snags s
    where s.id = snag_events.snag_id
      and (public.is_admin() or public.is_project_member(s.project_id) or s.assignee_id = auth.uid())
  ));

grant select, insert, update on public.snags to authenticated;
grant select, insert on public.snag_files to authenticated;
grant select, insert on public.snag_comments to authenticated;
grant select on public.snag_events to authenticated;
grant usage, select on public.snag_code_seq to authenticated;

insert into storage.buckets (id, name, public)
values ('snag-files', 'snag-files', false)
on conflict (id) do update set public = false;

drop policy if exists snag_files_read on storage.objects;
drop policy if exists snag_files_write on storage.objects;
create policy snag_files_read on storage.objects for select to authenticated
  using (
    bucket_id = 'snag-files'
    and exists (
      select 1 from public.snags s
      where s.id::text = (storage.foldername(objects.name))[1]
        and (public.is_admin() or public.is_project_member(s.project_id) or s.assignee_id = auth.uid())
    )
  );
create policy snag_files_write on storage.objects for insert to authenticated
  with check (
    bucket_id = 'snag-files'
    and exists (
      select 1 from public.snags s
      where s.id::text = (storage.foldername(objects.name))[1]
        and (public.is_admin() or public.member_flag(s.project_id, 'can_edit') or s.assignee_id = auth.uid())
    )
  );

drop policy if exists payment_request_attachment_insert on storage.objects;
create policy payment_request_attachment_insert on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'payment-proofs'
    and (storage.foldername(objects.name))[2] like 'attachment.%'
    and exists (
      select 1 from public.payment_requests r
      where r.id::text = (storage.foldername(objects.name))[1]
        and r.status = 'pending'
        and r.requester_id = auth.uid()
    )
  );
