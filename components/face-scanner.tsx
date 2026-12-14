"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { enrolWorkerFace, removeWorkerFace, setSitePin, startFaceChallenge, submitFaceScan } from "@/app/actions/face";

// The face library (vladmandic/human, MIT) and its models are served from /public/face and only
// loaded on this screen. Everything runs on the phone; only numbers and one small photo are sent.
type Point = [number, number, number?];
type FaceOut = { faceScore: number; box: [number, number, number, number]; embedding?: number[]; real?: number; live?: number; annotations: Record<string, Point[]> };
type HandOut = { score: number; landmarks: Record<string, { curl: "none" | "half" | "full" }> };
type HumanResult = { face: FaceOut[]; hand: HandOut[] };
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
        hand: { enabled: true, maxDetected: 1, minConfidence: 0.5, landmarks: true, detector: { modelPath: "handtrack.json" }, skeleton: { modelPath: "handlandmark-lite.json" } },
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

function fingersUp(hand: HandOut | undefined) {
  if (!hand || hand.score < 0.5) return null;
  return ["thumb", "index", "middle", "ring", "pinky"].filter((name) => hand.landmarks[name]?.curl === "none").length;
}

type Fix = { lat: number; lng: number; acc: number } | null;
type Stage = "idle" | "loading" | "face" | "blink" | "fingers" | "sending" | "done" | "failed";
type Proof = { blinked: boolean; fingers: number; real: number; live: number; descriptors: number[][]; photo: Blob | null };

export type FaceWorker = { id: string; name: string; code: string; trade: string | null; enrolled: boolean };

