import Link from "@/components/intent-link";
import { DataTable } from "@/components/studio-table";
import { isLowStock, loadMaterialCentre, unitLabel } from "@/lib/materials";
import { money, qty } from "@/lib/format";

export const dynamic = "force-dynamic";

export default async function MaterialMasterPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; category?: string; stock?: string }>;
}) {
  const filters = await searchParams;
  const data = await loadMaterialCentre(filters);
  if (!data.access.view) return <p className="text-sm text-[#6f6b64]">This account cannot open the material master.</p>;

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-[32px] font-semibold tracking-[-0.03em]">Material master</h1>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-[#6f6b64]">Each material keeps one system code. The code is assigned when the material is saved, and it is not typed or changed.</p>
        </div>
        {data.access.admin ? (
          <Link href="/materials/new" className="inline-flex h-11 items-center rounded-full bg-[#c4a574] px-4 text-sm text-[#1c1c1a]">Add material</Link>
        ) : null}
      </div>
      <form className="grid gap-3 rounded-[22px] border border-[#e6e1d8] bg-white p-3 sm:grid-cols-2 lg:grid-cols-[1fr_1fr_1.4fr_auto] lg:items-end">
        <label className="text-sm text-[#6f6b64]">
          Category
          <select name="category" defaultValue={filters.category ?? ""} className="mt-1 h-11 w-full rounded-xl border border-[#e6e1d8] px-3">
            <option value="">All categories</option>
            {data.categories.map((category) => <option key={category} value={category}>{category}</option>)}
          </select>
        </label>
        <label className="text-sm text-[#6f6b64]">
          Status
          <select name="stock" defaultValue={filters.stock ?? ""} className="mt-1 h-11 w-full rounded-xl border border-[#e6e1d8] px-3">
            <option value="">All</option>
            <option value="low">Low stock</option>
          </select>
        </label>
        <label className="text-sm text-[#6f6b64] sm:col-span-2 lg:col-span-1">
          Search
          <input name="q" defaultValue={filters.q ?? ""} placeholder="Name, code, specification" className="mt-1 h-11 w-full rounded-xl border border-[#e6e1d8] px-3" />
        </label>
        <button className="h-11 rounded-full bg-[#1c1c1a] px-5 text-sm text-white">Search</button>
      </form>
      <DataTable
        columns={["Code", "Material", "Specification", "Unit", "On hand", "Status", ...(data.access.money ? ["Base price"] : [])]}
        empty="No materials match."
        rows={data.items.map((item) => ({
          key: item.id,
          href: data.access.admin ? `/materials/${item.id}/edit` : `/materials/${item.id}`,
          cells: [
            item.code || "—",
            item.name,
            item.specification || "—",
            unitLabel(item.unit),
            qty(item.available_qty),
            !item.active ? "Inactive" : isLowStock(item) ? "Low" : "Active",
            ...(data.access.money ? [item.unit_cost === null ? "—" : money(item.unit_cost)] : []),
          ],
        }))}
      />
    </section>
  );
}
