// Pure rules for face IN / OUT. No imports, so they run in the server action and in the node check
// (scripts/check-face-rules.mts) unchanged.

// Face descriptor length from the "faceres" model.
export const descriptorLength = 1024;

// A face counts as the same person at similarity >= matchFloor, and the best worker must beat the
// next one by matchMargin (two look-alike workers on one site must not be confused). The library's
// own guide is "above 0.5 can be considered a match"; 0.55 is stricter. NOT yet tuned on real site
// photos: measure on enrolled workers before relying on it.
export const matchFloor = 0.55;
export const matchMargin = 0.08;

// Anti-spoof ("is this a real face, not a photo") and liveness model scores, 0..1.
export const realFloor = 0.5;
export const liveFloor = 0.5;

// GPS: a fix worse than this cannot prove the phone is on the site.
export const worstAccuracyM = 100;

// The library's similarity: Euclidean distance scaled by 25, square-rooted, mapped from 0.2..0.8
// to 0..1 and clamped (vladmandic/human src/face/match.ts, MIT).
export function similarity(a: readonly number[], b: readonly number[]) {
  if (a.length === 0 || a.length !== b.length) return 0;
  let sum = 0;
  for (let i = 0; i < a.length; i += 1) {
    const diff = a[i] - b[i];
    sum += diff * diff;
  }
  const dist = Math.round(100 * 25 * sum) / 100;
  if (dist === 0) return 1;
  const norm = (1 - Math.sqrt(dist) / 100 - 0.2) / (0.8 - 0.2);
  return Math.round(100 * Math.max(Math.min(norm, 1), 0)) / 100;
}

export function validDescriptor(value: unknown): value is number[] {
  return Array.isArray(value) && value.length === descriptorLength && value.every((item) => typeof item === "number" && Number.isFinite(item) && Math.abs(item) < 10);
}

// Mean of several captures of one face, taken at enrolment.
export function averageDescriptor(list: readonly (readonly number[])[]) {
  const out = new Array<number>(descriptorLength).fill(0);
  for (const item of list) for (let i = 0; i < descriptorLength; i += 1) out[i] += item[i] / list.length;
  return out.map((value) => Math.round(value * 1e6) / 1e6);
}

export type Enrolled = { workerId: string; descriptor: readonly number[] };

// Best worker for a live face. Ties are broken by worker id so the answer never depends on row order.
export function bestMatch(live: readonly number[], enrolled: readonly Enrolled[]) {
  const scored = enrolled
    .map((item) => ({ workerId: item.workerId, score: similarity(live, item.descriptor) }))
    .sort((x, y) => y.score - x.score || (x.workerId < y.workerId ? -1 : 1));
  const top = scored[0] ?? null;
  const runnerUp = scored[1]?.score ?? 0;
  if (!top || top.score < matchFloor) return { workerId: null, score: top?.score ?? 0, runnerUp, reason: "Face not recognised. Enrol this worker first, or scan again in better light." };
  if (top.score - runnerUp < matchMargin) return { workerId: null, score: top.score, runnerUp, reason: "Face is too close to two workers. Scan again, facing the phone." };
  return { workerId: top.workerId, score: top.score, runnerUp, reason: null };
}

// Great-circle distance in metres.
export function metresBetween(lat1: number, lng1: number, lat2: number, lng2: number) {
  const rad = Math.PI / 180;
  const dLat = (lat2 - lat1) * rad;
  const dLng = (lng2 - lng1) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(lat1 * rad) * Math.cos(lat2 * rad) * Math.sin(dLng / 2) ** 2;
  return Math.round(2 * 6_371_000 * Math.asin(Math.min(1, Math.sqrt(h))));
}

export type Site = { lat: number | null; lng: number | null; radiusM: number };
export type Fix = { lat: number; lng: number; accuracyM: number } | null;

// Kilometres away usually means the site location was saved in the wrong place, not a worker off site.
function farReason(distanceM: number, radiusM: number) {
  if (distanceM < 5000) return `This phone is ${distanceM} m from the site; the limit is ${radiusM} m.`;
  return `This phone is ${Math.round(distanceM / 1000).toLocaleString("en-US")} km from the site location saved for this project. If you are at the site, an Owner / Admin must stand here and save it again under Site.`;
}

