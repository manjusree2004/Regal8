import { AdminDelete } from "@/components/admin-delete";
import { AutoForm } from "@/components/auto-form";
import { MaterialProjects } from "@/components/material-projects";
import { FilterSelect, GoldButton, ModuleScreen, SearchField, StatusPill } from "@/components/materials-kit";
import { DataTable } from "@/components/studio-table";
import { money, qty } from "@/lib/format";
import { isLowStock, loadMaterialCentre, unitLabel } from "@/lib/materials";

export const dynamic = "force-dynamic";

export default async function MaterialMasterPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; category?: string; stock?: string }>;
}) {
  const filters = await searchParams;
  const data = await loadMaterialCentre(filters);
  if (!data.access.view) return <p className="text-sm text-[#6f6b64]">This account cannot open the material master.</p>;
  const rows = data.items.filter((item) => {
    if (filters.stock === "out") return item.active && item.available_qty <= 0;
    if (filters.stock === "low") return isLowStock(item);
    return true;
  });

  return (
    <ModuleScreen
      step={2}
      title="Material Master (Material Register)"
      crumb={[{ href: "/materials", label: "Materials" }, { label: "Material Master" }]}
      heading="Material Master"
      note="Material items, where they are stored, what is on hand, and which projects use them."
      action={data.access.admin ? <GoldButton href="/materials/new">Add Material</GoldButton> : null}
    >
      <AutoForm action="/materials/master" className="grid gap-3 sm:grid-cols-3">
        <SearchField name="q" defaultValue={filters.q ?? ""} placeholder="Search material..." />
        <FilterSelect name="category" defaultValue={filters.category ?? ""}>
          <option value="">All Categories</option>
          {data.categories.map((category) => <option key={category} value={category}>{category}</option>)}
        </FilterSelect>
        <FilterSelect name="stock" defaultValue={filters.stock ?? ""}>
          <option value="">All stock</option>
          <option value="low">Low stock</option>
          <option value="out">Out of stock</option>
        </FilterSelect>
      </AutoForm>
      <DataTable
        columns={["Code", "Material Name", "Category", "Location", "On hand", "Base Price", "Status", ...(data.access.money ? ["Value"] : []), ...(data.access.admin ? ["Delete"] : [])]}
        empty="No materials match."
        rows={rows.map((item) => ({
          key: item.id,
          href: data.access.admin ? `/materials/${item.id}/edit` : `/materials/${item.id}`,
          cells: [
            item.code || "—",
            item.name,
            item.category || "—",
            item.storage_location || "—",
            `${qty(item.available_qty)} ${unitLabel(item.unit)}`,
            data.access.money ? (item.unit_cost === null ? "—" : money(item.unit_cost)) : "—",
            !item.active ? <StatusPill tone="muted">Inactive</StatusPill> : item.available_qty <= 0 ? <StatusPill tone="bad">Out</StatusPill> : isLowStock(item) ? <StatusPill tone="warn">Low</StatusPill> : <StatusPill tone="good">Active</StatusPill>,
            ...(data.access.money ? [item.unit_cost === null ? "—" : money(item.available_qty * item.unit_cost)] : []),
            ...(data.access.admin ? [<AdminDelete key="delete" id={item.id} kind="material" name={item.name} />] : []),
          ],
        }))}
      />
      <MaterialProjects />
    </ModuleScreen>
  );
}
