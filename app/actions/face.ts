"use server";

import { randomInt } from "node:crypto";
import { revalidatePath } from "next/cache";
import { forgetReports } from "@/lib/reports";
import { loadStudioList } from "@/lib/studio-options";
import {
  averageDescriptor,
  bestMatch,
  livenessVerdict,
  matchFloor,
  minimumShiftMinutes,
  minutesOf,
  nextDirection,
  placeVerdict,
  similarity,
  uaeClock,
  validDescriptor,
  type Fix,
  type LiveProof,
} from "@/lib/face-rules";
import { idVerdict, readEmiratesId, readPhone } from "@/lib/worker-rules";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { loadStudioSession } from "@/lib/studio";

const bucket = "face-checks";
let bucketReady = false;
const needsMigration = "Apply database migration 0022_worker_register.sql first.";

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

function readFix(formData: FormData): Fix {
  const lat = Number(formData.get("lat"));
  const lng = Number(formData.get("lng"));
  const acc = Number(formData.get("acc"));
  if (!formData.get("lat") || !formData.get("lng")) return null;
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) return null;
  return { lat: Math.round(lat * 1e6) / 1e6, lng: Math.round(lng * 1e6) / 1e6, accuracyM: Number.isFinite(acc) && acc >= 0 ? Math.round(Math.min(acc, 99_999)) : 99_999 };
}

