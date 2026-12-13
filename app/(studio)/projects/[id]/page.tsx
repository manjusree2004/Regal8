import Link from "@/components/intent-link";
import { notFound } from "next/navigation";
import { TaskStatusForm } from "@/components/task-status-form";
import { TaskStatusBadge } from "@/components/task-status-badge";
import { BooksEditor } from "@/components/finance-board";
import { DescriptionForm, FileForm, RemoveFile, RemoveMember, TeamForm } from "@/components/project-records";
import { SiteImageForm } from "@/components/site-image-form";
import { ProjectStage } from "@/components/project-stage";
import { ProjectTabs } from "@/components/project-tabs";
import { StatusPill } from "@/components/status-mark";
import { SnagBoard } from "@/components/snag-board";
import { AdminDelete } from "@/components/admin-delete";
import { DataTable } from "@/components/studio-table";
import { decodeOwnerBooks, ownerBooksDescription } from "@/lib/finance-books";
import { paidValue, type PaidRequestRow } from "@/lib/finance-ledger";
import { createClient } from "@/lib/supabase/server";
import { unitLabel } from "@/lib/materials";
import { loadStudioSession } from "@/lib/studio";
import { displayDate } from "@/lib/format";
import { RemoveSitePhoto, SitePhotoForm } from "@/components/site-photo-form";
import { loadSitePhotos, stageSuggestions } from "@/lib/site-photos";
import { WorkStagesPanel } from "@/components/work-stages-panel";

export const dynamic = "force-dynamic";

const tabs = [
  { id: "overview", label: "Overview" },
  { id: "tasks", label: "Tasks" },
  { id: "materials", label: "Materials" },
  { id: "team", label: "Team" },
  { id: "files", label: "Files" },
  { id: "photos", label: "Site photos" },
  { id: "snags", label: "Snags" },
  { id: "finance", label: "Finance" },
] as const;

const assignmentLabel: Record<string, string> = {
  supervisor: "Supervisor",
  employee: "Employee",
  client_rep: "Client representative",
};

function clientName(value: { name?: string } | { name?: string }[] | null) {
  if (Array.isArray(value)) return value[0]?.name || "Client not set";
  return value?.name || "Client not set";
}

function money(value: number) {
  return new Intl.NumberFormat("en-AE", { style: "currency", currency: "AED", maximumFractionDigits: 0 }).format(value);
}

