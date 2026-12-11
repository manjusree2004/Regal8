import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

// Everyday site photos (8 Dec, Manjusree: "site images for each project, daily: description,
// date, time and stage").
//
// Where they live, without a new table:
// - the picture and a small preview go to the private storage bucket "site-photos"
//   (<project>/<date>/<id>.jpg and <id>-thumb.jpg). Project files keep their bytes inside the
//   database row; a photo a day per project would fill the free database, so photos do not.
// - the record is a project document (category "photographs") whose current_path starts with
//   "site-photos/". Its title is the description and its first version's note holds the date,
//   time and stage. Documents already carry the right rules: admins and project members who
//   may upload or edit can add and remove; project members can see.
// The Files tab, Resources and the dashboard count skip these rows (sitePhotoPrefix).
export const sitePhotoBucket = "site-photos";
export const sitePhotoPrefix = "site-photos/";

export const stageSuggestions = [
  "Site preparation",
  "Excavation",
  "Foundation",
  "Structure",
  "Blockwork",
  "MEP rough-in",
  "Plastering",
  "Waterproofing",
  "Tiling",
  "Ceiling",
  "Painting",
  "Joinery",
  "Fit-out",
  "Finishing",
  "Snagging",
  "Handover",
];

// Phase 2 "smart site capture" adds where the photo was taken: the zone of the site typed by the
// person, and the phone's GPS fix at the moment of the shutter (lat/lng in degrees, acc = metres).
// gps "none" = the phone gave no position (indoors, under concrete, or location refused).
// Photos saved before the in-app camera have none of these fields.
export type SitePhotoNote = {
  kind: "site-photo";
  date: string;
  time: string;
  stage: string;
  zone?: string;
  gps?: "fix" | "none";
  lat?: number;
  lng?: number;
  acc?: number;
  // Street address from OpenStreetMap at the moment of saving (lib/place.ts): place = area, city,
  // country; street = road, area, city. Missing when the lookup failed or there was no GPS.
  place?: string;
  street?: string;
};

export type SitePhoto = {
  id: string;
  description: string;
  date: string;
  time: string;
  stage: string;
  zone: string;
  gps: "fix" | "none" | null;
  lat: number | null;
  lng: number | null;
  accuracy: number | null;
  place: string;
  street: string;
  by: string | null;
  fullUrl: string | null;
  thumbUrl: string | null;
};

export function encodeSitePhotoNote(note: Omit<SitePhotoNote, "kind">) {
  return JSON.stringify({ kind: "site-photo", ...note });
}

function readNote(note: string | null | undefined, fallbackDate: string): SitePhotoNote {
  try {
    const value = JSON.parse(note ?? "");
    if (value && value.kind === "site-photo") {
      const note: SitePhotoNote = { kind: "site-photo", date: String(value.date || fallbackDate), time: String(value.time || ""), stage: String(value.stage || "") };
      if (value.zone) note.zone = String(value.zone);
      if (value.gps === "none") note.gps = "none";
      if (value.gps === "fix" && Number.isFinite(value.lat) && Number.isFinite(value.lng)) {
        note.gps = "fix";
        note.lat = Number(value.lat);
        note.lng = Number(value.lng);
        if (Number.isFinite(value.acc)) note.acc = Number(value.acc);
        if (value.place) note.place = String(value.place);
        if (value.street) note.street = String(value.street);
      }
      return note;
    }
  } catch {}
  return { kind: "site-photo", date: fallbackDate, time: "", stage: "" };
}

export function thumbPathOf(objectPath: string) {
  return objectPath.replace(/\.jpg$/, "-thumb.jpg");
}

/** The newest photos of a project, grouped by day (newest day first, latest time first). */
export async function loadSitePhotos(projectId: string, limit = 150) {
  const supabase = await createClient();
  if (!supabase) return { error: "Supabase is not connected.", days: [] as { date: string; photos: SitePhoto[] }[], lastStage: "", lastZone: "", zones: [] as string[] };
  // Read with the person's own rights: rows they may not see never come back.
  const { data, error } = await supabase
    .from("documents")
    .select("id, title, current_path, created_at, document_versions(note, uploaded_by)")
    .eq("project_id", projectId)
    .eq("archived", false)
    .like("current_path", `${sitePhotoPrefix}%`)
    .order("created_at", { ascending: false })
    .limit(limit);
  if (error) return { error: error.message, days: [], lastStage: "", lastZone: "", zones: [] as string[] };

  const rows = (data ?? []).map((row) => {
    const version = (Array.isArray(row.document_versions) ? row.document_versions[0] : row.document_versions) as { note: string | null; uploaded_by: string | null } | undefined;
    const note = readNote(version?.note, String(row.created_at).slice(0, 10));
    return { row, note, by: version?.uploaded_by ?? null, object: String(row.current_path).slice(sitePhotoPrefix.length) };
  });

  // Links are signed only for rows the person could read above, and last one hour.
  const admin = createAdminClient();
  const urls = new Map<string, string>();
  if (admin && rows.length > 0) {
    const paths = rows.flatMap((item) => [item.object, thumbPathOf(item.object)]);
    const signed = await admin.storage.from(sitePhotoBucket).createSignedUrls(paths, 3600);
    for (const entry of signed.data ?? []) if (entry.path && entry.signedUrl) urls.set(entry.path, entry.signedUrl);
  }
  const people = new Map<string, string>();
  const ids = [...new Set(rows.map((item) => item.by).filter(Boolean))] as string[];
  if (ids.length > 0) {
    const { data: profiles } = await supabase.from("profiles").select("id, full_name").in("id", ids);
    for (const person of profiles ?? []) people.set(person.id, person.full_name);
  }

  const photos: SitePhoto[] = rows.map((item) => ({
    id: item.row.id,
    description: item.row.title,
    date: item.note.date,
    time: item.note.time,
    stage: item.note.stage,
    zone: item.note.zone ?? "",
    gps: item.note.gps ?? null,
    lat: item.note.lat ?? null,
    lng: item.note.lng ?? null,
    accuracy: item.note.acc ?? null,
    place: item.note.place ?? "",
    street: item.note.street ?? "",
    by: item.by ? people.get(item.by) ?? null : null,
    fullUrl: urls.get(item.object) ?? null,
    thumbUrl: urls.get(thumbPathOf(item.object)) ?? urls.get(item.object) ?? null,
  }));
  photos.sort((a, b) => (b.date + b.time).localeCompare(a.date + a.time));
  const days: { date: string; photos: SitePhoto[] }[] = [];
  for (const photo of photos) {
    const last = days[days.length - 1];
    if (last && last.date === photo.date) last.photos.push(photo);
    else days.push({ date: photo.date, photos: [photo] });
  }
  const zones = [...new Set(photos.map((photo) => photo.zone).filter(Boolean))].slice(0, 30);
  return { error: null as string | null, days, lastStage: photos[0]?.stage ?? "", lastZone: photos[0]?.zone ?? "", zones };
}
