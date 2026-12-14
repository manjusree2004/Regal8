import { AutoForm } from "@/components/auto-form";
import { FilterSelect, ModuleScreen, SearchField, StatusPill } from "@/components/materials-kit";
import { DataTable } from "@/components/studio-table";
import { qty } from "@/lib/format";
import { isLowStock, loadMaterialCentre, unitLabel } from "@/lib/materials";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

type Move = { material_item_id: string; kind: string; quantity: number };

export default async function InventoryPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; category?: string; stock?: string }>;
}) {
  const filters = await searchParams;
  const data = await loadMaterialCentre(filters);
  if (!data.access.view) return <p className="text-sm text-[#6f6b64]">This account cannot open inventory.</p>;
  const supabase = await createClient();
  const moves = supabase
    ? await supabase.from("material_transactions").select("material_item_id, kind, quantity")
    : { data: [] as Move[], error: null };
  const byItem = new Map<string, { received: number; issued: number; adjustments: number }>();
  for (const move of (moves.data ?? []) as Move[]) {
    const current = byItem.get(move.material_item_id) ?? { received: 0, issued: 0, adjustments: 0 };
    const quantity = Number(move.quantity);
    if (move.kind === "receipt" || move.kind === "return") current.received += quantity;
    else if (move.kind === "issue") current.issued += quantity;
    else if (move.kind === "adjustment") current.adjustments += quantity;
    else if (move.kind === "damage" || move.kind === "waste") current.adjustments -= Math.abs(quantity);
    byItem.set(move.material_item_id, current);
  }
  const visible = data.items.filter((item) => {
    if (filters.stock === "in") return item.active && item.available_qty > 0 && !isLowStock(item);
    if (filters.stock === "low") return isLowStock(item);
    if (filters.stock === "out") return item.active && item.available_qty <= 0;
    if (filters.stock === "inactive") return !item.active;
    return true;
  });

  return (
    <ModuleScreen
      step={5}
      title="Inventory / Stock Status"
      crumb={[{ href: "/materials", label: "Materials" }, { label: "Inventory" }]}
      heading="Inventory"
      note="Current stock position and material availability."
    >
      <AutoForm action="/materials/inventory" className="grid gap-3 sm:grid-cols-3">
        <FilterSelect name="category" defaultValue={filters.category ?? ""}>
          <option value="">All Categories</option>
          {data.categories.map((category) => <option key={category} value={category}>{category}</option>)}
        </FilterSelect>
        <FilterSelect name="stock" defaultValue={filters.stock ?? ""}>
          <option value="">All Status</option>
          <option value="in">In Stock</option>
          <option value="low">Low Stock</option>
          <option value="out">Out of Stock</option>
          <option value="inactive">Inactive</option>
        </FilterSelect>
        <SearchField name="q" defaultValue={filters.q ?? ""} placeholder="Search material..." />
      </AutoForm>
      <DataTable
        columns={["Material", "Unit", "Opening", "Received", "Issued", "Available", "Status"]}
        empty="No materials match."
        rows={visible.map((item) => {
          const move = byItem.get(item.id) ?? { received: 0, issued: 0, adjustments: 0 };
          const opening = item.available_qty - move.received + move.issued - move.adjustments;
          const status = !item.active
            ? <StatusPill tone="muted">Inactive</StatusPill>
            : item.available_qty <= 0
              ? <StatusPill tone="bad">Out of Stock</StatusPill>
              : isLowStock(item)
                ? <StatusPill tone="warn">Low Stock</StatusPill>
                : <StatusPill tone="good">In Stock</StatusPill>;
          return {
            key: item.id,
            href: `/materials/${item.id}`,
            cells: [
              item.name,
              unitLabel(item.unit),
              qty(opening),
              qty(move.received),
              qty(move.issued),
              qty(item.available_qty),
              status,
            ],
          };
        })}
      />
    </ModuleScreen>
  );
}
