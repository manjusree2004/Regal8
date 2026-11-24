-- Studio material stock. Extends material_items from 0001.
-- material_movements stays the daily site sheet. This ledger is the store:
-- receipts add stock, issues send stock to a project, damage and waste remove it.
-- Run this once in the Supabase SQL editor after 0001_core.sql.

create sequence if not exists public.material_code_seq;

alter table public.material_items alter column project_id drop not null;
alter table public.material_items add column if not exists code text;
alter table public.material_items add column if not exists storage_location text;
alter table public.material_items add column if not exists notes text;
alter table public.material_items add column if not exists active boolean not null default true;

create unique index if not exists material_items_code_key on public.material_items (lower(code)) where code is not null and btrim(code) <> '';

alter table public.material_items drop constraint if exists material_items_unit_check;
alter table public.material_items
  add constraint material_items_unit_check
  check (unit in ('bag', 'kg', 'tonne', 'litre', 'metre', 'square_foot', 'cubic_foot', 'piece'));

create table if not exists public.suppliers (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  phone text,
  email text,
  notes text,
  active boolean not null default true,
  created_by uuid references public.profiles (id),
  created_at timestamptz not null default now()
);

alter table public.material_items add column if not exists supplier_id uuid references public.suppliers (id) on delete set null;

do $$
begin
  if not exists (select 1 from pg_type where typname = 'material_txn_kind') then
    create type public.material_txn_kind as enum ('receipt', 'issue', 'damage', 'waste', 'adjustment');
  end if;
end $$;

create table if not exists public.material_transactions (
  id uuid primary key default gen_random_uuid(),
  material_item_id uuid not null references public.material_items (id) on delete restrict,
  project_id uuid references public.projects (id) on delete restrict,
  supplier_id uuid references public.suppliers (id) on delete set null,
  kind public.material_txn_kind not null,
  quantity numeric(12, 2) not null check (quantity <> 0),
  unit_cost numeric(12, 2) not null default 0 check (unit_cost >= 0),
  amount numeric(14, 2) generated always as (round(abs(quantity) * unit_cost, 2)) stored,
  txn_date date not null default current_date,
  reference text,
  notes text,
  allow_negative boolean not null default false,
  created_by uuid references public.profiles (id),
  created_at timestamptz not null default now()
);

create index if not exists material_transactions_item_idx on public.material_transactions (material_item_id, txn_date desc);
create index if not exists material_transactions_project_idx on public.material_transactions (project_id);

create or replace function public.can_view_materials()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and active and role in ('admin', 'supervisor', 'employee')
  );
$$;

create or replace function public.can_record_materials()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and active and role in ('admin', 'supervisor')
  );
$$;

create or replace function public.can_see_material_money()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.is_admin() or exists (
    select 1 from public.project_members
    where user_id = auth.uid() and can_view_costs
  );
$$;

create or replace function public.can_see_suppliers()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.can_record_materials() or public.can_see_material_money();
$$;

create or replace function public.material_signed_qty(kind public.material_txn_kind, quantity numeric)
returns numeric
language sql
immutable
as $$
  select case
    when kind = 'receipt' then quantity
    when kind = 'adjustment' then quantity
    else -abs(quantity)
  end
$$;

create or replace function public.material_balance(item uuid, except_id uuid)
returns numeric
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(sum(public.material_signed_qty(kind, quantity)), 0)
  from public.material_transactions
  where material_item_id = item
    and (except_id is null or id <> except_id)
$$;

create or replace function public.assign_material_code()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.code is null or btrim(new.code) = '' then
    new.code := 'MAT-' || lpad(nextval('public.material_code_seq')::text, 3, '0');
  end if;
  if new.created_by is null then
    new.created_by := auth.uid();
  end if;
  return new;
end;
$$;

drop trigger if exists material_items_code on public.material_items;
create trigger material_items_code before insert on public.material_items
  for each row execute function public.assign_material_code();

create or replace function public.guard_material_transaction()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  balance numeric;
  next_balance numeric;
begin
  if tg_op = 'DELETE' then
    next_balance := public.material_balance(old.material_item_id, old.id);
    if next_balance < 0 then
      raise exception 'Removing this record would take stock below zero. Record an adjustment instead.';
    end if;
    return old;
  end if;

  if auth.uid() is not null and not public.can_record_materials() then
    raise exception 'You cannot record material movements';
  end if;
  if new.kind = 'issue' and new.project_id is null then
    raise exception 'Choose the project that receives this material';
  end if;
  if new.kind <> 'adjustment' and new.quantity <= 0 then
    raise exception 'Quantity must be greater than zero';
  end if;
  if coalesce(new.unit_cost, 0) = 0 then
    select unit_cost into new.unit_cost from public.material_items where id = new.material_item_id;
  end if;
  if new.allow_negative and not public.is_admin() then
    raise exception 'Only an admin can allow stock below zero';
  end if;
  if new.kind <> 'adjustment' then
    new.allow_negative := false;
  end if;

  perform 1 from public.material_items where id = new.material_item_id for update;
  balance := public.material_balance(new.material_item_id, case when tg_op = 'UPDATE' then new.id else null end);
  next_balance := balance + public.material_signed_qty(new.kind, new.quantity);
  if next_balance < 0 and not (public.is_admin() and new.allow_negative) then
    raise exception 'Not enough stock. Available quantity is %', trim(to_char(balance, 'FM999999990.00'));
  end if;

  if new.kind = 'receipt' and new.unit_cost > 0 then
    update public.material_items
      set unit_cost = new.unit_cost,
          supplier_id = coalesce(new.supplier_id, supplier_id)
      where id = new.material_item_id;
  end if;

  if new.created_by is null then
    new.created_by := auth.uid();
  end if;
  return new;
