"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { deleteSitePhoto, saveSitePhoto } from "@/app/actions/site-photos";
import { SaveButton } from "@/components/save-button";

async function shrink(file: File, longest: number, quality: number) {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, longest / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  const context = canvas.getContext("2d");
  if (!context) throw new Error("This photo could not be prepared.");
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", quality));
  if (!blob) throw new Error("This photo could not be prepared.");
  return new File([blob], file.name.replace(/\.[^.]+$/, "") + ".jpg", { type: "image/jpeg" });
}

function pad(value: number) {
  return String(value).padStart(2, "0");
}

export function SitePhotoForm({ projectId, lastStage, stages }: { projectId: string; lastStage: string; stages: string[] }) {
  const router = useRouter();
  const form = useRef<HTMLFormElement>(null);
  const dateField = useRef<HTMLInputElement>(null);
  const timeField = useRef<HTMLInputElement>(null);
  // Today and the time now come from this phone's clock, filled in after the page opens
  // (the server's clock and time zone would differ from the phone's).
  useEffect(() => {
    const now = new Date();
    if (dateField.current && !dateField.current.value) dateField.current.value = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
    if (timeField.current && !timeField.current.value) timeField.current.value = `${pad(now.getHours())}:${pad(now.getMinutes())}`;
  }, []);
  const [files, setFiles] = useState<File[]>([]);
  const [progress, setProgress] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (progress) return;
    const fields = new FormData(event.currentTarget);
    if (files.length === 0) {
      setError("Choose at least one photo.");
      return;
    }
    setError(null);
    setDone(null);
    let saved = 0;
    for (const [index, file] of files.entries()) {
      setProgress(`Saving photo ${index + 1} of ${files.length}`);
      try {
        const body = new FormData();
        for (const name of ["description", "date", "time", "stage"]) body.set(name, String(fields.get(name) ?? ""));
        body.set("projectId", projectId);
        body.set("photo", await shrink(file, 1600, 0.8));
        body.set("thumb", await shrink(file, 480, 0.7));
        const result = await saveSitePhoto(body);
        if (result?.error) {
          setError(saved > 0 ? `${saved} saved. Photo ${index + 1} was not: ${result.error}` : result.error);
          break;
        }
        saved += 1;
      } catch {
        setError(`${saved} saved. The signal dropped at photo ${index + 1}: tap Save again for the rest.`);
        break;
      }
    }
    setProgress(null);
    if (saved > 0) {
      setFiles((current) => current.slice(saved));
      setDone(saved === 1 ? "1 photo saved." : `${saved} photos saved.`);
      router.refresh();
    }
  }

  return (
    <form ref={form} onSubmit={submit} className="space-y-3 rounded-[22px] border border-[#e6e1d8] bg-white p-5">
      <h3 className="text-base font-semibold">Add today&apos;s photos</h3>
      <label className="flex min-h-24 cursor-pointer flex-col items-center justify-center gap-1 rounded-2xl bg-[#1c1c1a] px-4 py-5 text-center text-white">
        <span className="text-sm font-medium">{files.length === 0 ? "Take or choose photos" : files.length === 1 ? "1 photo ready" : `${files.length} photos ready`}</span>
        <span className="text-xs text-[#d9d4cc]">Several at once is fine. They are made smaller on this device before saving.</span>
        <input
          type="file"
          accept="image/*"
          multiple
          className="sr-only"
          onChange={(event) => {
            setFiles(Array.from(event.target.files ?? []).filter((file) => file.type.startsWith("image/")));
            setDone(null);
            setError(null);
          }}
        />
      </label>
      <label className="block text-sm text-[#6f6b64]">
        Description
        <textarea name="description" required rows={2} maxLength={300} placeholder="What the photo shows" className="mt-1 w-full rounded-xl border border-[#e6e1d8] px-3 py-2 text-base text-[#1c1c1a]" />
      </label>
      <div className="grid gap-3 sm:grid-cols-3">
        <label className="block text-sm text-[#6f6b64]">
          Date
          <input ref={dateField} name="date" type="date" required className="mt-1 h-12 w-full rounded-xl border border-[#e6e1d8] px-3 text-base text-[#1c1c1a]" />
        </label>
        <label className="block text-sm text-[#6f6b64]">
          Time
          <input ref={timeField} name="time" type="time" required className="mt-1 h-12 w-full rounded-xl border border-[#e6e1d8] px-3 text-base text-[#1c1c1a]" />
        </label>
        <label className="block text-sm text-[#6f6b64]">
          Stage
          <input name="stage" required list={`stages-${projectId}`} defaultValue={lastStage} maxLength={80} placeholder="e.g. Foundation" className="mt-1 h-12 w-full rounded-xl border border-[#e6e1d8] px-3 text-base text-[#1c1c1a]" />
          <datalist id={`stages-${projectId}`}>
            {stages.map((stage) => <option key={stage} value={stage} />)}
          </datalist>
        </label>
      </div>
      {error ? <p className="text-sm text-[#8a4032]">{error}</p> : null}
      {done ? <p className="text-sm text-[#2f7d57]">{done}</p> : null}
      <SaveButton pending={progress !== null} idle={files.length > 1 ? `Save ${files.length} photos` : "Save photo"} busy={progress ?? "Saving"} className="w-full sm:w-auto" />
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
