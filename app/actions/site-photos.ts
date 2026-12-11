"use server";

import { after } from "next/server";
import { encodeSitePhotoNote, sitePhotoBucket, sitePhotoPrefix, thumbPathOf } from "@/lib/site-photos";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { lookupPlace, type Place } from "@/lib/place";
import { loadStudioSession } from "@/lib/studio";

let bucketReady = false;

// The shutter moment, in UAE time. The phone sends the moment itself (not a typed date), so the
// stamp cannot be back-dated by editing a field. A wrong phone clock is still possible; a moment
// more than 7 days old or 10 minutes in the future is refused.
function uaeMoment(capturedAt: number) {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Dubai", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" })
      .formatToParts(new Date(capturedAt))
      .map((part) => [part.type, part.value]),
  );
  return { date: `${parts.year}-${parts.month}-${parts.day}`, time: `${parts.hour}:${parts.minute}` };
}

function readFix(formData: FormData) {
  const lat = Number(formData.get("lat"));
  const lng = Number(formData.get("lng"));
  const acc = Number(formData.get("acc"));
  if (formData.get("gps") !== "fix" || !formData.get("lat") || !formData.get("lng")) return { gps: "none" as const };
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) return { gps: "none" as const };
  return {
    gps: "fix" as const,
    lat: Math.round(lat * 1e6) / 1e6,
    lng: Math.round(lng * 1e6) / 1e6,
    ...(Number.isFinite(acc) && acc >= 0 ? { acc: Math.round(Math.min(acc, 99999)) } : {}),
  };
}

// The street address stamped on the photo comes from the server lookup (lib/place.ts) and is sent
// back with the photo; it is a label only, so it is cleaned and cut to length here.
function readPlace(formData: FormData) {
  const tidy = (value: FormDataEntryValue | null) => String(value ?? "").replace(/[\u0000-\u001f]/g, " ").replace(/\s+/g, " ").trim().slice(0, 160);
  const place = tidy(formData.get("place"));
  const street = tidy(formData.get("street"));
  return { ...(place ? { place } : {}), ...(street ? { street } : {}) };
}

// The address for the photo stamp, looked up on the server so the phone never calls an outside
// service and the lookup is shared and limited to one a second. Signed-in staff only.
export async function findPlace(lat: number, lng: number): Promise<Place | null> {
  const session = await loadStudioSession();
  if (!session.signedIn || session.role === "client_rep") return null;
  return lookupPlace(Number(lat), Number(lng));
}

// Removing the picture files is retried: a dropped call would otherwise leave them in storage
// with no record pointing at them.
async function removeFiles(admin: NonNullable<ReturnType<typeof createAdminClient>>, object: string) {
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const result = await admin.storage.from(sitePhotoBucket).remove([object, thumbPathOf(object)]).catch((error: Error) => ({ error }));
    if (!result.error) return;
    await new Promise((resolve) => setTimeout(resolve, 400 * (attempt + 1)));
  }
  console.error(`site photo files not removed: ${object}`);
}

async function ensureBucket(admin: NonNullable<ReturnType<typeof createAdminClient>>) {
  if (bucketReady) return null;
  const found = await admin.storage.getBucket(sitePhotoBucket);
  if (!found.data) {
    const made = await admin.storage.createBucket(sitePhotoBucket, { public: false, fileSizeLimit: "4MB", allowedMimeTypes: ["image/jpeg"] });
    if (made.error && !/already exists/i.test(made.error.message)) return made.error.message;
  }
  bucketReady = true;
  return null;
}