export default async function ProjectDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ tab?: string; notice?: string; error?: string; add?: string }>;
}) {
  const { id } = await params;
  const { tab: requested, notice, error: formError, add } = await searchParams;
  const tab = tabs.some((item) => item.id === requested) ? requested! : "overview";
  const session = await loadStudioSession();
  if (!session.signedIn) {
    return <p className="text-sm text-[#6f6b64]">Sign in to open this project. Access is not assumed.</p>;
  }

  const supabase = await createClient();
  const [withBuilding, tasksResult, membership] = await Promise.all([
    supabase!
      .from("projects")
      .select("id, code, name, status, location, expected_completion, description, cover_path, building_config, clients(name)")
      .eq("id", id)
      .maybeSingle(),
    supabase!
      .from("tasks")
      .select("id, title, status, priority, deadline, completion_percent, assignee_id")
      .eq("project_id", id)
      .order("deadline", { ascending: true, nullsFirst: false }),
    supabase!.from("project_members").select("can_view_costs").eq("project_id", id),
  ]);
  const projectResult = withBuilding.error?.message.includes("building_config")
    ? await supabase!
      .from("projects")
      .select("id, code, name, status, location, expected_completion, description, cover_path, clients(name)")
      .eq("id", id)
      .maybeSingle()
    : withBuilding;
  const { data, error } = projectResult;

  if (error) return <p className="text-sm text-[#8a4032]">{error.message}</p>;
  if (!data) notFound();

  const tasks = tasksResult.data ?? [];
  const assigneeIds = tab === "tasks"
    ? [...new Set(tasks.map((task) => task.assignee_id).filter((value): value is string => Boolean(value)))]
    : [];
  const assigneeResult = assigneeIds.length > 0
    ? await supabase!.from("profiles").select("id, full_name").in("id", assigneeIds)
    : { data: [] as { id: string; full_name: string | null }[] };
  const assigneeNames = new Map((assigneeResult.data ?? []).map((person) => [person.id, person.full_name?.trim() || "Member"]));
  const done = tasks.filter((task) => task.status === "completed").length;
  const progress = tasks.length === 0 ? null : Math.round((done / tasks.length) * 100);
  const nextTask = tasks.find((task) => task.status !== "completed" && task.deadline) ?? null;
  const canManage = session.role === "admin" || session.role === "supervisor";
  const canSeeMaterials = session.role === "admin" || session.role === "supervisor" || session.role === "employee";
  const canSeeFinance = session.role === "admin" || (membership.data ?? []).some((row) => row.can_view_costs);

  return (
    <section className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <Link href="/projects" className="text-sm text-[#6f6b64] underline-offset-4 hover:underline">All projects</Link>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <p className="text-xs tracking-[0.16em] text-[#8a857c]">{data.code}</p>
            <StatusPill status={data.status} />
          </div>
          <h1 className="mt-1 text-[32px] font-semibold tracking-[-0.03em]">{data.name}</h1>
          <p className="mt-2 text-sm text-[#6f6b64]">
            {clientName(data.clients as { name?: string } | { name?: string }[] | null)}
            {data.location ? ` · ${data.location}` : ""}
            {"building_config" in data && data.building_config ? ` · ${data.building_config}` : ""}
          </p>
        </div>
        <ProgressRing percent={progress} />
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <Fact label="Next task" value={nextTask ? nextTask.title : "None dated"} />
        <Fact label="Deadline" value={data.expected_completion ? displayDate(data.expected_completion) : "Not set"} />
        <Fact label="Built-up area" value={"building_config" in data && data.building_config ? String(data.building_config) : "Not set"} />
      </div>

      <ProjectStage projectId={id} name={data.name} code={data.code} status={data.status} canChange={session.role === "admin"} />

      <ProjectTabs projectId={id} tab={tab}>
        {tab === "tasks" ? (
          <div className="space-y-3">
            <WorkStagesPanel projectId={id} canManage={canManage} add={add} notice={notice} error={formError} />
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-lg font-semibold">Tasks</h2>
              {canManage ? (
                <Link href={`/tasks/new?project=${id}`} className="inline-flex h-11 items-center rounded-full bg-[#1c1c1a] px-4 text-sm text-white">
                  New task
                </Link>
              ) : null}
            </div>
            {tasksResult.error ? <p className="text-sm text-[#8a4032]">{tasksResult.error.message}</p> : null}
            <DataTable
              columns={["Task", "Status", "Priority", "Assigned", "Due", ...(canManage || tasks.some((task) => task.assignee_id === session.userId) ? ["Update"] : []), ...(session.role === "admin" ? ["Delete"] : [])]}
              empty="No tasks are saved on this project."
              rows={tasks.map((task) => ({
                key: task.id,
                href: `/tasks/${task.id}`,
                cells: [
                  task.title,
                  <StatusPill status={task.status} />,
                  task.priority,
                  task.assignee_id ? assigneeNames.get(task.assignee_id) || "Assigned member" : "Unassigned",
                  task.deadline ? displayDate(task.deadline) : "—",
                  ...(canManage || tasks.some((item) => item.assignee_id === session.userId) ? [canManage || task.assignee_id === session.userId ? <TaskStatusForm key={task.id} taskId={task.id} status={task.status} /> : "—"] : []),
                  ...(session.role === "admin" ? [<AdminDelete key={`${task.id}-delete`} id={task.id} kind="task" name={task.title} />] : []),
                ],
              }))}
            />
          </div>
        ) : tab === "materials" ? (
          <MaterialsPanel projectId={id} canView={canSeeMaterials} canRecord={canManage} />
        ) : tab === "team" ? (
          <TeamPanel projectId={id} canManage={session.role === "admin"} />
        ) : tab === "files" ? (
          <FilesPanel projectId={id} canManage={session.role === "admin"} />
        ) : tab === "photos" ? (
          <SitePhotosPanel projectId={id} projectCode={data.code} projectName={data.name} userId={session.userId ?? ""} role={session.role ?? ""} />
        ) : tab === "snags" ? (
          <SnagBoard projectId={id} canManage={canManage} canDelete={session.role === "admin"} />
        ) : tab === "finance" ? (
          <FinancePanel projectId={id} allowed={canSeeFinance} canEdit={session.role === "admin"} />
        ) : (
          <article className="rounded-[22px] border border-[#e6e1d8] bg-white p-5">
            <h2 className="text-lg font-semibold">Site image</h2>
            {data.cover_path ? (
              <img src={data.cover_path} alt="" className="mt-3 h-52 w-full rounded-2xl object-cover" />
            ) : (
              <p className="mt-3 text-sm text-[#8a857c]">No site image yet. The projects list stays plain until one is saved.</p>
            )}
            {session.role === "admin" ? <SiteImageForm projectId={id} hasImage={Boolean(data.cover_path)} /> : null}
            <p className="mt-4 text-sm leading-6 text-[#6f6b64]">
              {tasks.length === 0 ? "No tasks yet." : `${done} of ${tasks.length} tasks completed.`}
            </p>
            {session.role === "admin" ? (
              <DescriptionForm projectId={id} description={data.description} building={"building_config" in data ? (data.building_config as string | null) : null} />
            ) : (
              <p className="mt-4 text-sm leading-6 text-[#6f6b64]">{data.description || "No description has been saved."}</p>
            )}
          </article>
        )}
      </ProjectTabs>
    </section>
  );
}

