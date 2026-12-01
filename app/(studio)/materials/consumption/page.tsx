import Link from "@/components/intent-link";
import { kindLabel, loadMaterialCentre, unitLabel } from "@/lib/materials";
import { displayDate } from "@/lib/format";

export const dynamic = "force-dynamic";

export default async function ConsumptionPage({ searchParams }: { searchParams: Promise<{ project?: string }> }) {
  const { project } = await searchParams;
  const data = await loadMaterialCentre({ includeLedger: true });
  if (!data.access.view) return <p className="text-sm text-[#6f6b64]">This account cannot open project material use.</p>;

  const issues = data.ledger.filter((row) => row.kind === "issue" && (!project || row.project_id === project));
  const groups = new Map<string, typeof issues>();
  for (const row of issues) {
    const key = row.project_id ?? "none";
    groups.set(key, [...(groups.get(key) ?? []), row]);
  }

  return (
    <section className="space-y-4">
      <h1 className="text-[32px] font-semibold tracking-[-0.03em]">Project material use</h1>
      <p className="max-w-2xl text-sm leading-6 text-[#6f6b64]">
        Only materials issued from studio stock are listed. Damaged and wasted quantities stay out of project use.
      </p>
      {data.error ? <p className="text-sm text-[#8a4032]">{data.error}</p> : null}
      {issues.length === 0 ? (
        <p className="rounded-[22px] border border-[#e6e1d8] bg-white px-5 py-12 text-sm text-[#8a857c]">No material has been issued to a project yet.</p>
      ) : (
        [...groups.entries()].map(([projectId, rows]) => (
          <article key={projectId} className="rounded-[22px] border border-[#e6e1d8] bg-white p-5">
            <h2 className="text-lg font-semibold">
              {projectId === "none" ? "No project" : (
                <Link href={`/projects/${projectId}`} className="underline-offset-4 hover:underline">{rows[0]?.project_name || "Project"}</Link>
              )}
            </h2>
            <ul className="mt-3 divide-y divide-[#f0ece6]">
              {rows.map((row) => (
                <li key={row.id}>
                  <Link href={`/materials/${row.material_item_id}`} className="block py-3 text-sm">
                    <span className="font-medium">{row.material_name}</span>
                    <span className="text-[#6f6b64]">
                      {" "}· {row.quantity} {unitLabel(row.unit)} · {displayDate(row.txn_date)}
                      {data.access.money && row.amount !== null ? ` · AED ${row.amount}` : ""}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </article>
        ))
      )}
      <p className="text-sm text-[#8a857c]">{kindLabel("issue")} records only.</p>
    </section>
  );
}
