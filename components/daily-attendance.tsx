"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { decideException, markAway, requestException } from "@/app/actions/face";
import { FaceScanner, preloadFace } from "@/components/face-scanner";
import { attendanceLabel, faceStatusLabel } from "@/lib/worker-rules";

export type DailyWorker = {
  id: string;
  name: string;
  code: string;
  trade: string | null;
  faceStatus: string;
  enrolled: boolean;
  hasId: boolean;
  idExpired: boolean;
  status: string | null;
  timeIn: string | null;
  timeOut: string | null;
  verification: string;
  waiting: boolean;
};

const field = "mt-1 h-11 w-full min-w-0 rounded-xl border border-[#e6e1d8] bg-white px-3 text-[#1c1c1a]";
const away = ["absent", "sick_leave", "leave"];

export function DailyAttendance({ projectId, workers, isAdmin, site }: { projectId: string; workers: DailyWorker[]; isAdmin: boolean; site: { lat: number; lng: number; radius: number } | null }) {
  // Someone is likely to scan from this list: get the face check ready a moment after it opens.
  const scannable = workers.some((worker) => worker.enrolled && !(worker.timeIn && worker.timeOut));
  useEffect(() => {
    if (!scannable) return;
    const timer = window.setTimeout(preloadFace, 1500);
    return () => window.clearTimeout(timer);
  }, [scannable]);
  const router = useRouter();
  const [open, setOpen] = useState<{ kind: "scan" | "manual"; id: string } | null>(null);
  const [query, setQuery] = useState("");
  const [busy, setBusy] = useState("");
  const [note, setNote] = useState<{ tone: "good" | "bad"; text: string } | null>(null);
  const chosen = workers.find((worker) => worker.id === open?.id) ?? null;

  function show(next: typeof open) {
    setNote(null);
    setOpen(next);
    window.scrollTo({ top: 0 });
  }

  async function setAway(worker: DailyWorker, status: string) {
    if (!status) return;
    const form = new FormData();
    form.set("projectId", projectId);
    form.set("workerId", worker.id);
    form.set("status", status);
    setBusy(worker.id);
    try {
      const result = await markAway(form);
      setNote(result.error ? { tone: "bad", text: `${worker.name}: ${result.error}` } : { tone: "good", text: `${worker.name} is marked ${attendanceLabel(status).toLowerCase()}.` });
      if (!result.error) router.refresh();
    } catch {
      setNote({ tone: "bad", text: "Not saved. Check the signal and try again." });
    }
    setBusy("");
  }

  if (open?.kind === "scan" && chosen) return <FaceScanner key={chosen.id} projectId={projectId} mode="scan" worker={chosen} isAdmin={isAdmin} site={site} onClose={() => show(null)} />;
  if (open?.kind === "manual" && chosen) {
    return (
      <ManualRequest
        projectId={projectId}
        worker={chosen}
        onClose={() => show(null)}
        onSaved={(approved) => {
          show(null);
          setNote({ tone: "good", text: approved ? `${chosen.name} is marked, as manually verified.` : `Request sent for ${chosen.name}. It counts after an Owner / Admin approves it.` });
          router.refresh();
        }}
      />
    );
  }

  const needle = query.trim().toLowerCase();
  const shown = needle ? workers.filter((worker) => `${worker.name} ${worker.code} ${worker.trade ?? ""}`.toLowerCase().includes(needle)) : workers;
  return (
    <div className="space-y-3">
      {note ? <p role="status" className={`rounded-2xl px-4 py-3 text-sm font-medium ${note.tone === "good" ? "bg-[#e7efe4] text-[#2f5a2b]" : "bg-[#f6e5e1] text-[#8a4032]"}`}>{note.text}</p> : null}
      {workers.length > 6 ? <input aria-label="Search workers" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search name or Worker ID" className="h-11 w-full rounded-full border border-[#e6e1d8] bg-white px-4 text-sm" /> : null}
      {shown.length === 0 ? <p className="rounded-[22px] border border-[#e6e1d8] bg-white px-5 py-10 text-sm text-[#8a857c]">{workers.length === 0 ? "No workers on this project yet. Add them under Workers." : "No worker matches that search."}</p> : null}
      <ul className="space-y-3">
        {shown.map((worker) => {
          const isAway = away.includes(worker.status ?? "");
          const closed = Boolean(worker.timeIn && worker.timeOut);
          return (
            <li key={worker.id} className="rounded-[22px] border border-[#e6e1d8] bg-white p-4">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="break-words font-medium">{worker.name}</p>
                  <p className="text-sm text-[#6f6b64]">{[worker.code, worker.trade].filter(Boolean).join(" · ")}</p>
                </div>
                <span className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-medium ${worker.timeIn ? "bg-[#e7efe4] text-[#3f6b3a]" : isAway ? "bg-[#f6e5e1] text-[#8a4032]" : "bg-[#f3efe7] text-[#6f6b64]"}`}>{worker.status ? attendanceLabel(worker.status) : "Not marked"}</span>
              </div>
              {worker.timeIn ? <p className="mt-2 text-sm text-[#6f6b64]">IN {worker.timeIn}{worker.timeOut ? ` · OUT ${worker.timeOut}` : ""} · {worker.verification === "face" ? "Face verified" : worker.verification === "manual" ? "Manually verified" : "Not verified"}</p> : null}
              {worker.waiting ? <p className="mt-2 text-sm text-[#7a5a1e]">A manual request is waiting for an Owner / Admin.</p> : null}
              {worker.idExpired ? <p className="mt-2 text-sm text-[#8a4032]">Emirates ID has expired.</p> : null}
              {!closed ? (
                <div className="mt-3 flex flex-wrap gap-2 text-sm">
                  {worker.enrolled ? (
                    <button type="button" onClick={() => show({ kind: "scan", id: worker.id })} className="h-11 rounded-full bg-[#1c1c1a] px-4 text-white">{worker.timeIn ? "Verify & mark OUT" : "Verify & mark attendance"}</button>
                  ) : (
                    <span className="inline-flex min-h-11 items-center text-[#7a5a1e]">{worker.hasId ? `${faceStatusLabel(worker.faceStatus)}. Use Cannot scan? or enrol the face under Workers.` : "No Emirates ID and no face yet. Add one under Workers."}</span>
                  )}
                  {!worker.timeIn ? (
                    <select aria-label={`Mark ${worker.name} away`} value={isAway ? worker.status ?? "" : ""} disabled={busy === worker.id} onChange={(event) => setAway(worker, event.target.value)} className="h-11 rounded-full border border-[#e6e1d8] bg-white px-3">
                      <option value="">Away...</option>
                      {away.map((value) => <option key={value} value={value}>{attendanceLabel(value)}</option>)}
                    </select>
                  ) : null}
                  {!worker.waiting && (worker.enrolled || worker.hasId) ? <button type="button" onClick={() => show({ kind: "manual", id: worker.id })} className="h-11 px-2 text-[#6f6b64] underline-offset-4 hover:underline">Cannot scan?</button> : null}
                </div>
              ) : null}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

const reasons = ["Camera is damaged or missing", "Camera permission is blocked", "Light is too poor to scan", "Face check is not working", "Worker does not use face check-in"];

function ManualRequest({ projectId, worker, onClose, onSaved }: { projectId: string; worker: DailyWorker; onClose: () => void; onSaved: (approved: boolean) => void }) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    form.set("projectId", projectId);
    form.set("workerId", worker.id);
    form.set("reason", [form.get("why"), String(form.get("more") ?? "").trim()].filter(Boolean).join(": "));
    if (worker.timeIn) form.set("timeIn", worker.timeIn);
    setPending(true);
    setError(null);
    try {
      const result = await requestException(form);
      if (result.error) setError(result.error);
      else onSaved(result.approved);
    } catch {
      setError("Not sent. Check the signal and try again.");
    }
    setPending(false);
  }

  return (
    <form onSubmit={submit} className="space-y-4 rounded-[22px] border border-[#e6e1d8] bg-white p-4 text-sm text-[#6f6b64]">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-lg font-semibold text-[#1c1c1a]">Manual request</h2>
          <p className="break-words">{worker.name} · {worker.code}</p>
        </div>
        <button type="button" onClick={onClose} className="h-11 shrink-0 px-2 underline-offset-4 hover:underline">Back</button>
      </div>
      <p className="leading-6">Your name, the time and the reason are saved. The line shows as manually verified, never as face verified.</p>
      <label className="block">Why can they not scan?
        <select name="why" required defaultValue="" className={field}><option value="" disabled>Choose a reason</option>{reasons.map((item) => <option key={item}>{item}</option>)}</select>
      </label>
      <label className="block">More detail<textarea name="more" rows={2} maxLength={400} className="mt-1 w-full rounded-xl border border-[#e6e1d8] px-3 py-2 text-[#1c1c1a]" /></label>
      <label className="block">Mark as<select name="status" defaultValue={worker.status === "half_day" ? "half_day" : "present"} className={field}><option value="present">Present</option><option value="half_day">Half day</option></select></label>
      <div className="grid grid-cols-2 gap-3">
        <label className="block min-w-0">IN<input name="timeIn" type="time" required disabled={Boolean(worker.timeIn)} defaultValue={worker.timeIn ?? ""} className={field} /></label>
        <label className="block min-w-0">OUT{worker.timeIn ? "" : " (optional)"}<input name="timeOut" type="time" required={Boolean(worker.timeIn)} className={field} /></label>
      </div>
      {error ? <p role="alert" className="rounded-xl bg-[#f6e5e1] px-3 py-3 font-medium text-[#8a4032]">{error}</p> : null}
      <button disabled={pending} className="h-12 w-full rounded-full bg-[#1c1c1a] px-6 text-sm font-medium text-white disabled:opacity-40">{pending ? "Sending..." : "Send request"}</button>
    </form>
  );
}

export type ExceptionRow = { id: string; worker: string; code: string; date: string; status: string; timeIn: string; timeOut: string | null; reason: string; state: string; askedBy: string; askedAt: string; decidedBy: string | null; note: string | null };

export function ExceptionList({ projectId, rows, isAdmin }: { projectId: string; rows: ExceptionRow[]; isAdmin: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState("");
  const [error, setError] = useState<string | null>(null);

  async function decide(id: string, approve: boolean) {
    const form = new FormData();
    form.set("projectId", projectId);
    form.set("id", id);
    form.set("approve", approve ? "1" : "0");
    setBusy(id);
    setError(null);
    try {
      const result = await decideException(form);
      setError(result.error);
      if (!result.error) router.refresh();
    } catch {
      setError("Not saved. Check the signal and try again.");
    }
    setBusy("");
  }

  return (
    <div className="space-y-3">
      {error ? <p role="alert" className="rounded-2xl bg-[#f6e5e1] px-4 py-3 text-sm font-medium text-[#8a4032]">{error}</p> : null}
      {rows.length === 0 ? <p className="rounded-[22px] border border-[#e6e1d8] bg-white px-5 py-10 text-sm text-[#8a857c]">No manual requests on this project.</p> : null}
      <ul className="space-y-3">
        {rows.map((row) => (
          <li key={row.id} className="rounded-[22px] border border-[#e6e1d8] bg-white p-4 text-sm">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="break-words text-base font-medium">{row.worker}</p>
                <p className="text-[#6f6b64]">{row.code} · {row.date}</p>
              </div>
              <span className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-medium ${row.state === "approved" ? "bg-[#e7efe4] text-[#3f6b3a]" : row.state === "refused" ? "bg-[#f6e5e1] text-[#8a4032]" : "bg-[#f6ecd9] text-[#7a5a1e]"}`}>{row.state === "pending" ? "Waiting" : row.state === "approved" ? "Approved" : "Refused"}</span>
            </div>
            <p className="mt-2">{attendanceLabel(row.status)} · IN {row.timeIn}{row.timeOut ? ` · OUT ${row.timeOut}` : ""}</p>
            <p className="mt-1 break-words leading-6 text-[#6f6b64]">{row.reason}</p>
            <p className="mt-1 text-xs text-[#8a857c]">Asked by {row.askedBy}, {row.askedAt}{row.decidedBy ? ` · ${row.state === "approved" ? "Approved" : "Refused"} by ${row.decidedBy}` : ""}</p>
            {row.state === "pending" && isAdmin ? (
              <div className="mt-3 grid grid-cols-2 gap-2">
                <button type="button" disabled={busy === row.id} onClick={() => decide(row.id, true)} className="h-11 rounded-full bg-[#1c1c1a] px-4 text-white disabled:opacity-40">Approve</button>
                <button type="button" disabled={busy === row.id} onClick={() => decide(row.id, false)} className="h-11 rounded-full border border-[#e6e1d8] px-4 disabled:opacity-40">Refuse</button>
              </div>
            ) : null}
          </li>
        ))}
      </ul>
    </div>
  );
}
