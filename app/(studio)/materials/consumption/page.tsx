import { ProjectStacks } from "@/components/project-stacks";
import { DataTable } from "@/components/studio-table";
import { kindLabel, loadMaterialCentre, unitLabel } from "@/lib/materials";
import { money, displayDate } from "@/lib/format";

export const dynamic = "force-dynamic";

export default async function ConsumptionPage({ searchParams }: { searchParams: Promise<{ project?: string }> }) {
  const { project } = await searchParams;
  const data = await loadMaterialCentre({ includeLedger: true });
  if (!data.access.view) return <p className="text-sm text-[#6f6b64]">This account cannot open project material use.</p>;

  const names = new Map(data.projects.map((item) => [item.id, item.name]));
  for (const row of data.ledger) {
    if (row.project_id && !names.has(row.project_id)) names.set(row.project_id, row.project_name || "Project");
  }
  const projects = [...names.entries()]
    .map(([id, name]) => ({ id, name }))
    .filter((item) => !project || item.id === project)
    .sort((a, b) => a.name.localeCompare(b.name));
  const issues = data.ledger.filter((row) => row.project_id && row.kind !== "receipt" && row.kind !== "adjustment");

  return (
    <section className="space-y-4">
      <h1 className="text-[32px] font-semibold tracking-[-0.03em]">Project material use</h1>
      <p className="max-w-2xl text-sm leading-6 text-[#6f6b64]">
        Projects are listed first. Open a project to see materials issued, returned, damaged, or wasted on that project.
      </p>
      {data.error ? <p className="text-sm text-[#8a4032]">{data.error}</p> : null}
      <ProjectStacks
        initialOpen={project || null}
        empty="No projects yet."
        groups={projects.map((item) => {
          const history = issues.filter((row) => row.project_id === item.id);
          return {
            id: item.id,
            name: item.name,
            count: history.length,
            note: `${history.length} ${history.length === 1 ? "movement" : "movements"}`,
            href: `/projects/${item.id}?tab=materials`,
            panel: (
              <DataTable
                columns={["Material", "Movement", "Quantity", "Date", ...(data.access.money ? ["Amount"] : [])]}
                empty="No materials have been recorded on this project yet."
                rows={history.map((row) => ({
                  key: row.id,
                  href: `/materials/${row.material_item_id}`,
                  cells: [
                    row.material_name,
                    kindLabel(row.kind),
                    `${row.quantity} ${unitLabel(row.unit)}`,
                    displayDate(row.txn_date),
                    ...(data.access.money ? [row.amount === null ? "—" : money(row.amount)] : []),
                  ],
                }))}
              />
            ),
          };
        })}
      />
    </section>
  );
}
