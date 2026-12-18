"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { enrolWorkerFace, markVerified, setSitePin, startFaceChallenge, submitFaceScan } from "@/app/actions/face";
import { moveLabel, type Move, type Outcome } from "@/lib/face-rules";

// The face library (vladmandic/human, MIT) and its models are served from /public/face and only
// loaded after Start is pressed. Everything runs on the phone; only numbers are sent, never a picture.
type Point = [number, number, number?];
type FaceOut = { faceScore: number; box: [number, number, number, number]; embedding?: number[]; real?: number; live?: number; rotation?: { angle: { yaw: number; pitch: number } } | null; annotations: Record<string, Point[]> };
type HumanResult = { face: FaceOut[] };
type HumanLike = { load: () => Promise<void>; warmup: () => Promise<unknown>; detect: (input: HTMLVideoElement) => Promise<HumanResult> };

let humanPromise: Promise<HumanLike> | null = null;
function loadHuman() {
  if (!humanPromise) {
    humanPromise = (async () => {
      const url = "/face/human.esm.js";
      const lib = (await import(/* webpackIgnore: true */ /* turbopackIgnore: true */ url)) as { Human: new (config: object) => HumanLike };
      const human = new lib.Human({
        modelBasePath: "/face/models/",
        backend: "webgl",
        cacheSensitivity: 0,
        debug: false,
        filter: { enabled: true, equalization: false, flip: false },
        face: {
          enabled: true,
          detector: { rotation: false, maxDetected: 2, minConfidence: 0.5, return: false },
          mesh: { enabled: true },
          iris: { enabled: true },
          attention: { enabled: false },
          description: { enabled: true },
          emotion: { enabled: false },
          antispoof: { enabled: true },
          liveness: { enabled: true },
        },
        hand: { enabled: false },
        body: { enabled: false },
        object: { enabled: false },
        segmentation: { enabled: false },
        gesture: { enabled: false },
      });
      await human.load();
      await human.warmup();
      return human;
    })();
    humanPromise.catch(() => {
      humanPromise = null;
    });
  }
  return humanPromise;
}

// Eye openness from the face mesh: lid gap divided by eye width (about 0.25-0.35 open, under 0.12 shut).
function eyeOpen(face: FaceOut) {
  const ratio = (upper: Point[] | undefined, lower: Point[] | undefined) => {
    if (!upper?.length || !lower?.length) return null;
    const mid = Math.floor(upper.length / 2);
    const gap = Math.abs((upper[mid]?.[1] ?? 0) - (lower[Math.floor(lower.length / 2)]?.[1] ?? 0));
    const width = Math.abs((lower[0]?.[0] ?? 0) - (lower[lower.length - 1]?.[0] ?? 0));
    return width > 0 ? gap / width : null;
  };
  const left = ratio(face.annotations.leftEyeUpper0, face.annotations.leftEyeLower0);
  const right = ratio(face.annotations.rightEyeUpper0, face.annotations.rightEyeLower0);
  if (left === null || right === null) return null;
  return (left + right) / 2;
}

type Fix = { lat: number; lng: number; acc: number } | null;
// Which way the library's angles grow, measured 2026-12-16 on 222 faces (yaw against nose position:
// -0.99): turning to your own right, and looking down, are positive.
const leftSign = -1;
const upSign = -1;
type Stage = "idle" | "loading" | "face" | "moves" | "sending" | "verified" | "done" | "failed";
type Proof = { steps: Move[]; real: number; live: number; descriptors: number[][] };
export type ScanWorker = { id: string; name: string; code: string };

const badge: Record<Outcome, string> = {
  verified: "Verified",
  liveness_failed: "Liveness failed",
  face_mismatch: "Face mismatch",
  inconclusive: "Not clear",
  location: "Location problem",
  blocked: "Cannot mark",
};
// Head turn and tilt in radians from the worker's own straight look: about 17 and 10 degrees.
const turnBy = 0.3;
const tiltBy = 0.17;
const straight = 0.14;
const serverWaitMs = 25_000;
// A phone can need this long for its first location; the camera is already off while it waits.
const locationWaitMs = 20_000;
const goodAccuracyM = 50;

