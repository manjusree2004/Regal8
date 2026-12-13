import Link from "@/components/intent-link";
import { saveWorkStage } from "@/app/actions/work";
import { Choice, Field, ProgressBar, StatusOptions, hierarchyMissing } from "@/components/work-ui";
import { StatusPill } from "@/components/status-mark";
import { createClient } from "@/lib/supabase/server";

type Stage = { id: string; title: string; status: string; planned_days: number | null; due_date: string | null };
type Activity = { stage_id: string; completion_percent: number; status: string };

export async function WorkStagesPanel({
  projectId,
  canManage,
  add,
  notice,
  error,
}: {
  projectId: string;
  canManage: boolean;
  add?: string;
  notice?: string;
  error?: string;
}) {
  const supabase = await createClient();
  if (!supabase) return null;
  const stagesResult = await supabase.from("work_stages").select("id, title, status, planned_days, due_date").eq("project_id", projectId).order("sort_order").order("title");
  if (stagesResult.error && hierarchyMissing(stagesResult.error.message)) {
    return (
      <div className="space-y-2">
        <h2 className="text-lg font-semibold">Work stages</h2>
        <p className="text-sm text-[#6f6b64]">Work stages are not in the database yet, so this project still shows the tasks already saved below.</p>
      </div>
    );
  }
  if (stagesResult.error) return <p className="text-sm text-[#8a4032]">{stagesResult.error.message}</p>;
  const stages = (stagesResult.data ?? []) as Stage[];
  const activityResult = stages.length
    ? await supabase.from("work_activities").select("stage_id, completion_percent, status").in("stage_id", stages.map((stage) => stage.id))
    : { data: [] as Activity[] };
  const activities = (activityResult.data ?? []) as Activity[];

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold">Work stages</h2>
          <p className="text-sm text-[#6f6b64]">Main tasks for this project. Open a stage to add activities.</p>
        </div>
        {canManage ? <Link href={`/projects/${projectId}?tab=tasks&add=stage`} className="inline-flex h-11 items-center rounded-full bg-[#1c1c1a] px-4 text-sm text-white">+ Add work stage</Link> : null}
      </div>
      {notice === "saved" ? <p className="text-sm text-[#2f7d57]">Saved.</p> : null}
      {error ? <p className="text-sm text-[#8a4032]">{error}</p> : null}
      {add === "stage" && canManage ? (
        <form action={saveWorkStage} className="grid gap-3 rounded-2xl border border-[#e6e1d8] bg-white p-4 sm:grid-cols-2">
          <input type="hidden" name="projectId" value={projectId} />
          <Field label="Work stage" name="title" required />
          <Choice label="Status" name="status" defaultValue="pending"><StatusOptions /></Choice>
          <Field label="Planned days" name="plannedDays" type="number" />
          <Field label="Due" name="dueDate" type="date" />
          <div className="flex gap-2 sm:col-span-2">
            <button className="h-11 rounded-full bg-[#1c1c1a] px-4 text-sm text-white">Save stage</button>
            <Link href={`/projects/${projectId}?tab=tasks`} className="inline-flex h-11 items-center rounded-full border border-[#e6e1d8] px-4 text-sm">Cancel</Link>
          </div>
        </form>
      ) : null}
      <div className="overflow-hidden rounded-2xl border border-[#e6e1d8] bg-white">
        {stages.length === 0 ? <p className="px-4 py-8 text-sm text-[#6f6b64]">No work stages yet. Add the main stages for this project. Nothing is created for you.</p> : stages.map((stage, index) => {
          const own = activities.filter((row) => row.stage_id === stage.id);
          const percent = own.length === 0 ? (stage.status === "completed" ? 100 : 0) : Math.round(own.reduce((sum, row) => sum + row.completion_percent, 0) / own.length);
          const done = own.filter((row) => row.status === "completed").length;
          return (
            <Link key={stage.id} href={`/tasks/stages/${stage.id}`} className="flex items-center gap-3 border-b border-[#f0ece6] px-4 py-3 last:border-b-0 hover:bg-[#fbf9f6]">
              <span className="w-8 text-xs text-[#8a857c]">{String(index + 1).padStart(2, "0")}</span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-medium">{stage.title}</span>
                <span className="mt-1 block text-xs text-[#6f6b64]">{done} / {own.length} activities{stage.planned_days ? ` · ${stage.planned_days} days` : ""}</span>
                <span className="mt-2 block max-w-xs"><ProgressBar percent={percent} /></span>
              </span>
              <span className="text-xs text-[#6f6b64]">{percent}%</span>
              <StatusPill status={stage.status} />
              <span aria-hidden="true" className="text-[#c4a574]">›</span>
            </Link>
          );
        })}
      </div>
    </div>
  );
}
