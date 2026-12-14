"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { clockMinutes } from "@/lib/crew-pay";
import { createClient } from "@/lib/supabase/server";
import { loadStudioSession } from "@/lib/studio";

const statuses = new Set(["present", "absent", "half_day", "sick_leave", "leave"]);
const wageTypes = new Set(["daily", "hourly", "fixed"]);

function siteCode() {
  return `SW-${crypto.randomUUID().slice(0, 8).toUpperCase()}`;
}

function moneyOf(value: unknown) {
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || parsed < 0 || parsed > 1_000_000) return null;
  return Math.round(parsed * 100) / 100;
}

function countOf(value: unknown) {
  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed < 1 || parsed > 500) return null;
  return parsed;
}

function clockOf(value: unknown) {
  if (typeof value !== "string" || clockMinutes(value) === null) return null;
  return value;
}

async function gate() {
  const session = await loadStudioSession();
  if (!session.configured) return { session, supabase: null, error: "Supabase is not connected. Nothing was saved." };
  if (!session.signedIn) return { session, supabase: null, error: "Sign in is required. Nothing was saved." };
  return { session, supabase: await createClient(), error: null };
}

export async function saveAttendance(formData: FormData) {
  const { session, supabase, error } = await gate();
  if (error || !supabase) return { error };

  const projectId = String(formData.get("projectId") ?? "");
  const workDate = String(formData.get("workDate") ?? "");
  const workerId = String(formData.get("workerId") ?? "");
  const status = String(formData.get("status") ?? "");
  if (!projectId || !workDate || !workerId || !statuses.has(status)) {
    return { error: "Choose a project, a worker, and an attendance status." };
  }

  const { data: report, error: reportError } = await supabase
    .from("daily_reports")
    .select("id, status")
    .eq("project_id", projectId)
    .eq("report_date", workDate)
    .maybeSingle();
  if (reportError) return { error: reportError.message };

  let reportId = report?.id as string | undefined;
  let reportStatus = report?.status as string | undefined;
  if (!reportId) {
    const created = await supabase
      .from("daily_reports")
      .insert({ project_id: projectId, report_date: workDate, status: "draft" })
      .select("id, status")
      .single();
    if (created.error) return { error: created.error.message };
    reportId = created.data.id;
    reportStatus = created.data.status;
  }

  const editReason = String(formData.get("editReason") ?? "").trim();
  if (reportStatus && !["draft", "returned"].includes(reportStatus)) {
    if (session.role !== "admin") return { error: "This day is submitted. An admin can change it with a reason." };
    if (!editReason) return { error: "Add a reason before changing a submitted day." };
  }

  const timeIn = String(formData.get("timeIn") ?? "").trim();
  const timeOut = String(formData.get("timeOut") ?? "").trim();
  const closed = status === "absent" || status === "leave" || status === "sick_leave";
  const payload = {
    daily_report_id: reportId,
    project_id: projectId,
    worker_id: workerId,
    work_date: workDate,
    status,
    time_in: closed ? null : timeIn || null,
    time_out: closed ? null : timeOut || null,
    wage_type: "daily",
    wage_rate: 0,
    regular_hours: 0,
    overtime_hours: 0,
    remarks: String(formData.get("remarks") ?? "").trim() || null,
    supervisor_note: String(formData.get("supervisorNote") ?? "").trim() || null,
    edit_reason: editReason || null,
  };

  await supabase.from("worker_projects").upsert(
    { worker_id: workerId, project_id: projectId },
    { onConflict: "worker_id,project_id", ignoreDuplicates: true },
  );

  const existing = await supabase
    .from("attendance")
    .select("id")
    .eq("project_id", projectId)
    .eq("worker_id", workerId)
    .eq("work_date", workDate)
    .maybeSingle();
  if (existing.error) return { error: existing.error.message };

  const saved = existing.data
    ? await supabase.from("attendance").update(payload).eq("id", existing.data.id)
    : await supabase.from("attendance").insert(payload);
  if (saved.error) return { error: saved.error.message };

  revalidatePath("/attendance", "layout");
  revalidatePath("/reports");
  return { error: null };
}

