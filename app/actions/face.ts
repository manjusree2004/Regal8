"use server";

import { randomInt } from "node:crypto";
import { revalidatePath } from "next/cache";
import { forgetReports } from "@/lib/reports";
import { loadStudioList } from "@/lib/studio-options";
import {
  averageDescriptor,
  challengeSteps,
  livenessVerdict,
  matchFloor,
  minimumShiftMinutes,
  minutesOf,
  nextDirection,
  placeVerdict,
  similarity,
  uaeClock,
  validDescriptor,
  workerVerdict,
  type Fix,
  type LiveProof,
  type Move,
  type Outcome,
} from "@/lib/face-rules";
import { readEmiratesId, readPhone } from "@/lib/worker-rules";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { loadStudioSession } from "@/lib/studio";

const bucket = "face-checks";
const needsMigration = "Apply database migration 0026_verified_attendance.sql first.";

// Each worker needs at least one of the two: an Emirates ID or an enrolled face. Either is enough.
const noIdentity = "This worker has no Emirates ID and no face yet. Add one of them under Workers first.";

type Admin = NonNullable<ReturnType<typeof createAdminClient>>;

// Who may run the scanner on a project: an Owner / Admin, or a member who can edit it
// (the supervisor). Asked fresh from the database, not from the 60 s profile cache.
async function gate(projectId: string) {
  const session = await loadStudioSession();
  if (!session.signedIn || !session.userId) return { error: "Sign in is required." } as const;
  const supabase = await createClient();
  const admin = createAdminClient();
  if (!supabase || !admin) return { error: "Supabase is not connected." } as const;
  if (!/^[0-9a-f-]{36}$/i.test(projectId)) return { error: "Choose a project." } as const;
  const [owner, editor] = await Promise.all([
    supabase.rpc("is_admin"),
    supabase.rpc("member_flag", { target_project: projectId, flag: "can_edit" }),
  ]);
  const isAdmin = owner.data === true;
  if (!isAdmin && editor.data !== true) return { error: "Only an Owner / Admin or this project's supervisor can use the face scanner." } as const;
  return { error: null, userId: session.userId, isAdmin, supabase, admin } as const;
}

function readFix(formData: FormData): Fix {
  const lat = Number(formData.get("lat"));
  const lng = Number(formData.get("lng"));
  const acc = Number(formData.get("acc"));
  if (!formData.get("lat") || !formData.get("lng")) return null;
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) return null;
  return { lat: Math.round(lat * 1e6) / 1e6, lng: Math.round(lng * 1e6) / 1e6, accuracyM: Number.isFinite(acc) && acc >= 0 ? Math.round(Math.min(acc, 99_999)) : 99_999 };
}

let bucketReady = false;
async function ensureBucket(admin: Admin) {
  if (bucketReady) return null;
  const found = await admin.storage.getBucket(bucket);
  if (!found.data) {
    const made = await admin.storage.createBucket(bucket, { public: false, fileSizeLimit: "1MB", allowedMimeTypes: ["image/jpeg"] });
    if (made.error && !/already exists/i.test(made.error.message)) return made.error.message;
  }
  bucketReady = true;
  return null;
}

function readPhoto(formData: FormData) {
  const photo = formData.get("photo");
  return photo instanceof File && photo.size > 0 && photo.size < 900_000 && photo.type === "image/jpeg" ? photo : null;
}

function readProof(formData: FormData): LiveProof {
  const score = (name: string) => {
    const value = Number(formData.get(name));
    return Number.isFinite(value) ? Math.max(0, Math.min(1, value)) : 0;
  };
  return { steps: String(formData.get("steps") ?? "").split(",").filter(Boolean).slice(0, 8), real: score("real"), live: score("live") };
}

function readDescriptors(formData: FormData) {
  try {
    const parsed = JSON.parse(String(formData.get("descriptors") ?? "[]"));
    if (!Array.isArray(parsed) || parsed.length === 0 || parsed.length > 5 || !parsed.every(validDescriptor)) return null;
    return parsed as number[][];
  } catch {
    return null;
  }
}

