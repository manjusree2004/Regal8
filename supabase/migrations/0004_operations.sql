-- REGAL 8 operations. Run once after 0003_security.sql.
-- Adds payment tracking, invitations, attendance notes, and material details.
-- Does not copy existing tables or rewrite earlier migrations.
-- Payment requests record an internal request and a proof screenshot.
-- They do not transfer money or verify a bank.

alter table public.company_settings
  add column if not exists material_categories text[] not null default '{}',
  add column if not exists allow_self_approval boolean not null default false;

update public.company_settings cs
set material_categories = src.categories
from (
  select coalesce(array_agg(category order by category), '{}') as categories
  from (
    select distinct btrim(category) as category
    from public.material_items
    where category is not null and btrim(category) <> ''
  ) distinct_categories
) src
where cs.id = 1
  and cardinality(cs.material_categories) = 0;

alter table public.attendance
  add column if not exists supervisor_note text;

grant select (supervisor_note) on public.attendance to authenticated;

alter table public.material_items
  add column if not exists specification text;

grant select (specification) on public.material_items to authenticated;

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

drop view if exists public.attendance_for_user;
create view public.attendance_for_user
with (security_invoker = false, security_barrier = true) as
select
  a.id, a.daily_report_id, a.project_id, a.worker_id, a.work_date, a.status,
  a.time_in, a.time_out, a.regular_hours, a.overtime_hours, a.remarks, a.supervisor_note,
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

create or replace view public.attendance_edits
with (security_invoker = false, security_barrier = true) as
select
  r.id,
  r.project_id,
  r.record_id,
  r.reason,
  r.created_at,
  r.before_value ->> 'status' as before_status,
  r.after_value ->> 'status' as after_status,
  case
    when public.is_admin() or public.member_flag(r.project_id, 'can_view_wages')
    then r.before_value ->> 'final_wage' else null
  end as before_wage,
  case
    when public.is_admin() or public.member_flag(r.project_id, 'can_view_wages')
    then r.after_value ->> 'final_wage' else null
  end as after_wage,
  p.full_name as changed_by_name
from public.record_revisions r
left join public.profiles p on p.id = r.changed_by
where r.record_type = 'attendance'
  and (
    public.is_admin()
    or public.member_flag(r.project_id, 'can_edit')
    or public.member_flag(r.project_id, 'can_approve')
    or public.member_flag(r.project_id, 'can_view_wages')
  );

grant select on public.attendance_edits to authenticated;

drop view if exists public.material_stock;
create view public.material_stock
with (security_invoker = false, security_barrier = true) as
select
  i.id, i.code, i.name, i.category, i.unit, i.minimum_qty,
  i.storage_location, i.notes, i.specification, i.active, i.project_id,
  case when public.can_see_material_money() then i.unit_cost else null end as unit_cost,
  case when public.can_see_suppliers() then i.supplier_id else null end as supplier_id,
  case when public.can_see_suppliers() then s.name else null end as supplier_name,
  public.material_balance(i.id, null) as available_qty
from public.material_items i
left join public.suppliers s on s.id = i.supplier_id
where public.can_view_materials()
  and (
    i.project_id is null
    or public.is_admin()
    or public.can_record_materials()
    or public.is_project_member(i.project_id)
  );

grant select on public.material_stock to authenticated;

drop view if exists public.material_ledger;
create view public.material_ledger
with (security_invoker = false, security_barrier = true) as
select
  t.id, t.material_item_id, t.project_id, t.kind, t.quantity, t.txn_date,
  t.reference, t.notes, t.created_at, t.created_by,
  i.name as material_name, i.code as material_code, i.unit,
  p.name as project_name,
  actor.full_name as actor_name,
  case when public.can_see_material_money() then t.unit_cost else null end as unit_cost,
  case when public.can_see_material_money() then t.amount else null end as amount,
  case when public.can_see_suppliers() then sup.name else null end as supplier_name
from public.material_transactions t
join public.material_items i on i.id = t.material_item_id
left join public.projects p on p.id = t.project_id
left join public.suppliers sup on sup.id = t.supplier_id
left join public.profiles actor on actor.id = t.created_by
where public.can_view_materials()
  and (
    t.project_id is null
    or public.is_admin()
    or public.can_record_materials()
    or public.is_project_member(t.project_id)
  );

grant select on public.material_ledger to authenticated;

do $$
begin
  if not exists (select 1 from pg_type where typname = 'invitation_status') then
    create type public.invitation_status as enum ('pending', 'accepted', 'expired', 'revoked');
  end if;
