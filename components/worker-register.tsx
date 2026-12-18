"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { joinWorker, removeWorkerFace, saveWorker } from "@/app/actions/face";
import { FaceScanner } from "@/components/face-scanner";
import { FileButton } from "@/components/file-button";
import { SaveButton } from "@/components/save-button";
import { daysLabel, engagementLabel, engagements, faceStatusLabel } from "@/lib/worker-rules";

export type RegisterWorker = {
  id: string;
  name: string;
  code: string;
  trade: string | null;
  phone: string | null;
  engagement: string | null;
  agreedDays: number | null;
  joinedOn: string | null;
  nationality: string | null;
  emergency: string | null;
  daysHere: number;
  daysTotal: number;
  enrolled: boolean;
  faceStatus: string;
  enrolledOn: string | null;
  hasId: boolean;
  idExpired: boolean;
  // Only sent to an Owner / Admin.
  emiratesId: string | null;
  idExpiry: string | null;
  hasCard: boolean;
};

const field = "mt-1 h-11 w-full min-w-0 rounded-xl border border-[#e6e1d8] bg-white px-3 text-[#1c1c1a]";

type View = { kind: "list" } | { kind: "form"; worker: RegisterWorker | null } | { kind: "face"; workerId: string };

export function WorkerRegister({ projectId, workers, isAdmin, today, trades }: { projectId: string; workers: RegisterWorker[]; isAdmin: boolean; today: string; trades: string[] }) {
  const router = useRouter();
  const [view, setView] = useState<View>({ kind: "list" });
  const [note, setNote] = useState<{ tone: "good" | "bad"; text: string } | null>(null);
  const [query, setQuery] = useState("");
  const [busy, setBusy] = useState(false);

  function open(next: View) {
    setNote(null);
    setView(next);
    window.scrollTo({ top: 0 });
  }

  async function forget(worker: RegisterWorker) {
    if (!window.confirm(`Delete the saved face of ${worker.name}? They need a manual request until it is enrolled again.`)) return;
    const form = new FormData();
    form.set("projectId", projectId);
    form.set("workerId", worker.id);
    setBusy(true);
    const result = await removeWorkerFace(form);
    setBusy(false);
    setNote(result.error ? { tone: "bad", text: result.error } : { tone: "good", text: `Face deleted for ${worker.name}.` });
    if (!result.error) router.refresh();
  }

  async function join(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const target = event.currentTarget;
    const form = new FormData(target);
    form.set("projectId", projectId);
    setBusy(true);
    const result = await joinWorker(form);
    setBusy(false);
    setNote(result.error ? { tone: "bad", text: result.error } : { tone: "good", text: result.note ?? "Added." });
    if (!result.error) {
      target.reset();
      router.refresh();
    }
  }

  const banner = note ? (
    <p role="status" className={`rounded-2xl px-4 py-3 text-sm font-medium ${note.tone === "good" ? "bg-[#e7efe4] text-[#2f5a2b]" : "bg-[#f6e5e1] text-[#8a4032]"}`}>{note.text}</p>
  ) : null;
  const back = (
    <button type="button" onClick={() => open({ kind: "list" })} className="h-11 text-sm text-[#6f6b64] underline-offset-4 hover:underline">Back to workers</button>
  );

  if (view.kind === "face") {
    return (
      <div className="space-y-3">
        {banner}
        <FaceScanner projectId={projectId} mode="enrol" worker={workers.find((item) => item.id === view.workerId) ?? null} isAdmin={isAdmin} site={null} onClose={() => open({ kind: "list" })} />
      </div>
    );
  }

  if (view.kind === "form") {
    return (
      <div className="space-y-3">
        {back}
        <WorkerForm
          projectId={projectId}
          worker={view.worker}
          isAdmin={isAdmin}
          today={today}
          trades={trades}
          onSaved={(workerId, message) => {
            const enrolled = workers.find((worker) => worker.id === workerId)?.enrolled ?? false;
            router.refresh();
            const face = !enrolled && !view.worker?.hasId;
            open(face ? { kind: "face", workerId } : { kind: "list" });
            setNote({ tone: "good", text: message ?? (face ? "Emirates ID saved. Now enrol their face." : "Worker details saved.") });
          }}
        />
      </div>
    );
  }

  const needle = query.trim().toLowerCase();
  const shown = needle ? workers.filter((worker) => `${worker.code} ${worker.name} ${worker.trade ?? ""} ${worker.phone ?? ""}`.toLowerCase().includes(needle)) : workers;
  return (
    <div className="space-y-3">
      <button type="button" onClick={() => open({ kind: "form", worker: null })} className="h-12 w-full rounded-full bg-[#1c1c1a] px-6 text-sm font-medium text-white">Add a worker</button>
      <form onSubmit={join} className="flex gap-2">
        <input name="code" aria-label="Worker ID" autoComplete="off" placeholder="WRK-001" className="h-11 min-w-0 flex-1 rounded-full border border-[#e6e1d8] bg-white px-4 text-sm" />
        <button disabled={busy} className="h-11 shrink-0 rounded-full border border-[#e6e1d8] bg-white px-4 text-sm disabled:opacity-50">Add by Worker ID</button>
      </form>
      {banner}
      {workers.length > 6 ? (
        <input aria-label="Search workers" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search name, Worker ID, trade or number" className="h-11 w-full rounded-full border border-[#e6e1d8] bg-white px-4 text-sm" />
      ) : null}
      {shown.length === 0 ? (
        <p className="rounded-[22px] border border-[#e6e1d8] bg-white px-5 py-10 text-sm text-[#8a857c]">{workers.length === 0 ? "No workers on this project yet." : "No worker matches that search."}</p>
      ) : (
        <ul className="space-y-3">
          {shown.map((worker) => {
            const ready = worker.enrolled || worker.hasId;
            return (
              <li key={worker.id} className="rounded-[22px] border border-[#e6e1d8] bg-white p-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="break-words font-medium">{worker.name}</p>
                    <p className="text-sm text-[#6f6b64]">{[worker.code, worker.trade, engagementLabel(worker.engagement) ?? "Freelance or contract not set"].filter(Boolean).join(" · ")}</p>
                  </div>
                  <span className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-medium ${ready ? "bg-[#e7efe4] text-[#3f6b3a]" : "bg-[#f6ecd9] text-[#7a5a1e]"}`}>{ready ? "Enrolled" : "Needs ID or face"}</span>
                </div>
                <dl className="mt-3 grid grid-cols-2 gap-x-3 gap-y-2 text-sm">
                  <div>
                    <dt className="text-xs text-[#8a857c]">Worked here</dt>
                    <dd className="font-medium">{daysLabel(worker.daysHere, worker.agreedDays)}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-[#8a857c]">All projects</dt>
                    <dd>{daysLabel(worker.daysTotal, null)}</dd>
                  </div>
                  <div className="min-w-0">
                    <dt className="text-xs text-[#8a857c]">Contact</dt>
                    <dd className="break-words">{worker.phone ? <a href={`tel:${worker.phone.replace(/[^+\d]/g, "")}`} className="underline-offset-4 hover:underline">{worker.phone}</a> : "Not saved"}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-[#8a857c]">Started</dt>
                    <dd>{worker.joinedOn ? shortDay(worker.joinedOn) : "Not saved"}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-[#8a857c]">Emirates ID</dt>
                    <dd className={worker.hasId ? (worker.idExpired ? "text-[#8a4032]" : "") : worker.enrolled ? "text-[#8a857c]" : "text-[#8a4032]"}>{!worker.hasId ? (worker.enrolled ? "Not saved" : "Missing") : worker.idExpired ? "Expired" : worker.idExpiry ? `Until ${shortDay(worker.idExpiry)}` : "Saved"}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-[#8a857c]">Face</dt>
                    <dd className={worker.enrolledOn ? "" : worker.hasId ? "text-[#8a857c]" : "text-[#8a4032]"}>{worker.enrolledOn ? `Enrolled ${shortDay(worker.enrolledOn)}` : faceStatusLabel(worker.faceStatus)}</dd>
                  </div>
                </dl>
                <div className="mt-3 flex flex-wrap gap-2 text-sm">
                  <button type="button" onClick={() => open({ kind: "form", worker })} className="h-11 rounded-full border border-[#e6e1d8] px-4">{worker.hasId ? "Details" : "Add Emirates ID"}</button>
                  {!worker.enrolled || isAdmin ? (
                    <button type="button" onClick={() => open({ kind: "face", workerId: worker.id })} className="h-11 rounded-full border border-[#e6e1d8] px-4">{worker.enrolled ? "Replace face" : "Enrol face"}</button>
                  ) : null}
                  {worker.hasCard ? (
                    <FileButton href={`/attendance/${projectId}/card/${worker.id}`} title={`Emirates ID ${worker.name}`} className="h-11 rounded-full border border-[#e6e1d8] px-4">ID card</FileButton>
                  ) : null}
                  {worker.enrolled && isAdmin ? (
                    <button type="button" disabled={busy} onClick={() => forget(worker)} className="h-11 px-2 text-[#8a4032] underline-offset-4 hover:underline disabled:opacity-50">Delete face</button>
                  ) : null}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

function WorkerForm({ projectId, worker, isAdmin, today, trades, onSaved }: { projectId: string; worker: RegisterWorker | null; isAdmin: boolean; today: string; trades: string[]; onSaved: (workerId: string, note: string | null) => void }) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [engagement, setEngagement] = useState(worker?.engagement ?? "");
  const [photo, setPhoto] = useState<{ blob: Blob; url: string } | null>(null);
  const idLocked = Boolean(worker?.hasId) && !isAdmin;

  async function pick(file: File | undefined) {
    if (!file) return;
    setError(null);
    const blob = await shrink(file);
    if (!blob) {
      setError("That photo could not be read. Take it again.");
      return;
    }
    if (photo) URL.revokeObjectURL(photo.url);
    setPhoto({ blob, url: URL.createObjectURL(blob) });
  }

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    form.delete("cardFile");
    form.set("projectId", projectId);
    if (worker) form.set("workerId", worker.id);
    form.set("engagement", engagement);
    if (photo) form.set("photo", new File([photo.blob], "card.jpg", { type: "image/jpeg" }));
    setPending(true);
    setError(null);
    try {
      const result = await saveWorker(form);
      if (result.error !== null) setError(result.error);
      else onSaved(result.workerId, result.note);
    } catch {
      setError("The worker was not saved. Check the signal and try again.");
    }
    setPending(false);
  }

  return (
    <form onSubmit={submit} className="space-y-4 rounded-[22px] border border-[#e6e1d8] bg-white p-4 text-sm text-[#6f6b64]">
      <h2 className="text-lg font-semibold text-[#1c1c1a]">{worker ? worker.name : "Add a worker"}</h2>
      <label className="block">Full name<input name="name" required defaultValue={worker?.name ?? ""} autoComplete="off" className={field} /></label>
      <fieldset>
        <legend>Freelance or contract</legend>
        <div className="mt-1 grid grid-cols-2 gap-2">
          {engagements.map((item) => (
            <button key={item.value} type="button" aria-pressed={engagement === item.value} onClick={() => setEngagement(item.value)} className={`h-11 rounded-xl border ${engagement === item.value ? "border-[#1c1c1a] bg-[#1c1c1a] text-white" : "border-[#e6e1d8] text-[#1c1c1a]"}`}>{item.label}</button>
          ))}
        </div>
      </fieldset>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <label className="block min-w-0">Contact number<input name="phone" type="tel" required defaultValue={worker?.phone ?? ""} placeholder="+971 50 123 4567" autoComplete="off" className={field} /></label>
        <label className="block min-w-0">
          Trade
          {trades.length > 0 ? (
            <select name="trade" defaultValue={worker?.trade ?? ""} className={field}>
              <option value="">Not set</option>
              {worker?.trade && !trades.some((item) => item.toLowerCase() === worker.trade?.toLowerCase()) ? <option value={worker.trade}>{worker.trade}</option> : null}
              {trades.map((item) => <option key={item} value={item}>{item}</option>)}
            </select>
          ) : (
            <select name="trade" defaultValue="" className={field}><option value="">Add trades in General settings</option></select>
          )}
        </label>
        <label className="block min-w-0">Start date<input name="joinedOn" type="date" defaultValue={worker?.joinedOn ?? today} className={field} /></label>
        <label className="block min-w-0">Agreed days (optional)<input name="agreedDays" type="number" inputMode="numeric" min={1} max={3650} step={1} defaultValue={worker?.agreedDays ?? ""} className={field} /></label>
        <label className="block min-w-0">Nationality (optional)<input name="nationality" defaultValue={worker?.nationality ?? ""} autoComplete="off" className={field} /></label>
        <label className="block min-w-0">Emergency contact (optional)<input name="emergency" defaultValue={worker?.emergency ?? ""} placeholder="Name and number" autoComplete="off" className={field} /></label>
      </div>
      {idLocked ? (
        <p className="rounded-xl bg-[#f7f4ee] px-3 py-3 leading-6">Emirates ID is saved. Only an Owner / Admin can see or change it.</p>
      ) : (
        <div className="space-y-4 border-t border-[#f0ece6] pt-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <label className="block min-w-0">Emirates ID number<input name="emiratesId" required={Boolean(worker?.hasId)} inputMode="numeric" defaultValue={worker?.emiratesId ?? ""} placeholder="784-1990-1234567-1" autoComplete="off" className={field} /></label>
            <label className="block min-w-0">ID expiry date<input name="idExpiry" type="date" required={Boolean(worker?.hasId)} defaultValue={worker?.idExpiry ?? ""} className={field} /></label>
          </div>
          <label className="flex min-h-11 cursor-pointer items-center justify-center rounded-xl border border-dashed border-[#cfc8bb] px-3 py-3 text-center text-[#1c1c1a]">
            {photo ? "Take the card photo again" : worker?.hasCard ? "Replace the card photo" : "Take a photo of the Emirates ID card"}
            <input name="cardFile" type="file" accept="image/*" capture="environment" className="sr-only" onChange={(event) => pick(event.target.files?.[0])} />
          </label>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {photo ? <img src={photo.url} alt="Emirates ID card" className="max-h-56 w-full rounded-xl object-contain" /> : null}
          <p className="leading-6">{worker?.hasId ? "" : "Each worker needs an Emirates ID or an enrolled face, one of the two. To use the face only, leave these three empty and enrol the face next. "}Ask the worker before you save it. Only an Owner / Admin can see the number and the photo.</p>
        </div>
      )}
      {error ? <p role="alert" className="rounded-xl bg-[#f6e5e1] px-3 py-3 font-medium text-[#8a4032]">{error}</p> : null}
      <SaveButton pending={pending} idle={worker ? "Save details" : "Save worker"} className="h-12 w-full px-6" />
    </form>
  );
}

function shortDay(iso: string) {
  const [year, month, day] = iso.split("-").map(Number);
  return `${day} ${["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][month - 1]} ${year}`;
}

// A phone photo is several MB; the card stays readable at 1280 px, about 200 KB.
async function shrink(file: File) {
  try {
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(1, 1280 / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    canvas.getContext("2d")?.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close();
    for (const quality of [0.8, 0.6, 0.4]) {
      const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", quality));
      if (blob && blob.size < 800_000) return blob;
    }
  } catch {
    return null;
  }
  return null;
}