// One photo per call: the phone shrinks each picture first (about 1600 px) and makes a small
// preview, so a save stays far below the 4 MB limit even on a weak signal.
export async function saveSitePhoto(formData: FormData) {
  const session = await loadStudioSession();
  if (!session.signedIn) return { error: "Sign in is required. Nothing was saved." };
  if (session.role === "client_rep") return { error: "This account cannot add site photos." };
  const supabase = await createClient();
  const admin = createAdminClient();
  if (!supabase || !admin) return { error: "Supabase is not connected. Nothing was saved." };

  const projectId = String(formData.get("projectId") ?? "");
  const description = String(formData.get("description") ?? "").trim();
  const stage = String(formData.get("stage") ?? "").trim();
  const zone = String(formData.get("zone") ?? "").trim();
  const capturedAt = Number(formData.get("capturedAt"));
  const photo = formData.get("photo");
  const thumb = formData.get("thumb");
  if (!projectId || !description || !stage || !zone) {
    return { error: "Enter the zone, the stage and a description." };
  }
  const now = Date.now();
  if (!Number.isFinite(capturedAt) || capturedAt < now - 7 * 86_400_000 || capturedAt > now + 600_000) {
    return { error: "This phone's date or time is wrong. Set it to automatic and take the photo again." };
  }
  const { date, time } = uaeMoment(capturedAt);
  const fix = readFix(formData);
  const place = fix.gps === "fix" ? readPlace(formData) : {};
  if (!(photo instanceof File) || photo.size === 0 || photo.type !== "image/jpeg" || photo.size > 3_500_000) {
    return { error: "That photo could not be prepared. Choose it again." };
  }
  const bucketError = await ensureBucket(admin);
  if (bucketError) return { error: bucketError };

  const id = crypto.randomUUID();
  const object = `${projectId}/${date}/${id}.jpg`;
  // The record goes in first, with the person's own rights: if they may not add files to this
  // project, the database refuses here and nothing is uploaded.
  const { data: document, error: documentError } = await supabase
    .from("documents")
    .insert({ project_id: projectId, category: "photographs", title: description.slice(0, 300), current_path: sitePhotoPrefix + object, created_by: session.userId })
    .select("id")
    .single();
  if (documentError) {
    return { error: /row-level security/i.test(documentError.message) ? "You cannot add photos to this project." : documentError.message };
  }
  const undo = async () => {
    await supabase.from("documents").delete().eq("id", document.id);
    await removeFiles(admin, object);
  };
  const { error: versionError } = await supabase.from("document_versions").insert({
    document_id: document.id,
    version_number: 1,
    file_path: sitePhotoPrefix + object,
    file_name: photo.name || `${id}.jpg`,
    note: encodeSitePhotoNote({ date, time, stage: stage.slice(0, 80), zone: zone.slice(0, 80), ...fix, ...place }),
    uploaded_by: session.userId,
  });
  if (versionError) {
    await undo();
    return { error: versionError.message };
  }
  const storage = admin.storage.from(sitePhotoBucket);
  const saved = await storage.upload(object, new Uint8Array(await photo.arrayBuffer()), { contentType: "image/jpeg", upsert: false });
  if (saved.error) {
    await undo();
    return { error: `The photo did not upload: ${saved.error.message}` };
  }
  if (thumb instanceof File && thumb.size > 0 && thumb.size < 600_000 && thumb.type === "image/jpeg") {
    await storage.upload(thumbPathOf(object), new Uint8Array(await thumb.arrayBuffer()), { contentType: "image/jpeg", upsert: false });
  }
  // No page refresh here: the phone saves photos one by one and refreshes the list once at the end.
  return { error: null };
}

export async function deleteSitePhoto(formData: FormData) {
  const session = await loadStudioSession();
  if (!session.signedIn) return { error: "Sign in is required." };
  const supabase = await createClient();
  const admin = createAdminClient();
  if (!supabase || !admin) return { error: "Supabase is not connected." };
  const id = String(formData.get("id") ?? "");
  const projectId = String(formData.get("projectId") ?? "");
  const { data: row } = await supabase.from("documents").select("current_path").eq("id", id).eq("project_id", projectId).maybeSingle();
  if (!row || !String(row.current_path).startsWith(sitePhotoPrefix)) return { error: "That photo was not found." };
  // Deleted with the person's own rights first; the picture is removed only once that worked.
  const { data: gone, error } = await supabase.from("documents").delete().eq("id", id).select("id");
  if (error) return { error: error.message };
  if (!gone || gone.length === 0) return { error: "You cannot remove photos from this project." };
  const object = String(row.current_path).slice(sitePhotoPrefix.length);
  // The record is gone, so the photo has left the app; the picture files are cleared after the
  // reply, so the phone does not wait for storage.
  after(() => removeFiles(admin, object));
  return { error: null };
}
