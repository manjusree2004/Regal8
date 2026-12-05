"use client";

import { useState } from "react";
import { assignProjectMember, removeProjectFile, removeProjectMember, saveProjectFile, updateProjectDescription } from "@/app/actions/records";

const buildings = ["G", "G+1", "G+2", "G+3", "G+4"];

export function DescriptionForm({
  projectId,
  description,
  building,
}: {
  projectId: string;
  description: string | null;
  building?: string | null;
}) {
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  return (
    // key: redraw from the saved values after a save (React resets a select to its first value).
    <form
      key={`${building ?? ""}|${description ?? ""}`}
      className="mt-4"
      action={async (formData) => {
        setPending(true);
        const result = await updateProjectDescription(formData);
        setPending(false);
        setError(result?.error ?? null);
      }}
    >
      <label className="block text-xs text-[#6f6b64]">
        Built-up area / building configuration
        <select name="building" defaultValue={building && buildings.includes(building) ? building : building ? "custom" : ""} className="mt-1 h-10 w-full rounded-xl border border-[#e6e1d8] px-3 text-sm text-[#1c1c1a]">
          <option value="">Not set</option>
          {buildings.map((item) => <option key={item} value={item}>{item}</option>)}
          <option value="custom">Custom</option>
        </select>
      </label>
      <label className="mt-3 block text-xs text-[#6f6b64]">
        Custom configuration
        <input name="buildingCustom" defaultValue={building && !buildings.includes(building) ? building : ""} className="mt-1 h-10 w-full rounded-xl border border-[#e6e1d8] px-3 text-sm text-[#1c1c1a]" />
      </label>
      <label className="mt-3 block text-xs text-[#6f6b64]">
        Description
        <textarea name="description" defaultValue={description ?? ""} rows={3} className="mt-1 w-full rounded-xl border border-[#e6e1d8] px-3 py-2 text-sm text-[#1c1c1a]" />
      </label>
      <input type="hidden" name="projectId" value={projectId} />
      <button disabled={pending} className="mt-2 h-8 rounded-full bg-[#c4a574] px-3 text-xs font-medium text-[#1c1c1a] disabled:opacity-60">
        {pending ? "Saving…" : "Save project details"}
      </button>
      {error ? <p className="mt-2 text-xs text-[#8a4032]">{error}</p> : null}
    </form>
  );
}

export function TeamForm({
  projectId,
  people,
}: {
  projectId: string;
  people: { id: string; full_name: string; role: string }[];
}) {
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  return (
    <form
      className="mt-4 grid gap-2 border-t border-[#f0ece6] pt-4 sm:grid-cols-[1fr_1fr_auto]"
      action={async (formData) => {
        setPending(true);
        const result = await assignProjectMember(formData);
        setPending(false);
        setError(result?.error ?? null);
      }}
    >
      <input type="hidden" name="projectId" value={projectId} />
      <label className="text-xs text-[#6f6b64]">
        Person
        <select name="userId" required className="mt-1 h-8 w-full rounded-full border border-[#e6e1d8] bg-white px-3 text-xs text-[#1c1c1a]">
          <option value="">Choose</option>
          {people.map((person) => (
            <option key={person.id} value={person.id}>
              {person.full_name}
            </option>
          ))}
        </select>
      </label>
      <label className="text-xs text-[#6f6b64]">
        On this project
        <select name="assignment" defaultValue="employee" className="mt-1 h-8 w-full rounded-full border border-[#e6e1d8] bg-white px-3 text-xs text-[#1c1c1a]">
          <option value="supervisor">Supervisor</option>
          <option value="employee">Employee</option>
          <option value="client_rep">Client representative</option>
        </select>
      </label>
      <div className="flex items-end">
        <button disabled={pending || people.length === 0} className="h-8 rounded-full bg-[#1c1c1a] px-3 text-xs text-white disabled:opacity-40">
          {pending ? "Saving…" : "Add to team"}
        </button>
      </div>
      <label className="flex items-center gap-2 text-xs text-[#6f6b64] sm:col-span-3">
        <input name="costs" type="checkbox" />
        Can see this project’s costs
      </label>
      <label className="flex items-center gap-2 text-xs text-[#6f6b64] sm:col-span-3">
        <input name="wages" type="checkbox" />
        Can see wages on this project
      </label>
      {people.length === 0 ? <p className="text-xs text-[#8a857c] sm:col-span-3">Everyone with an account is already on this project. Add someone new from People to assign them here.</p> : null}
      {error ? <p className="text-xs text-[#8a4032] sm:col-span-3">{error}</p> : null}
    </form>
  );
}

export function RemoveMember({ projectId, memberId, name }: { projectId: string; memberId: string; name: string }) {
  return <ConfirmRemove action={removeProjectMember} projectId={projectId} hiddenName="memberId" hiddenValue={memberId} label={`Remove ${name}`} />;
}