// Inside the site circle. The GPS error is NOT added to the radius: a phone must show it is on site.
export function placeVerdict(site: Site, fix: Fix) {
  if (site.lat === null || site.lng === null) return { ok: false, distanceM: null, reason: "This project has no site location yet. An Owner / Admin sets it on this screen, standing at the site." };
  if (!fix) return { ok: false, distanceM: null, reason: "Location is off. Turn on location for this browser and scan again." };
  if (fix.accuracyM > worstAccuracyM) return { ok: false, distanceM: null, reason: `Location is too rough (±${fix.accuracyM} m). Step outside or wait a few seconds, then scan again.` };
  const distanceM = metresBetween(site.lat, site.lng, fix.lat, fix.lng);
  if (distanceM > site.radiusM) return { ok: false, distanceM, reason: farReason(distanceM, site.radiusM) };
  return { ok: true, distanceM, reason: null };
}

// Movements the phone can ask for. Blink is always one of them; the order is random every time.
export const moves = ["blink", "left", "right", "up", "down"] as const;
export type Move = (typeof moves)[number];
export const moveLabel: Record<Move, string> = { blink: "Blink slowly", left: "Turn left", right: "Turn right", up: "Look up", down: "Look down" };

// pick(n) returns a whole number from 0 to n - 1; the server passes a secure random one.
export function challengeSteps(pick: (n: number) => number): Move[] {
  const side: Move = pick(2) === 0 ? "left" : "right";
  const rest = moves.filter((move) => move !== "blink" && move !== side);
  const steps: Move[] = ["blink", side, rest[pick(rest.length)]];
  for (let i = steps.length - 1; i > 0; i -= 1) {
    const j = pick(i + 1);
    [steps[i], steps[j]] = [steps[j], steps[i]];
  }
  return steps;
}

export type LiveProof = { steps: string[]; real: number; live: number };
export type Outcome = "verified" | "liveness_failed" | "face_mismatch" | "inconclusive" | "location" | "blocked";

export function livenessVerdict(asked: readonly string[], proof: LiveProof) {
  if (asked.length === 0 || proof.steps.join() !== asked.join()) return "The movements were not completed in order. Scan again.";
  if (!(proof.real >= realFloor)) return "This looks like a photo or a screen, not a person. Scan the worker in person.";
  if (!(proof.live >= liveFloor)) return "The face did not pass the live-person check. Scan again, facing the phone.";
  return null;
}

// The chosen worker must be the best match on the project, by the same margin as everyone else.
export function workerVerdict(live: readonly number[], workerId: string, enrolled: readonly Enrolled[]): { outcome: Outcome; score: number; runnerUp: number; reason: string | null } {
  const own = enrolled.find((item) => item.workerId === workerId);
  if (!own) return { outcome: "blocked", score: 0, runnerUp: 0, reason: "This worker's face is not enrolled yet." };
  const score = similarity(live, own.descriptor);
  const runnerUp = enrolled.filter((item) => item.workerId !== workerId).reduce((top, item) => Math.max(top, similarity(live, item.descriptor)), 0);
  if (score < matchFloor || runnerUp > score) return { outcome: "face_mismatch", score, runnerUp, reason: "This face does not match the chosen worker." };
  if (score - runnerUp < matchMargin) return { outcome: "inconclusive", score, runnerUp, reason: "Face is too close to two workers. Scan again, facing the phone in better light." };
  return { outcome: "verified", score, runnerUp, reason: null };
}

// IN if the worker has no IN today; OUT if they have an IN and no OUT; otherwise refuse
// (one IN and one OUT a day, the attendance sheet holds one line per worker per day).
export function nextDirection(row: { timeIn: string | null; timeOut: string | null } | null) {
  if (!row || !row.timeIn) return "in" as const;
  if (!row.timeOut) return "out" as const;
  return null;
}

// Minimum gap between IN and OUT so a double scan does not close the day at once.
export const minimumShiftMinutes = 10;

export function uaeClock(at: Date) {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Dubai", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" })
      .formatToParts(at)
      .map((part) => [part.type, part.value]),
  );
  return { date: `${parts.year}-${parts.month}-${parts.day}`, time: `${parts.hour}:${parts.minute}` };
}

export function minutesOf(clock: string) {
  const match = /^(\d{2}):(\d{2})/.exec(clock);
  return match ? Number(match[1]) * 60 + Number(match[2]) : null;
}
