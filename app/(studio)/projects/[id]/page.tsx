import Link from "@/components/intent-link";
import { notFound } from "next/navigation";
import { TaskStatusForm } from "@/components/task-status-form";
import { BooksEditor } from "@/components/finance-board";
import { DescriptionForm, FileForm, RemoveFile, RemoveMember, TeamForm } from "@/components/project-records";
import { SiteImageForm } from "@/components/site-image-form";
import { ProjectStage } from "@/components/project-stage";
import { ProjectTabs } from "@/components/project-tabs";
import { SnagBoard } from "@/components/snag-board";
import { decodeOwnerBooks, ownerBooksDescription } from "@/lib/finance-books";
import { createClient } from "@/lib/supabase/server";
import { unitLabel } from "@/lib/materials";
import { loadStudioSession } from "@/lib/studio";
import { displayDate } from "@/lib/format";

export const dynamic = "force-dynamic";

const tabs = [
  { id: "overview", label: "Overview" },
  { id: "tasks", label: "Tasks" },
  { id: "materials", label: "Materials" },
  { id: "team", label: "Team" },
  { id: "files", label: "Files" },
  { id: "snags", label: "Snags" },
  { id: "finance", label: "Finance" },
] as const;

const assignmentLabel: Record<string, string> = {
  supervisor: "Supervisor",
  employee: "Employee",
  client_rep: "Client representative",
};

