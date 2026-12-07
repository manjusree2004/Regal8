import Link from "@/components/intent-link";
import { AdminDelete } from "@/components/admin-delete";
import { StatusPill } from "@/components/status-mark";
import { loadProjectSnags } from "@/lib/snags";
import { statusTone } from "@/lib/status-tone";
import { studioToday } from "@/lib/today";
import { displayDate } from "@/lib/format";

const openStatuses = new Set(["reported", "assigned", "in_progress", "rectification_submitted", "under_review", "rework_required"]);

export async function SnagBoard({ projectId, canManage, canDelete = false }: { projectId: string; canManage: boolean; canDelete?: boolean }) {
  const data = await loadProjectSnags(projectId);
  if (data.missing) {
    return (
      <p className="rounded-[22px] border border-[#e6e1d8] bg-white p-5 text-sm leading-6 text-[#6f6b64]">
        Snags are not available until the database migration is applied. Run 0004, 0005, 0006, and then 0007 in the Supabase SQL editor. Creating a snag will not change the project stage.
      </p>
    );
  }

  const today = studioToday();
  const counts = {
    total: data.snags.length,
    open: data.snags.filter((row) => openStatuses.has(row.status) && row.status !== "in_progress" && row.status !== "under_review" && row.status !== "rework_required").length,
    progress: data.snags.filter((row) => row.status === "in_progress" || row.status === "rectification_submitted").length,
    review: data.snags.filter((row) => row.status === "under_review").length,
    rework: data.snags.filter((row) => row.status === "rework_required").length,
    resolved: data.snags.filter((row) => row.status === "resolved" || row.status === "closed").length,
    overdue: data.snags.filter((row) => row.target_date && row.target_date < today && row.status !== "resolved" && row.status !== "closed").length,
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-semibold">Snags</h2>
        {canManage ? (
          <Link href={`/projects/${projectId}/snags/new`} className="inline-flex h-11 items-center rounded-full bg-[#1c1c1a] px-4 text-sm text-white">
            New snag
          </Link>
        ) : null}
      </div>
      {data.error ? <p className="text-sm text-[#8a4032]">{data.error}</p> : null}
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-7">
        <Count label="Total" value={counts.total} />
        <Count label="Open" value={counts.open} status="reported" />
        <Count label="In progress" value={counts.progress} status="in_progress" />
        <Count label="Review" value={counts.review} status="under_review" />
        <Count label="Rework" value={counts.rework} status="rework_required" />
        <Count label="Resolved" value={counts.resolved} status="resolved" />
        <Count label="Overdue" value={counts.overdue} status="delayed" />
      </div>
      {data.snags.length === 0 ? (
        <p className="rounded-[22px] border border-[#e6e1d8] bg-white p-5 text-sm text-[#8a857c]">No snags are saved on this project. A completed project stays completed when a snag is added later.</p>
      ) : (
        <ul className="divide-y divide-[#f0ece6] rounded-[22px] border border-[#e6e1d8] bg-white px-5">
          {data.snags.map((snag) => (
            <li key={snag.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
              <div>
                <Link href={`/projects/${projectId}/snags/${snag.id}`} className="font-medium underline-offset-4 hover:underline">{snag.title}</Link>
                <p className="mt-1 flex flex-wrap items-center gap-2 text-sm text-[#6f6b64]">
                  <span>{snag.code}</span>
                  <StatusPill status={snag.status} />
                  <span>
                    {snag.priority}
                    {snag.location ? ` · ${snag.location}` : ""}
                    {snag.target_date ? ` · Due ${displayDate(snag.target_date)}` : ""}
                  </span>
                </p>
              </div>
              {canDelete ? <AdminDelete id={snag.id} kind="snag" name={snag.title} /> : null}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function Count({ label, value, status }: { label: string; value: number; status?: string }) {
  const tone = status ? statusTone(status) : null;
  return (
    <div
      className="rounded-2xl border border-[#e6e1d8] bg-white px-3 py-2"
      style={tone ? { boxShadow: `inset 0 3px 0 ${tone.hex}` } : undefined}
    >
      <p className="text-[11px] text-[#8a857c]">{label}</p>
      <p className="text-lg font-semibold">{value}</p>
    </div>
  );
}
