import { createClient } from "@/lib/supabase/server";
import { getSupabaseEnv } from "@/lib/supabase/env";
import { loadStudioSession, type StudioSession } from "@/lib/studio";
import { studioToday } from "@/lib/today";
import { loadDashboardTotals } from "@/lib/dashboard-totals";
import { loadMaterialStockSummary, loadStudioTaskSummary } from "@/lib/screen-summaries";

export type Pace = "On track" | "At risk" | "Delayed" | "Completed";

export type ProjectCard = {
  id: string;
  name: string;
  client: string;
  stage: string;
  progress: number | null;
  nextMilestone: string | null;
  deadline: string | null;
  pace: Pace;
};

export type TaskCard = {
  id: string;
  title: string;
  deadline: string | null;
  status: string;
  projectId: string;
};

export type NoticeCard = {
  id: string;
  title: string;
  href: string;
};

export type QuickAction = {
  label: string;
  href: string;
};

export type CommandCentre = {
  session: StudioSession;
  error: string | null;
  hasRecords: boolean;
  progressPercent: number | null;
  completedMilestones: number;
  tasksCompleted: number;
  tasksOpen: number;
  monthCounts: { label: string; count: number }[];
  message: string | null;
  projectsActive: number;
  projectsPlanning: number;
  projectsOnHold: number;
  projectsCompleted: number;
  tasksPending: number;
  tasksInProgress: number;
  tasksDelayed: number;
  presentToday: number;
  absentToday: number;
  unmarkedToday: number;
  reportsToday: number;
  people: number;
  documents: number;
  received: number | null;
  expenses: number | null;
  outstanding: number | null;
  projects: ProjectCard[];
  dueToday: TaskCard[];
  overdue: TaskCard[];
  recentlyCompleted: TaskCard[];
  upcoming: TaskCard[];
  notices: NoticeCard[];
  actions: QuickAction[];
  canSeeFinance: boolean;
  canViewMaterials: boolean;
  materialsError: string | null;
  materialCategories: number;
  materialItems: number;
  lowStock: number;
  materialValue: number | null;
  recentMoves: NoticeCard[];
  projectUse: NoticeCard[];
};

// First day of the oldest month the momentum chart shows (this month and the two before).
function momentumSince() {
  const date = new Date();
  date.setDate(1);
  date.setMonth(date.getMonth() - 2);
  return `${monthKey(date)}-01`;
}

function monthKey(date: Date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
}

function monthLabel(key: string) {
  const [year, month] = key.split("-");
  return new Date(Number(year), Number(month) - 1, 1).toLocaleDateString("en-GB", { month: "short" });
}

function monthSeries(completedByMonth: Map<string, number>) {
  const months = [2, 1, 0].map((offset) => {
    const date = new Date();
    // Step back from the 1st: on the 29th-31st, "Dec 31 minus one month" rolled over to Dec 1.
    date.setDate(1);
    date.setMonth(date.getMonth() - offset);
    return monthKey(date);
  });
  return months.map((key) => ({
    label: monthLabel(key),
    count: completedByMonth.get(key) ?? 0,
  }));
}

function momentumMessage(completed: number, open: number, hasRecords: boolean) {
  if (!hasRecords) return null;
  if (completed === 0) return "Work is on record. No task has been marked complete yet.";
  if (open === 0) return `The studio has completed ${completed} task${completed === 1 ? "" : "s"}.`;
  return `${completed} task${completed === 1 ? "" : "s"} completed, ${open} still open.`;
}

function paceFor(status: string, deadline: string | null, today: string, openLate: boolean): Pace {
  if (status === "completed") return "Completed";
  if (deadline && deadline < today) return "Delayed";
  if (openLate || (deadline && deadline <= addDays(today, 7))) return "At risk";
  return "On track";
}

