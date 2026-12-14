import Link from "@/components/intent-link";
import { deleteDailyItem, deleteSiteUpdate, saveDailyItem, saveSiteUpdate } from "@/app/actions/work";
import { Choice, Field, StatusOptions, hierarchyMissing } from "@/components/work-ui";
import { StatusPill } from "@/components/status-mark";
import { displayDate } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";
import { loadStudioSession } from "@/lib/studio";

export const dynamic = "force-dynamic";

export default async function DailyItemPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ add?: string; edit?: string; error?: string; notice?: string }> }) {
  const { id } = await params;
  const query = await searchParams;
  const session = await loadStudioSession();
  if (!session.signedIn) return <p className="text-sm text-[#6f6b64]">Sign in to open this work item.</p>;
  const supabase = await createClient();
  const item = await supabase!.from("daily_work_items").select("id, title, activity_id, status, progress_percent, planned_date, due_date, quantity, unit, description, remarks, assignee_id").eq("id", id).maybeSingle();
  if (item.error && hierarchyMissing(item.error.message)) return <p className="text-sm text-[#6f6b64]">Work stages are not in the database yet.</p>;
  if (item.error) return <p className="text-sm text-[#8a4032]">{item.error.message}</p>;
  if (!item.data) return <p className="text-sm text-[#6f6b64]">This work item is not available.</p>;

  const [updates, activity, assignee, people] = await Promise.all([
    supabase!.from("site_updates").select("id, update_date, title, notes, workers_count, work_hours").eq("item_id", id).order("update_date", { ascending: false }),
    supabase!.from("work_activities").select("id, title, stage_id").eq("id", item.data.activity_id).maybeSingle(),
    item.data.assignee_id ? supabase!.from("profiles").select("full_name").eq("id", item.data.assignee_id).maybeSingle() : Promise.resolve({ data: null }),
    supabase!.from("profiles").select("id, full_name").eq("active", true).order("full_name"),
  ]);
  const stage = activity.data ? await supabase!.from("work_stages").select("id, title, project_id").eq("id", activity.data.stage_id).maybeSingle() : { data: null };
  const canManage = session.role === "admin" || session.role === "supervisor";
  const measure = item.data.quantity != null ? `${item.data.quantity}${item.data.unit ? ` ${item.data.unit}` : ""}` : "—";

  return (
    <section className="space-y-4">
      <p className="text-sm text-[#6f6b64]">
        <Link href="/tasks" className="hover:underline">Tasks</Link>
        {activity.data ? <Link href={`/tasks/activities/${activity.data.id}`} className="hover:underline"> / {activity.data.title}</Link> : null}
        <span> / {item.data.title}</span>
      </p>
      <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-end sm:justify-between">
        <div className="min-w-0">
          <h1 className="break-words text-[28px] font-semibold leading-tight tracking-[-0.03em] sm:text-[32px]">{item.data.title}</h1>
          <p className="mt-1 text-sm text-[#6f6b64]">{item.data.progress_percent}% complete · {assignee.data?.full_name?.trim() || "Unassigned"} · {measure}</p>
        </div>
        <span className="flex flex-wrap items-center gap-2">
          <StatusPill status={item.data.status} />
          {canManage ? <Link href={`/tasks/items/${id}?edit=1`} className="inline-flex h-11 items-center rounded-full border border-[#e6e1d8] bg-white px-4 text-sm">Edit</Link> : null}
        </span>
      </div>
      {query.edit === "1" && canManage ? (
        <form action={saveDailyItem} className="grid gap-3 rounded-2xl border border-[#e6e1d8] bg-white p-4 sm:grid-cols-2">
          <input type="hidden" name="id" value={id} />
          <input type="hidden" name="activityId" value={item.data.activity_id} />
          <Field label="Daily work item" name="title" defaultValue={item.data.title} required />
          <Choice label="Assigned to" name="assigneeId" defaultValue={item.data.assignee_id ?? ""}>
            <option value="">Unassigned</option>
            {(people.data ?? []).map((person) => <option key={person.id} value={person.id}>{person.full_name?.trim() || "Member"}</option>)}
          </Choice>
          <Field label="Planned date" name="plannedDate" type="date" defaultValue={item.data.planned_date ?? ""} />
          <Field label="Due" name="dueDate" type="date" defaultValue={item.data.due_date ?? ""} />
          <Choice label="Status" name="status" defaultValue={item.data.status}><StatusOptions /></Choice>
          <Field label="Progress %" name="progress" type="number" defaultValue={String(item.data.progress_percent)} />
          <Field label="Quantity" name="quantity" type="number" defaultValue={item.data.quantity != null ? String(item.data.quantity) : ""} />
          <Field label="Unit" name="unit" defaultValue={item.data.unit ?? ""} />
          <label className="block text-sm text-[#6f6b64] sm:col-span-2">
            Description
            <textarea name="description" rows={2} defaultValue={item.data.description ?? ""} className="mt-1 w-full rounded-xl border border-[#e6e1d8] px-3 py-2 text-sm" />
          </label>
          <label className="block text-sm text-[#6f6b64] sm:col-span-2">
            Remarks
            <textarea name="remarks" rows={2} defaultValue={item.data.remarks ?? ""} className="mt-1 w-full rounded-xl border border-[#e6e1d8] px-3 py-2 text-sm" />
          </label>
          <div className="flex flex-wrap items-center gap-2 sm:col-span-2">
            <button className="h-11 rounded-full bg-[#1c1c1a] px-4 text-sm text-white">Save item</button>
            <Link href={`/tasks/items/${id}`} className="inline-flex h-11 items-center rounded-full border border-[#e6e1d8] px-4 text-sm">Cancel</Link>
            <button formAction={deleteDailyItem} className="ml-auto text-sm text-[#8a4032] underline-offset-4 hover:underline">Delete item</button>
          </div>
        </form>
      ) : null}
      {item.data.description ? <p className="text-sm leading-6 text-[#6f6b64]">{item.data.description}</p> : null}
      {item.data.remarks ? <p className="text-sm text-[#6f6b64]">Remarks: {item.data.remarks}</p> : null}
      {stage.data ? <Link href={`/projects/${stage.data.project_id}?tab=photos`} className="inline-block text-sm underline-offset-4 hover:underline">Project site photos</Link> : null}
      {query.notice === "saved" ? <p className="text-sm text-[#2f7d57]">Saved.</p> : null}
      {query.error ? <p className="text-sm text-[#8a4032]">{query.error}</p> : null}
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-lg font-semibold">Site updates</h2>
        {canManage ? <Link href={`/tasks/items/${id}?add=1`} className="inline-flex h-11 items-center rounded-full bg-[#1c1c1a] px-4 text-sm text-white">+ Add update</Link> : null}
      </div>
      {query.add === "1" && canManage ? (
        <form action={saveSiteUpdate} className="grid gap-3 rounded-2xl border border-[#e6e1d8] bg-white p-4 sm:grid-cols-2">
          <input type="hidden" name="itemId" value={id} />
          <Field label="Title" name="title" required />
          <Field label="Date" name="updateDate" type="date" />
          <Field label="Workers" name="workers" type="number" />
          <Field label="Work hours" name="hours" type="number" />
          <label className="block text-sm text-[#6f6b64] sm:col-span-2">
            Notes
            <textarea name="notes" rows={3} className="mt-1 w-full rounded-xl border border-[#e6e1d8] px-3 py-2 text-sm" />
          </label>
          <div className="flex gap-2 sm:col-span-2">
            <button className="h-11 rounded-full bg-[#1c1c1a] px-4 text-sm text-white">Save update</button>
            <Link href={`/tasks/items/${id}`} className="inline-flex h-11 items-center rounded-full border border-[#e6e1d8] px-4 text-sm">Cancel</Link>
          </div>
        </form>
      ) : null}
      <div className="overflow-hidden rounded-2xl border border-[#e6e1d8] bg-white">
        {(updates.data ?? []).length === 0 ? <p className="px-4 py-8 text-sm text-[#6f6b64]">No site updates yet.</p> : (updates.data ?? []).map((update) => (
          <article key={update.id} className="border-b border-[#f0ece6] px-4 py-3 last:border-b-0">
            <p className="text-sm font-medium">{update.title}</p>
            <p className="mt-1 text-xs text-[#6f6b64]">
              {displayDate(update.update_date)}
              {update.workers_count != null ? ` · ${update.workers_count} workers` : ""}
              {update.work_hours != null ? ` · ${update.work_hours} hours` : ""}
            </p>
            {update.notes ? <p className="mt-2 text-sm leading-6 text-[#6f6b64]">{update.notes}</p> : null}
            {canManage ? (
              <form action={deleteSiteUpdate} className="mt-2">
                <input type="hidden" name="id" value={update.id} />
                <input type="hidden" name="itemId" value={id} />
                <button className="text-xs text-[#8a4032] underline-offset-4 hover:underline">Delete update</button>
              </form>
            ) : null}
          </article>
        ))}
      </div>
    </section>
  );
}
