import { StageHead, StatusPill } from "@/components/materials-kit";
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

  return (
    <section className="space-y-4">
      <StageHead step="05  Inventory" title="Inventory" note="Available stock is opening plus received, minus issued, plus adjustments. The available column is the store balance." />
      <form className="grid gap-3 rounded-[22px] border border-[#e6e1d8] bg-white p-3 sm:grid-cols-3 lg:items-end">
        <label className="text-sm text-[#6f6b64]">
          Category
          <select name="category" defaultValue={filters.category ?? ""} className="mt-1 h-11 w-full rounded-xl border border-[#e6e1d8] px-3">
            <option value="">All categories</option>
            {data.categories.map((category) => <option key={category} value={category}>{category}</option>)}
          </select>
        </label>
        <label className="text-sm text-[#6f6b64]">
          Stock
          <select name="stock" defaultValue={filters.stock ?? ""} className="mt-1 h-11 w-full rounded-xl border border-[#e6e1d8] px-3">
            <option value="">All</option>
            <option value="low">Low stock</option>
          </select>
        </label>
        <label className="text-sm text-[#6f6b64]">
          Search
          <input name="q" defaultValue={filters.q ?? ""} className="mt-1 h-11 w-full rounded-xl border border-[#e6e1d8] px-3" />
        </label>
      </form>
      <DataTable
        columns={["Material", "Unit", "Opening", "Received", "Issued", "Adjustments", "Available", "Status"]}
        empty="No materials match."
        rows={data.items.map((item) => {
          const move = byItem.get(item.id) ?? { received: 0, issued: 0, adjustments: 0 };
          const opening = item.available_qty - move.received + move.issued - move.adjustments;
          return {
            key: item.id,
            href: `/materials/${item.id}`,
            cells: [
              item.name,
              unitLabel(item.unit),
              qty(opening),
              qty(move.received),
              qty(move.issued),
              qty(move.adjustments),
              qty(item.available_qty),
              isLowStock(item) ? <StatusPill tone="warn">Low</StatusPill> : item.available_qty > 0 ? <StatusPill tone="good">In stock</StatusPill> : <StatusPill tone="bad">Out</StatusPill>,
            ],
          };
        })}
      />
    </section>
  );
}