// Spends the challenge in one statement, so the same challenge can never be used twice.
async function claimChallenge(admin: Admin, id: string, userId: string, projectId: string, purpose: "check" | "enrol") {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const { data } = await admin
    .from("face_challenges")
    .update({ used_at: new Date().toISOString() })
    .eq("id", id)
    .eq("issued_to", userId)
    .eq("project_id", projectId)
    .eq("purpose", purpose)
    .is("used_at", null)
    .gt("expires_at", new Date().toISOString())
    .select("id, steps, worker_id");
  return data?.[0] ?? null;
}

async function enrolledFaces(admin: Admin, workerIds?: string[]) {
  let query = admin.from("worker_faces").select("worker_id, descriptor");
  if (workerIds) {
    if (workerIds.length === 0) return [];
    query = query.in("worker_id", workerIds);
  }
  const { data, error } = await query;
  if (error) throw new Error(error.message);
  return (data ?? []).map((row) => ({ workerId: row.worker_id as string, descriptor: (row.descriptor as number[]).map(Number) }));
}

// Step 1: a fresh challenge for one chosen worker. The movements and their order are random and only
// valid for two minutes, so a recording of an earlier scan does not answer them.
export async function startFaceChallenge(projectId: string, workerId: string, purpose: "check" | "enrol") {
  const access = await gate(projectId);
  if (access.error !== null) return { error: access.error };
  const { admin, userId } = access;
  const linked = await admin.from("worker_projects").select("worker_id").eq("project_id", projectId).eq("worker_id", workerId).maybeSingle();
  if (!linked.data) return { error: "That worker is not on this project." };
  const steps = challengeSteps((n) => randomInt(0, n));
  const { data, error } = await admin
    .from("face_challenges")
    .insert({ project_id: projectId, issued_to: userId, worker_id: workerId, purpose: purpose === "enrol" ? "enrol" : "check", steps, expires_at: new Date(Date.now() + 120_000).toISOString() })
    .select("id")
    .single();
  if (error) return { error: /steps|worker_id|fingers/.test(error.message) ? needsMigration : error.message };
  if (purpose === "enrol") await admin.from("workers").update({ face_status: "in_progress" }).eq("id", workerId).neq("face_status", "enrolled");
  return { error: null, id: data.id as string, steps };
}

type DayLine = { id: string; status: string; time_in: string | null; time_out: string | null } | null;

// What can still be marked for this worker today, or why nothing can.
async function dayState(admin: Admin, projectId: string, workerId: string, date: string, time: string) {
  const [report, row] = await Promise.all([
    admin.from("daily_reports").select("id, status").eq("project_id", projectId).eq("report_date", date).maybeSingle(),
    admin.from("attendance").select("id, status, time_in, time_out").eq("project_id", projectId).eq("worker_id", workerId).eq("work_date", date).maybeSingle(),
  ]);
  const failed = report.error ?? row.error;
  const line = row.data as DayLine;
  const direction = nextDirection(line ? { timeIn: line.time_in, timeOut: line.time_out } : null);
  let reason = failed?.message ?? null;
  if (!reason && report.data && !["draft", "returned"].includes(report.data.status)) reason = "This day is already submitted. An Owner / Admin must reopen it.";
  if (!reason && !direction) reason = "This worker already has IN and OUT today.";
  if (!reason && direction === "out" && line?.time_in) {
    const gap = (minutesOf(time) ?? 0) - (minutesOf(line.time_in) ?? 0);
    if (gap < minimumShiftMinutes) reason = `This worker checked IN at ${line.time_in.slice(0, 5)}. OUT is allowed ${minimumShiftMinutes} minutes after IN.`;
  }
  return { reason, line, direction, reportId: (report.data?.id as string | undefined) ?? null };
}

async function openReport(admin: Admin, projectId: string, date: string) {
  const made = await admin.from("daily_reports").insert({ project_id: projectId, report_date: date, status: "draft" }).select("id").single();
  if (made.data) return made.data.id as string;
  const again = await admin.from("daily_reports").select("id").eq("project_id", projectId).eq("report_date", date).maybeSingle();
  return (again.data?.id as string | undefined) ?? null;
}

export type ScanResult =
  | { ok: true; checkId: string; direction: "in" | "out"; name: string; distanceM: number | null }
  | { ok: false; outcome: Outcome; error: string };

