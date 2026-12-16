import { ownerBooksDescription } from "@/lib/finance-books";
import { createClient } from "@/lib/supabase/server";
import { loadStudioSession } from "@/lib/studio";
import { monthBounds, todayIso } from "@/lib/format";
import { datedName } from "@/lib/file-name";
import { fetchAll } from "@/lib/fetch-all";
import { loadSnagStatusCounts, loadTaskStatusCounts, type StatusCount } from "@/lib/screen-summaries";
import { isUuid } from "@/lib/settings-query";

export type ReportBundle = {
  sessionRole: string | null;
  signedIn: boolean;
  configured: boolean;
  error: string | null;
  from: string;
  to: string;
  projectId: string;
  projects: { id: string; name: string }[];
  currency: string;
  wagesHidden: boolean;
  costsHidden: boolean;
  daily: { id: string; date: string; projectId: string; project: string; status: string }[];
  attendance: { date: string; present: number; absent: number; halfDay: number; sickLeave: number; leave: number }[];
  labour: { date: string; wage: number }[];
  hours: { date: string; hours: number }[];
  briefing: string[];
  labourTotal: number | null;
  expenses: { category: string; total: number }[];
  expenseTotal: number | null;
  materials: { project: string; quantity: number }[];
  payments: { status: string; count: number }[];
  paymentTotal: number | null;
  projectsCost: { projectId: string; project: string; budget: number | null; labour: number; materials: number; other: number; received: number }[];
  equipment: { label: string; hours: number; cost: number }[];
  progress: { projectId: string; project: string; done: number; open: number }[];
  taskMix: { completed: number; inProgress: number; pending: number };
  snags: { status: string; count: number }[];
  snagNote: string | null;
  monthly: { month: string; cost: number; received: number }[];
};

function defaultFrom() {
  const today = todayIso();
  const [year, month] = today.split("-").map(Number);
  const start = new Date(Date.UTC(year, month - 1 - 14, 1));
  return start.toISOString().slice(0, 10);
}

const reportCache = ((globalThis as { reportCache?: Map<string, { at: number; bundle: ReportBundle }> }).reportCache ??= new Map());

// A save of money, attendance, stock, tasks, or snags must not leave the last report on screen.
export function forgetReports() {
  reportCache.clear();
}

const reportViews = ["summary", "people", "materials", "money", "site", "files"] as const;
type ReportView = (typeof reportViews)[number] | "all";