export async function submitAttendance(formData: FormData) {
  const { supabase, error } = await gate();
  if (error || !supabase) return { error };
  const projectId = String(formData.get("projectId") ?? "");
  const workDate = String(formData.get("workDate") ?? "");
  const reportId = String(formData.get("reportId") ?? "");
  if (!projectId || !workDate || !reportId) return { error: "Save at least one attendance mark before submitting the day." };

  const { error: updateError } = await supabase
    .from("daily_reports")
    .update({
      status: "submitted",
      delay_note: String(formData.get("delayNote") ?? "").trim() || null,
    })
    .eq("id", reportId)
    .eq("project_id", projectId);
  if (updateError) return { error: updateError.message };
  revalidatePath("/attendance", "layout");
  revalidatePath("/reports");
  return { error: null };
}

async function canMarkProject(supabase: NonNullable<Awaited<ReturnType<typeof createClient>>>, role: string | null, projectId: string, userId: string) {
  if (role === "admin") return true;
  const membership = await supabase.from("project_members").select("can_edit").eq("project_id", projectId).eq("user_id", userId).maybeSingle();
  if (membership.error) return membership.error.message;
  return Boolean(membership.data?.can_edit);
}

async function ensureWorker(
  supabase: NonNullable<Awaited<ReturnType<typeof createClient>>>,
  actorId: string,
  projectId: string,
  mark: { workerId?: string; name?: string; trade?: string; wageType?: string; wageRate?: number },
) {
  let workerId = mark.workerId || "";
  const name = mark.name?.trim() || "";
  if (!workerId) {
    if (!name) return { error: "Type the worker's name." };
    const linked = await supabase.from("worker_projects").select("worker_id").eq("project_id", projectId);
    if (linked.error) return { error: linked.error.message };
    const ids = (linked.data ?? []).map((row) => row.worker_id);
    if (ids.length > 0) {
      const existing = await supabase.from("workers").select("id, full_name").in("id", ids).eq("status", "active");
      if (existing.error) return { error: existing.error.message };
      const match = (existing.data ?? []).find((worker) => worker.full_name.trim().toLowerCase() === name.toLowerCase());
      if (match) workerId = match.id;
    }
    if (!workerId) {
      const wageType = wageTypes.has(String(mark.wageType)) ? String(mark.wageType) : "daily";
      const wageRate = typeof mark.wageRate === "number" && mark.wageRate >= 0 ? mark.wageRate : 0;
      const created = await supabase
        .from("workers")
        .insert({
          full_name: name,
          code: siteCode(),
          trade: mark.trade?.trim() || null,
          wage_type: wageType,
          wage_rate: wageRate,
          status: "active",
          created_by: actorId,
        })
        .select("id")
        .single();
      if (created.error) return { error: created.error.message };
      workerId = created.data.id;
    }
  }
  const joined = await supabase.from("worker_projects").upsert(
    { worker_id: workerId, project_id: projectId },
    { onConflict: "worker_id,project_id", ignoreDuplicates: true },
  );
  if (joined.error) return { error: joined.error.message };
  return { id: workerId };
}

