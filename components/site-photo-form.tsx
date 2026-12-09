"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { deleteSitePhoto, saveSitePhoto } from "@/app/actions/site-photos";
import { SaveButton } from "@/components/save-button";

// Smart site capture (Phase 2): photos are taken with the camera inside the app - there is no
// "choose from gallery" - and each one is stamped with the project, the zone, the stage, the
// shutter moment in UAE time and the phone's GPS position at that moment. The stamp is drawn
// into the picture itself, so it stays with the photo when it is downloaded or shared.

type Fix = { lat: number; lng: number; acc: number };
type Shot = { id: string; blob: Blob; url: string; capturedAt: number; fix: Fix | null };
type GpsState = "finding" | "on" | "off" | "unsupported";

function uaeStamp(at: number) {
  const text = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Dubai",
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).format(new Date(at));
  return `${text} UAE`;
}

function fixText(fix: Fix | null) {
  return fix ? `GPS ${fix.lat.toFixed(6)}, ${fix.lng.toFixed(6)}  ±${Math.round(fix.acc)} m` : "GPS not available";
}

function canvasBlob(canvas: HTMLCanvasElement, quality: number) {
  return new Promise<Blob>((resolve, reject) =>
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("This photo could not be prepared."))), "image/jpeg", quality),
  );
}

function fit(context: CanvasRenderingContext2D, text: string, room: number) {
  if (context.measureText(text).width <= room) return text;
  let cut = text;
  while (cut.length > 1 && context.measureText(`${cut}…`).width > room) cut = cut.slice(0, -1);
  return `${cut}…`;
}

// Shrinks the shot to about 1600 px, burns the stamp into a dark band at the bottom, and makes a
// 480 px preview of the stamped picture.
async function stampShot(shot: Shot, label: { project: string; zone: string; stage: string }) {
  const bitmap = await createImageBitmap(shot.blob);
  const scale = Math.min(1, 1600 / Math.max(bitmap.width, bitmap.height));
  const width = Math.max(1, Math.round(bitmap.width * scale));
  const height = Math.max(1, Math.round(bitmap.height * scale));
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("This photo could not be prepared.");
  context.drawImage(bitmap, 0, 0, width, height);
  bitmap.close();

  const size = Math.max(12, Math.round(Math.max(width, height) * 0.016));
  const line = Math.round(size * 1.35);
  const pad = Math.round(size * 0.75);
  const lines = [label.project, `Zone: ${label.zone}  ·  Stage: ${label.stage}`, uaeStamp(shot.capturedAt), fixText(shot.fix)];
  const band = pad * 2 + line * lines.length;
  context.fillStyle = "rgba(20, 20, 18, 0.62)";
  context.fillRect(0, height - band, width, band);
  context.textBaseline = "top";
  const family = "-apple-system, 'Segoe UI', Roboto, Arial, sans-serif";
  context.font = `700 ${size}px ${family}`;
  const mark = "REGAL 8";
  const markWidth = context.measureText(mark).width;
  context.fillStyle = "#c9a86a";
  context.fillText(mark, width - pad - markWidth, height - band + pad);
  lines.forEach((text, index) => {
    context.font = `${index === 0 ? 700 : 400} ${size}px ${family}`;
    context.fillStyle = index === 3 && !shot.fix ? "#f3c98b" : "#ffffff";
    const room = width - pad * 2 - (index === 0 ? markWidth + pad : 0);
    context.fillText(fit(context, text, room), pad, height - band + pad + index * line);
  });

  const photo = await canvasBlob(canvas, 0.82);
  const small = document.createElement("canvas");
  const thumbScale = Math.min(1, 480 / Math.max(width, height));
  small.width = Math.max(1, Math.round(width * thumbScale));
  small.height = Math.max(1, Math.round(height * thumbScale));
  small.getContext("2d")?.drawImage(canvas, 0, 0, small.width, small.height);
  const thumb = await canvasBlob(small, 0.72);
  return {
    photo: new File([photo], `site-${shot.capturedAt}.jpg`, { type: "image/jpeg" }),
    thumb: new File([thumb], `site-${shot.capturedAt}-thumb.jpg`, { type: "image/jpeg" }),
  };
}

function gpsLabel(state: GpsState, fix: Fix | null) {
  if (state === "on" && fix) return { text: `GPS ±${Math.round(fix.acc)} m`, tone: fix.acc <= 50 ? "bg-[#2f7d57]" : "bg-[#a8843f]" };
  if (state === "off") return { text: "Location blocked", tone: "bg-[#b42318]" };
  if (state === "unsupported") return { text: "No GPS on this device", tone: "bg-[#b42318]" };
  return { text: "Finding location…", tone: "bg-[#a8843f]" };
}

