import { createClient } from "@/lib/supabase/server";
import { loadStudioSession } from "@/lib/studio";
import { monthBounds, todayIso } from "@/lib/format";

const statuses = ["present", "absent", "half_day", "sick_leave", "leave"] as const;

export type AttendanceStatus = (typeof statuses)[number];

export type AttendanceWorker = {
  id: string;
  workerId: string | null;
  profileId: string | null;
  code: string;
  name: string;
  trade: string | null;
  quantity: number;
  wageScope: "each" | "all";
  status: string | null;
  timeIn: string | null;
  timeOut: string | null;
  regularHours: number | null;
  overtimeHours: number | null;
  wage: number | null;
  wageRate: number | null;
  wageType: string | null;
  remarks: string | null;
  supervisorNote: string | null;
  // Set by the face scanner; these times cannot be edited on the sheet.
  faceIn: boolean;
  faceOut: boolean;
  engagement: string | null;
  agreedDays: number | null;
  daysHere: number | null;
};

export type AttendanceEdit = {
  id: string;
  beforeStatus: string | null;
  afterStatus: string | null;
  beforeWage: string | null;
  afterWage: string | null;
  reason: string | null;
  changedBy: string | null;
  createdAt: string;
};

function hours(value: unknown) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function clock(value: unknown) {
  if (typeof value !== "string" || !value) return null;
  return value.slice(0, 5);
}

function shownStatus(status: string | null, remarks: string | null) {
  if (status === "leave" && remarks === "Sick leave") return "sick_leave";
  return status;
}

export type AttendanceProjectCard = {
  id: string;
  name: string;
  code: string;
  headcount: number;
  lines: number;
};

function peopleOf(value: unknown) {
  const count = Number(value);
  return Number.isFinite(count) && count >= 1 ? count : 1;
}

function onSite(status: string | null) {
  return status === "present" || status === "half_day";
}

export async function loadAttendanceProjects(dateInput?: string) {
  const session = await loadStudioSession();
  const date = dateInput && /^\d{4}-\d{2}-\d{2}$/.test(dateInput) ? dateInput : todayIso();
  const empty = {
    session,
    date,
    error: null as string | null,
    projects: [] as AttendanceProjectCard[],
  };
  if (!session.configured) return { ...empty, error: "Supabase is not connected." };
  if (!session.signedIn) return { ...empty, error: "Sign in to open attendance." };
  const supabase = await createClient();
  if (!supabase) return { ...empty, error: "Supabase is not connected." };

  const [projects, marked] = await Promise.all([
    supabase.from("projects").select("id, name, code").order("name"),
    supabase.from("attendance_for_user").select("project_id, status, remarks, headcount").eq("work_date", date),
  ]);
  const markedPlain = marked.error && /headcount|wage_scope/i.test(marked.error.message)
    ? await supabase.from("attendance_for_user").select("project_id, status, remarks").eq("work_date", date)
    : null;
  const markedRows = (markedPlain ? markedPlain.data ?? [] : marked.data ?? []).map((row) => ({
    ...row,
    headcount: "headcount" in row ? row.headcount : 1,
  }));
  const markedError = markedPlain ? markedPlain.error : marked.error;
  if (projects.error) return { ...empty, error: projects.error.message };
  const byProject = new Map<string, { status: string; remarks: string | null; headcount: number }[]>();
  for (const row of markedRows) {
    const list = byProject.get(row.project_id) ?? [];
    list.push({ status: row.status, remarks: row.remarks, headcount: peopleOf(row.headcount) });
    byProject.set(row.project_id, list);
  }
  return {
    ...empty,
    error: markedError?.message ?? null,
    projects: (projects.data ?? []).map((project) => {
      const lines = byProject.get(project.id) ?? [];
      return {
        id: project.id,
        name: project.name,
        code: project.code,
        lines: lines.length,
        headcount: lines.reduce((sum, row) => sum + (onSite(shownStatus(row.status, row.remarks)) ? row.headcount : 0), 0),
      };
    }),
  };
}