export async function saveAttendanceDay(formData: FormData) {
  const { session, supabase, error } = await gate();
  if (error || !supabase) return { error };
  const projectId = String(formData.get("projectId") ?? "");
  const workDate = String(formData.get("workDate") ?? "");
  if (!projectId || !/^\d{4}-\d{2}-\d{2}$/.test(workDate)) return { error: "Choose a project and a date." };

  let marks: { workerId?: string; name?: string; trade?: string; quantity?: number; wageScope?: string; timeIn?: string; timeOut?: string; wageType?: string; wageRate?: number }[] = [];
  try {
    const parsed = JSON.parse(String(formData.get("marks") ?? "[]"));
    if (!Array.isArray(parsed)) throw new Error("invalid");
    marks = parsed.slice(0, 300);
  } catch {
    return { error: "The attendance list could not be read. Nothing was saved." };
  }

  // Lines the face scanner wrote keep their scanned times (the database refuses any change) and
  // may have no OUT yet while the worker is still on site.
  const faceRows = new Map<string, { timeIn: string | null; timeOut: string | null }>();
  const faced = await supabase
    .from("attendance")
    .select("worker_id, time_in, time_out, face_in_check, face_out_check")
    .eq("project_id", projectId)
    .eq("work_date", workDate)
    .or("face_in_check.not.is.null,face_out_check.not.is.null");
  if (!faced.error) {
    for (const row of faced.data ?? []) {
      faceRows.set(row.worker_id, {
        timeIn: row.face_in_check && row.time_in ? String(row.time_in).slice(0, 5) : null,
        timeOut: row.face_out_check && row.time_out ? String(row.time_out).slice(0, 5) : null,
      });
    }
  }

  const prepared: { workerId?: string; name?: string; trade?: string; quantity: number; wageScope: "each" | "all"; timeIn: string; timeOut: string | null; wageType: string; wageRate: number; hasRate: boolean }[] = [];
  for (const mark of marks) {
    const label = mark.name?.trim() || mark.trade?.trim() || "that line";
    const quantity = countOf(mark.quantity ?? 1);
    if (quantity === null) return { error: `Quantity for ${label} must be a whole number from 1 to 500.` };
    const face = mark.workerId ? faceRows.get(mark.workerId) : undefined;
    const timeIn = face?.timeIn ?? clockOf(mark.timeIn);
    const timeOut = face?.timeOut ?? clockOf(mark.timeOut);
    if (!timeIn || (!timeOut && !face)) return { error: `Enter in and out time for ${label}.` };
    if (timeOut && (clockMinutes(timeOut) ?? 0) <= (clockMinutes(timeIn) ?? 0)) return { error: `Out time must be after in time for ${label}.` };
    const wageScope = mark.wageScope === "all" ? "all" : "each";
    const hasRate = typeof mark.wageRate === "number";
    const wageType = wageTypes.has(String(mark.wageType)) ? String(mark.wageType) : "daily";
    const wageRate = moneyOf(hasRate ? mark.wageRate : 0);
    if (wageRate === null) return { error: `Enter a wage of 0 or more for ${label}.` };
    prepared.push({ ...mark, quantity, wageScope, timeIn, timeOut, wageType, wageRate, hasRate });
  }

  const { data: authData } = await supabase.auth.getUser();
  const actorId = authData.user?.id;
  if (!actorId) return { error: "Sign in is required. Nothing was saved." };
  const allowed = await canMarkProject(supabase, session.role, projectId, actorId);
  if (allowed !== true) return { error: typeof allowed === "string" ? allowed : "Only an Owner / Admin or a supervisor on this project can mark attendance." };

  const { data: report, error: reportError } = await supabase
    .from("daily_reports")
    .select("id, status")
    .eq("project_id", projectId)
    .eq("report_date", workDate)
    .maybeSingle();
  if (reportError) return { error: reportError.message };
  let reportId = report?.id as string | undefined;
  const reportStatus = report?.status as string | undefined;
  const editReason = String(formData.get("editReason") ?? "").trim();
  if (reportStatus && !["draft", "returned"].includes(reportStatus)) {
    if (session.role !== "admin") return { error: "This day is submitted. An admin can change it with a reason." };
    if (!editReason) return { error: "Add a reason before changing a submitted day." };
  }
  if (!reportId && prepared.length > 0) {
    const created = await supabase.from("daily_reports").insert({ project_id: projectId, report_date: workDate, status: "draft" }).select("id").single();
    if (created.error) return { error: created.error.message };
    reportId = created.data.id;
  }

  const wageNote: string[] = [];
  const kept = new Set<string>(faceRows.keys());
  for (const mark of prepared) {
    const worker = await ensureWorker(supabase, actorId, projectId, mark);
    if ("error" in worker) return { error: worker.error };
    kept.add(worker.id);
    if (mark.hasRate || mark.trade?.trim()) {
      const rated = await supabase.from("workers").update({
        ...(mark.hasRate ? { wage_type: mark.wageType, wage_rate: mark.wageRate } : {}),
        ...(mark.trade?.trim() ? { trade: mark.trade.trim() } : {}),
      }).eq("id", worker.id);
      if (rated.error && mark.hasRate) wageNote.push(rated.error.message);
    }
    const payload = {
      daily_report_id: reportId,
      project_id: projectId,
      worker_id: worker.id,
      work_date: workDate,
      status: "present",
      time_in: mark.timeIn,
      time_out: mark.timeOut,
      headcount: mark.quantity,
      wage_scope: mark.wageScope,
      wage_type: mark.wageType,
      wage_rate: mark.wageRate,
      regular_hours: 0,
      overtime_hours: 0,
      edit_reason: editReason || null,
    };
    const existing = await supabase.from("attendance").select("id").eq("project_id", projectId).eq("worker_id", worker.id).eq("work_date", workDate).maybeSingle();
    if (existing.error) return { error: existing.error.message };
    const saved = existing.data
      ? await supabase.from("attendance").update(payload).eq("id", existing.data.id)
      : await supabase.from("attendance").insert(payload);
    if (saved.error && /headcount|wage_scope/i.test(saved.error.message)) {
      return { error: "Apply the latest database migration (0010_attendance_crews.sql), then save again." };
    }
    if (saved.error) return { error: saved.error.message };
  }

  const dayRows = await supabase.from("attendance").select("id, worker_id").eq("project_id", projectId).eq("work_date", workDate);
  if (dayRows.error) return { error: dayRows.error.message };
  for (const row of dayRows.data ?? []) {
    if (kept.has(row.worker_id)) continue;
    const removed = await supabase.from("attendance").delete().eq("id", row.id);
    if (removed.error) return { error: removed.error.message };
  }
  revalidatePath("/attendance", "layout");
  revalidatePath("/reports");
  if (wageNote.length > 0) {
    return { error: "Attendance was saved. The wage rate was not updated for every worker. Apply the latest database migration, then save again." };
  }
  return { error: null };
}

