import { AutoForm } from "@/components/auto-form";
import { FilterSelect, GoldButton, ModuleScreen, SearchField, StatusPill } from "@/components/materials-kit";
import { DataTable } from "@/components/studio-table";
import { loadMaterialCentre, unitLabel } from "@/lib/materials";
import { money } from "@/lib/format";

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
    <ModuleScreen
      step={2}
      title="Material Master (Material Register)"
      crumb={[{ href: "/materials", label: "Materials" }, { label: "Material Master" }]}
      heading="Material Master"
      note="Manage material items, categories and units."
      action={data.access.admin ? <GoldButton href="/materials/new">Add Material</GoldButton> : null}
    >
      <AutoForm action="/materials/master" className="grid gap-3 sm:grid-cols-[1fr_220px]">
        <SearchField name="q" defaultValue={filters.q ?? ""} placeholder="Search material..." />
        <FilterSelect name="category" defaultValue={filters.category ?? ""}>
          <option value="">All Categories</option>
          {data.categories.map((category) => <option key={category} value={category}>{category}</option>)}
        </FilterSelect>
        {filters.stock ? <input type="hidden" name="stock" value={filters.stock} /> : null}
      </AutoForm>
      <DataTable
        columns={["Code", "Material Name", "Category", "Unit", "Base Price", "Status"]}
        empty="No materials match."
        rows={data.items.map((item) => ({
          key: item.id,
          href: data.access.admin ? `/materials/${item.id}/edit` : `/materials/${item.id}`,
          cells: [
            item.code || "—",
            item.name,
            item.category || "—",
            unitLabel(item.unit),
            data.access.money ? (item.unit_cost === null ? "—" : money(item.unit_cost)) : "—",
            !item.active ? <StatusPill tone="muted">Inactive</StatusPill> : <StatusPill tone="good">Active</StatusPill>,
          ],
        }))}
      />
    </ModuleScreen>
  );
}
