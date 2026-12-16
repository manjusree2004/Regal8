import Link from "@/components/intent-link";
import { deleteWorkStage, saveActivity, saveWorkStage } from "@/app/actions/work";
import { SitePhotoDays } from "@/components/site-photo-days";
import { SitePhotoForm } from "@/components/site-photo-form";
import { StatusPill } from "@/components/status-mark";
import { Choice, Field, StatusOptions, hierarchyMissing } from "@/components/work-ui";
import { MiniMeter, PersonMark, SheetTable, WorkSheet, daysSince } from "@/components/work-sheet";
import { displayDate } from "@/lib/format";
import { loadSitePhotos } from "@/lib/site-photos";
import { loadStudioList } from "@/lib/studio-options";
import { createClient } from "@/lib/supabase/server";
import { loadStudioSession } from "@/lib/studio";
import { studioToday } from "@/lib/today";

export const dynamic = "force-dynamic";

type Activity = {
  id: string;
  title: string;
  status: string;
  completion_percent: number;
  assignee_id: string | null;
  planned_days: number | null;
  start_date: string | null;
  due_date: string | null;
};

const views = [
  { id: "activities", label: "Activities" },
  { id: "diary", label: "Site Diary" },
  { id: "progress", label: "Progress" },
  { id: "issues", label: "Issues" },
  { id: "details", label: "Details" },
] as const;

