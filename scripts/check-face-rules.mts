// Unit checks for lib/face-rules.ts. Run: node scripts/check-face-rules.mts
import { averageDescriptor, bestMatch, challengeSteps, descriptorLength, livenessVerdict, matchFloor, metresBetween, nextDirection, placeVerdict, similarity, uaeClock, validDescriptor, workerVerdict } from "../lib/face-rules.ts";
import { parseCsv } from "../lib/csv.ts";
import { datedName, nameFromHeader, nameHeader } from "../lib/file-name.ts";
import { attendanceLabel, daysLabel, faceStatusLabel, readEmiratesId, readPhone, showEmiratesId } from "../lib/worker-rules.ts";

let passed = 0;
function check(name: string, ok: boolean) {
  if (!ok) throw new Error(`FAIL ${name}`);
  passed += 1;
  console.log(`ok ${name}`);
}

// Deterministic pseudo-descriptors (no Math.random) from a seeded LCG, scaled to length 12
// (real faceres codes measured 9.6-13.3 on the library sample faces, 2026-12-15).
// These test the LOGIC only; the real faceres scale and the 0.55 floor are calibrated on real
// faces separately (see the honest limits in regal8-kb).
const scale = 12;
function face(seed: number) {
  let state = seed >>> 0;
  const out: number[] = [];
  for (let i = 0; i < descriptorLength; i += 1) {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    out.push(state / 2 ** 32 - 0.5);
  }
  const norm = Math.sqrt(out.reduce((sum, value) => sum + value * value, 0));
  return out.map((value) => (value / norm) * scale);
}
function nudge(base: number[], seed: number, amount: number) {
  const noise = face(seed);
  return base.map((value, i) => value + noise[i] * amount);
}

const ravi = face(1);
const arun = face(2);
check("same face scores 1", similarity(ravi, ravi) === 1);
check("similarity is symmetric", similarity(ravi, arun) === similarity(arun, ravi));
check("different faces score below the floor", similarity(ravi, arun) < matchFloor);
check("a slightly changed capture still matches", similarity(ravi, nudge(ravi, 9, 0.15)) >= matchFloor);
check("length mismatch scores 0", similarity(ravi, ravi.slice(1)) === 0);
check("descriptor validator rejects short arrays", !validDescriptor(ravi.slice(1)) && validDescriptor(ravi));
check("descriptor validator rejects NaN", !validDescriptor([...ravi.slice(1), Number.NaN]));

const enrolled = [{ workerId: "b-arun", descriptor: arun }, { workerId: "a-ravi", descriptor: ravi }];
const hit = bestMatch(nudge(ravi, 5, 0.15), enrolled);
check("best match finds Ravi", hit.workerId === "a-ravi" && hit.reason === null);
check("stranger is refused", bestMatch(face(3), enrolled).workerId === null);
check("empty roster is refused", bestMatch(ravi, []).workerId === null);
const twins = [{ workerId: "x", descriptor: ravi }, { workerId: "y", descriptor: nudge(ravi, 7, 0.01) }];
const close = bestMatch(ravi, twins);
check("look-alikes inside the margin are refused", close.workerId === null && /two workers/.test(close.reason ?? ""));
check("order of the roster does not change the answer", bestMatch(nudge(ravi, 5, 0.15), [...enrolled].reverse()).workerId === "a-ravi");
check("average of one capture is the capture", similarity(averageDescriptor([ravi]), ravi) === 1);

// Dubai Marina to Burj Khalifa is about 14.5 km.
const km = metresBetween(25.0805, 55.1403, 25.1972, 55.2744);
check("great-circle distance is sane", km > 18_000 && km < 19_000);
const site = { lat: 25.2, lng: 55.27, radiusM: 150 };
check("inside the circle passes", placeVerdict(site, { lat: 25.2005, lng: 55.27, accuracyM: 15 }).ok);
check("outside the circle is refused", !placeVerdict(site, { lat: 25.203, lng: 55.27, accuracyM: 15 }).ok);
check("rough GPS is refused", !placeVerdict(site, { lat: 25.2, lng: 55.27, accuracyM: 250 }).ok);
check("no GPS is refused", !placeVerdict(site, null).ok);
check("no site pin is refused", !placeVerdict({ lat: null, lng: null, radiusM: 150 }, { lat: 25.2, lng: 55.27, accuracyM: 5 }).ok);

