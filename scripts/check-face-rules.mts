// Unit checks for lib/face-rules.ts. Run: node scripts/check-face-rules.mts
import { averageDescriptor, bestMatch, descriptorLength, livenessVerdict, matchFloor, metresBetween, nextDirection, placeVerdict, similarity, uaeClock, validDescriptor } from "../lib/face-rules.ts";
import { daysLabel, idVerdict, readEmiratesId, readPhone, showEmiratesId } from "../lib/worker-rules.ts";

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

const good = { blinked: true, fingers: 3, real: 0.9, live: 0.9 };
check("full proof passes", livenessVerdict(3, good) === null);
check("no blink is refused", livenessVerdict(3, { ...good, blinked: false }) !== null);
check("wrong finger count is refused", livenessVerdict(2, good) !== null);
check("photo (low anti-spoof) is refused", livenessVerdict(3, { ...good, real: 0.2 }) !== null);
check("low liveness is refused", livenessVerdict(3, { ...good, live: 0.1 }) !== null);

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
check("right card passes", idVerdict("784199012345671", "5671") === null);
check("another person's card is refused", /does not belong/.test(idVerdict("784199012345671", "1234") ?? ""));
check("no card digits is refused", idVerdict("784199012345671", "") !== null);
check("worker without a saved ID is refused", /no Emirates ID/.test(idVerdict(null, "5671") ?? ""));
check("refusal never reveals the digits", !/5671/.test(idVerdict("784199012345671", "1234") ?? ""));
check("days against agreed days", daysLabel(12, 30) === "12 of 30 days" && daysLabel(1, null) === "1 day");

console.log(`face rules checks: ${passed} passed`);