export function FaceScanner({
  projectId,
  mode,
  workers,
  isAdmin,
  site,
}: {
  projectId: string;
  mode: "scan" | "enrol" | "site";
  workers: FaceWorker[];
  isAdmin: boolean;
  site: { lat: number; lng: number; radius: number } | null;
}) {
  const router = useRouter();
  const video = useRef<HTMLVideoElement>(null);
  const stream = useRef<MediaStream | null>(null);
  const run = useRef(0);
  const [fix, setFix] = useState<Fix>(null);
  const [gpsNote, setGpsNote] = useState("Finding location...");
  const [stage, setStage] = useState<Stage>("idle");
  const [prompt, setPrompt] = useState("");
  const [asked, setAsked] = useState(0);
  const [message, setMessage] = useState<{ tone: "good" | "bad"; text: string } | null>(null);
  const [workerId, setWorkerId] = useState("");
  const [consent, setConsent] = useState(false);
  const [radius, setRadius] = useState(String(site?.radius ?? 150));
  const [busy, setBusy] = useState(false);
  const fixRef = useRef<Fix>(null);

  useEffect(() => {
    if (!("geolocation" in navigator)) {
      setGpsNote("This browser has no location.");
      return;
    }
    const watch = navigator.geolocation.watchPosition(
      (position) => {
        const next = { lat: position.coords.latitude, lng: position.coords.longitude, acc: Math.round(position.coords.accuracy) };
        fixRef.current = next;
        setFix(next);
        setGpsNote(`Location ±${next.acc} m`);
      },
      () => setGpsNote("Location is off. Allow location for this site in the browser settings."),
      { enableHighAccuracy: true, maximumAge: 5_000, timeout: 30_000 },
    );
    return () => navigator.geolocation.clearWatch(watch);
  }, []);

  const stopCamera = useCallback(() => {
    run.current += 1;
    stream.current?.getTracks().forEach((track) => track.stop());
    stream.current = null;
  }, []);
  useEffect(() => stopCamera, [stopCamera]);

  // One scan: challenge from the server -> face -> blink -> N fingers -> capture. Returns the proof
  // or null when cancelled / timed out.
  async function capture(purpose: "check" | "enrol"): Promise<{ challengeId: string; proof: Proof } | null> {
    const token = ++run.current;
    setMessage(null);
    setStage("loading");
    setPrompt("Opening camera and face models (first time can take a minute)...");
    let human: HumanLike;
    try {
      const [loaded, media] = await Promise.all([
        loadHuman(),
        stream.current ? Promise.resolve(stream.current) : navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: "user", width: { ideal: 640 }, height: { ideal: 480 } } }),
      ]);
      human = loaded;
      stream.current = media;
      if (video.current && video.current.srcObject !== media) {
        video.current.srcObject = media;
        await video.current.play();
      }
    } catch (error) {
      setStage("failed");
      setMessage({ tone: "bad", text: error instanceof Error && /Permission|NotAllowed/i.test(error.name + error.message) ? "Camera is blocked. Allow the camera for this site and try again." : "The camera or face models could not start. Check the signal and try again." });
      return null;
    }
    const challenge = await startFaceChallenge(projectId, purpose);
    if (challenge.error || !challenge.id) {
      setStage("failed");
      setMessage({ tone: "bad", text: challenge.error ?? "Could not start a scan." });
      return null;
    }
    setAsked(challenge.fingers ?? 0);

    const started = Date.now();
    const reals: number[] = [];
    const lives: number[] = [];
    const descriptors: number[][] = [];
    let sawOpen = false;
    let sawShut = false;
    let blinked = false;
    let fingerFrames = 0;
    let lastDescriptorAt = 0;
    let step: Stage = "face";
    setStage("face");
    setPrompt("Look straight at the phone.");

    while (token === run.current) {
      if (Date.now() - started > 75_000) {
        setStage("failed");
        setMessage({ tone: "bad", text: "Time is up. Start the scan again." });
        return null;
      }
      const el = video.current;
      if (!el || el.readyState < 2) {
        await new Promise((resolve) => setTimeout(resolve, 100));
        continue;
      }
      const result = await human.detect(el);
      if (token !== run.current) return null;
      const faces = result.face.filter((face) => face.faceScore >= 0.6);
      if (faces.length !== 1) {
        setPrompt(faces.length > 1 ? "One person at a time." : "Look straight at the phone.");
        continue;
      }
      const face = faces[0];
      if (typeof face.real === "number") reals.push(face.real);
      if (typeof face.live === "number") lives.push(face.live);
      const open = eyeOpen(face);
      const handUp = result.hand.length > 0;

      if (step === "face") {
        if (face.embedding && open !== null && open > 0.2 && !handUp) {
          descriptors.push(face.embedding.slice());
          lastDescriptorAt = Date.now();
          sawOpen = true;
          step = "blink";
          setStage("blink");
          setPrompt("Now blink slowly.");
        }
        continue;
      }
      if (step === "blink") {
        if (open !== null && open > 0.2) sawOpen = true;
        if (open !== null && open < 0.12 && sawOpen) sawShut = true;
        if (sawShut && open !== null && open > 0.2) {
          blinked = true;
          step = "fingers";
          setStage("fingers");
          setPrompt(`Show ${challenge.fingers} ${challenge.fingers === 1 ? "finger" : "fingers"} next to your face.`);
        }
        continue;
      }
      if (step === "fingers") {
        // Enrolment keeps extra captures (eyes open, no hand over the face), at least 300 ms apart.
        if (purpose === "enrol" && descriptors.length < 3 && face.embedding && open !== null && open > 0.2 && !handUp && Date.now() - lastDescriptorAt > 300) {
          descriptors.push(face.embedding.slice());
          lastDescriptorAt = Date.now();
        }
        const count = fingersUp(result.hand[0]);
        fingerFrames = count === challenge.fingers ? fingerFrames + 1 : 0;
        if (fingerFrames >= 4) {
          if (purpose === "enrol" && descriptors.length < 3) {
            setPrompt("Good. Lower the hand and look at the phone.");
            step = "face";
            // Collect the remaining enrolment captures with the hand down.
            while (token === run.current && descriptors.length < 3 && Date.now() - started < 75_000) {
              const again = await human.detect(el);
              const only = again.face.filter((item) => item.faceScore >= 0.6);
              const eye = only.length === 1 ? eyeOpen(only[0]) : null;
              if (only.length === 1 && only[0].embedding && eye !== null && eye > 0.2 && again.hand.length === 0 && Date.now() - lastDescriptorAt > 300) {
                descriptors.push(only[0].embedding.slice());
                lastDescriptorAt = Date.now();
              }
            }
            if (descriptors.length < 3) return null;
          } else if (face.embedding) {
            descriptors.push(face.embedding.slice());
          }
          const photo = await snapshot(el);
          const mean = (list: number[]) => (list.length ? list.reduce((sum, value) => sum + value, 0) / list.length : 0);
          return { challengeId: challenge.id, proof: { blinked, fingers: challenge.fingers ?? 0, real: mean(reals), live: mean(lives), descriptors, photo } };
        }
      }
    }
    return null;
  }

  function proofForm(challengeId: string, proof: Proof) {
    const form = new FormData();
    form.set("projectId", projectId);
    form.set("challengeId", challengeId);
    form.set("blinked", proof.blinked ? "1" : "0");
    form.set("fingers", String(proof.fingers));
    form.set("real", proof.real.toFixed(3));
    form.set("live", proof.live.toFixed(3));
    form.set("descriptors", JSON.stringify(proof.descriptors.map((item) => item.map((value) => Math.round(value * 1e6) / 1e6))));
    if (proof.photo) form.set("photo", new File([proof.photo], "face.jpg", { type: "image/jpeg" }));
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
    setPrompt("Checking...");
    const result = await submitFaceScan(proofForm(got.challengeId, got.proof));
    if (result.ok) {
      setStage("done");
      setMessage({ tone: "good", text: `${result.name} - ${result.direction === "in" ? "IN" : "OUT"} at ${result.time}${result.distanceM !== null ? ` (${result.distanceM} m from site)` : ""}` });
      router.refresh();
    } else {
      setStage("failed");
      setMessage({ tone: "bad", text: result.error });
    }
  }

  async function enrol() {
    if (!workerId || !consent) return;
    const got = await capture("enrol");
    if (!got) return;
    setStage("sending");
    setPrompt("Saving the face...");
    const form = proofForm(got.challengeId, got.proof);
    form.set("workerId", workerId);
    form.set("consent", "1");
    const result = await enrolWorkerFace(form);
    if (result.error) {
      setStage("failed");
      setMessage({ tone: "bad", text: result.error });
    } else {
      setStage("done");
      setMessage({ tone: "good", text: `Face saved for ${workers.find((worker) => worker.id === workerId)?.name ?? "the worker"}.` });
      setWorkerId("");
      setConsent(false);
      stopCamera();
      router.refresh();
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
    setMessage(result.error ? { tone: "bad", text: result.error } : { tone: "good", text: "Site location saved." });
    if (!result.error) router.refresh();
  }

  async function forget(id: string) {
    const form = new FormData();
    form.set("projectId", projectId);
    form.set("workerId", id);
    setBusy(true);
    const result = await removeWorkerFace(form);
    setBusy(false);
    setMessage(result.error ? { tone: "bad", text: result.error } : { tone: "good", text: "Face removed." });
    if (!result.error) router.refresh();
  }

  const live = stage === "loading" || stage === "face" || stage === "blink" || stage === "fingers" || stage === "sending";
  const steps: { key: Stage; label: string }[] = [
    { key: "face", label: "Face" },
    { key: "blink", label: "Blink" },
    { key: "fingers", label: asked ? `${asked} ${asked === 1 ? "finger" : "fingers"}` : "Fingers" },
  ];
  const order: Stage[] = ["face", "blink", "fingers", "sending", "done"];
  const reached = (key: Stage) => order.indexOf(stage) > order.indexOf(key);

  const banner = message ? (
    <p role="status" className={`rounded-2xl px-4 py-3 text-sm font-medium ${message.tone === "good" ? "bg-[#e7efe4] text-[#2f5a2b]" : "bg-[#f6e5e1] text-[#8a4032]"}`}>{message.text}</p>
  ) : null;

  if (mode === "site") {
    return (
      <div className="space-y-3 rounded-[22px] border border-[#e6e1d8] bg-white p-4">
        <p className="text-sm leading-6 text-[#6f6b64]">
          {site ? `Site pin saved: ${site.lat.toFixed(5)}, ${site.lng.toFixed(5)}, radius ${site.radius} m.` : "No site pin yet. Face check-in is refused until one is set."}{" "}
          Stand inside the site, wait until the location is under ±50 m, then save.
        </p>
        <p className="text-sm text-[#1c1c1a]">{gpsNote}</p>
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

  const enrolable = workers.filter((worker) => isAdmin || !worker.enrolled);
  return (
    <div className="space-y-3">
      {mode === "enrol" ? (
        <div className="space-y-3 rounded-[22px] border border-[#e6e1d8] bg-white p-4">
          <label className="block text-sm text-[#6f6b64]">
            Worker
            <select value={workerId} disabled={live} onChange={(event) => setWorkerId(event.target.value)} className="mt-1 h-11 w-full rounded-xl border border-[#e6e1d8] bg-white px-3 text-[#1c1c1a]">
              <option value="">Choose a worker on this project</option>
              {enrolable.map((worker) => (
                <option key={worker.id} value={worker.id}>{worker.name}{worker.trade ? ` · ${worker.trade}` : ""}{worker.enrolled ? " (replace face)" : ""}</option>
              ))}
            </select>
          </label>
          <label className="flex items-start gap-3 text-sm leading-6 text-[#1c1c1a]">
            <input type="checkbox" checked={consent} disabled={live} onChange={(event) => setConsent(event.target.checked)} className="mt-1 h-5 w-5" />
            The worker agrees that REGAL 8 keeps a face code and one photo to check their attendance. An Owner / Admin can delete it.
          </label>
        </div>
      ) : null}

      <div className="overflow-hidden rounded-[22px] border border-[#e6e1d8] bg-[#1c1c1a]">
        <div className="relative aspect-[3/4] w-full sm:aspect-video">
          <video ref={video} playsInline muted className={`h-full w-full -scale-x-100 object-cover ${live || stage === "done" || stage === "failed" ? "" : "opacity-0"}`} />
          {!live && stage === "idle" ? (
            <div className="absolute inset-0 grid place-items-center p-6 text-center text-sm leading-6 text-white/80">
              {mode === "scan" ? "One worker at a time. They look at the phone, blink, then show the number of fingers asked." : "Choose the worker, tick the agreement, then start."}
            </div>
          ) : null}
          {live ? (
            <div className="absolute inset-x-0 bottom-0 space-y-2 bg-gradient-to-t from-black/80 to-transparent p-4 pt-10">
              <p className="text-center text-lg font-semibold text-white">{prompt}</p>
              <div className="flex justify-center gap-2">
                {steps.map((item) => (
                  <span key={item.key} className={`rounded-full px-3 py-1 text-xs ${reached(item.key) ? "bg-[#7fb27a] text-[#10240e]" : stage === item.key ? "bg-white text-[#1c1c1a]" : "bg-white/15 text-white/70"}`}>
                    {item.label}
                  </span>
                ))}
              </div>
            </div>
          ) : null}
        </div>
      </div>

      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-sm text-[#6f6b64]">{gpsNote}{site ? ` · site radius ${site.radius} m` : " · no site pin yet"}</p>
        {live ? (
          <button type="button" onClick={() => { stopCamera(); setStage("idle"); }} className="h-11 rounded-full border border-[#e6e1d8] bg-white px-5 text-sm">Cancel</button>
        ) : mode === "scan" ? (
          <button type="button" onClick={scan} className="h-12 rounded-full bg-[#1c1c1a] px-6 text-sm font-medium text-white">
            {stage === "done" || stage === "failed" ? "Scan next worker" : "Start scan"}
          </button>
        ) : (
          <button type="button" disabled={!workerId || !consent} onClick={enrol} className="h-12 rounded-full bg-[#1c1c1a] px-6 text-sm font-medium text-white disabled:opacity-40">
            Capture face
          </button>
        )}
      </div>
      {banner}

      {mode === "enrol" ? (
        <details className="rounded-[22px] border border-[#e6e1d8] bg-white p-4">
          <summary className="cursor-pointer text-sm font-medium">Enrolled on this project ({workers.filter((worker) => worker.enrolled).length} of {workers.length})</summary>
          <ul className="mt-3 divide-y divide-[#f0ece6] text-sm">
            {workers.map((worker) => (
              <li key={worker.id} className="flex items-center justify-between gap-3 py-2">
                <span className="min-w-0 truncate">{worker.name} <span className="text-[#8a857c]">{worker.code}</span></span>
                {worker.enrolled ? (
                  isAdmin ? (
                    <button type="button" disabled={busy} onClick={() => forget(worker.id)} className="shrink-0 text-[#8a4032] underline-offset-4 hover:underline disabled:opacity-50">Delete face</button>
                  ) : <span className="shrink-0 text-[#3f6b3a]">Enrolled</span>
                ) : <span className="shrink-0 text-[#8a857c]">Not enrolled</span>}
              </li>
            ))}
          </ul>
        </details>
      ) : null}
    </div>
  );
}

// Small evidence photo, about 480 px wide.
async function snapshot(el: HTMLVideoElement) {
  const width = Math.min(480, el.videoWidth || 480);
  const height = Math.round(width * ((el.videoHeight || 360) / (el.videoWidth || 480)));
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  canvas.getContext("2d")?.drawImage(el, 0, 0, width, height);
  return new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.72));
}