// Step 2: verify. The challenge, the site circle, the movements and the face are all judged here on
// the server. Nothing is marked yet, and no photo is sent or kept: only the scores and the result.
export async function submitFaceScan(formData: FormData): Promise<ScanResult> {
  const projectId = String(formData.get("projectId") ?? "");
  const access = await gate(projectId);
  if (access.error !== null) return { ok: false, outcome: "blocked", error: access.error };
  const { admin, userId } = access;
  const challenge = await claimChallenge(admin, String(formData.get("challengeId") ?? ""), userId, projectId, "check");
  if (!challenge?.worker_id) return { ok: false, outcome: "inconclusive", error: "This scan took too long or was already used. Start a new scan." };
  const workerId = challenge.worker_id as string;
  const steps = (challenge.steps ?? []) as Move[];

  const now = new Date();
  const { date, time } = uaeClock(now);
  const fix = readFix(formData);
  const proof = readProof(formData);
  const descriptors = readDescriptors(formData);
  const [project, linked, worker, day] = await Promise.all([
    admin.from("projects").select("site_lat, site_lng, site_radius_m").eq("id", projectId).single(),
    admin.from("worker_projects").select("worker_id").eq("project_id", projectId),
    admin.from("workers").select("full_name").eq("id", workerId).single(),
    dayState(admin, projectId, workerId, date, time),
  ]);
  const broken = project.error ?? linked.error ?? worker.error;
  if (broken) return { ok: false, outcome: "blocked", error: broken.message };
  const place = placeVerdict({ lat: project.data!.site_lat, lng: project.data!.site_lng, radiusM: project.data!.site_radius_m }, fix);

  let outcome: Outcome = "verified";
  let reason: string | null = null;
  let score = 0;
  let runnerUp = 0;
  const refuse = (kind: Outcome, why: string | null) => {
    if (reason || !why) return;
    outcome = kind;
    reason = why;
  };
  refuse("blocked", day.reason);
  refuse("location", place.reason);
  refuse("liveness_failed", livenessVerdict(steps, proof));
  if (!descriptors || descriptors.length < 2) refuse("inconclusive", "No clear face was captured. Scan again.");
  else {
    // The same person must do the first and the last movement.
    if (similarity(descriptors[0], descriptors[descriptors.length - 1]) < matchFloor) refuse("liveness_failed", "The face changed during the scan. One person at a time, then scan again.");
    if (!reason) {
      const found = workerVerdict(averageDescriptor(descriptors), workerId, await enrolledFaces(admin, (linked.data ?? []).map((row) => row.worker_id)));
      score = found.score;
      runnerUp = found.runnerUp;
      refuse(found.outcome, found.reason);
    }
  }

  const { data: check, error } = await admin
    .from("face_checks")
    .insert({
      project_id: projectId, worker_id: workerId, direction: reason ? null : day.direction, result: reason ? "refused" : "accepted", outcome, reason,
      checked_at: now.toISOString(), work_date: date, clock_time: time, lat: fix?.lat ?? null, lng: fix?.lng ?? null, accuracy_m: fix?.accuracyM ?? null,
      distance_m: place.distanceM, match_score: score || null, runner_up_score: runnerUp || null, live_score: proof.live, real_score: proof.real, steps,
      scanned_by: userId, challenge_id: challenge.id,
    })
    .select("id")
    .single();
  if (error) return { ok: false, outcome: "blocked", error: /outcome|steps/.test(error.message) ? needsMigration : error.message };
  if (reason || !day.direction) return { ok: false, outcome, error: reason ?? "Scan again." };
  return { ok: true, checkId: check.id as string, direction: day.direction, name: worker.data!.full_name, distanceM: place.distanceM };
}

