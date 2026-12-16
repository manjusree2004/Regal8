import Link from "@/components/intent-link";
import { deleteActivity, saveActivity, saveDailyItem, saveSiteUpdate } from "@/app/actions/work";
import { SitePhotoForm } from "@/components/site-photo-form";
import { StatusPill } from "@/components/status-mark";
import { Choice, Field, StatusOptions, hierarchyMissing } from "@/components/work-ui";
import { MiniMeter, PersonMark, SheetTable, WorkSheet, daysSince } from "@/components/work-sheet";
import { displayDate } from "@/lib/format";
import { loadSitePhotos, type SitePhoto } from "@/lib/site-photos";
import { loadStudioList } from "@/lib/studio-options";
import { createClient } from "@/lib/supabase/server";
import { loadStudioSession } from "@/lib/studio";
import { studioToday } from "@/lib/today";

export const dynamic = "force-dynamic";

type Item = {
  id: string;
  title: string;
  status: string;
  progress_percent: number;
  assignee_id: string | null;
  planned_date: string | null;
  due_date: string | null;
  quantity: number | null;
  unit: string | null;
  remarks: string | null;
};

type Update = {
  id: string;
  item_id: string;
  update_date: string;
  title: string;
  notes: string | null;
  workers_count: number | null;
  work_hours: number | null;
};

const views = [
  { id: "items", label: "Daily Work Items" },
  { id: "updates", label: "Site Updates" },
  { id: "progress", label: "Progress" },
  { id: "assignment", label: "Assignment" },
  { id: "issues", label: "Issues" },
] as const;