export async function loadReports(filters: { from?: string; to?: string; project?: string; view?: string }): Promise<ReportBundle> {
  const session = await loadStudioSession();
  const from = filters.from && /^\d{4}-\d{2}-\d{2}$/.test(filters.from) ? filters.from : defaultFrom();
  const to = filters.to && /^\d{4}-\d{2}-\d{2}$/.test(filters.to) ? filters.to : todayIso();
  const view: ReportView = !filters.view ? "all" : reportViews.includes(filters.view as (typeof reportViews)[number]) ? filters.view as ReportView : "summary";
  const cacheKey = `${session.userId ?? "signed-out"}|${from}|${to}|${filters.project ?? ""}|${view}`;
  const cached = reportCache.get(cacheKey);
  if (cached && Date.now() - cached.at < 20_000) return cached.bundle;
  const empty: ReportBundle = {
    sessionRole: session.role,
    signedIn: session.signedIn,
    configured: session.configured,
    error: null,
    from,
    to,
    projectId: filters.project ?? "",
    projects: [],
    currency: "AED",
    wagesHidden: true,
    costsHidden: true,
    daily: [],
    attendance: [],
    labour: [],
    hours: [],
    briefing: [],
    labourTotal: null,
    expenses: [],
    expenseTotal: null,
    materials: [],
    payments: [],
    paymentTotal: null,
    projectsCost: [],
    equipment: [],
    progress: [],
    taskMix: { completed: 0, inProgress: 0, pending: 0 },
    snags: [],
    snagNote: null,
    monthly: [],
  };
  if (!session.configured) return { ...empty, error: "Supabase is not connected." };
  if (!session.signedIn) return { ...empty, error: "Sign in to open reports." };

  const supabase = await createClient();
  if (!supabase) return { ...empty, error: "Supabase is not connected." };

  const need = {
    attendance: view === "all" || view === "summary" || view === "people",
    reports: view === "all" || view === "files",
    ledger: view === "all" || view === "summary" || view === "materials",
    expenses: view === "all" || view === "summary" || view === "money",
    receipts: view === "all",
    payments: view === "all" || view === "summary",
    summary: view === "all" || view === "money",
    equipment: view === "all" || view === "materials",
    tasks: view === "all" || view === "summary",
    snags: view === "all" || view === "site",
  };
  const none = Promise.resolve({ data: [] as never[], error: null, count: 0 });
  const [projects, settings] = await Promise.all([
    supabase.from("projects").select("id, name, budget").order("name"),
    supabase.from("company_settings").select("currency").eq("id", 1).maybeSingle(),
  ]);
  const projectRowsEarly = projects.data ?? [];
  const projectId = projectRowsEarly.some((project) => project.id === filters.project) && isUuid(filters.project ?? "") ? filters.project! : "";
  const [attendance, reports, ledger, expenses, receipts, payments, summary, equipment, tasks, snags] = await Promise.all([
    need.attendance ? fetchAll(() => {
      const query = supabase.from("attendance_for_user").select("work_date, status, final_wage, project_id, regular_hours, overtime_hours, remarks, headcount", { count: "exact" }).gte("work_date", from).lte("work_date", to).order("id");
      return projectId ? query.eq("project_id", projectId) : query;
    }) : none,
    need.reports ? fetchAll(() => {
      const query = supabase.from("daily_reports").select("id, report_date, status, project_id", { count: "exact" }).gte("report_date", from).lte("report_date", to).order("report_date", { ascending: false }).order("id");
      return projectId ? query.eq("project_id", projectId) : query;
    }) : none,
    need.ledger ? fetchAll(() => {
      const query = supabase.from("material_ledger").select("kind, quantity, project_id, project_name, txn_date", { count: "exact" }).gte("txn_date", from).lte("txn_date", to).order("id");
      return projectId ? query.eq("project_id", projectId) : query;
    }) : none,
    need.expenses ? fetchAll(() => {
      const query = supabase.from("expenses").select("expense_date, category, total, project_id, description, approval_status, daily_report_id", { count: "exact" }).gte("expense_date", from).lte("expense_date", to).order("id");
      return projectId ? query.eq("project_id", projectId) : query;
    }) : none,
    need.receipts ? fetchAll(() => {
      const query = supabase.from("client_receipts").select("received_on, total, project_id", { count: "exact" }).gte("received_on", from).lte("received_on", to).order("id");
      return projectId ? query.eq("project_id", projectId) : query;
    }) : none,
    need.payments ? fetchAll(() => {
      const query = supabase.from("payment_requests").select("status, amount, paid_amount, project_id, created_at", { count: "exact" }).gte("created_at", `${from}T00:00:00`).lte("created_at", `${to}T23:59:59`).order("id");
      return projectId ? query.eq("project_id", projectId) : query;
    }) : none,
    need.summary ? supabase.from("project_money_summary").select("project_id, labour_cost, material_cost, equipment_cost, other_cost, cash_in") : Promise.resolve({ data: [] as { project_id: string; labour_cost: number | null; material_cost: number | null; equipment_cost: number | null; other_cost: number | null; cash_in: number | null }[], error: null }),
    need.equipment ? (() => {
      let query = supabase.from("equipment_usage").select("duration, rental_cost, project_id, created_at, equipment_items(name)").gte("created_at", `${from}T00:00:00`).lte("created_at", `${to}T23:59:59`).limit(500);
      if (projectId) query = query.eq("project_id", projectId);
      return query;
    })() : none,
    need.tasks ? loadTaskStatusCounts(supabase, projectId) : Promise.resolve({ rows: [] as StatusCount[], error: null }),
    need.snags ? loadSnagStatusCounts(supabase, projectId) : Promise.resolve({ rows: [] as StatusCount[], error: null }),
  ]);

  const projectRows = projectRowsEarly;
  const names = new Map(projectRows.map((project) => [project.id, project.name]));
  const keep = (id: string | null) => !projectId || id === projectId;

  let attendanceError = attendance.error;
  let attendanceRows = attendance.data ?? [];
  if (attendanceError && /headcount|wage_scope/i.test(attendanceError.message)) {
    let plainQuery = supabase
      .from("attendance_for_user")
      .select("work_date, status, final_wage, project_id, regular_hours, overtime_hours, remarks")
      .gte("work_date", from)
      .lte("work_date", to);
    if (projectId) plainQuery = plainQuery.eq("project_id", projectId);
    const plain = await plainQuery;
    attendanceError = plain.error;
    attendanceRows = (plain.data ?? []).map((row) => ({ ...row, headcount: 1 }));
  }
  attendanceRows = attendanceRows.filter((row) => keep(row.project_id));
  const wageSeen = attendanceRows.some((row) => row.final_wage !== null && row.final_wage !== undefined);
  const byDay = new Map<string, { present: number; absent: number; halfDay: number; sickLeave: number; leave: number; wage: number; wageCount: number; hours: number }>();
  for (const row of attendanceRows) {
    const bucket = byDay.get(row.work_date) ?? { present: 0, absent: 0, halfDay: 0, sickLeave: 0, leave: 0, wage: 0, wageCount: 0, hours: 0 };
    const status = row.status === "leave" && row.remarks === "Sick leave" ? "sick_leave" : row.status;
    const people = Number(row.headcount) >= 1 ? Number(row.headcount) : 1;
    if (status === "present") bucket.present += people;
    if (status === "absent") bucket.absent += people;
    if (status === "half_day") bucket.halfDay += people;
    if (status === "sick_leave") bucket.sickLeave += people;
    if (status === "leave") bucket.leave += people;
    bucket.hours += (Number(row.regular_hours ?? 0) + Number(row.overtime_hours ?? 0)) * people;
    if (row.final_wage !== null && row.final_wage !== undefined) {
      bucket.wage += Number(row.final_wage);
      bucket.wageCount += 1;
    }
    byDay.set(row.work_date, bucket);
  }
  const attendanceSeries = [...byDay.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, bucket]) => ({ date, present: bucket.present, absent: bucket.absent, halfDay: bucket.halfDay, sickLeave: bucket.sickLeave, leave: bucket.leave }));
  const hours = [...byDay.entries()]
    .filter(([, bucket]) => bucket.hours > 0)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, bucket]) => ({ date, hours: Math.round(bucket.hours * 100) / 100 }));
  const labour = wageSeen
    ? [...byDay.entries()]
        .filter(([, bucket]) => bucket.wageCount > 0)
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([date, bucket]) => ({ date, wage: bucket.wage }))
    : [];

  const expenseRows = expenses.error ? [] : (expenses.data ?? []).filter((row) => keep(row.project_id) && row.description !== ownerBooksDescription);
  const expenseMap = new Map<string, number>();
  for (const row of expenseRows) {
    expenseMap.set(row.category, (expenseMap.get(row.category) ?? 0) + Number(row.total ?? 0));
  }

  const materialRows = ledger.error ? [] : (ledger.data ?? []).filter((row) => keep(row.project_id) && (row.kind === "issue" || row.kind === "return"));
  const materialMap = new Map<string, number>();
  for (const row of materialRows) {
    const name = row.project_name || "No project";
    const signed = row.kind === "return" ? -Number(row.quantity) : Number(row.quantity);
    materialMap.set(name, (materialMap.get(name) ?? 0) + signed);
  }

  const paymentRows = payments.error || session.role === "client_rep" ? [] : (payments.data ?? []).filter((row) => keep(row.project_id));
  const paymentMap = new Map<string, number>();
  for (const row of paymentRows) paymentMap.set(row.status, (paymentMap.get(row.status) ?? 0) + 1);
  const paidRows = paymentRows.filter((row) => row.status === "paid");

  const summaryRows = summary.error ? [] : (summary.data ?? []).filter((row) => keep(row.project_id));
  const budgets = new Map(projectRows.map((project) => [project.id, project.budget === null || project.budget === undefined ? null : Number(project.budget)]));
  const directSpend = new Map<string, number>();
  for (const row of expenseRows) {
    if (row.daily_report_id || row.approval_status !== "approved") continue;
    directSpend.set(row.project_id, (directSpend.get(row.project_id) ?? 0) + Number(row.total ?? 0));
  }
  const projectsCost = summaryRows.map((row) => ({
    projectId: row.project_id,
    project: names.get(row.project_id) ?? "Project",
    budget: budgets.get(row.project_id) ?? null,
    labour: Number(row.labour_cost ?? 0),
    materials: Number(row.material_cost ?? 0),
    other: Number(row.other_cost ?? 0) + Number(row.equipment_cost ?? 0) + (directSpend.get(row.project_id) ?? 0),
    received: Number(row.cash_in ?? 0),
  }));

  const receiptRows = receipts.error ? [] : (receipts.data ?? []).filter((row) => keep(row.project_id));
  const monthMap = new Map<string, { cost: number; received: number }>();
  for (const row of expenseRows) {
    const key = String(row.expense_date).slice(0, 7);
    const bucket = monthMap.get(key) ?? { cost: 0, received: 0 };
    bucket.cost += Number(row.total ?? 0);
    monthMap.set(key, bucket);
  }
  for (const row of receiptRows) {
    const key = String(row.received_on).slice(0, 7);
    const bucket = monthMap.get(key) ?? { cost: 0, received: 0 };
    bucket.received += Number(row.total ?? 0);
    monthMap.set(key, bucket);
  }

  const daily = (reports.data ?? [])
    .filter((row) => keep(row.project_id))
    .map((row) => ({
      id: row.id,
      date: row.report_date,
      projectId: row.project_id,
      project: names.get(row.project_id) ?? "Project",
      status: row.status,
    }));

  const equipmentMap = new Map<string, { hours: number; cost: number }>();
  if (!equipment.error) {
    for (const row of equipment.data ?? []) {
      if (!keep(row.project_id)) continue;
      const joined = row.equipment_items as { name?: string } | { name?: string }[] | null;
      const label = Array.isArray(joined) ? joined[0]?.name : joined?.name;
      const key = label || "Equipment";
      const bucket = equipmentMap.get(key) ?? { hours: 0, cost: 0 };
      bucket.hours += Number(row.duration ?? 0);
      bucket.cost += Number(row.rental_cost ?? 0);
      equipmentMap.set(key, bucket);
    }
  }
  const progressMap = new Map<string, { project: string; done: number; open: number }>();
  const taskMix = { completed: 0, inProgress: 0, pending: 0 };
  if (!tasks.error) {
    for (const row of tasks.rows) {
      if (!keep(row.project_id)) continue;
      const count = Number(row.n ?? 0);
      const bucket = progressMap.get(row.project_id) ?? { project: names.get(row.project_id) ?? "Project", done: 0, open: 0 };
      if (row.status === "completed") {
        bucket.done += count;
        taskMix.completed += count;
      } else {
        bucket.open += count;
        if (row.status === "in_progress") taskMix.inProgress += count;
        else taskMix.pending += count;
      }
      progressMap.set(row.project_id, bucket);
    }
  }
  const snagMap = new Map<string, number>();
  const snagNote = snags.error && /schema cache|does not exist|could not find/i.test(snags.error) ? "Snag records are not on the database yet." : null;
  if (!snags.error) {
    for (const row of snags.rows) {
      if (!keep(row.project_id)) continue;
      snagMap.set(row.status, (snagMap.get(row.status) ?? 0) + Number(row.n ?? 0));
    }
  }

  const errors = [projects.error, attendanceError, reports.error].filter(Boolean).map((item) => item!.message);
  const bundle: ReportBundle = {
    ...empty,
    error: errors[0] ?? null,
    projectId,
    projects: projectRows,
    currency: settings.data?.currency ?? "AED",
    wagesHidden: !wageSeen,
    costsHidden: Boolean(summary.error) || (session.role !== "admin" && summaryRows.length === 0 && expenseRows.length === 0 && receiptRows.length === 0),
    daily,
    attendance: attendanceSeries,
    labour,
    hours,
    briefing: dailyBriefing({
      attendance: attendanceSeries,
      hours,
      labour,
      currency: settings.data?.currency ?? "AED",
      wagesHidden: !wageSeen,
      projectsCost,
      progress: [...progressMap.entries()].map(([id, bucket]) => ({ project: bucket.project, done: bucket.done, open: bucket.open, projectId: id })),
      snags: [...snagMap.entries()].map(([status, count]) => ({ status, count })),
    }),
    labourTotal: wageSeen ? labour.reduce((sum, row) => sum + row.wage, 0) : null,
    expenses: [...expenseMap.entries()].map(([category, total]) => ({ category, total })),
    expenseTotal: expenses.error ? null : expenseRows.length > 0 ? expenseRows.reduce((sum, row) => sum + Number(row.total ?? 0), 0) : null,
    materials: [...materialMap.entries()].map(([project, quantity]) => ({ project, quantity })),
    payments: payments.error || session.role === "client_rep" ? [] : [...paymentMap.entries()].map(([status, count]) => ({ status, count })),
    paymentTotal: paidRows.length > 0 ? paidRows.reduce((sum, row) => sum + Number(row.paid_amount ?? row.amount ?? 0), 0) : null,
    projectsCost: summary.error ? [] : projectsCost,
    equipment: [...equipmentMap.entries()].map(([label, bucket]) => ({ label, hours: bucket.hours, cost: bucket.cost })),
    progress: [...progressMap.entries()].map(([projectId, bucket]) => ({ projectId, project: bucket.project, done: bucket.done, open: bucket.open })),
    taskMix,
    snags: [...snagMap.entries()].map(([status, count]) => ({ status, count })),
    snagNote,
    monthly: [...monthMap.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([month, bucket]) => ({
      month: monthBounds(`${month}-01`).label,
      cost: bucket.cost,
      received: bucket.received,
    })),
  };
  reportCache.set(cacheKey, { at: Date.now(), bundle });
  return bundle;
}