function SiteCamera({ count, lastUrl, onShot, onClose }: { count: number; lastUrl: string | null; onShot: (shot: Shot) => void; onClose: () => void }) {
  const video = useRef<HTMLVideoElement>(null);
  const latest = useRef<Fix | null>(null);
  const counter = useRef(0);
  const [facing, setFacing] = useState<"environment" | "user">("environment");
  // This camera only renders after a tap, in the browser, so navigator can be read here.
  const [camera, setCamera] = useState<"starting" | "on" | "denied" | "missing">(() => (typeof navigator.mediaDevices?.getUserMedia === "function" ? "starting" : "missing"));
  const [gps, setGps] = useState<GpsState>(() => ("geolocation" in navigator ? "finding" : "unsupported"));
  const [fix, setFix] = useState<Fix | null>(null);
  const [flash, setFlash] = useState(false);

  useEffect(() => {
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previous;
    };
  }, []);

  useEffect(() => {
    let stream: MediaStream | null = null;
    let stopped = false;
    if (typeof navigator.mediaDevices?.getUserMedia !== "function") return;
    navigator.mediaDevices
      .getUserMedia({ audio: false, video: { facingMode: { ideal: facing }, width: { ideal: 2560 }, height: { ideal: 1440 } } })
      .then((opened) => {
        if (stopped) {
          opened.getTracks().forEach((track) => track.stop());
          return;
        }
        stream = opened;
        if (video.current) {
          video.current.srcObject = opened;
          video.current.play().catch(() => {});
        }
        setCamera("on");
      })
      .catch((error: DOMException) => setCamera(error?.name === "NotAllowedError" || error?.name === "SecurityError" ? "denied" : "missing"));
    return () => {
      stopped = true;
      stream?.getTracks().forEach((track) => track.stop());
    };
  }, [facing]);

  // The position is watched for as long as the camera is open; each photo takes the newest fix.
  // maximumAge 0: a position cached from earlier (another place) is never used.
  useEffect(() => {
    if (!("geolocation" in navigator)) return;
    const watch = navigator.geolocation.watchPosition(
      (position) => {
        const next = { lat: position.coords.latitude, lng: position.coords.longitude, acc: position.coords.accuracy };
        latest.current = next;
        setFix(next);
        setGps("on");
      },
      (error) => {
        if (error.code === error.PERMISSION_DENIED) setGps("off");
      },
      { enableHighAccuracy: true, maximumAge: 0, timeout: 30_000 },
    );
    return () => navigator.geolocation.clearWatch(watch);
  }, []);

  function take() {
    const source = video.current;
    if (!source || camera !== "on" || !source.videoWidth) return;
    const canvas = document.createElement("canvas");
    canvas.width = source.videoWidth;
    canvas.height = source.videoHeight;
    canvas.getContext("2d")?.drawImage(source, 0, 0);
    const capturedAt = Date.now();
    const at = latest.current;
    counter.current += 1;
    const id = `${capturedAt}-${counter.current}`;
    setFlash(true);
    window.setTimeout(() => setFlash(false), 120);
    canvas.toBlob(
      (blob) => {
        if (blob) onShot({ id, blob, url: URL.createObjectURL(blob), capturedAt, fix: at });
      },
      "image/jpeg",
      0.92,
    );
  }

  const chip = gpsLabel(gps, fix);
  return (
    <div className="fixed inset-0 z-[100] flex flex-col bg-black text-white" role="dialog" aria-label="Site camera">
      <div className="flex items-center justify-between gap-3 px-4 pb-3 pt-[max(0.75rem,env(safe-area-inset-top))]">
        <button type="button" onClick={onClose} className="h-10 rounded-full bg-white px-4 text-sm font-medium text-[#1c1c1a]">
          {count > 0 ? `Done (${count})` : "Close"}
        </button>
        <span className={`rounded-full px-3 py-1.5 text-xs font-medium ${chip.tone}`}>{chip.text}</span>
      </div>
      <div className="relative min-h-0 flex-1">
        <video ref={video} playsInline muted autoPlay className="h-full w-full object-contain" />
        {flash ? <div className="absolute inset-0 bg-white/70" /> : null}
        {camera !== "on" ? (
          <div className="absolute inset-0 grid place-items-center px-8 text-center text-sm leading-6 text-[#d9d4cc]">
            {camera === "starting"
              ? "Opening the camera…"
              : camera === "denied"
                ? "The camera is blocked for this app. Allow the camera in the browser settings (iPhone: Settings > Safari > Camera; Android: tap the icon next to the address), then open the camera again."
                : "No camera could be opened on this device. Site photos are taken with a phone camera."}
          </div>
        ) : null}
        {gps === "off" || gps === "unsupported" ? (
          <p className="absolute inset-x-4 bottom-3 rounded-xl bg-black/70 px-3 py-2 text-center text-xs leading-5 text-[#f3c98b]">
            Location is off. Photos will be marked &ldquo;GPS not available&rdquo;. Allow location for this app to stamp the position.
          </p>
        ) : null}
      </div>
      <div className="grid grid-cols-3 items-center px-6 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-4">
        <div>
          {lastUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={lastUrl} alt="Last photo taken" className="h-12 w-12 rounded-lg border border-white/40 object-cover" />
          ) : null}
        </div>
        <button
          type="button"
          onClick={take}
          disabled={camera !== "on"}
          aria-label="Take photo"
          className="mx-auto h-[72px] w-[72px] rounded-full border-4 border-white bg-white/90 shadow-[inset_0_0_0_3px_#000] active:scale-95 disabled:opacity-40"
        />
        <button
          type="button"
          onClick={() => {
            if (camera === "missing") return;
            setCamera("starting");
            setFacing((side) => (side === "environment" ? "user" : "environment"));
          }}
          className="ml-auto h-10 rounded-full bg-black/40 px-4 text-sm font-medium text-white ring-1 ring-white/60"
        >
          Flip
        </button>
      </div>
    </div>
  );
}