function addDays(iso: string, days: number) {
  const date = new Date(`${iso}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

function actionsFor(role: string | null, canEdit: boolean, canUpload: boolean, canSeeFinance: boolean): QuickAction[] {
  if (!role) return [];
  const actions: QuickAction[] = [];
  if (role === "admin") {
    actions.push(
      { label: "Create project", href: "/projects/new" },
      { label: "Create task", href: "/tasks/new" },
      { label: "Mark attendance", href: "/attendance" },
      { label: "Receive material", href: "/materials/receive" },
      { label: "Add expense", href: "/finance/expense" },
      { label: "Record payment", href: "/finance/payment" },
      { label: "Upload document", href: "/resources/upload" },
      { label: "Generate report", href: "/reports" },
    );
    return actions;
  }
  if (role === "supervisor") actions.push({ label: "Receive material", href: "/materials/receive" });
  if (canEdit) actions.push({ label: "Create task", href: "/tasks/new" }, { label: "Mark attendance", href: "/attendance" });
  if (canUpload) actions.push({ label: "Upload document", href: "/resources/upload" });
  if (canSeeFinance) {
    actions.push({ label: "Add expense", href: "/finance/expense" }, { label: "Record payment", href: "/finance/payment" });
  }
  if (role === "client_rep") actions.push({ label: "Open reports", href: "/reports" });
  return actions;
}

export async function loadCommandCentre(): Promise<CommandCentre> {
  const session = await loadStudioSession();
  const blank: CommandCentre = {
    session,
    error: null,
    hasRecords: false,
    progressPercent: null,
    completedMilestones: 0,
    tasksCompleted: 0,
    tasksOpen: 0,
    monthCounts: [],
    message: null,
    projectsActive: 0,
    projectsPlanning: 0,
    projectsOnHold: 0,
    projectsCompleted: 0,
    tasksPending: 0,
    tasksInProgress: 0,
    tasksDelayed: 0,
    presentToday: 0,
    absentToday: 0,
    unmarkedToday: 0,
    reportsToday: 0,
    people: 0,
    documents: 0,
    received: null,
    expenses: null,
    outstanding: null,
    projects: [],
    dueToday: [],
    overdue: [],
    recentlyCompleted: [],
    upcoming: [],
    notices: [],
    actions: [],
    canSeeFinance: false,
    canViewMaterials: false,
    materialsError: null,
    materialCategories: 0,
    materialItems: 0,
    lowStock: 0,
    materialValue: null,
    recentMoves: [],
    projectUse: [],
  };

  if (!getSupabaseEnv() || !session.signedIn) return blank;

  const supabase = await createClient();
  if (!supabase) return blank;

  const today = studioToday();
  const canViewMaterials = session.role === "admin" || session.role === "supervisor" || session.role === "employee";
  const [
    membershipsResult,
    projectsResult,
    taskSummary,
    peopleResult,
    attendanceResult,
    reportsResult,
    documentsResult,
    totals,
    stockSummary,
    ledgerResult,
  ] = await Promise.all([
    // Own row only: RLS also returns teammates' rows, and their cost access is not this person's.
    supabase.from("project_members").select("can_edit, can_upload, can_view_costs").eq("user_id", session.userId ?? ""),
    supabase.from("projects").select("id, name, status, expected_completion, budget, clients(name)"),
    loadStudioTaskSummary(supabase, today),
    supabase.from("profiles").select("id", { count: "exact", head: true }).eq("active", true),
    supabase.from("attendance").select("worker_id, project_id, status, headcount").eq("work_date", today),
    supabase.from("daily_reports").select("id, status").eq("report_date", today),
    supabase.from("documents").select("id", { count: "exact", head: true }).eq("archived", false).or("current_path.is.null,current_path.not.like.site-photos/*"),
    loadDashboardTotals(supabase, momentumSince()),
    canViewMaterials ? loadMaterialStockSummary(supabase) : Promise.resolve(null),
    canViewMaterials
      ? supabase.from("material_ledger").select("id, material_item_id, material_name, kind, project_id, project_name, txn_date").order("txn_date", { ascending: false }).limit(8)
      : Promise.resolve({ data: null, error: null }),
  ]);

  if (membershipsResult.error) return { ...blank, error: membershipsResult.error.message };
  const memberships = membershipsResult.data ?? [];
  const canEdit = session.role === "admin" || memberships.some((row) => row.can_edit);
  const canUpload = session.role === "admin" || memberships.some((row) => row.can_upload);
  const canSeeFinance = session.role === "admin" || memberships.some((row) => row.can_view_costs);

  let attendanceError = attendanceResult.error;
  let attendance = attendanceResult.data ?? [];
  if (attendanceError && /headcount/i.test(attendanceError.message)) {
    const plain = await supabase.from("attendance").select("worker_id, project_id, status").eq("work_date", today);
    attendanceError = plain.error;
    attendance = (plain.data ?? []).map((row) => ({ ...row, headcount: 1 }));
  }
  const firstError = [projectsResult.error, taskSummary.error ? { message: taskSummary.error } : null, attendanceError].find(Boolean);
  if (firstError) return { ...blank, error: firstError.message, canSeeFinance, actions: actionsFor(session.role, canEdit, canUpload, canSeeFinance) };

  const projects = projectsResult.data ?? [];
  const tasksByProject = new Map(taskSummary.projects.map((row) => [row.projectId, row]));

  const stageName: Record<string, string> = {
    planning: "Planning",
    active: "Active",
    on_hold: "On hold",
    completed: "Completed",
    archived: "Archived",
  };
  const stageRank: Record<string, number> = { active: 0, on_hold: 1, planning: 2, completed: 3 };
  const cards: ProjectCard[] = projects
    .filter((project) => project.status !== "archived")
    .slice()
    .sort((a, b) => (stageRank[a.status] ?? 9) - (stageRank[b.status] ?? 9))
    .slice(0, 6)
    .map((project) => {
      const related = tasksByProject.get(project.id);
      const clientName = readName(project.clients);
      return {
        id: project.id,
        name: project.name,
        client: clientName || "Client not set",
        stage: stageName[project.status] ?? project.status,
        progress: related && related.total > 0 ? related.avgPercent : null,
        nextMilestone: related?.nextTitle ?? null,
        deadline: project.expected_completion,
        pace: paceFor(project.status, project.expected_completion, today, related?.openLate ?? false),
      };
    });

  const completed = taskSummary.completed;
  const openTasks = taskSummary.total - completed;
  const progressPercent = taskSummary.total === 0 ? null : Math.round((completed / taskSummary.total) * 100);

  const monthCounts = monthSeries(totals.completedByMonth);

  const crewLines = attendance.length;

  let received: number | null = null;
  let expenses: number | null = null;
  let outstanding: number | null = null;
  if (canSeeFinance && !totals.error) {
    const receivedByProject = totals.receiptsByProject;
    received = [...receivedByProject.values()].reduce((sum, value) => sum + value, 0);
    expenses = totals.expensesTotal;
    outstanding = projects.reduce((sum, project) => {
      if (project.budget == null) return sum;
      return sum + Math.max(0, Number(project.budget) - (receivedByProject.get(project.id) ?? 0));
    }, 0);
  }

  const notices: NoticeCard[] = taskSummary.notice
    ? [{
        id: taskSummary.notice.kind === "upcoming" ? `up-${taskSummary.notice.id}` : taskSummary.notice.id,
        title: `${taskSummary.notice.kind === "overdue" ? "Overdue" : "Deadline"}: ${taskSummary.notice.title}`,
        href: `/tasks/${taskSummary.notice.id}`,
      }]
    : [];
  if (canEdit && projects.length > 0 && crewLines === 0) {
    notices.push({ id: "attendance", title: "No crew saved for today", href: `/attendance?date=${today}` });
  }
  if (canSeeFinance && outstanding && outstanding > 0) {
    notices.push({ id: "payments", title: "Some project budgets are not fully received", href: "/finance?tab=Money+received" });
  }

  const hasRecords = projects.length + taskSummary.total + attendance.length + (documentsResult.count ?? 0) > 0;
  const message = momentumMessage(completed, openTasks, hasRecords);

  return {
    session,
    error: null,
    hasRecords,
    progressPercent,
    completedMilestones: completed,
    tasksCompleted: completed,
    tasksOpen: openTasks,
    monthCounts,
    message,
    projectsActive: projects.filter((project) => project.status === "active").length,
    projectsPlanning: projects.filter((project) => project.status === "planning").length,
    projectsOnHold: projects.filter((project) => project.status === "on_hold").length,
    projectsCompleted: projects.filter((project) => project.status === "completed").length,
    tasksPending: taskSummary.pending,
    tasksInProgress: taskSummary.inProgress,
    tasksDelayed: taskSummary.delayed,
    presentToday: attendance.reduce((sum, row) => {
      if (row.status !== "present" && row.status !== "half_day") return sum;
      const count = Number(row.headcount);
      return sum + (Number.isFinite(count) && count >= 1 ? count : 1);
    }, 0),
    absentToday: attendance.filter((row) => row.status === "absent" || row.status === "leave" || row.status === "sick_leave").length,
    unmarkedToday: crewLines,
    reportsToday: (reportsResult.data ?? []).length,
    people: peopleResult.count ?? 0,
    documents: documentsResult.count ?? 0,
    received,
    expenses,
    outstanding,
    projects: cards,
    dueToday: [],
    overdue: [],
    recentlyCompleted: [],
    upcoming: [],
    notices,
    actions: actionsFor(session.role, canEdit, canUpload, canSeeFinance),
    canSeeFinance,
    ...summarizeMaterials(stockSummary, ledgerResult, session.role, canSeeFinance),
  };
}

// Progress only shows the task percentage, the open/completed line, and the three month counts.
// It does not read stock, today's crew, documents, or project cards.
export async function loadStudioMomentum() {
  const session = await loadStudioSession();
  const blank = {
    session,
    error: null as string | null,
    hasRecords: false,
    progressPercent: null as number | null,
    tasksCompleted: 0,
    tasksOpen: 0,
    monthCounts: [] as { label: string; count: number }[],
    message: null as string | null,
  };
  if (!getSupabaseEnv() || !session.signedIn) return blank;

  const supabase = await createClient();
  if (!supabase) return blank;

  const [taskSummary, projectsResult, attendanceResult, documentsResult, totals] = await Promise.all([
    loadStudioTaskSummary(supabase, studioToday()),
    supabase.from("projects").select("id", { count: "exact", head: true }),
    supabase.from("attendance").select("id", { count: "exact", head: true }).eq("work_date", studioToday()),
    supabase.from("documents").select("id", { count: "exact", head: true }).eq("archived", false).or("current_path.is.null,current_path.not.like.site-photos/*"),
    loadDashboardTotals(supabase, momentumSince()),
  ]);
  const firstError = [projectsResult.error, taskSummary.error ? { message: taskSummary.error } : null, attendanceResult.error].find(Boolean);
  if (firstError) return { ...blank, error: firstError.message };

  const completed = taskSummary.completed;
  const open = taskSummary.total - completed;
  const hasRecords = (projectsResult.count ?? 0) + taskSummary.total + (attendanceResult.count ?? 0) + (documentsResult.count ?? 0) > 0;
  return {
    session,
    error: null,
    hasRecords,
    progressPercent: taskSummary.total === 0 ? null : Math.round((completed / taskSummary.total) * 100),
    tasksCompleted: completed,
    tasksOpen: open,
    monthCounts: monthSeries(totals.completedByMonth),
    message: momentumMessage(completed, open, hasRecords),
  };
}

function summarizeMaterials(
  stock: { error: string | null; items: number; categories: number; lowStock: number; value: number } | null,
  ledger: { data: { id: string; material_item_id: string; material_name: string; kind: string; project_id: string | null; project_name: string | null; txn_date: string }[] | null; error: { message: string } | null },
  role: string | null,
  canSeeFinance: boolean,
) {
  const canViewMaterials = role === "admin" || role === "supervisor" || role === "employee";
  const empty = {
    canViewMaterials,
    materialsError: null as string | null,
    materialCategories: 0,
    materialItems: 0,
    lowStock: 0,
    materialValue: null as number | null,
    recentMoves: [] as NoticeCard[],
    projectUse: [] as NoticeCard[],
  };
  if (!canViewMaterials) return empty;

  if (!stock || stock.error || ledger.error) {
    return { ...empty, materialsError: stock?.error ?? ledger.error?.message ?? "Materials could not be read." };
  }
  const rows = ledger.data ?? [];
  return {
    canViewMaterials,
    materialsError: null,
    materialCategories: stock.categories,
    materialItems: stock.items,
    lowStock: stock.lowStock,
    materialValue: canSeeFinance ? stock.value : null,
    recentMoves: rows.slice(0, 4).map((row) => ({
      id: row.id,
      title: `${row.material_name} · ${row.kind} · ${row.txn_date}`,
      href: `/materials/${row.material_item_id}`,
    })),
    projectUse: rows
      .filter((row) => row.kind === "issue" && row.project_id)
      .slice(0, 4)
      .map((row) => ({
        id: `use-${row.id}`,
        title: `${row.project_name ?? "Project"} · ${row.material_name}`,
        href: `/materials/consumption?project=${row.project_id}`,
      })),
  };
}

function readName(value: unknown) {
  if (Array.isArray(value)) return (value[0] as { name?: string } | undefined)?.name;
  if (value && typeof value === "object" && "name" in value) return String((value as { name?: string }).name ?? "");
  return undefined;
}
