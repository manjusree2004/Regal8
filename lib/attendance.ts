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
  present: number;
  absent: number;
  halfDay: number;
  sickLeave: number;
  leave: number;
  marked: number;
};

function tallyStatus(rows: { status: string; remarks?: string | null }[]) {
  const counts = { present: 0, absent: 0, halfDay: 0, sickLeave: 0, leave: 0 };
  for (const row of rows) {
    const status = shownStatus(row.status, row.remarks ?? null);
    if (status === "present") counts.present += 1;
    if (status === "absent") counts.absent += 1;
    if (status === "half_day") counts.halfDay += 1;
    if (status === "sick_leave") counts.sickLeave += 1;
    if (status === "leave") counts.leave += 1;
  }
  return counts;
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
    supabase.from("attendance_for_user").select("project_id, status, remarks").eq("work_date", date),
  ]);
  if (projects.error) return { ...empty, error: projects.error.message };
  const byProject = new Map<string, { status: string; remarks: string | null }[]>();
  for (const row of marked.data ?? []) {
    const list = byProject.get(row.project_id) ?? [];
    list.push({ status: row.status, remarks: row.remarks });
    byProject.set(row.project_id, list);
  }
  return {
    ...empty,
    error: marked.error?.message ?? null,
    projects: (projects.data ?? []).map((project) => {
      const counts = tallyStatus(byProject.get(project.id) ?? []);
      return {
        id: project.id,
        name: project.name,
        code: project.code,
        ...counts,
        marked: (byProject.get(project.id) ?? []).length,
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
    counts: { total: 0, present: 0, absent: 0, halfDay: 0, sickLeave: 0, leave: 0, unmarked: 0 },
    month: { label: "", rows: 0, present: 0, absent: 0, halfDay: 0, sickLeave: 0, leave: 0, wage: null as number | null },
    edits: [] as AttendanceEdit[],
  };
  if (!session.configured) return { ...empty, error: "Supabase is not connected." };
  if (!session.signedIn) return { ...empty, error: "Sign in to open attendance." };

  const supabase = await createClient();
  if (!supabase) return { ...empty, error: "Supabase is not connected." };

  const [projects, memberships, settings] = await Promise.all([
    supabase.from("projects").select("id, name, code").order("name"),
    supabase.from("project_members").select("project_id, can_edit, can_view_wages"),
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
  const [links, marked, report, monthRows, edits] = await Promise.all([
    supabase.from("worker_projects").select("worker_id").eq("project_id", projectId),
    supabase.from("attendance_for_user").select("*").eq("project_id", projectId).eq("work_date", date),
    supabase.from("daily_reports").select("id, status, delay_note, review_note").eq("project_id", projectId).eq("report_date", date).maybeSingle(),
    supabase.from("attendance_for_user").select("status, final_wage, remarks").eq("project_id", projectId).gte("work_date", bounds.start).lte("work_date", bounds.end),
    supabase.from("attendance_edits").select("id, before_status, after_status, before_wage, after_wage, reason, changed_by_name, created_at").eq("project_id", projectId).order("created_at", { ascending: false }).limit(20),
  ]);
  const linkedIds = [...new Set((links.data ?? []).map((row) => row.worker_id as string))];
  const workers = linkedIds.length > 0
    ? await supabase.from("workers").select("id, code, full_name, trade, status, user_id").in("id", linkedIds).eq("status", "active")
    : { data: [] as { id: string; code: string; full_name: string; trade: string | null; status: string; user_id: string | null }[], error: null };

  const error = links.error?.message ?? workers.error?.message ?? marked.error?.message ?? report.error?.message ?? null;
  const roster = (workers.data ?? [])
    .map((worker) => ({
      id: worker.id,
      workerId: worker.id,
      profileId: worker.user_id,
      code: worker.code,
      name: worker.full_name,
      trade: worker.trade,
    }))
    .sort((a, b) => a.name.localeCompare(b.name));

  const byWorker = new Map((marked.data ?? []).map((row) => [row.worker_id as string, row]));
  const rows: AttendanceWorker[] = roster.map((worker) => {
    const attendance = byWorker.get(worker.workerId);
    const remarks = attendance?.remarks ?? null;
    return {
      id: worker.id,
      workerId: worker.workerId,
      profileId: worker.profileId,
      code: worker.code,
      name: worker.name,
      trade: worker.trade,
      status: shownStatus(attendance?.status ?? null, remarks),
      timeIn: clock(attendance?.time_in),
      timeOut: clock(attendance?.time_out),
      regularHours: attendance ? hours(attendance.regular_hours) : null,
      overtimeHours: attendance ? hours(attendance.overtime_hours) : null,
      wage: attendance?.final_wage === null || attendance?.final_wage === undefined ? null : hours(attendance.final_wage),
      wageRate: attendance?.wage_rate === null || attendance?.wage_rate === undefined ? null : hours(attendance.wage_rate),
      wageType: attendance?.wage_type ?? "daily",
      remarks,
      supervisorNote: attendance?.supervisor_note ?? null,
    };
  });

  const trades = [...new Set(rows.map((row) => row.trade).filter((trade): trade is string => Boolean(trade)))].sort();
  const dayCounts = tallyStatus(rows.map((row) => ({ status: row.status ?? "", remarks: row.remarks })));
  const counts = {
    total: rows.length,
    ...dayCounts,
    unmarked: rows.filter((row) => !row.status).length,
  };

  const monthData = monthRows.data ?? [];
  const monthCounts = tallyStatus(monthData.map((row) => ({ status: row.status, remarks: row.remarks })));
  const wageValues = monthData.map((row) => row.final_wage).filter((value) => value !== null && value !== undefined);
  const month = {
    label: bounds.label,
    rows: monthData.length,
    ...monthCounts,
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