const categories = [
  ["drawings", "Drawings"],
  ["plans", "Plans"],
  ["interior", "Interior"],
  ["contracts", "Contracts"],
  ["quotations", "Quotations"],
  ["invoices", "Invoices"],
  ["bills", "Bills"],
  ["receipts", "Receipts"],
  ["photographs", "Photographs"],
  ["reports", "Reports"],
  ["people", "People"],
] as const;

export function FileForm({ projectId }: { projectId: string }) {
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [fileName, setFileName] = useState<string | null>(null);
  const [file, setFile] = useState<string | null>(null);

  async function onFile(chosen: File | undefined) {
    setError(null);
    setFile(null);
    setFileName(null);
    if (!chosen) return;
    if (chosen.size > 900_000) {
      setError("Choose a PDF or photo under 900 KB.");
      return;
    }
    const allowed = ["application/pdf", "image/jpeg", "image/png", "image/webp", "image/gif"];
    if (!allowed.includes(chosen.type)) {
      setError("Choose a PDF or a photo.");
      return;
    }
    const body = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = () => reject(new Error("That file could not be read."));
      reader.readAsDataURL(chosen);
    }).catch((reason: unknown) => {
      setError(reason instanceof Error ? reason.message : "That file could not be read.");
      return null;
    });
    if (!body) return;
    setFile(body);
    setFileName(chosen.name);
  }

  return (
    <form
      className="mt-4 grid gap-2 border-t border-[#f0ece6] pt-4"
      action={async (formData) => {
        setPending(true);
        const result = await saveProjectFile(formData);
        setPending(false);
        setError(result?.error ?? null);
      }}
    >
      <input type="hidden" name="projectId" value={projectId} />
      <input type="hidden" name="file" value={file ?? ""} />
      <input type="hidden" name="fileName" value={fileName ?? ""} />
      <div className="grid gap-2 sm:grid-cols-2">
        <label className="text-xs text-[#6f6b64]">
          Name
          <input name="title" required placeholder="Floor plan" className="mt-1 h-8 w-full rounded-full border border-[#e6e1d8] px-3 text-xs text-[#1c1c1a]" />
        </label>
        <label className="text-xs text-[#6f6b64]">
          Type
          <select name="category" defaultValue="drawings" className="mt-1 h-8 w-full rounded-full border border-[#e6e1d8] bg-white px-3 text-xs text-[#1c1c1a]">
            {categories.map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </label>
      </div>
      <label className="flex h-8 cursor-pointer items-center rounded-full border border-[#1c1c1a] bg-[#1c1c1a] px-3 text-xs text-white">
        {fileName ?? "Choose a PDF or photo"}
        <input
          type="file"
          accept="application/pdf,image/jpeg,image/png,image/webp,image/gif"
          className="sr-only"
          onChange={(event) => onFile(event.target.files?.[0])}
        />
      </label>
      <button disabled={pending || !file} className="h-8 w-fit rounded-full bg-[#1c1c1a] px-3 text-xs text-white disabled:opacity-40">
        {pending ? "Saving…" : "Save file"}
      </button>
      {error ? <p className="text-xs text-[#8a4032]">{error}</p> : null}
    </form>
  );
}

export function RemoveFile({ projectId, fileId, name }: { projectId: string; fileId: string; name: string }) {
  return <ConfirmRemove action={removeProjectFile} projectId={projectId} hiddenName="fileId" hiddenValue={fileId} label={`Remove ${name}`} />;
}

function ConfirmRemove({
  action,
  projectId,
  hiddenName,
  hiddenValue,
  label,
}: {
  action: (formData: FormData) => Promise<{ error?: string | null } | void>;
  projectId: string;
  hiddenName: string;
  hiddenValue: string;
  label: string;
}) {
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  if (!open) {
    return (
      <button type="button" className="h-8 rounded-full border border-[#f0c9c4] px-3 text-xs text-[#b42318]" onClick={() => setOpen(true)}>
        Remove
      </button>
    );
  }

  return (
    <form
      className="flex items-center gap-2"
      action={async (formData) => {
        setPending(true);
        const result = await action(formData);
        setPending(false);
        if (result?.error) setError(result.error);
      }}
    >
      <input type="hidden" name="projectId" value={projectId} />
      <input type="hidden" name={hiddenName} value={hiddenValue} />
      <input type="hidden" name="confirm" value="remove" />
      <span className="text-xs text-[#6f6b64]">{label}?</span>
      <button type="button" className="h-8 rounded-full border border-[#e6e1d8] px-3 text-xs" onClick={() => setOpen(false)} disabled={pending}>
        Cancel
      </button>
      <button disabled={pending} className="h-8 rounded-full bg-[#b42318] px-3 text-xs text-white disabled:opacity-60">
        {pending ? "Removing…" : "Remove"}
      </button>
      {error ? <span className="text-xs text-[#8a4032]">{error}</span> : null}
    </form>
  );
}