export default async function ActivityPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ view?: string; day?: string; add?: string; edit?: string; error?: string; notice?: string }> }) {
  const { id } = await params;
  const query = await searchParams;
  const view = views.some((item) => item.id === query.view) ? query.view! : "items";
  const session = await loadStudioSession();
  if (!session.signedIn) return <p className="text-sm text-[#6f6b64]">Sign in to open this activity.</p>;
  const supabase = await createClient();
  const activity = await supabase!.from("work_activities").select("id, title, stage_id, status, completion_percent, assignee_id, planned_days, start_date, due_date").eq("id", id).maybeSingle();
  if (activity.error && hierarchyMissing(activity.error.message)) return <p className="text-sm text-[#6f6b64]">Work stages are not in the database yet.</p>;
  if (activity.error) return <p className="text-sm text-[#8a4032]">{activity.error.message}</p>;
  if (!activity.data) return <p className="text-sm text-[#6f6b64]">This activity is not available.</p>;

  const [items, stage, people] = await Promise.all([
    supabase!.from("daily_work_items").select("id, title, status, progress_percent, assignee_id, planned_date, due_date, quantity, unit, remarks").eq("activity_id", id).order("sort_order").order("title"),
    supabase!.from("work_stages").select("id, title, project_id").eq("id", activity.data.stage_id).maybeSingle(),
    supabase!.from("profiles").select("id, full_name").eq("active", true).order("full_name"),
  ]);
  const rows = (items.data ?? []) as Item[];
  const names = new Map((people.data ?? []).map((person) => [person.id, person.full_name?.trim() || "Member"]));
  const projectId = stage.data?.project_id ?? "";
  const showUpdates = view === "updates";
  const [project, photos, updates, membership, stageList] = await Promise.all([
    projectId ? supabase!.from("projects").select("name, code").eq("id", projectId).maybeSingle() : Promise.resolve({ data: null }),
    showUpdates && projectId ? loadSitePhotos(projectId) : Promise.resolve({ error: null, days: [] as { date: string; photos: SitePhoto[] }[], lastStage: "", lastZone: "", zones: [] as string[] }),
    showUpdates && rows.length
      ? supabase!.from("site_updates").select("id, item_id, update_date, title, notes, workers_count, work_hours").in("item_id", rows.map((row) => row.id)).order("update_date", { ascending: false })
      : Promise.resolve({ data: [] as Update[] }),
    session.userId && projectId
      ? supabase!.from("project_members").select("can_edit, can_upload").eq("project_id", projectId).eq("user_id", session.userId)
      : Promise.resolve({ data: [] as { can_edit: boolean; can_upload: boolean }[] }),
    showUpdates ? loadStudioList("site_stage") : Promise.resolve({ names: [] as string[] }),
  ]);
  const canManage = session.role === "admin" || session.role === "supervisor";
  const canUpload = session.role === "admin" || (session.role !== "client_rep" && (membership.data ?? []).some((row) => row.can_edit || row.can_upload));
  const today = studioToday();
  const elapsed = daysSince(activity.data.start_date, today);
  const stageTitle = stage.data?.title ?? "";
  const label = project.data ? `${project.data.code ? `${project.data.code} · ` : ""}${project.data.name}` : "Project";
  const href = (next: string) => `/tasks/activities/${id}?view=${next}`;
  const delayed = rows.filter((row) => row.status === "delayed" || (row.status !== "completed" && Boolean(row.due_date) && String(row.due_date) < today));
  const updateRows = (updates.data ?? []) as Update[];
  const dates = [...new Set([...photos.days.map((day) => day.date), ...updateRows.map((row) => String(row.update_date).slice(0, 10))])].sort((a, b) => b.localeCompare(a));
  const selectedDay = query.day && dates.includes(query.day) ? query.day : dates[0] ?? today;
  const dayPhotos = photos.days.find((day) => day.date === selectedDay)?.photos ?? [];
  const dayUpdates = updateRows.filter((row) => String(row.update_date).slice(0, 10) === selectedDay);
  const lead = dayUpdates[0];

  return (
    <WorkSheet
      crumbs={[
        { href: "/tasks", label: "Tasks" },
        { href: projectId ? `/projects/${projectId}/stages` : "/tasks", label },
        ...(stage.data ? [{ href: `/tasks/stages/${stage.data.id}`, label: stage.data.title }] : []),
        { label: activity.data.title },
      ]}
      title={activity.data.title}
      percent={activity.data.completion_percent}
      facts={[
        { label: "Planned", value: activity.data.planned_days != null ? `${activity.data.planned_days} days` : "Not set" },
        { label: "Elapsed", value: elapsed == null ? "Not set" : `${elapsed} days` },
        { label: "Due", value: activity.data.due_date ? displayDate(activity.data.due_date) : "Not set" },
      ]}
      tabs={views.map((item) => ({ href: href(item.id), label: item.label, active: view === item.id }))}
      action={
        view === "items" && canManage ? <Link href={`${href("items")}&add=1`} className="inline-flex h-10 items-center rounded-full bg-[#c4a574] px-4 text-sm font-medium text-[#1c1c1a]">+ Add daily item</Link>
          : view === "updates" && canManage ? <Link href={`${href("updates")}&add=1`} className="inline-flex h-10 items-center rounded-full bg-[#c4a574] px-4 text-sm font-medium text-[#1c1c1a]">+ Add update</Link>
            : null
      }
      notice={query.notice === "saved" ? "Saved." : null}
      error={query.error}
    >
      {view === "items" && query.add === "1" && canManage ? <DailyForm people={people.data ?? []} activityId={id} cancel={href("items")} /> : null}
      {view === "assignment" && query.edit === "1" && canManage ? <ActivityForm activity={activity.data} people={people.data ?? []} cancel={href("assignment")} /> : null}
      {view === "updates" && query.add === "1" && canManage ? <UpdateForm items={rows} activityId={id} cancel={href("updates")} /> : null}

      {view === "items" ? (
        <SheetTable columns={["Daily work item", "Assigned to", "Date", "Quantity", "Status", ""]}>
          {rows.length === 0 ? (
            <tr><td colSpan={6} className="px-4 py-8 text-sm text-[#6f6b64]">No daily work items yet.</td></tr>
          ) : rows.map((row) => {
            const when = row.planned_date || row.due_date;
            const measure = row.quantity != null ? `${row.quantity}${row.unit ? ` ${row.unit}` : ""}` : "—";
            return (
              <tr key={row.id} className="relative border-b border-[#f0ece6] last:border-b-0 hover:bg-[#fbf9f6]">
                <td className="px-4 py-3 font-medium"><Link href={`/tasks/items/${row.id}`} className="after:absolute after:inset-0 after:content-['']">{row.title}</Link></td>
                <td className="px-4 py-3"><PersonMark name={names.get(row.assignee_id ?? "") || "Unassigned"} /></td>
                <td className="px-4 py-3">{when ? displayDate(when) : "—"}</td>
                <td className="px-4 py-3">{measure}</td>
                <td className="px-4 py-3"><span className="relative z-10"><StatusPill status={row.status} /></span></td>
                <td className="px-4 py-3 text-[#c4a574]">›</td>
              </tr>
            );
          })}
        </SheetTable>
      ) : null}

      {view === "updates" ? (
        <div className="overflow-hidden rounded-2xl border border-[#e6e1d8] bg-white">
          <div className="grid lg:grid-cols-[180px_1fr_220px]">
            <div className="border-b border-[#f0ece6] p-3 lg:border-b-0 lg:border-r">
              {dates.length === 0 ? <p className="px-2 py-4 text-sm text-[#6f6b64]">No updates yet.</p> : dates.map((day) => (
                <Link key={day} href={`${href("updates")}&day=${day}`} className={`mb-1 block rounded-xl px-3 py-2 text-sm ${day === selectedDay ? "bg-[#1c1c1a] text-white" : "hover:bg-[#fbf9f6]"}`}>
                  <span className="block">{displayDate(day)}</span>
                  {day === today ? <span className={`text-xs ${day === selectedDay ? "text-white/70" : "text-[#8a857c]"}`}>Today</span> : null}
                </Link>
              ))}
            </div>
            <div className="border-b border-[#f0ece6] p-4 lg:border-b-0 lg:border-r">
              <h2 className="text-base font-semibold">Site update{selectedDay ? ` · ${displayDate(selectedDay)}` : ""}</h2>
              <div className="mt-3 grid grid-cols-2 gap-3">
                {dayPhotos.map((photo) => (
                  <a key={photo.id} href={photo.fullUrl ?? photo.thumbUrl ?? "#"} target="_blank" rel="noreferrer" className="overflow-hidden rounded-2xl bg-[#e7e2d8]">
                    {photo.thumbUrl ? <img src={photo.thumbUrl} alt={photo.description} className="aspect-[4/3] w-full object-cover" /> : <span className="grid aspect-[4/3] place-items-center text-xs text-[#8a857c]">Photo</span>}
                  </a>
                ))}
                {canUpload && project.data ? (
                  <Link href={`${href("updates")}&add=photo&day=${selectedDay}`} className="grid aspect-[4/3] place-items-center rounded-2xl border border-dashed border-[#e6e1d8] text-sm text-[#6f6b64]">+ Add photo</Link>
                ) : null}
              </div>
              {query.add === "photo" && canUpload && project.data ? (
                <div className="mt-4">
                  <SitePhotoForm
                    projectId={projectId}
                    projectCode={project.data.code ?? ""}
                    projectName={project.data.name}
                    lastStage={stageTitle || photos.lastStage}
                    lastZone={photos.lastZone}
                    stages={stageTitle ? [stageTitle, ...stageList.names.filter((item) => item.toLowerCase() !== stageTitle.toLowerCase())] : stageList.names}
                    zones={photos.zones}
                  />
                </div>
              ) : null}
            </div>
            <div className="space-y-3 p-4 text-sm">
              <p><span className="text-[#8a857c]">Work completed</span><br />{lead?.title || dayPhotos[0]?.description || "—"}</p>
              <p><span className="text-[#8a857c]">Workers</span><br />{lead?.workers_count != null ? lead.workers_count : "—"}</p>
              <p><span className="text-[#8a857c]">Work hours</span><br />{lead?.work_hours != null ? `${lead.work_hours} hours` : "—"}</p>
              <p><span className="text-[#8a857c]">Remarks</span><br />{lead?.notes || "—"}</p>
            </div>
          </div>
        </div>
      ) : null}

      {view === "progress" ? (
        <SheetTable columns={["Daily work item", "Progress", "Status", ""]}>
          {rows.map((row) => (
            <tr key={row.id} className="border-b border-[#f0ece6] last:border-b-0">
              <td className="px-4 py-3">{row.title}</td>
              <td className="px-4 py-3"><MiniMeter percent={row.progress_percent} /></td>
              <td className="px-4 py-3"><StatusPill status={row.status} /></td>
              <td />
            </tr>
          ))}
        </SheetTable>
      ) : null}

      {view === "assignment" ? (
        <div className="space-y-3 rounded-2xl border border-[#e6e1d8] bg-white p-4">
          <p className="text-sm">Assigned to <span className="font-medium">{names.get(activity.data.assignee_id ?? "") || "Unassigned"}</span></p>
          {canManage ? <Link href={`${href("assignment")}&edit=1`} className="inline-flex h-10 items-center rounded-full border border-[#e6e1d8] px-4 text-sm">Edit activity</Link> : null}
          <SheetTable columns={["Daily work item", "Assigned to", ""]}>
            {rows.map((row) => (
              <tr key={row.id} className="border-b border-[#f0ece6] last:border-b-0">
                <td className="px-4 py-3">{row.title}</td>
                <td className="px-4 py-3"><PersonMark name={names.get(row.assignee_id ?? "") || "Unassigned"} /></td>
                <td />
              </tr>
            ))}
          </SheetTable>
        </div>
      ) : null}

      {view === "issues" ? (
        delayed.length === 0 && rows.every((row) => !row.remarks) ? <p className="rounded-2xl border border-[#e6e1d8] bg-white px-5 py-8 text-sm text-[#6f6b64]">Nothing on this activity is delayed.</p> : (
          <SheetTable columns={["Daily work item", "Due", "Remarks", "Status"]}>
            {[...delayed, ...rows.filter((row) => row.remarks && !delayed.includes(row))].map((row) => (
              <tr key={row.id} className="border-b border-[#f0ece6] last:border-b-0">
                <td className="px-4 py-3">{row.title}</td>
                <td className="px-4 py-3">{row.due_date ? displayDate(row.due_date) : "—"}</td>
                <td className="px-4 py-3">{row.remarks || "—"}</td>
                <td className="px-4 py-3"><StatusPill status={row.status} /></td>
              </tr>
            ))}
          </SheetTable>
        )
      ) : null}
    </WorkSheet>
  );
}