export async function loadAttendance(filters: {
  date?: string;
  project?: string;
  worker?: string;
  trade?: string;
  strict?: boolean;
}) {
  const session = await loadStudioSession();
  const date = filters.date && /^\d{4}-\d{2}-\d{2}$/.test(filters.date) ? filters.date : todayIso();
  const empty = {
    session,
    date,
    error: null as string | null,
    projects: [] as { id: string; name: string; code: string }[],
    projectId: filters.project ?? "",
    canMark: false,
    canSeeWages: false,
    standardHours: 8,
    otMultiplier: 1.25,
    currency: "AED",
    trades: [] as string[],
    workers: [] as AttendanceWorker[],
    report: null as { id: string; status: string; delayNote: string | null; reviewNote: string | null } | null,
    counts: { lines: 0, headcount: 0 },
    month: { label: "", rows: 0, headcount: 0, wage: null as number | null },
    edits: [] as AttendanceEdit[],
  };
  if (!session.configured) return { ...empty, error: "Supabase is not connected." };
  if (!session.signedIn) return { ...empty, error: "Sign in to open attendance." };

  const supabase = await createClient();
  if (!supabase) return { ...empty, error: "Supabase is not connected." };

  const [projects, memberships, settings] = await Promise.all([
    supabase.from("projects").select("id, name, code").order("name"),
    // Own rows only: RLS also returns teammates' rows, and their rights are not this person's.
    supabase.from("project_members").select("project_id, can_edit, can_view_wages").eq("user_id", session.userId ?? ""),
    supabase.from("company_settings").select("standard_hours, ot_multiplier, currency").eq("id", 1).maybeSingle(),
  ]);
  if (projects.error) return { ...empty, error: projects.error.message };

  const projectRows = projects.data ?? [];
  const requested = filters.project ?? "";
  const known = projectRows.some((project) => project.id === requested);
  const projectId = known ? requested : filters.strict ? "" : projectRows[0]?.id ?? "";
  if (filters.strict && requested && !known) {
    return { ...empty, projects: projectRows, error: "That project is not on your account." };
  }
  const membership = (memberships.data ?? []).find((row) => row.project_id === projectId);
  const canMark = session.role === "admin" || Boolean(membership?.can_edit);
  const canSeeWages = session.role === "admin" || Boolean(membership?.can_view_wages);
  const base = {
    ...empty,
    projects: projectRows,
    projectId,
    canMark,
    canSeeWages,
    standardHours: Number(settings.data?.standard_hours ?? 8),
    otMultiplier: Number(settings.data?.ot_multiplier ?? 1.25),
    currency: settings.data?.currency ?? "AED",
  };
  if (!projectId) return base;

  const bounds = monthBounds(date);
  const [marked, report, edits, monthQuery] = await Promise.all([
    supabase.from("attendance_for_user").select("*").eq("project_id", projectId).eq("work_date", date),
    supabase.from("daily_reports").select("id, status, delay_note, review_note").eq("project_id", projectId).eq("report_date", date).maybeSingle(),
    supabase.from("attendance_edits").select("id, before_status, after_status, before_wage, after_wage, reason, changed_by_name, created_at").eq("project_id", projectId).order("created_at", { ascending: false }).limit(20),
    supabase.from("attendance_for_user").select("status, final_wage, remarks, headcount").eq("project_id", projectId).gte("work_date", bounds.start).lte("work_date", bounds.end),
  ]);
  const monthPlain = monthQuery.error && /headcount|wage_scope/i.test(monthQuery.error.message)
    ? await supabase.from("attendance_for_user").select("status, final_wage, remarks").eq("project_id", projectId).gte("work_date", bounds.start).lte("work_date", bounds.end)
    : null;
  const monthRows = {
    error: monthPlain ? monthPlain.error : monthQuery.error,
    data: (monthPlain ? monthPlain.data ?? [] : monthQuery.data ?? []).map((row) => ({ ...row, headcount: "headcount" in row ? row.headcount : 1 })),
  };
  const markedRows = marked.data ?? [];
  const workerIds = [...new Set(markedRows.map((row) => row.worker_id as string))];
  type WorkerRow = { id: string; code: string; full_name: string; trade: string | null; user_id: string | null; engagement?: string | null; agreed_days?: number | null };
  const readWorkers = async (): Promise<{ data: WorkerRow[] | null; error: { message: string } | null }> => {
    if (workerIds.length === 0) return { data: [], error: null };
    const full = await supabase.from("workers").select("id, code, full_name, trade, user_id, engagement, agreed_days").in("id", workerIds);
    // Until migration 0022 is applied these two columns are not there; the sheet still opens.
    return full.error && /engagement|agreed_days/.test(full.error.message)
      ? supabase.from("workers").select("id, code, full_name, trade, user_id").in("id", workerIds)
      : full;
  };
  const [workers, worked] = await Promise.all([readWorkers(), supabase.rpc("worker_days", { target_project: projectId })]);
  const byId = new Map((workers.data ?? []).map((worker) => [worker.id, worker]));
  const daysOf = new Map(((worked.data ?? []) as { worker_id: string; days_here: number }[]).map((row) => [row.worker_id, row.days_here]));

  const error = workers.error?.message ?? marked.error?.message ?? report.error?.message ?? null;
  const rows: AttendanceWorker[] = markedRows.flatMap((attendance) => {
    const worker = byId.get(attendance.worker_id as string);
    if (!worker) return [];
    const remarks = attendance.remarks ?? null;
    return [{
      id: attendance.id as string,
      workerId: worker.id,
      profileId: worker.user_id,
      code: worker.code,
      name: worker.full_name,
      trade: worker.trade,
      quantity: peopleOf(attendance.headcount),
      wageScope: attendance.wage_scope === "all" ? "all" as const : "each" as const,
      status: shownStatus(attendance.status ?? null, remarks),
      timeIn: clock(attendance.time_in),
      timeOut: clock(attendance.time_out),
      regularHours: hours(attendance.regular_hours),
      overtimeHours: hours(attendance.overtime_hours),
      wage: attendance.final_wage === null || attendance.final_wage === undefined ? null : hours(attendance.final_wage),
      wageRate: attendance.wage_rate === null || attendance.wage_rate === undefined ? null : hours(attendance.wage_rate),
      wageType: attendance.wage_type ?? "daily",
      remarks,
      supervisorNote: attendance.supervisor_note ?? null,
      faceIn: Boolean(attendance.face_in_check),
      faceOut: Boolean(attendance.face_out_check),
      engagement: worker.engagement ?? null,
      agreedDays: worker.agreed_days ?? null,
      daysHere: daysOf.get(worker.id) ?? null,
    }];
  }).sort((a, b) => a.name.localeCompare(b.name));

  const trades = [...new Set(rows.map((row) => row.trade).filter((trade): trade is string => Boolean(trade)))].sort();
  const counts = {
    lines: rows.length,
    headcount: rows.reduce((sum, row) => sum + (onSite(row.status) ? row.quantity : 0), 0),
  };

  const monthData = monthRows.data ?? [];
  const wageValues = monthData.map((row) => row.final_wage).filter((value) => value !== null && value !== undefined);
  const month = {
    label: bounds.label,
    rows: monthData.length,
    headcount: monthData.reduce((sum, row) => sum + (onSite(shownStatus(row.status, row.remarks)) ? peopleOf(row.headcount) : 0), 0),
    wage: canSeeWages && wageValues.length > 0 ? wageValues.reduce((sum, value) => sum + Number(value), 0) : null,
  };

  return {
    ...base,
    error: error ?? (monthRows.error ? monthRows.error.message : null),
    trades,
    workers: rows,
    report: report.data
      ? {
          id: report.data.id,
          status: report.data.status,
          delayNote: report.data.delay_note,
          reviewNote: report.data.review_note,
        }
      : null,
    counts,
    month,
    edits: (edits.data ?? []).map((row) => ({
      id: row.id,
      beforeStatus: row.before_status,
      afterStatus: row.after_status,
      beforeWage: row.before_wage,
      afterWage: row.after_wage,
      reason: row.reason,
      changedBy: row.changed_by_name,
      createdAt: row.created_at,
    })),
  };
}