end;
$$;

drop trigger if exists material_transactions_guard on public.material_transactions;
create trigger material_transactions_guard
  before insert or update or delete on public.material_transactions
  for each row execute function public.guard_material_transaction();

drop policy if exists materials_select on public.material_items;
drop policy if exists materials_write on public.material_items;

create policy materials_select on public.material_items for select to authenticated
  using (
    public.can_view_materials()
    and (
      project_id is null
      or public.is_admin()
      or public.can_record_materials()
      or public.is_project_member(project_id)
    )
  );
create policy materials_insert on public.material_items for insert to authenticated
  with check (public.is_admin());
create policy materials_update on public.material_items for update to authenticated
  using (public.is_admin()) with check (public.is_admin());
create policy materials_delete on public.material_items for delete to authenticated
  using (public.is_admin());

alter table public.suppliers enable row level security;
alter table public.material_transactions enable row level security;

drop policy if exists suppliers_select on public.suppliers;
drop policy if exists suppliers_write on public.suppliers;
create policy suppliers_select on public.suppliers for select to authenticated
  using (public.can_see_suppliers());
create policy suppliers_write on public.suppliers for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

drop policy if exists material_txn_select on public.material_transactions;
drop policy if exists material_txn_insert on public.material_transactions;
drop policy if exists material_txn_update on public.material_transactions;
drop policy if exists material_txn_delete on public.material_transactions;
create policy material_txn_select on public.material_transactions for select to authenticated
  using (public.can_view_materials());
create policy material_txn_insert on public.material_transactions for insert to authenticated
  with check (public.can_record_materials());
create policy material_txn_update on public.material_transactions for update to authenticated
  using (public.is_admin()) with check (public.is_admin());
create policy material_txn_delete on public.material_transactions for delete to authenticated
  using (public.is_admin());

-- Reads go through these views so prices and suppliers are removed in the database,
-- not only hidden on the page. security_invoker is off so the mask can read the columns,
-- then the functions decide who sees them.
create or replace view public.material_stock
with (security_invoker = false) as
select
  i.id,
  i.code,
  i.name,
  i.category,
  i.unit,
  i.minimum_qty,
  i.storage_location,
  i.notes,
  i.active,
  i.project_id,
  case when public.can_see_material_money() then i.unit_cost else null end as unit_cost,
  case when public.can_see_suppliers() then i.supplier_id else null end as supplier_id,
  case when public.can_see_suppliers() then s.name else null end as supplier_name,
  public.material_balance(i.id, null) as available_qty
from public.material_items i
left join public.suppliers s on s.id = i.supplier_id
where public.can_view_materials();

create or replace view public.material_ledger
with (security_invoker = false) as
select
  t.id,
  t.material_item_id,
  t.project_id,
  t.kind,
  t.quantity,
  t.txn_date,
  t.reference,
  t.notes,
  t.created_at,
  i.name as material_name,
  i.code as material_code,
  i.unit,
  p.name as project_name,
  case when public.can_see_material_money() then t.unit_cost else null end as unit_cost,
  case when public.can_see_material_money() then t.amount else null end as amount,
  case when public.can_see_suppliers() then sup.name else null end as supplier_name
from public.material_transactions t
join public.material_items i on i.id = t.material_item_id
left join public.projects p on p.id = t.project_id
left join public.suppliers sup on sup.id = t.supplier_id
where public.can_view_materials();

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
  ), 0) + coalesce((
    select sum(t.amount) from public.material_transactions t
    where t.project_id = p.id and t.kind = 'issue'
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

revoke select on public.material_items from authenticated;
grant select (
  id, project_id, name, category, unit, minimum_qty, code, storage_location, notes, active, created_by, created_at
) on public.material_items to authenticated;
grant insert, update, delete on public.material_items to authenticated;

revoke select on public.material_transactions from authenticated;
grant select (
  id, material_item_id, project_id, kind, quantity, txn_date, reference, notes, created_by, created_at
) on public.material_transactions to authenticated;
grant insert, update, delete on public.material_transactions to authenticated;

grant select, insert, update, delete on public.suppliers to authenticated;
grant select on public.material_stock to authenticated;
grant select on public.material_ledger to authenticated;
grant usage, select on public.material_code_seq to authenticated;