export default async function StagePage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ view?: string; add?: string; error?: string; notice?: string }> }) {
  const { id } = await params;
  const query = await searchParams;
  const view = views.some((item) => item.id === query.view) ? query.view! : "activities";
  const session = await loadStudioSession();
  if (!session.signedIn) return <p className="text-sm text-[#6f6b64]">Sign in to open this work stage.</p>;
  const supabase = await createClient();
  const stage = await supabase!.from("work_stages").select("id, title, project_id, status, planned_days, start_date, due_date").eq("id", id).maybeSingle();
  if (stage.error && hierarchyMissing(stage.error.message)) return <p className="text-sm text-[#6f6b64]">Work stages are not in the database yet. Tasks already saved on each project are still available.</p>;
  if (stage.error) return <p className="text-sm text-[#8a4032]">{stage.error.message}</p>;
  if (!stage.data) return <p className="text-sm text-[#6f6b64]">This work stage is not available.</p>;

  const emptyPhotos: Awaited<ReturnType<typeof loadSitePhotos>> = { error: null, days: [], lastStage: "", lastZone: "", zones: [] };
  const [activities, project, people, photos, membership, stageList] = await Promise.all([
    supabase!.from("work_activities").select("id, title, status, completion_percent, assignee_id, planned_days, start_date, due_date").eq("stage_id", id).order("sort_order").order("title"),
    supabase!.from("projects").select("name, code").eq("id", stage.data.project_id).maybeSingle(),
    view === "activities"
      ? supabase!.from("profiles").select("id, full_name").eq("active", true).order("full_name")
      : Promise.resolve({ data: [] as { id: string; full_name: string | null }[] }),
    view === "diary" ? loadSitePhotos(stage.data.project_id) : Promise.resolve(emptyPhotos),
    session.userId
      ? supabase!.from("project_members").select("can_edit, can_upload").eq("project_id", stage.data.project_id).eq("user_id", session.userId)
      : Promise.resolve({ data: [] as { can_edit: boolean; can_upload: boolean }[] }),
    view === "diary" ? loadStudioList("site_stage") : Promise.resolve({ names: [] as string[] }),
  ]);
  const rows = (activities.data ?? []) as Activity[];
  const names = new Map((people.data ?? []).map((person) => [person.id, person.full_name?.trim() || "Member"]));
  const percent = rows.length === 0 ? (stage.data.status === "completed" ? 100 : 0) : Math.round(rows.reduce((sum, row) => sum + row.completion_percent, 0) / rows.length);
  const canManage = session.role === "admin" || session.role === "supervisor";
  const canUpload = session.role === "admin" || (session.role !== "client_rep" && (membership.data ?? []).some((row) => row.can_edit || row.can_upload));
  const today = studioToday();
  const elapsed = daysSince(stage.data.start_date, today);
  const label = project.data ? `${project.data.code ? `${project.data.code} · ` : ""}${project.data.name}` : "Project";
  const stageTitle = stage.data.title;
  const href = (next: string) => `/tasks/stages/${id}?view=${next}`;
  const delayed = rows.filter((row) => row.status === "delayed" || (row.status !== "completed" && Boolean(row.due_date) && String(row.due_date) < today));
  const photoCount = photos.days.reduce((sum, item) => sum + item.photos.length, 0);

  return (
    <WorkSheet
      crumbs={[{ href: "/tasks", label: "Tasks" }, { href: `/projects/${stage.data.project_id}/stages`, label }, { label: stageTitle }]}
      title={stageTitle}
      percent={percent}
      facts={[
        { label: "Planned", value: stage.data.planned_days != null ? `${stage.data.planned_days} days` : "Not set" },
        { label: "Elapsed", value: elapsed == null ? "Not set" : `${elapsed} days` },
        { label: "Expected finish", value: stage.data.due_date ? displayDate(stage.data.due_date) : "Not set" },
      ]}
      tabs={views.map((item) => ({ href: href(item.id), label: item.label, active: view === item.id }))}
      action={view === "activities" && canManage ? <Link href={`${href("activities")}&add=1`} className="inline-flex h-10 items-center rounded-full bg-[#c4a574] px-4 text-sm font-medium text-[#1c1c1a]">+ Add activity</Link> : null}
      notice={query.notice === "saved" ? "Saved." : null}
      error={query.error}
    >
      {view === "activities" && query.add === "1" && canManage ? (
        <form action={saveActivity} className="mb-4 grid gap-3 rounded-2xl border border-[#e6e1d8] bg-white p-4 sm:grid-cols-2">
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
            <Link href={href("activities")} className="inline-flex h-11 items-center rounded-full border border-[#e6e1d8] bg-white px-4 text-sm">Cancel</Link>
          </div>
        </form>
      ) : null}
      {view === "activities" ? (
        <SheetTable columns={["Activity", "Assigned to", "Progress", "Status", ""]}>
          {rows.length === 0 ? (
            <tr><td colSpan={5} className="px-4 py-8 text-sm text-[#6f6b64]">No activities yet. Add the work that belongs in this stage.</td></tr>
          ) : rows.map((row) => (
            <tr key={row.id} className="relative border-b border-[#f0ece6] last:border-b-0 hover:bg-[#fbf9f6]">
              <td className="px-4 py-3 font-medium">
                <Link href={`/tasks/activities/${row.id}`} className="after:absolute after:inset-0 after:content-['']">{row.title}</Link>
              </td>
              <td className="px-4 py-3"><PersonMark name={names.get(row.assignee_id ?? "") || "Unassigned"} /></td>
              <td className="px-4 py-3"><MiniMeter percent={row.completion_percent} /></td>
              <td className="px-4 py-3"><span className="relative z-10"><StatusPill status={row.status} /></span></td>
              <td className="px-4 py-3 text-[#c4a574]">›</td>
            </tr>
          ))}
        </SheetTable>
      ) : null}
      {view === "diary" ? (
        <div className="space-y-4">
          {photos.error ? <p className="text-sm text-[#8a4032]">{photos.error}</p> : null}
          {canUpload && project.data ? (
            <SitePhotoForm
              projectId={stage.data.project_id}
              projectCode={project.data.code ?? ""}
              projectName={project.data.name}
              lastStage={stageTitle}
              lastZone={photos.lastZone}
              stages={[stageTitle, ...stageList.names.filter((item) => item.toLowerCase() !== stageTitle.toLowerCase())]}
              zones={photos.zones}
            />
          ) : null}
          {photoCount === 0 && !photos.error ? <p className="rounded-2xl border border-[#e6e1d8] bg-white px-5 py-8 text-sm text-[#8a857c]">No site photos yet.</p> : null}
          <SitePhotoDays days={photos.days} canUpload={canUpload} projectId={stage.data.project_id} />
        </div>
      ) : null}
      {view === "progress" ? (
        <div className="grid gap-3 sm:grid-cols-3">
          <Stat label="Activities" value={String(rows.length)} />
          <Stat label="Completed" value={String(rows.filter((row) => row.status === "completed").length)} />
          <Stat label="In progress" value={String(rows.filter((row) => row.status === "in_progress").length)} />
          <div className="sm:col-span-3">
            <SheetTable columns={["Activity", "Progress", "Status", ""]}>
              {rows.map((row) => (
                <tr key={row.id} className="border-b border-[#f0ece6] last:border-b-0">
                  <td className="px-4 py-3">{row.title}</td>
                  <td className="px-4 py-3"><MiniMeter percent={row.completion_percent} /></td>
                  <td className="px-4 py-3"><StatusPill status={row.status} /></td>
                  <td />
                </tr>
              ))}
            </SheetTable>
          </div>
        </div>
      ) : null}
      {view === "issues" ? (
        delayed.length === 0 ? <p className="rounded-2xl border border-[#e6e1d8] bg-white px-5 py-8 text-sm text-[#6f6b64]">Nothing in this stage is delayed.</p> : (
          <SheetTable columns={["Activity", "Due", "Status", ""]}>
            {delayed.map((row) => (
              <tr key={row.id} className="relative border-b border-[#f0ece6] last:border-b-0 hover:bg-[#fbf9f6]">
                <td className="px-4 py-3 font-medium"><Link href={`/tasks/activities/${row.id}`} className="after:absolute after:inset-0 after:content-['']">{row.title}</Link></td>
                <td className="px-4 py-3">{row.due_date ? displayDate(row.due_date) : "—"}</td>
                <td className="px-4 py-3"><span className="relative z-10"><StatusPill status={row.status} /></span></td>
                <td className="px-4 py-3 text-[#c4a574]">›</td>
              </tr>
            ))}
          </SheetTable>
        )
      ) : null}
      {view === "details" ? (
        <div className="rounded-2xl border border-[#e6e1d8] bg-white p-4">
          {canManage ? (
            <form action={saveWorkStage} className="grid gap-3 sm:grid-cols-2">
              <input type="hidden" name="id" value={id} />
              <input type="hidden" name="projectId" value={stage.data.project_id} />
              <input type="hidden" name="returnTo" value={`/tasks/stages/${id}?view=details`} />
              <Field label="Work stage" name="title" defaultValue={stageTitle} required />
              <Choice label="Status" name="status" defaultValue={stage.data.status}><StatusOptions /></Choice>
              <Field label="Planned days" name="plannedDays" type="number" defaultValue={stage.data.planned_days != null ? String(stage.data.planned_days) : ""} />
              <Field label="Start" name="startDate" type="date" defaultValue={stage.data.start_date ?? ""} />
              <Field label="Due" name="dueDate" type="date" defaultValue={stage.data.due_date ?? ""} />
              <div className="flex flex-wrap items-center gap-2 sm:col-span-2">
                <button className="h-11 rounded-full bg-[#1c1c1a] px-4 text-sm text-white">Save stage</button>
                <button formAction={deleteWorkStage} className="ml-auto text-sm text-[#8a4032] underline-offset-4 hover:underline">Delete work stage</button>
              </div>
            </form>
          ) : (
            <dl className="grid gap-3 text-sm sm:grid-cols-2">
              <div><dt className="text-[#8a857c]">Status</dt><dd className="mt-1"><StatusPill status={stage.data.status} /></dd></div>
              <div><dt className="text-[#8a857c]">Planned</dt><dd className="mt-1">{stage.data.planned_days != null ? `${stage.data.planned_days} days` : "Not set"}</dd></div>
              <div><dt className="text-[#8a857c]">Start</dt><dd className="mt-1">{stage.data.start_date ? displayDate(stage.data.start_date) : "Not set"}</dd></div>
              <div><dt className="text-[#8a857c]">Expected finish</dt><dd className="mt-1">{stage.data.due_date ? displayDate(stage.data.due_date) : "Not set"}</dd></div>
            </dl>
          )}
        </div>
      ) : null}
    </WorkSheet>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-2xl border border-[#e6e1d8] bg-white px-4 py-3">
      <p className="text-xs text-[#8a857c]">{label}</p>
      <p className="mt-1 text-lg font-semibold">{value}</p>
    </div>
  );
}
