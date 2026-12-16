import { FileButton } from "@/components/file-button";
import Link from "@/components/intent-link";
import { AdminDelete } from "@/components/admin-delete";
import { EquipmentForm, ResourceUpload } from "@/components/resource-forms";
import { PermitProcess } from "@/components/permit-process";
import { DataTable } from "@/components/studio-table";
import { ActionMenu, JumpSelect, ModuleBar } from "@/components/module-nav";
import { shortDate } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";
import { loadStudioSession } from "@/lib/studio";
import { loadStudioList, optionLabel } from "@/lib/studio-options";

export const dynamic = "force-dynamic";

export default async function ResourcesPage({
  searchParams,
}: {
  searchParams: Promise<{ category?: string; view?: string }>;
}) {
  const filters = await searchParams;
  const session = await loadStudioSession();
  if (!session.configured || !session.signedIn) {
    return (
      <section>
        <h1 className="text-[32px] font-semibold tracking-[-0.03em]">Resources</h1>
        <p className="mt-3 text-sm text-[#6f6b64]">Sign in to see drawings, equipment, and stock.</p>
      </section>
    );
  }

  const folders = await loadStudioList("document_category");
  const categories = [{ value: "", label: "All categories" }, ...folders.rows.map((row) => ({ value: row.name, label: optionLabel(row.name) }))];
  const category = categories.some((item) => item.value === filters.category) ? filters.category ?? "" : "";
  const view = filters.view === "equipment" || filters.view === "upload" || filters.view === "permits" ? filters.view : "files";
  const supabase = await createClient();
  const documentsQuery = supabase?.from("documents").select("id, title, category, created_at, project_id, projects(name)").eq("archived", false).or("current_path.is.null,current_path.not.like.site-photos/*").order("created_at", { ascending: false }).limit(80);
  const [files, equipment, stock, projects] = supabase
    ? await Promise.all([
        category ? documentsQuery!.eq("category", category) : documentsQuery!,
        supabase.from("equipment_items").select("id, name, category, ownership, provider, projects(name)").order("name"),
        supabase.from("material_stock").select("id", { count: "exact", head: true }),
        supabase.from("projects").select("id, name").order("name"),
      ])
    : [null, null, null, null];

  const documents = (files && "data" in files ? files.data ?? [] : []).filter((row) => !category || row.category === category);
  const canDelete = session.role === "admin";
  const equipmentRows = equipment && "data" in equipment ? equipment.data ?? [] : [];
  const projectRows = projects && "data" in projects ? projects.data ?? [] : [];
  const stockCount = stock && "count" in stock ? stock.count ?? 0 : null;

  return (
    <section className="space-y-5">
      <ModuleBar title="Resources" note="Drawings, equipment, and studio stock from saved records.">
        <JumpSelect
          label="Show"
          param="view"
          path="/resources"
          value={view}
          options={[
            { value: "files", label: "Files" },
            { value: "equipment", label: "Equipment" },
            { value: "permits", label: "Permit process" },
            { value: "upload", label: "Upload" },
          ]}
        />
        {view === "files" ? (
          <JumpSelect
            label="Category"
            param="category"
            path="/resources"
            value={category}
            options={categories}
          />
        ) : null}
        <Link href="/materials" className="inline-flex h-11 items-center rounded-full border border-[#e6e1d8] bg-white px-4 text-sm shadow-sm">
          Studio stock
        </Link>
        <ActionMenu
          label="Open"
          items={[
            { href: "/resources?view=upload", label: "Upload a file" },
            { href: "/resources?view=equipment", label: "Equipment" },
            { href: "/resources?view=permits", label: "Permit process" },
          ]}
        />
      </ModuleBar>

      {view === "permits" ? <PermitProcess /> : (
      <div className="grid gap-3 sm:grid-cols-3">
        <Count label="Files" value={String(documents.length)} />
        <Count label="Equipment" value={String(equipmentRows.length)} />
        <Count label="Stock lines" value={stockCount === null ? "—" : String(stockCount)} />
      </div>
      )}

      {view === "upload" ? (
        <article className="rounded-[22px] border border-[#e6e1d8] bg-white p-5">
          <h2 className="text-lg font-semibold">Upload</h2>
          <p className="mt-1 text-sm text-[#6f6b64]">A drawing or photograph, kept with the project you choose.</p>
          <div className="mt-4 max-w-lg">
            <ResourceUpload projects={projectRows} categories={folders.names.map((name) => ({ value: name, label: optionLabel(name) }))} />
          </div>
        </article>
      ) : null}

      {view === "files" ? (
        <article className="rounded-[22px] border border-[#e6e1d8] bg-white p-5">
          <h2 className="text-lg font-semibold">Files</h2>
          {files && "error" in files && files.error ? <p className="mt-3 text-sm text-[#8a4032]">{files.error.message}</p> : null}
          <div className="mt-4">
            <DataTable
              columns={["File", "Category", "Project", "Saved", "", ...(canDelete ? ["Delete"] : [])]}
              empty="No files in this category yet."
              rows={documents.map((row) => {
                return {
                  key: row.id,
                  cells: [
                    row.title,
                    row.category,
                    projectName(row.projects),
                    shortDate(String(row.created_at).slice(0, 10)),
                    <FileButton key={row.id} title={row.title} className="rounded-full bg-[#1c1c1a] px-3 py-1.5 text-xs text-white" href={`/resources/open/${row.id}`}>Open</FileButton>,
                    ...(canDelete ? [<AdminDelete key={`${row.id}-delete`} id={row.id} kind="document" name={row.title} />] : []),
                  ],
                };
              })}
            />
          </div>
        </article>
      ) : null}

      {view === "equipment" ? (
        <article className="rounded-[22px] border border-[#e6e1d8] bg-white p-5">
          <h2 className="text-lg font-semibold">Equipment</h2>
          <div className="mt-4">
            <DataTable
              columns={["Equipment", "Category", "Project", "Provider", "Ownership", ...(canDelete ? ["Delete"] : [])]}
              empty="No equipment is saved yet."
              rows={equipmentRows.map((row) => ({
                key: row.id,
                cells: [
                  row.name,
                  row.category || "—",
                  projectName(row.projects),
                  row.provider || "—",
                  <span key={row.id} className={`rounded-full px-3 py-1 text-xs capitalize ${row.ownership === "owned" ? "bg-[#e7f6ee] text-[#2f7d57]" : "bg-[#f3ead7] text-[#8a6232]"}`}>{row.ownership}</span>,
                  ...(canDelete ? [<AdminDelete key={`${row.id}-delete`} id={row.id} kind="equipment" name={row.name} />] : []),
                ],
              }))}
            />
          </div>
          <div className="mt-6 border-t border-[#f0ece6] pt-5">
            <h3 className="text-sm font-semibold">Add equipment</h3>
            <div className="mt-3">
              <EquipmentForm projects={projectRows} />
            </div>
          </div>
        </article>
      ) : null}
    </section>
  );
}

function projectName(value: { name?: string } | { name?: string }[] | null) {
  if (Array.isArray(value)) return value[0]?.name || "No project";
  return value?.name || "No project";
}

function Count({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-[22px] border border-[#e6e1d8] bg-white px-5 py-4">
      <p className="text-xs text-[#8a857c]">{label}</p>
      <p className="mt-1 text-2xl font-semibold tracking-[-0.03em]">{value}</p>
    </div>
  );
}