function ProgressRing({ percent }: { percent: number | null }) {
  const angle = percent === null ? 0 : percent * 3.6;
  return (
    <div className="grid h-28 w-28 place-items-center rounded-full" style={{ background: `conic-gradient(#1c1c1a ${angle}deg, #e7e2d8 0deg)` }}>
      <div className="grid h-20 w-20 place-items-center rounded-full bg-[#f7f4ee] text-center">
        <span className="text-lg font-semibold">{percent === null ? "—" : `${percent}%`}</span>
        <span className="text-[10px] text-[#8a857c]">Tasks</span>
      </div>
    </div>
  );
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <article className="rounded-[18px] border border-[#e6e1d8] bg-white px-4 py-3">
      <p className="text-xs text-[#8a857c]">{label}</p>
      <p className="mt-1 text-sm font-medium">{value}</p>
    </article>
  );
}

async function MaterialsPanel({ projectId, canView, canRecord }: { projectId: string; canView: boolean; canRecord: boolean }) {
  if (!canView) {
    return <p className="rounded-[22px] border border-[#e6e1d8] bg-white p-5 text-sm text-[#6f6b64]">Material use on this project is internal. This account cannot open it.</p>;
  }
  const supabase = await createClient();
  const { data, error } = await supabase!
    .from("material_ledger")
    .select("id, material_item_id, material_name, quantity, unit, txn_date, amount, kind")
    .eq("project_id", projectId)
    .eq("kind", "issue")
    .order("txn_date", { ascending: false });

  return (
    <article className="rounded-[22px] border border-[#e6e1d8] bg-white p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-semibold">Materials used</h2>
        {canRecord ? (
          <Link href={`/materials/issue?project=${projectId}`} className="inline-flex h-11 items-center rounded-full bg-[#1c1c1a] px-4 text-sm text-white">
            Issue material
          </Link>
        ) : null}
      </div>
      <p className="mt-2 text-sm text-[#6f6b64]">Only stock issued to this project. Damage and waste stay in the studio stock record.</p>
      {error ? <p className="mt-3 text-sm text-[#8a4032]">{error.message}</p> : null}
      <div className="mt-4">
        <DataTable
          columns={["Material", "Quantity", "Date"]}
          empty="No material has been issued to this project."
          rows={(data ?? []).map((row) => ({
            key: row.id,
            href: `/materials/${row.material_item_id}`,
            cells: [row.material_name, `${row.quantity} ${unitLabel(row.unit)}`, displayDate(row.txn_date)],
          }))}
        />
      </div>
    </article>
  );
}