end $$;

create table if not exists public.invitations (
  id uuid primary key default gen_random_uuid(),
  email text not null,
  full_name text not null,
  role public.user_role not null,
  status public.invitation_status not null default 'pending',
  auth_user_id uuid references public.profiles (id) on delete set null,
  invited_by uuid references public.profiles (id),
  expires_at timestamptz not null,
  accepted_at timestamptz,
  manual_link text,
  created_at timestamptz not null default now()
);

create index if not exists invitations_email_idx on public.invitations (lower(email), created_at desc);

alter table public.invitations enable row level security;

drop policy if exists invitations_admin on public.invitations;
create policy invitations_admin on public.invitations
  for all to authenticated
  using (public.is_admin())
  with check (public.is_admin());

grant select, insert, update on public.invitations to authenticated;

create or replace function public.mark_invitation_accepted()
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  current_email text := lower(coalesce(auth.jwt() ->> 'email', ''));
begin
  if auth.uid() is null or current_email = '' then
    return;
  end if;
  update public.invitations
  set status = 'accepted',
      accepted_at = now(),
      auth_user_id = auth.uid(),
      manual_link = null
  where lower(email) = current_email
    and status = 'pending';
end;
$$;

revoke all on function public.mark_invitation_accepted() from public, anon;
grant execute on function public.mark_invitation_accepted() to authenticated;

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, full_name, email, role)
  values (
    new.id,
    coalesce(new.raw_user_meta_data ->> 'full_name', split_part(new.email, '@', 1), 'New user'),
    new.email,
    'employee'
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

do $$
begin
  if not exists (select 1 from pg_type where typname = 'payment_request_status') then
    create type public.payment_request_status as enum (
      'pending', 'approved', 'rejected', 'processing', 'paid', 'cancelled'
    );
  end if;
end $$;

create sequence if not exists public.payment_request_seq;

create table if not exists public.payment_requests (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  amount numeric(14, 2) not null check (amount > 0),
  reason text not null,
  project_id uuid references public.projects (id) on delete restrict,
  requester_id uuid not null references public.profiles (id),
  recipient_id uuid not null references public.profiles (id),
  due_on date,
  status public.payment_request_status not null default 'pending',
  decision_note text,
  decided_by uuid references public.profiles (id),
  decided_at timestamptz,
  paid_amount numeric(14, 2) check (paid_amount is null or paid_amount >= 0),
  paid_on date,
  payment_method text,
  payment_reference text,
  proof_path text,
  payer_id uuid references public.profiles (id),
  confirmed_by uuid references public.profiles (id),
  confirmed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.payment_request_events (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null references public.payment_requests (id) on delete cascade,
  actor_id uuid references public.profiles (id),
  action text not null,
  from_status text,
  to_status text,
  note text,
  created_at timestamptz not null default now()
);

create index if not exists payment_requests_parties_idx
  on public.payment_requests (requester_id, recipient_id, status, created_at desc);
create index if not exists payment_request_events_request_idx
  on public.payment_request_events (request_id, created_at);

create or replace function public.payment_contacts()
returns table (id uuid, full_name text, role text, email text)
language sql
stable
security definer
set search_path = public
as $$
  select p.id, p.full_name, p.role::text, p.email
  from public.profiles p
  where p.active
    and p.role::text in ('admin', 'supervisor', 'employee')
    and auth.uid() is not null
    and exists (
      select 1 from public.profiles me
      where me.id = auth.uid()
        and me.active
        and me.role::text in ('admin', 'supervisor', 'employee')
    )
    and (
      public.is_admin()
      or exists (
        select 1 from public.profiles me
        where me.id = auth.uid() and me.role::text = 'supervisor'
      )
      or p.id = auth.uid()
      or exists (
        select 1
        from public.project_members mine
        join public.project_members theirs on theirs.project_id = mine.project_id
        where mine.user_id = auth.uid() and theirs.user_id = p.id
      )
    )
  order by p.full_name;
$$;

revoke all on function public.payment_contacts() from public, anon;
grant execute on function public.payment_contacts() to authenticated;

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

  if new.amount is distinct from old.amount
    or new.reason is distinct from old.reason
    or new.project_id is distinct from old.project_id
    or new.recipient_id is distinct from old.recipient_id
    or new.due_on is distinct from old.due_on then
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
    if old.status not in ('approved', 'processing') then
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
        or (old.status = 'approved' and new.status in ('processing', 'rejected'))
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
          raise exception 'Upload the payment screenshot before confirming payment';
        end if;
        if new.paid_on is null or coalesce(new.paid_amount, 0) <= 0 or coalesce(btrim(new.payment_method), '') = '' then
          raise exception 'Enter the amount, date, and method before confirming payment';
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

drop trigger if exists payment_requests_guard on public.payment_requests;
create trigger payment_requests_guard
  before insert or update on public.payment_requests
  for each row execute function public.guard_payment_request();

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
    values (
      new.recipient_id,
      'payment_request',
      'Payment request ' || new.code,
      'Amount ' || trim(to_char(new.amount, 'FM999999990.00')) || '. This is a tracking request. No money has been transferred.',
      '/finance/payments/' || new.id::text,
      'payment:' || new.id::text || ':pending'
    )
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
            when new.status = 'paid' then 'The payment was confirmed in REGAL 8 from the uploaded proof. The app did not move the money.'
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

drop trigger if exists payment_requests_audit on public.payment_requests;
create trigger payment_requests_audit
  after insert or update on public.payment_requests
  for each row execute function public.audit_payment_request();

alter table public.payment_requests enable row level security;
alter table public.payment_request_events enable row level security;

drop policy if exists payment_requests_select on public.payment_requests;
drop policy if exists payment_requests_insert on public.payment_requests;
drop policy if exists payment_requests_update on public.payment_requests;
create policy payment_requests_select on public.payment_requests
  for select to authenticated
  using (
    public.is_admin()
    or requester_id = auth.uid()
    or recipient_id = auth.uid()
    or payer_id = auth.uid()
    or (project_id is not null and public.member_flag(project_id, 'can_view_costs'))
  );
create policy payment_requests_insert on public.payment_requests
  for insert to authenticated
  with check (
    requester_id = auth.uid()
    and exists (
      select 1 from public.profiles
      where id = auth.uid() and active and role::text in ('admin', 'supervisor', 'employee')
    )
  );
create policy payment_requests_update on public.payment_requests
  for update to authenticated
  using (
    public.is_admin()
    or requester_id = auth.uid()
    or recipient_id = auth.uid()
  )
  with check (
    public.is_admin()
    or requester_id = auth.uid()
    or recipient_id = auth.uid()
  );

drop policy if exists payment_events_select on public.payment_request_events;
create policy payment_events_select on public.payment_request_events
  for select to authenticated
  using (
    exists (
      select 1 from public.payment_requests r
      where r.id = payment_request_events.request_id
        and (
          public.is_admin()
          or r.requester_id = auth.uid()
          or r.recipient_id = auth.uid()
          or (r.project_id is not null and public.member_flag(r.project_id, 'can_view_costs'))
        )
    )
  );

grant select, insert, update on public.payment_requests to authenticated;
grant select on public.payment_request_events to authenticated;

create or replace view public.payment_request_history
with (security_invoker = false, security_barrier = true) as
select
  e.id,
  e.request_id,
  e.action,
  e.from_status,
  e.to_status,
  e.note,
  e.created_at,
  p.full_name as actor_name
from public.payment_request_events e
join public.payment_requests r on r.id = e.request_id
left join public.profiles p on p.id = e.actor_id
where public.is_admin()
  or r.requester_id = auth.uid()
  or r.recipient_id = auth.uid()
  or (r.project_id is not null and public.member_flag(r.project_id, 'can_view_costs'));

grant select on public.payment_request_history to authenticated;

insert into storage.buckets (id, name, public)
values ('payment-proofs', 'payment-proofs', false)
on conflict (id) do update set public = false;

drop policy if exists payment_proofs_read on storage.objects;
drop policy if exists payment_proofs_insert on storage.objects;
create policy payment_proofs_read on storage.objects
  for select to authenticated
  using (
    bucket_id = 'payment-proofs'
    and exists (
      select 1 from public.payment_requests r
      where r.id::text = (storage.foldername(objects.name))[1]
        and (
          public.is_admin()
          or r.requester_id = auth.uid()
          or r.recipient_id = auth.uid()
          or r.payer_id = auth.uid()
          or (r.project_id is not null and public.member_flag(r.project_id, 'can_view_costs'))
        )
    )
  );
create policy payment_proofs_insert on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'payment-proofs'
    and exists (
      select 1 from public.payment_requests r
      where r.id::text = (storage.foldername(objects.name))[1]
        and r.status in ('approved', 'processing')
        and (
          public.is_admin()
          or r.recipient_id = auth.uid()
        )
        and (
          r.requester_id is distinct from auth.uid()
          or exists (select 1 from public.company_settings where id = 1 and allow_self_approval)
        )
    )
  );