// Step 3: the supervisor confirms. One verified scan marks one line, once, within five minutes, and
// the time written is the time of the scan.
export async function markVerified(formData: FormData): Promise<{ error: string } | { error: null; time: string }> {
  const projectId = String(formData.get("projectId") ?? "");
  const access = await gate(projectId);
  if (access.error !== null) return { error: access.error };
  const { admin, userId } = access;
  const status = formData.get("status") === "half_day" ? "half_day" : "present";
  const claimed = await admin
    .from("face_checks")
    .update({ marked_at: new Date().toISOString() })
    .eq("id", String(formData.get("checkId") ?? ""))
    .eq("project_id", projectId)
    .eq("scanned_by", userId)
    .eq("outcome", "verified")
    .is("marked_at", null)
    .gt("checked_at", new Date(Date.now() - 300_000).toISOString())
    .select("id, worker_id, work_date, clock_time, direction");
  const check = claimed.data?.[0];
  if (!check) return { error: "This verification was already used or is older than five minutes. Verify the worker again." };
  const time = String(check.clock_time).slice(0, 5);
  const day = await dayState(admin, projectId, check.worker_id, check.work_date, time);
  if (day.reason || day.direction !== check.direction) return { error: day.reason ?? "This line changed meanwhile. Verify the worker again." };
  const reportId = day.reportId ?? (await openReport(admin, projectId, check.work_date));
  if (!reportId) return { error: "The day could not be opened. Try again." };
  const saved = day.line
    ? await admin.from("attendance").update(check.direction === "in" ? { status, time_in: time, face_in_check: check.id, verification: "face" } : { status, time_out: time, face_out_check: check.id }).eq("id", day.line.id)
    : await admin.from("attendance").insert({ daily_report_id: reportId, project_id: projectId, worker_id: check.worker_id, work_date: check.work_date, status, time_in: time, headcount: 1, wage_scope: "each", wage_type: "daily", wage_rate: 0, face_in_check: check.id, verification: "face", created_by: userId });
  if (saved.error) {
    await admin.from("face_checks").update({ marked_at: null }).eq("id", check.id);
    return { error: saved.error.message };
  }
  forgetReports();
  revalidatePath("/attendance", "layout");
  return { error: null, time };
}

// Absent, sick leave and leave need no camera: the worker is not there.
export async function markAway(formData: FormData) {
  const projectId = String(formData.get("projectId") ?? "");
  const workerId = String(formData.get("workerId") ?? "");
  const status = String(formData.get("status") ?? "");
  if (!["absent", "sick_leave", "leave"].includes(status)) return { error: "Choose Absent, Sick leave or Leave." };
  const access = await gate(projectId);
  if (access.error !== null) return { error: access.error };
  const { admin, userId } = access;
  const linked = await admin.from("worker_projects").select("worker_id").eq("project_id", projectId).eq("worker_id", workerId).maybeSingle();
  if (!linked.data) return { error: "That worker is not on this project." };
  const { date, time } = uaeClock(new Date());
  const day = await dayState(admin, projectId, workerId, date, time);
  if (day.line?.time_in) return { error: "This worker has already checked in today." };
  if (day.reason) return { error: day.reason };
  const reportId = day.reportId ?? (await openReport(admin, projectId, date));
  if (!reportId) return { error: "The day could not be opened. Try again." };
  const saved = day.line
    ? await admin.from("attendance").update({ status }).eq("id", day.line.id)
    : await admin.from("attendance").insert({ daily_report_id: reportId, project_id: projectId, worker_id: workerId, work_date: date, status, headcount: 1, wage_scope: "each", wage_type: "daily", wage_rate: 0, created_by: userId });
  if (saved.error) return { error: saved.error.message };
  forgetReports();
  revalidatePath("/attendance", "layout");
  return { error: null };
}

// Camera broken, worker cannot use face check-in, service down: the supervisor asks, with a reason,
// and an Owner / Admin decides. An Owner / Admin's own request is recorded as approved by them.
export async function requestException(formData: FormData) {
  const projectId = String(formData.get("projectId") ?? "");
  const workerId = String(formData.get("workerId") ?? "");
  const access = await gate(projectId);
  if (access.error !== null) return { error: access.error, approved: false };
  const { admin, userId, isAdmin } = access;
  const reason = String(formData.get("reason") ?? "").trim().slice(0, 500);
  const timeIn = String(formData.get("timeIn") ?? "");
  const timeOut = String(formData.get("timeOut") ?? "") || null;
  if (reason.length < 5) return { error: "Write the reason (at least 5 letters).", approved: false };
  const clock = /^([01]\d|2[0-3]):[0-5]\d$/;
  if (!clock.test(timeIn) || (timeOut && !clock.test(timeOut))) return { error: "Enter the IN time.", approved: false };
  if (timeOut && timeOut <= timeIn) return { error: "OUT must be after IN.", approved: false };
  const now = uaeClock(new Date());
  if ((timeOut ?? timeIn) > now.time) return { error: "That time has not come yet today.", approved: false };
  const own = await admin.from("workers").select("user_id, worker_projects!inner(project_id)").eq("id", workerId).eq("worker_projects.project_id", projectId).maybeSingle();
  if (!own.data) return { error: "That worker is not on this project.", approved: false };
  if (own.data.user_id === userId && !isAdmin) return { error: "You cannot request an exception for yourself.", approved: false };
  const [card, face] = await Promise.all([
    admin.from("worker_ids").select("worker_id").eq("worker_id", workerId).maybeSingle(),
    admin.from("worker_faces").select("worker_id").eq("worker_id", workerId).maybeSingle(),
  ]);
  if (card.error ?? face.error) return { error: (card.error ?? face.error)!.message, approved: false };
  if (!card.data && !face.data) return { error: noIdentity, approved: false };
  const made = await admin
    .from("attendance_exceptions")
    .insert({ project_id: projectId, worker_id: workerId, work_date: now.date, status: formData.get("status") === "half_day" ? "half_day" : "present", time_in: timeIn, time_out: timeOut, reason, requested_by: userId })
    .select("id")
    .single();
  if (made.error) return { error: /one_open/.test(made.error.message) ? "This worker already has a request waiting for today." : /attendance_exceptions/.test(made.error.message) ? needsMigration : made.error.message, approved: false };
  if (isAdmin) {
    const decided = await decide(admin, userId, made.data.id, true, "Requested by an Owner / Admin");
    return { error: decided.error, approved: !decided.error };
  }
  revalidatePath("/attendance", "layout");
  return { error: null, approved: false };
}

