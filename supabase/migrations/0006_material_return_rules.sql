-- Run once after 0005_material_returns.sql.
-- Returns put quantity back into stock and record the project it came from.

create or replace function public.material_signed_qty(kind public.material_txn_kind, quantity numeric)
returns numeric
language sql
immutable
as $$
  select case
    when kind::text in ('receipt', 'return') then abs(quantity)
    when kind::text = 'adjustment' then quantity
    else -abs(quantity)
  end
$$;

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
  if new.kind = 'return' and new.project_id is null then
    raise exception 'Choose the project returning this material';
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