export async function addSiteWorker(formData: FormData) {
  const { session, supabase, error } = await gate();
  if (error || !supabase) return { error };
  const projectId = String(formData.get("projectId") ?? "");
  const workDate = String(formData.get("workDate") ?? "");
  const name = String(formData.get("name") ?? "").trim();
  const trade = String(formData.get("trade") ?? "").trim();
  if (!projectId || !name) return { error: "Choose a project and enter the worker's name." };
  const { data: authData } = await supabase.auth.getUser();
  const actorId = authData.user?.id;
  if (!actorId) return { error: "Sign in is required. Nothing was saved." };
  const allowed = await canMarkProject(supabase, session.role, projectId, actorId);
  if (allowed !== true) return { error: typeof allowed === "string" ? allowed : "Only an Owner / Admin or a supervisor on this project can add a worker." };

  const linked = await supabase.from("worker_projects").select("worker_id").eq("project_id", projectId);
  if (linked.error) return { error: linked.error.message };
  const ids = (linked.data ?? []).map((row) => row.worker_id);
  if (ids.length > 0) {
    const existing = await supabase.from("workers").select("id, full_name").in("id", ids).eq("status", "active");
    if (existing.error) return { error: existing.error.message };
    if ((existing.data ?? []).some((worker) => worker.full_name.trim().toLowerCase() === name.toLowerCase())) {
      return { error: "That worker is already on this project." };
    }
  }

  const created = await supabase
    .from("workers")
    .insert({ full_name: name, code: siteCode(), trade: trade || null, status: "active", created_by: actorId })
    .select("id")
    .single();
  if (created.error) return { error: created.error.message };
  const joined = await supabase.from("worker_projects").upsert(
    { worker_id: created.data.id, project_id: projectId },
    { onConflict: "worker_id,project_id" },
  );
  if (joined.error) return { error: joined.error.message };
  revalidatePath("/attendance", "layout");
  redirect(`/attendance/${projectId}${/^\d{4}-\d{2}-\d{2}$/.test(workDate) ? `?date=${workDate}` : ""}`);
}