async function decide(admin: Admin, userId: string, id: string, approve: boolean, note: string | null) {
  const claimed = await admin
    .from("attendance_exceptions")
    .update({ state: approve ? "approved" : "refused", decided_by: userId, decided_at: new Date().toISOString(), decision_note: note })
    .eq("id", id)
    .eq("state", "pending")
    .select("id, project_id, worker_id, work_date, status, time_in, time_out");
  const row = claimed.data?.[0];
  if (!row) return { error: claimed.error?.message ?? "This request was already decided." };
  if (approve) {
    const reopen = async (why: string) => {
      await admin.from("attendance_exceptions").update({ state: "pending", decided_by: null, decided_at: null, decision_note: null }).eq("id", id);
      return { error: why };
    };
    const line = await admin.from("attendance").select("id, time_in, time_out").eq("project_id", row.project_id).eq("worker_id", row.worker_id).eq("work_date", row.work_date).maybeSingle();
    if (line.error) return reopen(line.error.message);
    // A face-verified IN is kept; the exception then only fills in the missing OUT.
    if (line.data?.time_in && (line.data.time_out || !row.time_out)) return reopen("This worker already has that time marked.");
    const reportId = await openReport(admin, row.project_id, row.work_date);
    if (!reportId) return reopen("The day could not be opened. Try again.");
    const saved = line.data
      ? await admin.from("attendance").update(line.data.time_in ? { time_out: row.time_out, status: row.status, exception_id: id } : { status: row.status, time_in: row.time_in, time_out: row.time_out, verification: "manual", exception_id: id }).eq("id", line.data.id)
      : await admin.from("attendance").insert({ daily_report_id: reportId, project_id: row.project_id, worker_id: row.worker_id, work_date: row.work_date, status: row.status, time_in: row.time_in, time_out: row.time_out, headcount: 1, wage_scope: "each", wage_type: "daily", wage_rate: 0, verification: "manual", exception_id: id, created_by: userId });
    if (saved.error) return reopen(saved.error.message);
  }
  forgetReports();
  revalidatePath("/attendance", "layout");
  return { error: null };
}

export async function decideException(formData: FormData) {
  const access = await gate(String(formData.get("projectId") ?? ""));
  if (access.error !== null) return { error: access.error };
  if (!access.isAdmin) return { error: "Only an Owner / Admin can decide an exception." };
  return decide(access.admin, access.userId, String(formData.get("id") ?? ""), formData.get("approve") === "1", String(formData.get("note") ?? "").trim().slice(0, 300) || null);
}