// Random movements: every possible roll of the dice gives a valid, varied challenge.
const seen = new Set<string>();
for (let a = 0; a < 2; a += 1) for (let b = 0; b < 3; b += 1) for (let c = 0; c < 3; c += 1) for (let d = 0; d < 2; d += 1) {
  const rolls = [a, b, c, d];
  const steps = challengeSteps(() => rolls.shift() ?? 0);
  if (steps.length !== 3 || new Set(steps).size !== 3 || !steps.includes("blink") || !(steps.includes("left") || steps.includes("right"))) throw new Error(`FAIL bad challenge ${steps}`);
  seen.add(steps.join());
}
check("challenges: 3 different moves, blink and a turn always in, 30 orders", seen.size === 30);
const asked = ["left", "blink", "up"];
const good = { steps: asked, real: 0.9, live: 0.9 };
check("full proof passes", livenessVerdict(asked, good) === null);
check("wrong order is refused", livenessVerdict(asked, { ...good, steps: ["blink", "left", "up"] }) !== null);
check("a missing movement is refused", livenessVerdict(asked, { ...good, steps: ["left", "blink"] }) !== null);
check("an empty challenge never passes", livenessVerdict([], { ...good, steps: [] }) !== null);
check("photo (low anti-spoof) is refused", livenessVerdict(asked, { ...good, real: 0.2 }) !== null);
check("low liveness is refused", livenessVerdict(asked, { ...good, live: 0.1 }) !== null);

check("chosen worker verified", workerVerdict(nudge(ravi, 5, 0.15), "a-ravi", enrolled).outcome === "verified");
check("another worker's face is a mismatch", workerVerdict(arun, "a-ravi", enrolled).outcome === "face_mismatch");
check("a stranger is a mismatch", workerVerdict(face(3), "a-ravi", enrolled).outcome === "face_mismatch");
check("look-alikes are inconclusive", workerVerdict(ravi, "x", twins).outcome === "inconclusive");
check("a worker without a face is blocked", workerVerdict(ravi, "none", enrolled).outcome === "blocked");

check("first scan is IN", nextDirection(null) === "in");
check("second scan is OUT", nextDirection({ timeIn: "07:58", timeOut: null }) === "out");
check("third scan is refused", nextDirection({ timeIn: "07:58", timeOut: "17:02" }) === null);
check("manual line without IN gets IN", nextDirection({ timeIn: null, timeOut: null }) === "in");

const late = uaeClock(new Date("2026-12-14T20:30:00Z"));
check("UAE clock crosses midnight (UTC+4)", late.date === "2026-12-15" && late.time === "00:30");

// Worker register.
check("Emirates ID with dashes is read", readEmiratesId("784-1990-1234567-1", 2026) === "784199012345671");
check("Emirates ID prints back the same", showEmiratesId("784199012345671") === "784-1990-1234567-1");
check("wrong country code is refused", readEmiratesId("785-1990-1234567-1", 2026) === null);
check("14 digits is refused", readEmiratesId("78419901234567", 2026) === null);
check("a birth year in the future is refused", readEmiratesId("784-2090-1234567-1", 2026) === null);
check("phone with spaces is read", readPhone("+971 50 123 4567") === "+971 50 123 4567");
check("letters are not a phone", readPhone("call Ravi") === null);
check("labels", faceStatusLabel("failed") === "Enrolment failed" && attendanceLabel("sick_leave") === "Sick leave");
check("days against agreed days", daysLabel(12, 30) === "12 of 30 days" && daysLabel(1, null) === "1 day");

const far = placeVerdict({ lat: 11.6, lng: 79.5, radiusM: 150 }, { lat: 25.4, lng: 55.6, accuracyM: 7 });
check("a site saved in another country says so in km", !far.ok && /^This phone is [\d,]+ km from the site location saved/.test(far.reason ?? ""));
check("an export reads back with commas, quotes, line breaks and the Excel mark", JSON.stringify(parseCsv('\uFEFFName,Note\r\n"Ali, Omar","said ""ok""\nthen left"\r\nRavi,')) === JSON.stringify([["Name", "Note"], ["Ali, Omar", 'said "ok"\nthen left'], ["Ravi", ""]]));

check("a file name is the date, then the title", datedName("2026-12-16", "Attendance P3", ".csv") === "2026-12-16 Attendance P3.csv" && datedName("2026-12-16", "Attendance ", ".csv") === "2026-12-16 Attendance.csv" && datedName("2026-12-16", 'Bill 12/05: "A"') === "2026-12-16 Bill 12-05- -A-");
for (const name of ["2026-12-16 Attendance P3.csv", "2026-12-16 \u0645\u0648\u0642\u0639 (1)'s 50%.pdf"]) {
  check(`a file name survives its header: ${name.length}`, nameFromHeader(nameHeader(name)) === name && /^[\x20-\x7e]+$/.test(nameHeader(name)));
}

console.log(`face rules checks: ${passed} passed`);
