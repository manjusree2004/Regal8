import { saveAllocation } from "@/app/actions/procurement";
import { StageHead } from "@/components/materials-kit";
import { DataTable } from "@/components/studio-table";
import { qty } from "@/lib/format";
import { loadMaterialCentre, unitLabel } from "@/lib/materials";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export default async function AllocationPage({
  searchParams,
}: {
  searchParams: Promise<{ notice?: string; error?: string }>;
}) {
  const query = await searchParams;
  const data = await loadMaterialCentre();
  if (!data.access.view) return <p className="text-sm text-[#6f6b64]">This account cannot open project allocation.</p>;
  const supabase = await createClient();
  const allocations = supabase
    ? await supabase.from("material_allocations").select("id, project_id, material_item_id, allocated_qty, notes, created_at, projects(name), material_items(name, unit)").order("created_at", { ascending: false })
    : { data: [], error: { message: "Supabase is not connected." } };
  const issued = supabase
    ? await supabase.from("material_transactions").select("project_id, material_item_id, kind, quantity").not("project_id", "is", null)
    : { data: [], error: null };
  const moved = new Map<string, { issued: number; returned: number }>();
  for (const row of issued.data ?? []) {
    if (!row.project_id) continue;
    const key = `${row.project_id}:${row.material_item_id}`;
    const current = moved.get(key) ?? { issued: 0, returned: 0 };
    if (row.kind === "issue") current.issued += Number(row.quantity);
    if (row.kind === "return") current.returned += Number(row.quantity);
    moved.set(key, current);
  }
  const missing = allocations.error && /does not exist|schema cache|could not find/i.test(allocations.error.message);

  return (
    <section className="space-y-5">
      <StageHead step="06  Project allocation" title="Project allocation" note="Allocated is the quantity set aside. Issued is what left the store. Consumed here is issued and not returned. Remaining is allocated minus that use." />
      {query.notice === "saved" ? <p className="rounded-2xl border border-[#e6e1d8] bg-white px-4 py-3 text-sm">The allocation was saved.</p> : null}
      {query.error ? <p className="rounded-2xl border border-[#e6e1d8] bg-white px-4 py-3 text-sm text-[#8a4032]">{query.error}</p> : null}
      {missing ? <p className="text-sm text-[#6f6b64]">Allocation records are not on the database yet. Issuing stock to a project still works from the overview.</p> : null}
      {data.access.record && !missing ? (
        <form action={saveAllocation} className="grid gap-3 rounded-[22px] border border-[#e6e1d8] bg-white p-4 sm:grid-cols-2">
          <label className="text-sm text-[#6f6b64]">
            Project
            <select name="projectId" required className="mt-1 h-11 w-full rounded-xl border border-[#e6e1d8] px-3">
              <option value="">Choose a project</option>
              {data.projects.map((project) => <option key={project.id} value={project.id}>{project.name}</option>)}
            </select>
          </label>
          <label className="text-sm text-[#6f6b64]">
            Material
            <select name="materialId" required className="mt-1 h-11 w-full rounded-xl border border-[#e6e1d8] px-3">
              <option value="">Choose a material</option>
              {data.catalog.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
            </select>
          </label>
          <label className="text-sm text-[#6f6b64]">
            Allocated quantity
            <input name="quantity" type="number" min="0" step="0.001" required className="mt-1 h-11 w-full rounded-xl border border-[#e6e1d8] px-3" />
          </label>
          <label className="text-sm text-[#6f6b64]">
            Notes
            <input name="notes" className="mt-1 h-11 w-full rounded-xl border border-[#e6e1d8] px-3" />
          </label>
          <button className="h-11 rounded-full bg-[#c4a574] px-4 text-sm text-[#1c1c1a] sm:col-span-2 sm:w-fit">Save allocation</button>
        </form>
      ) : null}
      <DataTable
        columns={["Project", "Material", "Unit", "Allocated", "Issued", "Consumed", "Remaining"]}
        empty={missing ? "Allocation will appear after the database update." : "Nothing has been allocated yet."}
        rows={(allocations.data ?? []).map((row) => {
          const project = row.projects as { name?: string } | { name?: string }[] | null;
          const material = row.material_items as { name?: string; unit?: string } | { name?: string; unit?: string }[] | null;
          const projectName = Array.isArray(project) ? project[0]?.name : project?.name;
          const materialName = Array.isArray(material) ? material[0]?.name : material?.name;
          const unit = Array.isArray(material) ? material[0]?.unit : material?.unit;
          const flow = moved.get(`${row.project_id}:${row.material_item_id}`) ?? { issued: 0, returned: 0 };
          const consumed = Math.max(0, flow.issued - flow.returned);
          const remaining = Number(row.allocated_qty) - consumed;
          return {
            key: row.id,
            cells: [
              projectName || "—",
              materialName || "—",
              unit ? unitLabel(unit) : "—",
              qty(Number(row.allocated_qty)),
              qty(flow.issued),
              qty(consumed),
              qty(remaining),
            ],
          };
        })}
      />
    </section>
  );
}