// Enrolment: three live captures averaged into one face code. No photo is kept. A face that already
// belongs to another worker is refused. Replacing a saved face is Owner / Admin only.
export async function enrolWorkerFace(formData: FormData) {
  const projectId = String(formData.get("projectId") ?? "");
  const access = await gate(projectId);
  if (access.error !== null) return { error: access.error };
  const { admin, userId, isAdmin } = access;
  if (formData.get("consent") !== "1") return { error: "The worker must agree to face check-in first." };
  const challenge = await claimChallenge(admin, String(formData.get("challengeId") ?? ""), userId, projectId, "enrol");
  if (!challenge?.worker_id) return { error: "This capture took too long. Start again." };
  const workerId = challenge.worker_id as string;
  const log = (action: string, detail: string | null = null) => admin.from("worker_identity_log").insert({ worker_id: workerId, project_id: projectId, action, detail, done_by: userId });
  const current = await admin.from("worker_faces").select("worker_id, photo_path").eq("worker_id", workerId).maybeSingle();
  const fail = async (error: string) => {
    if (!current.data) await admin.from("workers").update({ face_status: "failed" }).eq("id", workerId);
    await log("failed", error);
    revalidatePath(`/attendance/${projectId}/face`);
    return { error };
  };
  if (current.data && !isAdmin) return { error: "This worker already has a face. Only an Owner / Admin can replace it." };
  const proofError = livenessVerdict((challenge.steps ?? []) as string[], readProof(formData));
  if (proofError) return fail(proofError);
  const descriptors = readDescriptors(formData);
  if (!descriptors || descriptors.length < 3) return fail("Three clear captures are needed. Start again.");
  if (descriptors.some((item) => similarity(descriptors[0], item) < matchFloor)) return fail("The captures did not look like one person. Start again.");
  const descriptor = averageDescriptor(descriptors);
  const twin = (await enrolledFaces(admin)).find((item) => item.workerId !== workerId && similarity(descriptor, item.descriptor) >= matchFloor);
  if (twin) {
    const { data } = await admin.from("workers").select("full_name, code").eq("id", twin.workerId).single();
    return fail(`This face is already enrolled as ${data ? `${data.full_name} (${data.code})` : "another worker"}. Use that Worker ID on this project.`);
  }
  const at = new Date().toISOString();
  const { error } = await admin.from("worker_faces").upsert({ worker_id: workerId, descriptor, photo_path: null, consent_at: at, enrolled_by: userId, enrolled_at: at });
  if (error) return fail(error.message);
  if (current.data?.photo_path) await admin.storage.from(bucket).remove([current.data.photo_path]);
  await Promise.all([admin.from("workers").update({ face_status: "enrolled" }).eq("id", workerId), log(current.data ? "replaced" : "enrolled")]);
  revalidatePath(`/attendance/${projectId}/face`);
  return { error: null };
}