async function TeamPanel({ projectId, canManage }: { projectId: string; canManage: boolean }) {
  const supabase = await createClient();
  const [members, people] = await Promise.all([
    supabase!.from("project_members").select("id, assignment, user_id, profiles(full_name, role)").eq("project_id", projectId),
    canManage ? supabase!.from("profiles").select("id, full_name, role").eq("active", true).order("full_name") : Promise.resolve({ data: [], error: null }),
  ]);
  const assigned = new Set((members.data ?? []).map((row) => row.user_id));
  const available = (people.data ?? []).filter((person) => !assigned.has(person.id)).map((person) => ({
    id: person.id,
    full_name: person.full_name || "Unnamed",
    role: person.role,
  }));

  return (
    <article className="rounded-[22px] border border-[#e6e1d8] bg-white p-5">
      <h2 className="text-lg font-semibold">Team</h2>
      <p className="mt-1 text-xs text-[#6f6b64]">People with accounts who work on this project.</p>
      {members.error ? <p className="mt-3 text-sm text-[#8a4032]">{members.error.message}</p> : null}
      <div className="mt-4">
        <DataTable
          columns={["Name", "Assignment", ...(canManage ? [""] : [])]}
          empty="No one is assigned to this project yet."
          rows={(members.data ?? []).map((row) => {
            const profile = row.profiles as { full_name?: string; role?: string } | { full_name?: string; role?: string }[] | null;
            const person = Array.isArray(profile) ? profile[0] : profile;
            const name = person?.full_name || "Unnamed";
            return {
              key: row.id,
              cells: [
                name,
                assignmentLabel[row.assignment] ?? row.assignment,
                ...(canManage ? [<RemoveMember key={row.id} projectId={projectId} memberId={row.id} name={name} />] : []),
              ],
            };
          })}
        />
      </div>
      {canManage ? <TeamForm projectId={projectId} people={available} /> : null}
    </article>
  );
}

async function SitePhotosPanel({ projectId, projectCode, projectName, userId, role }: { projectId: string; projectCode: string; projectName: string; userId: string; role: string }) {
  const supabase = await createClient();
  const [photos, membership] = await Promise.all([
    loadSitePhotos(projectId),
    supabase!.from("project_members").select("can_edit, can_upload").eq("project_id", projectId).eq("user_id", userId),
  ]);
  // Same rule as the database: an admin, or a member of this project who may upload or edit.
  const canUpload = role === "admin" || (role !== "client_rep" && (membership.data ?? []).some((row) => row.can_edit || row.can_upload));
  const total = photos.days.reduce((sum, item) => sum + item.photos.length, 0);

  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-lg font-semibold">Site photos</h2>
        <p className="mt-1 text-sm text-[#6f6b64]">Photos from site, day by day, taken with the in-app camera and stamped with the street address, GPS position, UAE time, zone and stage.</p>
      </div>
      {canUpload ? <SitePhotoForm projectId={projectId} projectCode={projectCode} projectName={projectName} lastStage={photos.lastStage} lastZone={photos.lastZone} stages={stageSuggestions} zones={photos.zones} /> : null}
      {photos.error ? <p className="text-sm text-[#8a4032]">{photos.error}</p> : null}
      {total === 0 && !photos.error ? (
        <p className="rounded-[22px] border border-[#e6e1d8] bg-white px-5 py-8 text-sm text-[#8a857c]">No site photos yet.</p>
      ) : null}
      {photos.days.map((group) => (
        <article key={group.date} className="rounded-[22px] border border-[#e6e1d8] bg-white p-4 sm:p-5">
          <h3 className="flex items-baseline justify-between gap-3 text-base font-semibold">
            <span>{displayDate(group.date)}</span>
            <span className="text-xs font-normal text-[#8a857c]">{group.photos.length === 1 ? "1 photo" : `${group.photos.length} photos`}</span>
          </h3>
          <ul className="mt-3 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {group.photos.map((photo) => (
              <li key={photo.id} className="overflow-hidden rounded-2xl border border-[#f0ece6] bg-[#fbfaf7]">
                {photo.thumbUrl ? (
                  <a href={photo.fullUrl ?? photo.thumbUrl} target="_blank" rel="noreferrer" className="block bg-[#e7e2d8]">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={photo.thumbUrl} alt={photo.description} loading="lazy" decoding="async" className="aspect-[4/3] w-full object-cover" />
                  </a>
                ) : (
                  <div className="grid aspect-[4/3] place-items-center bg-[#e7e2d8] text-xs text-[#8a857c]">Photo not available</div>
                )}
                <div className="space-y-1.5 p-3">
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="font-medium text-[#1c1c1a]">{photo.time || "Time not set"}</span>
                    {photo.stage ? <span className="rounded-full bg-[#f3e6cf] px-2 py-0.5 text-[#8a6232]">{photo.stage}</span> : null}
                    {photo.zone ? <span className="rounded-full bg-[#ece8e1] px-2 py-0.5 text-[#5f5a52]">{photo.zone}</span> : null}
                  </div>
                  {photo.gps === "fix" && (photo.street || photo.place) ? (
                    <p className="text-xs leading-4 text-[#5f5a52]">
                      {photo.street || photo.place}
                      <span className="ml-1 text-[10px] text-[#a19c93]">© OpenStreetMap</span>
                    </p>
                  ) : null}
                  {photo.gps === "fix" && photo.lat !== null && photo.lng !== null ? (
                    <a
                      href={`https://www.google.com/maps?q=${photo.lat},${photo.lng}`}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex text-xs text-[#2f7d57] underline underline-offset-2"
                    >
                      {`GPS ${photo.lat.toFixed(5)}, ${photo.lng.toFixed(5)}${photo.accuracy !== null ? ` ±${photo.accuracy} m` : ""} · Map`}
                    </a>
                  ) : photo.gps === "none" ? (
                    <p className="text-xs text-[#b42318]">GPS not available</p>
                  ) : null}
                  <p className="text-sm leading-5 text-[#1c1c1a]">{photo.description}</p>
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate text-xs text-[#8a857c]">{photo.by ? `By ${photo.by}` : ""}</span>
                    {canUpload ? <RemoveSitePhoto id={photo.id} projectId={projectId} /> : null}
                  </div>
                </div>
              </li>
            ))}
          </ul>
        </article>
      ))}
    </div>
  );
}

