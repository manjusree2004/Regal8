import Link from "@/components/intent-link";
import { deleteActivity, saveActivity, saveDailyItem } from "@/app/actions/work";
import { Choice, Field, StatusOptions, WorkRow, hierarchyMissing } from "@/components/work-ui";
import { displayDate } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";
import { loadStudioSession } from "@/lib/studio";

export const dynamic = "force-dynamic";

type Item = {
  id: string;
  title: string;
  status: string;
  progress_percent: number;
  assignee_id: string | null;
  due_date: string | null;
  quantity: number | null;
  unit: string | null;
};

export default async function ActivityPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ add?: string; edit?: string; error?: string; notice?: string }> }) {
  const { id } = await params;
  const query = await searchParams;
  const session = await loadStudioSession();
  if (!session.signedIn) return <p className="text-sm text-[#6f6b64]">Sign in to open this activity.</p>;
  const supabase = await createClient();
  const activity = await supabase!.from("work_activities").select("id, title, stage_id, status, completion_percent, assignee_id, planned_days, due_date").eq("id", id).maybeSingle();
  if (activity.error && hierarchyMissing(activity.error.message)) return <p className="text-sm text-[#6f6b64]">Work stages are not in the database yet.</p>;
  if (activity.error) return <p className="text-sm text-[#8a4032]">{activity.error.message}</p>;
  if (!activity.data) return <p className="text-sm text-[#6f6b64]">This activity is not available.</p>;

  const [items, stage, people] = await Promise.all([
    supabase!.from("daily_work_items").select("id, title, status, progress_percent, assignee_id, due_date, quantity, unit").eq("activity_id", id).order("sort_order").order("title"),
    supabase!.from("work_stages").select("id, title, project_id").eq("id", activity.data.stage_id).maybeSingle(),
    supabase!.from("profiles").select("id, full_name").eq("active", true).order("full_name"),
  ]);
  const rows = (items.data ?? []) as Item[];
  const names = new Map((people.data ?? []).map((person) => [person.id, person.full_name?.trim() || "Member"]));
  const canManage = session.role === "admin" || session.role === "supervisor";

  return (
    <section className="space-y-4">
      <p className="text-sm text-[#6f6b64]">
        <Link href="/tasks" className="hover:underline">Tasks</Link>
        {stage.data ? <Link href={`/tasks/stages/${stage.data.id}`} className="hover:underline"> / {stage.data.title}</Link> : null}
        <span> / {activity.data.title}</span>
      </p>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-[32px] font-semibold tracking-[-0.03em]">{activity.data.title}</h1>
          <p className="mt-1 text-sm text-[#6f6b64]">{activity.data.completion_percent}% complete · Daily work items</p>
        </div>
        {canManage ? (
          <span className="flex flex-wrap gap-2">
            <Link href={`/tasks/activities/${id}?edit=1`} className="inline-flex h-11 items-center rounded-full border border-[#e6e1d8] bg-white px-4 text-sm">Edit</Link>
            <Link href={`/tasks/activities/${id}?add=1`} className="inline-flex h-11 items-center rounded-full bg-[#1c1c1a] px-4 text-sm text-white">+ Add daily item</Link>
          </span>
        ) : null}
      </div>
      {query.notice === "saved" ? <p className="text-sm text-[#2f7d57]">Saved.</p> : null}
      {query.error ? <p className="text-sm text-[#8a4032]">{query.error}</p> : null}
      {query.edit === "1" && canManage ? (
        <form action={saveActivity} className="grid gap-3 rounded-2xl border border-[#e6e1d8] bg-white p-4 sm:grid-cols-2">
          <input type="hidden" name="id" value={id} />
          <input type="hidden" name="stageId" value={activity.data.stage_id} />
          <Field label="Activity" name="title" defaultValue={activity.data.title} required />
          <Choice label="Assigned to" name="assigneeId" defaultValue={activity.data.assignee_id ?? ""}>
            <option value="">Unassigned</option>
            {(people.data ?? []).map((person) => <option key={person.id} value={person.id}>{person.full_name?.trim() || "Member"}</option>)}
          </Choice>
          <Choice label="Status" name="status" defaultValue={activity.data.status}><StatusOptions /></Choice>
          <Field label="Complete %" name="completion" type="number" defaultValue={String(activity.data.completion_percent)} />
          <Field label="Planned days" name="plannedDays" type="number" defaultValue={activity.data.planned_days != null ? String(activity.data.planned_days) : ""} />
          <Field label="Due" name="dueDate" type="date" defaultValue={activity.data.due_date ?? ""} />
          <div className="flex flex-wrap items-center gap-2 sm:col-span-2">
            <button className="h-11 rounded-full bg-[#1c1c1a] px-4 text-sm text-white">Save activity</button>
            <Link href={`/tasks/activities/${id}`} className="inline-flex h-11 items-center rounded-full border border-[#e6e1d8] px-4 text-sm">Cancel</Link>
            <button formAction={deleteActivity} className="ml-auto text-sm text-[#8a4032] underline-offset-4 hover:underline">Delete activity</button>
          </div>
        </form>
      ) : null}
      {query.add === "1" && canManage ? (
        <form action={saveDailyItem} className="grid gap-3 rounded-2xl border border-[#e6e1d8] bg-white p-4 sm:grid-cols-2">
          <input type="hidden" name="activityId" value={id} />
          <Field label="Daily work item" name="title" required />
          <Choice label="Assigned to" name="assigneeId">
            <option value="">Unassigned</option>
            {(people.data ?? []).map((person) => <option key={person.id} value={person.id}>{person.full_name?.trim() || "Member"}</option>)}
          </Choice>
          <Field label="Planned date" name="plannedDate" type="date" />
          <Field label="Due" name="dueDate" type="date" />
          <Choice label="Status" name="status" defaultValue="pending"><StatusOptions /></Choice>
          <Field label="Progress %" name="progress" type="number" defaultValue="0" />
          <Field label="Quantity" name="quantity" type="number" />
          <Field label="Unit" name="unit" />
          <label className="block text-sm text-[#6f6b64] sm:col-span-2">
            Description
            <textarea name="description" rows={2} className="mt-1 w-full rounded-xl border border-[#e6e1d8] px-3 py-2 text-sm" />
          </label>
          <div className="flex gap-2 sm:col-span-2">
            <button className="h-11 rounded-full bg-[#1c1c1a] px-4 text-sm text-white">Save item</button>
            <Link href={`/tasks/activities/${id}`} className="inline-flex h-11 items-center rounded-full border border-[#e6e1d8] px-4 text-sm">Cancel</Link>
          </div>
        </form>
      ) : null}
      <div className="overflow-hidden rounded-2xl border border-[#e6e1d8] bg-white">
        {rows.length === 0 ? <p className="px-4 py-8 text-sm text-[#6f6b64]">No daily work items yet.</p> : rows.map((row) => (
          <WorkRow
            key={row.id}
            href={`/tasks/items/${row.id}`}
            title={row.title}
            meta={`${names.get(row.assignee_id ?? "") || "Unassigned"}${row.quantity != null ? ` · ${row.quantity}${row.unit ? ` ${row.unit}` : ""}` : ""}${row.due_date ? ` · Due ${displayDate(row.due_date)}` : ""}`}
            percent={row.progress_percent}
            status={row.status}
          />
        ))}
      </div>
    </section>
  );
}
