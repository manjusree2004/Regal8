import Link from "next/link";
import { EquipmentForm, ResourceUpload } from "@/components/resource-forms";
import { ActionMenu, JumpSelect, ModuleBar } from "@/components/module-nav";
import { shortDate } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";
import { loadStudioSession } from "@/lib/studio";

export const dynamic = "force-dynamic";

const categories = [
  ["", "All categories"],
  ["drawings", "Drawings"],
  ["plans", "Plans"],
  ["interior", "Interior"],
  ["contracts", "Contracts"],
  ["quotations", "Quotations"],
  ["invoices", "Invoices"],
  ["bills", "Bills"],
  ["receipts", "Receipts"],
  ["photographs", "Photographs"],
  ["reports", "Reports"],
  ["people", "People"],
] as const;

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

  const category = categories.some((item) => item[0] === filters.category) ? filters.category ?? "" : "";
  const view = filters.view === "equipment" || filters.view === "upload" ? filters.view : "files";
  const supabase = await createClient();
  const documentsQuery = supabase?.from("documents").select("id, title, category, created_at, current_path, project_id, projects(name)").eq("archived", false).order("created_at", { ascending: false }).limit(80);
  const [files, equipment, stock, projects] = supabase
    ? await Promise.all([
        category ? documentsQuery!.eq("category", category) : documentsQuery!,
        supabase.from("equipment_items").select("id, name, category, ownership, provider, projects(name)").order("name"),
        supabase.from("material_stock").select("id", { count: "exact", head: true }),
        supabase.from("projects").select("id, name").order("name"),
      ])
    : [null, null, null, null];

  const documents = (files && "data" in files ? files.data ?? [] : []).filter((row) => !category || row.category === category);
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
            { value: "upload", label: "Upload" },
          ]}
        />
        {view === "files" ? (
          <JumpSelect
            label="Category"
            param="category"
            path="/resources"
            value={category}
            options={categories.map(([value, label]) => ({ value, label }))}
          />
        ) : null}
        <ActionMenu
          label="Open"
          items={[
            { href: "/resources?view=upload", label: "Upload a file" },
            { href: "/resources?view=equipment", label: "Equipment" },
            { href: "/materials", label: "Studio stock" },
          ]}
        />
      </ModuleBar>

      <div className="grid gap-3 sm:grid-cols-3">
        <Count label="Files" value={String(documents.length)} />
        <Count label="Equipment" value={String(equipmentRows.length)} />
        <Count label="Stock lines" value={stockCount === null ? "—" : String(stockCount)} />
      </div>

      {view === "upload" ? (
        <article className="rounded-[22px] border border-[#e6e1d8] bg-white p-5">
          <h2 className="text-lg font-semibold">Upload</h2>
          <p className="mt-1 text-sm text-[#6f6b64]">PDF or photo under 900 KB, saved on the project you choose.</p>
          <div className="mt-4 max-w-lg">
            <ResourceUpload projects={projectRows} />
          </div>
        </article>
      ) : null}

      {view === "files" ? (
        <article className="rounded-[22px] border border-[#e6e1d8] bg-white p-5">
          <h2 className="text-lg font-semibold">Files</h2>
          {files && "error" in files && files.error ? <p className="mt-3 text-sm text-[#8a4032]">{files.error.message}</p> : null}
          {documents.length === 0 ? <p className="mt-4 text-sm text-[#8a857c]">No files in this category yet.</p> : (
            <ul className="mt-3 divide-y divide-[#f0ece6]">
              {documents.map((row) => {
                const project = projectName(row.projects);
                const download = row.current_path?.startsWith("data:") || row.current_path?.startsWith("http") ? row.current_path : null;
                return (
                  <li key={row.id} className="flex items-center gap-3 py-3">
                    <span className="rounded-md bg-[#f6f1e8] px-2 py-1 text-[10px] font-semibold uppercase tracking-wide text-[#6d5b3f]">{row.category}</span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium">{row.title}</p>
                      <p className="truncate text-xs text-[#8a857c]">{project} · {shortDate(String(row.created_at).slice(0, 10))}</p>
                    </div>
                    {download ? <a className="rounded-full bg-[#1c1c1a] px-3 py-1.5 text-xs text-white" href={download} download={row.title}>Open</a> : <span className="text-xs text-[#8a857c]">Saved</span>}
                  </li>
                );
              })}
            </ul>
          )}
        </article>
      ) : null}

      {view === "equipment" ? (
        <article className="rounded-[22px] border border-[#e6e1d8] bg-white p-5">
          <h2 className="text-lg font-semibold">Equipment</h2>
          {equipmentRows.length === 0 ? <p className="mt-4 text-sm text-[#8a857c]">No equipment is saved yet.</p> : (
            <ul className="mt-3 divide-y divide-[#f0ece6]">
              {equipmentRows.map((row) => (
                <li key={row.id} className="flex items-center justify-between gap-3 py-3">
                  <div>
                    <p className="text-sm font-medium">{row.name}</p>
                    <p className="text-xs text-[#8a857c]">{[row.category, projectName(row.projects), row.provider].filter(Boolean).join(" · ") || "No extra detail"}</p>
                  </div>
                  <span className={`rounded-full px-3 py-1 text-xs capitalize ${row.ownership === "owned" ? "bg-[#e7f6ee] text-[#2f7d57]" : "bg-[#f3ead7] text-[#8a6232]"}`}>{row.ownership}</span>
                </li>
              ))}
            </ul>
          )}
          <div className="mt-6 border-t border-[#f0ece6] pt-5">
            <h3 className="text-sm font-semibold">Add equipment</h3>
            <div className="mt-3">
              <EquipmentForm projects={projectRows} />
            </div>
          </div>
        </article>
      ) : null}

      <Link href="/materials" className="inline-block text-sm text-[#6f6b64] underline-offset-4 hover:underline">Open studio stock</Link>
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