function readProof(formData: FormData): LiveProof {
  const score = (name: string) => {
    const value = Number(formData.get(name));
    return Number.isFinite(value) ? Math.max(0, Math.min(1, value)) : 0;
  };
  const fingers = Number(formData.get("fingers"));
  return { blinked: formData.get("blinked") === "1", fingers: Number.isInteger(fingers) ? fingers : -1, real: score("real"), live: score("live") };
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

function readPhoto(formData: FormData) {
  const photo = formData.get("photo");
  return photo instanceof File && photo.size > 0 && photo.size < 900_000 && photo.type === "image/jpeg" ? photo : null;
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
    .select("id, fingers");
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

// Step 1: the phone asks for a fresh challenge. The finger count is random and only valid for
// 90 seconds, so a recorded video of an earlier scan does not answer it.
export async function startFaceChallenge(projectId: string, purpose: "check" | "enrol") {
  const access = await gate(projectId);
  if (access.error !== null) return { error: access.error };
  const fingers = randomInt(1, 6);
  const { data, error } = await access.admin
    .from("face_challenges")
    .insert({ project_id: projectId, issued_to: access.userId, purpose: purpose === "enrol" ? "enrol" : "check", fingers, expires_at: new Date(Date.now() + 90_000).toISOString() })
    .select("id")
    .single();
  if (error) return { error: /face_challenges/.test(error.message) ? "Apply database migration 0020_face_attendance.sql first." : error.message };
  return { error: null, id: data.id as string, fingers };
}

export type ScanResult =
  | { ok: true; name: string; direction: "in" | "out"; time: string; distanceM: number | null }
  | { ok: false; error: string };

// Step 2: the scan. Everything that decides the outcome is checked here on the server: the
// challenge, the site circle, the clock (server time, UAE), the liveness answers and the face
// match against the workers enrolled on this project. Refused scans are kept as evidence too.
export async function submitFaceScan(formData: FormData): Promise<ScanResult> {
  const projectId = String(formData.get("projectId") ?? "");
  const access = await gate(projectId);
  if (access.error !== null) return { ok: false, error: access.error };
  const { admin, userId } = access;

  const challenge = await claimChallenge(admin, String(formData.get("challengeId") ?? ""), userId, projectId, "check");
  if (!challenge) return { ok: false, error: "This scan took too long or was already used. Start a new scan." };

  const now = new Date();
  const { date, time } = uaeClock(now);
  const fix = readFix(formData);
  const proof = readProof(formData);
  const descriptors = readDescriptors(formData);
  const photo = readPhoto(formData);

  const { data: project, error: projectError } = await admin.from("projects").select("site_lat, site_lng, site_radius_m").eq("id", projectId).single();
  if (projectError) return { ok: false, error: projectError.message };
  const place = placeVerdict({ lat: project.site_lat, lng: project.site_lng, radiusM: project.site_radius_m }, fix);

  let reason: string | null = place.reason ?? livenessVerdict(challenge.fingers, proof);
  if (!reason && !descriptors) reason = "No clear face was captured. Scan again.";
  // The face seen at the start of the challenge and at the end must be the same person, so one
  // worker cannot do the blink and fingers while another steps in for the match.
  if (!reason && descriptors && similarity(descriptors[0], descriptors[descriptors.length - 1]) < matchFloor) {
    reason = "The face changed during the scan. One person at a time, then scan again.";
  }

  let match = { workerId: null as string | null, score: 0, runnerUp: 0 };
  if (!reason && descriptors) {
    const linked = await admin.from("worker_projects").select("worker_id").eq("project_id", projectId);
    if (linked.error) return { ok: false, error: linked.error.message };
    const found = bestMatch(descriptors[0], await enrolledFaces(admin, (linked.data ?? []).map((row) => row.worker_id)));
    match = found;
    reason = found.reason;
  }

  // The Emirates ID shown must belong to the person whose face was matched.
  let idOk: boolean | null = null;
  if (!reason && match.workerId) {
    const card = await admin.from("worker_ids").select("emirates_id").eq("worker_id", match.workerId).maybeSingle();
    if (card.error) return { ok: false, error: /worker_ids/.test(card.error.message) ? needsMigration : card.error.message };
    reason = idVerdict(card.data?.emirates_id ?? null, String(formData.get("idDigits") ?? ""));
    idOk = reason === null;
  }

  let direction: "in" | "out" | null = null;
  let existing: { id: string; time_in: string | null; time_out: string | null; face_in_check: string | null } | null = null;
  let reportId: string | null = null;
  if (!reason && match.workerId) {
    const report = await admin.from("daily_reports").select("id, status").eq("project_id", projectId).eq("report_date", date).maybeSingle();
    if (report.error) return { ok: false, error: report.error.message };
    if (report.data && !["draft", "returned"].includes(report.data.status)) reason = "Today's attendance is already submitted. An Owner / Admin must reopen it.";
    reportId = report.data?.id ?? null;
    const row = await admin.from("attendance").select("id, time_in, time_out, face_in_check").eq("project_id", projectId).eq("worker_id", match.workerId).eq("work_date", date).maybeSingle();
    if (row.error) return { ok: false, error: row.error.message };
    existing = row.data;
    direction = nextDirection(existing ? { timeIn: existing.time_in, timeOut: existing.time_out } : null);
    if (!reason && !direction) reason = "This worker already has IN and OUT today.";
    if (!reason && direction === "out" && existing?.time_in) {
      const gap = (minutesOf(time) ?? 0) - (minutesOf(existing.time_in) ?? 0);
      if (gap < minimumShiftMinutes) reason = `This worker checked IN at ${existing.time_in.slice(0, 5)}. OUT is allowed ${minimumShiftMinutes} minutes after IN.`;
    }
  }

  let photoPath: string | null = null;
  if (photo && !(await ensureBucket(admin))) {
    const object = `${projectId}/${date}/${crypto.randomUUID()}.jpg`;
    const saved = await admin.storage.from(bucket).upload(object, new Uint8Array(await photo.arrayBuffer()), { contentType: "image/jpeg", upsert: false });
    if (!saved.error) photoPath = object;
  }

  const { data: check, error: checkError } = await admin
    .from("face_checks")
    .insert({
      project_id: projectId,
      worker_id: match.workerId,
      direction: reason ? null : direction,
      result: reason ? "refused" : "accepted",
      reason,
      checked_at: now.toISOString(),
      work_date: date,
      clock_time: time,
      lat: fix?.lat ?? null,
      lng: fix?.lng ?? null,
      accuracy_m: fix?.accuracyM ?? null,
      distance_m: place.distanceM,
      match_score: match.score || null,
      runner_up_score: match.runnerUp || null,
      live_score: proof.live,
      real_score: proof.real,
      id_ok: idOk,
      fingers: proof.fingers >= 0 ? proof.fingers : null,
      photo_path: photoPath,
      scanned_by: userId,
      challenge_id: challenge.id,
    })
    .select("id")
    .single();
  if (checkError) return { ok: false, error: checkError.message };
  if (reason || !match.workerId || !direction) return { ok: false, error: reason ?? "Scan again." };

  if (!reportId) {
    const created = await admin.from("daily_reports").insert({ project_id: projectId, report_date: date, status: "draft" }).select("id").single();
    if (created.error) {
      const again = await admin.from("daily_reports").select("id").eq("project_id", projectId).eq("report_date", date).maybeSingle();
      if (!again.data) return { ok: false, error: created.error.message };
      reportId = again.data.id;
    } else {
      reportId = created.data.id;
    }
  }

  const saved = existing
    ? await admin
        .from("attendance")
        .update(direction === "in" ? { status: "present", time_in: time, face_in_check: check.id } : { time_out: time, face_out_check: check.id })
        .eq("id", existing.id)
    : await admin.from("attendance").insert({
        daily_report_id: reportId,
        project_id: projectId,
        worker_id: match.workerId,
        work_date: date,
        status: "present",
        time_in: time,
        headcount: 1,
        wage_scope: "each",
        wage_type: "daily",
        wage_rate: 0,
        face_in_check: check.id,
      });
  if (saved.error) {
    await admin.from("face_checks").update({ result: "refused", reason: `Not saved: ${saved.error.message}` }).eq("id", check.id);
    return { ok: false, error: saved.error.message };
  }

  const { data: worker } = await admin.from("workers").select("full_name").eq("id", match.workerId).single();
  forgetReports();
  revalidatePath("/attendance", "layout");
  return { ok: true, name: worker?.full_name ?? "Worker", direction, time, distanceM: place.distanceM };
}

// Enrolment: three live captures of the worker's face (after the same blink + fingers challenge),
// averaged into one descriptor. A face that already belongs to another worker is refused, so one
// person cannot be enrolled as two workers. Replacing an enrolled face is Owner / Admin only.
export async function enrolWorkerFace(formData: FormData) {
  const projectId = String(formData.get("projectId") ?? "");
  const workerId = String(formData.get("workerId") ?? "");
  const access = await gate(projectId);
  if (access.error !== null) return { error: access.error };
  const { admin, userId, isAdmin } = access;
  if (formData.get("consent") !== "1") return { error: "The worker must agree to face check-in first." };

  const linked = await admin.from("worker_projects").select("worker_id").eq("project_id", projectId).eq("worker_id", workerId).maybeSingle();
  if (!linked.data) return { error: "That worker is not on this project." };
  const challenge = await claimChallenge(admin, String(formData.get("challengeId") ?? ""), userId, projectId, "enrol");
  if (!challenge) return { error: "This capture took too long. Start again." };
  const proofError = livenessVerdict(challenge.fingers, readProof(formData));
  if (proofError) return { error: proofError };
  const descriptors = readDescriptors(formData);
  if (!descriptors || descriptors.length < 3) return { error: "Three clear captures are needed. Start again." };
  // The three captures must be the same face, or someone swapped in front of the phone.
  for (let i = 1; i < descriptors.length; i += 1) {
    if (similarity(descriptors[0], descriptors[i]) < matchFloor) return { error: "The captures did not look like one person. Start again." };
  }
  const descriptor = averageDescriptor(descriptors);

  const current = await admin.from("worker_faces").select("worker_id").eq("worker_id", workerId).maybeSingle();
  if (current.data && !isAdmin) return { error: "This worker already has a face. Only an Owner / Admin can replace it." };
  const others = (await enrolledFaces(admin)).filter((item) => item.workerId !== workerId);
  const top = others
    .map((item) => ({ id: item.workerId, score: similarity(descriptor, item.descriptor) }))
    .sort((a, b) => b.score - a.score || (a.id < b.id ? -1 : 1))[0];
  if (top && top.score >= matchFloor) {
    const { data: twin } = await admin.from("workers").select("full_name, code").eq("id", top.id).single();
    return { error: `This face is already enrolled as ${twin ? `${twin.full_name} (${twin.code})` : "another worker"}. One person cannot be two workers.` };
  }

  let photoPath: string | null = null;
  const photo = readPhoto(formData);
  if (photo && !(await ensureBucket(admin))) {
    const object = `enrol/${workerId}/${crypto.randomUUID()}.jpg`;
    const saved = await admin.storage.from(bucket).upload(object, new Uint8Array(await photo.arrayBuffer()), { contentType: "image/jpeg", upsert: false });
    if (!saved.error) photoPath = object;
  }
  const { error } = await admin.from("worker_faces").upsert({ worker_id: workerId, descriptor, photo_path: photoPath, consent_at: new Date().toISOString(), enrolled_by: userId, enrolled_at: new Date().toISOString() });
  if (error) return { error: error.message };
  revalidatePath(`/attendance/${projectId}/face`);
  return { error: null };
}

// Adds a worker to the project, or updates their details. Freelance / contract, a contact number
// and the Emirates ID (number + card photo) are required, because check-in needs them. Once saved,
// the Emirates ID can only be changed by an Owner / Admin.
export async function saveWorker(formData: FormData): Promise<{ error: string } | { error: null; workerId: string; note: string | null }> {
  const projectId = String(formData.get("projectId") ?? "");
  const access = await gate(projectId);
  if (access.error !== null) return { error: access.error };
  const { admin, userId, isAdmin } = access;
  const text = (name: string, limit = 120) => String(formData.get(name) ?? "").trim().slice(0, limit) || null;
  const day = (name: string) => {
    const value = text(name);
    return value && /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(value)) ? value : null;
  };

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

  let saved: { emirates_id: string; photo_path: string | null } | null = null;
  if (workerId) {
    const linked = await admin.from("worker_projects").select("worker_id").eq("project_id", projectId).eq("worker_id", workerId).maybeSingle();
    if (!linked.data) return { error: "That worker is not on this project." };
    const card = await admin.from("worker_ids").select("emirates_id, photo_path").eq("worker_id", workerId).maybeSingle();
    if (card.error) return { error: /worker_ids/.test(card.error.message) ? needsMigration : card.error.message };
    saved = card.data;
  }

  const photo = readPhoto(formData);
  const idLocked = Boolean(saved) && !isAdmin;
  const typedId = idLocked ? null : text("emiratesId");
  const emiratesId = typedId ? readEmiratesId(typedId, Number(uaeClock(new Date()).date.slice(0, 4))) : null;
  if (typedId && !emiratesId) return { error: "The Emirates ID must be 15 digits, like 784-1990-1234567-1." };
  if (!saved && !emiratesId) return { error: "Type the worker's Emirates ID number." };
  if (!saved && !photo) return { error: "Take a photo of the Emirates ID card." };

  if (emiratesId) {
    const owner = await admin.from("worker_ids").select("worker_id, workers(full_name, code)").eq("emirates_id", emiratesId).maybeSingle();
    if (owner.error) return { error: /worker_ids/.test(owner.error.message) ? needsMigration : owner.error.message };
    if (owner.data && owner.data.worker_id !== workerId) {
      const twin = owner.data.workers as unknown as { full_name: string; code: string } | null;
      const label = twin ? `${twin.full_name} (${twin.code})` : "another worker";
      if (workerId) return { error: `This Emirates ID already belongs to ${label}.` };
      // Same person, new project: use the worker we already have instead of making a second one.
      const joined = await admin.from("worker_projects").upsert({ worker_id: owner.data.worker_id, project_id: projectId }, { onConflict: "worker_id,project_id", ignoreDuplicates: true });
      if (joined.error) return { error: joined.error.message };
      revalidatePath("/attendance", "layout");
      return { error: null, workerId: owner.data.worker_id, note: `This Emirates ID is already registered as ${label}. They are now on this project; their saved details were kept.` };
    }
  }

  const trade = text("trade", 60);
  if (trade) {
    const trades = await loadStudioList("worker_trade");
    const allowed = trades.names.some((item) => item.toLowerCase() === trade.toLowerCase());
    if (!allowed && trades.ready) {
      const current = workerId ? await admin.from("workers").select("trade").eq("id", workerId).maybeSingle() : null;
      const kept = (current?.data?.trade ?? "").trim().toLowerCase() === trade.toLowerCase();
      if (!kept) return { error: "Choose a trade from General settings." };
    }
  }

  const details = {
    full_name: name,
    trade,
    phone,
    engagement,
    agreed_days: agreedDays,
    joined_on: day("joinedOn") ?? uaeClock(new Date()).date,
    nationality: text("nationality", 60),
    emergency_contact: text("emergency"),
  };
  let id = workerId;
  if (id) {
    const { error } = await admin.from("workers").update(details).eq("id", id);
    if (error) return { error: /engagement|agreed_days/.test(error.message) ? needsMigration : error.message };
  } else {
    const made = await admin.from("workers").insert({ ...details, code: `SW-${crypto.randomUUID().slice(0, 8).toUpperCase()}`, status: "active", created_by: userId }).select("id").single();
    if (made.error) return { error: /engagement|agreed_days/.test(made.error.message) ? needsMigration : made.error.message };
    id = made.data.id as string;
  }

  let photoPath = saved?.photo_path ?? null;
  let failed: string | null = null;
  if (!idLocked) {
    if (photo) {
      failed = await ensureBucket(admin);
      if (!failed) {
        const object = `ids/${id}/${crypto.randomUUID()}.jpg`;
        const stored = await admin.storage.from(bucket).upload(object, new Uint8Array(await photo.arrayBuffer()), { contentType: "image/jpeg", upsert: false });
        if (stored.error) failed = stored.error.message;
        else photoPath = object;
      }
    }
    if (!failed) {
      const card = await admin.from("worker_ids").upsert({ worker_id: id, emirates_id: emiratesId ?? saved?.emirates_id, expires_on: day("idExpiry"), photo_path: photoPath, saved_by: userId, saved_at: new Date().toISOString() });
      failed = card.error?.message ?? null;
    }
  }
  if (!failed && !workerId) {
    const joined = await admin.from("worker_projects").insert({ worker_id: id, project_id: projectId });
    failed = joined.error?.message ?? null;
  }
  if (failed) {
    // Nothing half-saved: a new worker without an ID or project is taken out again.
    if (!workerId) await admin.from("workers").delete().eq("id", id);
    return { error: failed };
  }
  if (photo && saved?.photo_path && photoPath !== saved.photo_path) await admin.storage.from(bucket).remove([saved.photo_path]);
  revalidatePath("/attendance", "layout");
  return { error: null, workerId: id, note: null };
}

export async function removeWorkerFace(formData: FormData) {
  const projectId = String(formData.get("projectId") ?? "");
  const workerId = String(formData.get("workerId") ?? "");
  const access = await gate(projectId);
  if (access.error !== null) return { error: access.error };
  if (!access.isAdmin) return { error: "Only an Owner / Admin can remove an enrolled face." };
  const { data } = await access.admin.from("worker_faces").delete().eq("worker_id", workerId).select("photo_path");
  const path = data?.[0]?.photo_path;
  if (path) await access.admin.storage.from(bucket).remove([path]);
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