async function FilesPanel({ projectId, canManage }: { projectId: string; canManage: boolean }) {
  const supabase = await createClient();
  const { data, error } = await supabase!
    .from("documents")
    .select("id, title, category")
    .eq("project_id", projectId)
    .eq("archived", false)
    .or("current_path.is.null,current_path.not.like.site-photos/*") // site photos have their own tab
    .order("created_at", { ascending: false });

  return (
    <article className="rounded-[22px] border border-[#e6e1d8] bg-white p-5">
      <h2 className="text-lg font-semibold">Files</h2>
      <p className="mt-1 text-xs text-[#6f6b64]">Drawings and photographs kept on this project.</p>
      {error ? <p className="mt-3 text-sm text-[#8a4032]">{error.message}</p> : null}
      <div className="mt-4">
        <DataTable
          columns={["File", "Category", ""]}
          empty="No files are saved on this project."
          rows={(data ?? []).map((file) => ({
            key: file.id,
            cells: [
              file.title,
              file.category,
              <span key={file.id} className="flex items-center gap-2">
                <a href={`/resources/open/${file.id}`} className="inline-flex h-8 items-center rounded-full border border-[#e6e1d8] px-3 text-xs">
                  Open
                </a>
                {canManage ? <RemoveFile projectId={projectId} fileId={file.id} name={file.title} /> : null}
              </span>,
            ],
          }))}
        />
      </div>
      {canManage ? <FileForm projectId={projectId} /> : null}
    </article>
  );
}

