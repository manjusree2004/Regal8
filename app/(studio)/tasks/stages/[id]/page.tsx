import Link from "@/components/intent-link";
import { deleteWorkStage, saveActivity, saveWorkStage } from "@/app/actions/work";
import { Choice, Field, StatusOptions, WorkRow, hierarchyMissing } from "@/components/work-ui";
import { createClient } from "@/lib/supabase/server";
import { loadStudioSession } from "@/lib/studio";

export const dynamic = "force-dynamic";

type Activity = {
  id: string;
  title: string;
  status: string;
  completion_percent: number;
  assignee_id: string | null;
  planned_days: number | null;
};

export default async function StagePage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ add?: string; edit?: string; error?: string; notice?: string }> }) {
  const { id } = await params;
  const query = await searchParams;
  const session = await loadStudioSession();
  if (!session.signedIn) return <p className="text-sm text-[#6f6b64]">Sign in to open this work stage.</p>;
  const supabase = await createClient();
  const stage = await supabase!.from("work_stages").select("id, title, project_id, status, planned_days, due_date").eq("id", id).maybeSingle();
  if (stage.error && hierarchyMissing(stage.error.message)) return <p className="text-sm text-[#6f6b64]">Work stages are not in the database yet. Tasks already saved on each project are still available.</p>;
  if (stage.error) return <p className="text-sm text-[#8a4032]">{stage.error.message}</p>;
  if (!stage.data) return <p className="text-sm text-[#6f6b64]">This work stage is not available.</p>;

  const [activities, project, people] = await Promise.all([
    supabase!.from("work_activities").select("id, title, status, completion_percent, assignee_id, planned_days").eq("stage_id", id).order("sort_order").order("title"),
    supabase!.from("projects").select("name, code").eq("id", stage.data.project_id).maybeSingle(),
    supabase!.from("profiles").select("id, full_name").eq("active", true).order("full_name"),
  ]);
  const rows = (activities.data ?? []) as Activity[];
  const names = new Map((people.data ?? []).map((person) => [person.id, person.full_name?.trim() || "Member"]));
  const percent = rows.length === 0 ? (stage.data.status === "completed" ? 100 : 0) : Math.round(rows.reduce((sum, row) => sum + row.completion_percent, 0) / rows.length);
  const canManage = session.role === "admin" || session.role === "supervisor";
  const label = project.data ? `${project.data.code ? `${project.data.code} · ` : ""}${project.data.name}` : "Project";

  return (
    <section className="space-y-4">
      <p className="text-sm text-[#6f6b64]">
        <Link href="/tasks" className="hover:underline">Tasks</Link>
        <span> / </span>
        <Link href={`/projects/${stage.data.project_id}?tab=tasks`} className="hover:underline">{label}</Link>
        <span> / {stage.data.title}</span>
      </p>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-[32px] font-semibold tracking-[-0.03em]">{stage.data.title}</h1>
          <p className="mt-1 text-sm text-[#6f6b64]">{percent}% complete{stage.data.planned_days ? ` · Planned ${stage.data.planned_days} days` : ""}</p>
        </div>
        {canManage ? (
          <span className="flex flex-wrap gap-2">
            <Link href={`/tasks/stages/${id}?edit=1`} className="inline-flex h-11 items-center rounded-full border border-[#e6e1d8] bg-white px-4 text-sm">Edit</Link>
            <Link href={`/tasks/stages/${id}?add=1`} className="inline-flex h-11 items-center rounded-full bg-[#1c1c1a] px-4 text-sm text-white">+ Add activity</Link>
          </span>
        ) : null}
      </div>
      {query.notice === "saved" ? <p className="text-sm text-[#2f7d57]">Saved.</p> : null}
      {query.error ? <p className="text-sm text-[#8a4032]">{query.error}</p> : null}
      {query.edit === "1" && canManage ? (
        <form action={saveWorkStage} className="grid gap-3 rounded-2xl border border-[#e6e1d8] bg-white p-4 sm:grid-cols-2">
          <input type="hidden" name="id" value={id} />
          <input type="hidden" name="projectId" value={stage.data.project_id} />
          <Field label="Work stage" name="title" defaultValue={stage.data.title} required />
          <Choice label="Status" name="status" defaultValue={stage.data.status}><StatusOptions /></Choice>
          <Field label="Planned days" name="plannedDays" type="number" defaultValue={stage.data.planned_days != null ? String(stage.data.planned_days) : ""} />
          <Field label="Due" name="dueDate" type="date" defaultValue={stage.data.due_date ?? ""} />
          <div className="flex flex-wrap items-center gap-2 sm:col-span-2">
            <button className="h-11 rounded-full bg-[#1c1c1a] px-4 text-sm text-white">Save stage</button>
            <Link href={`/tasks/stages/${id}`} className="inline-flex h-11 items-center rounded-full border border-[#e6e1d8] px-4 text-sm">Cancel</Link>
            <button formAction={deleteWorkStage} className="ml-auto text-sm text-[#8a4032] underline-offset-4 hover:underline">Delete work stage</button>
          </div>
        </form>
      ) : null}
      {query.add === "1" && canManage ? (
        <form action={saveActivity} className="grid gap-3 rounded-2xl border border-[#e6e1d8] bg-white p-4 sm:grid-cols-2">
          <input type="hidden" name="stageId" value={id} />
          <Field label="Activity" name="title" required />
          <Choice label="Assigned to" name="assigneeId">
            <option value="">Unassigned</option>
            {(people.data ?? []).map((person) => <option key={person.id} value={person.id}>{person.full_name?.trim() || "Member"}</option>)}
          </Choice>
          <Choice label="Status" name="status" defaultValue="pending"><StatusOptions /></Choice>
          <Field label="Complete %" name="completion" type="number" defaultValue="0" />
          <Field label="Planned days" name="plannedDays" type="number" />
          <Field label="Due" name="dueDate" type="date" />
          <div className="flex gap-2 sm:col-span-2">
            <button className="h-11 rounded-full bg-[#1c1c1a] px-4 text-sm text-white">Save activity</button>
            <Link href={`/tasks/stages/${id}`} className="inline-flex h-11 items-center rounded-full border border-[#e6e1d8] px-4 text-sm">Cancel</Link>
          </div>
        </form>
      ) : null}
      <div className="overflow-hidden rounded-2xl border border-[#e6e1d8] bg-white">
        {rows.length === 0 ? <p className="px-4 py-8 text-sm text-[#6f6b64]">No activities yet. Add the work that belongs in this stage.</p> : rows.map((row) => (
          <WorkRow
            key={row.id}
            href={`/tasks/activities/${row.id}`}
            title={row.title}
            meta={`${names.get(row.assignee_id ?? "") || "Unassigned"}${row.planned_days ? ` · ${row.planned_days} days` : ""}`}
            percent={row.completion_percent}
            status={row.status}
          />
        ))}
      </div>
    </section>
  );
}
