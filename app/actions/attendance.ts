"use server";

import { revalidatePath } from "next/cache";
import { clockMinutes } from "@/lib/crew-pay";
import { createClient } from "@/lib/supabase/server";
import { forgetReports } from "@/lib/reports";
import { loadStudioSession } from "@/lib/studio";

const wageTypes = new Set(["daily", "hourly", "fixed"]);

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
  forgetReports();
  return { error: null };
}

async function canMarkProject(supabase: NonNullable<Awaited<ReturnType<typeof createClient>>>, role: string | null, projectId: string, userId: string) {
  if (role === "admin") return true;
  const membership = await supabase.from("project_members").select("can_edit").eq("project_id", projectId).eq("user_id", userId).maybeSingle();
  if (membership.error) return membership.error.message;
  return Boolean(membership.data?.can_edit);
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

  // A worker joins the list only through a verified face check or an approved manual request (the database refuses any
  // other insert), so this save only changes lines that are already on the day.
  const onDay = await supabase.from("attendance").select("id, worker_id, status, exception_id").eq("project_id", projectId).eq("work_date", workDate);
  if (onDay.error) return { error: onDay.error.message };
  // Away lines are marked on the Daily screen and have no times; this sheet leaves them alone.
  const awayIds = new Set((onDay.data ?? []).filter((row) => ["absent", "leave", "sick_leave"].includes(row.status)).map((row) => row.worker_id as string));
  const halfIds = new Set((onDay.data ?? []).filter((row) => row.status === "half_day").map((row) => row.worker_id as string));
  const manualIds = (onDay.data ?? []).filter((row) => row.exception_id).map((row) => row.worker_id as string);
  marks = marks.filter((mark) => !awayIds.has(mark.workerId ?? ""));
  const lineOf = new Map((onDay.data ?? []).map((row) => [row.worker_id as string, row.id as string]));

  const prepared: { workerId: string; name?: string; trade?: string; quantity: number; wageScope: "each" | "all"; timeIn: string; timeOut: string | null; wageType: string; wageRate: number; hasRate: boolean }[] = [];
  for (const mark of marks) {
    const label = mark.name?.trim() || mark.trade?.trim() || "that line";
    if (!mark.workerId || !lineOf.has(mark.workerId)) return { error: `${label} has not checked in. A worker joins the list only after a face check or an approved manual request.` };
    const quantity = faceRows.has(mark.workerId) ? 1 : countOf(mark.quantity ?? 1);
    if (quantity === null) return { error: `Quantity for ${label} must be a whole number from 1 to 500.` };
    const face = faceRows.get(mark.workerId);
    const timeIn = face?.timeIn ?? clockOf(mark.timeIn);
    const timeOut = face?.timeOut ?? clockOf(mark.timeOut);
    if (!timeIn || (!timeOut && !face)) return { error: `Enter in and out time for ${label}.` };
    if (timeOut && (clockMinutes(timeOut) ?? 0) <= (clockMinutes(timeIn) ?? 0)) return { error: `Out time must be after in time for ${label}.` };
    const wageScope = mark.wageScope === "all" ? "all" : "each";
    const hasRate = typeof mark.wageRate === "number";
    const wageType = wageTypes.has(String(mark.wageType)) ? String(mark.wageType) : "daily";
    const wageRate = moneyOf(hasRate ? mark.wageRate : 0);
    if (wageRate === null) return { error: `Enter a wage of 0 or more for ${label}.` };
    prepared.push({ ...mark, workerId: mark.workerId, quantity, wageScope, timeIn, timeOut, wageType, wageRate, hasRate });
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
  const reportStatus = report?.status as string | undefined;
  const editReason = String(formData.get("editReason") ?? "").trim();
  if (reportStatus && !["draft", "returned"].includes(reportStatus)) {
    if (session.role !== "admin") return { error: "This day is submitted. An admin can change it with a reason." };
    if (!editReason) return { error: "Add a reason before changing a submitted day." };
  }
  const wageNote: string[] = [];
  const kept = new Set<string>([...faceRows.keys(), ...awayIds, ...manualIds]);
  for (const mark of prepared) {
    kept.add(mark.workerId);
    if (mark.hasRate || mark.trade?.trim()) {
      const rated = await supabase.from("workers").update({
        ...(mark.hasRate ? { wage_type: mark.wageType, wage_rate: mark.wageRate } : {}),
        ...(mark.trade?.trim() ? { trade: mark.trade.trim() } : {}),
      }).eq("id", mark.workerId);
      if (rated.error && mark.hasRate) wageNote.push(rated.error.message);
    }
    const payload = {
      status: halfIds.has(mark.workerId) ? "half_day" : "present",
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
    const saved = await supabase.from("attendance").update(payload).eq("id", lineOf.get(mark.workerId) ?? "");
    if (saved.error && /headcount|wage_scope/i.test(saved.error.message)) {
      return { error: "Apply the latest database migration (0010_attendance_crews.sql), then save again." };
    }
    if (saved.error) return { error: saved.error.message };
  }

  for (const [workerId, id] of lineOf) {
    if (kept.has(workerId)) continue;
    const removed = await supabase.from("attendance").delete().eq("id", id);
    if (removed.error) return { error: removed.error.message };
  }
  revalidatePath("/attendance", "layout");
  revalidatePath("/reports");
  forgetReports();
  if (wageNote.length > 0) {
    return { error: "Attendance was saved. The wage rate was not updated for every worker. Apply the latest database migration, then save again." };
  }
  return { error: null };
}