async function FinancePanel({ projectId, allowed, canEdit }: { projectId: string; allowed: boolean; canEdit: boolean }) {
  if (!allowed) {
    return <p className="rounded-[22px] border border-[#e6e1d8] bg-white p-5 text-sm text-[#6f6b64]">Money for this project stays hidden for this account.</p>;
  }
  const supabase = await createClient();
  const [expenses, receipts, summary, project, proofs, paid] = await Promise.all([
    supabase!.from("expenses").select("id, expense_date, category, amount_net, total, description, receipt_ref, approval_status, daily_report_id").eq("project_id", projectId).order("expense_date", { ascending: false }),
    supabase!.from("client_receipts").select("id, received_on, amount_net, method, reference").eq("project_id", projectId).order("received_on", { ascending: false }),
    supabase!.from("project_money_summary").select("labour_cost, material_cost, equipment_cost, other_cost, expense_vat, cash_in").eq("project_id", projectId).maybeSingle(),
    supabase!.from("projects").select("budget").eq("id", projectId).maybeSingle(),
    supabase!.from("expenses").select("id").eq("project_id", projectId).not("receipt_path", "is", null),
    supabase!.from("payment_requests").select("id, code, title, amount, paid_amount, paid_on, project_id, created_at").eq("project_id", projectId).eq("status", "paid").order("paid_on", { ascending: false }),
  ]);
  // Paid payment requests are money out for this project, like approved expenses.
  const paidRows = (paid.error ? [] : paid.data ?? []) as PaidRequestRow[];
  const paidOut = paidRows.reduce((sum, row) => sum + paidValue(row), 0);
  const proofIds = new Set((proofs.data ?? []).map((row) => row.id));
  const visibleExpenses = (expenses.data ?? []).filter((row) => row.description !== ownerBooksDescription);
  const booksRow = (expenses.data ?? []).find((row) => row.description === ownerBooksDescription && !row.daily_report_id);
  const books = decodeOwnerBooks(booksRow?.receipt_ref);
  const approved = visibleExpenses.filter((row) => row.approval_status === "approved" && !row.daily_report_id);
  const direct = approved.reduce((sum, row) => sum + Number(row.total ?? row.amount_net ?? 0), 0);
  const recordedReceived = Number(summary.data?.cash_in ?? 0);
  const budget = project.data?.budget === null || project.data?.budget === undefined ? null : Number(project.data.budget);
  const labour = Number(summary.data?.labour_cost ?? 0);
  const materials = Number(summary.data?.material_cost ?? 0);
  const equipment = Number(summary.data?.equipment_cost ?? 0);
  const site = labour + materials + equipment + Number(summary.data?.other_cost ?? 0) + Number(summary.data?.expense_vat ?? 0);
  const recordedSpent = site + direct + paidOut;
  const spent = books?.spent ?? recordedSpent;
  const received = books?.received ?? recordedReceived;

  return (
    <article className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {canEdit ? (
          <BooksEditor projectId={projectId} budget={budget} spent={spent} received={received} />
        ) : (
          <>
            <Fact label="Budget" value={budget === null ? "Not set" : money(budget)} />
            <Fact label="Spent" value={money(spent)} />
            <Fact label="Selling price" value={money(received)} />
            <Fact label="Profit" value={money(received - spent)} />
          </>
        )}
      </div>
      {summary.data ? (
        <p className="text-sm leading-6 text-[#6f6b64]">
          Approved site records: labour {money(labour)}, materials {money(materials)}, equipment {money(equipment)}.
          {budget !== null ? ` Deviation (budget minus spend) ${money(budget - spent)}.` : ""}
        </p>
      ) : null}
      <div className="flex flex-wrap gap-2">
        <Link href={`/finance/expense?project=${projectId}`} className="h-8 rounded-full border border-[#e6e1d8] bg-white px-3 text-xs leading-8">Add expense</Link>
        <Link href={`/finance/payment?project=${projectId}`} className="h-8 rounded-full border border-[#e6e1d8] bg-white px-3 text-xs leading-8">Record payment</Link>
      </div>
      {expenses.error ? <p className="text-sm text-[#8a4032]">{expenses.error.message}</p> : null}
      {receipts.error ? <p className="text-sm text-[#8a4032]">{receipts.error.message}</p> : null}
      <DataTable
        columns={["Record", "Amount", "Date", "Status", "Proof", ...(canEdit ? ["Delete"] : [])]}
        empty="No expenses or receipts are saved on this project."
        rows={[
          ...visibleExpenses.map((row) => ({
            key: row.id,
            cells: [
              row.description?.trim() || row.category,
              money(Number(row.amount_net)),
              displayDate(row.expense_date),
              row.approval_status,
              proofIds.has(row.id) ? <a href={`/finance/proof/${row.id}`} className="underline-offset-4 hover:underline">Open</a> : "—",
              ...(canEdit ? [<AdminDelete key={`${row.id}-delete`} id={row.id} kind="expense" name={row.description?.trim() || row.category} />] : []),
            ],
          })),
          ...paidRows.map((row) => ({
            key: row.id,
            cells: [
              `${row.code} · ${row.title?.trim() || "Payment request"}`,
              money(paidValue(row)),
              displayDate(row.paid_on ?? row.created_at),
              "paid",
              <Link key={`${row.id}-open`} href={`/finance/payments/${row.id}`} className="underline-offset-4 hover:underline">Open</Link>,
              ...(canEdit ? [<AdminDelete key={`${row.id}-delete`} id={row.id} kind="payment" name={row.title?.trim() || row.code} />] : []),
            ],
          })),
          ...(receipts.data ?? []).map((row) => ({
            key: row.id,
            cells: [
              "Receipt",
              money(Number(row.amount_net)),
              displayDate(row.received_on),
              row.method || "Received",
              "—",
              ...(canEdit ? [<AdminDelete key={`${row.id}-delete`} id={row.id} kind="receipt" name="this receipt" />] : []),
            ],
          })),
        ]}
      />
    </article>
  );
}