export function SitePhotoForm({
  projectId,
  projectCode,
  projectName,
  lastStage,
  lastZone,
  stages,
  zones,
}: {
  projectId: string;
  projectCode: string;
  projectName: string;
  lastStage: string;
  lastZone: string;
  stages: string[];
  zones: string[];
}) {
  const router = useRouter();
  const [shots, setShots] = useState<Shot[]>([]);
  const [cameraOpen, setCameraOpen] = useState(false);
  const [progress, setProgress] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const kept = useRef<Shot[]>([]);
  useEffect(() => {
    kept.current = shots;
  }, [shots]);
  useEffect(() => () => kept.current.forEach((shot) => URL.revokeObjectURL(shot.url)), []);
  // Photos not saved yet live only on this phone: warn before the page is left.
  useEffect(() => {
    if (shots.length === 0) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [shots.length]);

  function drop(id: string) {
    setShots((current) => {
      const gone = current.find((shot) => shot.id === id);
      if (gone) URL.revokeObjectURL(gone.url);
      return current.filter((shot) => shot.id !== id);
    });
  }

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (progress) return;
    const fields = new FormData(event.currentTarget);
    if (shots.length === 0) {
      setError("Take at least one photo with the camera.");
      return;
    }
    const zone = String(fields.get("zone") ?? "").trim();
    const stage = String(fields.get("stage") ?? "").trim();
    const project = [...new Set([projectCode.trim(), projectName.trim()].filter(Boolean))].join("  ·  ");
    setError(null);
    setDone(null);
    const batch = [...shots];
    const savedIds: string[] = [];
    for (const [index, shot] of batch.entries()) {
      setProgress(`Saving photo ${index + 1} of ${batch.length}`);
      try {
        const { photo, thumb } = await stampShot(shot, { project, zone, stage });
        const body = new FormData();
        body.set("projectId", projectId);
        body.set("description", String(fields.get("description") ?? ""));
        body.set("zone", zone);
        body.set("stage", stage);
        body.set("capturedAt", String(shot.capturedAt));
        body.set("gps", shot.fix ? "fix" : "none");
        if (shot.fix) {
          body.set("lat", String(shot.fix.lat));
          body.set("lng", String(shot.fix.lng));
          body.set("acc", String(shot.fix.acc));
        }
        body.set("photo", photo);
        body.set("thumb", thumb);
        const result = await saveSitePhoto(body);
        if (result?.error) {
          setError(savedIds.length > 0 ? `${savedIds.length} saved. Photo ${index + 1} was not: ${result.error}` : result.error);
          break;
        }
        savedIds.push(shot.id);
      } catch {
        setError(`${savedIds.length} saved. The signal dropped at photo ${index + 1}: tap Save again for the rest.`);
        break;
      }
    }
    setProgress(null);
    if (savedIds.length > 0) {
      savedIds.forEach(drop);
      setDone(savedIds.length === 1 ? "1 photo saved." : `${savedIds.length} photos saved.`);
      router.refresh();
    }
  }

  const noGps = shots.filter((shot) => !shot.fix).length;
  return (
    <form onSubmit={submit} className="space-y-3 rounded-[22px] border border-[#e6e1d8] bg-white p-5">
      <h3 className="text-base font-semibold">Add today&apos;s photos</h3>
      <button
        type="button"
        onClick={() => {
          setCameraOpen(true);
          setDone(null);
          setError(null);
        }}
        className="flex min-h-24 w-full flex-col items-center justify-center gap-1 rounded-2xl bg-[#1c1c1a] px-4 py-5 text-center text-white"
      >
        <span className="text-sm font-medium">{shots.length === 0 ? "Open camera" : shots.length === 1 ? "1 photo taken · take more" : `${shots.length} photos taken · take more`}</span>
        <span className="text-xs text-[#d9d4cc]">Each photo is stamped with the project, zone, stage, UAE time and GPS position.</span>
      </button>
      {shots.length > 0 ? (
        <ul className="grid grid-cols-3 gap-2 sm:grid-cols-6">
          {shots.map((shot) => (
            <li key={shot.id} className="relative overflow-hidden rounded-xl bg-[#e7e2d8]">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={shot.url} alt="Photo taken on site" className="aspect-square w-full object-cover" />
              <span className={`absolute bottom-1 left-1 rounded-full px-1.5 py-0.5 text-[10px] text-white ${shot.fix ? "bg-[#2f7d57]" : "bg-[#b42318]"}`}>
                {shot.fix ? `±${Math.round(shot.fix.acc)} m` : "No GPS"}
              </span>
              <button
                type="button"
                onClick={() => drop(shot.id)}
                aria-label="Remove this photo"
                className="absolute right-1 top-1 grid h-7 w-7 place-items-center rounded-full bg-black/60 text-sm text-white"
              >
                &times;
              </button>
            </li>
          ))}
        </ul>
      ) : null}
      {noGps > 0 ? (
        <p className="text-xs text-[#8a4032]">
          {noGps === 1 ? "1 photo has" : `${noGps} photos have`} no GPS position and will be saved as &ldquo;GPS not available&rdquo;.
        </p>
      ) : null}
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block text-sm text-[#6f6b64]">
          Zone
          <input
            name="zone"
            required
            list={`zones-${projectId}`}
            defaultValue={lastZone}
            maxLength={80}
            placeholder="e.g. Ground floor, kitchen"
            className="mt-1 h-12 w-full rounded-xl border border-[#e6e1d8] px-3 text-base text-[#1c1c1a]"
          />
          <datalist id={`zones-${projectId}`}>
            {zones.map((zone) => <option key={zone} value={zone} />)}
          </datalist>
        </label>
        <label className="block text-sm text-[#6f6b64]">
          Stage
          <input name="stage" required list={`stages-${projectId}`} defaultValue={lastStage} maxLength={80} placeholder="e.g. Foundation" className="mt-1 h-12 w-full rounded-xl border border-[#e6e1d8] px-3 text-base text-[#1c1c1a]" />
          <datalist id={`stages-${projectId}`}>
            {stages.map((stage) => <option key={stage} value={stage} />)}
          </datalist>
        </label>
      </div>
      <label className="block text-sm text-[#6f6b64]">
        Description
        <textarea name="description" required rows={2} maxLength={300} placeholder="What the photo shows" className="mt-1 w-full rounded-xl border border-[#e6e1d8] px-3 py-2 text-base text-[#1c1c1a]" />
      </label>
      {error ? <p className="text-sm text-[#8a4032]">{error}</p> : null}
      {done ? <p className="text-sm text-[#2f7d57]">{done}</p> : null}
      <SaveButton pending={progress !== null} idle={shots.length > 1 ? `Save ${shots.length} photos` : "Save photo"} busy={progress ?? "Saving"} className="w-full sm:w-auto" />
      {cameraOpen ? (
        <SiteCamera
          count={shots.length}
          lastUrl={shots[shots.length - 1]?.url ?? null}
          onShot={(shot) => setShots((current) => [...current, shot])}
          onClose={() => setCameraOpen(false)}
        />
      ) : null}
    </form>
  );
}

export function RemoveSitePhoto({ id, projectId }: { id: string; projectId: string }) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return (
    <span className="inline-flex items-center gap-2">
      <button
        type="button"
        disabled={pending}
        className="h-8 shrink-0 whitespace-nowrap rounded-full border border-[#f0c9c4] px-3 text-xs text-[#b42318] disabled:opacity-60"
        onClick={async () => {
          if (!window.confirm("Remove this photo? It cannot be brought back.")) return;
          setPending(true);
          const body = new FormData();
          body.set("id", id);
          body.set("projectId", projectId);
          const result = await deleteSitePhoto(body).catch(() => ({ error: "The signal dropped. Nothing was removed." }));
          setPending(false);
          if (result?.error) setError(result.error);
          else router.refresh();
        }}
      >
        {pending ? "Removing" : "Remove"}
      </button>
      {error ? <span className="text-xs text-[#8a4032]">{error}</span> : null}
    </span>
  );
}
