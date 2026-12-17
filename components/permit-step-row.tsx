"use client";

import { useState, useTransition } from "react";
import { savePermitStep } from "@/app/actions/permits";
import { FileButton } from "@/components/file-button";
import { SaveButton } from "@/components/save-button";
import { displayDate, money } from "@/lib/format";
import { permitStates, type PermitState, type PermitStep, type SavedPermitStep } from "@/lib/permit-process";
import { prepareStudioFile } from "@/lib/prepare-studio-file";

const tones: Record<PermitState, string> = {
  not_started: "bg-[#f3f0ea] text-[#4d4a45]",
  in_progress: "bg-[#f8ebe3] text-[#7a4e3a]",
  done: "bg-[#d7f0e1] text-[#1d6b42]",
  not_needed: "bg-[#f3f0ea] text-[#8a857c]",
};
const field = "mt-1 h-11 w-full min-w-0 rounded-xl border border-[#e6e1d8] bg-white px-3 text-sm text-[#1c1c1a]";

export function PermitStepRow({ projectId, step, saved, late, today, canEdit, canSeeCosts, files }: {
  projectId: string; step: PermitStep; saved: SavedPermitStep | null; late: boolean; today: string; canEdit: boolean; canSeeCosts: boolean; files: { id: string; title: string }[];
}) {
  const [open, setOpen] = useState(false);
  const state = saved?.state ?? "not_started";
  const details = [
    saved?.done_on ? `Done ${displayDate(saved.done_on)}` : saved?.due_on ? `Due ${displayDate(saved.due_on)}` : "",
    saved?.reference ? `Ref ${saved.reference}` : "",
    saved?.fee_paid != null ? `Fee paid ${money(Number(saved.fee_paid))}` : "",
    saved?.updated_by_name ? `Updated by ${saved.updated_by_name}` : "",
  ].filter(Boolean).join(" · ");

  return (
    <li className="border-t border-[#f0ece6] px-4 py-3 text-sm first:border-t-0">
      <div className="grid grid-cols-[1.5rem_minmax(0,1fr)_auto] items-start gap-x-3 gap-y-2">
        <span className="pt-0.5 text-[#8a857c]">{step.no}</span>
        <div className="min-w-0">
          <p className={`font-medium ${state === "not_needed" ? "text-[#8a857c] line-through" : ""}`}>{step.procedure}</p>
          <p className="mt-0.5 text-[#6f6b64]">{step.authority} · {step.timeline}{step.fees.length ? ` · ${step.fees.join(", ")}` : ""}</p>
          {details ? <p className={`mt-1 break-words text-xs ${late ? "text-[#8a3428]" : "text-[#6f6b64]"}`}>{details}</p> : null}
          {saved?.note ? <p className="mt-1 whitespace-pre-wrap break-words text-xs text-[#6f6b64]">{saved.note}</p> : null}
        </div>
        <span className={`shrink-0 rounded-full px-3 py-1 text-xs ${late ? "bg-[#f8d5cf] text-[#8a3428]" : tones[state]}`}>{late ? "Late" : permitStates.find((item) => item.value === state)?.label}</span>
        {canEdit || saved?.document_id ? (
          <div className="col-start-2 col-end-4 flex flex-wrap gap-2">
            {saved?.document_id ? <FileButton href={`/resources/open/${saved.document_id}`} title={saved.document_title ?? "Permit file"} className="inline-flex h-11 items-center rounded-full border border-[#e6e1d8] px-4 text-sm">Open file</FileButton> : null}
            {canEdit ? <button type="button" aria-expanded={open} aria-label={`${open ? "Close" : "Update"} step ${step.no}`} onClick={() => setOpen(!open)} className="h-11 rounded-full border border-[#e6e1d8] px-4 text-sm">{open ? "Close" : "Update"}</button> : null}
          </div>
        ) : null}
      </div>
      {open ? <StepForm projectId={projectId} step={step} saved={saved} today={today} canSeeCosts={canSeeCosts} files={files} onSaved={() => setOpen(false)} /> : null}
    </li>
  );
}