function DailyForm({ people, activityId, cancel }: { people: { id: string; full_name: string | null }[]; activityId: string; cancel: string }) {
  return (
    <form action={saveDailyItem} className="mb-4 grid gap-3 rounded-2xl border border-[#e6e1d8] bg-white p-4 sm:grid-cols-2">
      <input type="hidden" name="activityId" value={activityId} />
      <Field label="Daily work item" name="title" required />
      <Choice label="Assigned to" name="assigneeId">
        <option value="">Unassigned</option>
        {people.map((person) => <option key={person.id} value={person.id}>{person.full_name?.trim() || "Member"}</option>)}
      </Choice>
      <Field label="Planned date" name="plannedDate" type="date" />
      <Field label="Due" name="dueDate" type="date" />
      <Choice label="Status" name="status" defaultValue="pending"><StatusOptions /></Choice>
      <Field label="Progress %" name="progress" type="number" defaultValue="0" />
      <Field label="Quantity" name="quantity" type="number" />
      <Field label="Unit" name="unit" />
      <label className="block text-sm text-[#6f6b64] sm:col-span-2">Description<textarea name="description" rows={2} className="mt-1 w-full rounded-xl border border-[#e6e1d8] px-3 py-2 text-sm" /></label>
      <div className="flex gap-2 sm:col-span-2">
        <button className="h-11 rounded-full bg-[#1c1c1a] px-4 text-sm text-white">Save item</button>
        <Link href={cancel} className="inline-flex h-11 items-center rounded-full border border-[#e6e1d8] px-4 text-sm">Cancel</Link>
      </div>
    </form>
  );
}