const statusLabel: Record<string, string> = {
  planning: "Planning",
  active: "Active",
  on_hold: "On hold",
  completed: "Completed",
  archived: "Archived",
  pending: "Pending",
  in_progress: "In progress",
  delayed: "Delayed",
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
  searchParams: Promise<{ tab?: string }>;
}) {
  const { id } = await params;
  const { tab: requested } = await searchParams;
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
          <p className="mt-3 text-xs tracking-[0.16em] text-[#8a857c]">{data.code}</p>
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
          <article className="rounded-[22px] border border-[#e6e1d8] bg-white p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-lg font-semibold">Tasks</h2>
              {canManage ? (
                <Link href={`/tasks/new?project=${id}`} className="inline-flex h-11 items-center rounded-full bg-[#1c1c1a] px-4 text-sm text-white">
                  New task
                </Link>
              ) : null}
            </div>
            {tasksResult.error ? <p className="mt-3 text-sm text-[#8a4032]">{tasksResult.error.message}</p> : null}
            {tasks.length === 0 ? (
              <p className="mt-4 text-sm text-[#8a857c]">No tasks are saved on this project.</p>
            ) : (
              <ul className="mt-3 divide-y divide-[#f0ece6]">
                {tasks.map((task) => (
                  <li key={task.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                    <div>
                      <Link href={`/tasks/${task.id}`} className="font-medium underline-offset-4 hover:underline">{task.title}</Link>
                      <p className="mt-1 text-sm text-[#6f6b64]">
                        {statusLabel[task.status] ?? task.status} · {task.priority}
                        {` · ${task.assignee_id ? assigneeNames.get(task.assignee_id) || "Assigned member" : "Unassigned"}`}
                        {task.deadline ? ` · Due ${displayDate(task.deadline)}` : ""}
                      </p>
                    </div>
                    {canManage ? <TaskStatusForm taskId={task.id} status={task.status} /> : null}
                  </li>
                ))}
              </ul>
            )}
          </article>
        ) : tab === "materials" ? (
          <MaterialsPanel projectId={id} canView={canSeeMaterials} canRecord={canManage} />
        ) : tab === "team" ? (
          <TeamPanel projectId={id} canManage={session.role === "admin"} />
        ) : tab === "files" ? (
          <FilesPanel projectId={id} canManage={session.role === "admin"} />
        ) : tab === "snags" ? (
          <SnagBoard projectId={id} canManage={canManage} />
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
      {(data ?? []).length === 0 ? (
        <p className="mt-4 text-sm text-[#8a857c]">No material has been issued to this project.</p>
      ) : (
        <ul className="mt-3 divide-y divide-[#f0ece6]">
          {(data ?? []).map((row) => (
            <li key={row.id}>
              <Link href={`/materials/${row.material_item_id}`} className="block py-3 text-sm">
                <span className="font-medium">{row.material_name}</span>
                <span className="text-[#6f6b64]"> · {row.quantity} {unitLabel(row.unit)} · {displayDate(row.txn_date)}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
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
      {(members.data ?? []).length === 0 ? (
        <p className="mt-4 text-sm text-[#8a857c]">No one is assigned to this project yet.</p>
      ) : (
        <ul className="mt-3 divide-y divide-[#f0ece6]">
          {(members.data ?? []).map((row) => {
            const profile = row.profiles as { full_name?: string; role?: string } | { full_name?: string; role?: string }[] | null;
            const person = Array.isArray(profile) ? profile[0] : profile;
            const name = person?.full_name || "Unnamed";
            return (
              <li key={row.id} className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm">
                <p>
                  <span className="font-medium">{name}</span>
                  <span className="text-[#6f6b64]"> · {assignmentLabel[row.assignment] ?? row.assignment}</span>
                </p>
                {canManage ? <RemoveMember projectId={projectId} memberId={row.id} name={name} /> : null}
              </li>
            );
          })}
        </ul>
      )}
      {canManage ? <TeamForm projectId={projectId} people={available} /> : null}
    </article>
  );
}

async function FilesPanel({ projectId, canManage }: { projectId: string; canManage: boolean }) {
  const supabase = await createClient();
  const { data, error } = await supabase!
    .from("documents")
    .select("id, title, category, current_path")
    .eq("project_id", projectId)
    .eq("archived", false)
    .order("created_at", { ascending: false });

  return (
    <article className="rounded-[22px] border border-[#e6e1d8] bg-white p-5">
      <h2 className="text-lg font-semibold">Files</h2>
      <p className="mt-1 text-xs text-[#6f6b64]">Drawings, plans, and photos kept on this project. A file must be under 900 KB.</p>
      {error ? <p className="mt-3 text-sm text-[#8a4032]">{error.message}</p> : null}
      {(data ?? []).length === 0 ? (
        <p className="mt-4 text-sm text-[#8a857c]">No files are saved on this project.</p>
      ) : (
        <ul className="mt-3 divide-y divide-[#f0ece6]">
          {(data ?? []).map((file) => (
            <li key={file.id} className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm">
              <p>
                <span className="font-medium">{file.title}</span>
                <span className="text-[#6f6b64]"> · {file.category}</span>
              </p>
              <div className="flex items-center gap-2">
                {file.current_path ? (
                  <a href={file.current_path} download={file.title} className="h-8 rounded-full border border-[#e6e1d8] px-3 text-xs leading-8">
                    Open
                  </a>
                ) : null}
                {canManage ? <RemoveFile projectId={projectId} fileId={file.id} name={file.title} /> : null}
              </div>
            </li>
          ))}
        </ul>
      )}
      {canManage ? <FileForm projectId={projectId} /> : null}
    </article>
  );
}

async function FinancePanel({ projectId, allowed, canEdit }: { projectId: string; allowed: boolean; canEdit: boolean }) {
  if (!allowed) {
    return <p className="rounded-[22px] border border-[#e6e1d8] bg-white p-5 text-sm text-[#6f6b64]">Money for this project stays hidden for this account.</p>;
  }
  const supabase = await createClient();
  const [expenses, receipts, summary, project] = await Promise.all([
    supabase!.from("expenses").select("id, expense_date, category, amount_net, total, description, receipt_ref, approval_status, daily_report_id").eq("project_id", projectId).order("expense_date", { ascending: false }),
    supabase!.from("client_receipts").select("id, received_on, amount_net, method, reference").eq("project_id", projectId).order("received_on", { ascending: false }),
    supabase!.from("project_money_summary").select("labour_cost, material_cost, equipment_cost, other_cost, expense_vat, cash_in").eq("project_id", projectId).maybeSingle(),
    supabase!.from("projects").select("budget").eq("id", projectId).maybeSingle(),
  ]);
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
  const recordedSpent = site + direct;
  const spent = books?.spent ?? recordedSpent;
  const received = books?.received ?? recordedReceived;

  return (
    <article className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Fact label="Budget" value={budget === null ? "Not set" : money(budget)} />
        {canEdit ? (
          <BooksEditor projectId={projectId} spent={spent} received={received} />
        ) : (
          <>
            <Fact label="Spent" value={money(spent)} />
            <Fact label="Received" value={money(received)} />
            <Fact label="Balance" value={money(received - spent)} />
          </>
        )}
      </div>
      {summary.data ? (
        <p className="text-sm leading-6 text-[#6f6b64]">
          Approved site records: labour {money(labour)}, materials {money(materials)}, equipment {money(equipment)}.
          {budget !== null ? ` Remaining budget ${money(budget - spent)}.` : ""}
        </p>
      ) : null}
      <div className="flex flex-wrap gap-2">
        <Link href={`/finance/expense?project=${projectId}`} className="h-8 rounded-full border border-[#e6e1d8] bg-white px-3 text-xs leading-8">Add expense</Link>
        <Link href={`/finance/payment?project=${projectId}`} className="h-8 rounded-full border border-[#e6e1d8] bg-white px-3 text-xs leading-8">Record payment</Link>
      </div>
      {expenses.error ? <p className="text-sm text-[#8a4032]">{expenses.error.message}</p> : null}
      {receipts.error ? <p className="text-sm text-[#8a4032]">{receipts.error.message}</p> : null}
      {visibleExpenses.length === 0 && (receipts.data ?? []).length === 0 ? (
        <p className="rounded-[22px] border border-[#e6e1d8] bg-white p-5 text-sm text-[#8a857c]">No expenses or receipts are saved on this project.</p>
      ) : (
        <ul className="divide-y divide-[#f0ece6] rounded-[22px] border border-[#e6e1d8] bg-white px-5">
          {visibleExpenses.map((row) => (
            <li key={row.id} className="py-3 text-sm">
              <span className="font-medium">{row.category}</span>
              <span className="text-[#6f6b64]"> · {money(Number(row.amount_net))} · {displayDate(row.expense_date)}</span>
            </li>
          ))}
          {(receipts.data ?? []).map((row) => (
            <li key={row.id} className="py-3 text-sm">
              <span className="font-medium">Receipt</span>
              <span className="text-[#6f6b64]"> · {money(Number(row.amount_net))} · {displayDate(row.received_on)}</span>
            </li>
          ))}
        </ul>
      )}
    </article>
  );
}