// Adds a worker or updates their details. The Worker ID is made by the database. The Emirates ID
// (number, expiry date, card photo) may wait if the face is enrolled instead: each worker needs one of
// the two. Started, it must be whole. Once saved, only an Owner / Admin can change it.
export async function saveWorker(formData: FormData): Promise<{ error: string } | { error: null; workerId: string; note: string | null }> {
  const projectId = String(formData.get("projectId") ?? "");
  const access = await gate(projectId);
  if (access.error !== null) return { error: access.error };
  const { admin, userId, isAdmin } = access;
  const text = (name: string, limit = 120) => String(formData.get(name) ?? "").trim().slice(0, limit) || null;
  const workerId = text("workerId");
  const name = text("name");
  const engagement = text("engagement");
  const phone = readPhone(formData.get("phone"));
  if (!name) return { error: "Type the worker's full name." };
  if (engagement !== "freelance" && engagement !== "contract") return { error: "Choose Freelance or Contract." };
  if (!phone) return { error: "Type a contact number, like +971 50 123 4567." };
  const agreedText = text("agreedDays");
  const agreedDays = agreedText === null ? null : Number(agreedText);
  if (agreedDays !== null && (!Number.isInteger(agreedDays) || agreedDays < 1 || agreedDays > 3650)) return { error: "Agreed days must be a whole number from 1 to 3650." };
  const day = (name: string) => {
    const value = text(name);
    return value && /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(value)) ? value : null;
  };
  const today = uaeClock(new Date()).date;
  let saved: { emirates_id: string; photo_path: string | null } | null = null;

  if (workerId) {
    const linked = await admin.from("worker_projects").select("worker_id").eq("project_id", projectId).eq("worker_id", workerId).maybeSingle();
    if (!linked.data) return { error: "That worker is not on this project." };
    const card = await admin.from("worker_ids").select("emirates_id, photo_path").eq("worker_id", workerId).maybeSingle();
    if (card.error) return { error: card.error.message };
    saved = card.data;
  }

  const idLocked = Boolean(saved) && !isAdmin;
  const typedId = idLocked ? null : text("emiratesId");
  const emiratesId = typedId ? readEmiratesId(typedId, Number(today.slice(0, 4))) : null;
  const expiresOn = day("idExpiry");
  const photo = idLocked ? null : readPhoto(formData);
  if (typedId && !emiratesId) return { error: "The Emirates ID must be 15 digits, like 784-1990-1234567-1." };
  const withCard = Boolean(saved) || Boolean(typedId || expiresOn || photo);
  const half = " Or leave all three Emirates ID boxes empty and enrol the face instead.";
  if (withCard && !saved && !emiratesId) return { error: `Type the worker's Emirates ID number.${half}` };
  if (withCard && !idLocked && !expiresOn) return { error: `Choose the expiry date on the Emirates ID.${saved ? "" : half}` };
  if (withCard && !saved?.photo_path && !idLocked && !photo) return { error: `Take a photo of the Emirates ID card.${saved ? "" : half}` };
  if (emiratesId) {
    const owner = await admin.from("worker_ids").select("worker_id, workers(full_name, code, status)").eq("emirates_id", emiratesId).maybeSingle();
    if (owner.error) return { error: owner.error.message };
    if (owner.data && owner.data.worker_id !== workerId) {
      const twin = owner.data.workers as unknown as { full_name: string; code: string; status: string } | null;
      const label = twin ? `${twin.full_name} (${twin.code})` : "another worker";
      if (workerId || twin?.status !== "active") return { error: `This Emirates ID already belongs to ${label}.` };
      return { error: `This Emirates ID is already registered as ${label}. Use "Add by Worker ID" instead.` };
    }
  }

  if (!workerId) {
    // Same name and number means the same person: point to the Worker ID they already have.
    const digits = phone.replace(/\D/g, "").slice(-9);
    const same = await admin.from("workers").select("full_name, code, phone").ilike("full_name", name.replace(/[%_\\]/g, "\\$&"));
    const twin = (same.data ?? []).find((row) => (row.phone ?? "").replace(/\D/g, "").slice(-9) === digits);
    if (twin) return { error: `${twin.full_name} is already registered as ${twin.code}. Use "Add by Worker ID" instead.` };
  }

  const trade = text("trade", 60);
  if (trade) {
    const trades = await loadStudioList("worker_trade");
    if (trades.ready && !trades.names.some((item) => item.toLowerCase() === trade.toLowerCase())) {
      const current = workerId ? await admin.from("workers").select("trade").eq("id", workerId).maybeSingle() : null;
      if ((current?.data?.trade ?? "").trim().toLowerCase() !== trade.toLowerCase()) return { error: "Choose a trade from General settings." };
    }
  }
  const details = { full_name: name, trade, phone, engagement, agreed_days: agreedDays, joined_on: day("joinedOn") ?? today, nationality: text("nationality", 60), emergency_contact: text("emergency") };
  const saveCard = async (id: string) => {
    if (idLocked || !withCard) return null;
    let path = saved?.photo_path ?? null;
    if (photo) {
      const broken = await ensureBucket(admin);
      if (broken) return broken;
      const object = `ids/${id}/${crypto.randomUUID()}.jpg`;
      const stored = await admin.storage.from(bucket).upload(object, new Uint8Array(await photo.arrayBuffer()), { contentType: "image/jpeg", upsert: false });
      if (stored.error) return stored.error.message;
      path = object;
    }
    const { error } = await admin.from("worker_ids").upsert({ worker_id: id, emirates_id: emiratesId ?? saved?.emirates_id, expires_on: expiresOn, photo_path: path, saved_by: userId, saved_at: new Date().toISOString() });
    // No card photo is left behind: the new one when the save failed, the old one when it worked.
    const stale = error ? (photo ? path : null) : photo ? saved?.photo_path : null;
    if (stale) await admin.storage.from(bucket).remove([stale]);
    return error ? (/unique|duplicate/.test(error.message) ? "This Emirates ID already belongs to another worker." : error.message) : null;
  };
  if (workerId) {
    const { error } = await admin.from("workers").update(details).eq("id", workerId);
    const failed = error?.message ?? (await saveCard(workerId));
    if (failed) return { error: failed };
    revalidatePath("/attendance", "layout");
    return { error: null, workerId, note: null };
  }
  const made = await admin.from("workers").insert({ ...details, code: "", status: "active", created_by: userId }).select("id, code").single();
  if (made.error) return { error: made.error.message };
  // Nothing half-saved: a new worker whose Emirates ID or project did not save is taken out again.
  const undo = async (why: string) => {
    const card = await admin.from("worker_ids").select("photo_path").eq("worker_id", made.data.id).maybeSingle();
    if (card.data?.photo_path) await admin.storage.from(bucket).remove([card.data.photo_path]);
    await admin.from("workers").delete().eq("id", made.data.id);
    return { error: why };
  };
  const broken = await saveCard(made.data.id);
  if (broken) return undo(broken);
  const link = await admin.from("worker_projects").insert({ worker_id: made.data.id, project_id: projectId });
  if (link.error) return undo(link.error.message);
  revalidatePath("/attendance", "layout");
  return { error: null, workerId: made.data.id, note: withCard ? `Saved as ${made.data.code}. Now enrol their face.` : `Saved as ${made.data.code} without an Emirates ID. Enrol their face now: each worker needs one of the two.` };
}