function ActivityForm({ activity, people, cancel }: { activity: { id: string; title: string; stage_id: string; status: string; completion_percent: number; assignee_id: string | null; planned_days: number | null; due_date: string | null }; people: { id: string; full_name: string | null }[]; cancel: string }) {
  return (
    <form action={saveActivity} className="mb-4 grid gap-3 rounded-2xl border border-[#e6e1d8] bg-white p-4 sm:grid-cols-2">
      <input type="hidden" name="id" value={activity.id} />
      <input type="hidden" name="stageId" value={activity.stage_id} />
      <input type="hidden" name="returnTo" value={`/tasks/activities/${activity.id}?view=assignment`} />
      <Field label="Activity" name="title" defaultValue={activity.title} required />
      <Choice label="Assigned to" name="assigneeId" defaultValue={activity.assignee_id ?? ""}>
        <option value="">Unassigned</option>
        {people.map((person) => <option key={person.id} value={person.id}>{person.full_name?.trim() || "Member"}</option>)}
      </Choice>
      <Choice label="Status" name="status" defaultValue={activity.status}><StatusOptions /></Choice>
      <Field label="Complete %" name="completion" type="number" defaultValue={String(activity.completion_percent)} />
      <Field label="Planned days" name="plannedDays" type="number" defaultValue={activity.planned_days != null ? String(activity.planned_days) : ""} />
      <Field label="Due" name="dueDate" type="date" defaultValue={activity.due_date ?? ""} />
      <div className="flex flex-wrap items-center gap-2 sm:col-span-2">
        <button className="h-11 rounded-full bg-[#1c1c1a] px-4 text-sm text-white">Save activity</button>
        <Link href={cancel} className="inline-flex h-11 items-center rounded-full border border-[#e6e1d8] px-4 text-sm">Cancel</Link>
        <button formAction={deleteActivity} className="ml-auto text-sm text-[#8a4032] underline-offset-4 hover:underline">Delete activity</button>
      </div>
    </form>
  );
}

