-- Business lists an admin edits in General settings.
-- Safe to run again. Does not rewrite workers, snags, projects, payments, or documents.
-- Photographs stays protected because site photos are documents in that folder.
-- Reversal: drop the triggers and functions, drop table studio_options,
-- and alter documents.category back to document_category only if every stored value is still one of the old enum labels.

create table if not exists public.studio_options (
  id uuid primary key default gen_random_uuid(),
  list_key text not null check (list_key in (
    'worker_trade', 'payment_category', 'snag_category', 'site_stage', 'building_preset', 'document_category'
  )),
  name text not null check (length(btrim(name)) > 0 and length(name) <= 80),
  active boolean not null default true,
  protected boolean not null default false,
  created_at timestamptz not null default now()
);

create unique index if not exists studio_options_list_name_idx
  on public.studio_options (list_key, lower(name));

alter table public.studio_options enable row level security;

drop policy if exists studio_options_select on public.studio_options;
create policy studio_options_select on public.studio_options
  for select to authenticated using (true);

drop policy if exists studio_options_write on public.studio_options;
create policy studio_options_write on public.studio_options
  for all to authenticated
  using (public.is_admin())
  with check (public.is_admin());

grant select, insert, update, delete on public.studio_options to authenticated;

create or replace function public.protect_studio_option()
returns trigger
language plpgsql
as $$
begin
  if old.protected and (
    new.name is distinct from old.name
    or new.active is distinct from true
    or new.list_key is distinct from old.list_key
    or new.protected is distinct from true
  ) then
    raise exception 'This value is part of the application and cannot be renamed or switched off.';
  end if;
  return new;
end;
$$;

drop trigger if exists studio_options_protect on public.studio_options;
create trigger studio_options_protect
  before update on public.studio_options
  for each row execute function public.protect_studio_option();

create or replace function public.protect_studio_option_delete()
returns trigger
language plpgsql
as $$
begin
  if old.protected then
    raise exception 'This value is part of the application and cannot be removed.';
  end if;
  return old;
end;
$$;

drop trigger if exists studio_options_protect_delete on public.studio_options;
create trigger studio_options_protect_delete
  before delete on public.studio_options
  for each row execute function public.protect_studio_option_delete();

revoke all on function public.protect_studio_option() from public, anon, authenticated;
revoke all on function public.protect_studio_option_delete() from public, anon, authenticated;

insert into public.studio_options (list_key, name, active, protected)
select seed.list_key, seed.name, true, seed.protected
from (
  values
    ('worker_trade', 'Carpenter', false),
    ('worker_trade', 'Mason', false),
    ('worker_trade', 'Helper', false),
    ('worker_trade', 'Painter', false),
    ('worker_trade', 'Electrician', false),
    ('worker_trade', 'Plumber', false),
    ('worker_trade', 'Steel fixer', false),
    ('worker_trade', 'Welder', false),
    ('worker_trade', 'Tile mason', false),
    ('worker_trade', 'Labour', false),
    ('worker_trade', 'Supervisor', false),
    ('payment_category', 'Materials', false),
    ('payment_category', 'Labour', false),
    ('payment_category', 'Equipment', false),
    ('payment_category', 'Transportation', false),
    ('payment_category', 'Fuel', false),
    ('payment_category', 'Food', false),
    ('payment_category', 'Tools', false),
    ('payment_category', 'Miscellaneous', false),
    ('snag_category', 'Civil Work', false),
    ('snag_category', 'Electrical', false),
    ('snag_category', 'Plumbing', false),
    ('snag_category', 'Flooring and Tiles', false),
    ('snag_category', 'Painting and Finishing', false),
    ('snag_category', 'Carpentry', false),
    ('snag_category', 'Interior Work', false),
    ('snag_category', 'Fixtures and Fittings', false),
    ('snag_category', 'Alteration', false),
    ('snag_category', 'Other', false),
    ('site_stage', 'Site preparation', false),
    ('site_stage', 'Excavation', false),
    ('site_stage', 'Foundation', false),
    ('site_stage', 'Structure', false),
    ('site_stage', 'Blockwork', false),
    ('site_stage', 'MEP rough-in', false),
    ('site_stage', 'Plastering', false),
    ('site_stage', 'Waterproofing', false),
    ('site_stage', 'Tiling', false),
    ('site_stage', 'Ceiling', false),
    ('site_stage', 'Painting', false),
    ('site_stage', 'Joinery', false),
    ('site_stage', 'Fit-out', false),
    ('site_stage', 'Finishing', false),
    ('site_stage', 'Snagging', false),
    ('site_stage', 'Handover', false),
    ('building_preset', 'G', false),
    ('building_preset', 'G+1', false),
    ('building_preset', 'G+2', false),
    ('building_preset', 'G+3', false),
    ('building_preset', 'G+4', false),
    ('document_category', 'drawings', false),
    ('document_category', 'plans', false),
    ('document_category', 'interior', false),
    ('document_category', 'contracts', false),
    ('document_category', 'quotations', false),
    ('document_category', 'invoices', false),
    ('document_category', 'bills', false),
    ('document_category', 'receipts', false),
    ('document_category', 'photographs', true),
    ('document_category', 'reports', false),
    ('document_category', 'people', false)
) as seed(list_key, name, protected)
where not exists (
  select 1 from public.studio_options existing
  where existing.list_key = seed.list_key and lower(existing.name) = lower(seed.name)
);

insert into public.studio_options (list_key, name, active, protected)
select 'worker_trade', btrim(trade), true, false
from public.workers
where trade is not null and btrim(trade) <> '' and length(btrim(trade)) <= 80
  and not exists (
    select 1 from public.studio_options existing
    where existing.list_key = 'worker_trade' and lower(existing.name) = lower(btrim(trade))
  );

insert into public.studio_options (list_key, name, active, protected)
select 'payment_category', btrim(expense_category), true, false
from public.payment_requests
where expense_category is not null and btrim(expense_category) <> '' and length(btrim(expense_category)) <= 80
  and not exists (
    select 1 from public.studio_options existing
    where existing.list_key = 'payment_category' and lower(existing.name) = lower(btrim(expense_category))
  );

insert into public.studio_options (list_key, name, active, protected)
select 'snag_category', btrim(category), true, false
from public.snags
where category is not null and btrim(category) <> '' and length(btrim(category)) <= 80
  and not exists (
    select 1 from public.studio_options existing
    where existing.list_key = 'snag_category' and lower(existing.name) = lower(btrim(category))
  );

insert into public.studio_options (list_key, name, active, protected)
select 'building_preset', btrim(building_config), true, false
from public.projects
where building_config is not null and btrim(building_config) <> '' and length(btrim(building_config)) <= 80
  and not exists (
    select 1 from public.studio_options existing
    where existing.list_key = 'building_preset' and lower(existing.name) = lower(btrim(building_config))
  );

do $$
begin
  if exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'documents' and column_name = 'category' and udt_name = 'document_category'
  ) then
    alter table public.documents alter column category type text using category::text;
  end if;
end $$;

alter table public.documents drop constraint if exists documents_category_not_blank;
alter table public.documents add constraint documents_category_not_blank check (length(btrim(category)) > 0);

insert into public.studio_options (list_key, name, active, protected)
select 'document_category', btrim(category), true, lower(btrim(category)) = 'photographs'
from public.documents
where btrim(category) <> '' and length(btrim(category)) <= 80
  and not exists (
    select 1 from public.studio_options existing
    where existing.list_key = 'document_category' and lower(existing.name) = lower(btrim(category))
  );
