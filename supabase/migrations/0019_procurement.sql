-- Procurement prices, purchases, and project allocations.
-- Stock still moves only through material_transactions, and only once per purchase line.
-- Material codes stay on material_code_seq. This does not reset that sequence.

alter table public.material_items add column if not exists brand text;

alter table public.suppliers
  add column if not exists contact_person text,
  add column if not exists address text,
  add column if not exists categories text;

alter table public.material_items drop constraint if exists material_items_unit_check;
alter table public.material_items
  add constraint material_items_unit_check
  check (unit in (
    'bag', 'kg', 'tonne', 'litre', 'metre', 'square_foot', 'cubic_foot',
    'piece', 'square_metre', 'roll', 'drum'
  ));

create or replace function public.assign_material_code()
returns trigger
language plpgsql
as $$
begin
  if tg_op = 'UPDATE' then
    new.code := old.code;
    return new;
  end if;
  if new.code is null or btrim(new.code) = '' then
    new.code := 'MAT-' || lpad(nextval('public.material_code_seq')::text, 4, '0');
  end if;
  return new;
end;
$$;

create table if not exists public.purchases (
  id uuid primary key default gen_random_uuid(),
  supplier_id uuid references public.suppliers (id),
  invoice_no text,
  invoice_date date,
  purchase_date date not null default current_date,
  project_id uuid references public.projects (id),
  currency text not null default 'AED',
  notes text,
  tax numeric(14,2) not null default 0 check (tax >= 0),
  status text not null default 'draft' check (status in ('draft', 'verified')),
  created_by uuid references public.profiles (id),
  created_at timestamptz not null default now()
);

create unique index if not exists purchases_invoice_unique
  on public.purchases (supplier_id, lower(btrim(invoice_no)))
  where invoice_no is not null and btrim(invoice_no) <> '';

create table if not exists public.purchase_items (
  id uuid primary key default gen_random_uuid(),
  purchase_id uuid not null references public.purchases (id) on delete cascade,
  material_item_id uuid not null references public.material_items (id),
  specification text,
  quantity numeric(14,3) not null check (quantity > 0),
  unit text not null,
  unit_price numeric(14,2) not null check (unit_price >= 0),
  transaction_id uuid references public.material_transactions (id),
  created_at timestamptz not null default now()
);

create unique index if not exists purchase_items_one_post
  on public.purchase_items (transaction_id)
  where transaction_id is not null;

create table if not exists public.price_history (
  id uuid primary key default gen_random_uuid(),
  material_item_id uuid references public.material_items (id) on delete set null,
  supplier_id uuid references public.suppliers (id) on delete set null,
  specification text,
  unit text,
  unit_price numeric(14,2) not null check (unit_price >= 0),
  currency text not null default 'AED',
  observed_on date,
  source text,
  purchase_item_id uuid references public.purchase_items (id) on delete set null,
  created_at timestamptz not null default now()
);

create table if not exists public.price_baselines (
  id uuid primary key default gen_random_uuid(),
  version text not null,
  filename text,
  storage_path text,
  status text not null default 'review' check (status in ('review', 'active', 'archived')),
  uploaded_by uuid references public.profiles (id),
  material_count integer not null default 0,
  supplier_count integer not null default 0,
  notes text,
  created_at timestamptz not null default now()
);

create unique index if not exists price_baselines_one_active
  on public.price_baselines (status)
  where status = 'active';

create table if not exists public.price_baseline_items (
  id uuid primary key default gen_random_uuid(),
  baseline_id uuid not null references public.price_baselines (id) on delete cascade,
  material_code text,
  material_item_id uuid references public.material_items (id) on delete set null,
  name text not null,
  category text,
  brand text,
  specification text,
  unit text,
  supplier_name text,
  supplier_id uuid references public.suppliers (id) on delete set null,
  base_price numeric(14,2),
  minimum_price numeric(14,2),
  maximum_price numeric(14,2),
  currency text default 'AED',
  quantity numeric(14,3),
  source_reference text,
  verification_status text,
  row_status text not null default 'pending' check (row_status in ('pending', 'approved', 'rejected', 'error')),
  row_error text,
  created_at timestamptz not null default now()
);

create table if not exists public.material_allocations (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects (id) on delete cascade,
  material_item_id uuid not null references public.material_items (id),
  allocated_qty numeric(14,3) not null check (allocated_qty >= 0),
  notes text,
  created_by uuid references public.profiles (id),
  created_at timestamptz not null default now()
);

alter table public.purchases enable row level security;
alter table public.purchase_items enable row level security;
alter table public.price_history enable row level security;
alter table public.price_baselines enable row level security;
alter table public.price_baseline_items enable row level security;
alter table public.material_allocations enable row level security;

drop policy if exists purchases_read on public.purchases;
drop policy if exists purchases_write on public.purchases;
create policy purchases_read on public.purchases for select to authenticated
  using (public.can_record_materials() or public.can_see_material_money());
create policy purchases_write on public.purchases for all to authenticated
  using (public.can_record_materials()) with check (public.can_record_materials());

drop policy if exists purchase_items_read on public.purchase_items;
drop policy if exists purchase_items_write on public.purchase_items;
create policy purchase_items_read on public.purchase_items for select to authenticated
  using (public.can_record_materials() or public.can_see_material_money());
create policy purchase_items_write on public.purchase_items for all to authenticated
  using (public.can_record_materials()) with check (public.can_record_materials());

drop policy if exists price_history_read on public.price_history;
drop policy if exists price_history_write on public.price_history;
create policy price_history_read on public.price_history for select to authenticated
  using (public.can_record_materials() or public.can_see_material_money());
create policy price_history_write on public.price_history for insert to authenticated
  with check (public.can_record_materials() or public.is_admin());

drop policy if exists price_baselines_read on public.price_baselines;
drop policy if exists price_baselines_write on public.price_baselines;
create policy price_baselines_read on public.price_baselines for select to authenticated
  using (public.can_view_materials());
create policy price_baselines_write on public.price_baselines for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

drop policy if exists price_baseline_items_read on public.price_baseline_items;
drop policy if exists price_baseline_items_write on public.price_baseline_items;
create policy price_baseline_items_read on public.price_baseline_items for select to authenticated
  using (public.can_view_materials());
create policy price_baseline_items_write on public.price_baseline_items for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

drop policy if exists material_allocations_read on public.material_allocations;
drop policy if exists material_allocations_write on public.material_allocations;
create policy material_allocations_read on public.material_allocations for select to authenticated
  using (public.can_view_materials());
create policy material_allocations_write on public.material_allocations for all to authenticated
  using (public.can_record_materials()) with check (public.can_record_materials());

grant select, insert, update, delete on public.purchases to authenticated;
grant select, insert, update, delete on public.purchase_items to authenticated;
grant select, insert on public.price_history to authenticated;
grant select, insert, update, delete on public.price_baselines to authenticated;
grant select, insert, update, delete on public.price_baseline_items to authenticated;
grant select, insert, update, delete on public.material_allocations to authenticated;

insert into storage.buckets (id, name, public)
values ('price-lists', 'price-lists', false)
on conflict (id) do update set public = false;

drop policy if exists price_lists_read on storage.objects;
drop policy if exists price_lists_write on storage.objects;
create policy price_lists_read on storage.objects for select to authenticated
  using (bucket_id = 'price-lists' and public.is_admin());
create policy price_lists_write on storage.objects for insert to authenticated
  with check (bucket_id = 'price-lists' and public.is_admin());