function UpdateForm({ items, activityId, cancel }: { items: Item[]; activityId: string; cancel: string }) {
  return (
    <form action={saveSiteUpdate} className="mb-4 grid gap-3 rounded-2xl border border-[#e6e1d8] bg-white p-4 sm:grid-cols-2">
      <input type="hidden" name="activityId" value={activityId} />
      <Choice label="Daily work item" name="itemId" defaultValue={items[0]?.id ?? ""}>
        {items.length === 0 ? <option value="">Add a daily item first</option> : items.map((item) => <option key={item.id} value={item.id}>{item.title}</option>)}
      </Choice>
      <Field label="Work completed" name="title" required />
      <Field label="Date" name="updateDate" type="date" />
      <Field label="Workers" name="workers" type="number" />
      <Field label="Work hours" name="hours" type="number" />
      <label className="block text-sm text-[#6f6b64] sm:col-span-2">Remarks<textarea name="notes" rows={3} className="mt-1 w-full rounded-xl border border-[#e6e1d8] px-3 py-2 text-sm" /></label>
      <div className="flex gap-2 sm:col-span-2">
        <button className="h-11 rounded-full bg-[#1c1c1a] px-4 text-sm text-white">Save update</button>
        <Link href={cancel} className="inline-flex h-11 items-center rounded-full border border-[#e6e1d8] px-4 text-sm">Cancel</Link>
      </div>
    </form>
  );
}