function dailyBriefing(input: {
  attendance: { date: string; present: number; absent: number; halfDay: number; sickLeave: number; leave: number }[];
  hours: { date: string; hours: number }[];
  labour: { date: string; wage: number }[];
  currency: string;
  wagesHidden: boolean;
  projectsCost: { project: string; labour: number; materials: number; other: number; received: number }[];
  progress: { project: string; done: number; open: number }[];
  snags: { status: string; count: number }[];
}) {
  if (input.attendance.length === 0 && input.progress.length === 0 && input.projectsCost.length === 0) return [];
  const lines: string[] = [];
  const latest = input.attendance[input.attendance.length - 1];
  if (latest) {
    const marks = latest.present + latest.absent + latest.halfDay + latest.sickLeave + latest.leave;
    lines.push(
      `Latest marked day, ${latest.date}: ${marks} people. ${latest.present} present, ${latest.absent} absent, ${latest.halfDay} half day, ${latest.sickLeave} sick leave, ${latest.leave} on leave.`,
    );
    const presentDays = input.attendance.reduce((sum, row) => sum + row.present, 0);
    const days = input.attendance.length;
    if (days > 1) {
      const average = Math.round((presentDays / days) * 10) / 10;
      const direction = latest.present > average ? "above" : latest.present < average ? "below" : "in line with";
      lines.push(`Presence that day is ${direction} the period average of ${average} present per marked day.`);
    }
  }
  const hourTotal = input.hours.reduce((sum, row) => sum + row.hours, 0);
  if (hourTotal > 0) lines.push(`Recorded site hours in this range: ${Math.round(hourTotal * 10) / 10}.`);
  if (!input.wagesHidden && input.labour.length > 0) {
    const total = input.labour.reduce((sum, row) => sum + row.wage, 0);
    const last = input.labour[input.labour.length - 1];
    lines.push(`Labour wages in this range: ${input.currency} ${total.toFixed(2)}. The latest day with a wage is ${last.date} at ${input.currency} ${last.wage.toFixed(2)}.`);
  }
  const busiest = [...input.progress].sort((a, b) => b.open - a.open)[0];
  if (busiest && busiest.open > 0) lines.push(`${busiest.project} still has ${busiest.open} open tasks.`);
  const openSnags = input.snags.filter((row) => row.status !== "closed" && row.status !== "resolved").reduce((sum, row) => sum + row.count, 0);
  if (openSnags > 0) lines.push(`${openSnags} snags are still open on the projects in this view.`);
  const over = input.projectsCost
    .map((row) => ({ ...row, spent: row.labour + row.materials + row.other }))
    .filter((row) => row.received > 0 && row.spent > row.received)
    .sort((a, b) => b.spent - b.received - (a.spent - a.received))[0];
  if (over) lines.push(`${over.project} has recorded costs above money received in the project summary.`);
  return lines;
}

// "2026-12-16 Daily report P3.pdf" for one day, "2026-12-01 to 2026-12-16 Report.csv" for a range.
export function reportFileName(data: { from: string; to: string; projectId: string; projects: { id: string; name: string }[] }, ending: string) {
  const project = data.projects.find((item) => item.id === data.projectId)?.name ?? "";
  const oneDay = data.from === data.to;
  return datedName(oneDay ? data.from : `${data.from} to ${data.to}`, `${oneDay ? "Daily report" : "Report"} ${project}`, ending);
}
