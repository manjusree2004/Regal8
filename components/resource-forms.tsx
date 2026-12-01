"use client";

import { useState } from "react";
import { saveEquipment, saveProjectFile } from "@/app/actions/records";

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

export function ResourceUpload({ projects }: { projects: { id: string; name: string }[] }) {
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [file, setFile] = useState<string | null>(null);
  const [fileName, setFileName] = useState<string | null>(null);

  async function onFile(chosen: File | undefined) {
    setError(null);
    setFile(null);
    setFileName(null);
    if (!chosen) return;
    if (chosen.size > 900_000) {
      setError("Choose a PDF or photo under 900 KB.");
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
      className="grid gap-3"
      action={async (formData) => {
        setPending(true);
        const result = await saveProjectFile(formData);
        setPending(false);
        setError(result?.error ?? null);
      }}
    >
      <input type="hidden" name="returnTo" value="/resources" />
      <input type="hidden" name="file" value={file ?? ""} />
      <input type="hidden" name="fileName" value={fileName ?? ""} />
      <label className="text-sm text-[#6f6b64]">
        Project
        <select name="projectId" required className="mt-1 h-12 w-full rounded-xl border border-[#e6e1d8] bg-white px-3 text-[#1c1c1a]">
          <option value="">Choose a project</option>
          {projects.map((project) => <option key={project.id} value={project.id}>{project.name}</option>)}
        </select>
      </label>
      <label className="text-sm text-[#6f6b64]">
        Name
        <input name="title" required placeholder="Floor plan" className="mt-1 h-12 w-full rounded-xl border border-[#e6e1d8] px-3 text-[#1c1c1a]" />
      </label>
      <label className="text-sm text-[#6f6b64]">
        Category
        <select name="category" defaultValue="drawings" className="mt-1 h-12 w-full rounded-xl border border-[#e6e1d8] bg-white px-3 text-[#1c1c1a]">
          {categories.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select>
      </label>
      <label className="flex h-12 cursor-pointer items-center justify-center rounded-full bg-[#1c1c1a] px-4 text-sm text-white">
        {fileName ?? "Choose a PDF or photo"}
        <input
          type="file"
          accept="application/pdf,image/jpeg,image/png,image/webp,image/gif"
          className="sr-only"
          onChange={(event) => onFile(event.target.files?.[0])}
        />
      </label>
      <button disabled={pending || !file || projects.length === 0} className="h-12 rounded-full bg-[#1c1c1a] text-sm text-white disabled:opacity-40">
        {pending ? "Saving..." : "Upload"}
      </button>
      {projects.length === 0 ? <p className="text-sm text-[#8a857c]">Add a project before uploading a file.</p> : null}
      {error ? <p className="text-sm text-[#8a4032]">{error}</p> : null}
    </form>
  );
}

export function EquipmentForm({ projects }: { projects: { id: string; name: string }[] }) {
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  return (
    <form
      className="grid gap-3 sm:grid-cols-2"
      action={async (formData) => {
        setPending(true);
        const result = await saveEquipment(formData);
        setPending(false);
        setError(result?.error ?? null);
      }}
    >
      <label className="text-sm text-[#6f6b64]">
        Name
        <input name="name" required placeholder="Tower crane" className="mt-1 h-12 w-full rounded-xl border border-[#e6e1d8] px-3 text-[#1c1c1a]" />
      </label>
      <label className="text-sm text-[#6f6b64]">
        Project
        <select name="projectId" required className="mt-1 h-12 w-full rounded-xl border border-[#e6e1d8] bg-white px-3 text-[#1c1c1a]">
          <option value="">Choose a project</option>
          {projects.map((project) => <option key={project.id} value={project.id}>{project.name}</option>)}
        </select>
      </label>
      <label className="text-sm text-[#6f6b64]">
        Category
        <input name="category" placeholder="Plant, tools, site" className="mt-1 h-12 w-full rounded-xl border border-[#e6e1d8] px-3 text-[#1c1c1a]" />
      </label>
      <label className="text-sm text-[#6f6b64]">
        Ownership
        <select name="ownership" defaultValue="owned" className="mt-1 h-12 w-full rounded-xl border border-[#e6e1d8] bg-white px-3 text-[#1c1c1a]">
          <option value="owned">Owned</option>
          <option value="rented">Rented</option>
        </select>
      </label>
      <label className="text-sm text-[#6f6b64] sm:col-span-2">
        Provider
        <input name="provider" placeholder="Studio or hire company" className="mt-1 h-12 w-full rounded-xl border border-[#e6e1d8] px-3 text-[#1c1c1a]" />
      </label>
      <button disabled={pending || projects.length === 0} className="h-12 rounded-full bg-[#1c1c1a] px-5 text-sm text-white disabled:opacity-40 sm:col-span-2">
        {pending ? "Saving..." : "Save equipment"}
      </button>
      {error ? <p className="text-sm text-[#8a4032] sm:col-span-2">{error}</p> : null}
    </form>
  );
}