function StepForm({ projectId, step, saved, today, canSeeCosts, files, onSaved }: {
  projectId: string; step: PermitStep; saved: SavedPermitStep | null; today: string; canSeeCosts: boolean; files: { id: string; title: string }[]; onSaved: () => void;
}) {
  const [state, setState] = useState<PermitState>(saved?.state ?? "not_started");
  const [upload, setUpload] = useState<{ body: string; name: string } | null>(null);
  const [preparing, setPreparing] = useState(false);
  const [pending, startSaving] = useTransition();
  const [error, setError] = useState<string | null>(null);

  async function choose(chosen: File | undefined) {
    setError(null);
    setUpload(null);
    if (!chosen) return;
    setPreparing(true);
    const prepared = await prepareStudioFile(chosen);
    setPreparing(false);
    if ("error" in prepared) setError(prepared.error);
    else setUpload(prepared);
  }

  // onSubmit, not a form action: React would empty the boxes after a refused save.
  // The form stays on "Saving" until the new values are on screen: closing it as soon as the save
  // came back left the old ones showing for up to two seconds.
  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    if (upload) {
      formData.set("file", upload.body);
      formData.set("fileName", upload.name);
    }
    setError(null);
    startSaving(async () => {
      const result = await savePermitStep(formData).catch(() => ({ error: "It was not saved. Check the signal and try again." }));
      startSaving(() => {
        if (result.error) setError(result.error);
        else onSaved();
      });
    });
  }

  return (
    <form onSubmit={submit} className="mt-3 grid grid-cols-2 gap-3 rounded-2xl bg-[#fbf9f6] p-4 text-xs text-[#6f6b64] lg:grid-cols-4">
      <input type="hidden" name="projectId" value={projectId} />
      <input type="hidden" name="step" value={step.no} />
      <label className="col-span-2 block lg:col-span-1">Status
        <select name="state" value={state} onChange={(event) => setState(event.target.value as PermitState)} className={field}>
          {permitStates.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}
        </select>
      </label>
      <label className="col-span-2 block min-w-0 sm:col-span-1">Due date<input type="date" name="dueOn" defaultValue={saved?.due_on ?? ""} className={field} /></label>
      {state === "done" ? <label className="col-span-2 block min-w-0 sm:col-span-1">Done on<input type="date" name="doneOn" max={today} defaultValue={saved?.done_on ?? today} className={field} /></label> : null}
      <label className="block min-w-0">Reference number<input name="reference" maxLength={80} defaultValue={saved?.reference ?? ""} className={field} /></label>
      {canSeeCosts ? <label className="block min-w-0">Fee paid (AED)<input name="fee" inputMode="decimal" defaultValue={saved?.fee_paid ?? ""} className={field} /></label> : null}
      <label className="col-span-2 block min-w-0">File from this project
        <select name="documentId" defaultValue={saved?.document_id ?? ""} disabled={Boolean(upload)} className={`${field} disabled:opacity-50`}>
          <option value="">No file</option>
          {/* The saved file may be archived or older than the list: without this line, saving would take it off the step. */}
          {saved?.document_id && !files.some((file) => file.id === saved.document_id) ? <option value={saved.document_id}>{saved.document_title ?? "Saved file"}</option> : null}
          {files.map((file) => <option key={file.id} value={file.id}>{file.title}</option>)}
        </select>
      </label>
      <label className="col-span-2 flex h-11 min-w-0 cursor-pointer items-center justify-center self-end rounded-full border border-[#e6e1d8] bg-white px-4 text-sm text-[#1c1c1a]">
        <span className="truncate">{preparing ? "Preparing the file..." : upload?.name ?? "Or add a new PDF or photo"}</span>
        <input type="file" accept="application/pdf,image/jpeg,image/png,image/webp,image/gif" className="sr-only" disabled={preparing} onChange={(event) => choose(event.target.files?.[0])} />
      </label>
      <label className="col-span-2 block lg:col-span-4">Note<textarea name="note" rows={2} maxLength={500} defaultValue={saved?.note ?? ""} className="mt-1 w-full rounded-xl border border-[#e6e1d8] bg-white px-3 py-2 text-sm text-[#1c1c1a]" /></label>
      {error ? <p role="alert" className="col-span-2 text-sm text-[#8a4032] lg:col-span-4">{error}</p> : null}
      <SaveButton pending={pending} disabled={preparing} idle="Save step" className="col-span-2 lg:col-span-1" />
    </form>
  );
}