function withLimit<T>(work: Promise<T>) {
  return Promise.race([work, new Promise<never>((_, reject) => setTimeout(() => reject(new Error("timeout")), serverWaitMs))]);
}

// Getting the face check ready costs about 10 s on a laptop each time the app is opened (the
// graphics chip prepares the models; measured 2026-12-18), and more on a phone. Starting it when
// the scan screen opens hides most of that wait. It runs once per opened app; a failure is
// forgotten so Start tries again. Nothing starts without a camera API and WebGL.
export function preloadFace() {
  if (typeof window === "undefined" || typeof navigator.mediaDevices?.getUserMedia !== "function") return;
  const canvas = document.createElement("canvas");
  if (!canvas.getContext("webgl2") && !canvas.getContext("webgl")) return;
  loadHuman().catch(() => undefined);
}
// The scan's movements are valid for 2 minutes; ask again if getting ready took over 1 minute.
const freshChallengeMs = 60_000;

export function FaceScanner({
  projectId,
  mode,
  worker = null,
  isAdmin,
  site,
  onClose,
}: {
  projectId: string;
  mode: "scan" | "enrol" | "site";
  worker?: ScanWorker | null;
  isAdmin: boolean;
  site: { lat: number; lng: number; radius: number } | null;
  onClose?: () => void;
}) {
  const router = useRouter();
  const video = useRef<HTMLVideoElement>(null);
  const stream = useRef<MediaStream | null>(null);
  const run = useRef(0);
  const watch = useRef<number | null>(null);
  const fixRef = useRef<Fix>(null);
  const noLocation = useRef(false);
  const [fix, setFix] = useState<Fix>(null);
  const [gpsNote, setGpsNote] = useState("");
  const [stage, setStage] = useState<Stage>("idle");
  const [prompt, setPrompt] = useState("");
  const [asked, setAsked] = useState<Move[]>([]);
  const [doneMoves, setDoneMoves] = useState(0);
  const [message, setMessage] = useState<{ tone: "good" | "bad"; text: string; label?: string } | null>(null);
  const [verified, setVerified] = useState<{ checkId: string; direction: "in" | "out"; distanceM: number | null } | null>(null);
  const [consent, setConsent] = useState(false);
  const [radius, setRadius] = useState(String(site?.radius ?? 150));
  const [busy, setBusy] = useState(false);

  // Location is asked for only after a button press, and stops with the camera.
  const stopLocation = useCallback(() => {
    if (watch.current !== null) navigator.geolocation.clearWatch(watch.current);
    watch.current = null;
  }, []);
  const startLocation = useCallback(() => {
    stopLocation();
    fixRef.current = null;
    noLocation.current = false;
    setFix(null);
    if (!("geolocation" in navigator)) {
      noLocation.current = true;
      setGpsNote("This browser has no location.");
      return;
    }
    setGpsNote("Finding location...");
    watch.current = navigator.geolocation.watchPosition(
      (position) => {
        const next = { lat: position.coords.latitude, lng: position.coords.longitude, acc: Math.round(position.coords.accuracy) };
        fixRef.current = next;
        setFix(next);
        setGpsNote(`Location ±${next.acc} m`);
      },
      () => {
        noLocation.current = true;
        setGpsNote("Location is off. Allow location for this site in the browser settings.");
      },
      { enableHighAccuracy: true, maximumAge: 0, timeout: 30_000 },
    );
  }, [stopLocation]);

  const stopVideo = useCallback(() => {
    stream.current?.getTracks().forEach((track) => track.stop());
    stream.current = null;
    if (video.current) video.current.srcObject = null;
  }, []);
  const stopCamera = useCallback(() => {
    run.current += 1;
    stopVideo();
    stopLocation();
  }, [stopVideo, stopLocation]);
  useEffect(() => stopCamera, [stopCamera]);
  useEffect(() => {
    if (mode === "site") return;
    const timer = window.setTimeout(preloadFace, 150);
    return () => window.clearTimeout(timer);
  }, [mode]);

  function fail(text: string, label?: string) {
    stopCamera();
    setStage("failed");
    setMessage({ tone: "bad", text, label });
    return null;
  }

  // One scan: camera -> random movements from the server -> straight looks for the match. Returns
  // null when cancelled or failed; every way out switches the camera and location off.
  async function capture(purpose: "check" | "enrol"): Promise<{ challengeId: string; proof: Proof } | null> {
    if (!worker) return null;
    stopCamera();
    const token = run.current;
    const alive = () => token === run.current;
    setMessage(null);
    setVerified(null);
    setDoneMoves(0);
    setAsked([]);
    setStage("loading");
    setPrompt("Opening camera. Getting the face check ready can take up to a minute the first time on this phone...");
    if (purpose === "check") startLocation();
    if (typeof navigator.mediaDevices?.getUserMedia !== "function") return fail("This browser cannot open a camera. Use a manual request.", "Camera unavailable");
    // The face check keeps getting ready while the camera opens and the server picks the movements.
    const ready = loadHuman();
    ready.catch(() => undefined);
    let human: HumanLike;
    try {
      const media = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: "user", width: { ideal: 640 }, height: { ideal: 480 }, frameRate: { ideal: 24, max: 30 } } });
      if (!alive()) {
        media.getTracks().forEach((track) => track.stop());
        return null;
      }
      stream.current = media;
      media.getVideoTracks()[0]?.addEventListener("ended", () => {
        if (alive()) fail("The camera was disconnected. Scan again.", "Camera unavailable");
      });
      if (video.current) {
        video.current.srcObject = media;
        await video.current.play();
      }
    } catch (error) {
      if (!alive()) return null;
      const name = error instanceof Error ? error.name : "";
      if (/NotAllowed|Permission|Security/i.test(name)) return fail("Camera is blocked. Allow the camera for this site and try again, or use a manual request.", "Camera unavailable");
      if (/NotFound|Overconstrained/i.test(name)) return fail("No camera was found on this device. Use a manual request.", "Camera unavailable");
      return fail("The camera or the face check could not start. Check the signal and try again.", "Camera unavailable");
    }
    if (!alive()) return null;
    const askedAt = Date.now();
    let asking = withLimit(startFaceChallenge(projectId, worker.id, purpose));
    asking.catch(() => undefined);
    try {
      human = await ready;
    } catch {
      return alive() ? fail("The camera or the face check could not start. Check the signal and try again.", "Camera unavailable") : null;
    }
    if (!alive()) return null;
    if (Date.now() - askedAt > freshChallengeMs) {
      asking = withLimit(startFaceChallenge(projectId, worker.id, purpose));
    }
    let challenge: Awaited<ReturnType<typeof startFaceChallenge>>;
    try {
      challenge = await asking;
    } catch {
      return alive() ? fail("The server did not answer. Check the signal and scan again.", "Not clear") : null;
    }
    if (!alive()) return null;
    if (challenge.error || !challenge.id || !challenge.steps) return fail(challenge.error ?? "Could not start a scan.", "Cannot mark");
    const steps = challenge.steps as Move[];
    setAsked(steps);

    const started = Date.now();
    const reals: number[] = [];
    const lives: number[] = [];
    const descriptors: number[][] = [];
    const base = { yaw: 0, pitch: 0, count: 0 };
    let lastCapture = 0;
    let index = 0;
    let shut = false;
    let returning = false;
    setStage("face");
    setPrompt("Look straight at the phone.");

    while (alive()) {
      // Let the page draw and answer taps between two detections.
      await new Promise((resolve) => setTimeout(resolve, 30));
      if (!alive()) return null;
      if (Date.now() - started > 75_000) return fail("Time is up. Scan again, in good light.", "Not clear");
      const el = video.current;
      if (!el || el.readyState < 2) continue;
      const result = await human.detect(el);
      if (!alive()) return null;
      const faces = result.face.filter((face) => face.faceScore >= 0.6);
      if (faces.length !== 1) {
        setPrompt(faces.length > 1 ? "One person at a time." : "Look straight at the phone, in good light.");
        continue;
      }
      const face = faces[0];
      const angle = face.rotation?.angle;
      const open = eyeOpen(face);
      if (!angle || open === null) continue;

      // Three steady frames give this worker's own "straight".
      if (base.count < 3) {
        if (Math.abs(angle.yaw) > 0.35 || open < 0.2) {
          setPrompt("Look straight at the phone.");
          continue;
        }
        base.yaw += angle.yaw / 3;
        base.pitch += angle.pitch / 3;
        base.count += 1;
        if (base.count === 3) {
          setStage("moves");
          setPrompt(moveLabel[steps[0]]);
        }
        continue;
      }
      const yaw = angle.yaw - base.yaw;
      const pitch = angle.pitch - base.pitch;
      const centred = Math.abs(yaw) < straight && Math.abs(pitch) < straight;
      if (centred && open > 0.2 && face.embedding) {
        if (typeof face.real === "number") reals.push(face.real);
        if (typeof face.live === "number") lives.push(face.live);
        // First look, last look and up to three between; the server compares first with last.
        if (Date.now() - lastCapture > 400) {
          if (descriptors.length >= 5) descriptors.splice(3, 1);
          descriptors.push(face.embedding.slice());
          lastCapture = Date.now();
        }
      }
      if (returning) {
        if (!centred || open < 0.2) continue;
        returning = false;
        if (index < steps.length) setPrompt(moveLabel[steps[index]]);
      }
      if (index >= steps.length) {
        if (descriptors.length < 3 || Date.now() - lastCapture > 200) continue;
        const mean = (list: number[]) => (list.length ? list.reduce((sum, value) => sum + value, 0) / list.length : 0);
        stopVideo();
        if (purpose === "check") {
          const waitFrom = Date.now();
          setStage("loading");
          setPrompt("Face captured. Finding location...");
          while (alive() && !noLocation.current && Date.now() - waitFrom < locationWaitMs && (fixRef.current?.acc ?? Infinity) > goodAccuracyM) {
            await new Promise((resolve) => setTimeout(resolve, 200));
          }
          if (!alive()) return null;
        }
        stopCamera();
        return { challengeId: challenge.id, proof: { steps, real: mean(reals), live: mean(lives), descriptors } };
      }
      const move = steps[index];
      let did = false;
      if (move === "blink") {
        if (open < 0.12) shut = true;
        did = shut && open > 0.2;
      } else if (move === "left") did = yaw * leftSign > turnBy;
      else if (move === "right") did = yaw * leftSign < -turnBy;
      else if (move === "up") did = pitch * upSign > tiltBy;
      else did = pitch * upSign < -tiltBy;
      if (did) {
        index += 1;
        returning = true;
        setDoneMoves(index);
        setPrompt("Good. Look straight again.");
      }
    }
    return null;
  }

  function proofForm(challengeId: string, proof: Proof) {
    const form = new FormData();
    form.set("projectId", projectId);
    form.set("challengeId", challengeId);
    form.set("steps", proof.steps.join());
    form.set("real", proof.real.toFixed(3));
    form.set("live", proof.live.toFixed(3));
    form.set("descriptors", JSON.stringify(proof.descriptors.map((item) => item.map((value) => Math.round(value * 1e6) / 1e6))));
    const current = fixRef.current;
    if (current) {
      form.set("lat", String(current.lat));
      form.set("lng", String(current.lng));
      form.set("acc", String(current.acc));
    }
    return form;
  }

  async function scan() {
    const got = await capture("check");
    if (!got) return;
    setStage("sending");
    setPrompt("Comparing the face...");
    try {
      const result = await withLimit(submitFaceScan(proofForm(got.challengeId, got.proof)));
      if (!result.ok) return void fail(result.error, badge[result.outcome]);
      setVerified({ checkId: result.checkId, direction: result.direction, distanceM: result.distanceM });
      setStage("verified");
    } catch {
      fail("The server did not answer. Nothing was marked. Check the signal and scan again.", "Not clear");
    }
  }

  async function mark(status: "present" | "half_day") {
    if (!verified) return;
    setBusy(true);
    const form = new FormData();
    form.set("projectId", projectId);
    form.set("checkId", verified.checkId);
    form.set("status", status);
    try {
      const result = await withLimit(markVerified(form));
      if (result.error !== null) fail(result.error, "Not marked");
      else {
        setStage("done");
        setVerified(null);
        setMessage({ tone: "good", label: "Marked", text: `${worker?.name ?? "Worker"} - ${verified.direction === "in" ? "IN" : "OUT"} at ${result.time}` });
        router.refresh();
      }
    } catch {
      fail("The server did not answer. Check the list before you scan again.", "Not clear");
    }
    setBusy(false);
  }

  async function enrol() {
    if (!worker || !consent) return;
    const got = await capture("enrol");
    if (!got) return;
    setStage("sending");
    setPrompt("Saving the face code...");
    const form = proofForm(got.challengeId, got.proof);
    form.set("consent", "1");
    try {
      const result = await withLimit(enrolWorkerFace(form));
      if (result.error) return void fail(result.error, "Enrolment failed");
      setStage("done");
      setMessage({ tone: "good", label: "Enrolled", text: `${worker.name} can now be verified on every project.` });
      setConsent(false);
      router.refresh();
    } catch {
      fail("The server did not answer. Check the worker's status before you try again.", "Not clear");
    }
  }

  async function pin() {
    const current = fixRef.current;
    setBusy(true);
    const form = new FormData();
    form.set("projectId", projectId);
    form.set("radius", radius);
    if (current) {
      form.set("lat", String(current.lat));
      form.set("lng", String(current.lng));
      form.set("acc", String(current.acc));
    }
    const result = await setSitePin(form);
    setBusy(false);
    if (!result.error) stopLocation();
    setMessage(result.error ? { tone: "bad", text: result.error } : { tone: "good", text: "Site location saved." });
    if (!result.error) router.refresh();
  }

  const live = stage === "loading" || stage === "face" || stage === "moves" || stage === "sending";
  const banner = message ? (
    <div role="status" className={`rounded-2xl px-4 py-3 text-sm ${message.tone === "good" ? "bg-[#e7efe4] text-[#2f5a2b]" : "bg-[#f6e5e1] text-[#8a4032]"}`}>
      {message.label ? <p className="font-semibold">{message.label}</p> : null}
      <p>{message.text}</p>
    </div>
  ) : null;

  if (mode === "site") {
    return (
      <div className="space-y-3 rounded-[22px] border border-[#e6e1d8] bg-white p-4">
        <p className="text-sm leading-6 text-[#6f6b64]">
          {site ? `Site pin saved: ${site.lat.toFixed(5)}, ${site.lng.toFixed(5)}, radius ${site.radius} m.` : "No site pin yet. Face check-in is refused until one is set."}{" "}
          Stand inside the site, wait until the location is under ±50 m, then save.
        </p>
        <p className="text-sm text-[#1c1c1a]">{gpsNote || "Location is off until you press Find my location."}</p>
        <button type="button" onClick={startLocation} className="h-11 w-full rounded-full border border-[#e6e1d8] px-5 text-sm">Find my location</button>
        <label className="block text-sm text-[#6f6b64]">
          Radius
          <select value={radius} onChange={(event) => setRadius(event.target.value)} className="mt-1 h-11 w-full rounded-xl border border-[#e6e1d8] bg-white px-3 text-[#1c1c1a]">
            {["75", "100", "150", "250", "400", "600"].map((value) => <option key={value} value={value}>{value} m</option>)}
          </select>
        </label>
        <button type="button" disabled={!isAdmin || busy || !fix} onClick={pin} className="h-11 w-full rounded-full bg-[#1c1c1a] px-5 text-sm text-white disabled:opacity-50">
          {isAdmin ? "Save this spot as the site" : "Only an Owner / Admin can set the site"}
        </button>
        {banner}
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-3 rounded-[22px] border border-[#e6e1d8] bg-white p-4">
        <div className="min-w-0">
          <p className="break-words font-medium">{worker?.name}</p>
          <p className="text-sm text-[#6f6b64]">{worker?.code}</p>
        </div>
        {onClose ? <button type="button" onClick={() => { stopCamera(); onClose(); }} className="h-11 shrink-0 px-2 text-sm text-[#6f6b64] underline-offset-4 hover:underline">{stage === "done" ? "Next worker" : "Back"}</button> : null}
      </div>
      {mode === "enrol" ? (
        <label className="flex items-start gap-3 rounded-[22px] border border-[#e6e1d8] bg-white p-4 text-sm leading-6 text-[#1c1c1a]">
          <input type="checkbox" checked={consent} disabled={live} onChange={(event) => setConsent(event.target.checked)} className="mt-1 h-5 w-5 shrink-0" />
          The worker agrees that REGAL 8 keeps a face code, not a photo, to check their attendance. An Owner / Admin can delete it. A worker who does not agree can use a manual request instead.
        </label>
      ) : null}

      <div className={`overflow-hidden rounded-[22px] border border-[#e6e1d8] ${live ? "bg-[#1c1c1a]" : "bg-[#f7f4ee]"}`}>
        <div className={`relative w-full ${live ? "aspect-[3/4] sm:aspect-video" : ""}`}>
          <video ref={video} playsInline muted className={live ? "h-full w-full -scale-x-100 object-cover" : "hidden"} />
          {live ? (
            <div className="absolute inset-x-0 bottom-0 space-y-2 bg-gradient-to-t from-black/80 to-transparent p-4 pt-10">
              <p aria-live="polite" className="text-center text-lg font-semibold text-white">{prompt}</p>
              <div className="flex flex-wrap justify-center gap-2">
                {asked.map((move, at) => (
                  <span key={move} className={`rounded-full px-3 py-1 text-xs ${at < doneMoves ? "bg-[#7fb27a] text-[#10240e]" : at === doneMoves && stage === "moves" ? "bg-white text-[#1c1c1a]" : "bg-white/15 text-white/70"}`}>{moveLabel[move]}</span>
                ))}
              </div>
            </div>
          ) : stage === "verified" && verified ? (
            <div className="space-y-4 p-5">
              <div>
                <span className="rounded-full bg-[#e7efe4] px-3 py-1 text-sm font-medium text-[#2f5a2b]">Verified</span>
                <p className="mt-3 text-sm leading-6 text-[#6f6b64]">Live person, and the face matches {worker?.name}.{verified.distanceM !== null ? ` ${verified.distanceM} m from the site.` : ""} Mark {verified.direction === "in" ? "IN" : "OUT"} now; this verification lasts five minutes.</p>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <button type="button" disabled={busy} onClick={() => mark("present")} className="h-12 rounded-full bg-[#1c1c1a] px-4 text-sm font-medium text-white disabled:opacity-40">Present</button>
                <button type="button" disabled={busy} onClick={() => mark("half_day")} className="h-12 rounded-full border border-[#cfc8bb] bg-white px-4 text-sm disabled:opacity-40">Half day</button>
              </div>
            </div>
          ) : (
            <p className="p-6 text-center text-sm leading-6 text-[#6f6b64]">{stage === "done" ? "Camera is off." : "The camera opens when you press the button. The worker looks at the phone and follows three short movements."}</p>
          )}
        </div>
      </div>
      {banner}
      {live ? (
        <div className="flex items-center justify-between gap-3">
          <p className="text-sm text-[#6f6b64]">{mode === "scan" ? gpsNote : ""}</p>
          <button type="button" onClick={() => { stopCamera(); setStage("idle"); }} className="h-11 rounded-full border border-[#e6e1d8] bg-white px-5 text-sm">Cancel</button>
        </div>
      ) : stage === "done" || stage === "verified" ? null : (
        <button type="button" disabled={!worker || (mode === "enrol" && !consent)} onClick={mode === "scan" ? scan : enrol} className="h-12 w-full rounded-full bg-[#1c1c1a] px-6 text-sm font-medium text-white disabled:opacity-40">
          {stage === "failed" ? "Try again" : mode === "scan" ? "Start camera" : "Start face enrolment"}
        </button>
      )}
    </div>
  );
}