// Same person, another project: nothing is registered or enrolled twice.
export async function joinWorker(formData: FormData) {
  const projectId = String(formData.get("projectId") ?? "");
  const access = await gate(projectId);
  if (access.error !== null) return { error: access.error, note: null };
  const code = String(formData.get("code") ?? "").trim().toUpperCase();
  if (!/^[A-Z0-9-]{3,20}$/.test(code)) return { error: "Type the Worker ID, like WRK-001.", note: null };
  const found = await access.admin.from("workers").select("id, full_name, code").eq("code", code).eq("status", "active").maybeSingle();
  if (!found.data) return { error: `No active worker has the ID ${code}.`, note: null };
  const { error } = await access.admin.from("worker_projects").upsert({ worker_id: found.data.id, project_id: projectId }, { onConflict: "worker_id,project_id", ignoreDuplicates: true });
  if (error) return { error: error.message, note: null };
  revalidatePath("/attendance", "layout");
  return { error: null, note: `${found.data.full_name} (${found.data.code}) is on this project.` };
}

export async function removeWorkerFace(formData: FormData) {
  const projectId = String(formData.get("projectId") ?? "");
  const workerId = String(formData.get("workerId") ?? "");
  const access = await gate(projectId);
  if (access.error !== null) return { error: access.error };
  if (!access.isAdmin) return { error: "Only an Owner / Admin can remove an enrolled face." };
  const { data, error } = await access.admin.from("worker_faces").delete().eq("worker_id", workerId).select("photo_path");
  if (error) return { error: error.message };
  const path = data?.[0]?.photo_path;
  if (path) await access.admin.storage.from(bucket).remove([path]);
  await access.admin.from("workers").update({ face_status: "not_enrolled" }).eq("id", workerId);
  await access.admin.from("worker_identity_log").insert({ worker_id: workerId, project_id: projectId, action: "removed", done_by: access.userId });
  revalidatePath(`/attendance/${projectId}/face`);
  return { error: null };
}

// The site circle is set by an Owner / Admin standing at the site, from the phone's own GPS fix.
export async function setSitePin(formData: FormData) {
  const projectId = String(formData.get("projectId") ?? "");
  const access = await gate(projectId);
  if (access.error !== null) return { error: access.error };
  if (!access.isAdmin) return { error: "Only an Owner / Admin can set the site location." };
  const fix = readFix(formData);
  if (!fix) return { error: "Location is off. Turn on location for this browser." };
  if (fix.accuracyM > 50) return { error: `Location is too rough (±${fix.accuracyM} m). Wait outside until it is under 50 m.` };
  const radius = Math.round(Number(formData.get("radius")));
  if (!Number.isFinite(radius) || radius < 30 || radius > 2000) return { error: "The site radius must be 30 to 2000 m." };
  const { error } = await access.admin.from("projects").update({ site_lat: fix.lat, site_lng: fix.lng, site_radius_m: radius }).eq("id", projectId);
  if (error) return { error: /site_lat/.test(error.message) ? "Apply database migration 0020_face_attendance.sql first." : error.message };
  revalidatePath(`/attendance/${projectId}/face`);
  return { error: null };
}
